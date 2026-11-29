import * as z from 'zod';

export const alertsQuerySchema = z
	.object({
		/** School-local day; today when left out. */
		date: z
			.string()
			.trim()
			.regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
			.optional(),
	})
	.strict();

export type AlertsQuery = z.infer<typeof alertsQuerySchema>;
