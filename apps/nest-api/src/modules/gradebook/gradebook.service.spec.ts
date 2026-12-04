import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MembershipRecord } from '@/database/schema';

import type { AddGradebookEntryInput } from './gradebook.dto';
import { GradebookService } from './gradebook.service';

const TENANT = 'tenant-1';
const SECTION = '11111111-1111-1111-1111-111111111111';
const STUDENT = '22222222-2222-2222-2222-222222222222';
const SUBJECT = '33333333-3333-3333-3333-333333333333';
const YEAR = '44444444-4444-4444-4444-444444444444';

function membership(role: MembershipRecord['role'] = 'teacher'): MembershipRecord {
	return {
		id: 'membership-1',
		tenantId: TENANT,
		userId: 'user-1',
		campusId: null,
		role,
		status: 'active',
		createdAt: new Date(),
		updatedAt: new Date(),
	};
}

function input(overrides: Partial<AddGradebookEntryInput> = {}): AddGradebookEntryInput {
	return {
		studentId: STUDENT,
		sectionId: SECTION,
		academicYearId: YEAR,
		term: 'term1',
		subjectId: SUBJECT,
		totalMarks: 100,
		obtainedMarks: 90,
		source: 'manual',
		...overrides,
	};
}

describe('GradebookService.addManualEntry in-tenant reference verification', () => {
	let database: { db: { select: ReturnType<typeof vi.fn> } };
	let gradebook: { upsertEntry: ReturnType<typeof vi.fn> };
	let staff: { listSubjectAssignments: ReturnType<typeof vi.fn> };
	let students: { findStudentById: ReturnType<typeof vi.fn> };
	let membershipAccess: {
		requirePermission: ReturnType<typeof vi.fn>;
		listRoleCodes: ReturnType<typeof vi.fn>;
	};
	let accessScope: { requireStudentAccess: ReturnType<typeof vi.fn> };
	let service: GradebookService;
	// What `requireTenantRow` sees for sections/subjects/academicYears.
	let tenantRows: Array<{ id: string }>;

	beforeEach(() => {
		tenantRows = [{ id: 'ok' }];
		database = {
			db: {
				select: vi.fn(() => ({
					from: vi.fn(() => ({
						where: vi.fn(() => ({
							limit: vi.fn(async () => tenantRows),
						})),
					})),
				})),
			},
		};
		gradebook = { upsertEntry: vi.fn(async () => ({ id: 'entry-1' })) };
		staff = { listSubjectAssignments: vi.fn(async () => [{ assignment: { sectionId: SECTION } }]) };
		students = { findStudentById: vi.fn(async () => ({ id: STUDENT })) };
		membershipAccess = {
			requirePermission: vi.fn(async () => membership()),
			listRoleCodes: vi.fn(async () => ['teacher']),
		};
		accessScope = { requireStudentAccess: vi.fn(async () => undefined) };
		service = new GradebookService(
			database as never,
			gradebook as never,
			staff as never,
			students as never,
			membershipAccess as never,
			accessScope as never,
		);
	});

	it('inserts when every referenced row is in-tenant', async () => {
		await service.addManualEntry('user-1', TENANT, input());
		expect(students.findStudentById).toHaveBeenCalledWith(TENANT, STUDENT);
		expect(gradebook.upsertEntry).toHaveBeenCalledOnce();
		expect(gradebook.upsertEntry.mock.calls[0]?.[0]).toMatchObject({ tenantId: TENANT });
	});

	it('rejects a student that is not in this tenant', async () => {
		students.findStudentById.mockResolvedValue(null);
		await expect(service.addManualEntry('user-1', TENANT, input())).rejects.toBeInstanceOf(
			NotFoundException,
		);
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a section/subject/academic-year reference that is not in this tenant', async () => {
		tenantRows = []; // in-tenant lookup finds nothing
		await expect(service.addManualEntry('user-1', TENANT, input())).rejects.toBeInstanceOf(
			NotFoundException,
		);
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('still verifies in-tenant references when management roles skip section access', async () => {
		membershipAccess.listRoleCodes.mockResolvedValue(['owner']);
		membershipAccess.requirePermission.mockResolvedValue(membership('owner'));
		tenantRows = [];
		await expect(
			service.addManualEntry('user-1', TENANT, input({ sectionId: SECTION })),
		).rejects.toBeInstanceOf(NotFoundException);
		expect(staff.listSubjectAssignments).not.toHaveBeenCalled(); // skipped for management
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});
});
