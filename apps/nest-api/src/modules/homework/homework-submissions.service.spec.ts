import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { HomeworkSubmissionsService } from './homework-submissions.service';

const homeworkRow = {
	assignment: {
		id: 'homework-1',
		tenantId: 't-1',
		sectionSubjectId: 'ss-1',
		assignMode: 'whole_class' as const,
	},
	section: { id: 'section-1', name: '7-B' },
	subject: { id: 'subject-1', code: 'MATH', name: 'Mathematics' },
};

function buildService(studentsOverride?: { findStudentsByIds?: ReturnType<typeof vi.fn> }) {
	const submissions = {
		upsertSubmissions: vi.fn().mockResolvedValue(undefined),
		listForHomework: vi.fn().mockResolvedValue([]),
	};
	const homework = {
		findById: vi.fn().mockResolvedValue(homeworkRow),
		listRecipientStudentIds: vi.fn(),
	};
	const students = {
		findStudentsByIds:
			studentsOverride?.findStudentsByIds ?? vi.fn().mockResolvedValue([{ id: 's-1' }]),
		listStudentsInSections: vi.fn().mockResolvedValue([{ id: 's-1' }]),
	};
	const staff = { teacherCanAccessSectionSubject: vi.fn().mockResolvedValue(true) };
	const membershipAccess = {
		requirePermission: vi.fn().mockResolvedValue({ id: 'm-1', tenantId: 't-1', role: 'principal' }),
		listRoleCodes: vi.fn().mockResolvedValue(['principal']),
	};
	const accessScope = {};
	const service = new HomeworkSubmissionsService(
		submissions as never,
		homework as never,
		students as never,
		staff as never,
		membershipAccess as never,
		accessScope as never,
	);
	return { service, submissions, students };
}

describe('HomeworkSubmissionsService.bulkUpdateSubmissions tenant isolation', () => {
	it('rejects a student that is not in this tenant and never upserts', async () => {
		const findStudentsByIds = vi.fn().mockResolvedValue([]); // fewer known than requested
		const { service, submissions } = buildService({ findStudentsByIds });

		await expect(
			service.bulkUpdateSubmissions('user-1', 't-1', 'homework-1', [
				{ studentId: 'cross-tenant-student', status: 'submitted' },
			]),
		).rejects.toBeInstanceOf(NotFoundException);

		expect(findStudentsByIds).toHaveBeenCalledWith('t-1', ['cross-tenant-student']);
		expect(submissions.upsertSubmissions).not.toHaveBeenCalled();
	});

	it('rejects when only some students are known in this tenant', async () => {
		const findStudentsByIds = vi.fn().mockResolvedValue([{ id: 's-1' }]); // 1 of 2
		const { service, submissions } = buildService({ findStudentsByIds });

		await expect(
			service.bulkUpdateSubmissions('user-1', 't-1', 'homework-1', [
				{ studentId: 's-1', status: 'submitted' },
				{ studentId: 's-2', status: 'submitted' },
			]),
		).rejects.toBeInstanceOf(NotFoundException);

		expect(submissions.upsertSubmissions).not.toHaveBeenCalled();
	});
});
