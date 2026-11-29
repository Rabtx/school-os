export type MessageDirection = "to_family" | "from_family";
export type Viewer = "school" | "family";
/** Absence alerts and privacy notices are sent by the school's systems, not by a person. */
export type MessageKind = "message" | "absence_alert" | "privacy_notice" | "request_update";

export type ThreadSummary = {
	id: string;
	guardian: { id: string; name: string; relationship: string | null; hasAppAccount: boolean };
	student: { id: string; name: string; sectionName: string | null };
	needsReply: boolean;
	unread: number;
	lastMessageAt: string;
	lastMessagePreview: string;
	lastMessageDirection: MessageDirection;
	lastMessageKind: MessageKind;
};

export type ThreadList = { viewer: Viewer; threads: ThreadSummary[] };

export type ThreadMessage = {
	id: string;
	direction: MessageDirection;
	body: string;
	/** Absence alerts are sent by the school's attendance rules, not by a person. */
	kind: MessageKind;
	channel: "app" | "whatsapp" | "sms";
	status: "sent" | "delivered" | "read" | "failed";
	readAt: string | null;
	createdAt: string;
	senderName: string | null;
	mine: boolean;
	/** How it reached the family outside the app, once WhatsApp delivery ran. */
	delivery: {
		channel: "whatsapp" | "sms";
		status: "queued" | "sent" | "delivered" | "read" | "failed" | "skipped";
	} | null;
};

export type ThreadDetail = { viewer: Viewer; thread: ThreadSummary; messages: ThreadMessage[] };

export type Recipient = {
	guardianId: string;
	guardianName: string;
	relationship: string | null;
	hasAppAccount: boolean;
	studentId: string;
	studentName: string;
	sectionName: string | null;
};

export type DeliveryStatus = "queued" | "sent" | "delivered" | "read" | "failed" | "skipped";

export type AlertDelivery = {
	status: DeliveryStatus;
	error: string | null;
	sentAt: string | null;
	deliveredAt: string | null;
	readAt: string | null;
};

/** One absence alert in the Alerts log, with how WhatsApp and the SMS fallback went. */
export type AlertLogEntry = {
	id: string;
	threadId: string;
	sentAt: string;
	readInApp: boolean;
	replied: boolean;
	student: { id: string; name: string; sectionName: string | null };
	guardian: { id: string; name: string };
	whatsapp: AlertDelivery | null;
	sms: AlertDelivery | null;
};

export type AlertsLog = { date: string; alerts: AlertLogEntry[] };
