import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DatabaseService } from '@/database/database.service';
import { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { StaffRepository } from '@/modules/staff/staff.repository';
import { StudentsRepository } from '@/modules/students/students.repository';
import type { AddGradebookEntryInput } from './gradebook.dto';
import { GradebookRepository } from './gradebook.repository';
import { GradebookService } from './gradebook.service';

const validInput: AddGradebookEntryInput = {
	studentId: 'student-1',
	sectionId: 'section-1',
	academicYearId: 'academic-year-1',
	term: 'term1',
	subjectId: 'subject-1',
	totalMarks: 100,
	obtainedMarks: 80,
};

describe('GradebookService.addManualEntry tenant references', () => {
	let service: GradebookService;
	let gradebookRepository: {
		findAcademicYearInTenant: ReturnType<typeof vi.fn>;
		upsertEntry: ReturnType<typeof vi.fn>;
	};
	let staffRepository: {
		findSectionById: ReturnType<typeof vi.fn>;
		findSubjectById: ReturnType<typeof vi.fn>;
		listSubjectAssignments: ReturnType<typeof vi.fn>;
	};
	let studentsRepository: { findStudentById: ReturnType<typeof vi.fn> };

	beforeEach(() => {
		gradebookRepository = {
			findAcademicYearInTenant: vi.fn().mockResolvedValue(true),
			upsertEntry: vi.fn().mockResolvedValue({ id: 'entry-1' }),
		};
		staffRepository = {
			findSectionById: vi
				.fn()
				.mockResolvedValue({ id: 'section-1', academicYearId: 'academic-year-1' }),
			findSubjectById: vi.fn().mockResolvedValue({ id: 'subject-1' }),
			listSubjectAssignments: vi.fn().mockResolvedValue([]),
		};
		studentsRepository = { findStudentById: vi.fn().mockResolvedValue({ id: 'student-1' }) };

		service = new GradebookService(
			{} as DatabaseService,
			gradebookRepository as unknown as GradebookRepository,
			staffRepository as unknown as StaffRepository,
			studentsRepository as unknown as StudentsRepository,
			{
				requirePermission: vi.fn().mockResolvedValue({ id: 'membership-1', role: 'admin' }),
				listRoleCodes: vi.fn().mockResolvedValue(['admin']),
			} as unknown as MembershipsService,
			{} as AccessScopeService,
		);
	});

	it.each([
		[
			'studentId',
			'STUDENT_NOT_FOUND',
			() => studentsRepository.findStudentById.mockResolvedValue(null),
		],
		[
			'sectionId',
			'SECTION_NOT_FOUND',
			() => staffRepository.findSectionById.mockResolvedValue(null),
		],
		[
			'academicYearId',
			'ACADEMIC_YEAR_NOT_FOUND',
			() => gradebookRepository.findAcademicYearInTenant.mockResolvedValue(false),
		],
		[
			'subjectId',
			'SUBJECT_NOT_FOUND',
			() => staffRepository.findSubjectById.mockResolvedValue(null),
		],
	])('rejects a %s that is not in the tenant', async (_field, code, makeMissing) => {
		makeMissing();

		await expect(service.addManualEntry('user-1', 'tenant-1', validInput)).rejects.toMatchObject({
			response: { code },
		});
		expect(gradebookRepository.upsertEntry).not.toHaveBeenCalled();
	});

	it('checks every reference against the current tenant', async () => {
		await service.addManualEntry('user-1', 'tenant-1', validInput);

		expect(studentsRepository.findStudentById).toHaveBeenCalledWith(
			'tenant-1',
			validInput.studentId,
		);
		expect(staffRepository.findSectionById).toHaveBeenCalledWith('tenant-1', validInput.sectionId);
		expect(gradebookRepository.findAcademicYearInTenant).toHaveBeenCalledWith(
			'tenant-1',
			validInput.academicYearId,
		);
		expect(staffRepository.findSubjectById).toHaveBeenCalledWith('tenant-1', validInput.subjectId);
		expect(gradebookRepository.upsertEntry).toHaveBeenCalledWith(
			expect.objectContaining({
				tenantId: 'tenant-1',
				studentId: validInput.studentId,
				sectionId: validInput.sectionId,
				academicYearId: validInput.academicYearId,
				subjectId: validInput.subjectId,
			}),
		);
	});
});
