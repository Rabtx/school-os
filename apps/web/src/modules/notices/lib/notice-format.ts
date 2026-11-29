import type { AudienceReach, NoticeItem } from "../types/notices.types";

/** Share of recipients who opened it, or null before anyone was reached. */
export function readRate(notice: Pick<NoticeItem, "readCount" | "recipientCount">): number | null {
	if (notice.recipientCount === 0) return null;
	return Math.round((notice.readCount / notice.recipientCount) * 100);
}

/** "238 people · 12 on School OS", the reach line under a draft. */
export function reachLine(reach: AudienceReach): string {
	const parts = [`${reach.total} ${reach.total === 1 ? "person" : "people"}`];
	if (reach.parents > 0) {
		const later = reach.parents - reach.parentsOnApp;
		parts.push(
			`${reach.parentsOnApp} ${reach.parentsOnApp === 1 ? "parent" : "parents"} on School OS${later > 0 ? `, ${later} by WhatsApp once connected` : ""}`,
		);
	}
	if (reach.staff > 0) parts.push(`${reach.staff} staff`);
	return parts.join(" · ");
}

export const STATUS_LABEL: Record<NoticeItem["status"], string> = {
	draft: "Draft",
	pending_approval: "Waiting for approval",
	scheduled: "Scheduled",
	sent: "Sent",
};

/** "Sent 29 Oct, 9:02" or "Saved 29 Oct". */
export function whenLabel(notice: Pick<NoticeItem, "sentAt" | "createdAt">): string {
	const iso = notice.sentAt ?? notice.createdAt;
	const date = new Date(iso);
	const day = date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
	if (!notice.sentAt) return `Saved ${day}`;
	return `Sent ${day}, ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
}

const shortDateTime = (date: Date) =>
	`${date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;

/** "Sends Tue 1 Dec, 9:00 AM" for a scheduled notice. */
export function scheduleLabel(iso: string): string {
	return `Sends ${shortDateTime(new Date(iso))}`;
}

/** "Banner until Tue 1 Dec, 12:00 PM", "Banner until ended", or "Banner ended". */
export function bannerLabel(notice: Pick<NoticeItem, "showAsBanner" | "bannerUntil">, now: Date) {
	if (!notice.showAsBanner) return null;
	if (!notice.bannerUntil) return "Banner until ended";
	const until = new Date(notice.bannerUntil);
	return until.getTime() <= now.getTime() ? "Banner ended" : `Banner until ${shortDateTime(until)}`;
}

const pad = (value: number) => String(value).padStart(2, "0");

/** A Date as a `datetime-local` input value in the viewer's time zone. */
export function toLocalInput(date: Date): string {
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A `datetime-local` value as an ISO time, or null when it is empty or invalid. */
export function fromLocalInput(value: string): string | null {
	if (!value) return null;
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
