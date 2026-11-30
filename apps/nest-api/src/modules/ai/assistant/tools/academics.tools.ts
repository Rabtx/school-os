import { BadRequestException, Injectable } from '@nestjs/common';
import * as z from 'zod';

import { AcademicService } from '@/modules/academic/academic.service';
import { GradebookService } from '@/modules/gradebook/gradebook.service';
import { ReportsService } from '@/modules/reports/reports.service';
import { TimetableService } from '@/modules/timetable/timetable.service';
import type { TenantContext } from '@/modules/tenants/tenant-context.types';
import type { AssistantBlock } from '../assistant.blocks';
import { type AssistantContext, type AssistantTool, readTool } from '../assistant.tool';
import { percent, studentHref } from './format';

const term = z.enum(['term1', 'term2', 'term3', 'final']);
const TERM_LABEL: Record<z.infer<typeof term>, string> = {
	term1: 'Term 1',
	term2: 'Term 2',
	term3: 'Term 3',
	final: 'Final',
};
const DAY = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Marks and the timetable, as the person asking may see them. */
@Injectable()
export class AcademicsTools {
	constructor(
		private readonly academic: AcademicService,
		private readonly reports: ReportsService,
		private readonly gradebook: GradebookService,
		private readonly timetable: TimetableService,
	) {}

	tools(): AssistantTool[] {
		return [this.classMarks(), this.studentMarks(), this.classTimetable(), this.myDay()];
	}

	/** A class by name ("7-B"), as this person may see it. */
	private async section(context: AssistantContext, className: string) {
		const { sections } = await this.academic.listSections(context.userId, context.tenantId);
		const wanted = className.toLowerCase().replace(/\s+/g, '');
		const section =
			sections.find((item) => item.name.toLowerCase().replace(/\s+/g, '') === wanted) ??
			sections.find((item) => item.name.toLowerCase().replace(/\s+/g, '').includes(wanted));
		if (!section) {
			throw new BadRequestException({
				code: 'AI_CLASS_NOT_FOUND',
				message: `No class called ${className}. Classes: ${sections.map((item) => item.name).join(', ')}`,
			});
		}
		return section;
	}

	private tenant(context: AssistantContext): TenantContext {
		return {
			tenantId: context.tenantId,
			membershipId: context.membershipId,
			userId: context.userId,
			role: context.role,
			roles: context.roles,
			campusId: context.campusId,
			permissions: [],
		};
	}

	private classMarks() {
		return readTool({
			name: 'class_marks',
			status: 'Reading the class marks…',
			audience: 'staff',
			description:
				"A class's marks: the average in each subject and each student's average, lowest first. Use it for 'who is struggling in 7-B', 'which subject is weakest', or comparing terms (call it once per term).",
			input: z
				.object({
					className: z.string().trim().min(1).max(40).describe("A class name such as '7-B'"),
					term: term.optional().describe('Leave out for the whole year'),
				})
				.strict(),
			run: async (context, input) => {
				const section = await this.section(context, input.className);
				const report = await this.reports.getGradesReport(context.userId, context.tenantId, {
					sectionId: section.id,
					term: input.term,
				});
				const students = report.students
					.filter((row) => row.averagePercentage !== null)
					.toSorted((a, b) => (a.averagePercentage ?? 0) - (b.averagePercentage ?? 0));
				const label = `${section.name}${input.term ? ` · ${TERM_LABEL[input.term]}` : ''}`;
				const blocks: AssistantBlock[] = [
					{
						type: 'stats',
						items: [
							{
								label: 'Class average',
								value: percent(report.overallAveragePercentage),
								hint: label,
							},
							...report.subjects.slice(0, 5).map((subject) => ({
								label: subject.subjectName,
								value: percent(subject.averagePercentage),
								tone:
									subject.averagePercentage !== null && subject.averagePercentage < 50
										? ('bad' as const)
										: undefined,
							})),
						],
					},
				];
				if (students.length > 0) {
					blocks.push({
						type: 'table',
						title: `Students in ${label}, lowest first`,
						columns: ['Student', 'Code', 'Average', 'Marks entered'],
						rows: students.slice(0, 15).map((row) => ({
							cells: [
								row.studentName,
								row.studentCode,
								percent(row.averagePercentage),
								String(row.entryCount),
							],
							href: studentHref(row.studentId),
						})),
						total: students.length,
					});
				}
				blocks.push({
					type: 'links',
					items: [{ label: 'Open the gradebook', href: '/admin/gradebook' }],
				});
				return {
					data: {
						class: section.name,
						term: input.term ?? 'whole year',
						classAverage: report.overallAveragePercentage,
						subjects: report.subjects.map((subject) => ({
							subject: subject.subjectName,
							average: subject.averagePercentage,
							students: subject.studentCount,
						})),
						lowestStudents: students.slice(0, 15).map((row) => ({
							studentId: row.studentId,
							name: row.studentName,
							average: row.averagePercentage,
						})),
					},
					blocks,
				};
			},
		});
	}

	private studentMarks() {
		return readTool({
			name: 'student_marks',
			status: 'Reading the marks…',
			audience: 'staff',
			description:
				"One student's marks by subject and term. Needs the student's id from find_students. Use it to explain a student's results or a drop between terms.",
			input: z.object({ studentId: z.string().uuid(), term: term.optional() }).strict(),
			run: async (context, input) => {
				const report = await this.gradebook.getStudentReport(
					context.userId,
					context.tenantId,
					input.studentId,
					{ term: input.term },
				);
				const entries = report.entries.slice(0, 30);
				return {
					data: {
						student: report.student.name,
						averageGradePoint: report.averageGradePoint,
						marks: entries.map((entry) => ({
							subject: entry.subjectName,
							term: entry.term,
							percentage: entry.percentage,
							grade: entry.grade,
						})),
					},
					blocks:
						entries.length === 0
							? [
									{
										type: 'facts',
										title: report.student.name,
										rows: [{ label: 'Marks', value: 'None entered yet' }],
									},
								]
							: [
									{
										type: 'table',
										title: `${report.student.name} · marks`,
										columns: ['Subject', 'Term', 'Marks', 'Grade'],
										rows: entries.map((entry) => ({
											cells: [
												entry.subjectName,
												TERM_LABEL[entry.term as z.infer<typeof term>] ?? entry.term,
												`${entry.obtainedMarks} / ${entry.totalMarks} (${percent(entry.percentage)})`,
												entry.grade ?? '',
											],
										})),
									},
									{
										type: 'links',
										items: [{ label: 'Open profile', href: studentHref(report.student.id) }],
									},
								],
				};
			},
		});
	}

	private classTimetable() {
		return readTool({
			name: 'class_timetable',
			status: 'Opening the timetable…',
			audience: 'staff',
			description: "A class's lessons for a week: subject, teacher and room for each period.",
			input: z
				.object({
					className: z.string().trim().min(1).max(40),
					date: z
						.string()
						.regex(/^\d{4}-\d{2}-\d{2}$/)
						.optional()
						.describe('Any day in the week; defaults to this week'),
				})
				.strict(),
			run: async (context, input) => {
				const section = await this.section(context, input.className);
				const week = await this.timetable.getSectionWeek(
					this.tenant(context),
					section.id,
					input.date ?? context.today,
				);
				const periods = week.periods.filter((period) => period.kind === 'period');
				const cell = (dayIndex: number, periodId: string) => {
					const lesson = week.days[dayIndex]?.lessons.find((item) => item.periodId === periodId);
					return lesson
						? [lesson.subjectName, lesson.teacherName].filter(Boolean).join(' · ')
						: '—';
				};
				return {
					data: {
						class: week.section.name,
						weekStart: week.weekStart,
						days: week.days.map((day) => ({
							day: DAY[day.dayOfWeek],
							lessons: day.lessons.map((lesson) => ({
								period: week.periods.find((period) => period.id === lesson.periodId)?.name,
								subject: lesson.subjectName,
								teacher: lesson.teacherName,
								room: lesson.roomName,
							})),
						})),
					},
					blocks: [
						{
							type: 'table',
							title: `${week.section.name} · week of ${week.weekStart}`,
							columns: ['Period', ...week.days.map((day) => DAY[day.dayOfWeek] ?? '')],
							rows: periods.map((period) => ({
								cells: [
									`${period.name} ${period.startsAt.slice(0, 5)}`,
									...week.days.map((_, dayIndex) => cell(dayIndex, period.id)),
								],
							})),
						},
						{ type: 'links', items: [{ label: 'Open the timetable', href: '/admin/timetable' }] },
					],
				};
			},
		});
	}

	private myDay() {
		return readTool({
			name: 'my_day',
			status: 'Opening your timetable…',
			audience: 'staff',
			description: "The asking teacher's own lessons on a day: period, class, subject and room.",
			input: z
				.object({
					date: z
						.string()
						.regex(/^\d{4}-\d{2}-\d{2}$/)
						.optional(),
				})
				.strict(),
			run: async (context, input) => {
				const day = await this.timetable.getMyDaySchedule(
					this.tenant(context),
					input.date ?? context.today,
				);
				const classes = day.slots.flatMap((slot) => (slot.type === 'class' ? [slot] : []));
				return {
					data: {
						date: day.date,
						classCount: day.classCount,
						lessons: classes.map((slot) => ({
							period: slot.period.name,
							startsAt: slot.period.startsAt,
							class: slot.sectionName,
							subject: slot.subjectName,
							room: slot.roomName,
						})),
					},
					blocks:
						classes.length === 0
							? [{ type: 'facts', title: day.date, rows: [{ label: 'Lessons', value: 'None' }] }]
							: [
									{
										type: 'table',
										title: `Your lessons · ${day.date}`,
										columns: ['Time', 'Class', 'Subject', 'Room'],
										rows: classes.map((slot) => ({
											cells: [
												`${slot.period.startsAt.slice(0, 5)} ${slot.period.name}`,
												slot.sectionName,
												slot.subjectName ?? '',
												slot.roomName ?? '',
											],
											href: `/admin/my-classes/${slot.sectionId}`,
										})),
									},
								],
				};
			},
		});
	}
}
