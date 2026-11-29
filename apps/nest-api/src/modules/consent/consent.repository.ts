import { Injectable } from '@nestjs/common';
import { and, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';

import { DatabaseService } from '@/database/database.service';
import {
	auditLogs,
	type ConsentChannel,
	type ConsentSource,
	guardianConsents,
	guardians,
	tenantCommunicationPolicies,
	tenants,
} from '@/database/schema';

/** Guardians the school can actually reach outside the app: on file, with a number. */
const reachable = (tenantId: string) =>
	and(eq(guardians.tenantId, tenantId), isNull(guardians.deletedAt), isNotNull(guardians.phone));

@Injectable()
export class ConsentRepository {
	constructor(private readonly database: DatabaseService) {}

	/** WhatsApp answers across the school's reachable guardians. */
	async summarize(tenantId: string) {
		const [row] = await this.database.db
			.select({
				total: sql<number>`count(*)::int`,
				optedIn: sql<number>`count(*) filter (where ${guardianConsents.granted} = true)::int`,
				declined: sql<number>`count(*) filter (where ${guardianConsents.granted} = false)::int`,
			})
			.from(guardians)
			.leftJoin(
				guardianConsents,
				and(
					eq(guardianConsents.guardianId, guardians.id),
					eq(guardianConsents.channel, 'whatsapp'),
				),
			)
			.where(reachable(tenantId));
		const total = row?.total ?? 0;
		const optedIn = row?.optedIn ?? 0;
		const declined = row?.declined ?? 0;
		return { total, optedIn, declined, pending: total - optedIn - declined };
	}

	/** Reachable guardians who have not answered about WhatsApp yet. */
	async listPending(tenantId: string) {
		return this.database.db
			.select({ id: guardians.id, phone: guardians.phone })
			.from(guardians)
			.leftJoin(
				guardianConsents,
				and(
					eq(guardianConsents.guardianId, guardians.id),
					eq(guardianConsents.channel, 'whatsapp'),
				),
			)
			.where(and(reachable(tenantId), isNull(guardianConsents.id)));
	}

	async findPolicy(tenantId: string) {
		const [row] = await this.database.db
			.select({
				requireConsent: tenantCommunicationPolicies.requireConsent,
				consentLinkSentAt: tenantCommunicationPolicies.consentLinkSentAt,
			})
			.from(tenantCommunicationPolicies)
			.where(eq(tenantCommunicationPolicies.tenantId, tenantId))
			.limit(1);
		return row ?? { requireConsent: true, consentLinkSentAt: null };
	}

	async markLinkSent(tenantId: string, at: Date, actorMembershipId: string, sent: number) {
		await this.database.db.transaction(async (transaction) => {
			await transaction
				.update(tenantCommunicationPolicies)
				.set({ consentLinkSentAt: at, updatedAt: at })
				.where(eq(tenantCommunicationPolicies.tenantId, tenantId));
			await transaction.insert(auditLogs).values({
				tenantId,
				actorMembershipId,
				action: 'consent.link_sent',
				resourceType: 'tenant',
				resourceId: tenantId,
				metadata: { sent },
			});
		});
	}

	async findSchoolName(tenantId: string) {
		const [row] = await this.database.db
			.select({ name: tenants.name })
			.from(tenants)
			.where(eq(tenants.id, tenantId))
			.limit(1);
		return row?.name ?? 'Your school';
	}

	/** The guardian records an app account answers for at one school. */
	async listGuardiansForMembership(tenantId: string, membershipId: string) {
		const rows = await this.database.db
			.select({ id: guardians.id })
			.from(guardians)
			.where(
				and(
					eq(guardians.tenantId, tenantId),
					eq(guardians.membershipId, membershipId),
					isNull(guardians.deletedAt),
				),
			);
		return rows.map((row) => row.id);
	}

	async listConsents(guardianIds: string[]) {
		if (guardianIds.length === 0) return [];
		return this.database.db
			.select()
			.from(guardianConsents)
			.where(inArray(guardianConsents.guardianId, guardianIds));
	}

	/** Records one answer for each guardian record, with an audit row for each. */
	async record(input: {
		tenantId: string;
		guardianIds: string[];
		channel: ConsentChannel;
		granted: boolean;
		source: ConsentSource;
		membershipId: string;
		now: Date;
	}) {
		if (input.guardianIds.length === 0) return;
		await this.database.db.transaction(async (transaction) => {
			await transaction
				.insert(guardianConsents)
				.values(
					input.guardianIds.map((guardianId) => ({
						tenantId: input.tenantId,
						guardianId,
						channel: input.channel,
						granted: input.granted,
						source: input.source,
						recordedByMembershipId: input.membershipId,
						recordedAt: input.now,
					})),
				)
				.onConflictDoUpdate({
					target: [guardianConsents.guardianId, guardianConsents.channel],
					set: {
						granted: input.granted,
						source: input.source,
						recordedByMembershipId: input.membershipId,
						recordedAt: input.now,
					},
				});
			await transaction.insert(auditLogs).values(
				input.guardianIds.map((guardianId) => ({
					tenantId: input.tenantId,
					actorMembershipId: input.membershipId,
					action: input.granted ? 'consent.granted' : 'consent.withdrawn',
					resourceType: 'guardian',
					resourceId: guardianId,
					metadata: { channel: input.channel, source: input.source },
				})),
			);
		});
	}
}
