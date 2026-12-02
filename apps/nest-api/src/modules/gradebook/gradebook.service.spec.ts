import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { GradebookService } from './gradebook.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const STUDENT = '22222222-2222-2222-2222-222222222222';
const SECTION = '33333333-3333-3333-3333-333333333333';
const SUBJECT = '44444444-4444-4444-4444-444444444444';
const YEAR = '55555555-5555-5555-5555-555555555555';
const MEMBERSHIP = '66666666-6666-6666-6666-666666666666';

function createService(overrides?: {
	student?: unknown;
	section?: unknown;
	subject?: unknown;
	academicYear?: unknown;
}) {
	const gradebook = { upsertEntry: vi.fn() };
	const staff = {
		findSectionById: vi
			.fn()
			.mockResolvedValue(overrides?.section === undefined ? {} : overrides.section),
		findSubjectById: vi
			.fn()
			.mockResolvedValue(overrides?.subject === undefined ? {} : overrides.subject),
	};
	const students = {
		findStudentById: vi
			.fn()
			.mockResolvedValue(overrides?.student === undefined ? {} : overrides.student),
	};
	const membershipAccess = {
		requirePermission: vi.fn().mockResolvedValue({ id: MEMBERSHIP, role: 'admin' }),
		listRoleCodes: vi.fn().mockResolvedValue(['admin']),
	};
	const academic = {
		findAcademicYearById: vi
			.fn()
			.mockResolvedValue(overrides?.academicYear === undefined ? {} : overrides.academicYear),
	};
	const service = new GradebookService(
		{} as never,
		gradebook as never,
		staff as never,
		students as never,
		membershipAccess as never,
		{} as never,
		academic as never,
	);
	return { service, gradebook };
}

const validEntry = {
	studentId: STUDENT,
	sectionId: SECTION,
	academicYearId: YEAR,
	term: 'term1' as const,
	subjectId: SUBJECT,
	totalMarks: 100,
	obtainedMarks: 50,
};

describe('GradebookService.addManualEntry tenant scoping', () => {
	it('rejects a student that is not in the tenant even for management roles', async () => {
		const { service, gradebook } = createService({ student: null });
		await expect(service.addManualEntry('user', TENANT, validEntry)).rejects.toBeInstanceOf(
			NotFoundException,
		);
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a section that is not in the tenant', async () => {
		const { service, gradebook } = createService({ section: null });
		await expect(service.addManualEntry('user', TENANT, validEntry)).rejects.toBeInstanceOf(
			NotFoundException,
		);
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a subject that is not in the tenant', async () => {
		const { service, gradebook } = createService({ subject: null });
		await expect(service.addManualEntry('user', TENANT, validEntry)).rejects.toBeInstanceOf(
			NotFoundException,
		);
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects an academic year that is not in the tenant', async () => {
		const { service, gradebook } = createService({ academicYear: null });
		await expect(service.addManualEntry('user', TENANT, validEntry)).rejects.toBeInstanceOf(
			NotFoundException,
		);
		expect(gradebook.upsertEntry).not.toHaveBeenCalled();
	});
});
