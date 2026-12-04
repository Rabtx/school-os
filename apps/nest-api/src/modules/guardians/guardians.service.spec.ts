import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MembershipRecord } from '@/database/schema';

import { GuardiansService } from './guardians.service';

const TENANT = 'tenant-1';
const MEMBERSHIP = '11111111-1111-1111-1111-111111111111';

function membership(overrides: Partial<MembershipRecord> = {}): MembershipRecord {
	return {
		id: MEMBERSHIP,
		tenantId: TENANT,
		userId: 'user-1',
		campusId: null,
		role: 'parent',
		status: 'active',
		createdAt: new Date(),
		updatedAt: new Date(),
		...overrides,
	};
}

function guardianRow(overrides: Record<string, unknown> = {}) {
	return {
		id: 'guardian-1',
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
		deletedAt: null,
		createdAt: new Date(),
		updatedAt: new Date(),
		...overrides,
	};
}

describe('GuardiansService membership reference integrity', () => {
	let guardiansRepo: {
		createGuardian: ReturnType<typeof vi.fn>;
		updateGuardian: ReturnType<typeof vi.fn>;
		findGuardianById: ReturnType<typeof vi.fn>;
		linkStudentGuardian: ReturnType<typeof vi.fn>;
	};
	let membershipAccess: { requirePermission: ReturnType<typeof vi.fn> };
	let membershipsRepo: { findById: ReturnType<typeof vi.fn> };
	let service: GuardiansService;

	beforeEach(() => {
		guardiansRepo = {
			createGuardian: vi.fn(async (input: Record<string, unknown>) => guardianRow(input)),
			updateGuardian: vi.fn(async () => guardianRow()),
			findGuardianById: vi.fn(async () => guardianRow()),
			linkStudentGuardian: vi.fn(async () => ({
				id: 'link-1',
				studentId: 'student-1',
				guardianId: 'guardian-1',
				relationship: 'guardian',
				isPrimary: false,
				canPickup: true,
				receivesNotifications: true,
			})),
		};
		membershipAccess = { requirePermission: vi.fn(async () => membership()) };
		membershipsRepo = { findById: vi.fn(async () => membership()) };
		service = new GuardiansService(
			guardiansRepo as never,
			membershipAccess as never,
			{} as never,
			membershipsRepo as never,
		);
	});

	it('createGuardian rejects a membershipId that is not in this tenant', async () => {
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

	it('createGuardian accepts a membershipId in this tenant', async () => {
		await service.createGuardian('user-1', TENANT, {
			firstName: 'Ada',
			lastName: 'Lovelace',
			membershipId: MEMBERSHIP,
		});
		expect(membershipsRepo.findById).toHaveBeenCalledWith(TENANT, MEMBERSHIP);
		expect(guardiansRepo.createGuardian).toHaveBeenCalledOnce();
	});

	it('createGuardian skips membership lookup when membershipId is absent', async () => {
		await service.createGuardian('user-1', TENANT, { firstName: 'Ada', lastName: 'Lovelace' });
		expect(membershipsRepo.findById).not.toHaveBeenCalled();
		expect(guardiansRepo.createGuardian).toHaveBeenCalledOnce();
	});

	it('updateGuardian rejects a membershipId from another tenant', async () => {
		// findById is tenant-scoped; a membership in another tenant resolves to null.
		membershipsRepo.findById.mockResolvedValue(null);
		await expect(
			service.updateGuardian('user-1', TENANT, 'guardian-1', { membershipId: MEMBERSHIP }),
		).rejects.toBeInstanceOf(BadRequestException);
		expect(membershipsRepo.findById).toHaveBeenCalledWith(TENANT, MEMBERSHIP);
		expect(guardiansRepo.updateGuardian).not.toHaveBeenCalled();
	});

	it('updateGuardian skips membership lookup when membershipId is not provided', async () => {
		await service.updateGuardian('user-1', TENANT, 'guardian-1', { firstName: 'Ada' });
		expect(membershipsRepo.findById).not.toHaveBeenCalled();
		expect(guardiansRepo.updateGuardian).toHaveBeenCalledOnce();
	});
});
