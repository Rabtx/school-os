import { Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';

import { DatabaseService } from '@/database/database.service';
import {
	academicYears,
	type AttendanceRule,
	attendanceEvents,
	attendanceMarks,
	attendanceRuleRuns,
	attendanceSessions,
	auditLogs,
	enrollments,
	guardians,
	sections,
	studentGuardians,
	students,
	tenants,
} from '@/database/schema';

/** Marks that show the school was open: somebody was seen that day. */
const ATTENDED = ['present', 'late', 'excused', 'left_early'] as const;

/**
 * Reads and writes for the scheduled attendance rules. Every write is idempotent: a rule run is
 * claimed by its unique key, and marks only change from unmarked to absent.
 */
@Injectable()
export class AttendanceAutomationRepository {
	constructor(private readonly database: DatabaseService) {}

	async listActiveTenants() {
		return this.database.db
			.select({ id: tenants.id, name: tenants.name })
			.from(tenants)
			.where(and(eq(tenants.status, 'active'), isNull(tenants.deletedAt)));
	}

	/** True when this call won the run; false when it already ran (or another worker has it). */
	async claimRun(tenantId: string, runDate: string, rule: AttendanceRule): Promise<boolean> {
		const claimed = await this.database.db
			.insert(attendanceRuleRuns)
			.values({ tenantId, runDate, rule })
			.onConflictDoNothing()
			.returning({ id: attendanceRuleRuns.id });
		return claimed.length > 0;
	}

	async recordRunResult(
		tenantId: string,
		runDate: string,
		rule: AttendanceRule,
		result: Record<string, unknown>,
	) {
		await this.database.db
			.update(attendanceRuleRuns)
			.set({ result })
			.where(
				and(
					eq(attendanceRuleRuns.tenantId, tenantId),
					eq(attendanceRuleRuns.runDate, runDate),
					eq(attendanceRuleRuns.rule, rule),
				),
			);
	}

	/** How many students were seen on a day, across the school. Zero means it was not a school day. */
	async countAttended(tenantId: string, sessionDate: string) {
		const [row] = await this.database.db
			.select({ count: sql<number>`count(*)::int` })
			.from(attendanceMarks)
			.innerJoin(attendanceSessions, eq(attendanceSessions.id, attendanceMarks.sessionId))
			.where(
				and(
					eq(attendanceMarks.tenantId, tenantId),
					eq(attendanceSessions.sessionDate, sessionDate),
					inArray(attendanceMarks.status, [...ATTENDED]),
				),
			);
		return row?.count ?? 0;
	}

	/** Active sections of the academic year running on that day. */
	async listSectionsForDay(tenantId: string, day: string) {
		return this.database.db
			.select({ id: sections.id, campusId: sections.campusId })
			.from(sections)
			.innerJoin(academicYears, eq(academicYears.id, sections.academicYearId))
			.where(
				and(
					eq(sections.tenantId, tenantId),
					eq(sections.status, 'active'),
					isNull(sections.deletedAt),
					eq(academicYears.status, 'active'),
					isNull(academicYears.deletedAt),
					lte(academicYears.startsOn, day),
					gte(academicYears.endsOn, day),
				),
			);
	}

	async listActiveStudentIds(tenantId: string, sectionId: string) {
		const rows = await this.database.db
			.select({ studentId: enrollments.studentId })
			.from(enrollments)
			.innerJoin(students, eq(students.id, enrollments.studentId))
			.where(
				and(
					eq(enrollments.tenantId, tenantId),
					eq(enrollments.sectionId, sectionId),
					eq(enrollments.status, 'active'),
					isNull(enrollments.deletedAt),
					isNull(students.deletedAt),
				),
			);
		return rows.map((row) => row.studentId);
	}

	/**
	 * Marks the students nobody has marked absent, in one transaction with their events and audit
	 * rows. A mark a teacher set in the meantime is left alone. Returns the students it marked.
	 */
	async markUnmarkedAbsent(input: {
		tenantId: string;
		sessionId: string;
		studentIds: string[];
		now: Date;
	}): Promise<string[]> {
		if (input.studentIds.length === 0) return [];
		return this.database.db.transaction(async (transaction) => {
			const marked = await transaction
				.insert(attendanceMarks)
				.values(
					input.studentIds.map((studentId) => ({
						tenantId: input.tenantId,
						sessionId: input.sessionId,
						studentId,
						status: 'absent' as const,
						markedAt: input.now,
						markedByMembershipId: null,
					})),
				)
				.onConflictDoUpdate({
					target: [attendanceMarks.sessionId, attendanceMarks.studentId],
					set: {
						status: 'absent',
						markedAt: input.now,
						// The rule marked it, not the teacher who left it unknown.
						markedByMembershipId: null,
						updatedAt: input.now,
					},
					setWhere: eq(attendanceMarks.status, 'unknown'),
				})
				.returning({ id: attendanceMarks.id, studentId: attendanceMarks.studentId });
			if (marked.length === 0) return [];

			await transaction
				.insert(attendanceEvents)
				.values(
					marked.map((mark) => ({
						tenantId: input.tenantId,
						sessionId: input.sessionId,
						studentId: mark.studentId,
						eventType: 'absence_detected' as const,
						source: 'rule',
						sourceEventId: `rule:auto_absent:${input.sessionId}:${mark.studentId}`,
						payload: { status: 'absent', rule: 'auto_absent' },
					})),
				)
				.onConflictDoNothing();
			await transaction.insert(auditLogs).values(
				marked.map((mark) => ({
					tenantId: input.tenantId,
					actorMembershipId: null,
					action: 'attendance.auto_absent',
					resourceType: 'attendance_mark',
					resourceId: mark.id,
					metadata: { sessionId: input.sessionId, studentId: mark.studentId, rule: 'auto_absent' },
				})),
			);
			return marked.map((mark) => mark.studentId);
		});
	}

	/**
	 * Students absent from class on a day who have had no absence alert that day and whose family
	 * has not already written about it. Only marks at least as old as `markedBefore`, so a teacher
	 * who marked the wrong child has time to fix it before the family is told.
	 */
	async listAbsentNeedingAlert(input: {
		tenantId: string;
		sessionDate: string;
		dayStart: Date;
		markedBefore: Date;
	}) {
		return this.database.db
			.selectDistinct({ studentId: students.id, firstName: students.firstName })
			.from(attendanceMarks)
			.innerJoin(attendanceSessions, eq(attendanceSessions.id, attendanceMarks.sessionId))
			.innerJoin(students, eq(students.id, attendanceMarks.studentId))
			.where(
				and(
					eq(attendanceMarks.tenantId, input.tenantId),
					eq(attendanceSessions.sessionDate, input.sessionDate),
					eq(attendanceSessions.sessionType, 'class'),
					eq(attendanceMarks.status, 'absent'),
					lte(attendanceMarks.markedAt, input.markedBefore),
					isNull(students.deletedAt),
					sql`not exists (
						select 1 from messages m join message_threads t on t.id = m.thread_id
						where t.tenant_id = ${input.tenantId} and t.student_id = ${students.id}
						and m.created_at >= ${input.dayStart.toISOString()}
						and (m.kind = 'absence_alert' or m.direction = 'from_family')
					)`,
				),
			);
	}

	/** Guardians who get notifications about these children. */
	async listAlertGuardians(tenantId: string, studentIds: string[]) {
		if (studentIds.length === 0) return [];
		return this.database.db
			.select({
				studentId: studentGuardians.studentId,
				guardianId: guardians.id,
				language: guardians.preferredLanguage,
			})
			.from(studentGuardians)
			.innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
			.where(
				and(
					eq(studentGuardians.tenantId, tenantId),
					inArray(studentGuardians.studentId, studentIds),
					eq(studentGuardians.receivesNotifications, true),
					isNull(guardians.deletedAt),
				),
			);
	}
}
