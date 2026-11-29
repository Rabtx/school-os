-- Notices can show as a banner until a time, be scheduled for later, and start from a saved template.
ALTER TABLE "notices" DROP CONSTRAINT "notices_status_check";--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_status_check" CHECK ("status" IN ('draft', 'pending_approval', 'scheduled', 'sent'));--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "show_as_banner" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "banner_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "importance" varchar(12) DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "notices" ADD CONSTRAINT "notices_importance_check" CHECK ("importance" IN ('normal', 'urgent'));--> statement-breakpoint
ALTER TABLE "notices" ADD COLUMN "scheduled_for" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "notices_scheduled_idx" ON "notices" USING btree ("status","scheduled_for");--> statement-breakpoint
ALTER TABLE "notice_recipients" ADD COLUMN "banner_dismissed_at" timestamp with time zone;--> statement-breakpoint
CREATE TABLE "notice_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"name" varchar(80) NOT NULL,
	"title" varchar(160) NOT NULL,
	"body" text NOT NULL,
	"created_by_membership_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "notice_templates" ADD CONSTRAINT "notice_templates_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notice_templates" ADD CONSTRAINT "notice_templates_created_by_membership_id_memberships_id_fk" FOREIGN KEY ("created_by_membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notice_templates_tenant_idx" ON "notice_templates" USING btree ("tenant_id","created_at");
