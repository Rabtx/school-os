import { Injectable } from '@nestjs/common';
import * as z from 'zod';

import { DocumentsService } from '../../documents/documents.service';
import { type AssistantTool, readTool } from '../assistant.tool';

const EXCERPT_CHARS = 280;

/** The school's own documents, searched with the asker's access. */
@Injectable()
export class DocumentsTools {
	constructor(private readonly documents: DocumentsService) {}

	tools(): AssistantTool[] {
		return [this.searchDocuments()];
	}

	private searchDocuments() {
		return readTool({
			name: 'search_school_documents',
			audience: 'staff',
			status: 'Reading school documents…',
			description:
				"Search the school's own documents (handbook, fee policy, syllabus, policies) for passages about a question, such as uniform rules, late fees or leave policy. Answer only from the passages and cite them as [1], [2]. If nothing comes back, say the school's documents do not cover it.",
			input: z
				.object({
					query: z.string().trim().min(2).max(200).describe('Key words, e.g. "late fee fine"'),
				})
				.strict(),
			run: async (context, input) => {
				const passages = await this.documents.search(context.userId, context.tenantId, input.query);
				return {
					data:
						passages.length === 0
							? { passages: [], note: 'Nothing in the school documents matches.' }
							: {
									passages: passages.map((passage, index) => ({
										cite: index + 1,
										document: passage.title,
										section: passage.heading,
										text: passage.content,
									})),
								},
					blocks:
						passages.length === 0
							? []
							: [
									{
										type: 'sources',
										items: passages.map((passage, index) => ({
											cite: index + 1,
											title: passage.title,
											section: passage.heading ?? undefined,
											excerpt:
												passage.content.length > EXCERPT_CHARS
													? `${passage.content.slice(0, EXCERPT_CHARS)}…`
													: passage.content,
										})),
									},
								],
				};
			},
		});
	}
}
