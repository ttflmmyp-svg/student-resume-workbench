import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
	confirmedDescription,
	studentResumeSample,
	toStudentExperienceItem,
	type SourceExperience,
	type StudentExperience,
	type StudentLayout,
} from "@reactive-resume/schema/student-resume";
import { Button } from "@reactive-resume/ui/components/button";
import { toast } from "@reactive-resume/ui/components/toast";
import { layoutEditKey, refinementEditSchema, selectedBullets, type RefinementEdit } from "./draft";
import { RefineExperience } from "./refine-experience";
import { useSessionDraft } from "@/features/career/hooks";
import { useIsResumeLocked, useResumeData, useUpdateResumeData } from "@/features/resume/builder/draft";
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

export function LayoutSelection({ resumeId, context }: { resumeId: string; context: StudentLayout }) {
	const experiences = context.experiences.filter(
		(entry): entry is SourceExperience => entry.type === "project" || entry.type === "campus",
	);
	const [activeId, setActiveId] = useState<string>();
	const current = context.experiences.find((entry) => entryKey(entry) === activeId) ?? context.experiences[0];
	const sections = useResumeData()?.sections;
	const locked = useIsResumeLocked();
	const update = useUpdateResumeData();
	if (!sections || !current) return null;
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
			<label className="grid gap-1 text-sm font-medium">
				已选经历
				<select
					className="bg-canvas rounded-md border border-line p-2"
					value={entryKey(current)}
					onChange={(event) => setActiveId(event.target.value)}
				>
					{context.experiences.map((entry) => (
						<option key={entryKey(entry)} value={entryKey(entry)}>
							{entry.type === "education"
								? entry.school || "教育背景"
								: entry.type === "skill"
									? entry.name
									: entry.title}
							{placed.some(
								(row) =>
									row.entry === entry && confirmed.some((item) => item.section === row.section && item.id === entry.id),
							)
								? "（已加入）"
								: ""}
						</option>
					))}
				</select>
			</label>
			{current.type === "project" || current.type === "campus" ? (
				<fieldset disabled={locked}>
					<LayoutEditor key={entryKey(current)} resumeId={resumeId} experience={current} context={context} />
				</fieldset>
			) : (
				<p className="text-sm text-ink-2">
					{current.type === "education" ? "在教育背景中编辑这条记录。" : "在其他信息中编辑技能内容。"}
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
