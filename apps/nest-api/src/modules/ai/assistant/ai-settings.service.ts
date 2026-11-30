import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as z from 'zod';

import { AppConfigService } from '@/config/app-config.service';
import { hasManagementRole } from '@/modules/memberships/membership-roles';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { AiSettingsRepository } from './ai-settings.repository';

export const updateAiSettingsSchema = z
	.object({
		aiEnabled: z.boolean().optional(),
		dailyLimit: z.number().int().min(1).max(10_000).nullable().optional(),
	})
	.strict();
export type UpdateAiSettingsInput = z.infer<typeof updateAiSettingsSchema>;

export const updateAiMemberSchema = z.object({ aiEnabled: z.boolean() }).strict();
export type UpdateAiMemberInput = z.infer<typeof updateAiMemberSchema>;

const DAY_MS = 24 * 60 * 60_000;

/** Leadership's switches for the assistant: for the school, its daily limit, and per person. */
@Injectable()
export class AiSettingsService {
	constructor(
		private readonly settings: AiSettingsRepository,
		private readonly membershipAccess: MembershipsService,
		private readonly config: AppConfigService,
	) {}

	async get(userId: string, tenantId: string, now = new Date()) {
		await this.requireLeadership(userId, tenantId);
		const [school, staff] = await Promise.all([
			this.settings.findSchoolSettings(tenantId),
			this.settings.listStaff(tenantId, new Date(now.getTime() - DAY_MS)),
		]);
		return {
			configured: Boolean(this.config.ai.apiKey),
			aiEnabled: school.aiEnabled,
			dailyLimit: school.dailyLimit,
			defaultDailyLimit: this.config.ai.dailyTurnsPerPerson,
			members: staff.map((member) => ({
				membershipId: member.membershipId,
				name: member.displayName?.trim() || member.username,
				role: member.role,
				aiEnabled: member.aiEnabled,
				questionsToday: member.questions ?? 0,
			})),
		};
	}

	async update(userId: string, tenantId: string, input: UpdateAiSettingsInput, now = new Date()) {
		await this.requireLeadership(userId, tenantId);
		await this.settings.saveSchoolSettings(
			tenantId,
			{
				...(input.aiEnabled === undefined ? {} : { aiEnabled: input.aiEnabled }),
				...(input.dailyLimit === undefined ? {} : { aiDailyLimit: input.dailyLimit }),
			},
			now,
		);
		return this.get(userId, tenantId, now);
	}

	async updateMember(
		userId: string,
		tenantId: string,
		membershipId: string,
		input: UpdateAiMemberInput,
	) {
		await this.requireLeadership(userId, tenantId);
		if (!(await this.settings.setMemberEnabled(tenantId, membershipId, input.aiEnabled))) {
			throw new NotFoundException({ code: 'MEMBERSHIP_NOT_FOUND', message: 'Member not found' });
		}
		return { membershipId, aiEnabled: input.aiEnabled };
	}

	private async requireLeadership(userId: string, tenantId: string) {
		const membership = await this.membershipAccess.requireActiveMembership(userId, tenantId);
		const roles = await this.membershipAccess.listRoleCodes(membership.id, membership.role);
		if (!hasManagementRole(roles)) {
			throw new ForbiddenException({
				code: 'AI_SETTINGS_FORBIDDEN',
				message: 'Only school leadership can change the assistant settings.',
			});
		}
		return membership;
	}
}
