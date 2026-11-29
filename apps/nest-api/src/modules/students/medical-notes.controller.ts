import {
	Body,
	Controller,
	Get,
	HttpCode,
	Param,
	ParseUUIDPipe,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import type { AccessTokenPayload } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/current-user.decorator';
import { JwtAuthGuard } from '@/modules/auth/jwt-auth.guard';
import { TenantGuard } from '@/modules/tenants/tenant.guard';
import { type OpenMedicalNotesInput, openMedicalNotesSchema } from './medical-notes.dto';
import { MedicalNotesService } from './medical-notes.service';

const uuid = new ParseUUIDPipe({ version: '4' });

@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller({ path: 'tenants/:tenantId/students/:studentId/medical-notes', version: '1' })
export class MedicalNotesController {
	constructor(private readonly medical: MedicalNotesService) {}

	@Post('open')
	@HttpCode(200)
	@Throttle({ default: { limit: 20, ttl: 60_000 } })
	@ApiOperation({ summary: 'Open a student’s medical notes with a reason; logged every time' })
	open(
		@CurrentUser() user: AccessTokenPayload,
		@Param('tenantId', uuid) tenantId: string,
		@Param('studentId', uuid) studentId: string,
		@Body(new ZodValidationPipe(openMedicalNotesSchema)) body: OpenMedicalNotesInput,
	) {
		return this.medical.open(user.sub, tenantId, studentId, body);
	}

	@Get('log')
	@ApiOperation({ summary: 'Who opened a student’s medical notes; leadership only' })
	log(
		@CurrentUser() user: AccessTokenPayload,
		@Param('tenantId', uuid) tenantId: string,
		@Param('studentId', uuid) studentId: string,
	) {
		return this.medical.accessLog(user.sub, tenantId, studentId);
	}
}
