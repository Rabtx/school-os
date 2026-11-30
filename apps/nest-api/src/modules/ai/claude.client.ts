import Anthropic from '@anthropic-ai/sdk';
import type { Provider } from '@nestjs/common';

import { AppConfigService } from '@/config/app-config.service';

/** The Claude client, or null while no key is set (AI then reports that it is off). */
export const CLAUDE_CLIENT = Symbol('CLAUDE_CLIENT');

export type ClaudeClient = Anthropic | null;

export const claudeClientProvider: Provider = {
	provide: CLAUDE_CLIENT,
	inject: [AppConfigService],
	useFactory: (config: AppConfigService): ClaudeClient =>
		config.ai.apiKey ? new Anthropic({ apiKey: config.ai.apiKey, maxRetries: 2 }) : null,
};

/** Refusals are re-run on a fallback model the API picks by category (Claude Opus 5.5 and later). */
export const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
