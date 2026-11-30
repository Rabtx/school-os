import { Module } from '@nestjs/common';

import { AcademicModule } from '@/modules/academic/academic.module';
import { ApprovalsModule } from '@/modules/approvals/approvals.module';
import { AssessmentsModule } from '@/modules/assessments/assessments.module';
import { AttendanceModule } from '@/modules/attendance/attendance.module';
import { GradebookModule } from '@/modules/gradebook/gradebook.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { HomeworkModule } from '@/modules/homework/homework.module';
import { MembershipsModule } from '@/modules/memberships/memberships.module';
import { MessagesModule } from '@/modules/messages/messages.module';
import { NoticesModule } from '@/modules/notices/notices.module';
import { ReportsModule } from '@/modules/reports/reports.module';
import { RulesModule } from '@/modules/rules/rules.module';
import { StudentsModule } from '@/modules/students/students.module';
import { TenantsModule } from '@/modules/tenants/tenants.module';
import { TimetableModule } from '@/modules/timetable/timetable.module';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { AssistantRegistry } from './assistant/assistant.registry';
import { AssistantRepository } from './assistant/assistant.repository';
import { AiSettingsRepository } from './assistant/ai-settings.repository';
import { AiSettingsService } from './assistant/ai-settings.service';
import { AssistantService } from './assistant/assistant.service';
import { TodayService } from './assistant/today.service';
import { AcademicsTools } from './assistant/tools/academics.tools';
import { CommunicationTools } from './assistant/tools/communication.tools';
import { CourseworkTools } from './assistant/tools/coursework.tools';
import { SchoolTools } from './assistant/tools/school.tools';
import { StudentsTools } from './assistant/tools/students.tools';
import { claudeClientProvider } from './claude.client';
import { DocumentsRepository } from './documents/documents.repository';
import { DocumentsService } from './documents/documents.service';
import { DocumentsTools } from './assistant/tools/documents.tools';

@Module({
	imports: [
		AuthModule,
		TenantsModule,
		MembershipsModule,
		RulesModule,
		AcademicModule,
		ApprovalsModule,
		AssessmentsModule,
		AttendanceModule,
		GradebookModule,
		HomeworkModule,
		MessagesModule,
		NoticesModule,
		ReportsModule,
		StudentsModule,
		TimetableModule,
	],
	controllers: [AiController],
	providers: [
		claudeClientProvider,
		AiService,
		AssistantService,
		TodayService,
		AssistantRepository,
		AssistantRegistry,
		SchoolTools,
		StudentsTools,
		AcademicsTools,
		CourseworkTools,
		CommunicationTools,
		DocumentsTools,
		DocumentsRepository,
		DocumentsService,
		AiSettingsRepository,
		AiSettingsService,
	],
	exports: [AiService],
})
export class AiModule {}
