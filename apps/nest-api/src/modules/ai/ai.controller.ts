import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	HttpException,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Put,
	Res,
	UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';

import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '@/modules/auth/jwt-auth.guard';
import { CurrentTenant } from '@/modules/tenants/current-tenant.decorator';
import type { TenantContext } from '@/modules/tenants/tenant-context.types';
import { TenantGuard } from '@/modules/tenants/tenant.guard';
import {
	AcademicDraftRequestDto,
	AskAssistantDto,
	academicDraftRequestSchema,
	askAssistantSchema,
} from './ai.dto';
import { AiService } from './ai.service';
import {
	AiSettingsService,
	type UpdateAiMemberInput,
	type UpdateAiSettingsInput,
	updateAiMemberSchema,
	updateAiSettingsSchema,
} from './assistant/ai-settings.service';
import {
	type CreateDocumentInput,
	createDocumentSchema,
	DocumentsService,
} from './documents/documents.service';
import { type AssistantStreamEvent, AssistantService } from './assistant/assistant.service';

@ApiTags('AI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller({ path: 'tenants/:tenantId/ai', version: '1' })
export class AiController {
	constructor(
		private readonly ai: AiService,
		private readonly assistant: AssistantService,
		private readonly documents: DocumentsService,
		private readonly settings: AiSettingsService,
	) {}

	@Get('status')
	@ApiOperation({ summary: 'Whether the assistant is set up for this person and school' })
	status(@CurrentTenant() tenant: TenantContext) {
		return this.assistant.status(tenant.userId, tenant.tenantId);
	}

	@Get('today')
	@ApiOperation({ summary: 'What needs this person today, for the dashboard card' })
	today(@CurrentTenant() tenant: TenantContext) {
		return this.assistant.today(tenant.userId, tenant.tenantId);
	}

	@Post('ask')
	@HttpCode(HttpStatus.OK)
	@Throttle({ default: { limit: 20, ttl: 60_000 } })
	@ApiOperation({ summary: 'Ask the assistant; answers come back as text and blocks' })
	ask(
		@CurrentTenant() tenant: TenantContext,
		@Body(new ZodValidationPipe(askAssistantSchema)) body: AskAssistantDto,
	) {
		return this.assistant.ask(tenant.userId, tenant.tenantId, body);
	}

	@Post('ask/stream')
	@Throttle({ default: { limit: 20, ttl: 60_000 } })
	@ApiOperation({
		summary: 'Ask the assistant; the answer arrives word by word as server-sent events',
	})
	async askStream(
		@CurrentTenant() tenant: TenantContext,
		@Body(new ZodValidationPipe(askAssistantSchema)) body: AskAssistantDto,
		@Res() response: Response,
	) {
		// Headers wait for the first event, so checks that fail first (AI off, daily limit) still
		// come back as ordinary error responses.
		let started = false;
		const send = (event: AssistantStreamEvent) => {
			if (!started) {
				started = true;
				response.status(200);
				response.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
				response.setHeader('Cache-Control', 'no-cache, no-transform');
				response.setHeader('X-Accel-Buffering', 'no');
				response.flushHeaders();
			}
			response.write(`data: ${JSON.stringify(event)}\n\n`);
		};
		try {
			const result = await this.assistant.ask(
				tenant.userId,
				tenant.tenantId,
				body,
				new Date(),
				send,
			);
			send({ type: 'turn', ...result });
		} catch (error) {
			if (!started) throw error;
			const failure = error instanceof HttpException ? error.getResponse() : null;
			send({
				type: 'error',
				code:
					typeof failure === 'object' && failure && 'code' in failure
						? String(failure.code)
						: 'AI_UNAVAILABLE',
				message: 'The assistant could not finish that answer. Try again.',
			});
		}
		response.end();
	}

	@Get('conversations')
	@ApiOperation({ summary: 'My recent conversations with the assistant' })
	conversations(@CurrentTenant() tenant: TenantContext) {
		return this.assistant.listConversations(tenant.userId, tenant.tenantId);
	}

	@Get('conversations/:conversationId')
	@ApiOperation({ summary: 'One of my conversations, with the state of its proposals' })
	conversation(
		@CurrentTenant() tenant: TenantContext,
		@Param('conversationId', ParseUUIDPipe) conversationId: string,
	) {
		return this.assistant.getConversation(tenant.userId, tenant.tenantId, conversationId);
	}

	@Delete('conversations/:conversationId')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({ summary: 'Remove a conversation from my list' })
	async archive(
		@CurrentTenant() tenant: TenantContext,
		@Param('conversationId', ParseUUIDPipe) conversationId: string,
	) {
		await this.assistant.archiveConversation(tenant.userId, tenant.tenantId, conversationId);
	}

	@Post('actions/:actionId/confirm')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: 'Do what the assistant proposed' })
	confirm(
		@CurrentTenant() tenant: TenantContext,
		@Param('actionId', ParseUUIDPipe) actionId: string,
	) {
		return this.assistant.confirmAction(tenant.userId, tenant.tenantId, actionId);
	}

	@Post('actions/:actionId/cancel')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({ summary: 'Drop what the assistant proposed' })
	cancel(
		@CurrentTenant() tenant: TenantContext,
		@Param('actionId', ParseUUIDPipe) actionId: string,
	) {
		return this.assistant.cancelAction(tenant.userId, tenant.tenantId, actionId);
	}

	@Get('settings')
	@ApiOperation({ summary: 'Assistant settings for the school and each staff member (leadership)' })
	getSettings(@CurrentTenant() tenant: TenantContext) {
		return this.settings.get(tenant.userId, tenant.tenantId);
	}

	@Put('settings')
	@ApiOperation({ summary: 'Turn the assistant on or off for the school, or set its daily limit' })
	updateSettings(
		@CurrentTenant() tenant: TenantContext,
		@Body(new ZodValidationPipe(updateAiSettingsSchema)) body: UpdateAiSettingsInput,
	) {
		return this.settings.update(tenant.userId, tenant.tenantId, body);
	}

	@Put('settings/members/:membershipId')
	@ApiOperation({ summary: 'Turn the assistant on or off for one staff member' })
	updateMember(
		@CurrentTenant() tenant: TenantContext,
		@Param('membershipId', ParseUUIDPipe) membershipId: string,
		@Body(new ZodValidationPipe(updateAiMemberSchema)) body: UpdateAiMemberInput,
	) {
		return this.settings.updateMember(tenant.userId, tenant.tenantId, membershipId, body);
	}

	@Get('documents')
	@ApiOperation({ summary: "The school's documents the assistant can quote" })
	listDocuments(@CurrentTenant() tenant: TenantContext) {
		return this.documents.list(tenant.userId, tenant.tenantId);
	}

	@Post('documents')
	@ApiOperation({ summary: 'Add a school document (leadership)' })
	addDocument(
		@CurrentTenant() tenant: TenantContext,
		@Body(new ZodValidationPipe(createDocumentSchema)) body: CreateDocumentInput,
	) {
		return this.documents.create(tenant.userId, tenant.tenantId, body);
	}

	@Delete('documents/:documentId')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({ summary: 'Remove a school document (leadership)' })
	async removeDocument(
		@CurrentTenant() tenant: TenantContext,
		@Param('documentId', ParseUUIDPipe) documentId: string,
	) {
		await this.documents.remove(tenant.userId, tenant.tenantId, documentId);
	}

	@Post('academics/draft')
	@HttpCode(HttpStatus.OK)
	@Throttle({ default: { limit: 10, ttl: 60_000 } })
	@ApiOperation({ summary: 'Draft homework or assessment content with AI assist' })
	draftAcademics(
		@CurrentTenant() tenant: TenantContext,
		@Body(new ZodValidationPipe(academicDraftRequestSchema)) body: AcademicDraftRequestDto,
	) {
		return this.ai.draftAcademics(tenant.tenantId, tenant.userId, body);
	}
}
