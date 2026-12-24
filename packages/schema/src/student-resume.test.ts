import { describe, expect, it } from "vite-plus/test";
import { resumeDataSchema } from "./resume/data";
import {
	confirmedExperienceSchema,
	studentLayoutSchema,
	studentResumeSample,
	toStudentResumeData,
} from "./student-resume";

describe("student resume shared sample", () => {
	it("maps all four selections, matches confirmations by type and id, and keeps sources private", () => {
		const project = studentResumeSample.experiences[0];
		if (!project) throw new Error("Missing sample project");
		const education = {
			type: "education" as const,
			id: "edu",
			school: "示例大学",
			major: "经济学",
			degree: "本科",
			period: "2024.09 至今",
			coreCourses: "统计学",
			academicScore: "GPA 3.6",
			honors: "一等奖学金",
		};
		const data = resumeDataSchema.parse(
			toStudentResumeData(
				studentResumeSample.profile,
				[
					education,
					{ ...education, id: "second", school: "第二学校", honors: "" },
					{ ...project, type: "project" },
					{ ...project, type: "campus", title: "迎新活动", organization: "" },
					{ type: "skill", id: "skill", name: "Excel", level: "熟练", source: "原话", refinedText: "未确认" },
				],
				[
					{ type: "campus", experienceId: project.id, bullets: [{ text: "现场引导", sourceQuotes: ["原话"] }] },
					{ type: "project", experienceId: project.id, bullets: [{ text: "整理<年报>", sourceQuotes: ["原话"] }] },
					{ type: "skill", experienceId: "skill", refinedText: "制作透视表" },
				],
			),
		);
		expect(data.sections.education.items.map((item) => item.school)).toEqual(["示例大学", "第二学校"]);
		expect(data.sections.education.items[0]).toMatchObject({
			area: "经济学",
			grade: "GPA 3.6",
			description: "<p>核心课程：统计学</p>",
		});
		expect(data.sections.projects.items[0]?.description).toContain("整理&lt;年报&gt;");
		expect(data.sections.experience.items[0]).toMatchObject({
			company: "迎新活动",
			description: "<ul><li>现场引导</li></ul>",
		});
		expect(data.collegeInformation?.map((row) => row.content)).toEqual(["一等奖学金", "制作透视表"]);
		expect(JSON.stringify(data)).not.toMatch(/原话|未确认/);
	});

	it("uses profile education and manual skill details when there is no confirmation", () => {
		const { profile } = studentResumeSample;
		const skill = {
			type: "skill" as const,
			id: "skill",
			name: "Excel",
			level: "熟练",
			source: "原话",
			refinedText: "未确认",
		};
		const data = toStudentResumeData(profile, [skill], []);
		expect(data.sections.education.items[0]?.school).toBe(profile.school);
		expect(data.collegeInformation?.[0]?.content).toBe("Excel · 熟练");
		const text = "中".repeat(1999) + "📊" + "文".repeat(2100);
		const long = toStudentResumeData(profile, [skill], [{ type: "skill", experienceId: skill.id, refinedText: text }]);
		expect(
			resumeDataSchema
				.parse(long)
				.collegeInformation?.map((row) => row.content)
				.join(""),
		).toBe(text);
	});

	it("keeps three source experiences and two role recommendations connected", () => {
		const experienceIds = new Set(studentResumeSample.experiences.map((experience) => experience.id));

		expect(studentResumeSample.experiences).toHaveLength(3);
		expect(studentResumeSample.recommendations).toHaveLength(2);
		expect(studentResumeSample.recommendations.every(({ experienceId }) => experienceIds.has(experienceId))).toBe(true);

		for (const experience of studentResumeSample.experiences) {
			const refinement = studentResumeSample.refinements[experience.id];
			expect(refinement).toBeDefined();
			for (const bullet of refinement?.bullets ?? []) {
				expect(bullet.sourceQuotes.length).toBeGreaterThan(0);
				expect(bullet.sourceQuotes.every((quote) => experience.source.includes(quote))).toBe(true);
			}
		}
	});

	it("converts confirmed copy only and escapes candidate HTML", () => {
		const experience = studentResumeSample.experiences[0];
		const second = studentResumeSample.experiences[1];
		if (!experience || !second) throw new Error("sample experiences are incomplete");
		const confirmed = confirmedExperienceSchema.parse({
			experienceId: experience.id,
			title: experience.title,
			role: experience.role,
			period: experience.period,
			bullets: [{ text: "查阅年报 <script>alert(1)</script>", sourceQuotes: [experience.source] }],
		});
		const data = toStudentResumeData(studentResumeSample.profile, [confirmed]);
		const education = data.sections.education.items;
		const entries = data.sections.experience.items;

		expect(education).toHaveLength(1);
		expect(entries).toHaveLength(1);
		expect(entries[0]?.id).toBe(experience.id);
		expect(entries[0]?.description).toContain("&lt;script&gt;");
		expect(entries[0]?.description).not.toContain("<script>");
		expect(JSON.stringify(data)).not.toContain(second.source);
	});

	it("keeps private layout sources separate from the ordered, confirmed document", () => {
		const { profile, target, experiences, refinements } = studentResumeSample;
		const layout = studentLayoutSchema.parse({ target, experiences, sample: true });
		const confirmed = layout.experiences
			.slice(0, 2)
			.reverse()
			.map((entry) =>
				confirmedExperienceSchema.parse({
					...entry,
					experienceId: entry.id,
					bullets: refinements[entry.id]?.bullets,
				}),
			);
		const document = toStudentResumeData(profile, confirmed);
		expect(document.sections.experience.items.map((item) => item.id)).toEqual(["competition", "course-research"]);
		for (const entry of layout.experiences) {
			expect(JSON.stringify(document)).not.toContain(entry.source);
		}
		expect(layout.experiences).toEqual(experiences);
		expect(toStudentResumeData(profile, []).sections.experience.items).toEqual([]);
	});
});
