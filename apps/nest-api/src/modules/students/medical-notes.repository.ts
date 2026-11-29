import { Injectable } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';

import { DatabaseService } from '@/database/database.service';
import {
	auditLogs,
	enrollments,
	guardians,
	type MedicalAccessReason,
	medicalAccessLogs,
	memberships,
	sections,
	studentGuardians,
	students,
	tenantSettings,
	tenants,
	userProfiles,
	users,
} from '@/database/schema';

@Injectable()
export class MedicalNotesRepository {
	constructor(private readonly database: DatabaseService) {}

	async findStudent(tenantId: string, studentId: string) {
		const [row] = await this.database.db
			.select({
				id: students.id,
				firstName: students.firstName,
				lastName: students.lastName,
				medicalNotes: students.medicalNotes,
				bloodGroup: students.bloodGroup,
			})
			.from(students)
			.where(
				and(
					eq(students.tenantId, tenantId),
					eq(students.id, studentId),
					isNull(students.deletedAt),
				),
			)
			.limit(1);
		return row ?? null;
	}

	async findPolicy(tenantId: string) {
		const [row] = await this.database.db
			.select({
				medicalAccess: tenantSettings.medicalAccess,
				notifyFamily: tenantSettings.notifyFamilyOnMedicalAccess,
				schoolName: tenants.name,
			})
			.from(tenants)
			.leftJoin(tenantSettings, eq(tenantSettings.tenantId, tenants.id))
			.where(eq(tenants.id, tenantId))
			.limit(1);
		return {
			medicalAccess: row?.medicalAccess ?? 'leadership',
			notifyFamily: row?.notifyFamily ?? true,
			schoolName: row?.schoolName ?? 'The school',
		};
	}

	/** Whether this membership is the homeroom teacher of the student's current class. */
	async isClassTeacher(studentId: string, membershipId: string) {
		const [row] = await this.database.db
			.select({ id: sections.id })
			.from(enrollments)
			.innerJoin(sections, eq(sections.id, enrollments.sectionId))
			.where(
				and(
					eq(enrollments.studentId, studentId),
					eq(enrollments.status, 'active'),
					isNull(enrollments.deletedAt),
					eq(sections.homeroomTeacherMembershipId, membershipId),
				),
			)
			.limit(1);
		return Boolean(row);
	}

	/** What families see as the name of the person who opened the notes. */
	async findMemberName(membershipId: string) {
		const [row] = await this.database.db
			.select({ displayName: userProfiles.displayName, username: users.username })
			.from(memberships)
			.innerJoin(users, eq(users.id, memberships.userId))
			.leftJoin(userProfiles, eq(userProfiles.userId, users.id))
			.where(eq(memberships.id, membershipId))
			.limit(1);
		return row?.displayName?.trim() || row?.username || 'A staff member';
	}

	async listNotifiableGuardians(tenantId: string, studentId: string) {
		return this.database.db
			.select({ guardianId: guardians.id })
			.from(studentGuardians)
			.innerJoin(guardians, eq(guardians.id, studentGuardians.guardianId))
			.where(
				and(
					eq(studentGuardians.tenantId, tenantId),
					eq(studentGuardians.studentId, studentId),
					eq(studentGuardians.receivesNotifications, true),
					isNull(guardians.deletedAt),
				),
			);
	}

	async recordAccess(input: {
		tenantId: string;
		studentId: string;
		membershipId: string;
		reason: MedicalAccessReason;
		note: string | null;
		familyTold: boolean;
		now: Date;
	}) {
		return this.database.db.transaction(async (transaction) => {
			const [log] = await transaction
				.insert(medicalAccessLogs)
				.values({
					tenantId: input.tenantId,
					studentId: input.studentId,
					membershipId: input.membershipId,
					reason: input.reason,
					note: input.note,
					familyTold: input.familyTold,
					createdAt: input.now,
				})
				.returning();
			await transaction.insert(auditLogs).values({
				tenantId: input.tenantId,
				actorMembershipId: input.membershipId,
				action: 'students.medical_notes_opened',
				resourceType: 'student',
				resourceId: input.studentId,
				metadata: { reason: input.reason, familyTold: input.familyTold },
			});
			if (!log) throw new Error('Medical access log insert returned no row');
			return log;
		});
	}

	async listAccess(tenantId: string, studentId: string, limit = 50) {
		return this.database.db
			.select({
				id: medicalAccessLogs.id,
				reason: medicalAccessLogs.reason,
				note: medicalAccessLogs.note,
				familyTold: medicalAccessLogs.familyTold,
				createdAt: medicalAccessLogs.createdAt,
				membershipId: medicalAccessLogs.membershipId,
				role: memberships.role,
				displayName: userProfiles.displayName,
				username: users.username,
			})
			.from(medicalAccessLogs)
			.leftJoin(memberships, eq(memberships.id, medicalAccessLogs.membershipId))
			.leftJoin(users, eq(users.id, memberships.userId))
			.leftJoin(userProfiles, eq(userProfiles.userId, users.id))
			.where(
				and(eq(medicalAccessLogs.tenantId, tenantId), eq(medicalAccessLogs.studentId, studentId)),
			)
			.orderBy(desc(medicalAccessLogs.createdAt))
			.limit(limit);
	}
}
