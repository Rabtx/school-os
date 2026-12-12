import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { GuardiansService } from './guardians.service';

function buildService(overrides?: {
	findStudentInTenant?: ReturnType<typeof vi.fn>;
	findGuardianById?: ReturnType<typeof vi.fn>;
	linkStudentGuardian?: ReturnType<typeof vi.fn>;
	createGuardian?: ReturnType<typeof vi.fn>;
	updateGuardian?: ReturnType<typeof vi.fn>;
	membershipExistsInTenant?: ReturnType<typeof vi.fn>;
}) {
	const guardians = {
		findStudentInTenant: overrides?.findStudentInTenant ?? vi.fn().mockResolvedValue(true),
		findGuardianById: overrides?.findGuardianById ?? vi.fn().mockResolvedValue({ id: 'g-1' }),
		createGuardian:
			overrides?.createGuardian ?? vi.fn().mockResolvedValue({ id: 'g-created', firstName: 'A' }),
		updateGuardian: overrides?.updateGuardian ?? vi.fn().mockResolvedValue({ id: 'g-1' }),
		linkStudentGuardian:
			overrides?.linkStudentGuardian ??
			vi.fn().mockResolvedValue({
				id: 'link-1',
				studentId: 's-1',
				guardianId: 'g-1',
				relationship: 'guardian',
				isPrimary: false,
				canPickup: true,
				receivesNotifications: true,
			}),
	};
	const membershipAccess = {
		requirePermission: vi.fn().mockResolvedValue({ id: 'm-1', tenantId: 't-1', role: 'principal' }),
		membershipExistsInTenant:
			overrides?.membershipExistsInTenant ?? vi.fn().mockResolvedValue(true),
	};
	const accessScope = {};
	const service = new GuardiansService(
		guardians as never,
		membershipAccess as never,
		accessScope as never,
	);
	return { service, guardians, membershipAccess };
}

describe('GuardiansService.linkStudentGuardian tenant isolation', () => {
	it('rejects a student that is not in this tenant and never links', async () => {
		const findStudentInTenant = vi.fn().mockResolvedValue(false);
		const linkStudentGuardian = vi.fn();
		const { service } = buildService({ findStudentInTenant, linkStudentGuardian });

		await expect(
			service.linkStudentGuardian('user-1', 't-1', 'cross-tenant-student', {
				guardianId: 'g-1',
				relationship: 'guardian',
			}),
		).rejects.toBeInstanceOf(NotFoundException);

		expect(findStudentInTenant).toHaveBeenCalledWith('t-1', 'cross-tenant-student');
		expect(linkStudentGuardian).not.toHaveBeenCalled();
	});

	it('links a student that belongs to this tenant', async () => {
		const findStudentInTenant = vi.fn().mockResolvedValue(true);
		const linkStudentGuardian = vi.fn().mockResolvedValue({
			id: 'link-1',
			studentId: 's-1',
			guardianId: 'g-1',
			relationship: 'guardian',
			isPrimary: false,
			canPickup: true,
			receivesNotifications: true,
		});
		const { service } = buildService({ findStudentInTenant, linkStudentGuardian });

		const result = await service.linkStudentGuardian('user-1', 't-1', 's-1', {
			guardianId: 'g-1',
			relationship: 'guardian',
		});

		expect(findStudentInTenant).toHaveBeenCalledWith('t-1', 's-1');
		expect(linkStudentGuardian).toHaveBeenCalledWith(
			expect.objectContaining({ tenantId: 't-1', studentId: 's-1', guardianId: 'g-1' }),
		);
		expect(result.link.studentId).toBe('s-1');
	});
});

describe('GuardiansService membership tenant isolation', () => {
	it('rejects createGuardian membershipId from another tenant', async () => {
		const membershipExistsInTenant = vi.fn().mockResolvedValue(false);
		const createGuardian = vi.fn();
		const { service } = buildService({ membershipExistsInTenant, createGuardian });

		await expect(
			service.createGuardian('user-1', 't-1', {
				firstName: 'A',
				lastName: 'B',
				membershipId: 'm-other',
			}),
		).rejects.toBeInstanceOf(BadRequestException);
		expect(membershipExistsInTenant).toHaveBeenCalledWith('t-1', 'm-other');
		expect(createGuardian).not.toHaveBeenCalled();
	});

	it('rejects updateGuardian membershipId from another tenant', async () => {
		const membershipExistsInTenant = vi.fn().mockResolvedValue(false);
		const updateGuardian = vi.fn();
		const { service } = buildService({ membershipExistsInTenant, updateGuardian });

		await expect(
			service.updateGuardian('user-1', 't-1', 'g-1', { membershipId: 'm-other' }),
		).rejects.toBeInstanceOf(BadRequestException);
		expect(membershipExistsInTenant).toHaveBeenCalledWith('t-1', 'm-other');
		expect(updateGuardian).not.toHaveBeenCalled();
	});
});
