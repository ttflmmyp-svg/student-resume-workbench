import { useMutation } from "@tanstack/react-query";
import { deriveCollegeInformation, collegeInformationSourceText } from "@reactive-resume/resume/college-information";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { toast } from "@reactive-resume/ui/components/toast";
import { openOutline } from "./view";
import { Crumb, CrumbButton } from "@/components/calm/crumb";
import { SetUpAi } from "@/features/ai/set-up-ai";
import { useCurrentBuilderResumeSelector, useUpdateResumeData } from "@/features/resume/builder/draft";
import { PanelBody, PanelHeader } from "@/features/resume/editor/chrome/panel";
import { useHasUsableAiProvider } from "@/features/settings/integrations/hooks/use-has-usable-ai-provider";
import { getReadableErrorMessage } from "@/libs/error-message";
import { orpc } from "@/libs/orpc/client";

const newId = () => (typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `college-${Date.now()}`);

function CollegeInformationCrumb() {
	return (
		<Crumb>
			<CrumbButton onClick={openOutline}>板块</CrumbButton>
		</Crumb>
	);
}

export function CollegeInformationView({ locked }: { locked: boolean }) {
	const data = useCurrentBuilderResumeSelector((resume) => resume.data);
	const items = deriveCollegeInformation(data);
	const sourceText = collegeInformationSourceText(data);
	const updateResumeData = useUpdateResumeData();
	const providers = useHasUsableAiProvider();
	const provider = providers.usableProviders[0];
	const classify = useMutation(orpc.ai.classifyCollegeInformation.mutationOptions());

	const updateItem = (id: string, key: "label" | "content", value: string) => {
		updateResumeData(
			(draft) => {
				draft.collegeInformation ??= deriveCollegeInformation(draft);
				const item = draft.collegeInformation.find((candidate) => candidate.id === id);
				if (item) item[key] = value;
			},
			{ coalesceKey: `college-information:${id}:${key}` },
		);
	};

	const addItem = () => {
		updateResumeData(
			(draft) => {
				draft.collegeInformation ??= deriveCollegeInformation(draft);
				draft.collegeInformation.push({ id: newId(), label: "自定义信息", content: "" });
			},
			{ newStep: true },
		);
	};

	const removeItem = (id: string) => {
		updateResumeData(
			(draft) => {
				draft.collegeInformation ??= deriveCollegeInformation(draft);
				draft.collegeInformation = draft.collegeInformation.filter((item) => item.id !== id);
			},
			{ newStep: true },
		);
	};

	const classifyWithAi = () => {
		if (!provider) return;
		if (!sourceText) {
			toast.add({ type: "error", description: "请先填写教育背景、奖项或技能内容。" });
			return;
		}
		classify.mutate(
			{ text: sourceText, aiProviderId: provider.id },
			{
				onSuccess: ({ items: nextItems }) => {
					updateResumeData(
						(draft) => {
							draft.collegeInformation = nextItems.map((item) => ({ ...item, id: newId() }));
						},
						{ newStep: true },
					);
					toast.add({ description: "AI 已完成识别和分类。" });
				},
				onError: (error) => {
					toast.add({
						type: "error",
						description: getReadableErrorMessage(error, "智能分类失败，请检查 AI 配置后重试。"),
					});
				},
			},
		);
	};

	return (
		<PanelBody id="sidebar-skills" data-section-id="skills" className="pb-6">
			<PanelHeader
				crumb={<CollegeInformationCrumb />}
				title="其他信息"
				actions={
					!locked && (
						<div className="flex flex-wrap gap-2">
							<Button variant="secondary" disabled={!provider || classify.isPending} onClick={classifyWithAi}>
								{classify.isPending ? "正在分类…" : "AI 智能分类"}
							</Button>
							<Button variant="secondary" onClick={addItem}>
								<Icon name="plus" />
								新增一项
							</Button>
						</div>
					)
				}
			/>

			<p className="mt-3 text-sm text-ink-2">每项由“前缀 + 内容”组成；AI 仅整理已有内容，不会编造经历。</p>
			{provider ? (
				<p className="mt-2 text-xs text-ink-3">
					使用已接入的 AI：{provider.label} · {provider.model}
				</p>
			) : (
				<SetUpAi
					className="mt-3"
					needs="AI 智能分类需要先接入一个 AI 模型。"
					works="前缀和内容仍可手动新增与编辑。"
					backLabel="返回其他信息"
				/>
			)}
			<div className="mt-4 grid gap-3">
				{items.map((item) => (
					<div key={item.id} className="grid grid-cols-[minmax(0,0.38fr)_minmax(0,1fr)_auto] gap-2">
						<Input
							value={item.label}
							disabled={locked}
							aria-label="前缀"
							placeholder="前缀"
							onChange={(event) => updateItem(item.id, "label", event.target.value)}
						/>
						<Input
							value={item.content}
							disabled={locked}
							aria-label="内容"
							placeholder="内容"
							onChange={(event) => updateItem(item.id, "content", event.target.value)}
						/>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							disabled={locked}
							aria-label="删除此项"
							onClick={() => removeItem(item.id)}
						>
							<Icon name="trash" />
						</Button>
					</div>
				))}
				{items.length === 0 && (
					<p className="rounded-md bg-sunken p-4 text-sm text-ink-2">暂无其他信息，可新增或使用 AI 智能分类。</p>
				)}
			</div>
		</PanelBody>
	);
}
