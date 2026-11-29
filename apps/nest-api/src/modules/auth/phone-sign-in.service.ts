import {
	BadRequestException,
	ForbiddenException,
	Inject,
	Injectable,
	Logger,
} from '@nestjs/common';

import { AppConfigService } from '@/config/app-config.service';
import { toWhatsAppNumber } from '@/modules/delivery/phone';
import { SMS_PROVIDER, type SmsProvider } from '@/modules/delivery/providers/delivery-provider';
import { AuthCryptoService } from './auth-crypto.service';
import { AuthService } from './auth.service';
import type { AuthChallengeResult, AuthSessionResult, RequestMetadata } from './auth.types';
import { PhoneSignInRepository } from './phone-sign-in.repository';

/** Codes one number may be sent in an hour, on top of the per-IP request throttle. */
export const MAX_CODES_PER_HOUR = 5;
/** Phone codes may open parent and student accounts only; staff sign in the usual way. */
const PHONE_ROLES = new Set(['parent', 'student']);

const ACCEPTED_MESSAGE =
	'If this number belongs to a family at a school on School OS, a code is on its way.';

function invalidCode() {
	return new BadRequestException({
		code: 'AUTH_INVALID_PHONE_CODE',
		message: 'That code is not right or has expired. Ask for a new one.',
	});
}

/**
 * Parents sign in with their mobile number and a code sent to it by SMS. The number has to be
 * on a guardian record at a school (or verified on the account before); the answer to a request
 * is the same either way, so the form cannot be used to find out who is a parent where.
 */
@Injectable()
export class PhoneSignInService {
	private readonly logger = new Logger(PhoneSignInService.name);

	constructor(
		private readonly config: AppConfigService,
		private readonly crypto: AuthCryptoService,
		private readonly phones: PhoneSignInRepository,
		private readonly auth: AuthService,
		@Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
	) {}

	async requestCode(rawPhone: string, now = new Date()): Promise<AuthChallengeResult> {
		const phone = normalizePhone(rawPhone);
		const accepted: AuthChallengeResult = { accepted: true, message: ACCEPTED_MESSAGE };
		if (!(await this.phones.isKnownPhone(phone))) return accepted;
		const hourAgo = new Date(now.getTime() - 60 * 60_000);
		if ((await this.phones.countChallengesSince(phone, hourAgo)) >= MAX_CODES_PER_HOUR) {
			this.logger.warn(`Phone sign-in codes capped for ••••${phone.slice(-4)}`);
			return accepted;
		}

		const code = this.crypto.generateOtp();
		await this.phones.createChallenge({
			phone,
			codeHash: this.crypto.hashPhoneOtp(phone, code),
			expiresAt: new Date(now.getTime() + this.config.otpTtlMinutes * 60_000),
			createdAt: now,
		});
		await this.sms.send({
			to: phone,
			body: `${code} is your School OS sign-in code. It expires in ${this.config.otpTtlMinutes} minutes. Do not share it with anyone.`,
		});
		return {
			...accepted,
			...(this.config.exposeAuthCodes ? { developmentCode: code } : {}),
		};
	}

	async verifyCode(
		rawPhone: string,
		code: string,
		metadata: RequestMetadata,
		now = new Date(),
	): Promise<AuthSessionResult> {
		const phone = normalizePhone(rawPhone);
		const challenge = await this.phones.findLatestChallenge(phone);
		if (
			!challenge ||
			challenge.expiresAt <= now ||
			challenge.attempts >= this.config.otpMaxAttempts
		) {
			throw invalidCode();
		}
		if (!this.crypto.verifyPhoneOtp(phone, code, challenge.codeHash)) {
			await this.phones.recordAttempt(challenge.id, challenge.attempts + 1);
			throw invalidCode();
		}
		if (!(await this.phones.consumeChallenge(challenge.id, now))) throw invalidCode();

		const { user, refused } = await this.phones.findOrCreateUserForPhone(phone, now, PHONE_ROLES);
		if (!user.isActive) throw invalidCode();
		if (refused) {
			throw new ForbiddenException({
				code: 'AUTH_PHONE_SIGN_IN_NOT_FOR_STAFF',
				message: 'This account belongs to school staff. Sign in with your email instead.',
			});
		}
		return this.auth.createSessionForUser(user, metadata);
	}
}

function normalizePhone(raw: string): string {
	const phone = toWhatsAppNumber(raw);
	if (!phone) {
		throw new BadRequestException({
			code: 'AUTH_INVALID_PHONE',
			message: 'Enter your mobile number, for example 0300 1234567.',
		});
	}
	return phone;
}
