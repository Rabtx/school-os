import {
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	uuid,
	varchar,
} from 'drizzle-orm/pg-core';

import { memberships } from './memberships.schema';
import { tenants } from './tenants.schema';

/** One person's conversation with the assistant. Only its owner can read it. */
export const aiConversations = pgTable(
	'ai_conversations',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		membershipId: uuid('membership_id')
			.notNull()
			.references(() => memberships.id, { onDelete: 'cascade' }),
		title: varchar('title', { length: 120 }).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
		archivedAt: timestamp('archived_at', { withTimezone: true }),
	},
	(table) => [index('ai_conversations_member_updated_idx').on(table.membershipId, table.updatedAt)],
);

export type AiTurnStatus = 'answered' | 'refused' | 'failed';

/**
 * One question and its answer. `transcript` holds the exact model messages of the turn (the question,
 * the model's replies with their thinking and tool calls, and the tool results), appended as they
 * happened so the next turn can replay the history unchanged.
 */
export const aiTurns = pgTable(
	'ai_turns',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		conversationId: uuid('conversation_id')
			.notNull()
			.references(() => aiConversations.id, { onDelete: 'cascade' }),
		membershipId: uuid('membership_id')
			.notNull()
			.references(() => memberships.id, { onDelete: 'cascade' }),
		question: text('question').notNull(),
		pageContext: jsonb('page_context'),
		transcript: jsonb('transcript').$type<unknown[]>().notNull(),
		answer: text('answer').notNull(),
		blocks: jsonb('blocks').$type<unknown[]>().notNull(),
		status: varchar('status', { length: 16 }).$type<AiTurnStatus>().notNull(),
		model: varchar('model', { length: 64 }).notNull(),
		toolsUsed: text('tools_used').array().notNull(),
		inputTokens: integer('input_tokens').notNull().default(0),
		outputTokens: integer('output_tokens').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index('ai_turns_conversation_created_idx').on(table.conversationId, table.createdAt),
		index('ai_turns_member_created_idx').on(table.membershipId, table.createdAt),
	],
);

export type AiActionStatus = 'proposed' | 'done' | 'cancelled' | 'expired' | 'failed';

/** A change the assistant proposed. Nothing happens until its owner confirms it. */
export const aiActions = pgTable(
	'ai_actions',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		membershipId: uuid('membership_id')
			.notNull()
			.references(() => memberships.id, { onDelete: 'cascade' }),
		conversationId: uuid('conversation_id').references(() => aiConversations.id, {
			onDelete: 'set null',
		}),
		tool: varchar('tool', { length: 64 }).notNull(),
		input: jsonb('input').notNull(),
		summary: text('summary').notNull(),
		status: varchar('status', { length: 16 }).$type<AiActionStatus>().notNull().default('proposed'),
		result: jsonb('result'),
		error: text('error'),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		decidedAt: timestamp('decided_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index('ai_actions_member_status_idx').on(table.membershipId, table.status)],
);

export type AiConversationRecord = typeof aiConversations.$inferSelect;
export type AiTurnRecord = typeof aiTurns.$inferSelect;
export type AiActionRecord = typeof aiActions.$inferSelect;
