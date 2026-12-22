CREATE TABLE "student_experience_batch" (
	"user_id" text,
	"id" text,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_experience_batch_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
ALTER TABLE "student_experience" ADD COLUMN "batch_id" text;--> statement-breakpoint
ALTER TABLE "student_experience_batch" ADD CONSTRAINT "student_experience_batch_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;