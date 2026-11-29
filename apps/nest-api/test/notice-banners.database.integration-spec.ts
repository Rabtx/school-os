import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppConfigService } from '@/config/app-config.service';
import { DatabaseService } from '@/database/database.service';
import {
	academicYears,
	campuses,
	classes,
	enrollments,
	guardians,
	memberships,
	noticeRecipients,
	notices,
	sections,
	studentGuardians,
	students,
	tenants,
	users,
} from '@/database/schema';
import type { MembershipsService } from '@/modules/memberships/memberships.service';
import { NoticesRepository } from '@/modules/notices/notices.repository';
import { NoticesService } from '@/modules/notices/notices.service';
import type { StaffRepository } from '@/modules/staff/staff.repository';

describe('notice banners, scheduling and templates (database)', () => {
	const config = new AppConfigService();
	const database = new DatabaseService(config);
	const members: Record<string, { id: string; role: string }> = {};
	const membershipAccess = {
		requireActiveMembership: async (userId: string) => members[userId],
		listRoleCodes: async (_id: string, role: string) => [role],
	} as unknown as MembershipsService;
	const staff = { listTeacherAssignedSectionIds: async () => [] } as unknown as StaffRepository;
	const service = new NoticesService(new NoticesRepository(database), membershipAccess, staff);
	const emails: string[] = [];
	let tenantId = '';
	let studentId = '';

	const addMember = async (key: string, role: 'principal' | 'teacher' | 'parent') => {
		const email = `banner-${key}-${randomUUID()}@example.com`;
		emails.push(email);
		const [user] = await database.db
			.insert(users)
			.values({
				email,
				username: `banner_${randomUUID().replaceAll('-', '').slice(0, 10)}`,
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
	const draft = (extra: Record<string, unknown> = {}) =>
		service.create('principal', tenantId, {
			title: 'Bus route 2 is 30 minutes late',
			body: 'A road block near Jutial.',
			audience: { kind: 'all_parents' },
			...extra,
		});

	beforeAll(async () => {
		const [tenant] = await database.db
			.insert(tenants)
			.values({ name: 'Banner School', slug: `banner-${randomUUID().slice(0, 8)}` })
			.returning();
		tenantId = tenant!.id;
		await addMember('principal', 'principal');
		await addMember('teacher', 'teacher');
		const parentA = await addMember('parentA', 'parent');
		const parentB = await addMember('parentB', 'parent');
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
			})
			.returning();
		const [student] = await database.db
			.insert(students)
			.values({
				tenantId,
				campusId: campus!.id,
				studentCode: 'B-1',
				firstName: 'Ali',
				lastName: 'Hassan',
			})
			.returning();
		studentId = student!.id;
		await database.db
			.insert(enrollments)
			.values({ tenantId, studentId, sectionId: section!.id, academicYearId: year!.id });
		for (const [membershipId, name] of [
			[parentA, 'Hassan'],
			[parentB, 'Ayesha'],
		] as const) {
			// oxlint-disable-next-line no-await-in-loop -- two guardians, in order
			const [guardian] = await database.db
				.insert(guardians)
				.values({ tenantId, firstName: name, lastName: 'Raza', membershipId })
				.returning();
			// oxlint-disable-next-line no-await-in-loop -- the link needs the guardian first
			await database.db
				.insert(studentGuardians)
				.values({ tenantId, studentId, guardianId: guardian!.id, relationship: 'father' });
		}
	});

	it('refuses a banner that ends in the past', async () => {
		await expect(
			draft({ showAsBanner: true, bannerUntil: new Date(Date.now() - 60_000).toISOString() }),
		).rejects.toMatchObject({ response: { code: 'NOTICE_BANNER_TIME' } });
	});

	it('schedules a banner for later and sends it when due', async () => {
		const now = new Date();
		const created = await draft({
			showAsBanner: true,
			importance: 'urgent',
			bannerUntil: new Date(now.getTime() + 3 * 60 * 60_000).toISOString(),
		});
		await expect(
			service.schedule(
				'principal',
				tenantId,
				created.id,
				new Date(now.getTime() - 1000).toISOString(),
			),
		).rejects.toMatchObject({ response: { code: 'NOTICE_SCHEDULE_TIME' } });
		await expect(
			service.schedule(
				'teacher',
				tenantId,
				created.id,
				new Date(now.getTime() + 600_000).toISOString(),
			),
		).rejects.toBeTruthy();

		const sendAt = new Date(now.getTime() + 10 * 60_000);
		const scheduled = await service.schedule(
			'principal',
			tenantId,
			created.id,
			sendAt.toISOString(),
		);
		expect(scheduled).toMatchObject({ status: 'scheduled', scheduledFor: sendAt.toISOString() });
		expect((await service.list('principal', tenantId, { tab: 'scheduled' })).totals.scheduled).toBe(
			1,
		);

		expect(await service.sendDue(now)).toBe(0);
		expect(await service.sendDue(new Date(sendAt.getTime() + 1000))).toBe(1);
		const [row] = await database.db.select().from(notices).where(eq(notices.id, created.id));
		expect(row).toMatchObject({ status: 'sent', importance: 'urgent', showAsBanner: true });
		const recipients = await database.db
			.select()
			.from(noticeRecipients)
			.where(eq(noticeRecipients.noticeId, created.id));
		expect(recipients).toHaveLength(2);
	});

	it('shows the banner to its audience until dismissed or ended', async () => {
		const parentA = await service.banners('parentA', tenantId);
		expect(parentA.banners).toHaveLength(1);
		expect(parentA.banners[0]).toMatchObject({
			importance: 'urgent',
			title: 'Bus route 2 is 30 minutes late',
		});
		expect((await service.banners('teacher', tenantId)).banners).toHaveLength(0);

		const noticeId = parentA.banners[0]!.id;
		await service.dismissBanner('parentA', tenantId, noticeId);
		expect((await service.banners('parentA', tenantId)).banners).toHaveLength(0);
		expect((await service.banners('parentB', tenantId)).banners).toHaveLength(1);

		await expect(service.endBanner('teacher', tenantId, noticeId)).rejects.toMatchObject({
			response: { code: 'NOTICES_FORBIDDEN' },
		});
		await service.endBanner('principal', tenantId, noticeId);
		expect((await service.banners('parentB', tenantId)).banners).toHaveLength(0);
	});

	it('puts a scheduled notice back to a draft if nobody is left to send to', async () => {
		const created = await draft();
		const sendAt = new Date(Date.now() + 5 * 60_000);
		await service.schedule('principal', tenantId, created.id, sendAt.toISOString());
		await database.db
			.update(students)
			.set({ status: 'inactive' })
			.where(eq(students.id, studentId));
		expect(await service.sendDue(new Date(sendAt.getTime() + 1000))).toBe(0);
		const [row] = await database.db.select().from(notices).where(eq(notices.id, created.id));
		expect(row).toMatchObject({ status: 'draft', scheduledFor: null });
		await database.db.update(students).set({ status: 'active' }).where(eq(students.id, studentId));
	});

	it('saves templates, and only their author or leadership removes them', async () => {
		const saved = await service.createTemplate('teacher', tenantId, {
			name: 'Bus delay',
			title: 'Bus route is late',
			body: 'Buses will reach stops about 30 minutes later than usual.',
		});
		expect(
			(await service.listTemplates('principal', tenantId)).templates.map((t) => t.name),
		).toEqual(['Bus delay']);
		const other = await service.createTemplate('principal', tenantId, {
			name: 'Closed',
			title: 'School closed',
			body: 'School is closed today.',
		});
		await expect(service.deleteTemplate('teacher', tenantId, other.id)).rejects.toMatchObject({
			response: { code: 'NOTICE_TEMPLATE_NOT_FOUND' },
		});
		await service.deleteTemplate('teacher', tenantId, saved.id);
		await service.deleteTemplate('principal', tenantId, other.id);
		expect((await service.listTemplates('principal', tenantId)).templates).toHaveLength(0);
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
