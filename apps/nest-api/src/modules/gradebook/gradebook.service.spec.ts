import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DatabaseService } from '@/database/database.service';
import type { MembershipRecord } from '@/database/schema';
import type { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import type { MembershipsService } from '@/modules/memberships/memberships.service';
import type { StaffRepository } from '@/modules/staff/staff.repository';
import type { StudentsRepository } from '@/modules/students/students.repository';

import type { AddGradebookEntryInput } from './gradebook.dto';
import type { GradebookRepository } from './gradebook.repository';
import { GradebookService } from './gradebook.service';

const tenantId = 'tenant-1';
const membership = { id: 'membership-1', tenantId, role: 'admin' } as MembershipRecord;

const validInput: AddGradebookEntryInput = {
	studentId: 'student-1',
	sectionId: 'section-1',
	academicYearId: 'year-1',
	term: 'term1',
	subjectId: 'subject-1',
	totalMarks: 100,
	obtainedMarks: 85,
};

describe('GradebookService.addManualEntry cross-tenant references', () => {
	let service: GradebookService;
	let gradebook: {
		findSectionInTenant: ReturnType<typeof vi.fn>;
		findSubjectInTenant: ReturnType<typeof vi.fn>;
		findAcademicYearInTenant: ReturnType<typeof vi.fn>;
		upsertEntry: ReturnType<typeof vi.fn>;
	};
	let students: { findStudentById: ReturnType<typeof vi.fn> };

	beforeEach(() => {
		gradebook = {
			findSectionInTenant: vi.fn().mockResolvedValue({ id: 'section-1' }),
			findSubjectInTenant: vi.fn().mockResolvedValue({ id: 'subject-1' }),
			findAcademicYearInTenant: vi.fn().mockResolvedValue({ id: 'year-1' }),
			upsertEntry: vi.fn().mockResolvedValue({ id: 'entry-1' }),
		};
		students = { findStudentById: vi.fn().mockResolvedValue({ id: 'student-1' }) };
		const membershipAccess = {
			requirePermission: vi.fn().mockResolvedValue(membership),
			listRoleCodes: vi.fn().mockResolvedValue(['admin']),
		};
		service = new GradebookService(
			{} as DatabaseService,
			gradebook as unknown as GradebookRepository,
			{} as StaffRepository,
			students as unknown as StudentsRepository,
			membershipAccess as unknown as MembershipsService,
			{} as AccessScopeService,
		);
	});

	it('writes the entry when every reference is in-tenant', async () => {
		await service.addManualEntry('user-1', tenantId, validInput);

		expect(students.findStudentById).toHaveBeenCalledWith(tenantId, 'student-1');
		expect(gradebook.findSectionInTenant).toHaveBeenCalledWith(tenantId, 'section-1');
		expect(gradebook.findAcademicYearInTenant).toHaveBeenCalledWith(tenantId, 'year-1');
		expect(gradebook.findSubjectInTenant).toHaveBeenCalledWith(tenantId, 'subject-1');
		expect(gradebook.upsertEntry).toHaveBeenCalledTimes(1);
	});

	it('rejects a student from another tenant', async () => {
		students.findStudentById.mockResolvedValue(null);

		await expect(service.addManualEntry('user-1', tenantId, validInput)).rejects.toMatchObject({
			response: { code: 'STUDENT_NOT_FOUND' },
		});
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a section from another tenant', async () => {
		gradebook.findSectionInTenant.mockResolvedValue(null);

		await expect(service.addManualEntry('user-1', tenantId, validInput)).rejects.toMatchObject({
			response: { code: 'SECTION_NOT_FOUND' },
		});
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects an academic year from another tenant', async () => {
		gradebook.findAcademicYearInTenant.mockResolvedValue(null);

		await expect(service.addManualEntry('user-1', tenantId, validInput)).rejects.toMatchObject({
			response: { code: 'ACADEMIC_YEAR_NOT_FOUND' },
		});
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a subject from another tenant', async () => {
		gradebook.findSubjectInTenant.mockResolvedValue(null);

		await expect(service.addManualEntry('user-1', tenantId, validInput)).rejects.toBeInstanceOf(
			NotFoundException,
		);
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});
});
