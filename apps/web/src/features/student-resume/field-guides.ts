/**
 * 经历库四大板块的录入字段提示词：label 是字段名，placeholder 引导使用者该说什么。
 * 字段 key 用的是改造方案里的英文名，待 C 确认 schema 后统一对齐（判别联合 vs 独立 schema）。
 * 这里只列「使用者填写」的字段；AI 精修产物（技能的 refinedText、经历的 bullets）不在这里。
 */

import type { StudentExperience } from "@reactive-resume/schema/student-resume";

export type SectionKey = "education" | "project" | "campus" | "skill";

export type FieldGuide = {
	key: string;
	label: string;
	placeholder: string;
};

export type SectionGuide = {
	key: SectionKey;
	label: string;
	fields: FieldGuide[];
};

export const sectionGuides: SectionGuide[] = [
	{
		key: "education",
		label: "教育背景",
		fields: [
			{ key: "school", label: "学校", placeholder: "学校全称（如「示例大学」）" },
			{ key: "major", label: "专业", placeholder: "就读专业" },
			{ key: "degree", label: "学历", placeholder: "本科 / 硕士 / 专科" },
			{ key: "period", label: "时间", placeholder: "如「2024.09 至今」" },
			{ key: "coreCourses", label: "核心课程", placeholder: "主要课程，逗号分隔（如「宏观经济学、统计学」）" },
			{ key: "academicScore", label: "学业成绩", placeholder: "GPA 或排名（如「GPA 3.6/4.0」）" },
			{ key: "honors", label: "所获荣誉", placeholder: "奖学金、奖项（如「校一等奖学金」）" },
		],
	},
	{
		key: "project",
		label: "项目经历",
		fields: [
			{ key: "title", label: "项目名", placeholder: "项目 / 作品名称" },
			{ key: "role", label: "分工", placeholder: "你在项目里的角色" },
			{ key: "period", label: "时间", placeholder: "起止时间" },
			{ key: "deliverable", label: "产出成果", placeholder: "项目最终交付了什么" },
			{ key: "contribution", label: "个人贡献", placeholder: "你本人做了哪部分" },
			{ key: "source", label: "原话", placeholder: "口述这段经历，示例：「我们小组做了……我负责……最后交给了……」" },
		],
	},
	{
		key: "campus",
		label: "校园经历",
		fields: [
			{ key: "title", label: "职务/活动名", placeholder: "班长、社团负责人、志愿者……" },
			{ key: "organization", label: "所属组织", placeholder: "班级、社团、学生会（可选）" },
			{ key: "period", label: "时间", placeholder: "起止时间" },
			{ key: "deliverable", label: "产出成果", placeholder: "交付了什么" },
			{ key: "contribution", label: "个人贡献", placeholder: "你本人做了什么" },
			{ key: "source", label: "原话", placeholder: "口述，示例：「我担任班长，负责……还组织过……」" },
		],
	},
	{
		key: "skill",
		label: "技能",
		fields: [
			{ key: "name", label: "技能名", placeholder: "如「Excel」「Python」" },
			{ key: "level", label: "熟练度", placeholder: "熟练 / 掌握 / 入门" },
			{
				key: "source",
				label: "原话",
				placeholder: "口述会什么、到什么程度、在哪用过，示例：「我会用 Excel 做数据透视表，之前做课程报告用过」",
			},
		],
	},
];

/** The headline of an entry: education uses school, skill uses name, projects/campus use title. */
export function entryName(entry: StudentExperience): string {
	return entry.type === "education" ? entry.school : entry.type === "skill" ? entry.name : entry.title;
}

/** Read a string field off a 4-category entry without narrowing its discriminated union. */
export function fieldValue(entry: unknown, key: string): string {
	if (!entry || typeof entry !== "object") return "";
	const value = (entry as Record<string, unknown>)[key];
	return typeof value === "string" ? value : "";
}
