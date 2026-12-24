import type { ResumeData } from "./resume/data";
import { z } from "zod";
import { escapeHtml } from "@reactive-resume/utils/string";
import { defaultResumeData } from "./resume/default";

export const experienceSchema = z.object({
	id: z.string().trim().min(1).max(120),
	title: z.string().trim().min(1).max(160),
	role: z.string().max(120),
	period: z.string().max(120),
	source: z.string().trim().min(1).max(6_000),
	contribution: z.string().max(1_500),
	deliverable: z.string().max(1_500),
});

export const experienceBatchSchema = z.object({
	id: z.string().trim().min(1).max(120),
	text: z.string().trim().min(1).max(6_000),
});

// 项目经历：复用 Experience 字段（title/role/period/source/contribution/deliverable）+ type。
export const projectExperienceSchema = experienceSchema.extend({
	type: z.literal("project"),
});

// 校园经历：title/organization/period/source/contribution/deliverable + type（无 role，多 organization）。
export const campusExperienceSchema = z.object({
	type: z.literal("campus"),
	id: z.string().trim().min(1).max(120),
	title: z.string().trim().min(1).max(160),
	organization: z.string().max(120),
	period: z.string().max(120),
	source: z.string().trim().min(1).max(6_000),
	contribution: z.string().max(1_500),
	deliverable: z.string().max(1_500),
});

// 教育背景：结构化直填，无原话、不拆分/推荐/精修。
export const educationExperienceSchema = z.object({
	type: z.literal("education"),
	id: z.string().trim().min(1).max(120),
	school: z.string().max(200),
	major: z.string().max(200),
	degree: z.string().max(200),
	period: z.string().max(120),
	coreCourses: z.string().max(500),
	academicScore: z.string().max(200),
	honors: z.string().max(500),
});

// 技能：原话 → 精修（1 条），不拆分、不推荐。
export const skillExperienceSchema = z.object({
	type: z.literal("skill"),
	id: z.string().trim().min(1).max(120),
	name: z.string().trim().min(1).max(160),
	level: z.string().max(120),
	source: z.string().trim().min(1).max(6_000),
	refinedText: z.string().max(6_000),
});

// 项目/校园：有原话，可拆分/推荐/精修。
export const sourceExperienceSchema = z.discriminatedUnion("type", [projectExperienceSchema, campusExperienceSchema]);

// 4 类判别联合。
export const studentExperienceSchema = z.discriminatedUnion("type", [
	projectExperienceSchema,
	campusExperienceSchema,
	educationExperienceSchema,
	skillExperienceSchema,
]);

/** 旧经历没有 `type`，字段与 project 一致，读库时补成 project 保证兼容。 */
export function normalizeStudentExperience(data: unknown): StudentExperience {
	if (data && typeof data === "object" && "type" in data) return data as StudentExperience;
	return { ...(data as object), type: "project" } as StudentExperience;
}

export const experienceRecommendationSchema = z.object({
	experienceId: experienceSchema.shape.id,
	reason: z.string().trim().min(1).max(350),
});

export const refinementSchema = z.object({
	questions: z.array(z.string().trim().min(1).max(200)).max(3),
	bullets: z
		.array(
			z.object({
				text: z.string().trim().min(1).max(800),
				sourceQuotes: z.array(z.string().trim().min(1).max(6_000)).min(1).max(5),
			}),
		)
		.max(4),
});

export const studentProfileSchema = z.object({
	name: z.string().max(200),
	email: z.string().max(200),
	phone: z.string().max(200),
	school: z.string().max(200),
	major: z.string().max(200),
	degree: z.string().max(200),
	educationPeriod: z.string().max(200),
});

export const confirmedExperienceSchema = z.object({
	experienceId: experienceSchema.shape.id,
	title: experienceSchema.shape.title,
	role: experienceSchema.shape.role,
	period: experienceSchema.shape.period,
	bullets: refinementSchema.shape.bullets,
});

export const studentLayoutSchema = z.object({
	target: z.string().max(12_000),
	sample: z.boolean(),
	experiences: z.array(experienceSchema).min(1).max(100),
});
export type StudentLayout = z.infer<typeof studentLayoutSchema>;

export type Experience = z.infer<typeof experienceSchema>;
export type ExperienceBatch = z.infer<typeof experienceBatchSchema>;
export type ProjectExperience = z.infer<typeof projectExperienceSchema>;
export type CampusExperience = z.infer<typeof campusExperienceSchema>;
export type EducationExperience = z.infer<typeof educationExperienceSchema>;
export type SkillExperience = z.infer<typeof skillExperienceSchema>;
export type SourceExperience = z.infer<typeof sourceExperienceSchema>;
export type StudentExperience = z.infer<typeof studentExperienceSchema>;
export type ExperienceRecommendation = z.infer<typeof experienceRecommendationSchema>;
export type Refinement = z.infer<typeof refinementSchema>;
export type StudentProfile = z.infer<typeof studentProfileSchema>;
export type ConfirmedExperience = z.infer<typeof confirmedExperienceSchema>;

export type StudentConfirmation =
	| { type: "project" | "campus"; experienceId: string; bullets: Refinement["bullets"] }
	| { type: "skill"; experienceId: string; refinedText: string };

const emptyWebsite = () => ({ url: "", label: "", inlineLink: false });

export function confirmedDescription(bullets: Refinement["bullets"]) {
	const lines = bullets.filter(({ text }) => text.trim()).map(({ text }) => `<li>${escapeHtml(text.trim())}</li>`);
	return lines.length ? `<ul>${lines.join("")}</ul>` : "";
}

export function toStudentProjectItem(project: ProjectExperience, bullets: Refinement["bullets"]) {
	const role = project.role.trim();
	return {
		id: project.id,
		hidden: false,
		name: project.title,
		period: project.period,
		website: emptyWebsite(),
		description: (role ? `<p>项目分工：${escapeHtml(role)}</p>` : "") + confirmedDescription(bullets),
	};
}

export function toStudentCampusItem(entry: CampusExperience, bullets: Refinement["bullets"]) {
	const organization = entry.organization.trim();
	return toStudentExperienceItem({
		experienceId: entry.id,
		title: organization || entry.title,
		role: organization ? entry.title : "",
		period: entry.period,
		bullets,
	});
}

export function toStudentResumeData(profile: StudentProfile, confirmed: ConfirmedExperience[]): ResumeData;
export function toStudentResumeData(
	profile: StudentProfile,
	selected: StudentExperience[],
	confirmed: StudentConfirmation[],
): ResumeData;
export function toStudentResumeData(
	profile: StudentProfile,
	selected: StudentExperience[] | ConfirmedExperience[],
	confirmed?: StudentConfirmation[],
): ResumeData {
	const data = structuredClone(defaultResumeData);
	data.basics.name = profile.name.trim();
	data.basics.email = profile.email.trim();
	data.basics.phone = profile.phone.trim();
	data.metadata.page.locale = "zh-CN";
	data.metadata.design.colors.primary = "rgba(32, 67, 52, 1)";
	data.metadata.layout.pages = [{ fullWidth: true, main: ["education", "experience"], sidebar: [] }];
	data.sections.education.title = "教育背景";
	data.sections.experience.title = "实践经历";
	const records = confirmed ? (selected as StudentExperience[]) : [];
	const education = records.filter((record) => record.type === "education");
	const rows: NonNullable<ResumeData["collegeInformation"]> = [];

	for (const entry of education) {
		const courses = entry.coreCourses.trim();
		data.sections.education.items.push({
			id: entry.id,
			hidden: false,
			school: entry.school.trim(),
			area: entry.major.trim(),
			degree: entry.degree.trim(),
			period: entry.period.trim(),
			location: "",
			grade: entry.academicScore.trim(),
			description: courses ? `<p>核心课程：${escapeHtml(courses)}</p>` : "",
			website: emptyWebsite(),
		});
		if (entry.honors.trim()) rows.push({ id: `honors:${entry.id}`, label: "荣誉奖项", content: entry.honors.trim() });
	}

	if (!education.length && profile.school.trim()) {
		data.sections.education.items = [
			{
				id: "student-education",
				hidden: false,
				school: profile.school.trim(),
				area: profile.major.trim(),
				degree: profile.degree.trim(),
				period: profile.educationPeriod.trim(),
				location: "",
				grade: "",
				description: "",
				website: emptyWebsite(),
			},
		];
	}

	if (!confirmed) {
		data.sections.experience.items = (selected as ConfirmedExperience[]).map(toStudentExperienceItem);
		return data;
	}

	data.metadata.layout.pages = [
		{ fullWidth: true, main: ["education", "experience", "projects", "skills"], sidebar: [] },
	];
	data.sections.projects.title = "项目经历";
	data.sections.skills.title = "其他信息";
	for (const entry of records) {
		if (entry.type === "education") continue;
		const copy = confirmed.find((item) => item.type === entry.type && item.experienceId === entry.id);
		if (entry.type === "skill") {
			const content =
				(copy?.type === "skill" && copy.refinedText.trim()) ||
				[entry.name.trim(), entry.level.trim()].filter(Boolean).join(" · ");
			// Keep long confirmations within the editable row limit without losing text.
			for (let start = 0; start < content.length;) {
				let end = Math.min(start + 2000, content.length);
				if (end < content.length && /[\uD800-\uDBFF]/.test(content[end - 1] ?? "")) end--;
				rows.push({
					id: `skill:${entry.id}:${start}`,
					label: start ? "工作技能（续）" : "工作技能",
					content: content.slice(start, end),
				});
				start = end;
			}
			continue;
		}
		const bullets = copy && "bullets" in copy ? copy.bullets : [];
		if (entry.type === "project") data.sections.projects.items.push(toStudentProjectItem(entry, bullets));
		else data.sections.experience.items.push(toStudentCampusItem(entry, bullets));
	}
	data.collegeInformation = rows;
	return data;
}

export function toStudentExperienceItem(entry: ConfirmedExperience) {
	return {
		id: entry.experienceId,
		hidden: false,
		company: entry.title,
		position: entry.role,
		period: entry.period,
		location: "",
		website: { url: "", label: "", inlineLink: false },
		description: confirmedDescription(entry.bullets),
		roles: [],
	};
}

export const studentResumeSample: {
	profile: StudentProfile;
	experiences: Experience[];
	target: string;
	recommendations: ExperienceRecommendation[];
	refinements: Record<string, Refinement>;
} = {
	profile: {
		name: "林知远",
		email: "lin@example.com",
		phone: "",
		school: "示例大学",
		major: "经济学",
		degree: "本科",
		educationPeriod: "2024.09 至今",
	},
	experiences: [
		{
			id: "course-research",
			title: "新能源汽车行业课程报告",
			role: "课程小组成员",
			period: "2026.03–2026.04",
			source:
				"我们四人交了一份新能源汽车行业报告。我查了 6 家上市公司的公开年报，把三年的销量数据整理到 Excel，还做了 2 张对比图给小组用。最后的报告是大家一起写的。",
			contribution: "查阅公司年报，整理销量数据并制作对比图。",
			deliverable: "提供数据表和两张图，供小组撰写课程报告。",
		},
		{
			id: "competition",
			title: "校园消费调查比赛",
			role: "数据整理成员",
			period: "2026.05",
			source:
				"调研问卷是队友设计的。我负责检查回收问卷，标记了 18 份重复或漏填记录，并把有效样本按年级汇总成透视表，供队友写结论。",
			contribution: "检查回收问卷并按年级进行汇总。",
			deliverable: "把按年级汇总的透视表交给队友用于撰写结论。",
		},
		{
			id: "campus-event",
			title: "社团迎新活动",
			role: "现场志愿者",
			period: "2026.09",
			source: "社团迎新的总流程由负责人定。我负责签到和现场引导，将当天的签到表交给负责人核对。",
			contribution: "负责签到和引导。",
			deliverable: "向负责人交付当天签到表。",
		},
	],
	target: "行业研究助理",
	recommendations: [
		{ experienceId: "course-research", reason: "年报检索和销量对比图可以支撑资料梳理与图表制作要求。" },
		{ experienceId: "competition", reason: "问卷清理和分组汇总可以展示数据核对与整理能力。" },
	],
	refinements: {
		"course-research": {
			questions: [],
			bullets: [
				{
					text: "查阅 6 家上市公司公开年报，用 Excel 汇总三年销量数据，制作 2 张对比图供小组撰写行业报告。",
					sourceQuotes: ["我查了 6 家上市公司的公开年报，把三年的销量数据整理到 Excel，还做了 2 张对比图给小组用。"],
				},
			],
		},
		competition: {
			questions: [],
			bullets: [
				{
					text: "核查回收问卷并标记 18 份重复或漏填记录，按年级汇总有效样本至透视表，供队友撰写调研结论。",
					sourceQuotes: [
						"我负责检查回收问卷，标记了 18 份重复或漏填记录，并把有效样本按年级汇总成透视表，供队友写结论。",
					],
				},
			],
		},
		"campus-event": {
			questions: [],
			bullets: [
				{
					text: "负责社团迎新签到和现场引导，整理当天签到表供活动负责人核对。",
					sourceQuotes: ["我负责签到和现场引导，将当天的签到表交给负责人核对。"],
				},
			],
		},
	},
};
