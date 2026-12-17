import type { WorkbenchDraft } from "./draft";
import type { Experience } from "@reactive-resume/schema/student-resume";
import { ORPCError } from "@orpc/client";
import { useRef, useState } from "react";
import { studentResumeSample } from "@reactive-resume/schema/student-resume";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { isNetworkError } from "@reactive-resume/utils/http";
import { splitExperiences } from "./split-experiences";
import { client } from "@/libs/orpc/client";

type ChangeDraft = (patch: Partial<WorkbenchDraft>) => void;

const experienceFields = [
	["title", "经历名称"],
	["role", "个人分工"],
	["period", "时间"],
	["contribution", "你做了什么"],
	["deliverable", "交付物或用途"],
] as const;

const emptyCandidate = () =>
	({
		id: crypto.randomUUID(),
		title: "",
		role: "",
		period: "",
		source: "",
		contribution: "",
		deliverable: "",
	}) satisfies Experience;

/** Only expected AI failures trigger the local fallback; any other error surfaces as a real bug. */
function isExpectedSplitError(error: unknown): boolean {
	if (error instanceof ORPCError) return true;
	if (error instanceof DOMException && error.name === "AbortError") return true;
	return isNetworkError(error);
}

export function ExperienceLibrary({
	draft,
	change,
	sample,
	onContinue,
	onSave,
	saving,
}: {
	draft: WorkbenchDraft;
	change: ChangeDraft;
	sample: boolean;
	onContinue: () => void;
	onSave?: ((experiences: Experience[]) => Promise<boolean>) | undefined;
	saving?: boolean;
}) {
	const input = draft.experienceInput;

	const pendingId = useRef<string | null>(null);
	const [mergeSelection, setMergeSelection] = useState<string[]>([]);
	const [splitting, setSplitting] = useState(false);

	async function addExperience(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!input.title.trim() || !input.source.trim()) return;
		const experience = {
			...input,
			id: (pendingId.current ??= crypto.randomUUID()),
			title: input.title.trim(),
			source: input.source.trim(),
		};
		if (onSave && !(await onSave([experience]))) return;
		pendingId.current = null;
		change({
			...(!onSave ? { experiences: [...draft.experiences, experience] } : {}),
			experienceInput: { title: "", role: "", period: "", source: "", contribution: "", deliverable: "" },
			addingExperience: false,
			recommendations: [],
		});
	}

	function loadSamples() {
		const byId = new Map(draft.experiences.map((item) => [item.id, item] as const));
		for (const item of studentResumeSample.experiences) if (!byId.has(item.id)) byId.set(item.id, item);
		change({
			profile: studentResumeSample.profile,
			experiences: [...byId.values()],
			target: draft.target.trim() || studentResumeSample.target,
			recommendations: [],
		});
	}

	function applyLocalSplit(text: string) {
		change({ candidates: splitExperiences(text), recommendations: [] });
		toast.add({ type: "info", description: "已用本地规则拆分，可以继续编辑。" });
	}

	async function splitText() {
		const text = draft.experienceText.trim();
		if (!text) return;
		setSplitting(true);
		try {
			const result = await client.studentResume.splitExperiences({ text });
			const experiences = result.experiences ?? [];
			if (experiences.length === 0) {
				applyLocalSplit(text);
				return;
			}
			change({
				candidates: experiences.map((item) => ({ ...item, id: crypto.randomUUID() })),
				recommendations: [],
			});
		} catch (error) {
			if (!isExpectedSplitError(error)) throw error;
			applyLocalSplit(text);
		} finally {
			setSplitting(false);
		}
	}

	function updateCandidate(id: string, patch: Partial<Experience>) {
		change({ candidates: draft.candidates.map((item) => (item.id === id ? { ...item, ...patch } : item)) });
	}

	function removeCandidate(id: string) {
		setMergeSelection((current) => current.filter((entry) => entry !== id));
		change({ candidates: draft.candidates.filter((item) => item.id !== id), recommendations: [] });
	}

	function splitCandidate(id: string) {
		const candidate = draft.candidates.find((item) => item.id === id);
		if (!candidate) return;
		const pieces = splitExperiences(candidate.source);
		if (pieces.length < 2) return;
		const next = [...draft.candidates];
		next.splice(
			draft.candidates.findIndex((item) => item.id === id),
			1,
			...pieces,
		);
		change({ candidates: next, recommendations: [] });
	}

	function addCandidate() {
		change({ candidates: [...draft.candidates, emptyCandidate()], recommendations: [] });
	}

	function toggleMerge(id: string) {
		setMergeSelection((current) =>
			current.includes(id) ? current.filter((entry) => entry !== id) : current.length < 2 ? [...current, id] : current,
		);
	}

	function mergeSelected() {
		const [firstId, secondId] = mergeSelection;
		if (!firstId || !secondId) return;
		const first = draft.candidates.find((item) => item.id === firstId);
		const second = draft.candidates.find((item) => item.id === secondId);
		if (!first || !second) return;
		const join = (...parts: string[]) => parts.filter(Boolean).join("；");
		const merged: Experience = {
			...first,
			title: [first.title, second.title].filter(Boolean).join("、") || first.title,
			role: join(first.role, second.role),
			period: join(first.period, second.period),
			source: [first.source, second.source].filter(Boolean).join(""),
			contribution: join(first.contribution, second.contribution),
			deliverable: join(first.deliverable, second.deliverable),
		};
		change({
			candidates: draft.candidates
				.map((item) => (item.id === firstId ? merged : item))
				.filter((item) => item.id !== secondId),
		});
		setMergeSelection([]);
	}

	async function saveCandidates() {
		const complete = draft.candidates.filter((item) => item.title.trim() && item.source.trim());
		if (!complete.length) return;
		if (onSave && !(await onSave(complete))) return;
		const remaining = draft.candidates.filter((item) => !(item.title.trim() && item.source.trim()));
		change({
			candidates: remaining,
			...(remaining.length === 0 ? { experienceText: "" } : {}),
			recommendations: [],
		});
		setMergeSelection([]);
	}

	const completeCount = draft.candidates.filter((item) => item.title.trim() && item.source.trim()).length;

	const hasAllSamples = studentResumeSample.experiences.every((sampleItem) =>
		draft.experiences.some((item) => item.id === sampleItem.id),
	);

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap gap-2">
				<Button variant="secondary" onClick={() => change({ addingExperience: !draft.addingExperience })}>
					{draft.addingExperience ? "收起录入" : "添加经历"}
				</Button>
				{sample && !hasAllSamples && (
					<Button variant="secondary" onClick={loadSamples}>
						载入三段样例
					</Button>
				)}
			</div>
			{!sample && (
				<section className="space-y-4 rounded-lg border border-line p-4">
					<h2 className="text-base font-semibold">从一段口述拆分经历</h2>
					<label htmlFor="experience-text" className="grid gap-1.5 text-sm font-medium">
						口述长文
						<Textarea
							id="experience-text"
							rows={5}
							maxLength={6_000}
							value={draft.experienceText}
							placeholder="粘贴你的一段口述，例如：我大一参加学院迎新，负责签到。后来参加市场调查比赛，负责整理问卷。上学期做新能源汽车行业报告，我负责查年报。"
							onChange={(event) => change({ experienceText: event.target.value })}
						/>
					</label>
					<div className="flex flex-wrap gap-2">
						<Button
							variant="secondary"
							loading={splitting}
							disabled={!draft.experienceText.trim()}
							onClick={() => void splitText()}
						>
							拆分成长文经历
						</Button>
						<Button variant="secondary" onClick={addCandidate}>
							手动补填一段
						</Button>
					</div>
					{draft.candidates.length > 0 && (
						<>
							<ul className="space-y-3">
								{draft.candidates.map((candidate) => (
									<li key={candidate.id} className="space-y-3 rounded-lg bg-sunken p-4">
										<div className="flex items-center justify-between gap-2">
											<label className="flex items-center gap-2 text-sm">
												<input
													type="checkbox"
													checked={mergeSelection.includes(candidate.id)}
													onChange={() => toggleMerge(candidate.id)}
												/>
												合并选中
											</label>
											<div className="flex gap-2">
												<Button variant="secondary" onClick={() => splitCandidate(candidate.id)}>
													拆开
												</Button>
												<Button variant="secondary" onClick={() => removeCandidate(candidate.id)}>
													删除
												</Button>
											</div>
										</div>
										<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
											{experienceFields.map(([key, label]) => (
												<label key={key} className="grid min-w-0 gap-1.5 text-sm font-medium">
													{label}
													<Input
														maxLength={
															key === "contribution" || key === "deliverable" ? 1_500 : key === "title" ? 160 : 120
														}
														value={candidate[key]}
														onChange={(event) =>
															updateCandidate(candidate.id, { [key]: event.target.value } as Partial<Experience>)
														}
													/>
												</label>
											))}
										</div>
										<label htmlFor={`candidate-source-${candidate.id}`} className="grid gap-1.5 text-sm font-medium">
											经历原话
											<Textarea
												id={`candidate-source-${candidate.id}`}
												rows={3}
												maxLength={6_000}
												value={candidate.source}
												onChange={(event) => updateCandidate(candidate.id, { source: event.target.value })}
											/>
										</label>
									</li>
								))}
							</ul>
							<div className="flex flex-wrap items-center gap-2">
								{mergeSelection.length === 2 && (
									<Button variant="secondary" onClick={mergeSelected}>
										合并这两段
									</Button>
								)}
								<Button disabled={saving || completeCount === 0} onClick={() => void saveCandidates()}>
									保存 {completeCount} 段到经历库
								</Button>
							</div>
							{draft.candidates.some((item) => !(item.title.trim() && item.source.trim())) && (
								<p className="text-sm text-ink-3">有经历缺少名称或原话，补齐后再保存；未填完整的不入库。</p>
							)}
						</>
					)}
				</section>
			)}
			{draft.addingExperience && (
				<form inert={saving} className="space-y-3 rounded-lg bg-sunken p-4" onSubmit={addExperience}>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						{experienceFields.map(([key, label]) => (
							<label key={key} className="grid min-w-0 gap-1.5 text-sm font-medium">
								{label}
								<Input
									required={key === "title"}
									maxLength={key === "contribution" || key === "deliverable" ? 1_500 : key === "title" ? 160 : 120}
									value={input[key]}
									onChange={(event) => change({ experienceInput: { ...input, [key]: event.target.value } })}
								/>
							</label>
						))}
					</div>
					<label htmlFor="experience-source" className="grid gap-1.5 text-sm font-medium">
						经历原话
						<Textarea
							id="experience-source"
							required
							rows={4}
							maxLength={6_000}
							value={input.source}
							placeholder="你当时做了什么、交付给谁？可以先记下自己的说法。"
							onChange={(event) => change({ experienceInput: { ...input, source: event.target.value } })}
						/>
					</label>
					<Button type="submit" disabled={saving || !input.title.trim() || !input.source.trim()}>
						保存到经历库
					</Button>
				</form>
			)}
			{draft.experiences.length === 0 && !draft.addingExperience && (
				<p className="text-sm text-ink-3">从课程、比赛、社团、兼职或实习中挑一段先记录。</p>
			)}
			{draft.experiences.length > 0 && (
				<>
					<ul className="divide-y divide-line border-y border-line">
						{draft.experiences.map((experience) => (
							<li key={experience.id} className="py-3">
								<details>
									<summary className="cursor-pointer text-sm font-medium break-words">{experience.title}</summary>
									<dl className="mt-2 space-y-1 text-sm">
										{experienceFields.slice(1).map(
											([key, label]) =>
												experience[key] && (
													<div key={key} className="flex gap-2">
														<dt className="shrink-0 text-ink-3">{label}</dt>
														<dd className="break-words whitespace-pre-wrap">{experience[key]}</dd>
													</div>
												),
										)}
									</dl>
									<blockquote className="mt-2 border-s-2 border-line-2 ps-3 text-sm break-words whitespace-pre-wrap text-ink-2">
										{experience.source}
									</blockquote>
								</details>
							</li>
						))}
					</ul>
					<Button onClick={onContinue}>填写目标岗位</Button>
				</>
			)}
		</div>
	);
}
