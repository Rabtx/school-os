import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GuardianRecord } from '@/database/schema';
import type { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import type { MembershipsService } from '@/modules/memberships/memberships.service';
import type { LinkStudentGuardianInput } from './guardians.dto';
import type { GuardiansRepository } from './guardians.repository';
import { GuardiansService } from './guardians.service';

function guardian(overrides: Partial<GuardianRecord> = {}): GuardianRecord {
	return {
		id: 'guardian-1',
		tenantId: 'tenant-1',
		membershipId: null,
		firstName: 'Ada',
		lastName: 'Parent',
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

function linkInput(overrides: Partial<LinkStudentGuardianInput> = {}): LinkStudentGuardianInput {
	return { relationship: 'mother', ...overrides };
}

describe('GuardiansService tenant reference checks', () => {
	let service: GuardiansService;
	let repository: {
		createGuardian: ReturnType<typeof vi.fn>;
		updateGuardian: ReturnType<typeof vi.fn>;
		findGuardianById: ReturnType<typeof vi.fn>;
		hasMembershipInTenant: ReturnType<typeof vi.fn>;
		hasStudentInTenant: ReturnType<typeof vi.fn>;
		linkStudentGuardian: ReturnType<typeof vi.fn>;
	};

	beforeEach(() => {
		repository = {
			createGuardian: vi.fn(async () => guardian()),
			updateGuardian: vi.fn(async () => guardian()),
			findGuardianById: vi.fn(async () => guardian()),
			hasMembershipInTenant: vi.fn(async () => true),
			hasStudentInTenant: vi.fn(async () => true),
			linkStudentGuardian: vi.fn(async () => ({
				id: 'link-1',
				studentId: 'student-1',
				guardianId: 'guardian-1',
				relationship: 'mother',
				isPrimary: false,
				canPickup: true,
				receivesNotifications: true,
			})),
		};
		const membershipAccess = {
			requirePermission: vi.fn(async () => ({ id: 'membership-1', tenantId: 'tenant-1' })),
		} as unknown as MembershipsService;
		const accessScope = {} as AccessScopeService;
		service = new GuardiansService(
			repository as unknown as GuardiansRepository,
			membershipAccess,
			accessScope,
		);
	});

	it('rejects a guardian membershipId that is not in this tenant', async () => {
		repository.hasMembershipInTenant.mockResolvedValue(false);
		await expect(
			service.createGuardian('user-1', 'tenant-1', {
				firstName: 'Ada',
				lastName: 'Parent',
				membershipId: 'membership-other-tenant',
			}),
		).rejects.toThrow(NotFoundException);
		expect(repository.hasMembershipInTenant).toHaveBeenCalledWith(
			'tenant-1',
			'membership-other-tenant',
		);
		expect(repository.createGuardian).not.toHaveBeenCalled();
	});

	it('rejects an update that re-points membershipId to another tenant', async () => {
		repository.hasMembershipInTenant.mockResolvedValue(false);
		await expect(
			service.updateGuardian('user-1', 'tenant-1', 'guardian-1', {
				membershipId: 'membership-other-tenant',
			}),
		).rejects.toThrow(NotFoundException);
		expect(repository.updateGuardian).not.toHaveBeenCalled();
	});

	it('rejects linking a student from another tenant', async () => {
		repository.hasStudentInTenant.mockResolvedValue(false);
		await expect(
			service.linkStudentGuardian(
				'user-1',
				'tenant-1',
				'student-other-tenant',
				linkInput({ guardianId: 'guardian-1' }),
			),
		).rejects.toThrow(NotFoundException);
		expect(repository.hasStudentInTenant).toHaveBeenCalledWith('tenant-1', 'student-other-tenant');
		expect(repository.linkStudentGuardian).not.toHaveBeenCalled();
	});

	it('rejects a guardian from another tenant', async () => {
		repository.findGuardianById.mockResolvedValue(null);
		await expect(
			service.linkStudentGuardian(
				'user-1',
				'tenant-1',
				'student-1',
				linkInput({ guardianId: 'guardian-other-tenant' }),
			),
		).rejects.toThrow(NotFoundException);
		expect(repository.linkStudentGuardian).not.toHaveBeenCalled();
	});

	it('rejects a guardian membershipId that is not in this tenant', async () => {
		repository.findGuardianById.mockResolvedValue(
			guardian({ membershipId: 'membership-other-tenant' }),
		);
		repository.hasMembershipInTenant.mockResolvedValue(false);
		await expect(
			service.linkStudentGuardian(
				'user-1',
				'tenant-1',
				'student-1',
				linkInput({ guardianId: 'guardian-1' }),
			),
		).rejects.toThrow(NotFoundException);
		expect(repository.linkStudentGuardian).not.toHaveBeenCalled();
	});

	it('rejects a nested new guardian whose membershipId is not in this tenant', async () => {
		repository.hasMembershipInTenant.mockResolvedValue(false);
		await expect(
			service.linkStudentGuardian(
				'user-1',
				'tenant-1',
				'student-1',
				linkInput({
					guardian: { firstName: 'Ada', lastName: 'Parent', membershipId: 'membership-other' },
				}),
			),
		).rejects.toThrow(NotFoundException);
		expect(repository.createGuardian).not.toHaveBeenCalled();
		expect(repository.linkStudentGuardian).not.toHaveBeenCalled();
	});

	it('links when student, guardian and membership are all in this tenant', async () => {
		repository.findGuardianById.mockResolvedValue(guardian({ membershipId: 'membership-1' }));
		await service.linkStudentGuardian(
			'user-1',
			'tenant-1',
			'student-1',
			linkInput({ guardianId: 'guardian-1' }),
		);
		expect(repository.linkStudentGuardian).toHaveBeenCalledWith(
			expect.objectContaining({
				tenantId: 'tenant-1',
				studentId: 'student-1',
				guardianId: 'guardian-1',
			}),
		);
	});
});
