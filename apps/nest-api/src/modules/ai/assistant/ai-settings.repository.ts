import { Injectable } from '@nestjs/common';
import { and, asc, count, eq, gte, notInArray } from 'drizzle-orm';

import { DatabaseService } from '@/database/database.service';
import { aiTurns, memberships, tenantSettings, userProfiles, users } from '@/database/schema';

@Injectable()
export class AiSettingsRepository {
	constructor(private readonly database: DatabaseService) {}

	async findSchoolSettings(tenantId: string) {
		const [row] = await this.database.db
			.select({ aiEnabled: tenantSettings.aiEnabled, dailyLimit: tenantSettings.aiDailyLimit })
			.from(tenantSettings)
			.where(eq(tenantSettings.tenantId, tenantId))
			.limit(1);
		return { aiEnabled: row?.aiEnabled ?? true, dailyLimit: row?.dailyLimit ?? null };
	}

	async saveSchoolSettings(
		tenantId: string,
		patch: { aiEnabled?: boolean; aiDailyLimit?: number | null },
		now: Date,
	) {
		await this.database.db
			.insert(tenantSettings)
			.values({ tenantId, ...patch })
			.onConflictDoUpdate({ target: tenantSettings.tenantId, set: { ...patch, updatedAt: now } });
	}

	/** Staff (not parents or students) with whether the assistant is on for them and their use today. */
	async listStaff(tenantId: string, since: Date) {
		const used = this.database.db
			.select({ membershipId: aiTurns.membershipId, questions: count().as('questions') })
			.from(aiTurns)
			.where(and(eq(aiTurns.tenantId, tenantId), gte(aiTurns.createdAt, since)))
			.groupBy(aiTurns.membershipId)
			.as('used');
		return this.database.db
			.select({
				membershipId: memberships.id,
				role: memberships.role,
				aiEnabled: memberships.aiEnabled,
				displayName: userProfiles.displayName,
				username: users.username,
				questions: used.questions,
			})
			.from(memberships)
			.innerJoin(users, eq(users.id, memberships.userId))
			.leftJoin(userProfiles, eq(userProfiles.userId, users.id))
			.leftJoin(used, eq(used.membershipId, memberships.id))
			.where(
				and(
					eq(memberships.tenantId, tenantId),
					eq(memberships.status, 'active'),
					notInArray(memberships.role, ['parent', 'student']),
				),
			)
			.orderBy(asc(users.username));
	}

	async setMemberEnabled(tenantId: string, membershipId: string, aiEnabled: boolean) {
		const [row] = await this.database.db
			.update(memberships)
			.set({ aiEnabled })
			.where(and(eq(memberships.id, membershipId), eq(memberships.tenantId, tenantId)))
			.returning({ id: memberships.id });
		return Boolean(row);
	}
}
