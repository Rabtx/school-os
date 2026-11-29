import {
	Body,
	Controller,
	Get,
	HttpCode,
	Param,
	ParseUUIDPipe,
	Post,
	Put,
	UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import type { AccessTokenPayload } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/current-user.decorator';
import { JwtAuthGuard } from '@/modules/auth/jwt-auth.guard';
import { TenantGuard } from '@/modules/tenants/tenant.guard';
import { type UpdateMyConsentInput, updateMyConsentSchema } from './consent.dto';
import { ConsentService } from './consent.service';

const uuid = new ParseUUIDPipe({ version: '4' });

@ApiTags('Consent')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller({ path: 'tenants/:tenantId/consent', version: '1' })
export class ConsentController {
	constructor(private readonly consent: ConsentService) {}

	@Get()
	@ApiOperation({ summary: 'How many families agreed to WhatsApp messages; leadership only' })
	summary(@CurrentUser() user: AccessTokenPayload, @Param('tenantId', uuid) tenantId: string) {
		return this.consent.summary(user.sub, tenantId);
	}

	@Post('link')
	@HttpCode(200)
	@Throttle({ default: { limit: 2, ttl: 60_000 } })
	@ApiOperation({ summary: 'Text the consent link to families who have not answered' })
	sendLink(@CurrentUser() user: AccessTokenPayload, @Param('tenantId', uuid) tenantId: string) {
		return this.consent.sendLink(user.sub, tenantId);
	}

	@Get('mine')
	@ApiOperation({ summary: 'A parent’s own answers about WhatsApp and SMS' })
	mine(@CurrentUser() user: AccessTokenPayload, @Param('tenantId', uuid) tenantId: string) {
		return this.consent.mine(user.sub, tenantId);
	}

	@Put('mine')
	@ApiOperation({ summary: 'A parent says yes or no to WhatsApp or SMS messages' })
	updateMine(
		@CurrentUser() user: AccessTokenPayload,
		@Param('tenantId', uuid) tenantId: string,
		@Body(new ZodValidationPipe(updateMyConsentSchema)) body: UpdateMyConsentInput,
	) {
		return this.consent.updateMine(user.sub, tenantId, body);
	}
}
