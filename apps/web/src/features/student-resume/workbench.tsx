import type { WorkbenchDraft } from "./draft";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import { useState } from "react";
import { studentResumeSample } from "@reactive-resume/schema/student-resume";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { toast } from "@reactive-resume/ui/components/toast";
import { ChooseExperiences } from "./choose-experiences";
import { ExperienceLibrary } from "./experience-library";
import { ProfileForm } from "./profile-form";
import { useExperienceLibrary } from "./use-experience-library";
import { Page, PageBody, RootHeader } from "@/components/calm/page";
import { sessionDraftKey, useSessionDraft } from "@/features/career/hooks";
import { emptyDraft, layoutEditKey, parseWorkbenchDraft, sampleDraft } from "@/features/student-resume/draft";
import { getReadableErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

export function StudentResumeWorkbench({ libraryOnly = false }: { libraryOnly?: boolean }) {
	const navigate = useNavigate();
	const { session } = useRouteContext({ strict: false });
	const queryClient = useQueryClient();
	const [sampleMode, setSampleMode] = useState(false);
	const saved = useSessionDraft<WorkbenchDraft>(
		sampleMode ? "student-resume:sample" : "student-resume:personal",
		sampleMode ? sampleDraft : emptyDraft,
		parseWorkbenchDraft,
	);
	const local = saved.value;
	const { library, experiences, unsynced, persist, persistBatch, update, remove, saving } = useExperienceLibrary(
		sampleMode,
		local.experiences,
	);
	const legacyIds =
		local.step === "refine" || local.step === "resume"
			? [
					...local.confirmed.map((item) => item.experienceId),
					...(local.selectedExperienceId ? [local.selectedExperienceId] : []),
				]
			: [];
	const selectedIds = [...new Set([...local.selectedIds, ...legacyIds])];
	const draft = { ...local, experiences, selectedIds };
	const change = (patch: Partial<WorkbenchDraft>) => saved.setValue((current) => ({ ...current, ...patch }));
	const recommend = useMutation(
		orpc.studentResume.recommend.mutationOptions({
			onSuccess: ({ recommendations }) => change({ recommendations }),
			onError: (error) =>
				toast.add({
					type: "error",
					description: getReadableErrorMessage(error, "推荐失败。输入已保留，可以手动选择经历或重试。"),
				}),
		}),
	);
	function requestRecommendations() {
		if (sampleMode) {
			if (draft.target.trim() === studentResumeSample.target) {
				change({ recommendations: studentResumeSample.recommendations });
			} else {
				change({ recommendations: [] });
				toast.add({
					type: "info",
					description: "样例推荐对应行业研究助理。你可以手动选择经历，或换回样例岗位查看推荐。",
				});
			}
			return;
		}
		// Recommend only reads project/campus experiences that carry original wording; education and skill are excluded.
		const sourceExperiences = draft.experiences.filter((entry) => entry.type === "project" || entry.type === "campus");
		recommend.mutate({ target: draft.target.trim(), experiences: sourceExperiences });
	}

	const documentName =
		draft.documentName ?? ([draft.profile.name, draft.target].filter(Boolean).join(" · ").slice(0, 100) || "我的简历");
	const createLayout = useMutation(
		orpc.studentResume.createLayout.mutationOptions({
			onSuccess: async (resumeId) => {
				// Carry a refinement that was already open in the old workbench into its new document.
				const previousId = local.selectedExperienceId;
				let copied = true;
				if (previousId && selectedIds.includes(previousId) && (local.answers || local.refinement)) {
					try {
						sessionStorage.setItem(
							sessionDraftKey(session?.user.id, layoutEditKey(resumeId, previousId)),
							JSON.stringify({ answers: local.answers, refinement: local.refinement, revision: local.revision }),
						);
					} catch {
						copied = false;
						toast.add({ description: "浏览器无法迁移旧草稿，原选材页已保留。" });
					}
				}
				await navigate({ to: "/builder/$resumeId", params: { resumeId }, search: { mode: "write" } });
				void queryClient.invalidateQueries({ queryKey: orpc.documents.key() });
				if (copied)
					change({
						step: "library",
						selectedIds: [],
						selectedExperienceId: null,
						confirmed: [],
						answers: "",
						refinement: null,
						revision: "",
						documentName: undefined,
					});
			},
			onError: (error) =>
				toast.add({ type: "error", description: getReadableErrorMessage(error, "未能打开排版页，选中的经历已保留。") }),
		}),
	);
	const chosen = selectedIds.flatMap((id) => experiences.filter((entry) => entry.id === id));
	const libraryForm = (
		<>
			{!sampleMode && library.isError && (
				<Button variant="secondary" onClick={() => void library.refetch()}>
					经历库读取失败，重新加载
				</Button>
			)}
			{!sampleMode && library.isPending && <p role="status">正在读取经历库…</p>}
			{!sampleMode && library.isSuccess && unsynced.length > 0 && (
				<Button variant="secondary" loading={saving} onClick={() => void persist(unsynced)}>
					将本标签页的 {unsynced.length} 段旧经历保存到账号
				</Button>
			)}
			<ExperienceLibrary
				draft={draft}
				change={change}
				sample={sampleMode}
				saving={saving}
				onSave={sampleMode ? undefined : persist}
				onSaveBatch={sampleMode ? undefined : persistBatch}
				onUpdate={sampleMode ? undefined : update}
				onRemove={sampleMode ? undefined : remove}
				onContinue={() => {
					change({ step: "target" });
					if (libraryOnly) void navigate({ to: "/dashboard/documents", search: { new: "experiences" } });
				}}
			/>
		</>
	);
	if (libraryOnly)
		return (
			<Page>
				<PageBody className="max-w-4xl space-y-6">
					<RootHeader
						title="经历库"
						subtitle="记录你做过的事和原话，做不同岗位的简历时可以反复选用。"
						actions={
							<Button nativeButton={false} render={<Link to="/dashboard/settings/ai" />}>
								<Icon name="magic-wand" />
								配置 AI
							</Button>
						}
					/>
					{libraryForm}
				</PageBody>
			</Page>
		);

	return (
		<Page inert={createLayout.isPending}>
			<PageBody className="max-w-4xl space-y-6">
				<RootHeader
					title="选择经历"
					subtitle={sampleMode ? "样例模式 · 使用虚构经历" : "选好这份简历要用的经历，再进入排版页。"}
					actions={
						<div className="flex flex-wrap gap-2">
							<Button variant="secondary" nativeButton={false} render={<Link to="/dashboard/documents" />}>
								返回文档
							</Button>
							<Button variant="secondary" nativeButton={false} render={<Link to="/dashboard/settings/ai" />}>
								配置 AI
							</Button>
							<Button variant="secondary" onClick={() => setSampleMode(!sampleMode)}>
								{sampleMode ? "返回个人模式" : "打开样例"}
							</Button>
						</div>
					}
				/>
				{saved.storageFailed && <p role="status">当前浏览器无法暂存选择，刷新前请先进入排版页。</p>}
				{draft.step === "library" ? (
					libraryForm
				) : (
					<div className="space-y-5">
						<Button variant="secondary" onClick={() => change({ step: "library" })}>
							回到经历库
						</Button>
						<ProfileForm
							profile={draft.profile}
							onChange={(patch) => change({ profile: { ...draft.profile, ...patch } })}
						/>
						<ChooseExperiences
							draft={draft}
							change={change}
							recommending={recommend.isPending}
							onRecommend={requestRecommendations}
							onChoose={(entry) =>
								change({
									step: "target",
									selectedIds: selectedIds.includes(entry.id)
										? selectedIds.filter((id) => id !== entry.id)
										: [...selectedIds, entry.id],
								})
							}
						/>
						<label htmlFor="document-name" className="grid gap-1.5 text-sm font-medium">
							简历名称
							<Input
								id="document-name"
								value={documentName}
								maxLength={100}
								onChange={(event) => change({ documentName: event.target.value })}
							/>
						</label>
						<Button
							loading={createLayout.isPending}
							disabled={!chosen.length || chosen.length > 100 || !documentName.trim()}
							onClick={() =>
								createLayout.mutate({
									name: documentName.trim(),
									context: {
										target: draft.target,
										experiences: chosen,
										sample: sampleMode,
									},
									profile: draft.profile,
									confirmed: draft.confirmed.filter((item) => selectedIds.includes(item.experienceId)),
								})
							}
						>
							进入排版页（{chosen.length}）
						</Button>
						{chosen.length > 100 && <p role="status">每份简历最多可选择 100 段经历。</p>}
					</div>
				)}
			</PageBody>
		</Page>
	);
}
