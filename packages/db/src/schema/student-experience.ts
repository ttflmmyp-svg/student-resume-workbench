import type { StudentExperience, StudentLayout } from "@reactive-resume/schema/student-resume";
import * as pg from "drizzle-orm/pg-core";
import { user } from "./auth";
import { resume } from "./resume";

export const studentExperience = pg.pgTable(
	"student_experience",
	{
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		id: pg.text("id").notNull(),
		batchId: pg.text("batch_id"),
		data: pg.jsonb("data").notNull().$type<StudentExperience>(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [pg.primaryKey({ columns: [table.userId, table.id] })],
);

// The full proofread text of one entry batch, kept apart from the split experiences that came from it.
export const studentExperienceBatch = pg.pgTable(
	"student_experience_batch",
	{
		userId: pg
			.text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		id: pg.text("id").notNull(),
		text: pg.text("text").notNull(),
		createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [pg.primaryKey({ columns: [table.userId, table.id] })],
);

// Selection and original wording are private working material, separate from the shareable resume.
export const studentLayout = pg.pgTable("student_layout", {
	resumeId: pg
		.text("resume_id")
		.primaryKey()
		.references(() => resume.id, { onDelete: "cascade" }),
	context: pg.jsonb("context").notNull().$type<StudentLayout>(),
});
