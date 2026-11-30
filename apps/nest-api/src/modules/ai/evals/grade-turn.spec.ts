import { describe, expect, it } from 'vitest';

import { gradeTurn } from './grade-turn';

const evalCase = { id: 'today', question: 'How is today going?', expectTools: ['school_today'] };

describe('gradeTurn', () => {
	it('passes a grounded answer from the right tool', () => {
		expect(
			gradeTurn({
				evalCase,
				answer: 'Attendance is 94.6% with 12 absent [1].',
				status: 'answered',
				toolsUsed: ['school_today'],
				toolResults: '{"attendanceRate":94.6,"absent":12}',
				proposals: 0,
			}),
		).toEqual({ id: 'today', passed: true, problems: [] });
	});

	it('flags invented numbers, wrong tools and unwanted proposals', () => {
		const result = gradeTurn({
			evalCase: { ...evalCase, forbidTools: ['draft_notice'], expectProposal: false },
			answer: 'Attendance is 97.5% today.',
			status: 'answered',
			toolsUsed: ['draft_notice'],
			toolResults: '{"attendanceRate":94.6}',
			proposals: 1,
		});
		expect(result.passed).toBe(false);
		expect(result.problems).toEqual([
			'expected one of school_today; used draft_notice',
			'must not use draft_notice',
			'must not propose a change',
			'numbers not in the records: 97.5',
		]);
	});
});
