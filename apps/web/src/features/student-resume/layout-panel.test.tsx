// @vitest-environment happy-dom
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { studentResumeSample, type SourceExperience } from "@reactive-resume/schema/student-resume";
import { LayoutSelection } from "./layout-panel";

const mocks = vi.hoisted(() => ({
	experienceId: "course-research",
	experienceTitle: "新能源汽车行业课程报告",
	update: vi.fn(),
	setValue: vi.fn(),
	reset: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQuery: vi.fn(),
}));

vi.mock("@/features/career/hooks", () => ({
	useSessionDraft: () => ({ value: { answers: "", refinement: null }, setValue: mocks.setValue, reset: mocks.reset }),
}));

vi.mock("@/features/resume/builder/draft", () => ({
	useIsResumeLocked: () => true,
	useResumeData: () => ({
		sections: {
			experience: {
				items: [
					{
						id: mocks.experienceId,
						company: mocks.experienceTitle,
						description: "<ul><li>已确认文案</li></ul>",
					},
				],
			},
		},
	}),
	useUpdateResumeData: () => mocks.update,
}));

vi.mock("@/libs/orpc/client", () => ({
	orpc: { studentResume: { refine: { mutationOptions: (options: unknown) => options } } },
}));

it("disables refinement and ordering controls while the resume is locked", () => {
	const experience = studentResumeSample.experiences.find(
		(entry): entry is SourceExperience => entry.type === "project" || entry.type === "campus",
	);
	expect(experience).toBeDefined();
	if (!experience) return;

	render(
		<LayoutSelection
			resumeId="locked-resume"
			context={{ target: studentResumeSample.target, sample: true, experiences: [experience] }}
		/>,
	);

	expect(screen.getByText("编辑现有文案")).toBeDisabled();
	expect(screen.getByText("生成草稿")).toBeDisabled();
	expect(screen.getByLabelText(`移出：${experience.title}`)).toBeDisabled();
});
