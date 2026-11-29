import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';

import type { MedicalAccessReason } from '@/database/schema';
import { hasManagementRole } from '@/modules/memberships/membership-roles';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { MessagesService } from '@/modules/messages/messages.service';
import { MedicalNotesRepository } from './medical-notes.repository';

export const REASON_LABEL: Record<MedicalAccessReason, string> = {
	unwell: 'unwell at school',
	trip: 'trip planning',
	family_asked: 'the family asked',
	other: 'other',
};

/**
 * A student's medical notes are the most private thing the school keeps (Settings · Privacy,
 * Figma `232:144456`). They are never in ordinary student responses; opening them takes a reason,
 * is logged every time, and the family is told when the school says so (Figma `210:132707`).
 */
@Injectable()
export class MedicalNotesService {
	constructor(
		private readonly notes: MedicalNotesRepository,
		private readonly membershipAccess: MembershipsService,
		private readonly messages: MessagesService,
	) {}

	async open(
		userId: string,
		tenantId: string,
		studentId: string,
		input: { reason: MedicalAccessReason; note?: string },
		now = new Date(),
	) {
		const membership = await this.membershipAccess.requireActiveMembership(userId, tenantId);
		const student = await this.notes.findStudent(tenantId, studentId);
		if (!student) throw studentNotFound();
		const policy = await this.notes.findPolicy(tenantId);
		const leadership = hasManagementRole(
			await this.membershipAccess.listRoleCodes(membership.id, membership.role),
		);
		const allowed =
			leadership ||
			(policy.medicalAccess === 'leadership_and_class_teacher' &&
				(await this.notes.isClassTeacher(studentId, membership.id)));
		if (!allowed) {
			throw new ForbiddenException({
				code: 'MEDICAL_NOTES_FORBIDDEN',
				message:
					policy.medicalAccess === 'leadership'
						? 'Only school leadership can open medical notes.'
						: 'Only school leadership and the class teacher can open medical notes.',
			});
		}
		const note = input.note?.trim() || null;
		if (input.reason === 'other' && !note) {
			throw new BadRequestException({
				code: 'MEDICAL_NOTES_REASON_REQUIRED',
				message: 'Say why you need the medical notes.',
			});
		}

		const guardians = policy.notifyFamily
			? await this.notes.listNotifiableGuardians(tenantId, studentId)
			: [];
		const log = await this.notes.recordAccess({
			tenantId,
			studentId,
			membershipId: membership.id,
			reason: input.reason,
			note,
			familyTold: guardians.length > 0,
			now,
		});

		if (guardians.length > 0) {
			const opener = await this.notes.findMemberName(membership.id);
			const body = `${opener} at ${policy.schoolName} opened ${student.firstName}'s medical notes. Reason: ${REASON_LABEL[input.reason]}${note ? ` (${note})` : ''}. The school tells you every time this happens.`;
			for (const guardian of guardians) {
				// oxlint-disable-next-line no-await-in-loop -- each notice is its own thread transaction
				await this.messages.sendSystemNotice({
					tenantId,
					guardianId: guardian.guardianId,
					studentId,
					body,
					kind: 'privacy_notice',
					now,
				});
			}
		}

		return {
			student: { id: student.id, name: `${student.firstName} ${student.lastName}`.trim() },
			medicalNotes: student.medicalNotes,
			bloodGroup: student.bloodGroup,
			openedAt: log.createdAt.toISOString(),
			familyTold: log.familyTold,
		};
	}

	/** Who opened a student's medical notes, newest first; leadership only. */
	async accessLog(userId: string, tenantId: string, studentId: string) {
		await this.membershipAccess.requireManagementAccess(userId, tenantId);
		if (!(await this.notes.findStudent(tenantId, studentId))) throw studentNotFound();
		const rows = await this.notes.listAccess(tenantId, studentId);
		return {
			entries: rows.map((row) => ({
				id: row.id,
				openedBy: row.displayName?.trim() || row.username || 'A former member',
				role: row.role,
				reason: row.reason,
				note: row.note,
				familyTold: row.familyTold,
				openedAt: row.createdAt.toISOString(),
			})),
		};
	}
}

function studentNotFound() {
	return new NotFoundException({ code: 'STUDENT_NOT_FOUND', message: 'Student not found' });
}
