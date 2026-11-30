import * as z from 'zod';

export const academicDraftRequestSchema = z
	.object({
		kind: z.enum(['homework', 'assessment']),
		topic: z.string().trim().min(1).max(200),
		subjectName: z.string().trim().max(120).optional(),
		sectionName: z.string().trim().max(120).optional(),
		gradeLevel: z.string().trim().max(80).optional(),
		durationMinutes: z.number().int().positive().max(480).optional(),
		maxScore: z.number().positive().max(10000).optional(),
		assessmentType: z.enum(['quiz', 'test', 'exam']).optional(),
		tone: z.enum(['standard', 'challenge', 'support']).optional(),
	})
	.strict();

export class AcademicDraftRequestDto {
	static schema = academicDraftRequestSchema;
	kind!: 'homework' | 'assessment';
	topic!: string;
	subjectName?: string;
	sectionName?: string;
	gradeLevel?: string;
	durationMinutes?: number;
	maxScore?: number;
	assessmentType?: 'quiz' | 'test' | 'exam';
	tone?: 'standard' | 'challenge' | 'support';
}

export type AcademicDraftRequestInput = z.infer<typeof academicDraftRequestSchema>;

export type AcademicDraftResponse = {
	title: string;
	description: string;
	materials: string | null;
	instructions: string | null;
	provider: string;
	model: string;
};

const pageContextSchema = z
	.object({
		path: z.string().trim().startsWith('/').max(200),
		title: z.string().trim().max(120).optional(),
		studentId: z.string().uuid().optional(),
		sectionId: z.string().uuid().optional(),
	})
	.strict();

export const askAssistantSchema = z
	.object({
		question: z.string().trim().min(1).max(4000),
		conversationId: z.string().uuid().optional(),
		page: pageContextSchema.nullable().optional(),
	})
	.strict();

export class AskAssistantDto {
	static schema = askAssistantSchema;
	question!: string;
	conversationId?: string;
	page?: z.infer<typeof pageContextSchema> | null;
}
