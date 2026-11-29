import { Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';

import { DatabaseService } from '@/database/database.service';
import { guardians, type OutboxEventRecord, studentGuardians } from '@/database/schema';
import { MessagesService } from '@/modules/messages/messages.service';
import type { OutboxEventHandler } from '@/modules/notifications/outbox-dispatch.service';
import type { DecisionOutcome } from './approval-handler';
import { ApprovalsRegistry } from './approvals.registry';
import { ApprovalsRepository, type DecidedStatus } from './approvals.repository';

type DecidedPayload = {
	tenantId: string;
	approvalId: string;
	status: DecidedStatus;
	decidedAt: string;
};

/**
 * `approvals.decided.v1`: once a decision is final, tell the family who asked in their thread
 * about the child (WhatsApp follows through delivery, with consent). Staff requesters see their
 * decisions in the app (approvals "mine" and the notifications panel), so nothing is sent for them.
 */
@Injectable()
export class ApprovalDecidedOutboxHandler implements OutboxEventHandler {
	readonly eventType = 'approvals.decided.v1';
	private readonly logger = new Logger(ApprovalDecidedOutboxHandler.name);

	constructor(
		private readonly approvals: ApprovalsRepository,
		private readonly registry: ApprovalsRegistry,
		private readonly messages: MessagesService,
		private readonly database: DatabaseService,
	) {}

	async handle(event: OutboxEventRecord) {
		const payload = event.payload as DecidedPayload;
		const row = await this.approvals.findById(payload.tenantId, payload.approvalId);
		// Undone (back to pending) or decided again since: this event is stale.
		if (
			!row ||
			row.status !== payload.status ||
			row.decidedAt?.toISOString() !== payload.decidedAt ||
			!row.requestedByMembershipId
		) {
			return;
		}
		const handler = this.registry.get(row.type);
		if (!handler.familyUpdate) return;

		const outcome: DecisionOutcome =
			row.status === 'approved'
				? {
						status: 'approved',
						headline: (row.result as { headline?: string } | null)?.headline ?? '',
					}
				: row.status === 'declined'
					? { status: 'declined', reason: row.decisionReason ?? 'No reason given' }
					: { status: 'expired' };
		const { studentId, text } = handler.familyUpdate(row.payload, outcome);

		const recipients = await this.database.db
			.select({ guardianId: guardians.id })
			.from(guardians)
			.innerJoin(studentGuardians, eq(studentGuardians.guardianId, guardians.id))
			.where(
				and(
					eq(guardians.tenantId, payload.tenantId),
					eq(guardians.membershipId, row.requestedByMembershipId),
					eq(studentGuardians.studentId, studentId),
					isNull(guardians.deletedAt),
				),
			);
		if (recipients.length === 0) {
			this.logger.warn(`No guardian record to tell about approval ${row.id}`);
			return;
		}
		for (const recipient of recipients) {
			// oxlint-disable-next-line no-await-in-loop -- each update is its own thread transaction
			await this.messages.sendSystemNotice({
				tenantId: payload.tenantId,
				guardianId: recipient.guardianId,
				studentId,
				body: text,
				kind: 'request_update',
			});
		}
	}
}
