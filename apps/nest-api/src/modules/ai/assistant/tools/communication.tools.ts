import { BadRequestException, Injectable } from '@nestjs/common';
import * as z from 'zod';

import type { NoticeAudience } from '@/database/schema';
import { AcademicService } from '@/modules/academic/academic.service';
import { MessagesService } from '@/modules/messages/messages.service';
import { NoticesService } from '@/modules/notices/notices.service';
import { StudentsService } from '@/modules/students/students.service';
import { AssistantRepository } from '../assistant.repository';
import { type AssistantContext, type AssistantTool, readTool, writeTool } from '../assistant.tool';
import { shortDate } from './format';

const audienceInput = z.enum(['all_parents', 'classes', 'staff', 'everyone']);

const AUDIENCE_LABEL: Record<z.infer<typeof audienceInput>, string> = {
	all_parents: 'All parents',
	classes: 'Parents of',
	staff: 'Staff',
	everyone: 'Everyone',
};

/** Notices and messages to families. Writing anything is only ever proposed. */
@Injectable()
export class CommunicationTools {
	constructor(
		private readonly notices: NoticesService,
		private readonly messages: MessagesService,
		private readonly students: StudentsService,
		private readonly academic: AcademicService,
		private readonly examples: AssistantRepository,
	) {}

	tools(): AssistantTool[] {
		return [this.writingExamples(), this.listNotices(), this.draftNotice(), this.messageFamily()];
	}

	private writingExamples() {
		return readTool({
			name: 'writing_examples',
			audience: 'staff',
			status: 'Reading how your school writes…',
			description:
				'How this school writes to families: its latest sent notices, and drafts of yours that staff rewrote before sending. Call it before drafting a notice or a message and match that tone, length and wording.',
			input: z.object({}).strict(),
			run: async (context) => {
				const [recent, corrected] = await Promise.all([
					this.examples.recentSentNotices(context.tenantId),
					this.examples.correctedDrafts(context.tenantId),
				]);
				return {
					data: {
						recentNotices: recent,
						rewrittenDrafts: corrected.map((row) => ({
							yourDraft: row.draft,
							whatWasSent: `${row.title}\n\n${row.body}`,
						})),
					},
					blocks: [],
				};
			},
		});
	}

	private listNotices() {
		return readTool({
			name: 'list_notices',
			status: 'Checking notices…',
			audience: 'staff',
			description:
				'Notices that were sent, are scheduled, or are drafts, with how many families read them.',
			input: z.object({ tab: z.enum(['sent', 'scheduled', 'drafts']).default('sent') }).strict(),
			run: async (context, input) => {
				const { notices } = await this.notices.list(context.userId, context.tenantId, {
					tab: input.tab,
				});
				const shown = notices.slice(0, 15);
				return {
					data: {
						notices: shown.map((notice) => ({
							id: notice.id,
							title: notice.title,
							audience: notice.audienceLabel,
							status: notice.status,
							sentAt: notice.sentAt,
							scheduledFor: notice.scheduledFor,
							read: notice.readCount,
							recipients: notice.recipientCount,
						})),
					},
					blocks:
						shown.length === 0
							? []
							: [
									{
										type: 'table',
										title: 'Notices',
										columns: ['Title', 'To', 'When', 'Read'],
										rows: shown.map((notice) => ({
											cells: [
												notice.title,
												notice.audienceLabel,
												shortDate(notice.sentAt ?? notice.scheduledFor ?? notice.createdAt),
												notice.status === 'sent'
													? `${notice.readCount} of ${notice.recipientCount}`
													: '—',
											],
											href: `/admin/notices?tab=${input.tab}`,
										})),
										total: notices.length,
									},
								],
				};
			},
		});
	}

	private async resolveAudience(
		context: AssistantContext,
		audience: z.infer<typeof audienceInput>,
		classNames: string[] | undefined,
	): Promise<{ audience: NoticeAudience; label: string }> {
		if (audience !== 'classes')
			return { audience: { kind: audience }, label: AUDIENCE_LABEL[audience] };
		const { sections } = await this.academic.listSections(context.userId, context.tenantId);
		const wanted = (classNames ?? []).map(normalise);
		const picked = sections.filter((section) => wanted.includes(normalise(section.name)));
		const missing = wanted.filter(
			(name) => !picked.some((section) => normalise(section.name) === name),
		);
		if (picked.length === 0 || missing.length > 0) {
			throw new BadRequestException({
				code: 'AI_CLASS_NOT_FOUND',
				message: `No class called ${missing.join(', ') || 'that'}. Classes: ${sections.map((s) => s.name).join(', ')}`,
			});
		}
		return {
			audience: { kind: 'sections', sectionIds: picked.map((section) => section.id) },
			label: `Parents of ${picked.map((section) => section.name).join(', ')}`,
		};
	}

	private draftNotice() {
		const input = z
			.object({
				title: z.string().trim().min(1).max(160),
				body: z.string().trim().min(1).max(4000),
				audience: audienceInput,
				classNames: z
					.array(z.string().trim().min(1).max(40))
					.max(50)
					.optional()
					.describe("Class names such as '7-B' when the audience is 'classes'"),
			})
			.strict();
		return writeTool({
			name: 'draft_notice',
			status: 'Drafting the notice…',
			audience: 'staff',
			description:
				'Propose a notice. The person sees it and confirms; then it is saved as a draft they can send from Notices. Write it in plain words a parent understands.',
			input,
			describe: async (context, value) => {
				const { label } = await this.resolveAudience(context, value.audience, value.classNames);
				return {
					title: `Draft notice: ${value.title}`,
					facts: [
						{ label: 'To', value: label },
						{ label: 'Notice', value: value.body },
					],
					confirmLabel: 'Save draft',
				};
			},
			execute: async (context, value) => {
				const { audience } = await this.resolveAudience(context, value.audience, value.classNames);
				const notice = await this.notices.create(context.userId, context.tenantId, {
					title: value.title,
					body: value.body,
					audience,
				});
				return {
					summary: `Saved "${notice.title}" as a draft.`,
					href: '/admin/notices?tab=drafts',
					example: { kind: 'notice', refId: notice.id, draft: `${value.title}\n\n${value.body}` },
				};
			},
		});
	}

	private messageFamily() {
		const input = z
			.object({
				studentId: z.string().uuid(),
				guardianId: z.string().uuid().describe('From student_record'),
				body: z.string().trim().min(1).max(2000),
			})
			.strict();
		const recipient = async (context: AssistantContext, value: z.infer<typeof input>) => {
			const { student, guardians } = await this.students.getStudent(
				context.userId,
				context.tenantId,
				value.studentId,
			);
			const guardian = guardians.find((link) => link.guardianId === value.guardianId);
			if (!guardian) {
				throw new BadRequestException({
					code: 'AI_GUARDIAN_NOT_LINKED',
					message: `That guardian is not linked to ${student.fullName}.`,
				});
			}
			return { student, guardian };
		};
		return writeTool({
			name: 'message_family',
			status: 'Writing the message…',
			audience: 'staff',
			description:
				"Propose a message to one of a student's guardians. The person reads it and confirms before it is sent on the app, WhatsApp or SMS.",
			input,
			describe: async (context, value) => {
				const { student, guardian } = await recipient(context, value);
				return {
					title: `Message ${guardian.guardian.fullName}`,
					facts: [
						{ label: 'About', value: student.fullName },
						{
							label: 'To',
							value: [guardian.guardian.fullName, guardian.guardian.phone]
								.filter(Boolean)
								.join(' · '),
						},
						{ label: 'Message', value: value.body },
					],
					confirmLabel: 'Send message',
				};
			},
			execute: async (context, value) => {
				const { guardian } = await recipient(context, value);
				await this.messages.startThread(context.userId, context.tenantId, value);
				return { summary: `Sent to ${guardian.guardian.fullName}.`, href: '/admin/messages' };
			},
		});
	}
}

function normalise(name: string): string {
	return name.toLowerCase().replace(/\s+/g, '');
}
