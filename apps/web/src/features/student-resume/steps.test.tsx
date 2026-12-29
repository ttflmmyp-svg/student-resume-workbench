// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { useState } from "react";
import {
	studentResumeSample,
	type ProjectExperience,
	type SourceExperience,
} from "@reactive-resume/schema/student-resume";
import { ChooseExperiences } from "./choose-experiences";
import { emptyDraft, sampleDraft, type WorkbenchDraft } from "./draft";
import { ExperienceLibrary } from "./experience-library";
import { RefineExperience } from "./refine-experience";

it("passes the shared sample from entry to selection and requires explicit confirmation", () => {
	const change = vi.fn();
	const choose = vi.fn();
	const confirm = vi.fn();
	const { rerender } = render(<ExperienceLibrary draft={sampleDraft} change={change} sample onContinue={vi.fn()} />);
	fireEvent.click(screen.getByText("载入三段样例"));
	expect(change).toHaveBeenCalledWith(expect.objectContaining({ experiences: studentResumeSample.experiences }));
	const draft = { ...sampleDraft, ...change.mock.calls[0]?.[0], recommendations: studentResumeSample.recommendations };
	rerender(
		<ChooseExperiences draft={draft} change={change} recommending={false} onChoose={choose} onRecommend={vi.fn()} />,
	);
	const entry = studentResumeSample.experiences.find(
		(entry): entry is SourceExperience => entry.type === "project" || entry.type === "campus",
	);
	if (!entry) throw new Error("sample has no source experience");
	fireEvent.click(screen.getByLabelText("选择：" + entry.title));
	expect(choose).toHaveBeenCalledWith(entry);
	const refinement = studentResumeSample.refinements[entry.id];
	if (!refinement) throw new Error("sample has no refinement for " + entry.id);
	rerender(
		<RefineExperience
			experience={entry}
			draft={{ answers: "", refinement }}
			change={change}
			refining={false}
			onRefine={vi.fn()}
			onConfirm={confirm}
		/>,
	);
	const firstBullet = refinement.bullets[0];
	if (!firstBullet) throw new Error("refinement has no bullets");
	expect(screen.getByDisplayValue(firstBullet.text)).toBeInTheDocument();
	expect(confirm).not.toHaveBeenCalled();
	fireEvent.click(screen.getByText("确认加入简历"));
	expect(confirm).toHaveBeenCalledOnce();
});

it("keeps the same batch item id when a personal save fails and is retried", async () => {
	const change = vi.fn();
	const save = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
	const project = studentResumeSample.experiences.find((entry): entry is ProjectExperience => entry.type === "project");
	if (!project) throw new Error("sample has no project experience");
	const experienceInput = {
		title: project.title,
		role: project.role,
		period: project.period,
		source: project.source,
		contribution: project.contribution,
		deliverable: project.deliverable,
	};
	const draft = { ...emptyDraft, addingExperience: true, experienceInput };
	const { container } = render(
		<ExperienceLibrary draft={draft} change={change} sample={false} onSave={save} onContinue={vi.fn()} />,
	);
	const form = container.querySelector("form");
	if (!form) throw new Error("no form found");
	fireEvent.submit(form);
	await waitFor(() => expect(save).toHaveBeenCalledOnce());
	expect(change).not.toHaveBeenCalled();
	fireEvent.submit(form);
	await waitFor(() => expect(change).toHaveBeenCalledOnce());
	expect(save.mock.calls[0]?.[0]).toEqual([
		expect.objectContaining({ source: draft.experienceInput.source, id: expect.any(String) }),
	]);
	expect(save.mock.calls[1]).toEqual(save.mock.calls[0]);
});

it("highlights the clicked hint and its field without changing the draft", () => {
	const change = vi.fn();
	const draft = { ...emptyDraft, interestInput: { name: "绘画", description: "水彩" } };
	render(<ExperienceLibrary draft={draft} change={change} sample={false} onContinue={vi.fn()} />);
	for (const [tab, hint, field] of [
		["项目经历", "课程报告", "项目名"],
		["项目经历", "当时做了什么", "经历原话"],
		["校园经历", "迎新", "职务/活动名"],
		["教育背景", "专业课", "核心课程"],
		["技能", "办公软件", "技能名"],
		["兴趣特长", "摄影", "兴趣特长名称"],
		["兴趣特长", "到什么程度", "补充说明"],
	] as const) {
		fireEvent.click(screen.getByRole("button", { name: tab }));
		const button = screen.getByRole("button", { name: hint });
		fireEvent.click(button);
		const input = screen.getByLabelText(field);
		expect(input).toHaveFocus();
		expect(button).toHaveAttribute("aria-pressed", "true");
		expect(input.closest(".ring-accent")).toBeInTheDocument();
	}
	expect(screen.getByLabelText("兴趣特长名称")).toHaveValue("绘画");
	expect(screen.getByLabelText("补充说明")).toHaveValue("水彩");
	fireEvent.blur(screen.getByLabelText("补充说明"));
	expect(screen.getByRole("button", { name: "到什么程度" })).toHaveAttribute("aria-pressed", "false");
	expect(screen.getByLabelText("补充说明").closest(".ring-accent")).toBeNull();
	expect(change).not.toHaveBeenCalled();
});

it.each(["切换类型", "删除当前经历"])("编辑项目时%s后保存不会覆盖原 ID", async (action) => {
	const project = studentResumeSample.experiences.find((entry): entry is ProjectExperience => entry.type === "project");
	if (!project) throw new Error("sample has no project experience");
	const update = vi.fn().mockResolvedValue(true);
	const save = vi.fn().mockResolvedValue(true);
	const remove = vi.fn().mockResolvedValue(true);
	const initialDraft: WorkbenchDraft = { ...emptyDraft, experiences: [project] };
	function Library() {
		const [draft, setDraft] = useState(initialDraft);
		return (
			<ExperienceLibrary
				draft={draft}
				change={(patch) => setDraft((current) => ({ ...current, ...patch }))}
				sample={false}
				onContinue={vi.fn()}
				onSave={save}
				onUpdate={update}
				onRemove={remove}
			/>
		);
	}
	render(<Library />);
	fireEvent.click(screen.getByText("编辑"));
	expect(screen.getByLabelText("经历原话")).toHaveValue(project.source);
	if (action === "切换类型") {
		fireEvent.click(screen.getByText("教育背景"));
		fireEvent.change(screen.getByLabelText("学校"), { target: { value: "示例大学" } });
	} else {
		fireEvent.click(screen.getByText("删除"));
		await waitFor(() => expect(remove).toHaveBeenCalledWith([project.id]));
	}
	fireEvent.click(screen.getByText("保存到经历库"));
	await waitFor(() => expect(save).toHaveBeenCalledOnce());
	expect(save.mock.calls[0]?.[0][0].id).not.toBe(project.id);
	expect(update).not.toHaveBeenCalled();
});
