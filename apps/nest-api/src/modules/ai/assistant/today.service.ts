import { Injectable, Logger } from '@nestjs/common';

import { ApprovalsService } from '@/modules/approvals/approvals.service';
import { AssessmentsService } from '@/modules/assessments/assessments.service';
import { AttendanceService } from '@/modules/attendance/attendance.service';
import { HomeworkService } from '@/modules/homework/homework.service';
import { NoticesService } from '@/modules/notices/notices.service';
import { localClock } from '@/modules/rules/attendance-rules';
import { RulesService } from '@/modules/rules/rules.service';
import { TimetableService } from '@/modules/timetable/timetable.service';
import type { AssistantContext } from './assistant.tool';

export type TodayItem = {
	id: string;
	tone: 'good' | 'warn' | 'info';
	title: string;
	detail: string;
	action: { label: string; href: string };
	/** A question to hand to the assistant about this item. */
	ask?: string;
};

type Who = Omit<AssistantContext, 'today' | 'conversationId'>;

/**
 * "Today": the few things that need this person, worked out from the school's records each time the
 * dashboard loads. No model call, so it is quick, free and works with AI turned off; the assistant
 * is one tap away on each item.
 */
@Injectable()
export class TodayService {
	private readonly logger = new Logger(TodayService.name);

	constructor(
		private readonly attendance: AttendanceService,
		private readonly approvals: ApprovalsService,
		private readonly assessments: AssessmentsService,
		private readonly homework: HomeworkService,
		private readonly notices: NoticesService,
		private readonly timetable: TimetableService,
		private readonly rules: RulesService,
	) {}

	async build(who: Who, now = new Date()) {
		const { clock } = await this.rules.getAttendancePolicy(who.tenantId);
		const today = localClock(now, clock.timeZone).date;
		const checks: Array<Promise<TodayItem | null>> = [
			...(who.leadership
				? [this.waitingForYou(who), this.attendanceToday(who, today), this.followUps(who, today)]
				: []),
			...(who.roles.includes('teacher') ? [this.lessonsToday(who, today)] : []),
			this.testsWaitingForMarks(who, today),
			this.homeworkDueSoon(who, now),
			this.noticeDrafts(who),
		];
		const settled = await Promise.allSettled(checks);
		const items = settled.flatMap((result) => {
			if (result.status === 'fulfilled') return result.value ? [result.value] : [];
			// One check failing (say, a permission this role lacks) must not hide the others.
			this.logger.warn(`Today check failed: ${String(result.reason)}`);
			return [];
		});
		const order = { warn: 0, info: 1, good: 2 } as const;
		return { date: today, items: items.toSorted((a, b) => order[a.tone] - order[b.tone]) };
	}

	private async waitingForYou(who: Who): Promise<TodayItem | null> {
		const queue = await this.approvals.getQueue(who.userId, who.tenantId);
		const waiting = queue.pending.length;
		if (waiting === 0) return null;
		return {
			id: 'approvals',
			tone: 'warn',
			title: `${waiting} ${waiting === 1 ? 'request waits' : 'requests wait'} for you`,
			detail: queue.pending
				.slice(0, 3)
				.map((item) => item.card.title)
				.join(', '),
			action: { label: 'Open approvals', href: '/admin/approvals' },
			ask: 'What is waiting for my approval?',
		};
	}

	private async attendanceToday(who: Who, today: string): Promise<TodayItem> {
		const pulse = await this.attendance.getSchoolDayPulse(who.userId, who.tenantId, today);
		if (pulse.sessionsCount === 0 || pulse.summary.total === 0) {
			return {
				id: 'attendance',
				tone: 'info',
				title: "No one is marked on today's roll call yet",
				detail: 'Roll call results show here as classes mark them.',
				action: { label: 'Open attendance', href: '/admin/attendance' },
			};
		}
		const { absent, late } = pulse.summary;
		return {
			id: 'attendance',
			tone: absent > 0 ? 'warn' : 'good',
			title: `${absent} absent, ${late} late today`,
			detail: `${pulse.attendanceRate ?? '—'}% attendance across ${pulse.sectionsWithSessions} ${pulse.sectionsWithSessions === 1 ? 'class' : 'classes'} marked so far.`,
			action: { label: 'Open attendance', href: '/admin/attendance' },
			ask: 'How is today going?',
		};
	}

	private async followUps(who: Who, today: string): Promise<TodayItem | null> {
		const report = await this.attendance.getReport(who.userId, who.tenantId, 'month', today, today);
		const count = report.followUps.length;
		if (count === 0) return null;
		return {
			id: 'follow-ups',
			tone: 'warn',
			title: `${count} ${count === 1 ? 'student needs' : 'students need'} attendance follow-up`,
			detail: `${report.followUps
				.slice(0, 3)
				.map((row) => `${row.fullName} (${row.absences} absent)`)
				.join(', ')}${count > 3 ? ' and more' : ''} this month.`,
			action: { label: 'Open the report', href: '/admin/reports' },
			ask: 'Who needs follow-up for attendance this month?',
		};
	}

	private async lessonsToday(who: Who, today: string): Promise<TodayItem | null> {
		const day = await this.timetable.getMyDaySchedule(
			{
				tenantId: who.tenantId,
				membershipId: who.membershipId,
				userId: who.userId,
				role: who.role,
				roles: who.roles,
				campusId: who.campusId,
				permissions: [],
			},
			today,
		);
		if (day.classCount === 0) return null;
		const first = day.slots.find((slot) => slot.type === 'class');
		return {
			id: 'lessons',
			tone: 'info',
			title: `You teach ${day.classCount} ${day.classCount === 1 ? 'lesson' : 'lessons'} today`,
			detail:
				first?.type === 'class'
					? `First: ${first.sectionName} ${first.subjectName ?? ''} at ${first.period.startsAt.slice(0, 5)}.`
					: '',
			action: { label: 'Open my classes', href: '/admin/my-classes' },
			ask: 'What do I teach today?',
		};
	}

	private async testsWaitingForMarks(who: Who, today: string): Promise<TodayItem | null> {
		const { assessments } = await this.assessments.list(who.userId, who.tenantId, {
			status: 'published',
			limit: 100,
			offset: 0,
		});
		const waiting = assessments.filter(
			(item) => item.assessedOn <= today && item.results.graded < item.recipientCount,
		);
		if (waiting.length === 0) return null;
		return {
			id: 'marks',
			tone: 'warn',
			title: `${waiting.length} ${waiting.length === 1 ? 'test is' : 'tests are'} waiting for marks`,
			detail: waiting
				.slice(0, 3)
				.map((item) => `${item.title} (${item.sectionName})`)
				.join(', '),
			action: { label: 'Open tests', href: '/admin/assessments' },
			ask: 'Which tests are still waiting for marks?',
		};
	}

	private async homeworkDueSoon(who: Who, now: Date): Promise<TodayItem | null> {
		const { assignments } = await this.homework.list(who.userId, who.tenantId, {
			status: 'published',
			limit: 100,
			offset: 0,
		});
		const until = now.getTime() + 2 * 24 * 60 * 60_000;
		const due = assignments.filter((item) => {
			if (!item.dueAt) return false;
			const at = new Date(item.dueAt).getTime();
			return at >= now.getTime() && at <= until;
		});
		if (due.length === 0) return null;
		return {
			id: 'homework',
			tone: 'info',
			title: `${due.length} homework ${due.length === 1 ? 'is' : 'are'} due in the next two days`,
			detail: due
				.slice(0, 3)
				.map((item) => `${item.title} (${item.submittedCount} of ${item.recipientCount} handed in)`)
				.join(', '),
			action: { label: 'Open homework', href: '/admin/homework' },
			ask: 'Which homework has the fewest hand-ins?',
		};
	}

	private async noticeDrafts(who: Who): Promise<TodayItem | null> {
		const { totals } = await this.notices.list(who.userId, who.tenantId, { tab: 'drafts' });
		if (totals.drafts === 0) return null;
		return {
			id: 'notices',
			tone: 'info',
			title: `${totals.drafts} notice ${totals.drafts === 1 ? 'draft is' : 'drafts are'} not sent`,
			detail: 'Check them and send, or remove the ones you no longer need.',
			action: { label: 'Open drafts', href: '/admin/notices?tab=drafts' },
		};
	}
}
