import { describe, expect, it } from 'vitest';

import { summarizeMine } from './consent.service';

const row = (guardianId: string, channel: 'whatsapp' | 'sms', granted: boolean) => ({
	guardianId,
	channel,
	granted,
});

describe('summarizeMine', () => {
	it('is unanswered until every guardian record has an answer', () => {
		expect(summarizeMine([], [])).toEqual({ whatsapp: null, sms: null, guardianRecords: 0 });
		expect(summarizeMine(['a', 'b'], [row('a', 'whatsapp', true)]).whatsapp).toBeNull();
	});

	it('says yes only when every record says yes', () => {
		expect(
			summarizeMine(['a', 'b'], [row('a', 'whatsapp', true), row('b', 'whatsapp', true)]),
		).toMatchObject({ whatsapp: true, sms: null });
		expect(summarizeMine(['a', 'b'], [row('a', 'sms', true), row('b', 'sms', false)]).sms).toBe(
			false,
		);
	});
});
