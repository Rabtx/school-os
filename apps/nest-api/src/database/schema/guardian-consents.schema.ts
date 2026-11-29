import {
	boolean,
	index,
	pgTable,
	timestamp,
	uniqueIndex,
	uuid,
	varchar,
} from 'drizzle-orm/pg-core';

import { guardians } from './guardians.schema';
import { memberships } from './memberships.schema';
import { tenants } from './tenants.schema';

export type ConsentChannel = 'whatsapp' | 'sms';
/** The guardian answered themselves, or a staff member recorded what they said or signed. */
export type ConsentSource = 'guardian' | 'staff';

/**
 * A guardian's answer about being messaged on one channel (Settings · Privacy & consent, Figma
 * `232:144456`). No row means they have not answered yet. Every change is also in `audit_logs`.
 */
export const guardianConsents = pgTable(
	'guardian_consents',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		guardianId: uuid('guardian_id')
			.notNull()
			.references(() => guardians.id, { onDelete: 'cascade' }),
		channel: varchar('channel', { length: 16 }).$type<ConsentChannel>().notNull(),
		granted: boolean('granted').notNull(),
		source: varchar('source', { length: 16 }).$type<ConsentSource>().notNull(),
		recordedByMembershipId: uuid('recorded_by_membership_id').references(() => memberships.id, {
			onDelete: 'set null',
		}),
		recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex('guardian_consents_guardian_channel_unique').on(table.guardianId, table.channel),
		index('guardian_consents_tenant_idx').on(table.tenantId),
	],
);

export type GuardianConsentRecord = typeof guardianConsents.$inferSelect;
