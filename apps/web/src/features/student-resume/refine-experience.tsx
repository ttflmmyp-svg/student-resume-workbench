import type { WorkbenchDraft } from "./draft";
import type { Experience } from "@reactive-resume/schema/student-resume";
import { useId } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Textarea } from "@reactive-resume/ui/components/textarea";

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
	experience: Pick<Experience, "title" | "source">;
	refining: boolean;
	onRefine: () => void;
	onConfirm: () => void;
}) {
	const answersId = useId();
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
			<label htmlFor={answersId} className="grid gap-1.5 text-sm font-medium">
				补充说明（可选）
				<Textarea
					id={answersId}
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
							<label htmlFor={`${answersId}-candidate-${index}`} className="grid min-w-0 gap-1.5 text-sm font-medium">
								候选文案
								<Textarea
									id={`${answersId}-candidate-${index}`}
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
					<Button size="lg" disabled={!hasCandidate || refining} onClick={onConfirm}>
						确认加入简历
					</Button>
				</div>
			)}
		</div>
	);
}
