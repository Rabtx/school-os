DROP INDEX "gradebook_entries_student_section_term_subject_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "gradebook_entries_student_section_term_subject_unique" ON "gradebook_entries" USING btree ("tenant_id","student_id","section_id","term","subject_id");
