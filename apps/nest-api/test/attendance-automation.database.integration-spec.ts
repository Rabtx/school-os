import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppConfigService } from '@/config/app-config.service';
import { DatabaseService } from '@/database/database.service';
import {
	academicYears,
	attendanceMarks,
	attendanceRuleRuns,
	attendanceSessions,
	campuses,
	classes,
	enrollments,
	guardianConsents,
	guardians,
	memberships,
	messageDeliveries,
	messages,
	sections,
	studentGuardians,
	students,
	tenantMessagingChannels,
	tenants,
	users,
} from '@/database/schema';
import { AcademicRepository } from '@/modules/academic/academic.repository';
import { AttendanceRepository } from '@/modules/attendance/attendance.repository';
import { AttendanceService } from '@/modules/attendance/attendance.service';
import { GateScansService } from '@/modules/attendance/gate-scans.service';
import { AttendanceAutomationRepository } from '@/modules/attendance-automation/attendance-automation.repository';
import { AttendanceAutomationService } from '@/modules/attendance-automation/attendance-automation.service';
import { DeliveryRepository } from '@/modules/delivery/delivery.repository';
import { DeliveryService } from '@/modules/delivery/delivery.service';
import {
	SandboxSmsProvider,
	SandboxWhatsAppProvider,
} from '@/modules/delivery/providers/sandbox.providers';
import { MessagesRepository } from '@/modules/messages/messages.repository';
import { MessagesService } from '@/modules/messages/messages.service';
import type { MembershipsService } from '@/modules/memberships/memberships.service';
import { RulesRepository } from '@/modules/rules/rules.repository';
import { RulesService } from '@/modules/rules/rules.service';
import { StudentsRepository } from '@/modules/students/students.repository';

/** Monday 30 November 2026 in Karachi (UTC+5), the default school time zone. */
const DAY = '2026-11-30';
const at = (time: string, day = DAY) => new Date(`${day}T${time}:00+05:00`);

describe('attendance rules on a schedule (database)', () => {
	const config = new AppConfigService();
	const database = new DatabaseService(config);
	const membershipAccess = {
		requireManagementAccess: async () => ({ id: membershipId }),
	} as unknown as MembershipsService;
	const rules = new RulesService(new RulesRepository(database), membershipAccess);
	const attendanceRepository = new AttendanceRepository(database);
	const messagesService = new MessagesService(
		new MessagesRepository(database),
		membershipAccess,
		{} as never,
	);
	const automation = new AttendanceAutomationService(
		new AttendanceAutomationRepository(database),
		attendanceRepository,
		rules,
		messagesService,
	);
	const delivery = new DeliveryService(
		new DeliveryRepository(database),
		rules,
		messagesService,
		new SandboxWhatsAppProvider(),
		new SandboxSmsProvider(),
	);
	const studentsRepository = new StudentsRepository(database);
	const attendanceService = new AttendanceService(
		attendanceRepository,
		new AcademicRepository(database),
		studentsRepository,
		membershipAccess,
		{} as never,
		{} as never,
		rules,
	);
	const gateScans = new GateScansService(
		attendanceRepository,
		attendanceService,
		studentsRepository,
		rules,
		membershipAccess,
	);

	const userEmail = `automation-${randomUUID()}@example.com`;
	let tenantId = '';
	let membershipId = '';
	let sectionId = '';
	let campusId = '';
	const student: Record<'present' | 'unmarked' | 'unknown' | 'gate', string> = {
		present: '',
		unmarked: '',
		unknown: '',
		gate: '',
	};
	let alertedGuardianId = '';

	const school = () => ({ id: tenantId, name: 'Automation School' });
	const markOf = async (studentId: string, day = DAY) => {
		const [row] = await database.db
			.select({ status: attendanceMarks.status, by: attendanceMarks.markedByMembershipId })
			.from(attendanceMarks)
			.innerJoin(attendanceSessions, eq(attendanceSessions.id, attendanceMarks.sessionId))
			.where(
				and(eq(attendanceMarks.studentId, studentId), eq(attendanceSessions.sessionDate, day)),
			);
		return row ?? null;
	};

	beforeAll(async () => {
		const [tenant] = await database.db
			.insert(tenants)
			.values({ name: 'Automation School', slug: `automation-${randomUUID().slice(0, 8)}` })
			.returning();
		tenantId = tenant!.id;
		const [user] = await database.db
			.insert(users)
			.values({
				email: userEmail,
				username: `automation_${randomUUID().replaceAll('-', '').slice(0, 10)}`,
				passwordHash: 'hash',
			})
			.returning();
		const [membership] = await database.db
			.insert(memberships)
			.values({ tenantId, userId: user!.id, role: 'owner', status: 'active' })
			.returning();
		membershipId = membership!.id;
		const [campus] = await database.db
			.insert(campuses)
			.values({ tenantId, name: 'Main', code: 'MAIN' })
			.returning();
		campusId = campus!.id;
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
				campusId,
				classId: schoolClass!.id,
				academicYearId: year!.id,
				name: '7-B',
			})
			.returning();
		sectionId = section!.id;

		for (const [key, firstName] of [
			['present', 'Amna'],
			['unmarked', 'Saad'],
			['unknown', 'Hira'],
			['gate', 'Bilal'],
		] as const) {
			// oxlint-disable-next-line no-await-in-loop -- seed rows in a fixed order
			const [row] = await database.db
				.insert(students)
				.values({ tenantId, campusId, studentCode: `S-${key}`, firstName, lastName: 'Khan' })
				.returning();
			student[key] = row!.id;
			// oxlint-disable-next-line no-await-in-loop -- the enrollment needs the student first
			await database.db.insert(enrollments).values({
				tenantId,
				studentId: row!.id,
				sectionId,
				academicYearId: year!.id,
				enrolledOn: '2026-08-01',
			});
		}

		// Saad's father gets alerts; Hira's guardian has switched them off.
		const [father] = await database.db
			.insert(guardians)
			.values({ tenantId, firstName: 'Javed', lastName: 'Akhtar', phone: '0300 1234567' })
			.returning();
		alertedGuardianId = father!.id;
		const [quiet] = await database.db
			.insert(guardians)
			.values({ tenantId, firstName: 'Sana', lastName: 'Iqbal', phone: '0300 7654321' })
			.returning();
		await database.db.insert(studentGuardians).values([
			{ tenantId, studentId: student.unmarked, guardianId: father!.id, relationship: 'father' },
			{
				tenantId,
				studentId: student.unknown,
				guardianId: quiet!.id,
				relationship: 'mother',
				receivesNotifications: false,
			},
		]);
		// Saad's father agreed to WhatsApp and SMS; nobody else has answered.
		await database.db.insert(guardianConsents).values([
			{ tenantId, guardianId: father!.id, channel: 'whatsapp', granted: true, source: 'guardian' },
			{ tenantId, guardianId: father!.id, channel: 'sms', granted: true, source: 'guardian' },
		]);
		await database.db
			.insert(tenantMessagingChannels)
			.values({ tenantId, channel: 'whatsapp', status: 'connected', connectedAt: new Date() });

		// The teacher took roll call for Amna and left Hira as "unknown".
		const session = await attendanceRepository.findOrCreateClassSession(
			tenantId,
			{ id: sectionId, campusId },
			DAY,
		);
		await attendanceRepository.markStudents({
			tenantId,
			session,
			markedByMembershipId: membershipId,
			marks: [
				{ studentId: student.present, status: 'present' },
				{ studentId: student.unknown, status: 'unknown' },
			],
		});
	});

	it('does nothing before the policy says so', async () => {
		const result = await automation.runForTenant(school(), at('09:05'));
		expect(result.autoAbsent).toEqual({ ran: false });
		expect(result.alerts).toBe(0);
		expect(await markOf(student.unmarked)).toBeNull();
	});

	it('marks unmarked students absent once, and keeps the teacher’s marks', async () => {
		const first = await automation.runForTenant(school(), at('09:40'));
		expect(first.autoAbsent).toEqual({ ran: true, skipped: null, marked: 3 });
		expect(await markOf(student.unmarked)).toEqual({ status: 'absent', by: null });
		expect(await markOf(student.unknown)).toEqual({ status: 'absent', by: null });
		expect((await markOf(student.present))?.status).toBe('present');
		// Marked just now: families are not told until the marks have settled.
		expect(first.alerts).toBe(0);

		const again = await automation.runForTenant(school(), at('09:41'));
		expect(again.autoAbsent).toEqual({ ran: false });
	});

	it('sends one alert per guardian who wants them, and only once', async () => {
		const result = await automation.runForTenant(school(), at('09:55'));
		expect(result.alerts).toBe(1);
		const alerts = await database.db
			.select()
			.from(messages)
			.where(and(eq(messages.tenantId, tenantId), eq(messages.kind, 'absence_alert')));
		expect(alerts).toHaveLength(1);
		expect(alerts[0]?.body).toContain('Saad is not at school today (9:00 AM)');
		expect(alerts[0]?.direction).toBe('to_family');

		expect((await automation.runForTenant(school(), at('09:56'))).alerts).toBe(0);
	});

	it('sends the alert on WhatsApp, then by SMS when nobody reads it', async () => {
		const [alert] = await database.db
			.select()
			.from(messages)
			.where(and(eq(messages.tenantId, tenantId), eq(messages.kind, 'absence_alert')));
		const planned = await delivery.planForMessage(alert!.id, at('09:55'));
		expect(planned).toHaveLength(1);
		expect(planned[0]).toMatchObject({ template: 'absence_alert', status: 'queued' });
		expect(planned[0]?.templateParams).toEqual(['Automation School', 'Saad', '9:00 AM']);

		await delivery.processDue(100, at('09:56'));
		expect(await delivery.fallBackUnreadAlerts(at('10:05'))).toBe(0);
		expect(await delivery.fallBackUnreadAlerts(at('10:12'))).toBe(1);
		expect(await delivery.fallBackUnreadAlerts(at('10:13'))).toBe(0);
		const sent = await database.db
			.select({ channel: messageDeliveries.channel, status: messageDeliveries.status })
			.from(messageDeliveries)
			.where(eq(messageDeliveries.sourceId, alert!.id));
		expect(sent).toEqual(
			expect.arrayContaining([
				{ channel: 'whatsapp', status: 'delivered' },
				{ channel: 'sms', status: 'queued' },
			]),
		);

		const log = await delivery.alertsForDay(tenantId, DAY);
		expect(log.alerts).toHaveLength(1);
		expect(log.alerts[0]).toMatchObject({
			studentFirstName: 'Saad',
			sectionName: '7-B',
			guardianId: alertedGuardianId,
			replied: false,
			whatsapp: { status: 'delivered' },
			sms: { status: 'queued' },
		});
		expect((await delivery.alertsForDay(tenantId, '2026-11-29')).alerts).toHaveLength(0);
	});

	it('lets a late gate scan replace the rule’s absence, once, but not a teacher’s mark', async () => {
		const first = await gateScans.record(
			'user',
			tenantId,
			{
				scans: [
					{
						scanId: 'scan-1',
						studentCode: 'S-gate',
						scannedAt: at('09:50').toISOString(),
						direction: 'in',
					},
					{
						scanId: 'scan-2',
						studentId: student.present,
						scannedAt: at('09:51').toISOString(),
						direction: 'in',
					},
					{
						scanId: 'scan-3',
						studentCode: 'S-nobody',
						scannedAt: at('09:52').toISOString(),
						direction: 'in',
					},
				],
			},
			at('10:00'),
		);
		expect(first.results).toEqual([
			{ scanId: 'scan-1', result: 'late' },
			{ scanId: 'scan-2', result: 'unchanged' },
			{ scanId: 'scan-3', result: 'unknown_student' },
		]);
		expect(await markOf(student.gate)).toEqual({ status: 'late', by: membershipId });

		const resent = await gateScans.record(
			'user',
			tenantId,
			{
				scans: [
					{
						scanId: 'scan-1',
						studentCode: 'S-gate',
						scannedAt: at('09:50').toISOString(),
						direction: 'in',
					},
				],
			},
			at('10:30'),
		);
		expect(resent.results).toEqual([{ scanId: 'scan-1', result: 'duplicate' }]);
	});

	it('does not assign an offline scan to an enrollment starting after the school-local scan date', async () => {
		const [oldSection] = await database.db
			.select()
			.from(sections)
			.where(eq(sections.id, sectionId));
		const [transferStudent] = await database.db
			.insert(students)
			.values({ tenantId, campusId, studentCode: 'S-transfer', firstName: 'Ayan', lastName: 'Khan' })
			.returning();
		await studentsRepository.createEnrollmentAtomic({
			tenantId,
			studentId: transferStudent!.id,
			sectionId,
			academicYearId: oldSection!.academicYearId,
			enrolledOn: '2026-08-01',
			status: 'transferred',
		});
		const [laterSection] = await database.db
			.insert(sections)
			.values({
				tenantId,
				campusId,
				classId: oldSection!.classId,
				academicYearId: oldSection!.academicYearId,
				name: '7-C',
			})
			.returning();
		await studentsRepository.createEnrollmentAtomic({
			tenantId,
			studentId: transferStudent!.id,
			academicYearId: oldSection!.academicYearId,
			sectionId: laterSection!.id,
			enrolledOn: '2026-12-04',
			status: 'active',
		});

		const result = await gateScans.record(
			'user',
			tenantId,
			{
				scans: [
					{
						scanId: 'offline-before-transfer',
						studentId: transferStudent!.id,
						scannedAt: at('09:50', '2026-12-03').toISOString(),
						direction: 'in',
					},
					{
						scanId: 'after-transfer',
						studentId: transferStudent!.id,
						scannedAt: at('00:30', '2026-12-04').toISOString(),
						direction: 'out',
					},
				],
			},
			at('10:00', '2026-12-04'),
		);
		expect(result.results).toEqual([
			{ scanId: 'offline-before-transfer', result: 'not_enrolled' },
			{ scanId: 'after-transfer', result: 'recorded' },
		]);
		expect(await markOf(transferStudent!.id, '2026-12-03')).toBeNull();
	});

	it('leaves a day alone when nobody in the school was marked', async () => {
		const closed = '2026-12-01';
		const result = await automation.runForTenant(school(), at('09:40', closed));
		expect(result.autoAbsent).toMatchObject({ ran: true, marked: 0 });
		expect(await markOf(student.unmarked, closed)).toBeNull();
		const [run] = await database.db
			.select()
			.from(attendanceRuleRuns)
			.where(
				and(eq(attendanceRuleRuns.tenantId, tenantId), eq(attendanceRuleRuns.runDate, closed)),
			);
		expect(run?.result).toMatchObject({ skipped: expect.any(String) });
	});

	it('skips weekends', async () => {
		const result = await automation.runForTenant(school(), at('09:40', '2026-12-05'));
		expect(result.autoAbsent).toEqual({ ran: false });
	});

	afterAll(async () => {
		if (tenantId) await database.db.delete(tenants).where(eq(tenants.id, tenantId));
		await database.db.delete(users).where(eq(users.email, userEmail));
		await database.onModuleDestroy();
	});
});
