import { describe, expect, it } from "vite-plus/test";
import { studentResumeSample, toStudentCampusItem } from "@reactive-resume/schema/student-resume";
import {
	editableRefinementSchema,
	emptyDraft,
	layoutEditKey,
	parseWorkbenchDraft,
	upsertStudentExperienceItem,
} from "./draft";

describe("student workbench drafts", () => {
	it("limits each candidate to one to three bullets while preserving four-bullet single drafts", () => {
		const bullet = { text: "整理问卷", sourceQuotes: ["我整理了问卷"] };
		const legacy = { questions: [], bullets: [bullet, bullet, bullet, bullet] };
		expect(editableRefinementSchema.parse(legacy)).toEqual(legacy);
		for (const count of [0, 1, 3, 4]) {
			const group = { bullets: legacy.bullets.slice(0, count) };
			const result = editableRefinementSchema.safeParse({ ...group, questions: [], candidates: [group] });
			expect(result.success).toBe(count === 1 || count === 3);
		}
	});

	it("reads pre-selection drafts without dropping an open refinement", () => {
		const saved = parseWorkbenchDraft({
			...emptyDraft,
			step: "refine",
			selectedIds: undefined,
			selectedExperienceId: "competition",
			experiences: studentResumeSample.experiences,
			refinement: studentResumeSample.refinements.competition,
			answers: "问卷由队友设计。",
		});
		expect(saved?.selectedIds).toEqual([]);
		expect(saved?.selectedExperienceId).toBe("competition");
		expect(saved?.answers).toBe("问卷由队友设计。");
		expect(saved?.refinement).toEqual(studentResumeSample.refinements.competition);
	});

	it("isolates edits across documents and experiences", () => {
		const first = layoutEditKey("resume1", "competition");
		expect(first).not.toBe(layoutEditKey("resume2", "competition"));
		expect(first).not.toBe(layoutEditKey("resume1", "course-research"));
	});

	it("replaces a confirmed experience in place with its latest fields", () => {
		const campus = studentResumeSample.experiences.find((entry) => entry.type === "campus");
		if (!campus) throw new Error("Missing sample campus experience");
		const original = toStudentCampusItem(campus, [{ text: "旧文案", sourceQuotes: ["旧原话"] }]);
		const other = toStudentCampusItem({ ...campus, id: "other" }, []);
		const next = toStudentCampusItem(campus, [{ text: "更新文案", sourceQuotes: ["更新原话"] }]);
		const items = [other, original];

		upsertStudentExperienceItem(items, next);

		expect(items).toEqual([other, next]);
	});
});
