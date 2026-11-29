import * as z from 'zod';

export const updateMyConsentSchema = z
	.object({
		channel: z.enum(['whatsapp', 'sms']),
		granted: z.boolean(),
	})
	.strict();

export type UpdateMyConsentInput = z.infer<typeof updateMyConsentSchema>;
