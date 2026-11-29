import { describe, expect, it } from 'vitest';

import { isSchoolWeekday } from './attendance-automation.service';

describe('isSchoolWeekday', () => {
	it('counts Monday to Friday', () => {
		expect(isSchoolWeekday('2026-11-30')).toBe(true); // Monday
		expect(isSchoolWeekday('2026-12-04')).toBe(true); // Friday
		expect(isSchoolWeekday('2026-12-05')).toBe(false); // Saturday
		expect(isSchoolWeekday('2026-12-06')).toBe(false); // Sunday
	});
});
