import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';

import { AppConfigService } from '@/config/app-config.service';
import { NoticesService } from './notices.service';

const TICK_MS = 60_000;

/** Sends scheduled notices when their time comes, checking once a minute. */
@Injectable()
export class NoticesSchedulerService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(NoticesSchedulerService.name);
	private timer: ReturnType<typeof setInterval> | null = null;
	private running = false;

	constructor(
		private readonly config: AppConfigService,
		private readonly notices: NoticesService,
	) {}

	onModuleInit() {
		if (!this.config.noticeSchedulerEnabled) {
			this.logger.log('Notice scheduler disabled');
			return;
		}
		this.timer = setInterval(() => void this.tick(), TICK_MS);
	}

	onModuleDestroy() {
		if (this.timer) clearInterval(this.timer);
		this.timer = null;
	}

	async tick() {
		if (this.running) return;
		this.running = true;
		try {
			const sent = await this.notices.sendDue();
			if (sent > 0) this.logger.log(`Sent ${sent} scheduled notices`);
		} catch (error) {
			this.logger.error('Scheduled notices pass failed', error as Error);
		} finally {
			this.running = false;
		}
	}
}
