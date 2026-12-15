import { describe, expect, it } from "vite-plus/test";
import { studentResumeSample, toStudentExperienceItem } from "@reactive-resume/schema/student-resume";
import { emptyDraft, layoutEditKey, parseWorkbenchDraft, upsertStudentExperienceItem } from "./draft";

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

	it("replaces a confirmed experience in place with its latest fields", () => {
		const original = toStudentExperienceItem({
			experienceId: "course-research",
			title: "旧标题",
			role: "旧角色",
			period: "旧时间",
			bullets: [{ text: "旧文案", sourceQuotes: ["旧原话"] }],
		});
		const other = toStudentExperienceItem({
			experienceId: "competition",
			title: "校园消费调查比赛",
			role: "数据整理成员",
			period: "2026.05",
			bullets: [{ text: "调查文案", sourceQuotes: ["调查原话"] }],
		});
		const next = toStudentExperienceItem({
			experienceId: "course-research",
			title: "新能源汽车行业课程报告",
			role: "课程小组成员",
			period: "2026.03–2026.04",
			bullets: [{ text: "更新文案", sourceQuotes: ["更新原话"] }],
		});
		const items = [other, original];

		upsertStudentExperienceItem(items, next);

		expect(items).toEqual([other, next]);
	});
});
