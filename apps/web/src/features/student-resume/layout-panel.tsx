import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import z from "zod";
import {
	studentResumeSample,
	toStudentExperienceItem,
	type SourceExperience,
	type StudentLayout,
} from "@reactive-resume/schema/student-resume";
import { Button } from "@reactive-resume/ui/components/button";
import { toast } from "@reactive-resume/ui/components/toast";
import { editableRefinementSchema, layoutEditKey, upsertStudentExperienceItem } from "./draft";
import { fieldValue } from "./field-guides";
import { RefineExperience } from "./refine-experience";
import { useSessionDraft } from "@/features/career/hooks";
import { useIsResumeLocked, useResumeData, useUpdateResumeData } from "@/features/resume/builder/draft";
import { getReadableErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const editSchema = z.object({ answers: z.string(), refinement: editableRefinementSchema.nullable() });
type Edit = z.infer<typeof editSchema>;
const emptyEdit: Edit = { answers: "", refinement: null };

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

export function LayoutSelection({ resumeId, context }: { resumeId: string; context: StudentLayout }) {
	const [activeId, setActiveId] = useState(context.experiences[0]?.id);
	const current = context.experiences.find((entry) => entry.id === activeId);
	const items = useResumeData()?.sections.experience.items ?? [];
	const locked = useIsResumeLocked();
	const update = useUpdateResumeData();
	const confirmed = items.filter((item) => context.experiences.some((entry) => entry.id === item.id));
	function move(id: string, nextId: string) {
		update((draft) => {
			const list = draft.sections.experience.items;
			const from = list.findIndex((item) => item.id === id);
			const to = list.findIndex((item) => item.id === nextId);
			if (from < 0 || to < 0) return;
			const entry = list.splice(from, 1)[0];
			if (entry) list.splice(to, 0, entry);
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
					value={activeId}
					onChange={(event) => setActiveId(event.target.value)}
				>
					{context.experiences.map((entry) => (
						<option key={entry.id} value={entry.id}>
							{entry.title}
							{items.some((item) => item.id === entry.id) ? "（已加入）" : ""}
						</option>
					))}
				</select>
			</label>
			{current && (
				<fieldset disabled={locked}>
					<LayoutEditor key={current.id} resumeId={resumeId} experience={current} context={context} />
				</fieldset>
			)}
			{confirmed.length > 0 && (
				<ol aria-label="简历经历顺序" className="space-y-2">
					{confirmed.map((item, index) => (
						<li key={item.id} className="flex flex-wrap items-center gap-2 text-sm">
							<span className="me-auto">{item.company}</span>
							{(["上移", "下移"] as const).map((label) => {
								const next = confirmed[index + (label === "上移" ? -1 : 1)];
								return (
									<Button
										key={label}
										size="sm"
										variant="secondary"
										disabled={locked || !next}
										aria-label={label + "：" + item.company}
										onClick={() => next && move(item.id, next.id)}
									>
										{label}
									</Button>
								);
							})}
							<Button
								size="sm"
								variant="danger-text"
								disabled={locked}
								aria-label={"移出：" + item.company}
								onClick={() =>
									update((draft) => {
										draft.sections.experience.items = draft.sections.experience.items.filter(
											(entry) => entry.id !== item.id,
										);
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
	const existing = useResumeData()?.sections.experience.items.find((entry) => entry.id === experience.id);
	const saved = useSessionDraft<Edit>(
		layoutEditKey(resumeId, experience.id),
		emptyEdit,
		(value) => editSchema.safeParse(value).data,
	);
	const change = (patch: Partial<Edit>) => saved.setValue((value) => ({ ...value, ...patch }));
	const refine = useMutation(
		orpc.studentResume.refine.mutationOptions({
			onSuccess: (refinement) => change({ refinement }),
			onError: (error) =>
				toast.add({ type: "error", description: getReadableErrorMessage(error, "精修失败，可以重试或手写草稿。") }),
		}),
	);
	function requestRefinement() {
		if (context.sample) {
			change({
				refinement: studentResumeSample.refinements[experience.id] ?? {
					questions: ["请补充本人完成的行动和产出。"],
					bullets: [],
				},
			});
		} else refine.mutate({ experience, target: context.target, answers: saved.value.answers });
	}
	function confirm() {
		const bullets = saved.value.refinement?.bullets.filter((bullet) => bullet.text.trim());
		if (!bullets?.length) return;
		const next = toStudentExperienceItem({
			experienceId: experience.id,
			title: experience.title,
			role: fieldValue(experience, "role"),
			period: experience.period,
			bullets,
		});
		update((draft) => {
			upsertStudentExperienceItem(draft.sections.experience.items, next);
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
				onConfirm={confirm}
			/>
		</>
	);
}
