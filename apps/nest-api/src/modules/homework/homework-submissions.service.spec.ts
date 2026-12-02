import { NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { HomeworkSubmissionsService } from './homework-submissions.service';

const TENANT = '11111111-1111-1111-1111-111111111111';
const HOMEWORK = '22222222-2222-2222-2222-222222222222';
const STUDENT = '33333333-3333-3333-3333-333333333333';
const MEMBERSHIP = '44444444-4444-4444-4444-444444444444';

describe('HomeworkSubmissionsService.bulkUpdateSubmissions', () => {
	it('rejects a submission update for a student not in the tenant', async () => {
		const submissions = { upsertSubmissions: vi.fn(), listForHomework: vi.fn() };
		const homework = {
			findById: vi.fn().mockResolvedValue({
				assignment: { id: HOMEWORK, sectionSubjectId: 'ss', assignMode: 'whole_class' },
				section: { id: 'sec' },
			}),
		};
		const students = { findStudentsByIds: vi.fn().mockResolvedValue([]) };
		const membershipAccess = {
			requirePermission: vi.fn().mockResolvedValue({ id: MEMBERSHIP, role: 'admin' }),
			listRoleCodes: vi.fn().mockResolvedValue(['admin']),
		};
		const service = new HomeworkSubmissionsService(
			submissions as never,
			homework as never,
			students as never,
			{} as never,
			membershipAccess as never,
			{} as never,
		);

		await expect(
			service.bulkUpdateSubmissions('user', TENANT, HOMEWORK, [
				{ studentId: STUDENT, status: 'graded', marksObtained: 5, totalMarks: 10 },
			]),
		).rejects.toBeInstanceOf(NotFoundException);
		expect(submissions.upsertSubmissions).not.toHaveBeenCalled();
	});
});
