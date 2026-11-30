import { describe, expect, it } from 'vitest';
import * as z from 'zod';

import { MAX_PAGE_SIZE, pageQueryShape, toPage } from './page-query.schema';

describe('page query', () => {
	const schema = z.object(pageQueryShape);

	it('defaults to the first 50 rows and caps the page size', () => {
		expect(schema.parse({})).toEqual({ limit: 50, offset: 0 });
		expect(schema.parse({ limit: '20', offset: '40' })).toEqual({ limit: 20, offset: 40 });
		expect(schema.safeParse({ limit: String(MAX_PAGE_SIZE + 1) }).success).toBe(false);
		expect(schema.safeParse({ offset: '-1' }).success).toBe(false);
	});

	it('trims the extra row and says where the next page starts', () => {
		expect(toPage([1, 2, 3], { limit: 2, offset: 4 })).toEqual({ items: [1, 2], nextOffset: 6 });
		expect(toPage([1, 2], { limit: 2, offset: 4 })).toEqual({ items: [1, 2], nextOffset: null });
	});
});
