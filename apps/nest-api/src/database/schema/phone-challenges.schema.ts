import { index, integer, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

/**
 * A one-time sign-in code sent by SMS. It is keyed by the phone, not a user, because a parent may
 * not have an account until the code proves the number is theirs.
 */
export const phoneChallenges = pgTable(
	'phone_challenges',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		phone: varchar('phone', { length: 20 }).notNull(),
		codeHash: varchar('code_hash', { length: 64 }).notNull(),
		attempts: integer('attempts').notNull().default(0),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		consumedAt: timestamp('consumed_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index('phone_challenges_phone_created_idx').on(table.phone, table.createdAt),
		index('phone_challenges_expires_at_idx').on(table.expiresAt),
	],
);

export type PhoneChallengeRecord = typeof phoneChallenges.$inferSelect;
