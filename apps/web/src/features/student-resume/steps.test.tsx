// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { studentResumeSample } from "@reactive-resume/schema/student-resume";
import { ChooseExperiences } from "./choose-experiences";
import { emptyDraft, sampleDraft } from "./draft";
import { ExperienceLibrary } from "./experience-library";
import { RefineExperience } from "./refine-experience";

it("passes the shared sample from entry to selection and requires explicit confirmation", () => {
	const change = vi.fn();
	const choose = vi.fn();
	const confirm = vi.fn();
	const { rerender } = render(
		<ExperienceLibrary draft={sampleDraft} change={change} sample onContinue={vi.fn()} />,
	);
	fireEvent.click(screen.getByText("载入三段样例"));
	expect(change).toHaveBeenCalledWith(expect.objectContaining({ experiences: studentResumeSample.experiences }));
	const draft = { ...sampleDraft, ...change.mock.calls[0]![0], recommendations: studentResumeSample.recommendations };
	rerender(
		<ChooseExperiences draft={draft} change={change} recommending={false} onChoose={choose} onRecommend={vi.fn()} />,
	);
	const entry = studentResumeSample.experiences[0]!;
	fireEvent.click(screen.getByLabelText("选择：" + entry.title));
	expect(choose).toHaveBeenCalledWith(entry);
	const refinement = studentResumeSample.refinements[entry.id]!;
	rerender(
		<RefineExperience experience={entry} draft={{ answers: "", refinement }} change={change}
			refining={false} onRefine={vi.fn()} onConfirm={confirm} />,
	);
	expect(screen.getByDisplayValue(refinement.bullets[0]!.text)).toBeInTheDocument();
	expect(confirm).not.toHaveBeenCalled();
	fireEvent.click(screen.getByText("确认加入简历"));
	expect(confirm).toHaveBeenCalledOnce();
});

it("keeps the same batch item id when a personal save fails and is retried", async () => {
	const change = vi.fn();
	const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
	const draft = { ...emptyDraft, addingExperience: true, experienceInput: studentResumeSample.experiences[0]! };
	const { container } = render(
		<ExperienceLibrary draft={draft} change={change} sample={false} onSave={save} onContinue={vi.fn()} />,
	);
	const form = container.querySelector("form")!;
	fireEvent.submit(form);
	await waitFor(() => expect(save).toHaveBeenCalledOnce());
	expect(change).not.toHaveBeenCalled();
	fireEvent.submit(form);
	await waitFor(() => expect(change).toHaveBeenCalledOnce());
	expect(save.mock.calls[0]![0]).toEqual([expect.objectContaining({ source: draft.experienceInput.source, id: expect.any(String) })]);
	expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
});
