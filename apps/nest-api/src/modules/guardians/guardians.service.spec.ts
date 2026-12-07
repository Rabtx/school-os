import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MembershipRecord } from '@/database/schema';

import { GuardiansService } from './guardians.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const MEMBERSHIP = '22222222-2222-2222-2222-222222222222';
const STUDENT = '33333333-3333-3333-3333-333333333333';
const GUARDIAN = '44444444-4444-4444-4444-444444444444';

function membership(overrides: Partial<MembershipRecord> = {}): MembershipRecord {
	return {
		id: 'membership-1',
		tenantId: TENANT,
		userId: 'user-1',
		campusId: null,
		role: 'owner',
		status: 'active',
		createdAt: new Date(),
		updatedAt: new Date(),
		...overrides,
	} as MembershipRecord;
}

function guardianRow(overrides: Record<string, unknown> = {}) {
	return {
		id: GUARDIAN,
		tenantId: TENANT,
		membershipId: null,
		firstName: 'Ada',
		lastName: 'Lovelace',
		email: null,
		phone: null,
		alternatePhone: null,
		addressLine1: null,
		addressLine2: null,
		city: null,
		state: null,
		postalCode: null,
		country: null,
		occupation: null,
		preferredChannel: 'phone',
		preferredLanguage: 'en',
		deletedAt: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		...overrides,
	};
}

function studentGuardianLink() {
	return {
		id: 'link-1',
		studentId: STUDENT,
		guardianId: GUARDIAN,
		relationship: 'guardian',
		isPrimary: false,
		canPickup: true,
		receivesNotifications: true,
	};
}

describe('GuardiansService in-tenant reference checks', () => {
	let guardiansRepo: {
		createGuardian: ReturnType<typeof vi.fn>;
		updateGuardian: ReturnType<typeof vi.fn>;
		findGuardianById: ReturnType<typeof vi.fn>;
		findStudentInTenant: ReturnType<typeof vi.fn>;
		linkStudentGuardian: ReturnType<typeof vi.fn>;
	};
	let membershipAccess: { requirePermission: ReturnType<typeof vi.fn> };
	let membershipsRepo: { findById: ReturnType<typeof vi.fn> };
	let requireStudentAccess: ReturnType<typeof vi.fn>;
	let service: GuardiansService;

	beforeEach(() => {
		guardiansRepo = {
			createGuardian: vi.fn(async (input: Record<string, unknown>) => guardianRow(input)),
			updateGuardian: vi.fn(async () => guardianRow()),
			findGuardianById: vi.fn(async () => guardianRow()),
			findStudentInTenant: vi.fn(async () => ({ id: STUDENT })),
			linkStudentGuardian: vi.fn(async () => studentGuardianLink()),
		};
		membershipAccess = { requirePermission: vi.fn(async () => membership()) };
		membershipsRepo = { findById: vi.fn(async () => membership({ id: MEMBERSHIP })) };
		requireStudentAccess = vi.fn(async () => undefined);
		service = new GuardiansService(
			guardiansRepo as never,
			membershipAccess as never,
			{ requireStudentAccess } as never,
			membershipsRepo as never,
		);
	});

	describe('createGuardian', () => {
		it('rejects a membershipId that is not in this tenant', async () => {
			membershipsRepo.findById.mockResolvedValue(null);
			await expect(
				service.createGuardian('user-1', TENANT, {
					firstName: 'Ada',
					lastName: 'Lovelace',
					membershipId: MEMBERSHIP,
				}),
			).rejects.toBeInstanceOf(BadRequestException);
			expect(membershipsRepo.findById).toHaveBeenCalledWith(TENANT, MEMBERSHIP);
			expect(guardiansRepo.createGuardian).not.toHaveBeenCalled();
		});

		it('accepts a membershipId in this tenant', async () => {
			await service.createGuardian('user-1', TENANT, {
				firstName: 'Ada',
				lastName: 'Lovelace',
				membershipId: MEMBERSHIP,
			});
			expect(guardiansRepo.createGuardian).toHaveBeenCalledOnce();
		});

		it('skips membership lookup when membershipId is absent', async () => {
			await service.createGuardian('user-1', TENANT, { firstName: 'Ada', lastName: 'Lovelace' });
			expect(membershipsRepo.findById).not.toHaveBeenCalled();
			expect(guardiansRepo.createGuardian).toHaveBeenCalledOnce();
		});
	});

	describe('updateGuardian', () => {
		it('rejects a membershipId from another tenant', async () => {
			membershipsRepo.findById.mockResolvedValue(null);
			await expect(
				service.updateGuardian('user-1', TENANT, GUARDIAN, { membershipId: MEMBERSHIP }),
			).rejects.toBeInstanceOf(BadRequestException);
			expect(membershipsRepo.findById).toHaveBeenCalledWith(TENANT, MEMBERSHIP);
			expect(guardiansRepo.updateGuardian).not.toHaveBeenCalled();
		});

		it('skips membership lookup when membershipId is not provided', async () => {
			await service.updateGuardian('user-1', TENANT, GUARDIAN, { firstName: 'Ada' });
			expect(membershipsRepo.findById).not.toHaveBeenCalled();
			expect(guardiansRepo.updateGuardian).toHaveBeenCalledOnce();
		});
	});

	describe('linkStudentGuardian', () => {
		it('rejects a student that does not belong to this tenant', async () => {
			guardiansRepo.findStudentInTenant.mockResolvedValue(null);
			await expect(
				service.linkStudentGuardian('user-1', TENANT, STUDENT, {
					guardianId: GUARDIAN,
					relationship: 'guardian',
				}),
			).rejects.toMatchObject({ response: { code: 'STUDENT_NOT_FOUND' } });
			expect(guardiansRepo.findStudentInTenant).toHaveBeenCalledWith(TENANT, STUDENT);
			expect(guardiansRepo.linkStudentGuardian).not.toHaveBeenCalled();
		});

		it('rejects when the caller cannot access the student', async () => {
			requireStudentAccess.mockRejectedValue(
				new NotFoundException({ code: 'STUDENT_NOT_FOUND', message: 'Student not found' }),
			);
			await expect(
				service.linkStudentGuardian('user-1', TENANT, STUDENT, {
					guardianId: GUARDIAN,
					relationship: 'guardian',
				}),
			).rejects.toMatchObject({ response: { code: 'STUDENT_NOT_FOUND' } });
			expect(guardiansRepo.linkStudentGuardian).not.toHaveBeenCalled();
		});

		it('rejects an inline guardian whose membershipId is not in this tenant', async () => {
			membershipsRepo.findById.mockResolvedValue(null);
			await expect(
				service.linkStudentGuardian('user-1', TENANT, STUDENT, {
					guardian: { firstName: 'Ada', lastName: 'Lovelace', membershipId: MEMBERSHIP },
					relationship: 'guardian',
				}),
			).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
			expect(guardiansRepo.createGuardian).not.toHaveBeenCalled();
			expect(guardiansRepo.linkStudentGuardian).not.toHaveBeenCalled();
		});

		it('links when student, caller access, and guardian are in tenant', async () => {
			await service.linkStudentGuardian('user-1', TENANT, STUDENT, {
				guardianId: GUARDIAN,
				relationship: 'guardian',
			});
			expect(requireStudentAccess).toHaveBeenCalled();
			expect(guardiansRepo.linkStudentGuardian).toHaveBeenCalledOnce();
		});
	});
});
