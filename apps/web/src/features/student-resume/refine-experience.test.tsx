// @vitest-environment happy-dom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { studentResumeSample, type SourceExperience } from "@reactive-resume/schema/student-resume";
import { RefineExperience } from "./refine-experience";

it("shows follow-up questions and supports supplementary answers and a manual draft", () => {
	const experience = studentResumeSample.experiences.find(
		(entry): entry is SourceExperience => entry.type === "project" || entry.type === "campus",
	);
	expect(experience).toBeDefined();
	if (!experience) return;

	const questions = ["本人完成了什么？", "结果如何？", "本人完成了什么？"];
	const change = vi.fn();
	const view = render(
		<RefineExperience
			experience={experience}
			draft={{ answers: "", refinement: { questions, bullets: [] } }}
			change={change}
			refining={false}
			onRefine={vi.fn()}
			onConfirm={vi.fn()}
		/>,
	);

	expect(screen.getAllByText("本人完成了什么？")).toHaveLength(1);
	expect(screen.getByText("结果如何？")).toBeInTheDocument();
	fireEvent.change(screen.getByLabelText("补充说明（可选）"), { target: { value: "我负责核对公开数据。" } });
	expect(change).toHaveBeenCalledWith({ answers: "我负责核对公开数据。" });

	fireEvent.click(screen.getByText("手写草稿"));
	expect(change).toHaveBeenLastCalledWith({
		refinement: {
			questions,
			bullets: [{ text: "", sourceQuotes: [experience.source] }],
		},
	});

	view.rerender(
		<RefineExperience
			experience={experience}
			draft={{
				answers: "我负责核对公开数据。",
				refinement: { questions, bullets: [{ text: "", sourceQuotes: [experience.source] }] },
			}}
			change={change}
			refining={false}
			onRefine={vi.fn()}
			onConfirm={vi.fn()}
		/>,
	);

	expect(screen.getAllByText(experience.source)).toHaveLength(2);
	fireEvent.change(screen.getByLabelText("候选文案"), { target: { value: "核对公开数据并整理结果。" } });
	expect(change).toHaveBeenLastCalledWith({
		refinement: {
			questions,
			bullets: [{ text: "核对公开数据并整理结果。", sourceQuotes: [experience.source] }],
		},
	});
});
