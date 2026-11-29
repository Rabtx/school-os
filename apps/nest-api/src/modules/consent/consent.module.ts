import { Module } from '@nestjs/common';

import { AuthModule } from '@/modules/auth/auth.module';
import { MembershipsModule } from '@/modules/memberships/memberships.module';
import { SmsModule } from '@/modules/sms/sms.module';
import { TenantsModule } from '@/modules/tenants/tenants.module';
import { ConsentController } from './consent.controller';
import { ConsentRepository } from './consent.repository';
import { ConsentService } from './consent.service';

/** Families' answers about WhatsApp and SMS, and the link that asks them. */
@Module({
	imports: [AuthModule, MembershipsModule, TenantsModule, SmsModule],
	controllers: [ConsentController],
	providers: [ConsentRepository, ConsentService],
})
export class ConsentModule {}
