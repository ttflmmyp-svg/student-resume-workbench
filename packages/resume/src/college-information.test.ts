import { describe, expect, it } from "vite-plus/test";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { deriveCollegeInformation } from "./college-information";

describe("college information", () => {
	it("derives positions, honors and skills for older resumes", () => {
		const data = structuredClone(defaultResumeData);
		data.sections.education.items = [
			{
				id: "education-1",
				hidden: false,
				school: "示例大学",
				degree: "本科",
				area: "市场营销",
				grade: "",
				location: "",
				period: "2022 - 2026",
				website: { url: "", label: "", inlineLink: false },
				description: "<p>获校级二等奖学金；担任学院学生会宣传部干事</p>",
			},
		];
		data.sections.skills.items = [
			{
				id: "skill-1",
				hidden: false,
				icon: "",
				iconColor: "",
				name: "数据分析",
				proficiency: "",
				level: 0,
				keywords: ["Excel", "SQL"],
			},
		];

		expect(deriveCollegeInformation(data).map(({ label, content }) => ({ label, content }))).toEqual([
			{ label: "学生职务", content: "学院学生会宣传部干事" },
			{ label: "荣誉奖项", content: "校级二等奖学金" },
			{ label: "工作技能", content: "Excel；SQL" },
		]);
	});

	it("uses editable information once the author has customized it", () => {
		const data = structuredClone(defaultResumeData);
		data.collegeInformation = [{ id: "custom-1", label: "个人特长", content: "摄影" }];

		expect(deriveCollegeInformation(data)).toEqual(data.collegeInformation);
	});
});
