import { Module } from '@nestjs/common';

import { SMS_PROVIDER } from '@/modules/delivery/providers/delivery-provider';
import { SandboxSmsProvider } from '@/modules/delivery/providers/sandbox.providers';

/**
 * The SMS provider on its own, so sign-in codes (auth) and message fallbacks (delivery) share it
 * without auth depending on delivery. A real gateway plugs in here.
 */
@Module({
	providers: [{ provide: SMS_PROVIDER, useFactory: () => new SandboxSmsProvider() }],
	exports: [SMS_PROVIDER],
})
export class SmsModule {}
