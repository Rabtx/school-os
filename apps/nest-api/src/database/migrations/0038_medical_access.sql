-- Medical notes: who may open them, whether the family is told, and a log of every time they were opened.
CREATE TABLE "medical_access_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"membership_id" uuid,
	"reason" varchar(24) NOT NULL,
	"note" varchar(200),
	"family_told" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medical_access_logs_reason_check" CHECK ("reason" IN ('unwell', 'trip', 'family_asked', 'other'))
);
--> statement-breakpoint
ALTER TABLE "medical_access_logs" ADD CONSTRAINT "medical_access_logs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_access_logs" ADD CONSTRAINT "medical_access_logs_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medical_access_logs" ADD CONSTRAINT "medical_access_logs_membership_id_memberships_id_fk" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "medical_access_logs_student_created_idx" ON "medical_access_logs" USING btree ("student_id","created_at");--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "medical_access" varchar(32) DEFAULT 'leadership' NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_settings_medical_access_check" CHECK ("medical_access" IN ('leadership', 'leadership_and_class_teacher'));--> statement-breakpoint
ALTER TABLE "tenant_settings" ADD COLUMN "notify_family_on_medical_access" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" DROP CONSTRAINT "messages_kind_check";--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_kind_check" CHECK ("kind" IN ('message', 'absence_alert', 'privacy_notice'));
