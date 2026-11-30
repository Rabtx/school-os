import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, inArray, isNull, lt } from 'drizzle-orm';

import { DatabaseService } from '@/database/database.service';
import {
	type AiActionStatus,
	type AiTurnStatus,
	aiActions,
	aiConversations,
	aiTurns,
	tenantSettings,
	tenants,
} from '@/database/schema';

@Injectable()
export class AssistantRepository {
	constructor(private readonly database: DatabaseService) {}

	async findSchool(tenantId: string) {
		const [row] = await this.database.db
			.select({ name: tenants.name, aiEnabled: tenantSettings.aiEnabled })
			.from(tenants)
			.leftJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
			.where(eq(tenants.id, tenantId))
			.limit(1);
		return { name: row?.name ?? 'the school', aiEnabled: row?.aiEnabled ?? true };
	}

	async countTurnsSince(membershipId: string, since: Date) {
		const [row] = await this.database.db
			.select({ value: count() })
			.from(aiTurns)
			.where(and(eq(aiTurns.membershipId, membershipId), gte(aiTurns.createdAt, since)));
		return row?.value ?? 0;
	}

	async findConversation(tenantId: string, membershipId: string, conversationId: string) {
		const [row] = await this.database.db
			.select()
			.from(aiConversations)
			.where(
				and(
					eq(aiConversations.id, conversationId),
					eq(aiConversations.tenantId, tenantId),
					eq(aiConversations.membershipId, membershipId),
					isNull(aiConversations.archivedAt),
				),
			)
			.limit(1);
		return row ?? null;
	}

	async createConversation(tenantId: string, membershipId: string, title: string) {
		const [row] = await this.database.db
			.insert(aiConversations)
			.values({ tenantId, membershipId, title })
			.returning();
		if (!row) throw new Error('Conversation insert returned no row');
		return row;
	}

	async listConversations(tenantId: string, membershipId: string, limit = 30) {
		return this.database.db
			.select()
			.from(aiConversations)
			.where(
				and(
					eq(aiConversations.tenantId, tenantId),
					eq(aiConversations.membershipId, membershipId),
					isNull(aiConversations.archivedAt),
				),
			)
			.orderBy(desc(aiConversations.updatedAt))
			.limit(limit);
	}

	async archiveConversation(conversationId: string, now: Date) {
		await this.database.db
			.update(aiConversations)
			.set({ archivedAt: now })
			.where(eq(aiConversations.id, conversationId));
	}

	async listTurns(conversationId: string, limit = 40) {
		const rows = await this.database.db
			.select()
			.from(aiTurns)
			.where(eq(aiTurns.conversationId, conversationId))
			.orderBy(desc(aiTurns.createdAt))
			.limit(limit);
		return rows.toReversed();
	}

	async saveTurn(input: {
		tenantId: string;
		conversationId: string;
		membershipId: string;
		question: string;
		pageContext: unknown;
		transcript: unknown[];
		answer: string;
		blocks: unknown[];
		status: AiTurnStatus;
		model: string;
		toolsUsed: string[];
		inputTokens: number;
		outputTokens: number;
		now: Date;
	}) {
		return this.database.db.transaction(async (transaction) => {
			const [turn] = await transaction
				.insert(aiTurns)
				.values({ ...input, pageContext: input.pageContext ?? null, createdAt: input.now })
				.returning();
			await transaction
				.update(aiConversations)
				.set({ updatedAt: input.now })
				.where(eq(aiConversations.id, input.conversationId));
			if (!turn) throw new Error('Turn insert returned no row');
			return turn;
		});
	}

	async createAction(input: {
		tenantId: string;
		membershipId: string;
		conversationId: string;
		tool: string;
		input: unknown;
		summary: string;
		expiresAt: Date;
	}) {
		const [row] = await this.database.db.insert(aiActions).values(input).returning();
		if (!row) throw new Error('Action insert returned no row');
		return row;
	}

	async findAction(tenantId: string, membershipId: string, actionId: string) {
		const [row] = await this.database.db
			.select()
			.from(aiActions)
			.where(
				and(
					eq(aiActions.id, actionId),
					eq(aiActions.tenantId, tenantId),
					eq(aiActions.membershipId, membershipId),
				),
			)
			.limit(1);
		return row ?? null;
	}

	async listActions(actionIds: string[]) {
		if (actionIds.length === 0) return [];
		return this.database.db.select().from(aiActions).where(inArray(aiActions.id, actionIds));
	}

	/** Moves a proposal on only if it is still waiting, so a double click cannot run it twice. */
	async decideAction(
		actionId: string,
		status: Exclude<AiActionStatus, 'proposed'>,
		now: Date,
		outcome: { result?: unknown; error?: string } = {},
	) {
		const [row] = await this.database.db
			.update(aiActions)
			.set({ status, decidedAt: now, result: outcome.result ?? null, error: outcome.error ?? null })
			.where(and(eq(aiActions.id, actionId), eq(aiActions.status, 'proposed')))
			.returning();
		return row ?? null;
	}

	/** Records how a claimed proposal ended. */
	async finishAction(
		actionId: string,
		status: 'done' | 'failed',
		outcome: { result?: unknown; error?: string },
	) {
		await this.database.db
			.update(aiActions)
			.set({ status, result: outcome.result ?? null, error: outcome.error ?? null })
			.where(eq(aiActions.id, actionId));
	}

	async expireActions(now: Date) {
		await this.database.db
			.update(aiActions)
			.set({ status: 'expired', decidedAt: now })
			.where(and(eq(aiActions.status, 'proposed'), lt(aiActions.expiresAt, now)));
	}

	async oldestTurnsFirst(conversationId: string) {
		return this.database.db
			.select({ transcript: aiTurns.transcript, status: aiTurns.status })
			.from(aiTurns)
			.where(eq(aiTurns.conversationId, conversationId))
			.orderBy(asc(aiTurns.createdAt));
	}
}
