import { describe, expect, it } from "vite-plus/test";
import {
	confirmedExperienceSchema,
	studentLayoutSchema,
	studentResumeSample,
	toStudentResumeData,
	type ProjectExperience,
} from "./student-resume";

describe("student resume shared sample", () => {
	it("keeps three source experiences and two role recommendations connected", () => {
		const sourceExperiences = studentResumeSample.experiences.filter(
			(experience) => experience.type === "project" || experience.type === "campus",
		);
		const experienceIds = new Set(studentResumeSample.experiences.map((experience) => experience.id));

		expect(sourceExperiences).toHaveLength(3);
		expect(studentResumeSample.recommendations).toHaveLength(2);
		expect(studentResumeSample.recommendations.every(({ experienceId }) => experienceIds.has(experienceId))).toBe(true);

		for (const experience of sourceExperiences) {
			const refinement = studentResumeSample.refinements[experience.id];
			expect(refinement).toBeDefined();
			for (const bullet of refinement?.bullets ?? []) {
				expect(bullet.sourceQuotes.length).toBeGreaterThan(0);
				expect(bullet.sourceQuotes.every((quote) => experience.source.includes(quote))).toBe(true);
			}
		}
	});

	it("converts confirmed copy only and escapes candidate HTML", () => {
		const projects = studentResumeSample.experiences.filter(
			(entry): entry is ProjectExperience => entry.type === "project",
		);
		const experience = projects[0];
		const second = projects[1];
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
		const sourceExperiences = experiences.filter((entry) => entry.type === "project" || entry.type === "campus");
		const layout = studentLayoutSchema.parse({ target, experiences: sourceExperiences, sample: true });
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
		expect(layout.experiences).toEqual(sourceExperiences);
		expect(toStudentResumeData(profile, []).sections.experience.items).toEqual([]);
	});
});
