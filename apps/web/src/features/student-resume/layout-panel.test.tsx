// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vite-plus/test";
import {
	studentResumeSample,
	toStudentResumeData,
	type StudentExperience,
} from "@reactive-resume/schema/student-resume";
import { refinementEditSchema, type RefinementEdit } from "./draft";
import { LayoutSelection } from "./layout-panel";

const mocks = vi.hoisted(() => ({
	experienceId: "course-research",
	experienceTitle: "新能源汽车行业课程报告",
	update: vi.fn(),
	setValue: vi.fn(),
	reset: vi.fn(),
	locked: true,
	data: undefined as ReturnType<typeof toStudentResumeData> | undefined,
	refinement: null as RefinementEdit["refinement"],
	mutate: vi.fn(),
	add: vi.fn(),
	save: vi.fn(),
	setQueryData: vi.fn(),
	library: vi.fn((): { data: StudentExperience[] } => ({ data: [] })),
	answers: "",
	revision: "",
}));

vi.mock("@tanstack/react-query", () => ({
	useMutation: () => ({ mutate: mocks.mutate, mutateAsync: mocks.add, isPending: false }),
	useQuery: mocks.library,
	useQueryClient: () => ({ setQueryData: mocks.setQueryData }),
}));

vi.mock("@/features/career/hooks", () => ({
	useSessionDraft: () => ({
		value: { answers: mocks.answers, refinement: mocks.refinement, revision: mocks.revision },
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
	savePendingChanges: mocks.save,
	useResumeStore: { getState: () => ({ resume: { id: "import", isLocked: mocks.locked } }) },
}));

vi.mock("@/libs/orpc/client", () => ({
	orpc: {
		studentResume: {
			refine: { mutationOptions: (options: unknown) => options },
			library: { queryOptions: () => ({}) },
			addToLayout: { mutationOptions: () => ({}) },
			layout: { queryKey: () => ["layout", "import"] },
		},
	},
}));

it("disables refinement and ordering controls while the resume is locked", () => {
	const experience = studentResumeSample.experiences.find((entry) => entry.type === "project");
	expect(experience).toBeDefined();
	if (!experience) return;

	render(
		<LayoutSelection
			resumeId="locked-resume"
			context={{ target: studentResumeSample.target, sample: true, experiences: [experience] }}
		/>,
	);

	expect(screen.queryByText("从经历库添加")).toBeNull();
	expect(screen.getByText("编辑现有文案")).toBeDisabled();
	expect(screen.getByText("生成草稿")).toBeDisabled();
	expect(screen.getByLabelText(`移出：${experience.title}`)).toBeDisabled();
});

it.each(["project", "legacy"] as const)("updates a %s project in its existing section", (mode) => {
	const source = studentResumeSample.experiences.find((entry) => entry.type === "project");
	if (!source) throw new Error("Missing sample project");
	const project = { ...source, type: "project" as const };
	const data = toStudentResumeData(studentResumeSample.profile, mode === "legacy" ? [] : [project], []);
	if (mode === "legacy")
		data.sections.experience.items.push({
			id: source.id,
			hidden: false,
			company: source.title,
			position: source.role,
			period: source.period,
			location: "",
			website: { url: "", label: "", inlineLink: false },
			description: "",
			roles: [],
		});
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
	const source = studentResumeSample.experiences.find((entry) => entry.type === "project");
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

it("lists all four categories and opens refinement only for projects and campus experiences", () => {
	const experiences = studentResumeSample.experiences;
	mocks.data = toStudentResumeData(studentResumeSample.profile, experiences, []);
	mocks.refinement = null;
	render(<LayoutSelection resumeId="four" context={{ target: "", sample: true, experiences }} />);
	expect(screen.getAllByRole("option")).toHaveLength(experiences.length);
	fireEvent.change(screen.getByLabelText("已选经历"), { target: { value: "education:education" } });
	expect(screen.queryByText("生成草稿")).toBeNull();
	fireEvent.change(screen.getByLabelText("已选经历"), { target: { value: "skill:skill-excel" } });
	expect(screen.queryByText("生成草稿")).toBeNull();
	expect(screen.getByText("在其他信息中编辑技能内容。")).toBeTruthy();
	fireEvent.change(screen.getByLabelText("已选经历"), { target: { value: "campus:campus-event" } });
	expect(screen.getByText("生成草稿")).toBeTruthy();
});

it("restores the chosen group, revises only its text and writes only that group", () => {
	const project = studentResumeSample.experiences.find((entry) => entry.type === "project");
	if (!project) throw new Error("Missing sample project");
	const context = { target: "市场研究", sample: false, experiences: [project] };
	const data = toStudentResumeData(studentResumeSample.profile, [project], []);
	mocks.data = data;
	mocks.locked = false;
	mocks.update.mockImplementation((edit) => edit(data));
	const first = [{ text: "第一组", sourceQuotes: [project.source] }];
	const second = [{ text: "第二组", sourceQuotes: [project.source] }];
	mocks.refinement = { questions: [], bullets: first, candidates: [{ bullets: first }, { bullets: second }] };
	mocks.answers = "补充事实";
	mocks.revision = "更简洁";
	const panel = <LayoutSelection resumeId="revision" context={context} />;
	const view = render(panel);
	fireEvent.click(screen.getByText("候选稿 2"));
	const applyChange = mocks.setValue.mock.lastCall?.[0];
	const restored = refinementEditSchema.parse(JSON.parse(JSON.stringify(applyChange(mocks))));
	expect(restored.refinement?.selectedIndex).toBe(1);
	mocks.refinement = restored.refinement;
	view.unmount();
	render(<LayoutSelection resumeId="revision" context={context} />);
	expect(screen.getByLabelText("候选文案")).toHaveValue("第二组");
	fireEvent.click(screen.getByText("按我的要求再改一次"));
	expect(mocks.mutate).toHaveBeenLastCalledWith({
		experience: project,
		target: context.target,
		answers: mocks.answers,
		revision: { instruction: "更简洁", previousBullets: ["第二组"] },
	});
	fireEvent.click(screen.getByText("确认加入简历"));
	expect(data.sections.projects.items).toHaveLength(1);
	expect(data.sections.projects.items[0]?.description).toContain("第二组");
	expect(data.sections.projects.items[0]?.description).not.toContain("第一组");
});

it("retries a failed selection without duplicating the saved interest and restores it on reload", async () => {
	const experiences = studentResumeSample.experiences;
	const context = { target: "", sample: false, experiences };
	const interest = { type: "interest" as const, id: "photo", name: "摄影", description: "人像、后期" };
	const next = { ...context, experiences: [...experiences, interest] };
	const data = toStudentResumeData(studentResumeSample.profile, experiences, []);
	mocks.data = data;
	mocks.locked = false;
	mocks.update.mockImplementation((edit) => edit(data));
	mocks.library.mockReturnValue({ data: [interest] });
	mocks.save.mockResolvedValue(true);
	mocks.add.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(next);
	const view = render(<LayoutSelection resumeId="import" context={context} />);
	for (let attempt = 1; attempt <= 2; attempt++) {
		fireEvent.click(screen.getByText("从经历库添加"));
		fireEvent.click(screen.getByRole("button", { name: "选择：摄影" }));
		await waitFor(() => expect(mocks.add).toHaveBeenCalledTimes(attempt));
		await waitFor(() => expect(screen.getByText("从经历库添加")).toBeEnabled());
	}
	expect(mocks.add).toHaveBeenCalledWith({ resumeId: "import", experience: interest });
	expect(mocks.setQueryData).toHaveBeenCalledWith(["layout", "import"], next);
	expect(data.sections.interests.items).toHaveLength(1);
	expect(data.sections.interests.items[0]).toMatchObject({ name: "摄影", keywords: ["人像", "后期"] });
	expect(data.metadata.layout.pages[0]?.main.filter((id) => id === "interests")).toHaveLength(1);
	view.unmount();
	mocks.data = structuredClone(data);
	render(<LayoutSelection resumeId="import" context={structuredClone(next)} />);
	expect(screen.getByRole("option", { name: "摄影" })).toBeInTheDocument();
	fireEvent.click(screen.getByText("从经历库添加"));
	expect(screen.getByRole("button", { name: "已选：摄影" })).toBeDisabled();
});

it("preserves manually edited profile education when adding another school", async () => {
	const project = studentResumeSample.experiences.find((entry) => entry.type === "project");
	const education = studentResumeSample.experiences.find((entry) => entry.type === "education");
	if (!project || !education) throw new Error("Missing sample entries");
	const context = { target: "", sample: false, experiences: [project] };
	const data = toStudentResumeData(studentResumeSample.profile, [project], []);
	const previous = data.sections.education.items[0];
	if (!previous) throw new Error("Missing profile education");
	previous.description = "手动填写的课程";
	mocks.data = data;
	mocks.locked = false;
	mocks.update.mockImplementation((edit) => edit(data));
	mocks.library.mockReturnValue({ data: [education] });
	mocks.save.mockResolvedValue(true);
	mocks.add.mockResolvedValue({ ...context, experiences: [project, education] });
	render(<LayoutSelection resumeId="import" context={context} />);
	fireEvent.click(screen.getByText("从经历库添加"));
	fireEvent.click(screen.getByRole("button", { name: "选择：" + education.school }));
	await waitFor(() => expect(mocks.add).toHaveBeenCalledWith({ resumeId: "import", experience: education }));
	expect(data.sections.education.items).toHaveLength(2);
	expect(data.sections.education.items[0]?.description).toBe("手动填写的课程");
	expect(data.sections.education.items[1]?.id).toBe(education.id);
});
