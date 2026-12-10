import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { GradebookService } from './gradebook.service';

const validInput = {
	studentId: 's-1',
	sectionId: 'section-1',
	academicYearId: 'ay-1',
	term: 'term1' as const,
	subjectId: 'subject-1',
	totalMarks: 100,
	obtainedMarks: 80,
};

function buildService(overrides?: {
	findStudentById?: ReturnType<typeof vi.fn>;
	findSectionById?: ReturnType<typeof vi.fn>;
	findSubjectById?: ReturnType<typeof vi.fn>;
}) {
	const upsertEntry = vi.fn().mockResolvedValue({ id: 'entry-1' });
	const academicYearQuery = {
		from: () => ({
			where: () => ({ limit: () => Promise.resolve([{ id: 'ay-1' }]) }),
		}),
	};
	const database = { db: { select: vi.fn().mockReturnValue(academicYearQuery) } };
	const gradebook = { upsertEntry };
	const staff = {
		findSectionById: overrides?.findSectionById ?? vi.fn().mockResolvedValue({ id: 'section-1' }),
		findSubjectById: overrides?.findSubjectById ?? vi.fn().mockResolvedValue({ id: 'subject-1' }),
		listSubjectAssignments: vi.fn().mockResolvedValue([]),
	};
	const students = {
		findStudentById: overrides?.findStudentById ?? vi.fn().mockResolvedValue({ id: 's-1' }),
	};
	const membershipAccess = {
		requirePermission: vi.fn().mockResolvedValue({ id: 'm-1', tenantId: 't-1', role: 'principal' }),
		listRoleCodes: vi.fn().mockResolvedValue(['principal']),
	};
	const accessScope = {};
	const service = new GradebookService(
		database as never,
		gradebook as never,
		staff as never,
		students as never,
		membershipAccess as never,
		accessScope as never,
	);
	return { service, upsertEntry };
}

describe('GradebookService.addManualEntry tenant isolation', () => {
	it('rejects a student that is not in this tenant and never writes', async () => {
		const findStudentById = vi.fn().mockResolvedValue(null);
		const { service, upsertEntry } = buildService({ findStudentById });

		await expect(service.addManualEntry('user-1', 't-1', validInput)).rejects.toBeInstanceOf(
			NotFoundException,
		);

		expect(findStudentById).toHaveBeenCalledWith('t-1', 's-1');
		expect(upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a section that is not in this tenant and never writes', async () => {
		const findSectionById = vi.fn().mockResolvedValue(null);
		const { service, upsertEntry } = buildService({ findSectionById });

		await expect(service.addManualEntry('user-1', 't-1', validInput)).rejects.toBeInstanceOf(
			NotFoundException,
		);

		expect(findSectionById).toHaveBeenCalledWith('t-1', 'section-1');
		expect(upsertEntry).not.toHaveBeenCalled();
	});

	it('rejects a subject that is not in this tenant and never writes', async () => {
		const findSubjectById = vi.fn().mockResolvedValue(null);
		const { service, upsertEntry } = buildService({ findSubjectById });

		await expect(service.addManualEntry('user-1', 't-1', validInput)).rejects.toBeInstanceOf(
			NotFoundException,
		);

		expect(findSubjectById).toHaveBeenCalledWith('t-1', 'subject-1');
		expect(upsertEntry).not.toHaveBeenCalled();
	});
});
