-- Attendance rules on a schedule: one row per school, day and rule once it has run, and absence alerts as messages in the guardian's thread.
CREATE TABLE "attendance_rule_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"run_date" date NOT NULL,
	"rule" varchar(32) NOT NULL,
	"result" jsonb,
	"ran_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_rule_runs_rule_check" CHECK ("rule" IN ('auto_absent'))
);
--> statement-breakpoint
ALTER TABLE "attendance_rule_runs" ADD CONSTRAINT "attendance_rule_runs_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "attendance_rule_runs_unique" ON "attendance_rule_runs" USING btree ("tenant_id","run_date","rule");--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "kind" varchar(24) DEFAULT 'message' NOT NULL;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_kind_check" CHECK ("kind" IN ('message', 'absence_alert'));--> statement-breakpoint
ALTER TABLE "message_threads" ADD COLUMN "last_message_kind" varchar(24) DEFAULT 'message' NOT NULL;--> statement-breakpoint
CREATE INDEX "messages_tenant_kind_created_idx" ON "messages" USING btree ("tenant_id","kind","created_at");
