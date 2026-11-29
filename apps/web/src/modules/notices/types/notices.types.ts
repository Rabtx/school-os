export type NoticeAudience =
	| { kind: "all_parents" }
	| { kind: "sections"; sectionIds: string[] }
	| { kind: "staff" }
	| { kind: "everyone" };

export type NoticeStatus = "draft" | "pending_approval" | "scheduled" | "sent";
export type NoticeImportance = "normal" | "urgent";

export type AudienceReach = { parents: number; parentsOnApp: number; staff: number; total: number };

export type NoticeItem = {
	id: string;
	title: string;
	body: string;
	audience: NoticeAudience;
	audienceLabel: string;
	status: NoticeStatus;
	author: string | null;
	createdAt: string;
	sentAt: string | null;
	recipientCount: number;
	readCount: number;
	onAppCount: number;
	/** Also a banner on every screen for the audience, until `bannerUntil` (or ended). */
	showAsBanner: boolean;
	bannerUntil: string | null;
	importance: NoticeImportance;
	/** When a scheduled notice sends itself. */
	scheduledFor: string | null;
};

export type NoticeDetail = NoticeItem & { canSendDirectly: boolean; reach: AudienceReach | null };

export type NoticeList = {
	canSendDirectly: boolean;
	notices: NoticeItem[];
	totals: { sent: number; scheduled: number; drafts: number; notRead: number };
};

export type AudienceOptions = {
	canReachEveryone: boolean;
	sections: { id: string; name: string; campusName: string; families: number }[];
};

export type InboxNotice = {
	id: string;
	title: string;
	body: string;
	sentAt: string | null;
	from: string | null;
	readAt: string | null;
};

export type NoticeDraft = {
	title: string;
	body: string;
	audience: NoticeAudience;
	showAsBanner?: boolean;
	bannerUntil?: string | null;
	importance?: NoticeImportance;
};

export type NoticeTemplate = {
	id: string;
	name: string;
	title: string;
	body: string;
	createdAt: string;
};

/** A banner showing at the top of every screen right now. */
export type NoticeBanner = {
	id: string;
	title: string;
	body: string;
	importance: NoticeImportance;
	until: string | null;
	sentAt: string | null;
};

export type NoticesTab = "sent" | "scheduled" | "drafts";
