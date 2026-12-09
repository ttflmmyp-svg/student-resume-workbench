import { useRef } from "react";
import type { WorkbenchDraft } from "./draft";
import type { Experience } from "@reactive-resume/schema/student-resume";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { studentResumeSample } from "@reactive-resume/schema/student-resume";

type ChangeDraft = (patch: Partial<WorkbenchDraft>) => void;

const experienceFields = [
	["title", "经历名称"],
	["role", "个人分工"],
	["period", "时间"],
	["contribution", "你做了什么"],
	["deliverable", "交付物或用途"],
] as const;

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
	onSave?: ((experience: Experience) => Promise<boolean>) | undefined;
	saving?: boolean;
}) {
	const input = draft.experienceInput;

	const pendingId = useRef<string | null>(null);

	async function addExperience(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!input.title.trim() || !input.source.trim()) return;
		const experience = { ...input, id: (pendingId.current ??= crypto.randomUUID()), title: input.title.trim(), source: input.source.trim() };
		if (onSave && !(await onSave(experience))) return;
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
			{draft.addingExperience && (
				<form inert={saving} className="space-y-3 rounded-lg bg-sunken p-4" onSubmit={addExperience}>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						{experienceFields.map(([key, label]) => (
							<label key={key} className="grid min-w-0 gap-1.5 text-sm font-medium">
								{label}
								<Input
									required={key === "title"}
									maxLength={
										key === "contribution" || key === "deliverable" ? 1_500 : key === "title" ? 160 : 120
									}
									value={input[key]}
									onChange={(event) => change({ experienceInput: { ...input, [key]: event.target.value } })}
								/>
							</label>
						))}
					</div>
					<label className="grid gap-1.5 text-sm font-medium">
						经历原话
						<Textarea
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
										{experienceFields.slice(1).map(([key, label]) => experience[key] && (
											<div key={key} className="flex gap-2">
												<dt className="shrink-0 text-ink-3">{label}</dt>
												<dd className="whitespace-pre-wrap break-words">{experience[key]}</dd>
											</div>
										))}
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

export function ChooseExperiences({
	draft,
	change,
	recommending,
	onRecommend,
	onChoose,
}: {
	draft: WorkbenchDraft;
	change: ChangeDraft;
	recommending: boolean;
	onRecommend: () => void;
	onChoose: (experience: Experience) => void;
}) {
	const reasons = new Map(draft.recommendations.map((item) => [item.experienceId, item.reason]));
	const recommended = draft.recommendations.flatMap((item) =>
		draft.experiences.filter((experience) => experience.id === item.experienceId),
	);
	const remaining = draft.experiences.filter((item) => !reasons.has(item.id));
	return (
		<div className="space-y-5">
			<label className="grid gap-1.5 text-sm font-medium">
				目标岗位或岗位描述
				<Textarea
					rows={4}
					maxLength={6_000}
					disabled={recommending}
					value={draft.target}
					placeholder="写下岗位名称，或贴出岗位要求。"
					onChange={(event) =>
						change({ target: event.target.value, recommendations: [], refinement: null, answers: "" })
					}
				/>
			</label>
			<Button
				disabled={!draft.target.trim() || draft.experiences.length === 0}
				loading={recommending}
				onClick={onRecommend}
			>
				推荐经历
			</Button>
			{draft.experiences.length === 0 ? (
				<p className="text-sm text-ink-3">先到经历库添加一段经历。</p>
			) : (
				<ul className="divide-y divide-line border-y border-line">
					{[...recommended, ...remaining].map((item) => (
						<li key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
							<div className="min-w-0 flex-1 basis-40">
								<p className="text-sm font-medium break-words">{item.title}</p>
								{reasons.get(item.id) && <p className="pt-1 text-sm break-words text-ink-3">{reasons.get(item.id)}</p>}
							</div>
							<Button
								variant="secondary"
								size="sm"
								disabled={recommending}
								aria-pressed={draft.selectedIds.includes(item.id)}
								aria-label={`选择：${item.title}`}
								onClick={() => onChoose(item)}
							>
								{draft.selectedIds.includes(item.id) ? "已选择" : "选择"}
							</Button>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}

export function RefineExperience({
	draft,
	change,
	experience,
	refining,
	onRefine,
	onConfirm,
}: {
	draft: Pick<WorkbenchDraft, "answers" | "refinement">;
	change: (patch: Partial<Pick<WorkbenchDraft, "answers" | "refinement">>) => void;
	experience: Experience;
	refining: boolean;
	onRefine: () => void;
	onConfirm: () => void;
}) {
	const refinement = draft.refinement;
	const hasCandidate = refinement?.bullets.some((bullet) => bullet.text.trim());
	return (
		<div className="space-y-5">
			<div>
				<h3 className="text-base font-semibold break-words">{experience.title}</h3>
				<details className="mt-2">
					<summary className="cursor-pointer text-sm font-medium">完整原话</summary>
					<blockquote className="mt-2 border-s-2 border-line-2 ps-3 text-sm break-words whitespace-pre-wrap text-ink-2">
						{experience.source}
					</blockquote>
				</details>
			</div>
			{Boolean(refinement?.questions.length) && (
				<ul className="list-disc space-y-1 border-s-2 border-line-2 ps-7 text-sm break-words text-ink-2">
					{[...new Set(refinement?.questions)].map((question) => (
						<li key={question}>{question}</li>
					))}
				</ul>
			)}
			<label className="grid gap-1.5 text-sm font-medium">
				补充说明（可选）
				<Textarea
					rows={3}
					maxLength={3_000}
					disabled={refining}
					value={draft.answers}
					onChange={(event) => change({ answers: event.target.value })}
				/>
			</label>
			<div className="flex flex-wrap gap-2">
				<Button loading={refining} onClick={onRefine}>
					生成草稿
				</Button>
				{(!refinement || refinement.bullets.length === 0) && (
					<Button
						variant="secondary"
						disabled={refining}
						onClick={() =>
							change({
								refinement: {
									questions: refinement?.questions ?? [],
									bullets: [{ text: "", sourceQuotes: [experience.source] }],
								},
							})
						}
					>
						手写草稿
					</Button>
				)}
			</div>
			{refinement && refinement.bullets.length > 0 && (
				<div className="space-y-4 border-t border-line pt-4">
					{refinement.bullets.map((bullet, index) => (
						<fieldset key={`candidate-${index}`} className="grid items-start gap-3 sm:grid-cols-2">
							<div className="min-w-0">
								<p className="mb-1.5 text-sm font-medium">原话依据</p>
								<blockquote className="space-y-2 border-s-2 border-line-2 ps-3 text-sm break-words text-ink-2">
									{[...new Set(bullet.sourceQuotes)].map((quote) => (
										<p key={quote}>{quote}</p>
									))}
								</blockquote>
							</div>
							<label className="grid min-w-0 gap-1.5 text-sm font-medium">
								候选文案
								<Textarea
									rows={4}
									maxLength={800}
									disabled={refining}
									value={bullet.text}
									onChange={(event) => {
										const text = event.target.value;
										change({
											refinement: {
												...refinement,
												bullets: refinement.bullets.map((entry, i) => (i === index ? { ...entry, text } : entry)),
											},
										});
									}}
								/>
							</label>
						</fieldset>
					))}
					<Button variant="soft" disabled={!hasCandidate || refining} onClick={onConfirm}>
						确认加入简历
					</Button>
				</div>
			)}
		</div>
	);
}
