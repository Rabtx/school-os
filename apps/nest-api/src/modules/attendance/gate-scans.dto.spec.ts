import { describe, expect, it } from 'vitest';

import { gateScansSchema } from './gate-scans.dto';

const scan = { scanId: 'a', scannedAt: '2026-11-30T09:50:00+05:00' };

describe('gateScansSchema', () => {
	it('takes a student by id or by code, defaulting to an arrival', () => {
		const parsed = gateScansSchema.parse({
			scans: [
				{ ...scan, studentId: '7d1a4f39-6a52-4c4c-9a0e-1f6f2a2b3c4d' },
				{ ...scan, scanId: 'b', studentCode: 'S-1', direction: 'out' },
			],
		});
		expect(parsed.scans.map((item) => item.direction)).toEqual(['in', 'out']);
	});

	it('wants exactly one way to name the student', () => {
		expect(gateScansSchema.safeParse({ scans: [scan] }).success).toBe(false);
		expect(
			gateScansSchema.safeParse({
				scans: [{ ...scan, studentId: '7d1a4f39-6a52-4c4c-9a0e-1f6f2a2b3c4d', studentCode: 'S-1' }],
			}).success,
		).toBe(false);
	});

	it('needs a time with its offset and caps a batch at 500', () => {
		expect(
			gateScansSchema.safeParse({
				scans: [{ ...scan, studentCode: 'S-1', scannedAt: '2026-11-30 09:50' }],
			}).success,
		).toBe(false);
		const many = Array.from({ length: 501 }, (_, index) => ({
			...scan,
			scanId: String(index),
			studentCode: 'S-1',
		}));
		expect(gateScansSchema.safeParse({ scans: many }).success).toBe(false);
	});
});
