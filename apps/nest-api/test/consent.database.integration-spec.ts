import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppConfigService } from '@/config/app-config.service';
import { DatabaseService } from '@/database/database.service';
import {
	auditLogs,
	guardians,
	memberships,
	tenantCommunicationPolicies,
	tenants,
	users,
} from '@/database/schema';
import { ConsentRepository } from '@/modules/consent/consent.repository';
import { ConsentService } from '@/modules/consent/consent.service';
import type { SmsProvider } from '@/modules/delivery/providers/delivery-provider';
import type { MembershipsService } from '@/modules/memberships/memberships.service';

describe('consent (database)', () => {
	const config = new AppConfigService();
	const database = new DatabaseService(config);
	const sms = { send: vi.fn(async () => ({ providerMessageId: 'sms' })) };
	let tenantId = '';
	let parentMembershipId = '';
	let leaderMembershipId = '';
	const membershipAccess = {
		requireManagementAccess: async () => ({ id: leaderMembershipId }),
		requireActiveMembership: async () => ({ id: parentMembershipId }),
	} as unknown as MembershipsService;
	const service = new ConsentService(
		new ConsentRepository(database),
		membershipAccess,
		config,
		sms as unknown as SmsProvider,
	);
	const email = `consent-${randomUUID()}@example.com`;

	beforeAll(async () => {
		const [tenant] = await database.db
			.insert(tenants)
			.values({ name: 'Consent School', slug: `consent-${randomUUID().slice(0, 8)}` })
			.returning();
		tenantId = tenant!.id;
		await database.db.insert(tenantCommunicationPolicies).values({ tenantId });
		const [user] = await database.db
			.insert(users)
			.values({
				email,
				username: `consent_${randomUUID().replaceAll('-', '').slice(0, 10)}`,
				passwordHash: 'hash',
			})
			.returning();
		const [parent] = await database.db
			.insert(memberships)
			.values({ tenantId, userId: user!.id, role: 'parent', status: 'active' })
			.returning();
		parentMembershipId = parent!.id;
		leaderMembershipId = parent!.id;
		// Three reachable guardians (one is the signed-in parent) and one with no number.
		await database.db.insert(guardians).values([
			{
				tenantId,
				firstName: 'A',
				lastName: 'One',
				phone: '0300 1110001',
				membershipId: parentMembershipId,
			},
			{ tenantId, firstName: 'B', lastName: 'Two', phone: '0300 1110002' },
			{ tenantId, firstName: 'C', lastName: 'Three', phone: '0300 1110003' },
			{ tenantId, firstName: 'D', lastName: 'Four', phone: null },
		]);
	});

	it('starts with every reachable family pending', async () => {
		expect(await service.summary('u', tenantId)).toMatchObject({
			total: 3,
			optedIn: 0,
			declined: 0,
			pending: 3,
			requireConsent: true,
			consentLinkSentAt: null,
		});
	});

	it('lets a parent say yes to WhatsApp and no to SMS, and change their mind', async () => {
		expect(await service.mine('u', tenantId)).toEqual({
			whatsapp: null,
			sms: null,
			guardianRecords: 1,
		});
		await service.updateMine('u', tenantId, { channel: 'whatsapp', granted: false });
		await service.updateMine('u', tenantId, { channel: 'sms', granted: false });
		const mine = await service.updateMine('u', tenantId, { channel: 'whatsapp', granted: true });
		expect(mine).toEqual({ whatsapp: true, sms: false, guardianRecords: 1 });
		expect(await service.summary('u', tenantId)).toMatchObject({ optedIn: 1, pending: 2 });
		const audit = await database.db
			.select({ action: auditLogs.action })
			.from(auditLogs)
			.where(eq(auditLogs.tenantId, tenantId));
		expect(audit.map((row) => row.action)).toEqual(
			expect.arrayContaining(['consent.granted', 'consent.withdrawn']),
		);
	});

	it('texts the link to families who have not answered, once a day', async () => {
		const now = new Date('2026-11-30T05:00:00Z');
		const result = await service.sendLink('u', tenantId, now);
		expect(result.sent).toBe(2);
		expect(sms.send).toHaveBeenCalledWith(
			expect.objectContaining({ to: '923001110002', body: expect.stringContaining('/login') }),
		);
		await expect(
			service.sendLink('u', tenantId, new Date(now.getTime() + 60 * 60_000)),
		).rejects.toMatchObject({ response: { code: 'CONSENT_LINK_SENT_RECENTLY' } });
		expect((await service.summary('u', tenantId)).consentLinkSentAt).toBe(now.toISOString());
	});

	afterAll(async () => {
		if (tenantId) await database.db.delete(tenants).where(eq(tenants.id, tenantId));
		await database.db.delete(users).where(eq(users.email, email));
		await database.onModuleDestroy();
	});
});
