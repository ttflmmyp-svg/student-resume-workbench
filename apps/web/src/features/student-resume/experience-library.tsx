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
	onSave?: ((experiences: Experience[]) => Promise<boolean>) | undefined;
	saving?: boolean;
}) {
	const input = draft.experienceInput;

	const pendingId = useRef<string | null>(null);

	async function addExperience(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!input.title.trim() || !input.source.trim()) return;
		const experience = { ...input, id: (pendingId.current ??= crypto.randomUUID()), title: input.title.trim(), source: input.source.trim() };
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
