import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppConfigService } from '@/config/app-config.service';
import { DatabaseService } from '@/database/database.service';
import {
	academicYears,
	auditLogs,
	campuses,
	classes,
	enrollments,
	guardians,
	medicalAccessLogs,
	memberships,
	messages,
	sections,
	studentGuardians,
	students,
	tenantSettings,
	tenants,
	users,
} from '@/database/schema';
import type { MembershipsService } from '@/modules/memberships/memberships.service';
import { MessagesRepository } from '@/modules/messages/messages.repository';
import { MessagesService } from '@/modules/messages/messages.service';
import { MedicalNotesRepository } from '@/modules/students/medical-notes.repository';
import { MedicalNotesService } from '@/modules/students/medical-notes.service';
import { toPublicStudent } from '@/modules/students/students.types';

describe('medical notes access (database)', () => {
	const config = new AppConfigService();
	const database = new DatabaseService(config);
	const members: Record<string, { id: string; role: string }> = {};
	const membershipAccess = {
		requireActiveMembership: async (userId: string) => members[userId],
		listRoleCodes: async (_id: string, role: string) => [role],
		requireManagementAccess: async (userId: string) => {
			if (!['principal', 'owner'].includes(members[userId]?.role ?? ''))
				throw new Error('forbidden');
			return members[userId];
		},
	} as unknown as MembershipsService;
	const messagesService = new MessagesService(
		new MessagesRepository(database),
		membershipAccess,
		{} as never,
	);
	const service = new MedicalNotesService(
		new MedicalNotesRepository(database),
		membershipAccess,
		messagesService,
	);
	const emails: string[] = [];
	let tenantId = '';
	let studentId = '';

	const addMember = async (key: string, role: 'principal' | 'teacher') => {
		const email = `medical-${key}-${randomUUID()}@example.com`;
		emails.push(email);
		const [user] = await database.db
			.insert(users)
			.values({
				email,
				username: `medical_${randomUUID().replaceAll('-', '').slice(0, 10)}`,
				passwordHash: 'hash',
			})
			.returning();
		const [membership] = await database.db
			.insert(memberships)
			.values({ tenantId, userId: user!.id, role, status: 'active' })
			.returning();
		members[key] = { id: membership!.id, role };
		return membership!.id;
	};

	beforeAll(async () => {
		const [tenant] = await database.db
			.insert(tenants)
			.values({ name: 'Medical School', slug: `medical-${randomUUID().slice(0, 8)}` })
			.returning();
		tenantId = tenant!.id;
		await database.db.insert(tenantSettings).values({ tenantId });
		await addMember('principal', 'principal');
		const homeroom = await addMember('homeroom', 'teacher');
		await addMember('otherTeacher', 'teacher');
		const [campus] = await database.db
			.insert(campuses)
			.values({ tenantId, name: 'Main', code: 'MAIN' })
			.returning();
		const [year] = await database.db
			.insert(academicYears)
			.values({
				tenantId,
				name: '2026-27',
				startsOn: '2026-08-01',
				endsOn: '2027-06-30',
				status: 'active',
			})
			.returning();
		const [schoolClass] = await database.db
			.insert(classes)
			.values({ tenantId, name: 'Class 7' })
			.returning();
		const [section] = await database.db
			.insert(sections)
			.values({
				tenantId,
				campusId: campus!.id,
				classId: schoolClass!.id,
				academicYearId: year!.id,
				name: '7-B',
				homeroomTeacherMembershipId: homeroom,
			})
			.returning();
		const [student] = await database.db
			.insert(students)
			.values({
				tenantId,
				campusId: campus!.id,
				studentCode: 'M-1',
				firstName: 'Ali',
				lastName: 'Hassan',
				medicalNotes: 'Asthma; inhaler in the bag.',
			})
			.returning();
		studentId = student!.id;
		await database.db
			.insert(enrollments)
			.values({ tenantId, studentId, sectionId: section!.id, academicYearId: year!.id });
		const [father] = await database.db
			.insert(guardians)
			.values({ tenantId, firstName: 'Hassan', lastName: 'Raza', phone: '0300 2223334' })
			.returning();
		await database.db
			.insert(studentGuardians)
			.values({ tenantId, studentId, guardianId: father!.id, relationship: 'father' });
	});

	it('keeps the notes out of the ordinary student record', async () => {
		const [row] = await database.db.select().from(students).where(eq(students.id, studentId));
		const view = toPublicStudent(row!) as Record<string, unknown>;
		expect(view.hasMedicalNotes).toBe(true);
		expect(view).not.toHaveProperty('medicalNotes');
	});

	it('opens them for leadership with a reason, logs it and tells the family', async () => {
		const opened = await service.open('principal', tenantId, studentId, { reason: 'unwell' });
		expect(opened).toMatchObject({ medicalNotes: 'Asthma; inhaler in the bag.', familyTold: true });
		const [log] = await database.db
			.select()
			.from(medicalAccessLogs)
			.where(eq(medicalAccessLogs.studentId, studentId));
		expect(log).toMatchObject({ reason: 'unwell', membershipId: members.principal?.id });
		const [notice] = await database.db
			.select()
			.from(messages)
			.where(and(eq(messages.tenantId, tenantId), eq(messages.kind, 'privacy_notice')));
		expect(notice?.body).toContain("opened Ali's medical notes. Reason: unwell at school");
		const audit = await database.db
			.select()
			.from(auditLogs)
			.where(
				and(
					eq(auditLogs.tenantId, tenantId),
					eq(auditLogs.action, 'students.medical_notes_opened'),
				),
			);
		expect(audit).toHaveLength(1);
	});

	it('refuses teachers unless the school lets the class teacher in', async () => {
		await expect(
			service.open('homeroom', tenantId, studentId, { reason: 'trip' }),
		).rejects.toMatchObject({ response: { code: 'MEDICAL_NOTES_FORBIDDEN' } });

		await database.db
			.update(tenantSettings)
			.set({ medicalAccess: 'leadership_and_class_teacher', notifyFamilyOnMedicalAccess: false })
			.where(eq(tenantSettings.tenantId, tenantId));
		const opened = await service.open('homeroom', tenantId, studentId, { reason: 'trip' });
		expect(opened.familyTold).toBe(false);
		await expect(
			service.open('otherTeacher', tenantId, studentId, { reason: 'trip' }),
		).rejects.toMatchObject({ response: { code: 'MEDICAL_NOTES_FORBIDDEN' } });
		const notices = await database.db
			.select()
			.from(messages)
			.where(and(eq(messages.tenantId, tenantId), eq(messages.kind, 'privacy_notice')));
		expect(notices).toHaveLength(1);
	});

	it('wants a few words when the reason is "other"', async () => {
		await expect(
			service.open('principal', tenantId, studentId, { reason: 'other' }),
		).rejects.toMatchObject({ response: { code: 'MEDICAL_NOTES_REASON_REQUIRED' } });
	});

	it('shows leadership every opening, newest first', async () => {
		const { entries } = await service.accessLog('principal', tenantId, studentId);
		expect(entries.map((entry) => entry.reason)).toEqual(['trip', 'unwell']);
		expect(entries[0]).toMatchObject({ role: 'teacher', familyTold: false });
		await expect(service.accessLog('homeroom', tenantId, studentId)).rejects.toThrow();
	});

	afterAll(async () => {
		if (tenantId) await database.db.delete(tenants).where(eq(tenants.id, tenantId));
		for (const email of emails) {
			// oxlint-disable-next-line no-await-in-loop -- a few test users
			await database.db.delete(users).where(eq(users.email, email));
		}
		await database.onModuleDestroy();
	});
});
