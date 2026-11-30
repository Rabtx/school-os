import {
	BadRequestException,
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import * as z from 'zod';

import type { DocumentAudience } from '@/database/schema';
import { hasManagementRole } from '@/modules/memberships/membership-roles';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { chunkDocument } from './chunk-document';
import { DocumentsRepository } from './documents.repository';

export const createDocumentSchema = z
	.object({
		title: z.string().trim().min(1).max(160),
		kind: z.enum(['handbook', 'fee_policy', 'syllabus', 'policy', 'other']),
		audience: z.enum(['staff', 'leadership']),
		body: z.string().trim().min(20, 'Paste the text of the document').max(200_000),
	})
	.strict();
export type CreateDocumentInput = z.infer<typeof createDocumentSchema>;

/** Words worth searching for: letters and digits, in any script. */
export function searchWords(query: string): string[] {
	return [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])].slice(0, 12);
}

/**
 * The school's own documents (handbook, fee policy, syllabus), kept as passages the assistant
 * quotes. Leadership adds and removes them; staff may read staff documents through the assistant.
 */
@Injectable()
export class DocumentsService {
	constructor(
		private readonly documents: DocumentsRepository,
		private readonly membershipAccess: MembershipsService,
	) {}

	/** Which documents this person may read. */
	async audiences(userId: string, tenantId: string): Promise<DocumentAudience[]> {
		const { leadership } = await this.member(userId, tenantId);
		return leadership ? ['staff', 'leadership'] : ['staff'];
	}

	async list(userId: string, tenantId: string) {
		const audiences = await this.audiences(userId, tenantId);
		const rows = await this.documents.list(tenantId, audiences);
		return {
			documents: rows.map((row) => ({
				id: row.id,
				title: row.title,
				kind: row.kind,
				audience: row.audience,
				passages: row.passages,
				createdAt: row.createdAt.toISOString(),
			})),
		};
	}

	async create(userId: string, tenantId: string, input: CreateDocumentInput) {
		const { membership } = await this.requireLeadership(userId, tenantId);
		const chunks = chunkDocument(input.body);
		if (chunks.length === 0) {
			throw new BadRequestException({
				code: 'DOCUMENT_EMPTY',
				message: 'The document has no text.',
			});
		}
		const document = await this.documents.create(
			{ tenantId, ...input, uploadedByMembershipId: membership.id },
			chunks,
		);
		return { id: document.id, title: document.title, passages: chunks.length };
	}

	async remove(userId: string, tenantId: string, documentId: string, now = new Date()) {
		await this.requireLeadership(userId, tenantId);
		if (!(await this.documents.remove(tenantId, documentId, now))) {
			throw new NotFoundException({ code: 'DOCUMENT_NOT_FOUND', message: 'Document not found' });
		}
	}

	async search(userId: string, tenantId: string, query: string) {
		const audiences = await this.audiences(userId, tenantId);
		return this.documents.search(tenantId, audiences, searchWords(query));
	}

	private async member(userId: string, tenantId: string) {
		const membership = await this.membershipAccess.requireActiveMembership(userId, tenantId);
		const roles = await this.membershipAccess.listRoleCodes(membership.id, membership.role);
		if (roles.every((role) => role === 'parent' || role === 'student')) {
			throw new ForbiddenException({
				code: 'DOCUMENTS_FORBIDDEN',
				message: 'School documents are for staff.',
			});
		}
		return { membership, leadership: hasManagementRole(roles) };
	}

	private async requireLeadership(userId: string, tenantId: string) {
		const member = await this.member(userId, tenantId);
		if (!member.leadership) {
			throw new ForbiddenException({
				code: 'DOCUMENTS_FORBIDDEN',
				message: 'Only school leadership can add or remove documents.',
			});
		}
		return member;
	}
}
