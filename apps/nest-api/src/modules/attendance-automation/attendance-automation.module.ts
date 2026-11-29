import { Module } from '@nestjs/common';

import { AttendanceModule } from '@/modules/attendance/attendance.module';
import { MessagesModule } from '@/modules/messages/messages.module';
import { RulesModule } from '@/modules/rules/rules.module';
import { AttendanceAutomationRepository } from './attendance-automation.repository';
import { AttendanceAutomationService } from './attendance-automation.service';
import { AttendanceRulesWorkerService } from './attendance-rules-worker.service';

/** The attendance rules on a schedule: auto-mark absent and absence alerts to families. */
@Module({
	imports: [AttendanceModule, RulesModule, MessagesModule],
	providers: [
		AttendanceAutomationRepository,
		AttendanceAutomationService,
		AttendanceRulesWorkerService,
	],
	exports: [AttendanceAutomationService],
})
export class AttendanceAutomationModule {}
