import type { CandidateExperience, WorkbenchDraft } from "./draft";
import type {
	CampusExperience,
	EducationExperience,
	ExperienceBatch,
	ProjectExperience,
	SkillExperience,
	SourceExperience,
	StudentExperience,
} from "@reactive-resume/schema/student-resume";
import { ORPCError } from "@orpc/client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { studentResumeSample } from "@reactive-resume/schema/student-resume";
import { Button } from "@reactive-resume/ui/components/button";
import { Input } from "@reactive-resume/ui/components/input";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { toast } from "@reactive-resume/ui/components/toast";
import { isNetworkError } from "@reactive-resume/utils/http";
import { canDictate, dictate } from "./dictation";
import { entryName, fieldValue, sectionGuides, type SectionKey } from "./field-guides";
import { splitExperiences } from "./split-experiences";
import { client } from "@/libs/orpc/client";

type ChangeDraft = (patch: Partial<WorkbenchDraft>) => void;

/** Field definitions (label + placeholder) for one experience type, in display order. */
function fieldsFor(type: string) {
	return sectionGuides.find((guide) => guide.key === type)?.fields ?? [];
}

/** Only expected AI failures trigger the local fallback; any other error surfaces as a real bug. */
function isExpectedSplitError(error: unknown): boolean {
	if (error instanceof ORPCError) return true;
	if (error instanceof DOMException && error.name === "AbortError") return true;
	// No tested AI provider: the consent gate rejects before any data is sent, so fall back to local splitting.
	if (error instanceof Error && error.name === "NoAiProvider") return true;
	return isNetworkError(error);
}

/** A readable message for the browser dictation's error codes; the typed text is never touched. */
function dictationErrorText(error: string): string {
	switch (error) {
		case "not-allowed":
		case "audio-capture":
			return "麦克风权限被拒绝，可以手动输入文字。";
		case "no-speech":
			return "没有听到声音，请重试或手动输入。";
		case "network":
			return "语音识别网络失败，已保留文字，可手动输入。";
		default:
			return "听写失败，已保留文字，可手动输入。";
	}
}

/** 麦克风图标（内联 SVG，不引入图标库）。 */
function MicIcon() {
	return (
		<svg
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={2}
			strokeLinecap="round"
			strokeLinejoin="round"
			className="size-4"
			aria-hidden="true"
		>
			<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
			<path d="M19 10v2a7 7 0 0 1-14 0v-2" />
			<line x1="12" x2="12" y1="19" y2="22" />
		</svg>
	);
}

/** 把秒数格式化成 mm:ss，用于录音条实时计时。 */
function formatTime(totalSeconds: number) {
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = totalSeconds % 60;
	return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function ExperienceLibrary({
	draft,
	change,
	sample,
	onContinue,
	onSave,
	onSaveBatch,
	onUpdate,
	onRemove,
	saving,
}: {
	draft: WorkbenchDraft;
	change: ChangeDraft;
	sample: boolean;
	onContinue: () => void;
	onSave?: ((experiences: StudentExperience[]) => Promise<boolean>) | undefined;
	onSaveBatch?: ((batch: ExperienceBatch, experiences: StudentExperience[]) => Promise<number | null>) | undefined;
	onUpdate?: ((experiences: StudentExperience[]) => Promise<boolean>) | undefined;
	onRemove?: ((ids: string[]) => Promise<boolean>) | undefined;
	saving?: boolean;
}) {
	const [activeTab, setActiveTab] = useState<SectionKey>("project");
	const [editingId, setEditingId] = useState<string | null>(null);

	const pendingId = useRef<string | null>(null);
	const [mergeSelection, setMergeSelection] = useState<string[]>([]);
	const [splitting, setSplitting] = useState(false);
	const [dictating, setDictating] = useState(false);
	const [dictationText, setDictationText] = useState("");
	const dictationRef = useRef<{ stop: () => void; cancel: () => void } | null>(null);
	const [dictationSeconds, setDictationSeconds] = useState(0);
	// Latest draft.experienceText, so dictation appends to what's on screen right now.
	const experienceTextRef = useRef(draft.experienceText);

	// Keep the ref in sync outside render; reading/writing refs during render is disallowed.
	useEffect(() => {
		experienceTextRef.current = draft.experienceText;
	}, [draft.experienceText]);

	// Leaving the page mid-dictation cancels the session; typed text is never touched.
	useEffect(() => () => dictationRef.current?.cancel(), []);

	// 录音条计时：听写期间每秒 +1；归零在 startDictation 里做，结束/离开时 clearInterval。
	useEffect(() => {
		if (!dictating) return;
		const timer = window.setInterval(() => setDictationSeconds((seconds) => seconds + 1), 1_000);
		return () => window.clearInterval(timer);
	}, [dictating]);

	function switchTab(key: SectionKey) {
		if (key !== activeTab) setEditingId(null);
		const isSource = key === "project" || key === "campus";
		const currentType = draft.candidates[0]?.type;
		if (isSource && currentType && currentType !== key) {
			change({ candidates: [], experienceText: "", batchId: "" });
			setMergeSelection([]);
		}
		setActiveTab(key);
	}

	/** Saves one already-formed entry; returns true on success so callers can stop early on failure. */
	async function saveEntry(entry: StudentExperience, reset: Partial<WorkbenchDraft>) {
		if (onSave && !(await onSave([entry]))) return false;
		pendingId.current = null;
		change({
			...(!onSave ? { experiences: [...draft.experiences, entry] } : {}),
			...reset,
			recommendations: [],
		});
		return true;
	}

	/** Saves an entry as an update when editing, otherwise as a new entry. */
	async function saveOrUpdate(entry: StudentExperience, reset: Partial<WorkbenchDraft>) {
		if (editingId) {
			if (onUpdate && !(await onUpdate([entry]))) return false;
			pendingId.current = null;
			setEditingId(null);
			change({ ...reset, recommendations: [] });
			return true;
		}
		return saveEntry(entry, reset);
	}

	/** Loads an existing entry into the matching tab's form for editing. */
	function startEdit(experience: StudentExperience) {
		setActiveTab(experience.type);
		setEditingId(experience.id);
		if (experience.type === "education") {
			change({
				educationInput: {
					school: experience.school,
					major: experience.major,
					degree: experience.degree,
					period: experience.period,
					coreCourses: experience.coreCourses,
					academicScore: experience.academicScore,
					honors: experience.honors,
				},
			});
		} else if (experience.type === "project") {
			change({
				experienceInput: {
					title: experience.title,
					role: experience.role,
					period: experience.period,
					source: experience.source,
					contribution: experience.contribution,
					deliverable: experience.deliverable,
				},
			});
		} else if (experience.type === "campus") {
			change({
				campusInput: {
					title: experience.title,
					organization: experience.organization,
					period: experience.period,
					source: experience.source,
					contribution: experience.contribution,
					deliverable: experience.deliverable,
				},
			});
		} else if (experience.type === "interest") {
			change({ interestInput: { name: experience.name, description: experience.description } });
		} else {
			change({ skillInput: { name: experience.name, level: experience.level, source: "" } });
		}
	}

	/** Deletes an entry by id (local for sample mode, server otherwise). */
	async function removeEntry(id: string) {
		if (onRemove) {
			if (!(await onRemove([id]))) return;
		} else {
			change({ experiences: draft.experiences.filter((entry) => entry.id !== id) });
		}
		if (id === editingId) setEditingId(null);
	}

	function startDictation() {
		if (dictating || !canDictate()) return;
		setDictating(true);
		setDictationText("");
		setDictationSeconds(0);
		try {
			dictationRef.current = dictate({
				lang: "zh-CN",
				// onText/onStop 都是「累计全量」文字，直接整体赋值，不能 += 追加（见 dictation.ts）。
				onText: setDictationText,
				onStop: (text) => {
					const finalText = text.trim();
					if (finalText) {
						const existing = experienceTextRef.current.trim();
						change({ experienceText: existing ? `${existing}\n${finalText}` : finalText });
					}
					setDictating(false);
					setDictationText("");
					dictationRef.current = null;
				},
				onError: (error) => {
					// 三种失败都只提示、保留已输入文字，绝不清空 draft.experienceText。
					toast.add({ type: "error", description: dictationErrorText(error) });
					setDictating(false);
					setDictationText("");
					dictationRef.current = null;
				},
			});
		} catch {
			toast.add({ type: "error", description: "当前浏览器无法听写，请手动输入。" });
			setDictating(false);
			setDictationText("");
			dictationRef.current = null;
		}
	}

	function stopDictation() {
		dictationRef.current?.stop();
	}

	function cancelDictation() {
		dictationRef.current?.cancel();
		setDictating(false);
		setDictationText("");
		dictationRef.current = null;
	}

	async function saveProject(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const input = draft.experienceInput;
		if (!input.title.trim() || !input.source.trim()) return;
		const entry: ProjectExperience = {
			...input,
			type: "project",
			id: editingId ?? (pendingId.current ??= crypto.randomUUID()),
			title: input.title.trim(),
			source: input.source.trim(),
		};
		await saveOrUpdate(entry, {
			experienceInput: { title: "", role: "", period: "", source: "", contribution: "", deliverable: "" },
		});
	}

	async function saveCampus(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const input = draft.campusInput;
		if (!input.title.trim() || !input.source.trim()) return;
		const entry: CampusExperience = {
			...input,
			type: "campus",
			id: editingId ?? (pendingId.current ??= crypto.randomUUID()),
			title: input.title.trim(),
			source: input.source.trim(),
		};
		await saveOrUpdate(entry, {
			campusInput: { title: "", organization: "", period: "", source: "", contribution: "", deliverable: "" },
		});
	}

	async function saveEducation(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const input = draft.educationInput;
		if (!input.school.trim()) return;
		const entry: EducationExperience = {
			...input,
			type: "education",
			id: editingId ?? (pendingId.current ??= crypto.randomUUID()),
			school: input.school.trim(),
		};
		await saveOrUpdate(entry, {
			educationInput: { school: "", major: "", degree: "", period: "", coreCourses: "", academicScore: "", honors: "" },
		});
	}

	async function saveSkill() {
		const input = draft.skillInput;
		if (!input.name.trim()) return;
		const entry: SkillExperience = {
			...input,
			type: "skill",
			id: editingId ?? (pendingId.current ??= crypto.randomUUID()),
			name: input.name.trim(),
			source: "",
			refinedText: "",
		};
		await saveOrUpdate(entry, { skillInput: { name: "", level: "", source: "" } });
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

	function applyLocalSplit(text: string, batchId: string, type: "project" | "campus") {
		change({ batchId, candidates: splitExperiences(text, type), recommendations: [] });
		toast.add({ type: "info", description: "已用本地规则拆分，可以继续编辑。" });
	}

	async function splitText() {
		const text = draft.experienceText.trim();
		if (!text) return;
		const type = activeTab === "campus" ? "campus" : "project";
		setSplitting(true);
		const batchId = crypto.randomUUID();
		try {
			const result = await client.studentResume.splitExperiences({ text, type });
			const experiences = result.experiences ?? [];
			if (experiences.length === 0) {
				applyLocalSplit(text, batchId, type);
				return;
			}
			change({
				batchId,
				candidates: experiences.map((item) => ({ ...item, id: crypto.randomUUID() })),
				recommendations: [],
			});
		} catch (error) {
			if (!isExpectedSplitError(error)) throw error;
			applyLocalSplit(text, batchId, type);
		} finally {
			setSplitting(false);
		}
	}

	function updateCandidate(id: string, patch: Partial<SourceExperience>) {
		change({
			candidates: draft.candidates.map((item) =>
				item.id === id ? ({ ...item, ...patch } as CandidateExperience) : item,
			),
		});
	}

	function removeCandidate(id: string) {
		setMergeSelection((current) => current.filter((entry) => entry !== id));
		change({ candidates: draft.candidates.filter((item) => item.id !== id), recommendations: [] });
	}

	function splitCandidate(id: string) {
		const candidate = draft.candidates.find((item) => item.id === id);
		if (!candidate) return;
		const pieces = splitExperiences(candidate.source, candidate.type);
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
		const type = activeTab === "campus" ? "campus" : "project";
		const candidate: SourceExperience =
			type === "project"
				? {
						type: "project",
						id: crypto.randomUUID(),
						title: "",
						role: "",
						period: "",
						source: "",
						contribution: "",
						deliverable: "",
					}
				: {
						type: "campus",
						id: crypto.randomUUID(),
						title: "",
						organization: "",
						period: "",
						source: "",
						contribution: "",
						deliverable: "",
					};
		change({ candidates: [...draft.candidates, candidate as CandidateExperience], recommendations: [] });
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
		const merged: SourceExperience = {
			...first,
			title: [first.title, second.title].filter(Boolean).join("、") || first.title,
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
		const batchId = draft.batchId || crypto.randomUUID();
		if (onSaveBatch) {
			if (!draft.batchId) change({ batchId });
			const saved = await onSaveBatch({ id: batchId, text: draft.experienceText }, complete);
			if (saved == null) return;
		} else if (onSave && !(await onSave(complete))) return;
		const remaining = draft.candidates.filter((item) => !(item.title.trim() && item.source.trim()));
		change({
			candidates: remaining,
			...(remaining.length === 0 ? { experienceText: "", batchId: "" } : {}),
			recommendations: [],
		});
		setMergeSelection([]);
	}

	const completeCount = draft.candidates.filter((item) => item.title.trim() && item.source.trim()).length;

	const hasAllSamples = studentResumeSample.experiences.every((sampleItem) =>
		draft.experiences.some((item) => item.id === sampleItem.id),
	);

	const sourceTab = activeTab === "project" || activeTab === "campus";
	const sourceType: "project" | "campus" = activeTab === "campus" ? "campus" : "project";

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap gap-2">
				{sectionGuides.map((guide) => (
					<Button
						key={guide.key}
						variant={activeTab === guide.key ? "primary" : "secondary"}
						onClick={() => switchTab(guide.key)}
					>
						{guide.label}
					</Button>
				))}
				{sample && !hasAllSamples && (
					<Button variant="secondary" onClick={loadSamples}>
						载入三段样例
					</Button>
				)}
			</div>

			{!sample && activeTab === "education" && (
				<form inert={saving} className="space-y-3 rounded-lg bg-sunken p-4" onSubmit={saveEducation}>
					<EntryFields
						fields={fieldsFor("education")}
						values={draft.educationInput}
						onChange={(key, value) => change({ educationInput: { ...draft.educationInput, [key]: value } })}
					/>
					<Button type="submit" disabled={saving || !draft.educationInput.school.trim()}>
						保存到经历库
					</Button>
				</form>
			)}

			{!sample && activeTab === "interest" && (
				<form
					inert={saving}
					className="space-y-3 rounded-lg bg-sunken p-4"
					onSubmit={(event) => {
						event.preventDefault();
						const name = draft.interestInput.name.trim();
						if (!name) return;
						void saveOrUpdate(
							{
								type: "interest",
								id: editingId ?? (pendingId.current ??= crypto.randomUUID()),
								name,
								description: draft.interestInput.description.trim(),
							},
							{ interestInput: { name: "", description: "" } },
						);
					}}
				>
					<EntryFields
						fields={fieldsFor("interest")}
						values={draft.interestInput}
						onChange={(key, value) => change({ interestInput: { ...draft.interestInput, [key]: value } })}
					/>
					<Button type="submit" disabled={saving || !draft.interestInput.name.trim()}>
						保存到经历库
					</Button>
				</form>
			)}

			{!sample && activeTab === "skill" && (
				<div className="space-y-4 rounded-lg bg-sunken p-4">
					<EntryFields
						fields={fieldsFor("skill")}
						values={draft.skillInput}
						onChange={(key, value) => change({ skillInput: { ...draft.skillInput, [key]: value } })}
					/>
					<Button disabled={saving || !draft.skillInput.name.trim()} onClick={() => void saveSkill()}>
						保存到经历库
					</Button>
				</div>
			)}

			{!sample && sourceTab && (
				<>
					<section className="space-y-4 rounded-lg border border-line p-4">
						<h2 className="text-base font-semibold">
							从一段口述拆分{sourceType === "campus" ? "校园经历" : "项目经历"}
						</h2>
						<div className="relative">
							<label htmlFor="experience-text" className="grid gap-1.5 text-sm font-medium">
								口述长文
								<Textarea
									id="experience-text"
									rows={5}
									maxLength={6_000}
									value={draft.experienceText}
									placeholder="粘贴你的一段口述，例如：我大一参加学院迎新，负责签到。后来参加市场调查比赛，负责整理问卷。上学期做新能源汽车行业报告，我负责查年报。"
									onChange={(event) => change({ experienceText: event.target.value })}
									className="pe-12"
								/>
							</label>
							{canDictate() && !dictating && (
								<Button
									variant="ghost"
									size="icon"
									aria-label="开始听写"
									title="开始听写"
									onClick={startDictation}
									className="absolute right-2 bottom-2"
								>
									<MicIcon />
								</Button>
							)}
							{dictating && (
								<div className="absolute right-2 bottom-2 flex items-center gap-2 rounded-full bg-sunken py-1.5 ps-3 pe-1.5 shadow-sm">
									<MicIcon />
									<span className="min-w-11 text-center text-sm text-ink-2 tabular-nums">
										{formatTime(dictationSeconds)}
									</span>
									<button
										type="button"
										aria-label="取消听写"
										title="取消听写"
										onClick={cancelDictation}
										className="grid size-6 place-items-center rounded-full text-ink-3 transition-colors hover:bg-raised hover:text-ink"
									>
										×
									</button>
									<button
										type="button"
										aria-label="完成听写"
										title="完成听写"
										onClick={stopDictation}
										className="grid size-6 place-items-center rounded-full text-accent-text transition-colors hover:bg-raised"
									>
										✓
									</button>
								</div>
							)}
						</div>
						{canDictate() && (
							<span className="text-xs text-ink-3">浏览器可能把音频发送给识别服务，本应用不保存录音。</span>
						)}
						{dictating && <p className="text-sm whitespace-pre-wrap text-ink-2">{dictationText || "正在听写…"}</p>}
						<div className="flex flex-wrap gap-2">
							<Button
								variant="secondary"
								loading={splitting}
								disabled={!draft.experienceText.trim()}
								onClick={() => void splitText()}
							>
								一键拆分经历
							</Button>
							<Button variant="secondary" onClick={addCandidate}>
								手动补填一段
							</Button>
						</div>
						<p className="text-xs text-ink-3">
							未配置 AI 时用本地规则拆分。配置后拆分更智能，也可用于推荐岗位和精修文案。
							<a className="text-accent-text hover:underline" href="/dashboard/settings/ai">
								去配置
							</a>
						</p>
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
												{fieldsFor(candidate.type)
													.filter((field) => field.key !== "source")
													.map((field) => {
														const long = field.key === "contribution" || field.key === "deliverable";
														const value = fieldValue(candidate, field.key);
														return (
															<label key={field.key} className="grid min-w-0 gap-1.5 text-sm font-medium">
																{field.label}
																{long ? (
																	<Textarea
																		rows={3}
																		maxLength={1_500}
																		value={value}
																		onChange={(event) =>
																			updateCandidate(candidate.id, {
																				[field.key]: event.target.value,
																			} as Partial<SourceExperience>)
																		}
																	/>
																) : (
																	<Input
																		maxLength={field.key === "title" ? 160 : 120}
																		value={value}
																		onChange={(event) =>
																			updateCandidate(candidate.id, {
																				[field.key]: event.target.value,
																			} as Partial<SourceExperience>)
																		}
																	/>
																)}
															</label>
														);
													})}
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

					<form
						inert={saving}
						className="space-y-3 rounded-lg bg-sunken p-4"
						onSubmit={activeTab === "campus" ? saveCampus : saveProject}
					>
						<EntryFields
							fields={fieldsFor(sourceType).filter((field) => field.key !== "source")}
							values={sourceType === "campus" ? draft.campusInput : draft.experienceInput}
							onChange={(key, value) =>
								sourceType === "campus"
									? change({ campusInput: { ...draft.campusInput, [key]: value } })
									: change({ experienceInput: { ...draft.experienceInput, [key]: value } })
							}
						/>
						<FieldHints key={sourceType} fieldId="experience-source" hints={["当时做了什么", "交付给谁"]}>
							<label htmlFor="experience-source" className="grid gap-1.5 text-sm font-medium">
								经历原话
								<Textarea
									id="experience-source"
									required
									rows={4}
									maxLength={6_000}
									value={sourceType === "campus" ? draft.campusInput.source : draft.experienceInput.source}
									placeholder="你当时做了什么、交付给谁？可以先记下自己的说法。"
									onChange={(event) =>
										sourceType === "campus"
											? change({ campusInput: { ...draft.campusInput, source: event.target.value } })
											: change({ experienceInput: { ...draft.experienceInput, source: event.target.value } })
									}
								/>
							</label>
						</FieldHints>
						<Button
							type="submit"
							disabled={
								saving ||
								(sourceType === "campus"
									? !draft.campusInput.title.trim() || !draft.campusInput.source.trim()
									: !draft.experienceInput.title.trim() || !draft.experienceInput.source.trim())
							}
						>
							保存到经历库
						</Button>
					</form>
				</>
			)}

			{draft.experiences.length === 0 && (
				<p className="text-sm text-ink-3">从课程、比赛、社团、兼职或实习中挑一段先记录。</p>
			)}
			{draft.experiences.length > 0 && (
				<>
					<ul className="divide-y divide-line border-y border-line">
						{draft.experiences.map((experience) => {
							const source = fieldValue(experience, "source");
							return (
								<li key={experience.id} className="py-3">
									<details>
										<summary className="flex cursor-pointer items-center justify-between gap-2 text-sm font-medium break-words">
											<span>{entryName(experience)}</span>
											<div className="flex shrink-0 gap-2">
												<Button
													variant="secondary"
													size="sm"
													onClick={(event) => {
														event.preventDefault();
														event.stopPropagation();
														startEdit(experience);
													}}
												>
													编辑
												</Button>
												<Button
													variant="danger-text"
													size="sm"
													onClick={(event) => {
														event.preventDefault();
														event.stopPropagation();
														void removeEntry(experience.id);
													}}
												>
													删除
												</Button>
											</div>
										</summary>
										<dl className="mt-2 space-y-1 text-sm">
											{fieldsFor(experience.type)
												.filter(
													(field) =>
														field.key !== "source" &&
														field.key !== "title" &&
														field.key !== "school" &&
														field.key !== "name",
												)
												.map((field) => {
													const value = fieldValue(experience, field.key);
													return value ? (
														<div key={field.key} className="flex gap-2">
															<dt className="shrink-0 text-ink-3">{field.label}</dt>
															<dd className="break-words whitespace-pre-wrap">{value}</dd>
														</div>
													) : null;
												})}
										</dl>
										{source && (
											<blockquote className="mt-2 border-s-2 border-line-2 ps-3 text-sm break-words whitespace-pre-wrap text-ink-2">
												{source}
											</blockquote>
										)}
									</details>
								</li>
							);
						})}
					</ul>
					<Button onClick={onContinue}>填写目标岗位</Button>
				</>
			)}
		</div>
	);
}

function FieldHints({
	fieldId,
	hints,
	children,
}: {
	fieldId: string;
	hints: string[] | undefined;
	children: ReactNode;
}) {
	const [activeHint, setActiveHint] = useState<string>();
	return (
		<div
			className="grid min-w-0 content-start gap-1.5"
			onBlur={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget)) setActiveHint(undefined);
			}}
		>
			<div className={activeHint ? "rounded-md ring-2 ring-accent ring-offset-2 ring-offset-sunken" : undefined}>
				{children}
			</div>
			{hints && (
				<div className="flex flex-wrap gap-1">
					{hints.map((hint) => (
						<button
							key={hint}
							type="button"
							aria-controls={fieldId}
							aria-pressed={activeHint === hint}
							className="rounded-full border border-line px-2 py-0.5 text-xs text-ink-2 hover:bg-hover aria-pressed:border-accent aria-pressed:bg-accent aria-pressed:text-on-accent"
							onClick={() => {
								document.getElementById(fieldId)?.focus();
								setActiveHint(hint);
							}}
						>
							{hint}
						</button>
					))}
				</div>
			)}
		</div>
	);
}

/** Renders one entry's editable fields from the shared field guides. */
function EntryFields({
	fields,
	values,
	onChange,
}: {
	fields: ReturnType<typeof fieldsFor>;
	values: Record<string, string>;
	onChange: (key: string, value: string) => void;
}) {
	const prefix = useId();
	return (
		<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
			{fields.map((field) => {
				const fieldId = `${prefix}-${field.key}`;
				const long =
					field.key === "description" ||
					field.key === "contribution" ||
					field.key === "deliverable" ||
					field.key === "coreCourses" ||
					field.key === "honors";
				return (
					<FieldHints key={field.key} fieldId={fieldId} hints={field.hints}>
						<div className="grid gap-1.5">
							<label htmlFor={fieldId} className="text-sm font-medium">
								{field.label}
							</label>
							{long ? (
								<Textarea
									id={fieldId}
									rows={3}
									maxLength={1_500}
									value={values[field.key] ?? ""}
									placeholder={field.placeholder}
									onChange={(event) => onChange(field.key, event.target.value)}
								/>
							) : (
								<Input
									id={fieldId}
									maxLength={field.key === "title" || field.key === "school" || field.key === "name" ? 160 : 120}
									value={values[field.key] ?? ""}
									placeholder={field.placeholder}
									onChange={(event) => onChange(field.key, event.target.value)}
								/>
							)}
						</div>
					</FieldHints>
				);
			})}
		</div>
	);
}
