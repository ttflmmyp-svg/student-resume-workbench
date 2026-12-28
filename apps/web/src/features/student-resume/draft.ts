import type { ResumeData } from "@reactive-resume/schema/resume/data";
import type { StudentProfile } from "@reactive-resume/schema/student-resume";
import z from "zod";
import {
	campusExperienceSchema,
	confirmedExperienceSchema,
	educationExperienceSchema,
	experienceRecommendationSchema,
	interestExperienceSchema,
	projectExperienceSchema,
	refinementSchema,
	skillExperienceSchema,
	studentExperienceSchema,
	studentProfileSchema,
	studentResumeSample,
	toStudentResumeData,
} from "@reactive-resume/schema/student-resume";

// 手动录入暂只针对项目经历（title/role/period/contribution/deliverable + source）；type 在保存时补成 "project"。
const experienceInputSchema = projectExperienceSchema.omit({ id: true, type: true }).extend({
	title: z.string().max(160),
	source: z.string().max(6_000),
});

// 校园经历录入（title/organization/period/source/contribution/deliverable）；type 在保存时补成 "campus"。
const campusInputSchema = campusExperienceSchema.omit({ id: true, type: true }).extend({
	title: z.string().max(160),
	source: z.string().max(6_000),
});

// 教育背景录入（结构化直填，无原话）；type 在保存时补成 "education"。
const educationInputSchema = educationExperienceSchema.omit({ id: true, type: true });

// 技能录入（name/level/source）；refinedText 由 AI 精修产出、不在这里填；type 在保存时补成 "skill"。
const skillInputSchema = skillExperienceSchema.omit({ id: true, type: true, refinedText: true }).extend({
	name: z.string().max(160),
	source: z.string().max(6_000),
});

/** A split candidate stays editable, so title and source may be empty until the student fills them. */
const candidateSchema = z.discriminatedUnion("type", [
	projectExperienceSchema.extend({ title: z.string().max(160), source: z.string().max(6_000) }),
	campusExperienceSchema.extend({ title: z.string().max(160), source: z.string().max(6_000) }),
]);

export type CandidateExperience = z.infer<typeof candidateSchema>;

const candidateBulletSchema = refinementSchema.shape.bullets.element.extend({
	text: z.string().max(800),
});

export const editableRefinementSchema = refinementSchema
	.extend({
		bullets: z.array(candidateBulletSchema).max(4),
		candidates: z
			.array(z.object({ bullets: z.array(candidateBulletSchema).min(1).max(3) }))
			.max(3)
			.optional(),
		selectedIndex: z.number().int().nonnegative().optional(),
	})
	.refine(({ candidates, selectedIndex }) => selectedIndex === undefined || selectedIndex < (candidates?.length ?? 0));

export const refinementEditSchema = z.object({
	answers: z.string(),
	refinement: editableRefinementSchema.nullable(),
	revision: z.string().max(500).optional(),
});

export type RefinementEdit = z.infer<typeof refinementEditSchema>;

export function selectedBullets(refinement: NonNullable<RefinementEdit["refinement"]>) {
	return refinement.candidates?.[refinement.selectedIndex ?? 0]?.bullets ?? refinement.bullets;
}

export const emptyExperienceInput = {
	title: "",
	role: "",
	period: "",
	source: "",
	contribution: "",
	deliverable: "",
};

export const emptyCampusInput = {
	title: "",
	organization: "",
	period: "",
	source: "",
	contribution: "",
	deliverable: "",
};

export const emptyEducationInput = {
	school: "",
	major: "",
	degree: "",
	period: "",
	coreCourses: "",
	academicScore: "",
	honors: "",
};

export const emptySkillInput = {
	name: "",
	level: "",
	source: "",
};

export const workbenchSteps = ["library", "target", "refine", "resume"] as const;
export type WorkbenchStep = (typeof workbenchSteps)[number];

const draftSchema = z.object({
	step: z.enum(workbenchSteps),
	profile: studentProfileSchema,
	experiences: z.array(studentExperienceSchema),
	experienceInput: experienceInputSchema,
	campusInput: campusInputSchema.default(emptyCampusInput),
	educationInput: educationInputSchema.default(emptyEducationInput),
	skillInput: skillInputSchema.default(emptySkillInput),
	interestInput: interestExperienceSchema
		.omit({ type: true, id: true })
		.extend({ name: z.string().max(160) })
		.default({ name: "", description: "" }),
	experienceText: z.string().max(6_000).default(""),
	batchId: z.string().max(120).default(""),
	candidates: z.array(candidateSchema).max(100).default([]),
	addingExperience: z.boolean(),
	documentName: z.string().max(100).optional(),
	target: z.string(),
	recommendations: z.array(experienceRecommendationSchema),
	selectedIds: z.array(z.string()).default([]),
	selectedExperienceId: z.string().nullable(),
	...refinementEditSchema.shape,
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
	revision: "",
	confirmed: [],
} satisfies Partial<WorkbenchDraft>;

export const emptyDraft: WorkbenchDraft = {
	...newResumeDraft,
	profile: emptyProfile,
	experiences: [],
	experienceInput: emptyExperienceInput,
	campusInput: emptyCampusInput,
	educationInput: emptyEducationInput,
	skillInput: emptySkillInput,
	interestInput: { name: "", description: "" },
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
