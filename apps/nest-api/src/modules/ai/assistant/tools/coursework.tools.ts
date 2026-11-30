import { Injectable } from '@nestjs/common';
import * as z from 'zod';

import { AssessmentsService } from '@/modules/assessments/assessments.service';
import { HomeworkService } from '@/modules/homework/homework.service';
import { type AssistantTool, readTool } from '../assistant.tool';
import { percent, shortDate } from './format';

const MAX_ROWS = 20;

/** Homework and tests, as the person asking may see them. */
@Injectable()
export class CourseworkTools {
	constructor(
		private readonly homework: HomeworkService,
		private readonly assessments: AssessmentsService,
	) {}

	tools(): AssistantTool[] {
		return [this.listHomework(), this.listTests()];
	}

	private listHomework() {
		return readTool({
			name: 'list_homework',
			status: 'Checking homework…',
			audience: 'staff',
			description:
				'Recent homework, newest due date first, with how many students handed it in. Teachers see their own classes.',
			input: z.object({ status: z.enum(['draft', 'published', 'closed']).optional() }).strict(),
			run: async (context, input) => {
				const { assignments, nextOffset } = await this.homework.list(
					context.userId,
					context.tenantId,
					{ status: input.status, limit: MAX_ROWS, offset: 0 },
				);
				return {
					data: {
						moreOlder: nextOffset !== null,
						homework: assignments.map((item) => ({
							id: item.id,
							title: item.title,
							class: item.sectionName,
							subject: item.subjectName,
							due: item.dueAt,
							status: item.status,
							handedIn: item.submittedCount,
							students: item.recipientCount,
						})),
					},
					blocks:
						assignments.length === 0
							? []
							: [
									{
										type: 'table',
										title: 'Homework',
										columns: ['Title', 'Class', 'Due', 'Handed in'],
										rows: assignments.map((item) => ({
											cells: [
												item.title,
												`${item.sectionName} · ${item.subjectName}`,
												shortDate(item.dueAt),
												`${item.submittedCount ?? 0} of ${item.recipientCount}`,
											],
											href: `/admin/homework/${item.id}`,
										})),
									},
								],
				};
			},
		});
	}

	private listTests() {
		return readTool({
			name: 'list_tests',
			status: 'Checking tests…',
			audience: 'staff',
			description:
				'Recent tests, quizzes and exams, newest first, with how many are marked and the class average.',
			input: z.object({ status: z.enum(['draft', 'published', 'closed']).optional() }).strict(),
			run: async (context, input) => {
				const { assessments, nextOffset } = await this.assessments.list(
					context.userId,
					context.tenantId,
					{ status: input.status, limit: MAX_ROWS, offset: 0 },
				);
				return {
					data: {
						moreOlder: nextOffset !== null,
						tests: assessments.map((item) => ({
							id: item.id,
							title: item.title,
							type: item.type,
							class: item.sectionName,
							subject: item.subjectName,
							on: item.assessedOn,
							status: item.status,
							marked: item.results.graded,
							students: item.recipientCount,
							averagePercentage: item.results.averagePercentage,
						})),
					},
					blocks:
						assessments.length === 0
							? []
							: [
									{
										type: 'table',
										title: 'Tests',
										columns: ['Title', 'Class', 'Date', 'Marked', 'Average'],
										rows: assessments.map((item) => ({
											cells: [
												item.title,
												`${item.sectionName} · ${item.subjectName}`,
												shortDate(item.assessedOn),
												`${item.results.graded} of ${item.recipientCount}`,
												percent(item.results.averagePercentage),
											],
											href: `/admin/assessments/${item.id}`,
										})),
									},
								],
				};
			},
		});
	}
}
