import { Injectable, Logger } from '@nestjs/common';

import { AttendanceRepository } from '@/modules/attendance/attendance.repository';
import { renderTemplate } from '@/modules/delivery/templates';
import { MessagesService } from '@/modules/messages/messages.service';
import type { AttendancePolicy } from '@/modules/rules/attendance-policy';
import {
	absenceAlertAt,
	clockLabel,
	isAutoAbsentDue,
	localClock,
	zonedInstant,
} from '@/modules/rules/attendance-rules';
import { RulesService, type SchoolClock } from '@/modules/rules/rules.service';
import { AttendanceAutomationRepository } from './attendance-automation.repository';

/** A mark must be this old before the family is told, so a slip can be fixed first. */
export const ALERT_SETTLE_MS = 10 * 60_000;

/** Monday to Friday, as the leave rules count school days. */
export function isSchoolWeekday(isoDate: string): boolean {
	const weekday = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
	return weekday >= 1 && weekday <= 5;
}

export type TenantRunResult = {
	tenantId: string;
	date: string;
	autoAbsent: { ran: false } | { ran: true; skipped: string | null; marked: number };
	alerts: number;
};

/**
 * Runs each school's attendance rules on the clock: marks unmarked students absent once the
 * policy says so, then tells their families. Both steps are safe to repeat.
 */
@Injectable()
export class AttendanceAutomationService {
	private readonly logger = new Logger(AttendanceAutomationService.name);

	constructor(
		private readonly automation: AttendanceAutomationRepository,
		private readonly attendance: AttendanceRepository,
		private readonly rules: RulesService,
		private readonly messages: MessagesService,
	) {}

	/** One pass over every active school. */
	async runAll(now = new Date()) {
		const schools = await this.automation.listActiveTenants();
		const results: TenantRunResult[] = [];
		for (const school of schools) {
			try {
				// oxlint-disable-next-line no-await-in-loop -- schools run one after another to keep load flat
				results.push(await this.runForTenant(school, now));
			} catch (error) {
				this.logger.error(`Attendance rules failed for tenant ${school.id}`, error as Error);
			}
		}
		return results;
	}

	async runForTenant(school: { id: string; name: string }, now: Date): Promise<TenantRunResult> {
		const { policy, clock } = await this.rules.getAttendancePolicy(school.id);
		const local = localClock(now, clock.timeZone);
		const result: TenantRunResult = {
			tenantId: school.id,
			date: local.date,
			autoAbsent: { ran: false },
			alerts: 0,
		};
		if (!isSchoolWeekday(local.date)) return result;

		if (isAutoAbsentDue(policy, local.minutes)) {
			result.autoAbsent = await this.autoMarkAbsent(school.id, local.date, now);
		}
		const alertAt = absenceAlertAt(policy, local.date, clock.timeZone, clock.quietHours);
		if (alertAt && now.getTime() >= alertAt.getTime()) {
			result.alerts = await this.sendAbsenceAlerts(school, local.date, policy, clock, now);
		}
		return result;
	}

	/**
	 * Marks every enrolled student nobody marked absent, once a day. A day with no student marked
	 * anywhere in the school is treated as closed (a holiday or a day off) and left alone.
	 */
	private async autoMarkAbsent(
		tenantId: string,
		date: string,
		now: Date,
	): Promise<TenantRunResult['autoAbsent']> {
		if (!(await this.automation.claimRun(tenantId, date, 'auto_absent'))) return { ran: false };

		if ((await this.automation.countAttended(tenantId, date)) === 0) {
			const skipped = 'No student was marked anywhere in the school; treated as a closed day';
			await this.automation.recordRunResult(tenantId, date, 'auto_absent', { skipped });
			return { ran: true, skipped, marked: 0 };
		}

		const sections = await this.automation.listSectionsForDay(tenantId, date);
		let marked = 0;
		for (const section of sections) {
			// oxlint-disable-next-line no-await-in-loop -- one section's transaction at a time
			const studentIds = await this.automation.listActiveStudentIds(tenantId, section.id);
			if (studentIds.length === 0) continue;
			// oxlint-disable-next-line no-await-in-loop -- one section's transaction at a time
			const session = await this.attendance.findOrCreateClassSession(tenantId, section, date);
			// oxlint-disable-next-line no-await-in-loop -- one section's transaction at a time
			const absent = await this.automation.markUnmarkedAbsent({
				tenantId,
				sessionId: session.id,
				studentIds,
				now,
			});
			marked += absent.length;
		}
		await this.automation.recordRunResult(tenantId, date, 'auto_absent', {
			sections: sections.length,
			marked,
		});
		this.logger.log(`Auto-marked ${marked} students absent for tenant ${tenantId} on ${date}`);
		return { ran: true, skipped: null, marked };
	}

	/** One alert per guardian of each absent child not yet told today. Returns alerts sent. */
	private async sendAbsenceAlerts(
		school: { id: string; name: string },
		date: string,
		policy: AttendancePolicy,
		clock: SchoolClock,
		now: Date,
	) {
		const absent = await this.automation.listAbsentNeedingAlert({
			tenantId: school.id,
			sessionDate: date,
			dayStart: zonedInstant(date, 0, clock.timeZone),
			markedBefore: new Date(now.getTime() - ALERT_SETTLE_MS),
		});
		if (absent.length === 0) return 0;
		const guardians = await this.automation.listAlertGuardians(
			school.id,
			absent.map((student) => student.studentId),
		);
		const time = clockLabel(policy.rollCallClosesAt);
		const firstNames = new Map(absent.map((student) => [student.studentId, student.firstName]));
		let sent = 0;
		for (const guardian of guardians) {
			const child = firstNames.get(guardian.studentId) ?? '';
			// oxlint-disable-next-line no-await-in-loop -- each alert is its own thread transaction
			await this.messages.sendAbsenceAlert({
				tenantId: school.id,
				guardianId: guardian.guardianId,
				studentId: guardian.studentId,
				body: renderTemplate('absence_alert', guardian.language, [school.name, child, time]),
				now,
			});
			sent += 1;
		}
		return sent;
	}
}
