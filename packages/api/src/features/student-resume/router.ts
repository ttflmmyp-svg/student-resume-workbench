import type { AiAction } from "@reactive-resume/schema/ai-usage";
import { ORPCError } from "@orpc/server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import z from "zod";
import { db } from "@reactive-resume/db/client";
import { resume, studentExperience, studentExperienceBatch, studentLayout } from "@reactive-resume/db/schema";
import {
	confirmedExperienceSchema,
	studentProfileSchema,
	studentLayoutSchema,
	toStudentResumeData,
	experienceBatchSchema,
	experienceRecommendationSchema,
	normalizeStudentExperience,
	refinementSchema,
	skillExperienceSchema,
	sourceExperienceSchema,
	studentExperienceSchema,
} from "@reactive-resume/schema/student-resume";
import { protectedProcedure } from "../../context";
import { aiRequestRateLimit, resumeMutationRateLimit } from "../../middleware/rate-limit";
import { aiProvidersService } from "../ai-providers/service";
import { dataBlock } from "../ai/data-block";
import { approvedAiProviderId } from "../ai/destination";
import { generateJson } from "../ai/generate-json";
import { getModel } from "../ai/service";
import { createAiUsage } from "../ai/usage";
import { resumeService } from "../resume/service";
import { recommendPrompt, refineSkillPrompt, refineSkillResponseSchema } from "./recommend-prompt";
import { refinePrompt } from "./refine-prompt";
import { splitPrompt, splitExperiencesResponseSchema } from "./split-prompt";

const targetSchema = z.string().trim().max(12_000);
const recommendationResponseSchema = z.object({ recommendations: z.array(experienceRecommendationSchema).max(30) });

async function generateForStudent<T>(
	userId: string,
	action: AiAction,
	system: string,
	input: object,
	outputSchema: z.ZodType<T>,
	signal?: AbortSignal,
): Promise<T> {
	if (!approvedAiProviderId()) {
		throw new ORPCError("BAD_REQUEST", { message: "请先在「设置 → AI」连接模型，再确认本次数据发送。" });
	}
	const provider = await aiProvidersService.getDefaultRunnable({ userId });
	if (!provider) {
		throw new ORPCError("BAD_REQUEST", { message: "在「设置 → AI」启用并测试自己的模型后重试。" });
	}
	const model = getModel({
		provider: provider.provider,
		model: provider.model,
		apiKey: provider.apiKey,
		...(provider.baseURL ? { baseURL: provider.baseURL } : {}),
		usage: createAiUsage(userId, action, provider),
	});
	await aiProvidersService.authorize({ userId, id: provider.id });
	signal?.throwIfAborted();
	try {
		return await generateJson(
			model,
			{ system, prompt: dataBlock("STUDENT_RESUME_INPUT", JSON.stringify(input)) },
			outputSchema,
			signal,
			0,
		);
	} catch {
		signal?.throwIfAborted();
		throw new ORPCError("BAD_GATEWAY", { message: "未能获得可用的模型结果。可重试或在「设置 → AI」检查连接。" });
	}
}

export const studentResumeRouter = {
	createLayout: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(
			z.object({
				name: z.string().trim().min(1).max(100),
				context: studentLayoutSchema,
				profile: studentProfileSchema,
				confirmed: z.array(confirmedExperienceSchema).max(100),
			}),
		)
		.use(resumeMutationRateLimit)
		.handler(({ context, input }) => {
			const seen = new Set<string>();
			for (const item of input.confirmed) {
				const key = `${item.type}:${item.experienceId}`;
				if (seen.has(key)) throw new ORPCError("BAD_REQUEST", { message: "同一经历的确认稿重复。" });
				seen.add(key);
				if (!input.context.experiences.some((entry) => entry.type === item.type && entry.id === item.experienceId)) {
					throw new ORPCError("BAD_REQUEST", { message: "确认稿与本次选择的经历不匹配。" });
				}
			}
			return resumeService.create({
				userId: context.user.id,
				name: input.name,
				tags: [],
				data: toStudentResumeData(input.profile, input.context.experiences, input.confirmed),
				inTransaction: async (tx, resumeId) => {
					await tx.insert(studentLayout).values({ resumeId, context: input.context });
				},
			});
		}),
	layout: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.object({ resumeId: z.string() }))
		.output(studentLayoutSchema.nullable())
		.handler(async ({ context, input }) => {
			const [row] = await db
				.select({ context: studentLayout.context })
				.from(studentLayout)
				.innerJoin(resume, eq(resume.id, studentLayout.resumeId))
				.where(and(eq(resume.userId, context.user.id), eq(resume.id, input.resumeId)));
			if (!row) return null;
			return { ...row.context, experiences: row.context.experiences.map(normalizeStudentExperience) };
		}),
	addToLayout: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.object({ resumeId: z.string(), experience: studentExperienceSchema }))
		.output(studentLayoutSchema.nullable())
		.handler(async ({ context, input }) => {
			const [row] = await db
				.select({ context: studentLayout.context })
				.from(studentLayout)
				.innerJoin(resume, eq(resume.id, studentLayout.resumeId))
				.where(and(eq(resume.userId, context.user.id), eq(resume.id, input.resumeId)));
			if (!row) return null;
			const experiences = row.context.experiences.map(normalizeStudentExperience);
			const key = `${input.experience.type}:${input.experience.id}`;
			if (!experiences.some((entry) => `${entry.type}:${entry.id}` === key)) {
				experiences.push(normalizeStudentExperience(input.experience));
			}
			const next = { ...row.context, experiences };
			await db.update(studentLayout).set({ context: next }).where(eq(studentLayout.resumeId, input.resumeId));
			return next;
		}),
	library: protectedProcedure
		.route({ tags: ["Internal"] })
		.output(z.array(studentExperienceSchema))
		.handler(async ({ context }) => {
			const rows = await db
				.select({ data: studentExperience.data })
				.from(studentExperience)
				.where(eq(studentExperience.userId, context.user.id))
				.orderBy(asc(studentExperience.createdAt), asc(studentExperience.id));
			return rows.map((row) => normalizeStudentExperience(row.data));
		}),
	addExperiences: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.array(studentExperienceSchema).min(1).max(100))
		.handler(async ({ context, input }) => {
			await db
				.insert(studentExperience)
				.values(input.map((data) => ({ userId: context.user.id, id: data.id, data })))
				.onConflictDoNothing();
		}),
	updateExperiences: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.array(studentExperienceSchema).min(1).max(100))
		.output(z.object({ updated: z.number().int().nonnegative() }))
		.handler(async ({ context, input }) => {
			const updated = await db
				.insert(studentExperience)
				.values(input.map((data) => ({ userId: context.user.id, id: data.id, data })))
				.onConflictDoUpdate({
					target: [studentExperience.userId, studentExperience.id],
					set: { data: sql`excluded.data` },
				})
				.returning({ id: studentExperience.id });
			return { updated: updated.length };
		}),
	deleteExperiences: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.object({ ids: z.array(z.string().trim().min(1).max(120)).min(1).max(100) }))
		.output(z.object({ deleted: z.number().int().nonnegative() }))
		.handler(async ({ context, input }) => {
			const deleted = await db
				.delete(studentExperience)
				.where(and(eq(studentExperience.userId, context.user.id), inArray(studentExperience.id, input.ids)))
				.returning({ id: studentExperience.id });
			return { deleted: deleted.length };
		}),
	saveBatch: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.object({ batch: experienceBatchSchema, experiences: z.array(studentExperienceSchema).min(1).max(100) }))
		.output(z.object({ saved: z.number().int().nonnegative() }))
		.handler(async ({ context, input }) => {
			await db
				.insert(studentExperienceBatch)
				.values({ userId: context.user.id, id: input.batch.id, text: input.batch.text })
				.onConflictDoNothing();
			const inserted = await db
				.insert(studentExperience)
				.values(
					input.experiences.map((data) => ({ userId: context.user.id, id: data.id, batchId: input.batch.id, data })),
				)
				.onConflictDoNothing()
				.returning({ id: studentExperience.id });
			return { saved: inserted.length };
		}),
	recommend: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(
			z.object({
				target: targetSchema.min(1),
				experiences: z.array(sourceExperienceSchema).min(1).max(30),
			}),
		)
		.use(aiRequestRateLimit)
		.output(recommendationResponseSchema)
		.handler(async ({ context, input, signal }) => {
			const response = await generateForStudent(
				context.user.id,
				"fit",
				recommendPrompt,
				input,
				recommendationResponseSchema,
				signal,
			);
			const remainingIds = new Set(input.experiences.map((experience) => experience.id));
			return {
				recommendations: response.recommendations.filter(({ experienceId }) => remainingIds.delete(experienceId)),
			};
		}),
	refine: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.object({ target: targetSchema, experience: sourceExperienceSchema, answers: z.string().max(6_000) }))
		.use(aiRequestRateLimit)
		.output(refinementSchema)
		.handler(async ({ context, input, signal }) => {
			const response = await generateForStudent(
				context.user.id,
				"improve",
				refinePrompt,
				input,
				refinementSchema,
				signal,
			);
			const bullets = response.bullets.filter(({ sourceQuotes }) =>
				sourceQuotes.every((quote) => input.experience.source.includes(quote) || input.answers.includes(quote)),
			);
			if (!bullets.length && !response.questions.length) {
				throw new ORPCError("BAD_GATEWAY", { message: "模型没有提供可核对的文案。补充经历原话后重试。" });
			}
			return { questions: response.questions, bullets };
		}),
	refineSkill: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.object({ target: targetSchema, experience: skillExperienceSchema, answers: z.string().max(6_000) }))
		.use(aiRequestRateLimit)
		.output(refineSkillResponseSchema)
		.handler(async ({ context, input, signal }) => {
			const response = await generateForStudent(
				context.user.id,
				"improve",
				refineSkillPrompt,
				input,
				refineSkillResponseSchema,
				signal,
			);
			if (!response.refinedText.trim()) {
				throw new ORPCError("BAD_GATEWAY", { message: "模型没有提供可用的技能文案。补充原话后重试。" });
			}
			return { refinedText: response.refinedText };
		}),
	splitExperiences: protectedProcedure
		.route({ tags: ["Internal"] })
		.input(z.object({ text: z.string().trim().min(1).max(6_000), type: z.enum(["project", "campus"]) }))
		.use(aiRequestRateLimit)
		.output(splitExperiencesResponseSchema)
		.handler(async ({ context, input, signal }) => {
			const response = await generateForStudent(
				context.user.id,
				"split",
				splitPrompt,
				input,
				splitExperiencesResponseSchema,
				signal,
			);
			const experiences = response.experiences.filter(
				(item) => item.type === input.type && input.text.includes(item.source),
			);
			if (!experiences.length) {
				throw new ORPCError("BAD_GATEWAY", { message: "模型没有提供可核对的拆分。调整文字后重试，或改用本地拆分。" });
			}
			return { experiences };
		}),
};
