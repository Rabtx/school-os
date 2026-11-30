import { Injectable } from '@nestjs/common';

import type { AssistantContext, AssistantTool } from './assistant.tool';
import { AcademicsTools } from './tools/academics.tools';
import { CommunicationTools } from './tools/communication.tools';
import { CourseworkTools } from './tools/coursework.tools';
import { DocumentsTools } from './tools/documents.tools';
import { SchoolTools } from './tools/school.tools';
import { StudentsTools } from './tools/students.tools';

/**
 * Every tool the assistant has, in a fixed order (a stable tool list keeps the prompt cache warm).
 * A person is offered only the tools for their role; the services behind them check again.
 */
@Injectable()
export class AssistantRegistry {
	private readonly all: AssistantTool[];

	constructor(
		school: SchoolTools,
		students: StudentsTools,
		academics: AcademicsTools,
		coursework: CourseworkTools,
		communication: CommunicationTools,
		documents: DocumentsTools,
	) {
		this.all = [
			...school.tools(),
			...students.tools(),
			...academics.tools(),
			...coursework.tools(),
			...communication.tools(),
			...documents.tools(),
		];
	}

	forContext(context: Pick<AssistantContext, 'leadership'>): AssistantTool[] {
		return this.all.filter((tool) => tool.audience === 'staff' || context.leadership);
	}

	find(name: string): AssistantTool | undefined {
		return this.all.find((tool) => tool.name === name);
	}
}
