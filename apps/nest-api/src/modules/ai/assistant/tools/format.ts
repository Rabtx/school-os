/** A rate the API already gives as a percentage: "96.2%", or a dash when there is none. */
export function percent(rate: number | null | undefined): string {
	if (rate === null || rate === undefined || Number.isNaN(rate)) return '—';
	return `${Math.round(rate * 10) / 10}%`;
}

export function studentHref(studentId: string): string {
	return `/admin/students?student=${studentId}`;
}

/** "Tue 2 Dec", for due dates and test days. */
export function shortDate(value: string | null): string {
	if (!value) return 'No date';
	const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
	return date.toLocaleDateString('en-GB', {
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC',
	});
}
