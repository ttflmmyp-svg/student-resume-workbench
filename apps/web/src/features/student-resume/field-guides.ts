/**
 * 经历库各板块的录入字段和回忆提示。
 * 这里只列「使用者填写」的字段；AI 精修产物（技能的 refinedText、经历的 bullets）不在这里。
 */

import type { StudentExperience } from "@reactive-resume/schema/student-resume";

export type SectionKey = StudentExperience["type"];

export type FieldGuide = {
	key: string;
	label: string;
	placeholder: string;
	hints?: string[];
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
			{ key: "school", label: "学校", placeholder: "学校全称（如「示例大学」）", hints: ["本科院校", "交换学校"] },
			{ key: "major", label: "专业", placeholder: "就读专业" },
			{ key: "degree", label: "学历", placeholder: "本科 / 硕士 / 专科" },
			{ key: "period", label: "时间", placeholder: "如「2024.09 至今」" },
			{
				key: "coreCourses",
				label: "核心课程",
				placeholder: "主要课程，逗号分隔（如「宏观经济学、统计学」）",
				hints: ["专业课", "实践课"],
			},
			{ key: "academicScore", label: "学业成绩", placeholder: "GPA 或排名（如「GPA 3.6/4.0」）" },
			{ key: "honors", label: "所获荣誉", placeholder: "奖学金、奖项（如「校一等奖学金」）" },
		],
	},
	{
		key: "project",
		label: "项目经历",
		fields: [
			{
				key: "title",
				label: "项目名",
				placeholder: "项目 / 作品名称",
				hints: ["课程报告", "比赛", "社团活动", "实习", "兼职"],
			},
			{ key: "role", label: "分工", placeholder: "你在项目里的角色", hints: ["组长", "成员", "负责人", "协助"] },
			{ key: "period", label: "时间", placeholder: "起止时间", hints: ["大一", "大二", "上学期", "假期"] },
			{
				key: "deliverable",
				label: "产出成果",
				placeholder: "项目最终交付了什么",
				hints: ["报告", "数据表", "方案", "交给谁"],
			},
			{
				key: "contribution",
				label: "个人贡献",
				placeholder: "你本人做了哪部分",
				hints: ["做了什么", "用了什么方法", "数据", "成果"],
			},
			{ key: "source", label: "原话", placeholder: "口述这段经历，示例：「我们小组做了……我负责……最后交给了……」" },
		],
	},
	{
		key: "campus",
		label: "校园经历",
		fields: [
			{
				key: "title",
				label: "职务/活动名",
				placeholder: "班长、社团负责人、志愿者……",
				hints: ["迎新", "招新", "志愿服务"],
			},
			{
				key: "organization",
				label: "所属组织",
				placeholder: "班级、社团、学生会（可选）",
				hints: ["班级", "社团", "学生会"],
			},
			{ key: "period", label: "时间", placeholder: "起止时间" },
			{ key: "deliverable", label: "产出成果", placeholder: "交付了什么", hints: ["活动方案", "签到表", "总结"] },
			{
				key: "contribution",
				label: "个人贡献",
				placeholder: "你本人做了什么",
				hints: ["负责环节", "活动规模", "解决的问题"],
			},
			{ key: "source", label: "原话", placeholder: "口述，示例：「我担任班长，负责……还组织过……」" },
		],
	},
	{
		key: "skill",
		label: "技能",
		fields: [
			{
				key: "name",
				label: "技能名",
				placeholder: "如「Excel」「Python」",
				hints: ["办公软件", "编程语言", "设计工具"],
			},
			{ key: "level", label: "熟练度", placeholder: "熟练 / 掌握 / 入门", hints: ["入门", "掌握", "熟练"] },
		],
	},
	{
		key: "interest",
		label: "兴趣特长",
		fields: [
			{
				key: "name",
				label: "兴趣特长名称",
				placeholder: "如摄影、自媒体运营或创业",
				hints: ["自媒体", "摄影", "运动", "自学技能", "创业", "副业"],
			},
			{
				key: "description",
				label: "补充说明",
				placeholder: "用逗号分隔关键词，如人像摄影、后期制作",
				hints: ["做了什么", "到什么程度", "成果"],
			},
		],
	},
];

export function entryName(entry: StudentExperience): string {
	return entry.type === "education" ? entry.school : "name" in entry ? entry.name : entry.title;
}

/** Read a string field without narrowing the discriminated union. */
export function fieldValue(entry: unknown, key: string): string {
	if (!entry || typeof entry !== "object") return "";
	const value = (entry as Record<string, unknown>)[key];
	return typeof value === "string" ? value : "";
}
