import z from "zod";
import { refinementSchema, sourceExperienceSchema } from "@reactive-resume/schema/student-resume";

const bullets = refinementSchema.shape.bullets;
const revisionSchema = z.object({
	instruction: z.string().trim().min(1).max(500),
	previousBullets: z.array(bullets.element.shape.text).min(1).max(4).optional(),
});

export const refineInputSchema = z.object({
	target: z.string().trim().max(12_000),
	experience: sourceExperienceSchema,
	answers: z.string().max(6_000),
	revision: revisionSchema.optional(),
});

// An empty list is valid for a follow-up without a draft. Each draft must stand on its own.
export const candidateResponseSchema = z.object({
	questions: refinementSchema.shape.questions,
	candidates: z.array(z.object({ bullets: bullets.min(1).max(3) })).max(3),
});

export const refineOutputSchema = refinementSchema.extend({
	candidates: candidateResponseSchema.shape.candidates,
});

type Input = z.infer<typeof refineInputSchema>;
type Response = z.infer<typeof candidateResponseSchema>;

// A model can copy a real quote but append a percentage from the editing request.
function percentages(text: string) {
	return (
		text
			.normalize("NFKC")
			.match(/(?<![\d.])\d+(?:\.\d+)?\s*%/gu)
			?.map((value) => value.replace(/\s/gu, "")) ?? []
	);
}

export function verifyCandidates(input: Input, response: Response) {
	const { source } = input.experience;
	const originalRates = new Set([...percentages(source), ...percentages(input.answers)]);
	const seen = new Set<string>();
	const candidates: Response["candidates"] = [];

	for (const candidate of response.candidates) {
		const verified = candidate.bullets.filter(({ text, sourceQuotes }) => {
			if (!sourceQuotes.every((quote) => source.includes(quote) || input.answers.includes(quote))) return false;
			const rates = percentages(text);
			if (!rates.length) return true;
			const cited = new Set(sourceQuotes.flatMap(percentages));
			return rates.every((rate) => originalRates.has(rate) && cited.has(rate));
		});
		if (!verified.length) continue;

		// Ignore cosmetic changes and reordering, but keep the first draft's original wording and citations.
		const key = JSON.stringify(
			verified.map(({ text }) => text.replace(/\s+/gu, "").replace(/[。！？.!?]+$/u, "")).sort(),
		);
		if (seen.has(key)) continue;
		seen.add(key);
		candidates.push({ bullets: verified });
	}

	if (!candidates.length && !response.questions.length) return null;
	// Existing clients read only bullets. Never combine alternative drafts into the resume.
	return { questions: response.questions, candidates, bullets: candidates[0]?.bullets ?? [] };
}
