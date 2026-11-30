import {
	Body,
	Controller,
	Delete,
	Get,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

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
import { AssistantService } from './assistant/assistant.service';

@ApiTags('AI')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller({ path: 'tenants/:tenantId/ai', version: '1' })
export class AiController {
	constructor(
		private readonly ai: AiService,
		private readonly assistant: AssistantService,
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
