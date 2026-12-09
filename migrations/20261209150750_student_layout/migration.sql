CREATE TABLE "student_layout" (
	"resume_id" text PRIMARY KEY,
	"context" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "student_layout" ADD CONSTRAINT "student_layout_resume_id_resume_id_fkey" FOREIGN KEY ("resume_id") REFERENCES "resume"("id") ON DELETE CASCADE;