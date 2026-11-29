import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppConfigService } from '@/config/app-config.service';
import { DatabaseService } from '@/database/database.service';
import {
	approvalRequests,
	campuses,
	guardians,
	memberships,
	messages,
	type OutboxEventRecord,
	outboxEvents,
	studentGuardians,
	students,
	tenants,
	users,
} from '@/database/schema';
import { ApprovalDecidedOutboxHandler } from '@/modules/approvals/approval-decided.handler';
import type { ApprovalsRegistry } from '@/modules/approvals/approvals.registry';
import { ApprovalsRepository } from '@/modules/approvals/approvals.repository';
import { LeaveHandler } from '@/modules/approvals/handlers/leave.handler';
import type { MembershipsService } from '@/modules/memberships/memberships.service';
import { MessagesRepository } from '@/modules/messages/messages.repository';
import { MessagesService } from '@/modules/messages/messages.service';

describe('telling families about decided requests (database)', () => {
	const config = new AppConfigService();
	const database = new DatabaseService(config);
	const repository = new ApprovalsRepository(database);
	// Only `familyUpdate` is used, and it reads nothing but the payload.
	const leave = Object.create(LeaveHandler.prototype) as LeaveHandler;
	const registry = { get: () => leave } as unknown as ApprovalsRegistry;
	const handler = new ApprovalDecidedOutboxHandler(
		repository,
		registry,
		new MessagesService(new MessagesRepository(database), {} as MembershipsService, {} as never),
		database,
	);
	const email = `decided-${randomUUID()}@example.com`;
	let tenantId = '';
	let parentMembershipId = '';
	let studentId = '';

	const request = async (
		status: 'approved' | 'declined' | 'expired' | 'pending',
		decidedAt: Date,
	) => {
		const [row] = await database.db
			.insert(approvalRequests)
			.values({
				tenantId,
				type: 'leave',
				status,
				approverRole: 'leadership',
				payload: {
					studentId,
					studentName: 'Ali Hassan',
					fromDate: '2026-12-01',
					toDate: '2026-12-02',
				},
				dedupeKey: `leave:${randomUUID()}`,
				requestedByMembershipId: parentMembershipId,
				decidedAt: status === 'pending' ? null : decidedAt,
				decisionReason: status === 'declined' ? 'Exams that week' : null,
				result: status === 'approved' ? { headline: 'Ali is excused.' } : null,
			})
			.returning();
		return row!;
	};
	const event = (approvalId: string, status: string, decidedAt: Date) =>
		({
			payload: { tenantId, approvalId, status, decidedAt: decidedAt.toISOString() },
		}) as unknown as OutboxEventRecord;
	const updates = () =>
		database.db
			.select({ body: messages.body })
			.from(messages)
			.where(and(eq(messages.tenantId, tenantId), eq(messages.kind, 'request_update')));

	beforeAll(async () => {
		const [tenant] = await database.db
			.insert(tenants)
			.values({ name: 'Decided School', slug: `decided-${randomUUID().slice(0, 8)}` })
			.returning();
		tenantId = tenant!.id;
		const [user] = await database.db
			.insert(users)
			.values({
				email,
				username: `decided_${randomUUID().replaceAll('-', '').slice(0, 10)}`,
				passwordHash: 'hash',
			})
			.returning();
		const [membership] = await database.db
			.insert(memberships)
			.values({ tenantId, userId: user!.id, role: 'parent', status: 'active' })
			.returning();
		parentMembershipId = membership!.id;
		const [campus] = await database.db
			.insert(campuses)
			.values({ tenantId, name: 'Main', code: 'MAIN' })
			.returning();
		const [student] = await database.db
			.insert(students)
			.values({
				tenantId,
				campusId: campus!.id,
				studentCode: 'D-1',
				firstName: 'Ali',
				lastName: 'Hassan',
			})
			.returning();
		studentId = student!.id;
		const [guardian] = await database.db
			.insert(guardians)
			.values({ tenantId, firstName: 'Hassan', lastName: 'Raza', membershipId: parentMembershipId })
			.returning();
		await database.db
			.insert(studentGuardians)
			.values({ tenantId, studentId, guardianId: guardian!.id, relationship: 'father' });
	});

	it('tells the parent an approved leave once the decision stands', async () => {
		const decidedAt = new Date('2026-11-30T05:00:00.000Z');
		const row = await request('approved', decidedAt);
		await handler.handle(event(row.id, 'approved', decidedAt));
		expect((await updates()).map((m) => m.body)).toEqual([
			'Your leave request for Ali (Tue 1 to Wed 2 Dec) was approved. The days are marked excused.',
		]);
	});

	it('tells the parent a declined leave with the reason', async () => {
		const decidedAt = new Date('2026-11-30T06:00:00.000Z');
		const row = await request('declined', decidedAt);
		await handler.handle(event(row.id, 'declined', decidedAt));
		expect((await updates()).at(-1)?.body).toContain('was not approved. Reason: Exams that week');
	});

	it('says nothing for an approval that was undone, or decided again since', async () => {
		const before = (await updates()).length;
		const decidedAt = new Date('2026-11-30T07:00:00.000Z');
		const undone = await request('pending', decidedAt);
		await handler.handle(event(undone.id, 'approved', decidedAt));
		const reapproved = await request('approved', new Date('2026-11-30T07:05:00.000Z'));
		await handler.handle(event(reapproved.id, 'approved', decidedAt));
		expect(await updates()).toHaveLength(before);
	});

	it('queues decisions for after the undo window, and expiries straight away', async () => {
		const decidedAt = new Date('2026-11-30T08:00:00.000Z');
		const row = await request('approved', decidedAt);
		await repository.queueDecided(
			tenantId,
			row.id,
			'approved',
			decidedAt,
			new Date(decidedAt.getTime() + 16_000),
		);
		const [queued] = await database.db
			.select()
			.from(outboxEvents)
			.where(eq(outboxEvents.aggregateId, row.id));
		expect(queued).toMatchObject({ eventType: 'approvals.decided.v1', status: 'pending' });
		expect(queued?.nextAttemptAt.toISOString()).toBe('2026-11-30T08:00:16.000Z');

		const stale = await database.db
			.insert(approvalRequests)
			.values({
				tenantId,
				type: 'leave',
				status: 'pending',
				approverRole: 'leadership',
				payload: {
					studentId,
					studentName: 'Ali Hassan',
					fromDate: '2026-11-01',
					toDate: '2026-11-02',
				},
				dedupeKey: `leave:${randomUUID()}`,
				requestedByMembershipId: parentMembershipId,
				expiresAt: new Date('2026-11-03T00:00:00Z'),
			})
			.returning();
		expect(await repository.expireDue(tenantId, new Date('2026-11-30T09:00:00Z'))).toBe(1);
		const [expiry] = await database.db
			.select()
			.from(outboxEvents)
			.where(eq(outboxEvents.aggregateId, stale[0]!.id));
		await handler.handle(expiry!);
		expect((await updates()).at(-1)?.body).toContain('Nobody decided your leave request for Ali');
	});

	afterAll(async () => {
		if (tenantId) await database.db.delete(tenants).where(eq(tenants.id, tenantId));
		await database.db.delete(users).where(eq(users.email, email));
		await database.onModuleDestroy();
	});
});
