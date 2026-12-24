// @vitest-environment happy-dom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import { studentResumeSample, toStudentResumeData } from "@reactive-resume/schema/student-resume";
import { LayoutSelection } from "./layout-panel";

const mocks = vi.hoisted(() => ({
	experienceId: "course-research",
	experienceTitle: "新能源汽车行业课程报告",
	update: vi.fn(),
	setValue: vi.fn(),
	reset: vi.fn(),
	locked: true,
	data: undefined as ReturnType<typeof toStudentResumeData> | undefined,
	refinement: null as null | { questions: string[]; bullets: { text: string; sourceQuotes: string[] }[] },
}));

vi.mock("@tanstack/react-query", () => ({
	useMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useQuery: vi.fn(),
}));

vi.mock("@/features/career/hooks", () => ({
	useSessionDraft: () => ({
		value: { answers: "", refinement: mocks.refinement },
		setValue: mocks.setValue,
		reset: mocks.reset,
	}),
}));

vi.mock("@/features/resume/builder/draft", () => ({
	useIsResumeLocked: () => mocks.locked,
	useResumeData: () =>
		mocks.data ?? {
			sections: {
				projects: { items: [] },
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
		},
	useUpdateResumeData: () => mocks.update,
}));

vi.mock("@/libs/orpc/client", () => ({
	orpc: { studentResume: { refine: { mutationOptions: (options: unknown) => options } } },
}));

it("disables refinement and ordering controls while the resume is locked", () => {
	const experience = studentResumeSample.experiences.at(0);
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

it.each(["project", "legacy"] as const)("updates a %s project in its existing section", (mode) => {
	const source = studentResumeSample.experiences[0];
	if (!source) throw new Error("Missing sample project");
	const project = { ...source, type: "project" as const };
	const data =
		mode === "legacy"
			? toStudentResumeData(studentResumeSample.profile, [{ ...source, experienceId: source.id, bullets: [] }])
			: toStudentResumeData(studentResumeSample.profile, [project], []);
	mocks.data = data;
	mocks.locked = false;
	mocks.refinement = { questions: [], bullets: [{ text: "更新正文", sourceQuotes: [source.source] }] };
	mocks.update.mockImplementation((edit) => edit(data));
	render(<LayoutSelection resumeId="demo" context={{ target: "", sample: true, experiences: [project] }} />);
	fireEvent.click(screen.getByText("确认加入简历"));
	const section = mode === "legacy" ? "experience" : "projects";
	expect(data.sections[section].items[0]?.description).toContain("更新正文");
	expect(data.sections.experience.items.length + data.sections.projects.items.length).toBe(1);
});

it("keeps a campus entry intact when its same-id project is removed and added back", () => {
	const source = studentResumeSample.experiences[0];
	if (!source) throw new Error("Missing sample project");
	const project = { ...source, type: "project" as const };
	const campus = { ...source, type: "campus" as const, title: "迎新活动", organization: "学生会" };
	const data = toStudentResumeData(studentResumeSample.profile, [project, campus], []);
	mocks.data = data;
	mocks.locked = false;
	mocks.refinement = { questions: [], bullets: [{ text: "项目正文", sourceQuotes: [source.source] }] };
	mocks.update.mockImplementation((edit) => edit(data));
	const panel = (
		<LayoutSelection resumeId="mixed" context={{ target: "", sample: true, experiences: [project, campus] }} />
	);
	const { rerender } = render(panel);
	fireEvent.click(screen.getByLabelText("移出：" + project.title));
	rerender(panel);
	fireEvent.click(screen.getByText("确认加入简历"));
	expect(data.sections.projects.items[0]?.description).toContain("项目正文");
	expect(data.sections.experience.items[0]?.description).toBe("");
});
