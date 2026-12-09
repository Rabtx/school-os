import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MembershipRecord } from '@/database/schema';
import { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import { AcademicRepository } from '@/modules/academic/academic.repository';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { StaffRepository } from '@/modules/staff/staff.repository';
import { StudentsRepository } from '@/modules/students/students.repository';
import { DatabaseService } from '@/database/database.service';
import type { AddGradebookEntryInput } from './gradebook.dto';
import { GradebookRepository } from './gradebook.repository';
import { GradebookService } from './gradebook.service';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const STUDENT_ID = '22222222-2222-4222-8222-222222222222';
const SECTION_ID = '33333333-3333-4333-8333-333333333333';
const ACADEMIC_YEAR_ID = '44444444-4444-4444-8444-444444444444';
const SUBJECT_ID = '55555555-5555-4555-8555-555555555555';
const MEMBERSHIP_ID = '66666666-6666-4666-8666-666666666666';

const callerMembership = { id: MEMBERSHIP_ID, tenantId: TENANT_ID, role: 'admin' };

const input: AddGradebookEntryInput = {
	studentId: STUDENT_ID,
	sectionId: SECTION_ID,
	academicYearId: ACADEMIC_YEAR_ID,
	term: 'term1',
	subjectId: SUBJECT_ID,
	totalMarks: 100,
	obtainedMarks: 80,
};

describe('GradebookService.addManualEntry', () => {
	let service: GradebookService;
	let gradebook: { upsertEntry: ReturnType<typeof vi.fn> };
	let students: { findStudentById: ReturnType<typeof vi.fn> };
	let staff: {
		findSubjectById: ReturnType<typeof vi.fn>;
		listSubjectAssignments: ReturnType<typeof vi.fn>;
	};
	let academic: {
		findSectionById: ReturnType<typeof vi.fn>;
		findAcademicYearById: ReturnType<typeof vi.fn>;
	};
	let membershipAccess: {
		requirePermission: ReturnType<typeof vi.fn>;
		listRoleCodes: ReturnType<typeof vi.fn>;
	};

	beforeEach(() => {
		gradebook = { upsertEntry: vi.fn().mockResolvedValue({ id: 'entry-1' }) };
		students = { findStudentById: vi.fn().mockResolvedValue({ id: STUDENT_ID }) };
		staff = {
			findSubjectById: vi.fn().mockResolvedValue({ id: SUBJECT_ID }),
			listSubjectAssignments: vi.fn().mockResolvedValue([]),
		};
		academic = {
			findSectionById: vi.fn().mockResolvedValue({ id: SECTION_ID }),
			findAcademicYearById: vi.fn().mockResolvedValue({ id: ACADEMIC_YEAR_ID }),
		};
		membershipAccess = {
			requirePermission: vi.fn().mockResolvedValue(callerMembership as MembershipRecord),
			listRoleCodes: vi.fn().mockResolvedValue(['admin']),
		};

		service = new GradebookService(
			{} as DatabaseService,
			gradebook as unknown as GradebookRepository,
			staff as unknown as StaffRepository,
			students as unknown as StudentsRepository,
			membershipAccess as unknown as MembershipsService,
			{} as AccessScopeService,
			academic as unknown as AcademicRepository,
		);
	});

	it('writes a fully in-tenant entry', async () => {
		await service.addManualEntry('user-1', TENANT_ID, input);
		expect(gradebook.upsertEntry).toHaveBeenCalledWith(
			expect.objectContaining({
				tenantId: TENANT_ID,
				studentId: STUDENT_ID,
				sectionId: SECTION_ID,
				academicYearId: ACADEMIC_YEAR_ID,
				subjectId: SUBJECT_ID,
			}),
		);
	});

	it('rejects a student from another tenant', async () => {
		students.findStudentById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', TENANT_ID, input)).rejects.toMatchObject({
			response: { code: 'STUDENT_NOT_FOUND' },
		});
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a section from another tenant', async () => {
		academic.findSectionById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', TENANT_ID, input)).rejects.toMatchObject({
			response: { code: 'SECTION_NOT_FOUND' },
		});
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects an academic year from another tenant', async () => {
		academic.findAcademicYearById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', TENANT_ID, input)).rejects.toMatchObject({
			response: { code: 'ACADEMIC_YEAR_NOT_FOUND' },
		});
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a subject from another tenant', async () => {
		staff.findSubjectById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', TENANT_ID, input)).rejects.toMatchObject({
			response: { code: 'SUBJECT_NOT_FOUND' },
		});
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('checks references for management roles, not just section access', async () => {
		students.findStudentById.mockResolvedValue(null); // management would bypass requireSectionAccess
		await expect(service.addManualEntry('user-1', TENANT_ID, input)).rejects.toBeInstanceOf(
			NotFoundException,
		);
	});

	it('checks section assignments for non-management after in-tenant checks pass', async () => {
		membershipAccess.listRoleCodes.mockResolvedValue(['teacher']);
		await expect(service.addManualEntry('user-1', TENANT_ID, input)).rejects.toMatchObject({
			response: { code: 'GRADEBOOK_SECTION_ACCESS_DENIED' },
		});
	});
});
