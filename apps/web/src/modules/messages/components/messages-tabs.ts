import type { ListPageTab } from "@/components/list-page";

/** Messages tabs (Figma `77:66449`). The Alerts log is for leadership. */
export function messagesTabs(active: "inbox" | "alerts", isLeadership: boolean): ListPageTab[] {
	const tabs: ListPageTab[] = [
		{ label: "Inbox", href: "/admin/messages", active: active === "inbox" },
	];
	if (isLeadership) {
		tabs.push({ label: "Alerts log", href: "/admin/messages/alerts", active: active === "alerts" });
	}
	return tabs;
}
