import type { Experience } from "@reactive-resume/schema/student-resume";
import { useId } from "react";
import { Button } from "@reactive-resume/ui/components/button";
import { Textarea } from "@reactive-resume/ui/components/textarea";
import { selectedBullets, type RefinementEdit } from "./draft";

export function RefineExperience({
	draft,
	change,
	experience,
	refining,
	onRefine,
	onRevise,
	onConfirm,
}: {
	draft: RefinementEdit;
	change: (patch: Partial<RefinementEdit>) => void;
	experience: Pick<Experience, "title" | "source">;
	refining: boolean;
	onRefine: () => void;
	onRevise?: ((instruction: string) => void) | undefined;
	onConfirm: () => void;
}) {
	const answersId = useId();
	const refinement = draft.refinement;
	const bullets = refinement ? selectedBullets(refinement) : [];
	const selectedIndex = refinement?.selectedIndex ?? 0;
	const hasCandidate = bullets.some((bullet) => bullet.text.trim());
	const instruction = draft.revision?.trim();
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
					maxLength={6_000}
					disabled={refining}
					value={draft.answers}
					onChange={(event) =>
						change({
							answers: event.target.value,
							...(refinement?.candidates?.length ? { refinement: null, revision: "" } : {}),
						})
					}
				/>
			</label>
			<div className="flex flex-wrap gap-2">
				<Button loading={refining} onClick={() => onRefine()}>
					生成草稿
				</Button>
				{bullets.length === 0 && (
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
			{refinement && bullets.length > 0 && (
				<div className="space-y-4 border-t border-line pt-4">
					{refinement.candidates && refinement.candidates.length > 1 && (
						<div className="flex flex-wrap gap-2">
							{refinement.candidates.map((_, index) => (
								<Button
									key={index}
									size="sm"
									variant={index === selectedIndex ? "primary" : "secondary"}
									aria-pressed={index === selectedIndex}
									disabled={refining}
									onClick={() => change({ refinement: { ...refinement, selectedIndex: index } })}
								>
									候选稿 {index + 1}
								</Button>
							))}
						</div>
					)}
					{bullets.map((bullet, index) => (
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
										const edited = bullets.map((entry, i) => (i === index ? { ...entry, text } : entry));
										const candidates = refinement.candidates?.map((group, i) =>
											i === selectedIndex ? { bullets: edited } : group,
										);
										change({
											refinement: {
												...refinement,
												bullets: selectedIndex === 0 ? edited : refinement.bullets,
												candidates,
											},
										});
									}}
								/>
							</label>
						</fieldset>
					))}
					{onRevise && (
						<div className="space-y-2">
							<label htmlFor={`${answersId}-revision`} className="grid gap-1.5 text-sm font-medium">
								修改要求
								<Textarea
									id={`${answersId}-revision`}
									rows={2}
									maxLength={500}
									placeholder="例如，更简洁，保留数字和用途"
									value={draft.revision ?? ""}
									disabled={refining}
									onChange={(event) => change({ revision: event.target.value })}
								/>
							</label>
							<div className="flex flex-wrap gap-2">
								<Button variant="secondary" disabled={!hasCandidate || refining} onClick={() => onRevise("换个说法")}>
									换个说法
								</Button>
								<Button
									variant="secondary"
									disabled={!hasCandidate || refining || !instruction}
									onClick={() => instruction && onRevise(instruction)}
								>
									按我的要求再改一次
								</Button>
							</div>
						</div>
					)}
					<Button size="lg" disabled={!hasCandidate || refining} onClick={onConfirm}>
						确认加入简历
					</Button>
				</div>
			)}
		</div>
	);
}
