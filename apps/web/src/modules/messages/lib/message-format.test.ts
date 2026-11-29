import { describe, expect, it } from "vitest";
import type { ThreadMessage, ThreadSummary } from "../types/messages.types";
import {
	alertDeliveryBadge,
	groupByDay,
	guardianLine,
	messageMeta,
	previewPrefix,
	systemLabel,
	threadTitle,
} from "./message-format";

const thread: ThreadSummary = {
	id: "t",
	guardian: { id: "g", name: "Javed Akhtar", relationship: "father", hasAppAccount: true },
	student: { id: "s", name: "Saad Javed", sectionName: "7-B" },
	needsReply: true,
	unread: 1,
	lastMessageAt: "2026-10-29T09:02:00Z",
	lastMessagePreview: "He has fever",
	lastMessageDirection: "from_family",
	lastMessageKind: "message",
};

const message = (overrides: Partial<ThreadMessage>): ThreadMessage => ({
	id: "m",
	direction: "to_family",
	body: "Hi",
	kind: "message",
	channel: "app",
	status: "sent",
	readAt: null,
	createdAt: "2026-10-29T09:02:00Z",
	senderName: "Sana Iqbal",
	mine: true,
	delivery: null,
	...overrides,
});

describe("message format", () => {
	it("titles a thread from each side", () => {
		expect(threadTitle(thread, "school")).toBe("Javed Akhtar · Saad, 7-B");
		expect(threadTitle(thread, "family")).toBe("About Saad Javed");
		expect(guardianLine(thread)).toBe("Father of Saad Javed · 7-B");
		expect(previewPrefix(thread, "family")).toBe("You: ");
		expect(previewPrefix(thread, "school")).toBe("");
		expect(
			previewPrefix(
				{ ...thread, lastMessageDirection: "to_family", lastMessageKind: "absence_alert" },
				"school",
			),
		).toBe("Absence alert: ");
		expect(systemLabel("privacy_notice")).toBe("Privacy notice");
		expect(systemLabel("message")).toBeNull();
		expect(previewPrefix({ ...thread, lastMessageDirection: "to_family" }, "school")).toBe(
			"Replied: ",
		);
	});

	it("groups messages by day", () => {
		const groups = groupByDay([
			message({ id: "a", createdAt: "2026-10-28T09:00:00" }),
			message({ id: "b", createdAt: "2026-10-29T08:00:00" }),
			message({ id: "c", createdAt: "2026-10-29T10:00:00" }),
		]);
		expect(groups.map((group) => group.messages.map((item) => item.id))).toEqual([
			["a"],
			["b", "c"],
		]);
	});

	it("says whether what you sent was read, or waits for WhatsApp", () => {
		expect(messageMeta(message({ status: "read" }), true)).toMatch(/School OS · .* · Read$/);
		expect(messageMeta(message({}), true)).toMatch(/Sent$/);
		expect(messageMeta(message({}), false)).toMatch(/Waiting for WhatsApp$/);
		expect(
			messageMeta(message({ delivery: { channel: "whatsapp", status: "delivered" } }), false),
		).toMatch(/WhatsApp delivered$/);
		expect(messageMeta(message({ delivery: { channel: "sms", status: "sent" } }), false)).toMatch(
			/SMS sent$/,
		);
		expect(
			messageMeta(message({ mine: false, direction: "from_family", senderName: "Javed" }), true),
		).toMatch(/^Javed · School OS/);
	});

	it("shows staff how an absence alert went, but not the family", () => {
		const alert = message({
			kind: "absence_alert",
			mine: false,
			senderName: null,
			channel: "whatsapp",
			delivery: { channel: "sms", status: "delivered" },
		});
		expect(messageMeta(alert, true, "school")).toContain("SMS delivered");
		expect(messageMeta(alert, true, "family")).not.toContain("delivered");
	});

	it("labels alert deliveries for the log", () => {
		const base = { error: null, sentAt: null, deliveredAt: null, readAt: null };
		expect(alertDeliveryBadge(null)).toBeNull();
		expect(alertDeliveryBadge({ ...base, status: "read" })).toEqual({
			label: "Read",
			tone: "success",
		});
		expect(alertDeliveryBadge({ ...base, status: "skipped" })).toEqual({
			label: "Not sent",
			tone: "danger",
		});
	});
});
