import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { DatabaseService } from '@/database/database.service';
import type { AcademicRepository } from '@/modules/academic/academic.repository';
import type { MembershipsService } from '@/modules/memberships/memberships.service';
import type { StaffRepository } from '@/modules/staff/staff.repository';
import type { StudentsRepository } from '@/modules/students/students.repository';
import type { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import type { AddGradebookEntryInput } from './gradebook.dto';
import type { GradebookRepository } from './gradebook.repository';
import { GradebookService } from './gradebook.service';

describe('GradebookService addManualEntry tenant reference checks', () => {
	let service: GradebookService;
	let gradebook: { upsertEntry: ReturnType<typeof vi.fn> };
	let staff: {
		findSectionById: ReturnType<typeof vi.fn>;
		findSubjectById: ReturnType<typeof vi.fn>;
	};
	let students: { findStudentById: ReturnType<typeof vi.fn> };
	let academic: { findAcademicYearById: ReturnType<typeof vi.fn> };

	const input: AddGradebookEntryInput = {
		studentId: 'student-1',
		sectionId: 'section-1',
		academicYearId: 'year-1',
		term: 'term1',
		subjectId: 'subject-1',
		totalMarks: 100,
		obtainedMarks: 80,
	};

	beforeEach(() => {
		gradebook = { upsertEntry: vi.fn(async () => ({})) };
		staff = {
			findSectionById: vi.fn(async () => ({ id: 'section-1' })),
			findSubjectById: vi.fn(async () => ({ id: 'subject-1' })),
		};
		students = { findStudentById: vi.fn(async () => ({ id: 'student-1' })) };
		academic = { findAcademicYearById: vi.fn(async () => ({ id: 'year-1' })) };
		const membershipAccess = {
			requirePermission: vi.fn(async () => ({ id: 'membership-1', role: 'admin' })),
			listRoleCodes: vi.fn(async () => ['admin']),
		} as unknown as MembershipsService;
		service = new GradebookService(
			{} as DatabaseService,
			gradebook as unknown as GradebookRepository,
			staff as unknown as StaffRepository,
			students as unknown as StudentsRepository,
			membershipAccess,
			{} as AccessScopeService,
			academic as unknown as AcademicRepository,
		);
	});

	it('rejects a student that is not in this tenant', async () => {
		students.findStudentById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toThrow(
			NotFoundException,
		);
		expect(students.findStudentById).toHaveBeenCalledWith('tenant-1', 'student-1');
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a section that is not in this tenant', async () => {
		staff.findSectionById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toThrow(
			NotFoundException,
		);
		expect(staff.findSectionById).toHaveBeenCalledWith('tenant-1', 'section-1');
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects an academic year that is not in this tenant', async () => {
		academic.findAcademicYearById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toThrow(
			NotFoundException,
		);
		expect(academic.findAcademicYearById).toHaveBeenCalledWith('tenant-1', 'year-1');
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a subject that is not in this tenant', async () => {
		staff.findSubjectById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toThrow(
			NotFoundException,
		);
		expect(staff.findSubjectById).toHaveBeenCalledWith('tenant-1', 'subject-1');
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('upserts when every reference is in this tenant', async () => {
		await service.addManualEntry('user-1', 'tenant-1', input);
		expect(gradebook.upsertEntry).toHaveBeenCalledWith(
			expect.objectContaining({
				tenantId: 'tenant-1',
				studentId: 'student-1',
				sectionId: 'section-1',
				academicYearId: 'year-1',
				subjectId: 'subject-1',
			}),
		);
	});
});
