import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { GuardiansRepository } from './guardians.repository';
import { GuardiansService } from './guardians.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const STUDENT = '22222222-2222-2222-2222-222222222222';
const GUARDIAN = '33333333-3333-3333-3333-333333333333';
const MEMBERSHIP = '44444444-4444-4444-4444-444444444444';

function createService(overrides?: {
	guardians?: Partial<GuardiansRepository>;
	membershipExistsInTenant?: boolean;
}) {
	const guardians = {
		studentExistsInTenant: vi.fn(),
		findGuardianById: vi.fn(),
		linkStudentGuardian: vi.fn(),
		createGuardian: vi.fn(),
		updateGuardian: vi.fn(),
		...overrides?.guardians,
	} as unknown as GuardiansRepository;
	const membershipAccess = {
		requirePermission: vi.fn().mockResolvedValue({ id: MEMBERSHIP, role: 'admin' }),
		membershipExistsInTenant: vi
			.fn()
			.mockResolvedValue(overrides?.membershipExistsInTenant ?? true),
	};
	const accessScope = {};
	const service = new GuardiansService(guardians, membershipAccess as never, accessScope as never);
	return { service, guardians, membershipAccess };
}

describe('GuardiansService security', () => {
	let ctx: ReturnType<typeof createService>;

	beforeEach(() => {
		ctx = createService();
	});

	it('linkStudentGuardian rejects a student that is not in the tenant', async () => {
		(ctx.guardians.studentExistsInTenant as ReturnType<typeof vi.fn>).mockResolvedValue(null);
		await expect(
			ctx.service.linkStudentGuardian('user', TENANT, STUDENT, {
				guardianId: GUARDIAN,
				relationship: 'mother',
			}),
		).rejects.toBeInstanceOf(NotFoundException);
		expect(ctx.guardians.linkStudentGuardian).not.toHaveBeenCalled();
	});

	it('linkStudentGuardian links when student and guardian are in the tenant', async () => {
		(ctx.guardians.studentExistsInTenant as ReturnType<typeof vi.fn>).mockResolvedValue({
			id: STUDENT,
		});
		(ctx.guardians.findGuardianById as ReturnType<typeof vi.fn>).mockResolvedValue({
			id: GUARDIAN,
			firstName: 'A',
			lastName: 'B',
		});
		(ctx.guardians.linkStudentGuardian as ReturnType<typeof vi.fn>).mockResolvedValue({
			id: 'link',
			studentId: STUDENT,
			guardianId: GUARDIAN,
			relationship: 'mother',
			isPrimary: false,
			canPickup: true,
			receivesNotifications: true,
		});
		const res = await ctx.service.linkStudentGuardian('user', TENANT, STUDENT, {
			guardianId: GUARDIAN,
			relationship: 'mother',
		});
		expect(res.link.studentId).toBe(STUDENT);
		expect(ctx.guardians.linkStudentGuardian).toHaveBeenCalledWith(
			expect.objectContaining({ tenantId: TENANT, studentId: STUDENT, guardianId: GUARDIAN }),
		);
	});

	it('createGuardian rejects a membershipId from another tenant', async () => {
		const { service } = createService({ membershipExistsInTenant: false });
		await expect(
			service.createGuardian('user', TENANT, {
				firstName: 'A',
				lastName: 'B',
				membershipId: MEMBERSHIP,
			}),
		).rejects.toBeInstanceOf(BadRequestException);
	});

	it('updateGuardian rejects a membershipId from another tenant', async () => {
		const { service, guardians } = createService({ membershipExistsInTenant: false });
		await expect(
			service.updateGuardian('user', TENANT, GUARDIAN, { membershipId: MEMBERSHIP }),
		).rejects.toBeInstanceOf(BadRequestException);
		expect(guardians.updateGuardian).not.toHaveBeenCalled();
	});
});
