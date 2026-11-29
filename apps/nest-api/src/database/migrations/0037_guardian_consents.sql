-- Consent: whether each guardian agreed to hear from the school on WhatsApp and SMS, and the school's switch to ask first.
CREATE TABLE "guardian_consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"guardian_id" uuid NOT NULL,
	"channel" varchar(16) NOT NULL,
	"granted" boolean NOT NULL,
	"source" varchar(16) NOT NULL,
	"recorded_by_membership_id" uuid,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guardian_consents_channel_check" CHECK ("channel" IN ('whatsapp', 'sms')),
	CONSTRAINT "guardian_consents_source_check" CHECK ("source" IN ('guardian', 'staff'))
);
--> statement-breakpoint
ALTER TABLE "guardian_consents" ADD CONSTRAINT "guardian_consents_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardian_consents" ADD CONSTRAINT "guardian_consents_guardian_id_guardians_id_fk" FOREIGN KEY ("guardian_id") REFERENCES "public"."guardians"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "guardian_consents" ADD CONSTRAINT "guardian_consents_recorded_by_membership_id_memberships_id_fk" FOREIGN KEY ("recorded_by_membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "guardian_consents_guardian_channel_unique" ON "guardian_consents" USING btree ("guardian_id","channel");--> statement-breakpoint
CREATE INDEX "guardian_consents_tenant_idx" ON "guardian_consents" USING btree ("tenant_id");--> statement-breakpoint
ALTER TABLE "tenant_communication_policies" ADD COLUMN "require_consent" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant_communication_policies" ADD COLUMN "consent_link_sent_at" timestamp with time zone;
