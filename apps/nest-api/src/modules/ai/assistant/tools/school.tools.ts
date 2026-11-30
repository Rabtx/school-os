import { BadRequestException, Injectable } from '@nestjs/common';
import * as z from 'zod';

import { ApprovalsService } from '@/modules/approvals/approvals.service';
import { AttendanceService } from '@/modules/attendance/attendance.service';
import type { AssistantBlock } from '../assistant.blocks';
import { type AssistantTool, readTool, writeTool } from '../assistant.tool';
import { percent, studentHref } from './format';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A date as YYYY-MM-DD');

/** Today at a glance, attendance over a period, and what is waiting for a decision. */
@Injectable()
export class SchoolTools {
	constructor(
		private readonly attendance: AttendanceService,
		private readonly approvals: ApprovalsService,
	) {}

	tools(): AssistantTool[] {
		return [
			this.overview(),
			this.attendanceReport(),
			this.approvalsWaiting(),
			this.decideRequest(),
		];
	}

	private overview() {
		return readTool({
			name: 'school_today',
			status: 'Checking today…',
			audience: 'leadership',
			description:
				"Today's attendance across the school (present, absent, late, the rate) and how many requests wait for a decision. Use it for 'how is today going' questions.",
			input: z.object({ date: isoDate.optional().describe('Defaults to today') }).strict(),
			run: async (context, input) => {
				const date = input.date ?? context.today;
				const [pulse, queue] = await Promise.all([
					this.attendance.getSchoolDayPulse(context.userId, context.tenantId, date),
					this.approvals.getQueue(context.userId, context.tenantId),
				]);
				const s = pulse.summary;
				return {
					data: {
						date,
						classesMarked: pulse.sectionsWithSessions,
						present: s.present,
						absent: s.absent,
						late: s.late,
						excused: s.excused,
						attendanceRate: pulse.attendanceRate,
						approvalsWaiting: queue.pending.length,
					},
					blocks: [
						{
							type: 'stats',
							items: [
								{ label: 'Attendance', value: percent(pulse.attendanceRate), hint: date },
								{ label: 'Absent', value: String(s.absent), tone: s.absent > 0 ? 'warn' : 'good' },
								{ label: 'Late', value: String(s.late) },
								{ label: 'Classes marked', value: String(pulse.sectionsWithSessions) },
								{
									label: 'Waiting for you',
									value: String(queue.pending.length),
									tone: queue.pending.length > 0 ? 'warn' : 'good',
								},
							],
						},
						{
							type: 'links',
							items: [
								{ label: 'Open attendance', href: '/admin/attendance' },
								{ label: 'Open approvals', href: '/admin/approvals' },
							],
						},
					],
				};
			},
		});
	}

	private attendanceReport() {
		return readTool({
			name: 'attendance_report',
			status: 'Checking attendance…',
			audience: 'leadership',
			description:
				'Attendance for a week, month or year: the rate, each class, and the students who need follow-up (3+ absences or 4+ late arrivals). Use it for "who was absent most", "which class is worst" and trend questions.',
			input: z
				.object({
					period: z.enum(['week', 'month', 'year']),
					date: isoDate.optional().describe('Any day inside the period; defaults to today'),
				})
				.strict(),
			run: async (context, input) => {
				const report = await this.attendance.getReport(
					context.userId,
					context.tenantId,
					input.period,
					input.date ?? context.today,
					context.today,
				);
				const followUps = report.followUps.slice(0, 25);
				const blocks: AssistantBlock[] = [
					{
						type: 'stats',
						items: [
							{
								label: 'Attendance',
								value: percent(report.attendanceRate),
								hint: `${report.from} to ${report.to}`,
							},
							...(report.previousAttendanceRate === null
								? []
								: [
										{
											label: 'Before',
											value: percent(report.previousAttendanceRate),
											hint: 'previous period',
										},
									]),
							{ label: 'School days', value: String(report.schoolDays) },
							{
								label: 'Need follow-up',
								value: String(report.followUps.length),
								tone: report.followUps.length > 0 ? ('warn' as const) : ('good' as const),
							},
						],
					},
				];
				if (followUps.length > 0) {
					blocks.push({
						type: 'table',
						title: 'Need follow-up',
						columns: ['Student', 'Class', 'Absent', 'Late', 'Excused'],
						rows: followUps.map((row) => ({
							cells: [
								row.fullName,
								row.sectionName ?? '',
								String(row.absences),
								String(row.late),
								String(row.excused),
							],
							href: studentHref(row.studentId),
						})),
						total: report.followUps.length,
					});
				}
				blocks.push({
					type: 'links',
					items: [{ label: 'Open the report', href: '/admin/reports' }],
				});
				return {
					data: {
						from: report.from,
						to: report.to,
						attendanceRate: report.attendanceRate,
						previousAttendanceRate: report.previousAttendanceRate,
						schoolDays: report.schoolDays,
						byClass: report.byClass.map((row) => ({
							class: row.sectionName,
							attendanceRate: row.attendanceRate,
							absent: row.summary.absent,
							late: row.summary.late,
						})),
						followUps: followUps.map((row) => ({
							studentId: row.studentId,
							name: row.fullName,
							class: row.sectionName,
							absences: row.absences,
							late: row.late,
							excused: row.excused,
						})),
					},
					blocks,
				};
			},
		});
	}

	private decideRequest() {
		const input = z
			.object({
				approvalId: z.string().uuid().describe('From approvals_waiting'),
				decision: z.enum(['approve', 'decline']),
				reason: z
					.string()
					.trim()
					.min(3)
					.max(500)
					.optional()
					.describe('Needed to decline; the requester sees it'),
			})
			.strict();
		return writeTool({
			name: 'decide_request',
			status: 'Preparing the decision…',
			audience: 'leadership',
			description:
				'Propose approving or declining one waiting request. The person sees the request and confirms; only then is it decided. Declining needs a short reason the requester will read.',
			input,
			describe: async (context, value) => {
				if (value.decision === 'decline' && !value.reason) {
					throw new BadRequestException({
						code: 'AI_REASON_REQUIRED',
						message: 'Say why it is declined; the family or teacher reads the reason.',
					});
				}
				const request = await this.approvals.get(
					context.userId,
					context.tenantId,
					value.approvalId,
				);
				return {
					title: `${value.decision === 'approve' ? 'Approve' : 'Decline'}: ${request.card.title}`,
					facts: [
						{ label: 'Request', value: `${request.label} · ${request.card.subtitle}` },
						...request.card.facts.slice(0, 4),
						...(value.decision === 'approve'
							? [{ label: 'Then', value: request.card.outcome }]
							: [{ label: 'Reason', value: value.reason ?? '' }]),
					],
					confirmLabel: value.decision === 'approve' ? request.card.approveLabel : 'Decline',
				};
			},
			execute: async (context, value) => {
				if (value.decision === 'approve') {
					const decided = await this.approvals.approve(
						context.userId,
						context.tenantId,
						value.approvalId,
					);
					return {
						summary: decided.effect?.headline ?? `Approved ${decided.card.title}.`,
						href: '/admin/approvals',
					};
				}
				const decided = await this.approvals.decline(
					context.userId,
					context.tenantId,
					value.approvalId,
					value.reason ?? '',
				);
				return { summary: `Declined ${decided.card.title}.`, href: '/admin/approvals' };
			},
		});
	}

	private approvalsWaiting() {
		return readTool({
			name: 'approvals_waiting',
			status: 'Checking approvals…',
			audience: 'leadership',
			description:
				'Requests waiting for a decision (leave, attendance and marks changes, notices), with their ids for decide_request.',
			input: z.object({}).strict(),
			run: async (context) => {
				const queue = await this.approvals.getQueue(context.userId, context.tenantId);
				const pending = queue.pending.slice(0, 25);
				return {
					data: {
						waiting: queue.pending.length,
						items: pending.map((item) => ({
							approvalId: item.id,
							type: item.type,
							title: item.card.title,
							subtitle: item.card.subtitle,
							requester: item.requester.name,
							waitingSince: item.createdAt,
						})),
					},
					blocks:
						pending.length === 0
							? [
									{
										type: 'facts',
										title: 'Approvals',
										rows: [{ label: 'Waiting', value: 'Nothing' }],
									},
								]
							: [
									{
										type: 'table',
										title: 'Waiting for a decision',
										columns: ['Request', 'For', 'From'],
										rows: pending.map((item) => ({
											cells: [item.label, item.card.title, item.requester.name ?? ''],
											href: '/admin/approvals',
										})),
										total: queue.pending.length,
									},
									{ type: 'links', items: [{ label: 'Open approvals', href: '/admin/approvals' }] },
								],
				};
			},
		});
	}
}
