import {
	boolean,
	index,
	integer,
	pgTable,
	smallint,
	time,
	timestamp,
	uuid,
	varchar,
} from 'drizzle-orm/pg-core';

import { tenants } from './tenants.schema';

/** Leadership only, or also the student's class teacher. */
export type MedicalAccess = 'leadership' | 'leadership_and_class_teacher';

export const tenantSettings = pgTable(
	'tenant_settings',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		tenantId: uuid('tenant_id')
			.notNull()
			.references(() => tenants.id, { onDelete: 'cascade' })
			.unique(),
		academicYearStartMonth: smallint('academic_year_start_month').notNull().default(4),
		attendanceGraceMinutes: integer('attendance_grace_minutes').notNull().default(15),
		quietHoursStart: time('quiet_hours_start').notNull().default('22:00'),
		quietHoursEnd: time('quiet_hours_end').notNull().default('07:00'),
		/** Who may open a student's medical notes, always with a reason and a log entry. */
		medicalAccess: varchar('medical_access', { length: 32 })
			.$type<MedicalAccess>()
			.notNull()
			.default('leadership'),
		/** Tell the family each time someone opens their child's medical notes. */
		notifyFamilyOnMedicalAccess: boolean('notify_family_on_medical_access').notNull().default(true),
		/** The assistant for this school; it also needs the API's Claude key. */
		aiEnabled: boolean('ai_enabled').notNull().default(true),
		/** Questions per person per day; null uses the API's default. */
		aiDailyLimit: integer('ai_daily_limit'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(table) => [index('tenant_settings_tenant_id_idx').on(table.tenantId)],
);

export type TenantSettingsRecord = typeof tenantSettings.$inferSelect;
