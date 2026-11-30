import * as z from 'zod';

/** The most rows one list request returns; callers page with `offset` for more. */
export const MAX_PAGE_SIZE = 200;

/** `limit` and `offset` for list endpoints that grow without bound (audit S-30). */
export const pageQueryShape = {
	limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(50),
	offset: z.coerce.number().int().min(0).max(100_000).default(0),
};

export type PageQuery = { limit: number; offset: number };

/** Trims a `limit + 1` fetch to the page and says where the next one starts. */
export function toPage<T>(rows: T[], page: PageQuery) {
	const hasMore = rows.length > page.limit;
	return {
		items: hasMore ? rows.slice(0, page.limit) : rows,
		nextOffset: hasMore ? page.offset + page.limit : null,
	};
}
