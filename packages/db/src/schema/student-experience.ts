import type { Experience, StudentLayout } from "@reactive-resume/schema/student-resume";
import * as pg from "drizzle-orm/pg-core";
import { resume } from "./resume";
import { user } from "./auth";

export const studentExperience = pg.pgTable("student_experience", {
	userId: pg.text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
	id: pg.text("id").notNull(),
	data: pg.jsonb("data").notNull().$type<Experience>(),
	createdAt: pg.timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [pg.primaryKey({ columns: [table.userId, table.id] })]);

// Selection and original wording are private working material, separate from the shareable resume.
export const studentLayout = pg.pgTable("student_layout", {
	resumeId: pg.text("resume_id").primaryKey().references(() => resume.id, { onDelete: "cascade" }),
	context: pg.jsonb("context").notNull().$type<StudentLayout>(),
});
