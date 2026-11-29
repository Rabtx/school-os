import { Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';

import { DatabaseService } from '@/database/database.service';
import {
	guardians,
	membershipRoles,
	memberships,
	phoneChallenges,
	tenants,
	userProfiles,
	type UserRecord,
	users,
} from '@/database/schema';

/** Guardians whose stored number is this phone, whatever way the school typed it. */
const sameNumber = (phone: string) =>
	sql`right(regexp_replace(${guardians.phone}, '[^0-9]', '', 'g'), 10) = ${phone.slice(-10)}`;

/**
 * Phone sign-in storage: the SMS codes, and turning a proven number into an account linked to the
 * guardian records the school holds for it.
 */
@Injectable()
export class PhoneSignInRepository {
	constructor(private readonly database: DatabaseService) {}

	/** A number we would send a code to: an account's verified phone or a guardian's at a school. */
	async isKnownPhone(phone: string) {
		const [account] = await this.database.db
			.select({ id: users.id })
			.from(users)
			.where(and(eq(users.phone, phone), eq(users.isActive, true)))
			.limit(1);
		if (account) return true;
		const [guardian] = await this.database.db
			.select({ id: guardians.id })
			.from(guardians)
			.innerJoin(tenants, eq(tenants.id, guardians.tenantId))
			.where(
				and(
					sameNumber(phone),
					isNull(guardians.deletedAt),
					eq(tenants.status, 'active'),
					isNull(tenants.deletedAt),
				),
			)
			.limit(1);
		return Boolean(guardian);
	}

	async countChallengesSince(phone: string, since: Date) {
		const [row] = await this.database.db
			.select({ count: sql<number>`count(*)::int` })
			.from(phoneChallenges)
			.where(and(eq(phoneChallenges.phone, phone), gte(phoneChallenges.createdAt, since)));
		return row?.count ?? 0;
	}

	async createChallenge(input: typeof phoneChallenges.$inferInsert) {
		await this.database.db.insert(phoneChallenges).values(input);
	}

	async findLatestChallenge(phone: string) {
		const [row] = await this.database.db
			.select()
			.from(phoneChallenges)
			.where(and(eq(phoneChallenges.phone, phone), isNull(phoneChallenges.consumedAt)))
			.orderBy(desc(phoneChallenges.createdAt))
			.limit(1);
		return row ?? null;
	}

	async recordAttempt(id: string, attempts: number) {
		await this.database.db
			.update(phoneChallenges)
			.set({ attempts })
			.where(eq(phoneChallenges.id, id));
	}

	/** True when this call consumed the code; false when another request got there first. */
	async consumeChallenge(id: string, now: Date) {
		const consumed = await this.database.db
			.update(phoneChallenges)
			.set({ consumedAt: now })
			.where(and(eq(phoneChallenges.id, id), isNull(phoneChallenges.consumedAt)))
			.returning({ id: phoneChallenges.id });
		return consumed.length > 0;
	}

	/**
	 * The account for a phone that just proved itself. In order: the account that verified this
	 * number before, the account already linked to one of its guardian records, or a new parent
	 * account. Every guardian record for the number without an account is then linked to it, with
	 * a parent membership at that school.
	 */
	async findOrCreateUserForPhone(
		phone: string,
		now: Date,
		allowedRoles: ReadonlySet<string>,
	): Promise<{ user: UserRecord; refused: boolean }> {
		return this.database.db.transaction(async (transaction) => {
			const matching = await transaction
				.select({
					id: guardians.id,
					tenantId: guardians.tenantId,
					membershipId: guardians.membershipId,
					firstName: guardians.firstName,
					lastName: guardians.lastName,
				})
				.from(guardians)
				.innerJoin(tenants, eq(tenants.id, guardians.tenantId))
				.where(
					and(
						sameNumber(phone),
						isNull(guardians.deletedAt),
						eq(tenants.status, 'active'),
						isNull(tenants.deletedAt),
					),
				);

			let [user] = await transaction.select().from(users).where(eq(users.phone, phone)).limit(1);
			if (!user) {
				const linkedMembershipIds = matching
					.map((guardian) => guardian.membershipId)
					.filter((id): id is string => id !== null);
				if (linkedMembershipIds.length > 0) {
					[user] = await transaction
						.select({ user: users })
						.from(memberships)
						.innerJoin(users, eq(users.id, memberships.userId))
						.where(inArray(memberships.id, linkedMembershipIds))
						.limit(1)
						.then((rows) => rows.map((row) => row.user));
				}
			}
			if (user) {
				// Refuse before changing anything: a phone code must not touch a staff account.
				const roles = await transaction
					.select({ role: membershipRoles.role })
					.from(membershipRoles)
					.innerJoin(memberships, eq(memberships.id, membershipRoles.membershipId))
					.where(and(eq(memberships.userId, user.id), eq(memberships.status, 'active')));
				if (roles.some((row) => !allowedRoles.has(row.role))) return { user, refused: true };
			}
			if (!user) {
				// Accounts are keyed by email; a phone-only parent gets an address that can never
				// receive mail (RFC 2606 `.invalid`) until they add a real one.
				const [created] = await transaction
					.insert(users)
					.values({
						email: `phone-${phone}@phone.invalid`,
						username: `parent_${phone}`,
						passwordHash: null,
						phone,
						phoneVerifiedAt: now,
					})
					.returning();
				user = created;
				// Name the account the way the school knows the parent.
				const named = matching[0];
				if (created && named) {
					await transaction
						.insert(userProfiles)
						.values({
							userId: created.id,
							displayName: `${named.firstName} ${named.lastName}`.trim().slice(0, 100),
						})
						.onConflictDoNothing();
				}
			}
			if (!user) throw new Error('Phone sign-in could not load or create the account');

			if (user.phone !== phone || !user.phoneVerifiedAt) {
				const [updated] = await transaction
					.update(users)
					.set({ phone, phoneVerifiedAt: now, updatedAt: now })
					.where(eq(users.id, user.id))
					.returning();
				user = updated ?? user;
			}

			for (const guardian of matching.filter((row) => row.membershipId === null)) {
				// oxlint-disable-next-line no-await-in-loop -- one school at a time in this transaction
				const [existing] = await transaction
					.select({ id: memberships.id })
					.from(memberships)
					.where(and(eq(memberships.tenantId, guardian.tenantId), eq(memberships.userId, user.id)))
					.limit(1);
				let membershipId = existing?.id;
				if (!membershipId) {
					// oxlint-disable-next-line no-await-in-loop -- one school at a time in this transaction
					const [created] = await transaction
						.insert(memberships)
						.values({
							tenantId: guardian.tenantId,
							userId: user.id,
							role: 'parent',
							status: 'active',
						})
						.returning({ id: memberships.id });
					membershipId = created?.id;
					if (membershipId) {
						// oxlint-disable-next-line no-await-in-loop -- one school at a time in this transaction
						await transaction
							.insert(membershipRoles)
							.values({ membershipId, role: 'parent' })
							.onConflictDoNothing();
					}
				}
				if (!membershipId) continue;
				// oxlint-disable-next-line no-await-in-loop -- one school at a time in this transaction
				await transaction
					.update(guardians)
					.set({ membershipId, updatedAt: now })
					.where(and(eq(guardians.id, guardian.id), isNull(guardians.membershipId)));
			}
			return { user, refused: false };
		});
	}
}
