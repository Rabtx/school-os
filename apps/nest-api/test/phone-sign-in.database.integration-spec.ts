import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppConfigService } from '@/config/app-config.service';
import { DatabaseService } from '@/database/database.service';
import {
	guardians,
	membershipRoles,
	memberships,
	phoneChallenges,
	tenants,
	userProfiles,
	users,
} from '@/database/schema';
import { AuthCryptoService } from '@/modules/auth/auth-crypto.service';
import type { AuthService } from '@/modules/auth/auth.service';
import { PhoneSignInRepository } from '@/modules/auth/phone-sign-in.repository';
import { MAX_CODES_PER_HOUR, PhoneSignInService } from '@/modules/auth/phone-sign-in.service';
import type { SmsProvider } from '@/modules/delivery/providers/delivery-provider';

const metadata = { ipAddress: '127.0.0.1', userAgent: 'integration' };

/** Random numbers so reruns against the same database never collide. */
const digits = () => String(Math.floor(1_000_000 + Math.random() * 8_999_999));

describe('phone sign-in (database)', () => {
	const config = new AppConfigService();
	const database = new DatabaseService(config);
	const sent: { to: string; body: string }[] = [];
	const sms = {
		name: 'test',
		live: false,
		send: vi.fn(async (message: { to: string; body: string }) => {
			sent.push(message);
			return { providerMessageId: 'sms' };
		}),
	} as unknown as SmsProvider;
	const auth = {
		createSessionForUser: vi.fn(async (user: { id: string }) => ({ userId: user.id })),
	} as unknown as AuthService;
	const service = new PhoneSignInService(
		config,
		new AuthCryptoService(config),
		new PhoneSignInRepository(database),
		auth,
		sms,
	);

	const parentPhone = `0300 ${digits()}`;
	const parentE164 = `92300${parentPhone.slice(5)}`;
	const teacherPhone = `0301 ${digits()}`;
	const tenantIds: string[] = [];
	let teacherUserId = '';

	const codeFor = async (phone: string) => {
		const result = await service.requestCode(phone);
		return result.developmentCode;
	};

	beforeAll(async () => {
		for (const name of ['Phone School A', 'Phone School B']) {
			// oxlint-disable-next-line no-await-in-loop -- two schools, in order
			const [tenant] = await database.db
				.insert(tenants)
				.values({ name, slug: `phone-${randomUUID().slice(0, 8)}` })
				.returning();
			tenantIds.push(tenant!.id);
		}
		// The same mother is a guardian at both schools, typed two different ways.
		await database.db.insert(guardians).values([
			{ tenantId: tenantIds[0]!, firstName: 'Ayesha', lastName: 'Raza', phone: parentPhone },
			{
				tenantId: tenantIds[1]!,
				firstName: 'Ayesha',
				lastName: 'Raza',
				phone: `+92-300-${parentPhone.slice(5)}`,
			},
		]);

		// A teacher who is also a parent at school A, already linked through her staff account.
		const [teacher] = await database.db
			.insert(users)
			.values({
				email: `phone-teacher-${randomUUID()}@example.com`,
				username: `phone_teacher_${randomUUID().replaceAll('-', '').slice(0, 10)}`,
				passwordHash: 'hash',
			})
			.returning();
		teacherUserId = teacher!.id;
		const [membership] = await database.db
			.insert(memberships)
			.values({ tenantId: tenantIds[0]!, userId: teacherUserId, role: 'teacher', status: 'active' })
			.returning();
		await database.db
			.insert(membershipRoles)
			.values({ membershipId: membership!.id, role: 'teacher' });
		await database.db.insert(guardians).values({
			tenantId: tenantIds[0]!,
			firstName: 'Sana',
			lastName: 'Iqbal',
			phone: teacherPhone,
			membershipId: membership!.id,
		});
	});

	it('answers the same for a number no school knows, and sends nothing', async () => {
		const result = await service.requestCode('0399 0000001');
		expect(result.accepted).toBe(true);
		expect(result.developmentCode).toBeUndefined();
		expect(sms.send).not.toHaveBeenCalled();
	});

	it('refuses something that is not a phone number', async () => {
		await expect(service.requestCode('12')).rejects.toMatchObject({
			response: { code: 'AUTH_INVALID_PHONE' },
		});
	});

	it('signs a parent in, creating one account linked to both schools', async () => {
		const code = await codeFor(parentPhone);
		expect(code).toMatch(/^\d{6}$/);
		expect(sent.at(-1)).toMatchObject({ to: parentE164 });
		expect(sent.at(-1)?.body).toContain(code);

		const wrong = code === '000000' ? '111111' : '000000';
		await expect(service.verifyCode(parentPhone, wrong, metadata)).rejects.toMatchObject({
			response: { code: 'AUTH_INVALID_PHONE_CODE' },
		});
		await service.verifyCode(parentPhone, code!, metadata);

		const [account] = await database.db.select().from(users).where(eq(users.phone, parentE164));
		expect(account).toMatchObject({ phone: parentE164, passwordHash: null });
		expect(account?.email).toBe(`phone-${parentE164}@phone.invalid`);
		expect(account?.phoneVerifiedAt).toBeInstanceOf(Date);
		const [profile] = await database.db
			.select()
			.from(userProfiles)
			.where(eq(userProfiles.userId, account!.id));
		expect(profile?.displayName).toBe('Ayesha Raza');
		const linked = await database.db
			.select({ tenantId: memberships.tenantId, role: memberships.role })
			.from(guardians)
			.innerJoin(memberships, eq(memberships.id, guardians.membershipId))
			.where(and(inArray(guardians.tenantId, tenantIds), eq(memberships.userId, account!.id)));
		expect(linked).toHaveLength(2);
		expect(linked.every((row) => row.role === 'parent')).toBe(true);

		// The code is spent.
		await expect(service.verifyCode(parentPhone, code!, metadata)).rejects.toMatchObject({
			response: { code: 'AUTH_INVALID_PHONE_CODE' },
		});
	});

	it('signs the same parent into the same account next time', async () => {
		const code = await codeFor(`+92 300 ${parentPhone.slice(5)}`);
		const session = (await service.verifyCode(parentPhone, code!, metadata)) as unknown as {
			userId: string;
		};
		const accounts = await database.db.select().from(users).where(eq(users.phone, parentE164));
		expect(accounts).toHaveLength(1);
		expect(session.userId).toBe(accounts[0]?.id);
		const parentMemberships = await database.db
			.select()
			.from(memberships)
			.where(eq(memberships.userId, accounts[0]!.id));
		expect(parentMemberships).toHaveLength(2);
	});

	it('locks a code after too many wrong tries', async () => {
		const code = await codeFor(parentPhone);
		const wrong = code === '000000' ? '111111' : '000000';
		for (let attempt = 0; attempt < config.otpMaxAttempts; attempt += 1) {
			// oxlint-disable-next-line no-await-in-loop -- each wrong try counts in order
			await expect(service.verifyCode(parentPhone, wrong, metadata)).rejects.toBeTruthy();
		}
		await expect(service.verifyCode(parentPhone, code!, metadata)).rejects.toMatchObject({
			response: { code: 'AUTH_INVALID_PHONE_CODE' },
		});
	});

	it('sends at most a few codes an hour to one number', async () => {
		const [{ count } = { count: 0 }] = await database.db
			.select({ count: phoneChallenges.id })
			.from(phoneChallenges)
			.where(eq(phoneChallenges.phone, parentE164))
			.then((rows) => [{ count: rows.length }]);
		for (let index = count; index < MAX_CODES_PER_HOUR; index += 1) {
			// oxlint-disable-next-line no-await-in-loop -- fill up the hour
			await codeFor(parentPhone);
		}
		const before = sent.length;
		expect(await codeFor(parentPhone)).toBeUndefined();
		expect(sent.length).toBe(before);
	});

	it('will not open a staff account with a phone code', async () => {
		const code = await codeFor(teacherPhone);
		await expect(service.verifyCode(teacherPhone, code!, metadata)).rejects.toMatchObject({
			response: { code: 'AUTH_PHONE_SIGN_IN_NOT_FOR_STAFF' },
		});
		// Nothing about the staff account changed.
		const [teacher] = await database.db.select().from(users).where(eq(users.id, teacherUserId));
		expect(teacher?.phone).toBeNull();
	});

	afterAll(async () => {
		const parent = await database.db.select().from(users).where(eq(users.phone, parentE164));
		await database.db.delete(tenants).where(inArray(tenants.id, tenantIds));
		await database.db
			.delete(users)
			.where(inArray(users.id, [teacherUserId, ...parent.map((row) => row.id)]));
		await database.db
			.delete(phoneChallenges)
			.where(inArray(phoneChallenges.phone, [parentE164, `92301${teacherPhone.slice(5)}`]));
		await database.onModuleDestroy();
	});
});
