import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as z from 'zod';

import { AppConfigService } from '@/config/app-config.service';
import type { AcademicDraftRequestInput, AcademicDraftResponse } from './ai.dto';
import { CLAUDE_CLIENT, type ClaudeClient } from './claude.client';

const academicDraftSchema = z.object({
	title: z.string().describe('Short title a student understands, at most 120 characters'),
	description: z.string().describe('What students do, in a few short paragraphs or numbered steps'),
	materials: z.string().nullable().describe('What to bring or read; null when nothing is needed'),
	instructions: z
		.string()
		.nullable()
		.describe('Rules for a test (time, what is allowed); null for homework'),
});

const DRAFT_SYSTEM_PROMPT = `You draft homework and tests for school teachers in Pakistan. Write for the class level given, in clear English a student and their parent understand. Keep the work doable in the time given. The teacher will read and change your draft before anyone sees it.`;

/** Drafts that a person edits and saves: they never reach students without a teacher's say. */
@Injectable()
export class AiService {
	private readonly logger = new Logger(AiService.name);

	constructor(
		@Inject(CLAUDE_CLIENT) private readonly claude: ClaudeClient,
		private readonly config: AppConfigService,
	) {}

	async draftAcademics(
		_tenantId: string,
		_userId: string,
		body: AcademicDraftRequestInput,
	): Promise<AcademicDraftResponse> {
		if (!this.claude) {
			throw new ServiceUnavailableException({
				code: 'AI_NOT_CONFIGURED',
				message: 'AI assistance is not set up yet',
			});
		}
		const brief = [
			`Draft ${body.kind === 'homework' ? 'homework' : `a ${body.assessmentType ?? 'test'}`} on: ${body.topic}`,
			body.subjectName && `Subject: ${body.subjectName}`,
			body.sectionName && `Class: ${body.sectionName}`,
			body.gradeLevel && `Level: ${body.gradeLevel}`,
			body.durationMinutes && `Time: about ${body.durationMinutes} minutes`,
			body.maxScore && `Out of ${body.maxScore} marks`,
			body.tone === 'challenge' && 'Make it stretch strong students.',
			body.tone === 'support' && 'Make it gentle, for students who need support.',
		]
			.filter(Boolean)
			.join('\n');
		try {
			const response = await this.claude.messages.parse({
				model: this.config.ai.model,
				max_tokens: 16000,
				output_config: { effort: 'low', format: zodOutputFormat(academicDraftSchema) },
				system: DRAFT_SYSTEM_PROMPT,
				messages: [{ role: 'user', content: brief }],
			});
			const draft = response.parsed_output;
			if (response.stop_reason === 'refusal' || !draft)
				throw new Error(`No draft (${response.stop_reason})`);
			return {
				title: draft.title.slice(0, 200),
				description: draft.description.slice(0, 8000),
				materials: draft.materials?.slice(0, 4000) ?? null,
				instructions: draft.instructions?.slice(0, 4000) ?? null,
				provider: 'anthropic',
				model: response.model,
			};
		} catch (error) {
			this.logger.error('Academic draft failed', error);
			throw new ServiceUnavailableException({
				code: 'AI_UNAVAILABLE',
				message: 'The draft could not be written just now. Try again, or write it yourself.',
			});
		}
	}
}
