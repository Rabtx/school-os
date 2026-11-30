import { Injectable } from '@nestjs/common';
import * as z from 'zod';

import { AcademicService } from '@/modules/academic/academic.service';
import { AttendanceService } from '@/modules/attendance/attendance.service';
import { StudentsService } from '@/modules/students/students.service';
import type { AssistantBlock } from '../assistant.blocks';
import { type AssistantContext, type AssistantTool, readTool } from '../assistant.tool';
import { studentHref } from './format';

const MAX_ROWS = 25;

/** Finding students and reading one student's record, as the person asking may see them. */
@Injectable()
export class StudentsTools {
	constructor(
		private readonly students: StudentsService,
		private readonly academic: AcademicService,
		private readonly attendance: AttendanceService,
	) {}

	tools(): AssistantTool[] {
		return [this.findStudents(), this.studentRecord()];
	}

	/** Each active student's current class name, for the people this person may see. */
	private async classNames(context: AssistantContext) {
		const [{ sections }, { enrollments }] = await Promise.all([
			this.academic.listSections(context.userId, context.tenantId),
			this.students.listEnrollments(context.userId, context.tenantId),
		]);
		const sectionName = new Map(sections.map((section) => [section.id, section.name]));
		const byStudent = new Map<string, string>();
		for (const enrollment of enrollments) {
			if (enrollment.status !== 'active') continue;
			const name = sectionName.get(enrollment.sectionId);
			if (name) byStudent.set(enrollment.studentId, name);
		}
		return byStudent;
	}

	private findStudents() {
		return readTool({
			name: 'find_students',
			status: 'Finding students…',
			audience: 'staff',
			description:
				"Find students by name, student code or class (e.g. '7-B'). Returns their ids for other tools. When several students match a name, show them and ask which one is meant.",
			input: z
				.object({
					query: z.string().trim().max(80).optional().describe('Part of a name or a student code'),
					className: z.string().trim().max(40).optional().describe("A class name such as '7-B'"),
				})
				.strict(),
			run: async (context, input) => {
				const [{ students }, classes] = await Promise.all([
					this.students.listStudents(context.userId, context.tenantId, { status: 'active' }),
					this.classNames(context),
				]);
				const query = input.query?.toLowerCase();
				const className = input.className?.toLowerCase().replace(/\s+/g, '');
				const matches = students.filter((student) => {
					const inClass = (classes.get(student.id) ?? '').toLowerCase().replace(/\s+/g, '');
					if (className && !inClass.includes(className)) return false;
					if (!query) return true;
					return (
						student.fullName.toLowerCase().includes(query) ||
						student.studentCode.toLowerCase() === query
					);
				});
				const shown = matches.slice(0, MAX_ROWS);
				const blocks: AssistantBlock[] = [];
				if (matches.length > 1 && matches.length <= 4 && query) {
					blocks.push({
						type: 'choices',
						title: `${matches.length} students match "${input.query}". Which one?`,
						options: matches.map((student) => ({
							label: student.fullName,
							detail: [student.studentCode, classes.get(student.id)].filter(Boolean).join(' · '),
							prompt: `${student.fullName} (${student.studentCode})`,
						})),
					});
				} else if (shown.length > 0) {
					blocks.push({
						type: 'table',
						title: 'Students',
						columns: ['Student', 'Code', 'Class'],
						rows: shown.map((student) => ({
							cells: [student.fullName, student.studentCode, classes.get(student.id) ?? ''],
							href: studentHref(student.id),
						})),
						total: matches.length,
					});
				}
				return {
					data: {
						matches: matches.length,
						students: shown.map((student) => ({
							id: student.id,
							name: student.fullName,
							code: student.studentCode,
							class: classes.get(student.id) ?? null,
						})),
					},
					blocks,
				};
			},
		});
	}

	private studentRecord() {
		return readTool({
			name: 'student_record',
			status: 'Opening the record…',
			audience: 'staff',
			description:
				"One student's record: class, guardians and their phones, and recent attendance. Needs the student's id from find_students. Medical notes are never included.",
			input: z.object({ studentId: z.string().uuid() }).strict(),
			run: async (context, input) => {
				const [{ student, guardians }, { history }, classes] = await Promise.all([
					this.students.getStudent(context.userId, context.tenantId, input.studentId),
					this.attendance.getStudentHistory(context.userId, context.tenantId, input.studentId, 30),
					this.classNames(context),
				]);
				const counts = { present: 0, absent: 0, late: 0, excused: 0 };
				for (const { mark } of history) {
					if (mark.status in counts) counts[mark.status as keyof typeof counts] += 1;
				}
				const recentAbsences = history
					.filter(({ mark }) => mark.status === 'absent')
					.slice(0, 5)
					.map(({ session }) => session.sessionDate);
				const className = classes.get(student.id) ?? null;
				return {
					data: {
						id: student.id,
						name: student.fullName,
						code: student.studentCode,
						class: className,
						admittedOn: student.admittedOn,
						lastMarks: history.length,
						attendance: counts,
						recentAbsences,
						guardians: guardians.map((link) => ({
							guardianId: link.guardianId,
							name: link.guardian.fullName,
							relationship: link.relationship,
							phone: link.guardian.phone,
							primary: link.isPrimary,
						})),
					},
					blocks: [
						{
							type: 'facts',
							title: student.fullName,
							rows: [
								{ label: 'Code', value: student.studentCode },
								{ label: 'Class', value: className ?? 'Not in a class' },
								...guardians.map((link) => ({
									label: link.relationship ? capitalise(link.relationship) : 'Guardian',
									value: [link.guardian.fullName, link.guardian.phone].filter(Boolean).join(' · '),
								})),
							],
						},
						{
							type: 'stats',
							items: [
								{
									label: 'Present',
									value: String(counts.present),
									hint: `last ${history.length} marks`,
								},
								{
									label: 'Absent',
									value: String(counts.absent),
									tone: counts.absent >= 3 ? 'warn' : undefined,
								},
								{ label: 'Late', value: String(counts.late) },
								{ label: 'Excused', value: String(counts.excused) },
							],
						},
						{ type: 'links', items: [{ label: 'Open profile', href: studentHref(student.id) }] },
					],
				};
			},
		});
	}
}

function capitalise(value: string): string {
	return value.charAt(0).toUpperCase() + value.slice(1);
}
