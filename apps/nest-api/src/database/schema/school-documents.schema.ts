import {
	customType,
	index,
	integer,
	pgTable,
	text,
	timestamp,
	uuid,
	varchar,
} from 'drizzle-orm/pg-core';

import { memberships } from './memberships.schema';
import { tenants } from './tenants.schema';

/** Who may read a document through the assistant. */
export type DocumentAudience = 'staff' | 'leadership';

export type DocumentKind = 'handbook' | 'fee_policy' | 'syllabus' | 'policy' | 'other';

/** Postgres full-text vector, kept up to date by the database (a generated column). */
const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

/** A school document the assistant can quote: handbook, fee policy, syllabus. */
export const schoolDocuments = pgTable(
	'school_documents',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		title: varchar('title', { length: 160 }).notNull(),
		kind: varchar('kind', { length: 24 }).$type<DocumentKind>().notNull(),
		audience: varchar('audience', { length: 16 }).$type<DocumentAudience>().notNull(),
		body: text('body').notNull(),
		uploadedByMembershipId: uuid('uploaded_by_membership_id').references(() => memberships.id, {
			onDelete: 'set null',
		}),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
		deletedAt: timestamp('deleted_at', { withTimezone: true }),
	},
	(table) => [index('school_documents_tenant_idx').on(table.tenantId)],
);

/** A passage of a document. Every chunk carries the school and the audience, so every search filters both. */
export const schoolDocumentChunks = pgTable(
	'school_document_chunks',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		documentId: uuid('document_id')
			.notNull()
			.references(() => schoolDocuments.id, { onDelete: 'cascade' }),
		ordinal: integer('ordinal').notNull(),
		heading: varchar('heading', { length: 200 }),
		content: text('content').notNull(),
		audience: varchar('audience', { length: 16 }).$type<DocumentAudience>().notNull(),
		search: tsvector('search'),
	},
	(table) => [index('school_document_chunks_tenant_idx').on(table.tenantId, table.audience)],
);

/**
 * What the assistant drafted and what the school finally sent: examples of the school's own tone
 * for later drafts, and cases for the eval set.
 */
export const aiExamples = pgTable(
	'ai_examples',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		kind: varchar('kind', { length: 24 }).notNull(),
		/** The record the draft became, e.g. the notice. */
		refId: uuid('ref_id').notNull(),
		draft: text('draft').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index('ai_examples_tenant_kind_idx').on(table.tenantId, table.kind, table.createdAt)],
);

export type SchoolDocumentRecord = typeof schoolDocuments.$inferSelect;
