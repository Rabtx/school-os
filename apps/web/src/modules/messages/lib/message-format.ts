import type {
	AlertDelivery,
	DeliveryStatus,
	MessageKind,
	ThreadMessage,
	ThreadSummary,
	Viewer,
} from "../types/messages.types";

/** "9:02" today, "Wed" this week, otherwise "12 Oct". */
export function listTime(iso: string, now: Date): string {
	const date = new Date(iso);
	if (date.toDateString() === now.toDateString()) {
		return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
	}
	const days = (now.getTime() - date.getTime()) / 86_400_000;
	if (days < 6) return date.toLocaleDateString(undefined, { weekday: "short" });
	return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

/** "Today · Thu, 8 Oct", "Yesterday", or the date, over each day's messages. */
export function dayHeading(iso: string, now: Date): string {
	const date = new Date(iso);
	const label = date.toLocaleDateString(undefined, {
		weekday: "short",
		day: "numeric",
		month: "short",
	});
	if (date.toDateString() === now.toDateString()) return `Today · ${label}`;
	const yesterday = new Date(now);
	yesterday.setDate(now.getDate() - 1);
	if (date.toDateString() === yesterday.toDateString()) return `Yesterday · ${label}`;
	return label;
}

/** Messages split by calendar day, oldest first. */
export function groupByDay(
	messages: ThreadMessage[],
): { day: string; messages: ThreadMessage[] }[] {
	const groups: { day: string; messages: ThreadMessage[] }[] = [];
	for (const message of messages) {
		const day = new Date(message.createdAt).toDateString();
		const last = groups.at(-1);
		if (last && last.day === day) last.messages.push(message);
		else groups.push({ day, messages: [message] });
	}
	return groups;
}

/** The list row's title: who the conversation is with, from the viewer's side. */
export function threadTitle(thread: ThreadSummary, viewer: Viewer): string {
	if (viewer === "family") return `About ${thread.student.name}`;
	const child = thread.student.name.split(" ")[0] ?? thread.student.name;
	return `${thread.guardian.name} · ${child}${thread.student.sectionName ? `, ${thread.student.sectionName}` : ""}`;
}

/**
 * Before the last line in the list: a guardian sees "You:" on their own; staff see "Replied:"
 * because any of them may have answered, or "Absence alert:" when the rules sent it.
 */
export function previewPrefix(thread: ThreadSummary, viewer: Viewer): string {
	if (viewer === "family") return thread.lastMessageDirection === "from_family" ? "You: " : "";
	if (thread.lastMessageKind === "absence_alert") return "Absence alert: ";
	if (thread.lastMessageKind === "privacy_notice") return "Privacy notice: ";
	if (thread.lastMessageKind === "request_update") return "Request update: ";
	return thread.lastMessageDirection === "to_family" ? "Replied: " : "";
}

/** "Father of Saad Javed · 7-B" under the thread header. */
export function guardianLine(thread: ThreadSummary): string {
	const relation = thread.guardian.relationship
		? `${thread.guardian.relationship[0]?.toUpperCase()}${thread.guardian.relationship.slice(1)}`
		: "Guardian";
	return `${relation} of ${thread.student.name}${thread.student.sectionName ? ` · ${thread.student.sectionName}` : ""}`;
}

const DELIVERY_LABEL: Record<NonNullable<ThreadMessage["delivery"]>["status"], string> = {
	queued: "waiting",
	sent: "sent",
	delivered: "delivered",
	read: "read",
	failed: "not delivered",
	skipped: "not sent",
};

/**
 * The line under a message: who, channel and time, and for what the viewer sent, whether it was
 * read in the app and how WhatsApp or SMS delivery went.
 */
export function messageMeta(
	message: ThreadMessage,
	hasAppAccount: boolean,
	viewer: Viewer = "school",
): string {
	const time = new Date(message.createdAt).toLocaleTimeString(undefined, {
		hour: "numeric",
		minute: "2-digit",
	});
	const channel =
		message.channel === "app" ? "School OS" : message.channel === "sms" ? "SMS" : "WhatsApp";
	const parts = [
		message.senderName && !message.mine ? message.senderName : null,
		`${channel} · ${time}`,
	];
	// A system message has no sender, but staff want to know whether it reached the family.
	const ours = message.mine || (viewer === "school" && message.kind !== "message");
	if (ours) {
		if (message.status === "read") parts.push("Read");
		else if (message.delivery) {
			const via = message.delivery.channel === "sms" ? "SMS" : "WhatsApp";
			parts.push(`${via} ${DELIVERY_LABEL[message.delivery.status]}`);
		} else if (message.direction === "to_family" && !hasAppAccount)
			parts.push("Waiting for WhatsApp");
		else parts.push("Sent");
	}
	return parts.filter(Boolean).join(" · ");
}

const ALERT_STATUS: Record<DeliveryStatus, string> = {
	queued: "Waiting",
	sent: "Sent",
	delivered: "Delivered",
	read: "Read",
	failed: "Not delivered",
	skipped: "Not sent",
};

export type AlertTone = "neutral" | "accent" | "success" | "warning" | "danger";

/** The WhatsApp or SMS column of the Alerts log: a short label and how worried to be. */
export function alertDeliveryBadge(delivery: AlertDelivery | null): {
	label: string;
	tone: AlertTone;
} | null {
	if (!delivery) return null;
	const tone: AlertTone =
		delivery.status === "read"
			? "success"
			: delivery.status === "failed" || delivery.status === "skipped"
				? "danger"
				: delivery.status === "queued"
					? "neutral"
					: "accent";
	return { label: ALERT_STATUS[delivery.status], tone };
}

/** "9:30 AM" for a time in the Alerts log. */
export function clockTime(iso: string): string {
	return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/** The label over a message the school's systems sent; null for one a person wrote. */
export function systemLabel(kind: MessageKind): string | null {
	if (kind === "absence_alert") return "Absence alert · WhatsApp template";
	if (kind === "privacy_notice") return "Privacy notice";
	if (kind === "request_update") return "Request update";
	return null;
}
