import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MembershipRecord } from '@/database/schema';
import { AccessScopeService } from '@/modules/access-scope/access-scope.service';
import { PermissionCodes } from '@/modules/authorization/permission-codes';
import { MembershipsRepository } from '@/modules/memberships/memberships.repository';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import type { CreateGuardianInput, LinkStudentGuardianInput } from './guardians.dto';
import { GuardiansRepository } from './guardians.repository';
import { GuardiansService } from './guardians.service';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_TENANT_MEMBERSHIP_ID = '22222222-2222-4222-8222-222222222222';
const MEMBERSHIP_ID = '33333333-3333-4333-8333-333333333333';
const STUDENT_ID = '44444444-4444-4444-8444-444444444444';
const GUARDIAN_ID = '55555555-5555-4555-8555-555555555555';

const callerMembership = { id: MEMBERSHIP_ID, tenantId: TENANT_ID, role: 'admin' };

const guardianRow = {
	id: GUARDIAN_ID,
	tenantId: TENANT_ID,
	membershipId: null,
	firstName: 'Ayesha',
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

const baseGuardianInput: CreateGuardianInput = {
	firstName: 'Ayesha',
	lastName: 'Khan',
};

describe('GuardiansService', () => {
	let service: GuardiansService;
	let guardians: {
		createGuardian: ReturnType<typeof vi.fn>;
		updateGuardian: ReturnType<typeof vi.fn>;
		findGuardianById: ReturnType<typeof vi.fn>;
		isStudentInTenant: ReturnType<typeof vi.fn>;
		linkStudentGuardian: ReturnType<typeof vi.fn>;
	};
	let membershipAccess: { requirePermission: ReturnType<typeof vi.fn> };
	let membershipRecords: { findById: ReturnType<typeof vi.fn> };
	let accessScope: { requireStudentAccess: ReturnType<typeof vi.fn> };

	beforeEach(() => {
		guardians = {
			createGuardian: vi.fn().mockResolvedValue(guardianRow),
			updateGuardian: vi.fn().mockResolvedValue(guardianRow),
			findGuardianById: vi.fn().mockResolvedValue(guardianRow),
			isStudentInTenant: vi.fn().mockResolvedValue(true),
			linkStudentGuardian: vi.fn().mockImplementation(async (input) => ({
				id: 'link-1',
				...input,
			})),
		};
		membershipAccess = {
			requirePermission: vi.fn().mockResolvedValue(callerMembership as MembershipRecord),
		};
		membershipRecords = { findById: vi.fn().mockResolvedValue(callerMembership) };
		accessScope = { requireStudentAccess: vi.fn().mockResolvedValue(undefined) };

		service = new GuardiansService(
			guardians as unknown as GuardiansRepository,
			membershipAccess as unknown as MembershipsService,
			membershipRecords as unknown as MembershipsRepository,
			accessScope as unknown as AccessScopeService,
		);
	});

	describe('membership references', () => {
		it('rejects createGuardian when membershipId is not in this tenant', async () => {
			membershipRecords.findById.mockResolvedValue(null);

			await expect(
				service.createGuardian('user-1', TENANT_ID, {
					...baseGuardianInput,
					membershipId: OTHER_TENANT_MEMBERSHIP_ID,
				}),
			).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
			expect(guardians.createGuardian).not.toHaveBeenCalled();
		});

		it('rejects createGuardian when membershipId belongs to another tenant', async () => {
			// findById is tenant-scoped; a foreign membership reads as not found.
			membershipRecords.findById.mockImplementation(
				async (_tenantId: string, _membershipId: string) => null,
			);

			await expect(
				service.createGuardian('user-1', TENANT_ID, {
					...baseGuardianInput,
					membershipId: OTHER_TENANT_MEMBERSHIP_ID,
				}),
			).rejects.toBeInstanceOf(NotFoundException);
		});

		it('accepts createGuardian when membershipId is in this tenant', async () => {
			await service.createGuardian('user-1', TENANT_ID, {
				...baseGuardianInput,
				membershipId: MEMBERSHIP_ID,
			});
			expect(membershipRecords.findById).toHaveBeenCalledWith(TENANT_ID, MEMBERSHIP_ID);
			expect(guardians.createGuardian).toHaveBeenCalledOnce();
		});

		it('checks permissions first', async () => {
			membershipAccess.requirePermission.mockRejectedValue(new Error('denied'));
			await expect(
				service.createGuardian('user-1', TENANT_ID, {
					...baseGuardianInput,
					membershipId: OTHER_TENANT_MEMBERSHIP_ID,
				}),
			).rejects.toThrow('denied');
			expect(membershipRecords.findById).not.toHaveBeenCalled();
		});

		it('uses guardians.write permission', async () => {
			await service.createGuardian('user-1', TENANT_ID, baseGuardianInput);
			expect(membershipAccess.requirePermission).toHaveBeenCalledWith(
				'user-1',
				TENANT_ID,
				PermissionCodes.GUARDIANS_WRITE,
			);
		});

		it('rejects updateGuardian when membershipId is not in this tenant', async () => {
			membershipRecords.findById.mockResolvedValue(null);

			await expect(
				service.updateGuardian('user-1', TENANT_ID, GUARDIAN_ID, {
					membershipId: OTHER_TENANT_MEMBERSHIP_ID,
				}),
			).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
			expect(guardians.updateGuardian).not.toHaveBeenCalled();
		});

		it('accepts updateGuardian when membershipId is in this tenant', async () => {
			await service.updateGuardian('user-1', TENANT_ID, GUARDIAN_ID, {
				membershipId: MEMBERSHIP_ID,
			});
			expect(membershipRecords.findById).toHaveBeenCalledWith(TENANT_ID, MEMBERSHIP_ID);
			expect(guardians.updateGuardian).toHaveBeenCalledOnce();
		});

		it('rejects linkStudentGuardian-created guardian when membershipId is not in this tenant', async () => {
			membershipRecords.findById.mockResolvedValue(null);

			const input: LinkStudentGuardianInput = {
				guardian: { ...baseGuardianInput, membershipId: OTHER_TENANT_MEMBERSHIP_ID },
				relationship: 'guardian',
			};
			await expect(
				service.linkStudentGuardian('user-1', TENANT_ID, STUDENT_ID, input),
			).rejects.toMatchObject({ response: { code: 'MEMBERSHIP_NOT_FOUND' } });
			expect(guardians.createGuardian).not.toHaveBeenCalled();
			expect(guardians.linkStudentGuardian).not.toHaveBeenCalled();
		});
	});

	describe('student references', () => {
		it('rejects linkStudentGuardian when studentId is not in this tenant', async () => {
			guardians.isStudentInTenant.mockResolvedValue(false);

			await expect(
				service.linkStudentGuardian('user-1', TENANT_ID, STUDENT_ID, {
					guardianId: GUARDIAN_ID,
					relationship: 'mother',
				}),
			).rejects.toMatchObject({ response: { code: 'STUDENT_NOT_FOUND' } });
			expect(guardians.findGuardianById).not.toHaveBeenCalled();
			expect(guardians.createGuardian).not.toHaveBeenCalled();
			expect(guardians.linkStudentGuardian).not.toHaveBeenCalled();
		});

		it('rejects linkStudentGuardian when studentId is not in this tenant, even with new guardian', async () => {
			guardians.isStudentInTenant.mockResolvedValue(false);

			await expect(
				service.linkStudentGuardian('user-1', TENANT_ID, STUDENT_ID, {
					guardian: baseGuardianInput,
					relationship: 'father',
				}),
			).rejects.toMatchObject({ response: { code: 'STUDENT_NOT_FOUND' } });
			expect(guardians.createGuardian).not.toHaveBeenCalled();
		});

		it('checks student and guardian are in this tenant for existing guardian links', async () => {
			await service.linkStudentGuardian('user-1', TENANT_ID, STUDENT_ID, {
				guardianId: GUARDIAN_ID,
				relationship: 'guardian',
			});
			expect(guardians.isStudentInTenant).toHaveBeenCalledWith(TENANT_ID, STUDENT_ID);
			expect(accessScope.requireStudentAccess).toHaveBeenCalledWith(
				TENANT_ID,
				callerMembership,
				STUDENT_ID,
			);
			expect(guardians.findGuardianById).toHaveBeenCalledWith(TENANT_ID, GUARDIAN_ID);
			expect(guardians.linkStudentGuardian).toHaveBeenCalledWith(
				expect.objectContaining({
					tenantId: TENANT_ID,
					studentId: STUDENT_ID,
					guardianId: GUARDIAN_ID,
				}),
			);
		});

		it('rejects when caller cannot access the student', async () => {
			accessScope.requireStudentAccess.mockRejectedValue(
				new NotFoundException({ code: 'STUDENT_NOT_FOUND', message: 'Student not found' }),
			);

			await expect(
				service.linkStudentGuardian('user-1', TENANT_ID, STUDENT_ID, {
					guardianId: GUARDIAN_ID,
					relationship: 'guardian',
				}),
			).rejects.toMatchObject({ response: { code: 'STUDENT_NOT_FOUND' } });
			expect(guardians.linkStudentGuardian).not.toHaveBeenCalled();
		});

		it('rejects existing guardian not in this tenant', async () => {
			guardians.findGuardianById.mockResolvedValue(null);

			await expect(
				service.linkStudentGuardian('user-1', TENANT_ID, STUDENT_ID, {
					guardianId: GUARDIAN_ID,
					relationship: 'guardian',
				}),
			).rejects.toMatchObject({ response: { code: 'GUARDIAN_NOT_FOUND' } });
			expect(guardians.linkStudentGuardian).not.toHaveBeenCalled();
		});
	});
});
