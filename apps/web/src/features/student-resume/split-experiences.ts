import type { SourceExperience } from "@reactive-resume/schema/student-resume";

const sentenceEnd = /[。！？；\n]+/;
const lead =
	/^(?:我们?|本人)?(?:大[一二三四]|上(?:个)?学期|下(?:个)?学期|这(?:个)?学期|后来|之后|接着|当时|然后|再|还|另|另外|以及|暑期|寒假)?/;
const tail = /[，,]\s*(?:我们?|本人)?(?:负责|主要|一起|共同|协助|参与|帮忙|承担).*$/;
const action = /^[参加做参与担任负责组织]+/;

/** Guess a short activity name from one spoken sentence. Returns "" when nothing stands out. */
function guessTitle(sentence: string): string {
	return sentence.replace(lead, "").replace(tail, "").replace(action, "").trim();
}

/**
 * Split a piece of spoken long-form text into sentence-level candidate experiences of one type.
 *
 * One sentence becomes one candidate whose `source` keeps the original wording; every other field
 * starts blank so the student fills the gaps. Projects carry `role`, campus activities carry
 * `organization`; the caller passes which kind it is. The student can then merge, split, edit or
 * delete candidates before saving.
 */
export function splitExperiences(text: string, type: "project" | "campus"): SourceExperience[] {
	return text
		.split(sentenceEnd)
		.map((part) => part.trim())
		.filter(Boolean)
		.map((source): SourceExperience => {
			const common = {
				id: crypto.randomUUID(),
				title: (guessTitle(source) || source).slice(0, 160),
				period: "",
				source,
				contribution: "",
				deliverable: "",
			};
			if (type === "project") {
				const project: SourceExperience = { ...common, type: "project", role: "" };
				return project;
			}
			const campus: SourceExperience = { ...common, type: "campus", organization: "" };
			return campus;
		});
}
