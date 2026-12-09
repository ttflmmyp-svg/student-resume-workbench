CREATE TABLE "student_experience" (
	"user_id" text,
	"id" text,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_experience_pkey" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
ALTER TABLE "student_experience" ADD CONSTRAINT "student_experience_user_id_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE;