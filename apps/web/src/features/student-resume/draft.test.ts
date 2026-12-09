import { describe, expect, it } from "vitest";
import { studentResumeSample } from "@reactive-resume/schema/student-resume";
import { emptyDraft, layoutEditKey, parseWorkbenchDraft } from "./draft";

describe("student workbench drafts", () => {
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
});
