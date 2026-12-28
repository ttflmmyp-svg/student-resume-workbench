import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { deriveCollegeInformation } from "@reactive-resume/resume/college-information";
import {
	confirmedDescription,
	studentResumeSample,
	toStudentExperienceItem,
	toStudentInterestItem,
	toStudentResumeData,
	type SourceExperience,
	type StudentExperience,
	type StudentLayout,
} from "@reactive-resume/schema/student-resume";
import { Button } from "@reactive-resume/ui/components/button";
import { toast } from "@reactive-resume/ui/components/toast";
import { emptyDraft, layoutEditKey, refinementEditSchema, selectedBullets, type RefinementEdit } from "./draft";
import { entryName } from "./field-guides";
import { LayoutLibraryPicker } from "./layout-library-picker";
import { RefineExperience } from "./refine-experience";
import { useSessionDraft } from "@/features/career/hooks";
import {
	savePendingChanges,
	useIsResumeLocked,
	useResumeData,
	useResumeStore,
	useUpdateResumeData,
} from "@/features/resume/builder/draft";
import { getReadableErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const emptyEdit: RefinementEdit = { answers: "", refinement: null };

export function StudentLayoutPanel({ resumeId }: { resumeId: string }) {
	const layout = useQuery(orpc.studentResume.layout.queryOptions({ input: { resumeId } }));
	if (layout.isError)
		return (
			<Button variant="secondary" onClick={() => void layout.refetch()}>
				重新加载选中的经历
			</Button>
		);
	return layout.data ? <LayoutSelection key={resumeId} resumeId={resumeId} context={layout.data} /> : null;
}

type Section = "experience" | "projects";
const entryKey = (entry: StudentExperience) => entry.type + ":" + entry.id;

function entrySection(entry: SourceExperience, sections: ResumeData["sections"], context: StudentLayout): Section {
	if (entry.type === "campus") return "experience";
	if (sections.projects.items.some((item) => item.id === entry.id)) return "projects";
	if (context.experiences.some((item) => "type" in item && item.type === "campus" && item.id === entry.id)) {
		return "projects";
	}
	// Projects in older resumes were saved in the experience section.
	return sections.experience.items.some((item) => item.id === entry.id) ? "experience" : "projects";
}

function insertExperience(draft: ResumeData, entry: StudentExperience, context: StudentLayout) {
	const { sections } = draft;
	if (entry.type === "interest") {
		const section = sections.interests;
		if (!section.items.some((item) => item.id === entry.id)) section.items.push(toStudentInterestItem(entry));
		section.title ||= "兴趣特长";
		section.hidden = false;
		const pages = draft.metadata.layout.pages;
		if (!pages.some((page) => page.main.includes("interests") || page.sidebar.includes("interests"))) {
			pages.at(-1)?.main.push("interests");
		}
		return;
	}
	if (entry.type === "education" || entry.type === "skill") {
		const mapped = toStudentResumeData(emptyDraft.profile, [entry], []);
		if (entry.type === "education" && !sections.education.items.some((item) => item.id === entry.id)) {
			// Profile-based education may already contain edits made in the builder.
			sections.education.items.push(...mapped.sections.education.items);
		}
		const rows = deriveCollegeInformation(draft);
		const additions = mapped.collegeInformation?.filter((row) => !rows.some((item) => item.id === row.id)) ?? [];
		if (additions.length) draft.collegeInformation = [...rows, ...additions];
		return;
	}
	const section = entrySection(entry, sections, context);
	if (sections[section].items.some((item) => item.id === entry.id)) return;
	const mapped = toStudentExperienceItem(entry);
	if (mapped.type === "project") sections.projects.items.push(mapped.item);
	if (mapped.type === "campus") sections.experience.items.push(mapped.item);
}

export function LayoutSelection({ resumeId, context }: { resumeId: string; context: StudentLayout }) {
	const experiences = context.experiences.filter(
		(entry): entry is SourceExperience => entry.type === "project" || entry.type === "campus",
	);
	const [activeId, setActiveId] = useState<string>();
	const current = context.experiences.find((entry) => entryKey(entry) === activeId) ?? context.experiences[0];
	const sections = useResumeData()?.sections;
	const locked = useIsResumeLocked();
	const update = useUpdateResumeData();
	const queryClient = useQueryClient();
	const add = useMutation(orpc.studentResume.addToLayout.mutationOptions());
	const [adding, setAdding] = useState(false);
	if (!sections || !current) return null;
	async function addExperience(experience: StudentExperience) {
		if (locked || adding || context.experiences.some((item) => entryKey(item) === entryKey(experience))) return;
		setAdding(true);
		try {
			update((draft) => insertExperience(draft, experience, context), { newStep: true });
			const saved = await savePendingChanges(resumeId);
			const resume = useResumeStore.getState().resume;
			if (!saved || resume?.id !== resumeId || resume.isLocked) {
				toast.add({ type: "error", description: "请先保存或解锁简历，再重试添加。" });
				return;
			}
			const next = await add.mutateAsync({ resumeId, experience });
			if (!next) throw new Error("简历的已选经历不可用。");
			queryClient.setQueryData(orpc.studentResume.layout.queryKey({ input: { resumeId } }), next);
			setActiveId(entryKey(experience));
		} catch {
			toast.add({ type: "error", description: "已选经历未能更新，请从经历库重新选择这条记录。" });
		} finally {
			setAdding(false);
		}
	}
	const placed = experiences.map((entry) => ({ entry, section: entrySection(entry, sections, context) }));
	const confirmed = (["experience", "projects"] as const).flatMap((section) =>
		sections[section].items
			.filter((item) => placed.some((row) => row.section === section && row.entry.id === item.id))
			.map((item) => ({ section, id: item.id, title: "company" in item ? item.company : item.name })),
	);
	function move(section: Section, id: string, nextId: string) {
		update((draft) => {
			const list = draft.sections[section].items;
			const from = list.findIndex((item) => item.id === id);
			const to = list.findIndex((item) => item.id === nextId);
			if (from < 0 || to < 0) return;
			if (section === "projects") {
				const projects = draft.sections.projects.items;
				projects.splice(to, 0, ...projects.splice(from, 1));
			} else {
				const entries = draft.sections.experience.items;
				entries.splice(to, 0, ...entries.splice(from, 1));
			}
		});
	}
	return (
		<section className="mb-4 space-y-4 rounded-lg border border-line bg-raised p-4" aria-label="经历精修">
			<h2 className="text-lg font-semibold">经历精修</h2>
			{context.target && (
				<p className="text-sm break-words whitespace-pre-wrap text-ink-2">目标岗位 · {context.target}</p>
			)}
			<div className="flex flex-wrap items-end gap-2">
				<label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
					已选经历
					<select
						className="bg-canvas rounded-md border border-line p-2"
						value={entryKey(current)}
						onChange={(event) => setActiveId(event.target.value)}
					>
						{context.experiences.map((entry) => (
							<option key={entryKey(entry)} value={entryKey(entry)}>
								{entryName(entry) || "教育背景"}
								{placed.some(
									(row) =>
										row.entry === entry &&
										confirmed.some((item) => item.section === row.section && item.id === entry.id),
								)
									? "（已加入）"
									: ""}
							</option>
						))}
					</select>
				</label>
				{!context.sample && !locked && (
					<LayoutLibraryPicker
						selected={context.experiences}
						disabled={adding || context.experiences.length >= 100}
						onSelect={addExperience}
					/>
				)}
			</div>
			{current.type === "project" || current.type === "campus" ? (
				<fieldset disabled={locked}>
					<LayoutEditor key={entryKey(current)} resumeId={resumeId} experience={current} context={context} />
				</fieldset>
			) : (
				<p className="text-sm text-ink-2">
					{current.type === "education"
						? "在教育背景中编辑这条记录。"
						: current.type === "interest"
							? "在兴趣特长中编辑这条记录。"
							: "在其他信息中编辑技能内容。"}
				</p>
			)}
			{confirmed.length > 0 && (
				<ol aria-label="简历经历顺序" className="space-y-2">
					{confirmed.map((item, index) => (
						<li key={item.section + ":" + item.id} className="flex flex-wrap items-center gap-2 text-sm">
							<span className="me-auto">{item.title}</span>
							{(["上移", "下移"] as const).map((label) => {
								const next = confirmed[index + (label === "上移" ? -1 : 1)];
								return (
									<Button
										key={label}
										size="sm"
										variant="secondary"
										disabled={locked || next?.section !== item.section}
										aria-label={label + "：" + item.title}
										onClick={() => next?.section === item.section && move(item.section, item.id, next.id)}
									>
										{label}
									</Button>
								);
							})}
							<Button
								size="sm"
								variant="danger-text"
								disabled={locked}
								aria-label={"移出：" + item.title}
								onClick={() =>
									update((draft) => {
										const items = draft.sections[item.section].items;
										const index = items.findIndex((entry) => entry.id === item.id);
										if (index >= 0) items.splice(index, 1);
									})
								}
							>
								移出
							</Button>
						</li>
					))}
				</ol>
			)}
		</section>
	);
}

function LayoutEditor({
	resumeId,
	experience,
	context,
}: {
	resumeId: string;
	experience: SourceExperience;
	context: StudentLayout;
}) {
	const update = useUpdateResumeData();
	const sections = useResumeData()?.sections;
	const existing = sections?.[entrySection(experience, sections, context)].items.find(
		(entry) => entry.id === experience.id,
	);
	const saved = useSessionDraft<RefinementEdit>(
		layoutEditKey(resumeId, experience.type === "campus" ? entryKey(experience) : experience.id),
		emptyEdit,
		(value) => refinementEditSchema.safeParse(value).data,
	);
	const change = (patch: Partial<RefinementEdit>) => saved.setValue((value) => ({ ...value, ...patch }));
	const refine = useMutation(
		orpc.studentResume.refine.mutationOptions({
			onSuccess: (refinement) => change({ refinement, revision: "" }),
			onError: (error) =>
				toast.add({ type: "error", description: getReadableErrorMessage(error, "精修失败，可以重试或手写草稿。") }),
		}),
	);
	function requestRefinement(instruction?: string) {
		if (context.sample) {
			change({
				refinement: studentResumeSample.refinements[experience.id] ?? {
					questions: ["请补充本人完成的行动和产出。"],
					bullets: [],
				},
			});
		} else {
			const input = { experience, target: context.target, answers: saved.value.answers };
			if (!instruction || !saved.value.refinement) {
				refine.mutate(input);
				return;
			}
			const previousBullets = selectedBullets(saved.value.refinement)
				.map((bullet) => bullet.text.trim())
				.filter(Boolean);
			const revisedInput = { ...input, revision: { instruction, previousBullets } };
			refine.mutate(revisedInput);
		}
	}
	function confirm() {
		const bullets =
			saved.value.refinement && selectedBullets(saved.value.refinement).filter((bullet) => bullet.text.trim());
		if (!bullets?.length) return;
		const next = toStudentExperienceItem(experience, { type: experience.type, experienceId: experience.id, bullets });
		if (next.type === "skill") return;
		update((draft) => {
			const section = entrySection(experience, draft.sections, context);
			const existing = draft.sections[section].items.find((item) => item.id === experience.id);
			if (existing) {
				existing.description =
					section === "experience" && next.type === "project" ? confirmedDescription(bullets) : next.item.description;
			} else if (next.type === "project") {
				draft.sections.projects.items.push(next.item);
			} else {
				draft.sections.experience.items.push(next.item);
			}
		});
		saved.reset();
		toast.add({ type: "success", description: "已更新简历正文。" });
	}
	return (
		<>
			{existing && !saved.value.refinement && (
				<Button
					variant="secondary"
					onClick={() => {
						const doc = new DOMParser().parseFromString(existing.description, "text/html");
						if (existing === sections?.projects.items.find((item) => item.id === experience.id)) {
							const role = doc.body.firstElementChild;
							if (role?.textContent.startsWith("项目分工：")) role.remove();
						}
						const lines = Array.from(doc.querySelectorAll("li"), (item) => item.textContent).filter(Boolean);
						const texts = lines.length ? lines : [doc.body.textContent];
						if (texts.length > 4 || texts.some((text) => text.length > 800)) {
							toast.add({ description: "这段正文超过精修字数，请在内容编辑栏继续编辑。" });
							return;
						}
						change({
							refinement: {
								questions: [],
								bullets: texts.map((text) => ({ text, sourceQuotes: [experience.source] })),
							},
						});
					}}
				>
					编辑现有文案
				</Button>
			)}
			<RefineExperience
				draft={saved.value}
				change={change}
				experience={experience}
				refining={refine.isPending}
				onRefine={requestRefinement}
				onRevise={!context.sample && saved.value.refinement?.candidates?.length ? requestRefinement : undefined}
				onConfirm={confirm}
			/>
		</>
	);
}
