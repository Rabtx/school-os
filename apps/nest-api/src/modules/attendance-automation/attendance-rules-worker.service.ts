import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';

import { AppConfigService } from '@/config/app-config.service';
import { AttendanceAutomationService } from './attendance-automation.service';

/** Runs the scheduled attendance rules every minute; each school's rules decide what is due. */
@Injectable()
export class AttendanceRulesWorkerService implements OnModuleInit, OnModuleDestroy {
	private readonly logger = new Logger(AttendanceRulesWorkerService.name);
	private timer: ReturnType<typeof setInterval> | null = null;
	private running = false;

	constructor(
		private readonly config: AppConfigService,
		private readonly automation: AttendanceAutomationService,
	) {}

	onModuleInit() {
		if (!this.config.attendanceRulesWorkerEnabled) {
			this.logger.log('Attendance rules worker disabled');
			return;
		}
		this.logger.log(
			`Attendance rules worker started (every ${this.config.attendanceRulesIntervalMs}ms)`,
		);
		this.timer = setInterval(() => void this.tick(), this.config.attendanceRulesIntervalMs);
	}

	onModuleDestroy() {
		if (this.timer) clearInterval(this.timer);
		this.timer = null;
	}

	async tick() {
		if (this.running) return;
		this.running = true;
		try {
			await this.automation.runAll();
		} catch (error) {
			this.logger.error('Attendance rules pass failed', error as Error);
		} finally {
			this.running = false;
		}
	}
}
