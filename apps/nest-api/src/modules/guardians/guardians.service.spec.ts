import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MembershipRecord } from '@/database/schema';
import { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import { createMockPermissionsService } from '@/modules/authorization/testing/mock-permissions.service';
import { MembershipsRepository } from '@/modules/memberships/memberships.repository';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { GuardiansRepository } from './guardians.repository';
import { GuardiansService } from './guardians.service';

const tenantId = '11111111-1111-4111-8111-111111111111';
const membershipId = '22222222-2222-4222-8222-222222222222';
const studentId = '33333333-3333-4333-8333-333333333333';

const activeMembership = {
	id: 'membership-1',
	tenantId,
	userId: 'user-1',
	role: 'owner',
	status: 'active',
} as unknown as MembershipRecord;

const guardianInput = {
	firstName: 'Ada',
	lastName: 'Lovelace',
};

describe('GuardiansService cross-tenant reference checks', () => {
	let service: GuardiansService;
	let guardians: {
		createGuardian: ReturnType<typeof vi.fn>;
		updateGuardian: ReturnType<typeof vi.fn>;
		findGuardianById: ReturnType<typeof vi.fn>;
		findStudentInTenant: ReturnType<typeof vi.fn>;
		linkStudentGuardian: ReturnType<typeof vi.fn>;
	};
	let memberships: { findById: ReturnType<typeof vi.fn> };
	let requireStudentAccess: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		guardians = {
			createGuardian: vi.fn().mockResolvedValue({ id: 'guardian-1', ...guardianInput }),
			updateGuardian: vi.fn().mockResolvedValue({ id: 'guardian-1', ...guardianInput }),
			findGuardianById: vi.fn().mockResolvedValue({ id: 'guardian-1', tenantId }),
			findStudentInTenant: vi.fn().mockResolvedValue({ id: studentId }),
			linkStudentGuardian: vi.fn().mockResolvedValue({
				id: 'link-1',
				studentId,
				guardianId: 'guardian-1',
				relationship: 'mother',
				isPrimary: false,
				canPickup: true,
				receivesNotifications: true,
			}),
		};
		memberships = { findById: vi.fn().mockResolvedValue({ id: membershipId, tenantId }) };

		const membershipAccess = new MembershipsService(
			{ findActiveByTenantAndUser: vi.fn().mockResolvedValue(activeMembership) } as never,
			createMockPermissionsService(),
		);
		membershipAccess.listRoleCodes = vi.fn().mockResolvedValue(['owner']);

		requireStudentAccess = vi.fn().mockResolvedValue(undefined);

		service = new GuardiansService(
			guardians as unknown as GuardiansRepository,
			membershipAccess,
			{ requireStudentAccess } as unknown as AccessScopeService,
			memberships as unknown as MembershipsRepository,
		);
	});

	describe('createGuardian', () => {
		it('rejects a membershipId that is not in this tenant', async () => {
			memberships.findById.mockResolvedValue(null);
			await expect(
				service.createGuardian('user-1', tenantId, { ...guardianInput, membershipId }),
			).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
			expect(memberships.findById).toHaveBeenCalledWith(tenantId, membershipId);
			expect(guardians.createGuardian).not.toHaveBeenCalled();
		});

		it('accepts a membershipId in this tenant', async () => {
			await service.createGuardian('user-1', tenantId, { ...guardianInput, membershipId });
			expect(guardians.createGuardian).toHaveBeenCalledTimes(1);
		});

		it('allows no membershipId', async () => {
			await service.createGuardian('user-1', tenantId, guardianInput);
			expect(memberships.findById).not.toHaveBeenCalled();
			expect(guardians.createGuardian).toHaveBeenCalledTimes(1);
		});
	});

	describe('updateGuardian', () => {
		it('rejects a membershipId that is not in this tenant', async () => {
			memberships.findById.mockResolvedValue(null);
			await expect(
				service.updateGuardian('user-1', tenantId, 'guardian-1', { membershipId }),
			).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
			expect(guardians.updateGuardian).not.toHaveBeenCalled();
		});

		it('rejects with NotFoundException', async () => {
			memberships.findById.mockResolvedValue(null);
			await expect(
				service.updateGuardian('user-1', tenantId, 'guardian-1', { membershipId }),
			).rejects.toBeInstanceOf(NotFoundException);
		});

		it('does not check membership when membershipId is not provided', async () => {
			await service.updateGuardian('user-1', tenantId, 'guardian-1', { firstName: 'Grace' });
			expect(memberships.findById).not.toHaveBeenCalled();
			expect(guardians.updateGuardian).toHaveBeenCalledTimes(1);
		});
	});

	describe('linkStudentGuardian', () => {
		it('rejects a student that does not belong to this tenant', async () => {
			guardians.findStudentInTenant.mockResolvedValue(null);
			await expect(
				service.linkStudentGuardian('user-1', tenantId, studentId, {
					guardianId: 'guardian-1',
					relationship: 'mother',
				}),
			).rejects.toMatchObject({ response: { code: 'STUDENT_NOT_FOUND' } });
			expect(guardians.findStudentInTenant).toHaveBeenCalledWith(tenantId, studentId);
			expect(guardians.linkStudentGuardian).not.toHaveBeenCalled();
		});

		it('rejects when the caller cannot access the student', async () => {
			requireStudentAccess.mockRejectedValue(
				new NotFoundException({ code: 'STUDENT_NOT_FOUND', message: 'Student not found' }),
			);
			await expect(
				service.linkStudentGuardian('user-1', tenantId, studentId, {
					guardianId: 'guardian-1',
					relationship: 'mother',
				}),
			).rejects.toMatchObject({ response: { code: 'STUDENT_NOT_FOUND' } });
			expect(guardians.linkStudentGuardian).not.toHaveBeenCalled();
		});

		it('rejects an inline guardian whose membershipId is not in this tenant', async () => {
			memberships.findById.mockResolvedValue(null);
			await expect(
				service.linkStudentGuardian('user-1', tenantId, studentId, {
					guardian: { ...guardianInput, membershipId },
					relationship: 'mother',
				}),
			).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
			expect(guardians.createGuardian).not.toHaveBeenCalled();
			expect(guardians.linkStudentGuardian).not.toHaveBeenCalled();
		});

		it('links when student, caller access, and guardian are in tenant', async () => {
			await service.linkStudentGuardian('user-1', tenantId, studentId, {
				guardianId: 'guardian-1',
				relationship: 'mother',
			});
			expect(requireStudentAccess).toHaveBeenCalledWith(tenantId, activeMembership, studentId);
			expect(guardians.linkStudentGuardian).toHaveBeenCalledTimes(1);
		});
	});
});
