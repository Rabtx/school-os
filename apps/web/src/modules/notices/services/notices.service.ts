import { apiClient } from "@/lib/api/client";
import type {
	AudienceOptions,
	AudienceReach,
	InboxNotice,
	NoticeAudience,
	NoticeDetail,
	NoticeDraft,
	NoticeBanner,
	NoticeList,
	NoticesTab,
	NoticeTemplate,
} from "../types/notices.types";

const base = (tenantId: string) => `/tenants/${tenantId}/notices`;

export const noticesService = {
	list: (accessToken: string, tenantId: string, tab: NoticesTab) =>
		apiClient.get<NoticeList>(`${base(tenantId)}?tab=${tab}`, { accessToken }),
	get: (accessToken: string, tenantId: string, noticeId: string) =>
		apiClient.get<NoticeDetail>(`${base(tenantId)}/${encodeURIComponent(noticeId)}`, {
			accessToken,
		}),
	create: (accessToken: string, tenantId: string, draft: NoticeDraft) =>
		apiClient.post<NoticeDetail>(base(tenantId), draft, { accessToken }),
	update: (accessToken: string, tenantId: string, noticeId: string, draft: Partial<NoticeDraft>) =>
		apiClient.patch<NoticeDetail>(`${base(tenantId)}/${encodeURIComponent(noticeId)}`, draft, {
			accessToken,
		}),
	remove: (accessToken: string, tenantId: string, noticeId: string) =>
		apiClient.delete<{ deleted: boolean }>(`${base(tenantId)}/${encodeURIComponent(noticeId)}`, {
			accessToken,
		}),
	send: (accessToken: string, tenantId: string, noticeId: string) =>
		apiClient.post<NoticeDetail>(
			`${base(tenantId)}/${encodeURIComponent(noticeId)}/send`,
			{},
			{ accessToken },
		),
	schedule: (accessToken: string, tenantId: string, noticeId: string, sendAt: string) =>
		apiClient.post<NoticeDetail>(
			`${base(tenantId)}/${encodeURIComponent(noticeId)}/schedule`,
			{ sendAt },
			{ accessToken },
		),
	unschedule: (accessToken: string, tenantId: string, noticeId: string) =>
		apiClient.post<NoticeDetail>(
			`${base(tenantId)}/${encodeURIComponent(noticeId)}/unschedule`,
			{},
			{ accessToken },
		),
	endBanner: (accessToken: string, tenantId: string, noticeId: string) =>
		apiClient.post<NoticeDetail>(
			`${base(tenantId)}/${encodeURIComponent(noticeId)}/banner/end`,
			{},
			{ accessToken },
		),
	banners: (accessToken: string, tenantId: string) =>
		apiClient.get<{ banners: NoticeBanner[] }>(`${base(tenantId)}/banners`, { accessToken }),
	dismissBanner: (accessToken: string, tenantId: string, noticeId: string) =>
		apiClient.post<{ dismissed: boolean }>(
			`${base(tenantId)}/${encodeURIComponent(noticeId)}/banner/dismiss`,
			{},
			{ accessToken },
		),
	templates: (accessToken: string, tenantId: string) =>
		apiClient.get<{ templates: NoticeTemplate[] }>(`${base(tenantId)}/templates`, { accessToken }),
	createTemplate: (
		accessToken: string,
		tenantId: string,
		input: { name: string; title: string; body: string },
	) => apiClient.post<NoticeTemplate>(`${base(tenantId)}/templates`, input, { accessToken }),
	deleteTemplate: (accessToken: string, tenantId: string, templateId: string) =>
		apiClient.delete<{ deleted: boolean }>(
			`${base(tenantId)}/templates/${encodeURIComponent(templateId)}`,
			{ accessToken },
		),
	audienceOptions: (accessToken: string, tenantId: string) =>
		apiClient.get<AudienceOptions>(`${base(tenantId)}/audience-options`, { accessToken }),
	preview: (accessToken: string, tenantId: string, audience: NoticeAudience) =>
		apiClient.post<{ label: string; reach: AudienceReach }>(
			`${base(tenantId)}/audience-preview`,
			{ audience },
			{ accessToken },
		),
	inbox: (accessToken: string, tenantId: string) =>
		apiClient.get<{ notices: InboxNotice[] }>(`${base(tenantId)}/inbox`, { accessToken }),
	read: (accessToken: string, tenantId: string, noticeId: string) =>
		apiClient.post<{ read: boolean }>(
			`${base(tenantId)}/${encodeURIComponent(noticeId)}/read`,
			{},
			{ accessToken },
		),
};
