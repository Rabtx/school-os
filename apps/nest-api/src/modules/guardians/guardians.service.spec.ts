import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import type { CreateGuardianInput, LinkStudentGuardianInput } from './guardians.dto';
import { GuardiansRepository } from './guardians.repository';
import { GuardiansService } from './guardians.service';

describe('GuardiansService tenant references', () => {
	let service: GuardiansService;
	let guardiansRepository: {
		hasMembershipInTenant: ReturnType<typeof vi.fn>;
		hasStudentInTenant: ReturnType<typeof vi.fn>;
		createGuardian: ReturnType<typeof vi.fn>;
		updateGuardian: ReturnType<typeof vi.fn>;
		findGuardianById: ReturnType<typeof vi.fn>;
		linkStudentGuardian: ReturnType<typeof vi.fn>;
	};
	let membershipAccess: { requirePermission: ReturnType<typeof vi.fn> };

	beforeEach(() => {
		guardiansRepository = {
			hasMembershipInTenant: vi.fn().mockResolvedValue(true),
			hasStudentInTenant: vi.fn().mockResolvedValue(true),
			createGuardian: vi.fn(),
			updateGuardian: vi.fn(),
			findGuardianById: vi.fn(),
			linkStudentGuardian: vi.fn(),
		};
		membershipAccess = { requirePermission: vi.fn().mockResolvedValue({ id: 'membership-1' }) };
		service = new GuardiansService(
			guardiansRepository as unknown as GuardiansRepository,
			membershipAccess as unknown as MembershipsService,
			{} as AccessScopeService,
		);
	});

	it('rejects a guardian membership from another tenant', async () => {
		guardiansRepository.hasMembershipInTenant.mockResolvedValue(false);
		const input: CreateGuardianInput = {
			firstName: 'Amina',
			lastName: 'Khan',
			membershipId: 'membership-other-tenant',
		};

		await expect(service.createGuardian('user-1', 'tenant-1', input)).rejects.toMatchObject({
			response: { code: 'MEMBERSHIP_NOT_FOUND' },
		});
		expect(guardiansRepository.hasMembershipInTenant).toHaveBeenCalledWith(
			'tenant-1',
			'membership-other-tenant',
		);
		expect(guardiansRepository.createGuardian).not.toHaveBeenCalled();
	});

	it('rejects an update that links a membership from another tenant', async () => {
		guardiansRepository.hasMembershipInTenant.mockResolvedValue(false);

		await expect(
			service.updateGuardian('user-1', 'tenant-1', 'guardian-1', {
				membershipId: 'membership-other-tenant',
			}),
		).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
		expect(guardiansRepository.updateGuardian).not.toHaveBeenCalled();
	});

	it('rejects a student from another tenant before linking a guardian', async () => {
		guardiansRepository.hasStudentInTenant.mockResolvedValue(false);
		const input: LinkStudentGuardianInput = {
			guardianId: 'guardian-1',
			relationship: 'guardian',
		};

		await expect(
			service.linkStudentGuardian('user-1', 'tenant-1', 'student-other-tenant', input),
		).rejects.toBeInstanceOf(NotFoundException);
		expect(guardiansRepository.hasStudentInTenant).toHaveBeenCalledWith(
			'tenant-1',
			'student-other-tenant',
		);
		expect(guardiansRepository.findGuardianById).not.toHaveBeenCalled();
		expect(guardiansRepository.linkStudentGuardian).not.toHaveBeenCalled();
	});

	it('rejects a nested guardian membership from another tenant', async () => {
		guardiansRepository.hasMembershipInTenant.mockResolvedValue(false);
		const input: LinkStudentGuardianInput = {
			guardian: {
				firstName: 'Amina',
				lastName: 'Khan',
				membershipId: 'membership-other-tenant',
			},
			relationship: 'mother',
		};

		await expect(
			service.linkStudentGuardian('user-1', 'tenant-1', 'student-1', input),
		).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
		expect(guardiansRepository.createGuardian).not.toHaveBeenCalled();
		expect(guardiansRepository.linkStudentGuardian).not.toHaveBeenCalled();
	});
});
