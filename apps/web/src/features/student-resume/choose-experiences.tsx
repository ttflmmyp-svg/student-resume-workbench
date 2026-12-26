import type { WorkbenchDraft } from "./draft";
import type { StudentExperience } from "@reactive-resume/schema/student-resume";
import { Button } from "@reactive-resume/ui/components/button";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { entryName } from "./field-guides";

type ChangeDraft = (patch: Partial<WorkbenchDraft>) => void;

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
	onChoose: (experience: StudentExperience) => void;
}) {
	const reasons = new Map(draft.recommendations.map((item) => [item.experienceId, item.reason]));
	const recommended = draft.recommendations.flatMap((item) =>
		draft.experiences.filter((experience) => experience.id === item.experienceId),
	);
	const remaining = draft.experiences.filter((item) => !reasons.has(item.id));
	return (
		<div className="space-y-5">
			<label htmlFor="student-resume-target" className="grid gap-1.5 text-sm font-medium">
				目标岗位或岗位描述
				<Textarea
					id="student-resume-target"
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
				<p className="rounded-md border border-dashed border-line-2 px-4 py-5 text-sm text-ink-3">
					还没有经历可以选。点右上角「打开样例」用示例经历体验，或点上方「回到经历库」先添加自己的经历。
				</p>
			) : (
				<ul className="divide-y divide-line border-y border-line">
					{[...recommended, ...remaining].map((item, index) => (
						<li
							key={item.id}
							className={`flex flex-wrap items-start justify-between gap-3 py-3 ${reasons.has(item.id) ? "bg-sunken" : ""}`}
						>
							<div className="min-w-0 flex-1 basis-40">
								<p className="text-sm font-medium break-words">
									<span className="text-ink-3">{index + 1}. </span>
									{entryName(item)}
								</p>
								{reasons.get(item.id) && <p className="pt-1 text-sm break-words text-ink-3">{reasons.get(item.id)}</p>}
							</div>
							<Button
								variant="secondary"
								size="sm"
								disabled={recommending}
								aria-pressed={draft.selectedIds.includes(item.id)}
								aria-label={`选择：${entryName(item)}`}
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
