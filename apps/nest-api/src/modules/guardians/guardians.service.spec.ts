import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import { createMockPermissionsService } from '@/modules/authorization/testing/mock-permissions.service';
import type { MembershipRecord } from '@/database/schema';
import { MembershipsRepository } from '@/modules/memberships/memberships.repository';
import { MembershipsService } from '@/modules/memberships/memberships.service';

import { GuardiansRepository } from './guardians.repository';
import { GuardiansService } from './guardians.service';

const tenantId = 'tenant-1';
const membership: MembershipRecord = {
	id: 'membership-1',
	tenantId,
	userId: 'user-1',
	role: 'admin',
	status: 'active',
} as MembershipRecord;

const guardianRow = {
	id: 'guardian-1',
	tenantId,
	membershipId: null,
	firstName: 'Amina',
	lastName: 'Khan',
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
	preferredChannel: 'phone' as const,
	preferredLanguage: 'en' as const,
	deletedAt: null,
	createdAt: new Date(),
	updatedAt: new Date(),
};

describe('GuardiansService cross-tenant references', () => {
	let service: GuardiansService;
	let guardiansRepository: {
		createGuardian: ReturnType<typeof vi.fn>;
		updateGuardian: ReturnType<typeof vi.fn>;
		findGuardianById: ReturnType<typeof vi.fn>;
		linkStudentGuardian: ReturnType<typeof vi.fn>;
		studentExistsInTenant: ReturnType<typeof vi.fn>;
	};
	let membershipsRepository: {
		findActiveByTenantAndUser: ReturnType<typeof vi.fn>;
		listRolesForMembership: ReturnType<typeof vi.fn>;
		findById: ReturnType<typeof vi.fn>;
	};

	beforeEach(() => {
		guardiansRepository = {
			createGuardian: vi.fn().mockResolvedValue(guardianRow),
			updateGuardian: vi.fn().mockResolvedValue(guardianRow),
			findGuardianById: vi.fn().mockResolvedValue(guardianRow),
			linkStudentGuardian: vi.fn().mockResolvedValue({ id: 'link-1' }),
			studentExistsInTenant: vi.fn().mockResolvedValue(true),
		};
		membershipsRepository = {
			findActiveByTenantAndUser: vi.fn().mockResolvedValue(membership),
			listRolesForMembership: vi.fn().mockResolvedValue([]),
			findById: vi.fn().mockResolvedValue(membership),
		};
		const membershipAccess = new MembershipsService(
			membershipsRepository as unknown as MembershipsRepository,
			createMockPermissionsService(),
		);
		service = new GuardiansService(
			guardiansRepository as unknown as GuardiansRepository,
			membershipAccess,
			{} as AccessScopeService,
		);
	});

	const baseGuardian = { firstName: 'Amina', lastName: 'Khan' };

	it('creates a guardian when membershipId is in-tenant', async () => {
		await service.createGuardian('user-1', tenantId, {
			...baseGuardian,
			membershipId: 'membership-1',
		});

		expect(membershipsRepository.findById).toHaveBeenCalledWith(tenantId, 'membership-1');
		expect(guardiansRepository.createGuardian).toHaveBeenCalledTimes(1);
	});

	it('rejects createGuardian when membershipId belongs to another tenant', async () => {
		membershipsRepository.findById.mockResolvedValue(null);

		await expect(
			service.createGuardian('user-1', tenantId, {
				...baseGuardian,
				membershipId: 'membership-other',
			}),
		).rejects.toBeInstanceOf(NotFoundException);
		expect(guardiansRepository.createGuardian).not.toHaveBeenCalled();
	});

	it('rejects updateGuardian when membershipId belongs to another tenant', async () => {
		membershipsRepository.findById.mockResolvedValue(null);

		await expect(
			service.updateGuardian('user-1', tenantId, 'guardian-1', {
				membershipId: 'membership-other',
			}),
		).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
		expect(guardiansRepository.updateGuardian).not.toHaveBeenCalled();
	});

	it('rejects linkStudentGuardian when the student belongs to another tenant', async () => {
		guardiansRepository.studentExistsInTenant.mockResolvedValue(false);

		await expect(
			service.linkStudentGuardian('user-1', tenantId, 'student-other', {
				relationship: 'guardian',
			}),
		).rejects.toMatchObject({ response: { code: 'STUDENT_NOT_FOUND' } });
		expect(guardiansRepository.linkStudentGuardian).not.toHaveBeenCalled();
		expect(guardiansRepository.createGuardian).not.toHaveBeenCalled();
	});

	it('rejects linkStudentGuardian when nested guardian membershipId belongs to another tenant', async () => {
		membershipsRepository.findById.mockResolvedValue(null);

		await expect(
			service.linkStudentGuardian('user-1', tenantId, 'student-1', {
				relationship: 'guardian',
				guardian: { ...baseGuardian, membershipId: 'membership-other' },
			}),
		).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
		expect(guardiansRepository.createGuardian).not.toHaveBeenCalled();
		expect(guardiansRepository.linkStudentGuardian).not.toHaveBeenCalled();
	});
});
