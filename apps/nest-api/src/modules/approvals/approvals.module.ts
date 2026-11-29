import { Module, type OnModuleInit } from '@nestjs/common';

import { AssessmentsModule } from '@/modules/assessments/assessments.module';
import { AttendanceModule } from '@/modules/attendance/attendance.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { MembershipsModule } from '@/modules/memberships/memberships.module';
import { MessagesModule } from '@/modules/messages/messages.module';
import { NoticesModule } from '@/modules/notices/notices.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { OutboxDispatchService } from '@/modules/notifications/outbox-dispatch.service';
import { TenantsModule } from '@/modules/tenants/tenants.module';
import { ApprovalDecidedOutboxHandler } from './approval-decided.handler';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsRegistry } from './approvals.registry';
import { ApprovalsRepository } from './approvals.repository';
import { ApprovalsService } from './approvals.service';
import { AttendanceChangeHandler } from './handlers/attendance-change.handler';
import { LeaveContextRepository } from './handlers/leave-context.repository';
import { LeaveHandler } from './handlers/leave.handler';
import { MarksChangeHandler } from './handlers/marks-change.handler';
import { NoticeHandler } from './handlers/notice.handler';

@Module({
	imports: [
		AuthModule,
		MembershipsModule,
		TenantsModule,
		AttendanceModule,
		AssessmentsModule,
		NoticesModule,
		MessagesModule,
		NotificationsModule,
	],
	controllers: [ApprovalsController],
	providers: [
		ApprovalsRepository,
		ApprovalsRegistry,
		ApprovalsService,
		AttendanceChangeHandler,
		LeaveContextRepository,
		LeaveHandler,
		MarksChangeHandler,
		NoticeHandler,
		ApprovalDecidedOutboxHandler,
	],
	exports: [ApprovalsService],
})
export class ApprovalsModule implements OnModuleInit {
	constructor(
		private readonly dispatch: OutboxDispatchService,
		private readonly decided: ApprovalDecidedOutboxHandler,
	) {}

	/** The outbox hands decisions back here once they are final. */
	onModuleInit() {
		this.dispatch.register(this.decided);
	}
}
