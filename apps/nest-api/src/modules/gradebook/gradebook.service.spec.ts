import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createMockPermissionsService } from '@/modules/authorization/testing/mock-permissions.service';
import type { MembershipRecord } from '@/database/schema';
import { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { StaffRepository } from '@/modules/staff/staff.repository';
import { StudentsRepository } from '@/modules/students/students.repository';
import { GradebookRepository } from './gradebook.repository';
import { GradebookService } from './gradebook.service';

const TABLE_NAME = Symbol.for('drizzle:Name');

const membership = {
	id: 'membership-1',
	tenantId: 'tenant-1',
	userId: 'user-1',
	role: 'owner',
	status: 'active',
} as unknown as MembershipRecord;

const input = {
	studentId: 'student-1',
	sectionId: 'section-1',
	academicYearId: 'year-1',
	term: 'term1' as const,
	subjectId: 'subject-1',
	totalMarks: 100,
	obtainedMarks: 80,
	source: 'manual' as const,
};

describe('GradebookService.addManualEntry', () => {
	let service: GradebookService;
	let upsertEntry: ReturnType<typeof vi.fn>;
	let findStudentById: ReturnType<typeof vi.fn>;
	/** rows returned per drizzle table name for `select...limit(1)` checks */
	let rowsByTable: Record<string, Array<{ id: string }>>;

	beforeEach(() => {
		upsertEntry = vi.fn().mockResolvedValue({ id: 'entry-1' });
		findStudentById = vi.fn().mockResolvedValue({ id: 'student-1', tenantId: 'tenant-1' });
		rowsByTable = {
			sections: [{ id: 'section-1' }],
			subjects: [{ id: 'subject-1' }],
			academic_years: [{ id: 'year-1' }],
		};

		const database = {
			db: {
				select: vi.fn().mockImplementation(() => ({
					from: vi.fn().mockImplementation((table: Record<symbol, string>) => ({
						where: vi.fn().mockImplementation(() => ({
							limit: vi.fn().mockImplementation(async () => rowsByTable[table[TABLE_NAME]] ?? []),
						})),
					})),
				})),
			},
		};

		const membershipAccess = new MembershipsService(
			{
				findActiveByTenantAndUser: vi.fn().mockResolvedValue(membership),
			} as never,
			createMockPermissionsService(),
		);
		membershipAccess.listRoleCodes = vi.fn().mockResolvedValue(['owner']);

		service = new GradebookService(
			database as never,
			{ upsertEntry } as unknown as GradebookRepository,
			{} as StaffRepository,
			{ findStudentById } as unknown as StudentsRepository,
			membershipAccess,
			{} as AccessScopeService,
		);
	});

	it('inserts when every reference belongs to the tenant', async () => {
		await service.addManualEntry('user-1', 'tenant-1', input);
		expect(upsertEntry).toHaveBeenCalledTimes(1);
	});

	it('rejects a student that does not belong to the tenant', async () => {
		findStudentById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toMatchObject({
			response: { code: 'STUDENT_NOT_FOUND' },
		});
		expect(upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a section that does not belong to the tenant', async () => {
		rowsByTable.sections = [];
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toMatchObject({
			response: { code: 'SECTION_NOT_FOUND' },
		});
		expect(upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a subject that does not belong to the tenant', async () => {
		rowsByTable.subjects = [];
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toMatchObject({
			response: { code: 'SUBJECT_NOT_FOUND' },
		});
		expect(upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects an academic year that does not belong to the tenant', async () => {
		rowsByTable.academic_years = [];
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toMatchObject({
			response: { code: 'ACADEMIC_YEAR_NOT_FOUND' },
		});
		expect(upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects with NotFoundException for cross-tenant references', async () => {
		rowsByTable.subjects = [];
		await expect(service.addManualEntry('user-1', 'tenant-1', input)).rejects.toBeInstanceOf(
			NotFoundException,
		);
	});
});
