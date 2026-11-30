import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';

import { DatabaseService } from '@/database/database.service';
import {
	type DocumentAudience,
	type DocumentKind,
	schoolDocumentChunks,
	schoolDocuments,
} from '@/database/schema';
import type { DocumentChunk } from './chunk-document';

@Injectable()
export class DocumentsRepository {
	constructor(private readonly database: DatabaseService) {}

	async create(
		input: {
			tenantId: string;
			title: string;
			kind: DocumentKind;
			audience: DocumentAudience;
			body: string;
			uploadedByMembershipId: string;
		},
		chunks: DocumentChunk[],
	) {
		return this.database.db.transaction(async (transaction) => {
			const [document] = await transaction.insert(schoolDocuments).values(input).returning();
			if (!document) throw new Error('Document insert returned no row');
			if (chunks.length > 0) {
				await transaction.insert(schoolDocumentChunks).values(
					chunks.map((chunk, ordinal) => ({
						tenantId: input.tenantId,
						documentId: document.id,
						ordinal,
						heading: chunk.heading,
						content: chunk.content,
						audience: input.audience,
					})),
				);
			}
			return document;
		});
	}

	async list(tenantId: string, audiences: DocumentAudience[]) {
		return this.database.db
			.select({
				id: schoolDocuments.id,
				title: schoolDocuments.title,
				kind: schoolDocuments.kind,
				audience: schoolDocuments.audience,
				createdAt: schoolDocuments.createdAt,
				passages: count(schoolDocumentChunks.id),
			})
			.from(schoolDocuments)
			.leftJoin(schoolDocumentChunks, eq(schoolDocumentChunks.documentId, schoolDocuments.id))
			.where(
				and(
					eq(schoolDocuments.tenantId, tenantId),
					inArray(schoolDocuments.audience, audiences),
					isNull(schoolDocuments.deletedAt),
				),
			)
			.groupBy(schoolDocuments.id)
			.orderBy(desc(schoolDocuments.createdAt));
	}

	/** Removes a document and its passages; returns whether there was one to remove. */
	async remove(tenantId: string, documentId: string, now: Date) {
		return this.database.db.transaction(async (transaction) => {
			const [row] = await transaction
				.update(schoolDocuments)
				.set({ deletedAt: now, updatedAt: now })
				.where(
					and(
						eq(schoolDocuments.id, documentId),
						eq(schoolDocuments.tenantId, tenantId),
						isNull(schoolDocuments.deletedAt),
					),
				)
				.returning({ id: schoolDocuments.id });
			if (!row) return false;
			await transaction
				.delete(schoolDocumentChunks)
				.where(eq(schoolDocumentChunks.documentId, documentId));
			return true;
		});
	}

	/**
	 * The passages that best match any of the words, best first. The school and the audience are
	 * filtered in the query itself, so a passage the asker may not read is never returned.
	 */
	async search(tenantId: string, audiences: DocumentAudience[], words: string[], limit = 5) {
		if (words.length === 0) return [];
		const query = sql`to_tsquery('english', ${words.join(' | ')})`;
		return this.database.db
			.select({
				documentId: schoolDocuments.id,
				title: schoolDocuments.title,
				heading: schoolDocumentChunks.heading,
				content: schoolDocumentChunks.content,
				rank: sql<number>`ts_rank_cd(${schoolDocumentChunks.search}, ${query})`,
			})
			.from(schoolDocumentChunks)
			.innerJoin(schoolDocuments, eq(schoolDocuments.id, schoolDocumentChunks.documentId))
			.where(
				and(
					eq(schoolDocumentChunks.tenantId, tenantId),
					inArray(schoolDocumentChunks.audience, audiences),
					isNull(schoolDocuments.deletedAt),
					sql`${schoolDocumentChunks.search} @@ ${query}`,
				),
			)
			.orderBy(sql`ts_rank_cd(${schoolDocumentChunks.search}, ${query}) desc`)
			.limit(limit);
	}
}
