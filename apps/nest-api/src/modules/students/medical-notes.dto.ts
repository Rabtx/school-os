import * as z from 'zod';

export const openMedicalNotesSchema = z
	.object({
		reason: z.enum(['unwell', 'trip', 'family_asked', 'other']),
		note: z.string().trim().max(200).optional(),
	})
	.strict();

export type OpenMedicalNotesInput = z.infer<typeof openMedicalNotesSchema>;
