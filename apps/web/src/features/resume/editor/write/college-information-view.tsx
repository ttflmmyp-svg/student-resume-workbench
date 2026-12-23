import { deriveCollegeInformation } from "@reactive-resume/resume/college-information";
import { Button } from "@reactive-resume/ui/components/button";
import { Icon } from "@reactive-resume/ui/components/icon";
import { Input } from "@reactive-resume/ui/components/input";
import { openOutline } from "./view";
import { Crumb, CrumbButton } from "@/components/calm/crumb";
import { useCurrentBuilderResumeSelector, useUpdateResumeData } from "@/features/resume/builder/draft";
import { PanelBody, PanelHeader } from "@/features/resume/editor/chrome/panel";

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
	const updateResumeData = useUpdateResumeData();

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

	return (
		<PanelBody id="sidebar-skills" data-section-id="skills" className="pb-6">
			<PanelHeader
				crumb={<CollegeInformationCrumb />}
				title="其他信息"
				actions={
					!locked && (
						<Button variant="secondary" onClick={addItem}>
							<Icon name="plus" />
							新增一项
						</Button>
					)
				}
			/>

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
				{items.length === 0 && <p className="rounded-md bg-sunken p-4 text-sm text-ink-2">暂无其他信息。</p>}
			</div>
		</PanelBody>
	);
}
