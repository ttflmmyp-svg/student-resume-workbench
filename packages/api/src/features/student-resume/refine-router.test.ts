import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { call } from "@orpc/server";
import { aiDestination } from "@reactive-resume/ai/types";
import { dataBlock } from "../ai/data-block";
import { withAiDestination } from "../ai/destination";
import { refineInputSchema } from "./refine-candidates";
import { refineCandidatesPrompt } from "./refine-prompt";

const { generateText, authorize } = vi.hoisted(() => ({ generateText: vi.fn(), authorize: vi.fn() }));
vi.mock("ai", () => ({ generateText }));
vi.mock("../../context", async () => ({ protectedProcedure: (await import("@orpc/server")).os }));
vi.mock("../../middleware/rate-limit", () => {
	const pass = ({ next }: { next: () => unknown }) => next();
	return { aiRequestRateLimit: pass, resumeMutationRateLimit: pass };
});
vi.mock("@reactive-resume/db/client", () => ({ db: {} }));
vi.mock("@reactive-resume/db/schema", () => ({
	resume: {},
	studentExperience: {},
	studentExperienceBatch: {},
	studentLayout: {},
}));
vi.mock("../resume/service", () => ({ resumeService: {} }));
vi.mock("../ai/service", () => ({ getModel: vi.fn() }));
vi.mock("../ai/usage", () => ({ createAiUsage: vi.fn() }));
vi.mock("../ai-providers/service", () => ({
	aiProvidersService: { getDefaultRunnable: async () => provider, authorize },
}));

const { studentResumeRouter } = await import("./router");
const provider = { id: "fixture", recipientVersion: "v1", provider: "openai", model: "fixture" };
const user = {
	id: "student",
	name: "Test",
	email: "student@example.com",
	emailVerified: true,
	createdAt: new Date(),
	updatedAt: new Date(),
};
const context = { user, locale: "en-US" as const, reqHeaders: new Headers() };
const source = "我整理了访谈记录，交给组员撰写报告。";
const input = {
	target: "用户研究",
	experience: {
		type: "project" as const,
		id: "study",
		title: "课程调研",
		role: "",
		period: "",
		contribution: "",
		deliverable: "",
		source,
	},
	answers: "共整理了八份记录。",
};
const first = { bullets: [{ text: "整理八份访谈记录。", sourceQuotes: [source, input.answers] }] };
const second = { bullets: [{ text: "整理访谈记录，供组员撰写报告。", sourceQuotes: [source] }] };
const revision = { instruction: "简洁些，突出使用场景", previousBullets: second.bullets.map(({ text }) => text) };

function refine(data: typeof input & { revision?: typeof revision }) {
	return withAiDestination(aiDestination(provider), () => call(studentResumeRouter.refine, data, { context }));
}

describe("studentResume.refine", () => {
	beforeEach(() => {
		generateText.mockReset();
		authorize.mockReset();
	});

	it("keeps alternatives separate and derives legacy bullets from the first verifiable group", async () => {
		const invalid = { bullets: [{ text: "主持调研。", sourceQuotes: ["主持调研"] }] };
		generateText.mockResolvedValueOnce({
			text: JSON.stringify({ questions: [], bullets: invalid.bullets, candidates: [invalid, first, second] }),
		});
		await expect(refine(input)).resolves.toEqual({
			questions: [],
			bullets: first.bullets,
			candidates: [first, second],
		});
		expect(generateText).toHaveBeenCalledTimes(1);
	});

	it("sends the selected text and instruction separately and replaces the previous alternatives", async () => {
		const data = { ...input, revision };
		generateText.mockResolvedValueOnce({ text: JSON.stringify({ questions: [], candidates: [second] }) });
		await expect(refine(data)).resolves.toEqual({ questions: [], candidates: [second], bullets: second.bullets });
		expect(authorize).toHaveBeenCalledWith({ userId: "student", id: provider.id });
		const content = dataBlock("STUDENT_RESUME_INPUT", JSON.stringify(refineInputSchema.parse(data)));
		expect(generateText).toHaveBeenCalledWith(
			expect.objectContaining({
				system: expect.stringContaining(refineCandidatesPrompt),
				messages: [{ role: "user", content }],
			}),
		);
	});

	it("accepts a correction as new evidence without retaining an old result", async () => {
		const answers = "更正，实际整理了六份记录。";
		const corrected = { bullets: [{ text: "整理六份访谈记录。", sourceQuotes: [source, answers] }] };
		generateText.mockResolvedValueOnce({ text: JSON.stringify({ questions: [], candidates: [first, corrected] }) });
		await expect(refine({ ...input, answers })).resolves.toEqual({
			questions: [],
			candidates: [corrected],
			bullets: corrected.bullets,
		});
	});

	it("keeps follow-up questions without providing a draft to confirm", async () => {
		const questions = ["你具体负责了哪个环节？"];
		generateText.mockResolvedValueOnce({ text: JSON.stringify({ questions, candidates: [] }) });
		await expect(
			refine({ ...input, experience: { ...input.experience, source: "小组做了调研。" }, answers: "" }),
		).resolves.toEqual({ questions, candidates: [], bullets: [] });
	});

	it("does not treat instructions or previous text as evidence", async () => {
		const bullets = [revision.instruction, ...revision.previousBullets].map((text) => ({ text, sourceQuotes: [text] }));
		generateText.mockResolvedValueOnce({ text: JSON.stringify({ questions: [], candidates: [{ bullets }] }) });
		await expect(refine({ ...input, revision })).rejects.toMatchObject({ code: "BAD_GATEWAY" });
	});

	it("rejects overlong candidate groups even when four lines are valid in an old draft", async () => {
		const bullets = Array(4).fill(first.bullets[0]);
		generateText.mockResolvedValueOnce({ text: JSON.stringify({ questions: [], candidates: [{ bullets }] }) });
		await expect(refine(input)).rejects.toMatchObject({ code: "BAD_GATEWAY" });
	});

	it("rejects an empty revision before contacting the model", async () => {
		await expect(refine({ ...input, revision: { ...revision, instruction: "  " } })).rejects.toMatchObject({
			code: "BAD_REQUEST",
		});
		expect(generateText).not.toHaveBeenCalled();
	});

	it("requires destination approval for a rewrite", async () => {
		await expect(call(studentResumeRouter.refine, { ...input, revision }, { context })).rejects.toMatchObject({
			code: "BAD_REQUEST",
		});
		expect(generateText).not.toHaveBeenCalled();
	});
});
