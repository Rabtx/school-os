-- Gradebook conflict key is per school: a row in one tenant can never collide with, or
-- overwrite, the same student/section/term/subject slot in another tenant.
DROP INDEX "gradebook_entries_student_section_term_subject_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "gradebook_entries_tenant_student_section_term_subject_unique" ON "gradebook_entries" USING btree ("tenant_id","student_id","section_id","term","subject_id");
