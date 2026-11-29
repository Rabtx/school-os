import * as z from 'zod';

import { noticeAudienceSchema } from './notice-audience';

export const noticeDraftSchema = z
	.object({
		title: z.string().trim().min(1, 'Give the notice a title').max(160),
		body: z.string().trim().min(1, 'Write the notice').max(4000),
		audience: noticeAudienceSchema,
		/** Also a banner on every screen for the audience, until `bannerUntil`. */
		showAsBanner: z.boolean().optional(),
		bannerUntil: z.iso.datetime({ offset: true }).nullable().optional(),
		importance: z.enum(['normal', 'urgent']).optional(),
	})
	.strict();
export type NoticeDraftInput = z.infer<typeof noticeDraftSchema>;

export const updateNoticeSchema = noticeDraftSchema.partial().strict();
export type UpdateNoticeInput = z.infer<typeof updateNoticeSchema>;

export const listNoticesQuerySchema = z.object({
	tab: z.enum(['sent', 'scheduled', 'drafts']).default('sent'),
});
export type ListNoticesQuery = z.infer<typeof listNoticesQuerySchema>;

export const audiencePreviewSchema = z.object({ audience: noticeAudienceSchema }).strict();
export type AudiencePreviewInput = z.infer<typeof audiencePreviewSchema>;

export const scheduleNoticeSchema = z.object({ sendAt: z.iso.datetime({ offset: true }) }).strict();
export type ScheduleNoticeInput = z.infer<typeof scheduleNoticeSchema>;

export const noticeTemplateSchema = z
	.object({
		name: z.string().trim().min(1, 'Name the template').max(80),
		title: z.string().trim().min(1).max(160),
		body: z.string().trim().min(1).max(4000),
	})
	.strict();
export type NoticeTemplateInput = z.infer<typeof noticeTemplateSchema>;
