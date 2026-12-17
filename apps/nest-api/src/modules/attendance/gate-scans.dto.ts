import * as z from 'zod';

const gateScanSchema = z
	.object({
		/** The scanner's own id for this scan; resending it is a no-op. */
		scanId: z.string().trim().min(1).max(100),
		studentId: z.string().uuid().optional(),
		/** What the card or QR code carries when it is not the student id. */
		studentCode: z.string().trim().min(1).max(32).optional(),
		scannedAt: z.iso.datetime({ offset: true }),
		direction: z.enum(['in', 'out']).default('in'),
	})
	.strict()
	.refine((scan) => Boolean(scan.studentId) !== Boolean(scan.studentCode), {
		message: 'Send either studentId or studentCode',
		path: ['studentId'],
	});

export const gateScansSchema = z
	.object({
		scans: z.array(gateScanSchema).min(1).max(500),
	})
	.strict();

export type GateScansInput = z.infer<typeof gateScansSchema>;
export type GateScanInput = GateScansInput['scans'][number];

export type GateScanResult =
	| 'present'
	| 'late'
	| 'unchanged'
	| 'recorded'
	| 'duplicate'
	| 'unknown_student'
	/** No unambiguous enrollment for the scan date; reconcile rather than changing attendance. */
	| 'not_enrolled'
	| 'out_of_range';
