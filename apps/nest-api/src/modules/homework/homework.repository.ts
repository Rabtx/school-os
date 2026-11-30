import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';

import { type Database, DatabaseService } from '@/database/database.service';
import {
	homeworkAssignments,
	homeworkRecipients,
	homeworkSubmissions,
	memberships,
	sectionSubjects,
	sections,
	subjects,
	userProfiles,
	users,
} from '@/database/schema';
import type { ListHomeworkQuery } from './homework.dto';

@Injectable()
export class HomeworkRepository {
	constructor(private readonly database: DatabaseService) {}

	private buildListQuery(
		tenantId: string,
		filters: ListHomeworkQuery,
		scope: { sectionSubjectIds?: string[]; sectionIds?: string[] } = {},
	) {
		const { sectionSubjectIds, sectionIds } = scope;
		const conditions = [eq(homeworkAssignments.tenantId, tenantId)];
		if (sectionIds) {
			if (sectionIds.length === 0) return null;
			conditions.push(inArray(sections.id, sectionIds), ne(homeworkAssignments.status, 'draft'));
		}

		if (filters.sectionSubjectId) {
			conditions.push(eq(homeworkAssignments.sectionSubjectId, filters.sectionSubjectId));
		} else if (sectionSubjectIds) {
			if (sectionSubjectIds.length === 0) {
				return null;
			}
			conditions.push(inArray(homeworkAssignments.sectionSubjectId, sectionSubjectIds));
		}

		if (filters.status) {
			conditions.push(eq(homeworkAssignments.status, filters.status));
		}

		return this.database.db
			.select({
				assignment: homeworkAssignments,
				sectionSubject: sectionSubjects,
				section: sections,
				subject: subjects,
				submittedCount: sql<number>`(
					select count(*)::int from ${homeworkSubmissions}
					where ${homeworkSubmissions.homeworkId} = ${homeworkAssignments.id}
						and ${homeworkSubmissions.status} in ('submitted', 'late', 'graded')
				)`,
				teacherName: sql<string | null>`(
					select coalesce(nullif(${userProfiles.displayName}, ''), ${users.username})
					from ${memberships}
					join ${users} on ${users.id} = ${memberships.userId}
					left join ${userProfiles} on ${userProfiles.userId} = ${users.id}
					where ${memberships.id} = ${homeworkAssignments.createdByMembershipId}
				)`,
			})
			.from(homeworkAssignments)
			.innerJoin(sectionSubjects, eq(homeworkAssignments.sectionSubjectId, sectionSubjects.id))
			.innerJoin(sections, eq(sectionSubjects.sectionId, sections.id))
			.innerJoin(subjects, eq(sectionSubjects.subjectId, subjects.id))
			.where(and(...conditions, isNull(sections.deletedAt), isNull(subjects.deletedAt)))
			.orderBy(
				desc(homeworkAssignments.dueAt),
				desc(homeworkAssignments.createdAt),
				desc(homeworkAssignments.id),
			)
			.limit(filters.limit + 1)
			.offset(filters.offset);
	}

	/** One page plus a single extra row, so the caller knows whether more remain. */
	async list(tenantId: string, filters: ListHomeworkQuery) {
		return (await this.buildListQuery(tenantId, filters)) ?? [];
	}

	async listForSectionSubjects(
		tenantId: string,
		sectionSubjectIds: string[],
		filters: ListHomeworkQuery,
	) {
		return (await this.buildListQuery(tenantId, filters, { sectionSubjectIds })) ?? [];
	}

	/** Non-draft homework in the given sections, for families. */
	async listForSections(tenantId: string, sectionIds: string[], filters: ListHomeworkQuery) {
		return (await this.buildListQuery(tenantId, filters, { sectionIds })) ?? [];
	}

	async findById(tenantId: string, homeworkId: string) {
		const [row] = await this.database.db
			.select({
				assignment: homeworkAssignments,
				sectionSubject: sectionSubjects,
				section: sections,
				subject: subjects,
			})
			.from(homeworkAssignments)
			.innerJoin(sectionSubjects, eq(homeworkAssignments.sectionSubjectId, sectionSubjects.id))
			.innerJoin(sections, eq(sectionSubjects.sectionId, sections.id))
			.innerJoin(subjects, eq(sectionSubjects.subjectId, subjects.id))
			.where(
				and(
					eq(homeworkAssignments.tenantId, tenantId),
					eq(homeworkAssignments.id, homeworkId),
					isNull(sections.deletedAt),
					isNull(subjects.deletedAt),
				),
			)
			.limit(1);
		return row ?? null;
	}

	/** Creates the homework and its selected-student recipients together. */
	async create(input: typeof homeworkAssignments.$inferInsert, recipientStudentIds: string[] = []) {
		return this.database.db.transaction(async (transaction) => {
			const [row] = await transaction.insert(homeworkAssignments).values(input).returning();
			if (row)
				await this.replaceRecipients(transaction, input.tenantId, row.id, recipientStudentIds);
			return row;
		});
	}

	/**
	 * Updates the homework; when `recipientStudentIds` is given the recipient list is replaced in the
	 * same transaction, so a failed update never leaves a half-changed audience.
	 */
	async update(
		tenantId: string,
		homeworkId: string,
		input: Partial<typeof homeworkAssignments.$inferInsert>,
		recipientStudentIds?: string[],
	) {
		return this.database.db.transaction(async (transaction) => {
			const [row] = await transaction
				.update(homeworkAssignments)
				.set({ ...input, updatedAt: new Date() })
				.where(
					and(eq(homeworkAssignments.tenantId, tenantId), eq(homeworkAssignments.id, homeworkId)),
				)

				.returning();
			if (!row) return null;
			if (recipientStudentIds) {
				await this.replaceRecipients(transaction, tenantId, homeworkId, recipientStudentIds);
			}
			return row;
		});
	}

	async listRecipientStudentIds(tenantId: string, homeworkId: string) {
		const rows = await this.database.db
			.select({ studentId: homeworkRecipients.studentId })
			.from(homeworkRecipients)
			.where(
				and(
					eq(homeworkRecipients.tenantId, tenantId),
					eq(homeworkRecipients.homeworkId, homeworkId),
				),
			);
		return rows.map((row) => row.studentId);
	}

	/** Selected-student recipients for many assignments in one query, keyed by homework id. */
	async listRecipientsByHomework(tenantId: string, homeworkIds: string[]) {
		const recipients = new Map<string, string[]>();
		if (homeworkIds.length === 0) return recipients;
		const rows = await this.database.db
			.select({
				homeworkId: homeworkRecipients.homeworkId,
				studentId: homeworkRecipients.studentId,
			})
			.from(homeworkRecipients)
			.where(
				and(
					eq(homeworkRecipients.tenantId, tenantId),
					inArray(homeworkRecipients.homeworkId, homeworkIds),
				),
			);
		for (const row of rows) {
			const list = recipients.get(row.homeworkId) ?? [];
			list.push(row.studentId);
			recipients.set(row.homeworkId, list);
		}
		return recipients;
	}

	private async replaceRecipients(
		transaction: Database,
		tenantId: string,
		homeworkId: string,
		studentIds: string[],
	) {
		await transaction
			.delete(homeworkRecipients)
			.where(
				and(
					eq(homeworkRecipients.tenantId, tenantId),
					eq(homeworkRecipients.homeworkId, homeworkId),
				),
			);
		if (studentIds.length === 0) return;
		await transaction
			.insert(homeworkRecipients)
			.values(studentIds.map((studentId) => ({ tenantId, homeworkId, studentId })));
	}
}
