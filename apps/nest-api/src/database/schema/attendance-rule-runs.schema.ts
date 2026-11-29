import { date, jsonb, pgTable, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';

import { tenants } from './tenants.schema';

export type AttendanceRule = 'auto_absent';

/**
 * A scheduled attendance rule that has run for a school on a day. The unique key is how one
 * worker claims the run, so the rule fires once a day even with several API instances.
 */
export const attendanceRuleRuns = pgTable(
	'attendance_rule_runs',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' }),
		runDate: date('run_date').notNull(),
		rule: varchar('rule', { length: 32 }).$type<AttendanceRule>().notNull(),
		/** What it did, for support: counts, or why it skipped the day. */
		result: jsonb('result'),
		ranAt: timestamp('ran_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [
		uniqueIndex('attendance_rule_runs_unique').on(table.tenantId, table.runDate, table.rule),
	],
);

export type AttendanceRuleRunRecord = typeof attendanceRuleRuns.$inferSelect;
