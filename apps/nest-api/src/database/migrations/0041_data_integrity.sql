-- Audit S-16, S-27, S-48, S-53: keep school history when accounts go, cap audit details, one live subscription per provider.
-- S-16: deleting a user account no longer wipes their memberships (and the history that points at them).
ALTER TABLE "memberships" DROP CONSTRAINT "memberships_user_id_users_id_fk";--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
-- S-27: removing a member no longer fails because they once set homework or a test.
ALTER TABLE "homework_assignments" ALTER COLUMN "created_by_membership_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "homework_assignments" DROP CONSTRAINT "homework_assignments_created_by_membership_id_fkey";--> statement-breakpoint
ALTER TABLE "homework_assignments" ADD CONSTRAINT "homework_assignments_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assessments" ALTER COLUMN "created_by_membership_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "assessments" DROP CONSTRAINT "assessments_created_by_membership_id_fkey";--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- S-53: audit details stay small; anything larger belongs in its own table.
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_metadata_size_check" CHECK ("metadata" IS NULL OR octet_length("metadata"::text) <= 65536);--> statement-breakpoint
-- S-48: at most one live subscription per user and payment provider.
CREATE UNIQUE INDEX "subscriptions_user_provider_live_unique" ON "subscriptions" USING btree ("user_id","provider") WHERE "status" IN ('incomplete', 'trialing', 'active', 'past_due', 'unpaid');
