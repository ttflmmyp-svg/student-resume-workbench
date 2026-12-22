import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { StudentProfile } from "@reactive-resume/schema/student-resume";
import z from "zod";
import {
	confirmedExperienceSchema,
	experienceRecommendationSchema,
	experienceSchema,
	refinementSchema,
	studentProfileSchema,
	studentResumeSample,
	toStudentResumeData,
} from "@reactive-resume/schema/student-resume";

const experienceInputSchema = experienceSchema.omit({ id: true }).extend({
	title: z.string().max(160),
	source: z.string().max(6_000),
});

/** A split candidate stays editable, so title and source may be empty until the student fills them. */
const candidateSchema = experienceSchema.extend({
	title: z.string().max(160),
	source: z.string().max(6_000),
});

const candidateBulletSchema = refinementSchema.shape.bullets.element.extend({
	text: z.string().max(800),
});

export const editableRefinementSchema = refinementSchema.extend({
	bullets: z.array(candidateBulletSchema).max(4),
});

export const emptyExperienceInput = {
	title: "",
	role: "",
	period: "",
	source: "",
	contribution: "",
	deliverable: "",
};

export const workbenchSteps = ["library", "target", "refine", "resume"] as const;
export type WorkbenchStep = (typeof workbenchSteps)[number];

const draftSchema = z.object({
	step: z.enum(workbenchSteps),
	profile: studentProfileSchema,
	experiences: z.array(experienceSchema),
	experienceInput: experienceInputSchema,
	experienceText: z.string().max(6_000).default(""),
	batchId: z.string().max(120).default(""),
	candidates: z.array(candidateSchema).max(100).default([]),
	addingExperience: z.boolean(),
	documentName: z.string().max(100).optional(),
	target: z.string(),
	recommendations: z.array(experienceRecommendationSchema),
	selectedIds: z.array(z.string()).default([]),
	selectedExperienceId: z.string().nullable(),
	answers: z.string(),
	refinement: editableRefinementSchema.nullable(),
	confirmed: z.array(confirmedExperienceSchema),
});

export type WorkbenchDraft = z.infer<typeof draftSchema>;

const emptyProfile: StudentProfile = {
	name: "",
	email: "",
	phone: "",
	school: "",
	major: "",
	degree: "",
	educationPeriod: "",
};

export const newResumeDraft = {
	step: "library" as const,
	selectedIds: [],
	recommendations: [],
	selectedExperienceId: null,
	answers: "",
	refinement: null,
	confirmed: [],
} satisfies Partial<WorkbenchDraft>;

export const emptyDraft: WorkbenchDraft = {
	...newResumeDraft,
	profile: emptyProfile,
	experiences: [],
	experienceInput: emptyExperienceInput,
	experienceText: "",
	batchId: "",
	candidates: [],
	addingExperience: false,
	target: "",
};

export const sampleDraft: WorkbenchDraft = {
	...emptyDraft,
	profile: studentResumeSample.profile,
	target: studentResumeSample.target,
};

export const layoutEditKey = (resumeId: string, experienceId: string) =>
	"student-layout:" + resumeId + ":" + experienceId;

export const parseWorkbenchDraft = (value: unknown) => draftSchema.safeParse(value).data;

export const toResumeData = toStudentResumeData;

type StudentExperienceItem = ResumeData["sections"]["experience"]["items"][number];

export function upsertStudentExperienceItem(items: StudentExperienceItem[], next: StudentExperienceItem) {
	const index = items.findIndex((item) => item.id === next.id);
	if (index < 0) items.push(next);
	else items[index] = next;
}
