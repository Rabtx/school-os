import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';

import { AppConfigService } from '@/config/app-config.service';
import type { ConsentChannel } from '@/database/schema';
import { toWhatsAppNumber } from '@/modules/delivery/phone';
import { SMS_PROVIDER, type SmsProvider } from '@/modules/delivery/providers/delivery-provider';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { ConsentRepository } from './consent.repository';

/** The consent link goes to families who have not answered at most this often. */
export const CONSENT_LINK_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export type MyConsent = {
	/** Null until the family answers. */
	whatsapp: boolean | null;
	sms: boolean | null;
	guardianRecords: number;
};

/**
 * Whether families agreed to hear from the school on WhatsApp and SMS (Settings · Privacy &
 * consent, Figma `232:144456`). Leadership sees the summary and can text the families who have
 * not answered; a parent answers for themselves after signing in.
 */
@Injectable()
export class ConsentService {
	constructor(
		private readonly consents: ConsentRepository,
		private readonly membershipAccess: MembershipsService,
		private readonly config: AppConfigService,
		@Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
	) {}

	async summary(userId: string, tenantId: string) {
		await this.membershipAccess.requireManagementAccess(userId, tenantId);
		const [counts, policy] = await Promise.all([
			this.consents.summarize(tenantId),
			this.consents.findPolicy(tenantId),
		]);
		return {
			...counts,
			requireConsent: policy.requireConsent,
			consentLinkSentAt: policy.consentLinkSentAt?.toISOString() ?? null,
		};
	}

	/**
	 * Texts every family that has not answered a link to sign in with their number and say yes or
	 * no. Once a day at most, so a family is never pestered.
	 */
	async sendLink(userId: string, tenantId: string, now = new Date()) {
		const membership = await this.membershipAccess.requireManagementAccess(userId, tenantId);
		const policy = await this.consents.findPolicy(tenantId);
		if (
			policy.consentLinkSentAt &&
			now.getTime() - policy.consentLinkSentAt.getTime() < CONSENT_LINK_COOLDOWN_MS
		) {
			throw new HttpException(
				{
					code: 'CONSENT_LINK_SENT_RECENTLY',
					message: 'The consent link already went out in the last day. Try again tomorrow.',
				},
				HttpStatus.TOO_MANY_REQUESTS,
			);
		}
		const [pending, school] = await Promise.all([
			this.consents.listPending(tenantId),
			this.consents.findSchoolName(tenantId),
		]);
		const body = `${school} would like to message you about your child on WhatsApp. Sign in at ${this.config.webAppUrl}/login with this number to say yes or no.`;
		let sent = 0;
		for (const guardian of pending) {
			const to = toWhatsAppNumber(guardian.phone);
			if (!to) continue;
			// oxlint-disable-next-line no-await-in-loop -- providers rate-limit; send one at a time
			await this.sms.send({ to, body });
			sent += 1;
		}
		await this.consents.markLinkSent(tenantId, now, membership.id, sent);
		return { sent, consentLinkSentAt: now.toISOString() };
	}

	async mine(userId: string, tenantId: string): Promise<MyConsent> {
		const membership = await this.membershipAccess.requireActiveMembership(userId, tenantId);
		const guardianIds = await this.consents.listGuardiansForMembership(tenantId, membership.id);
		return summarizeMine(guardianIds, await this.consents.listConsents(guardianIds));
	}

	async updateMine(
		userId: string,
		tenantId: string,
		input: { channel: ConsentChannel; granted: boolean },
	): Promise<MyConsent> {
		const membership = await this.membershipAccess.requireActiveMembership(userId, tenantId);
		const guardianIds = await this.consents.listGuardiansForMembership(tenantId, membership.id);
		await this.consents.record({
			tenantId,
			guardianIds,
			channel: input.channel,
			granted: input.granted,
			source: 'guardian',
			membershipId: membership.id,
			now: new Date(),
		});
		return summarizeMine(guardianIds, await this.consents.listConsents(guardianIds));
	}
}

/** One answer per channel across a parent's guardian records: yes only when every record says yes. */
export function summarizeMine(
	guardianIds: string[],
	rows: { guardianId: string; channel: ConsentChannel; granted: boolean }[],
): MyConsent {
	const answer = (channel: ConsentChannel): boolean | null => {
		if (guardianIds.length === 0) return null;
		const answers = guardianIds.map(
			(id) => rows.find((row) => row.guardianId === id && row.channel === channel)?.granted,
		);
		if (answers.some((value) => value === undefined)) return null;
		return answers.every(Boolean);
	};
	return { whatsapp: answer('whatsapp'), sms: answer('sms'), guardianRecords: guardianIds.length };
}
