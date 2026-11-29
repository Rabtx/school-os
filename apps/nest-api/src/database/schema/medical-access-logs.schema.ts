import { boolean, index, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';

import { memberships } from './memberships.schema';
import { students } from './students.schema';
import { tenants } from './tenants.schema';

/** Why someone opened a child's medical notes (Figma `210:132707`). */
export type MedicalAccessReason = 'unwell' | 'trip' | 'family_asked' | 'other';

/** Every time someone opened a student's medical notes. Rows are never edited or removed. */
export const medicalAccessLogs = pgTable(
	'medical_access_logs',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		studentId: uuid('student_id')
			.notNull()
			.references(() => students.id, { onDelete: 'cascade' }),
		membershipId: uuid('membership_id').references(() => memberships.id, { onDelete: 'set null' }),
		reason: varchar('reason', { length: 24 }).$type<MedicalAccessReason>().notNull(),
		note: varchar('note', { length: 200 }),
		familyTold: boolean('family_told').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		index('medical_access_logs_student_created_idx').on(table.studentId, table.createdAt),
	],
);

export type MedicalAccessLogRecord = typeof medicalAccessLogs.$inferSelect;
