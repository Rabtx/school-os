ALTER TABLE "tenant_settings" ADD COLUMN "ai_daily_limit" integer;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "ai_enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE TABLE "school_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"title" varchar(160) NOT NULL,
	"kind" varchar(24) NOT NULL,
	"audience" varchar(16) NOT NULL,
	"body" text NOT NULL,
	"uploaded_by_membership_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "school_documents_audience_check" CHECK ("audience" IN ('staff', 'leadership'))
);--> statement-breakpoint
CREATE TABLE "school_document_chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"document_id" uuid NOT NULL,
	"ordinal" integer NOT NULL,
	"heading" varchar(200),
	"content" text NOT NULL,
	"audience" varchar(16) NOT NULL,
	"search" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce("heading", '') || ' ' || "content")) STORED
);--> statement-breakpoint
CREATE TABLE "ai_examples" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"kind" varchar(24) NOT NULL,
	"ref_id" uuid NOT NULL,
	"draft" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_documents" ADD CONSTRAINT "school_documents_uploaded_by_membership_id_memberships_id_fk" FOREIGN KEY ("uploaded_by_membership_id") REFERENCES "public"."memberships"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_document_chunks" ADD CONSTRAINT "school_document_chunks_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "school_document_chunks" ADD CONSTRAINT "school_document_chunks_document_id_school_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."school_documents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_examples" ADD CONSTRAINT "ai_examples_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "school_documents_tenant_idx" ON "school_documents" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "school_document_chunks_tenant_idx" ON "school_document_chunks" USING btree ("tenant_id","audience");--> statement-breakpoint
CREATE INDEX "school_document_chunks_search_idx" ON "school_document_chunks" USING gin ("search");--> statement-breakpoint
CREATE INDEX "ai_examples_tenant_kind_idx" ON "ai_examples" USING btree ("tenant_id","kind","created_at");
