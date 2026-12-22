import { z } from "zod";
import { inertMarkers } from "./data-block";
import { generateJson } from "./generate-json";
import { getModel } from "./service";

export const classifyCollegeInformationInputSchema = z.object({
	aiProviderId: z.string().optional(),
	text: z.string().trim().min(1).max(12_000),
});

export const classifyCollegeInformationOutputSchema = z.object({
	items: z
		.array(
			z.object({
				label: z
					.string()
					.transform((value) => value.replace(/[：:]$/, "").trim())
					.pipe(z.string().min(1).max(80)),
				content: z
					.string()
					.transform((value) => value.trim())
					.pipe(z.string().min(1).max(2_000)),
			}),
		)
		.max(20),
});

type ServiceInput = z.infer<typeof classifyCollegeInformationInputSchema> & {
	usage: Parameters<typeof getModel>[0]["usage"];
	signal?: AbortSignal | undefined;
	provider: Parameters<typeof getModel>[0]["provider"];
	model: string;
	apiKey: string;
	baseURL: string;
};

export function classifyCollegeInformation(input: ServiceInput) {
	return generateJson(
		getModel(input),
		{
			system:
				"You classify facts already present in a Chinese college resume. Never invent, infer, rewrite, or embellish facts. Merge repeated facts. Prefer the labels 学生职务, 荣誉奖项, and 工作技能. Ignore school names, degrees, grades, dates, and core courses because they belong in education. Use another short Chinese label only for a genuine other-information fact. Return JSON only.",
			prompt: `Classify the following resume facts into editable prefix/content rows. Return {"items":[{"label":"学生职务","content":"..."}]}. Omit empty categories.\n\n<resume_facts>\n${inertMarkers(input.text)}\n</resume_facts>`,
		},
		classifyCollegeInformationOutputSchema,
		input.signal,
		0,
	);
}
