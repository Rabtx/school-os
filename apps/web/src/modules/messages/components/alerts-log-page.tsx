"use client";

import { Badge } from "@rabtx/ui/badge";
import { FilterPill } from "@rabtx/ui/filter-pill";
import { DatePicker } from "@school-os/ui/components/date-picker";
import Link from "next/link";
import { useState } from "react";
import {
	DataTable,
	type DataTableColumn,
	DataTableFooterBar,
	useClientDataTable,
} from "@/components/data-table";
import { ListPage } from "@/components/list-page";
import { ErrorState, NoAccess } from "@/components/states";
import { PermissionCodes, usePermissions, useTenantContext } from "@/modules/tenants";
import { useAlertsQuery } from "../hooks/use-messages";
import { alertDeliveryBadge, clockTime } from "../lib/message-format";
import type { AlertDelivery, AlertLogEntry } from "../types/messages.types";
import { messagesTabs } from "./messages-tabs";

const PILL_CONTROL =
	"h-full min-w-[140px] rounded-none border-0 bg-transparent font-medium text-[13px] text-dashboard-text-primary shadow-none dark:bg-transparent";

function DeliveryCell({ delivery, empty }: { delivery: AlertDelivery | null; empty: string }) {
	const badge = alertDeliveryBadge(delivery);
	if (!badge) return <span className="text-dashboard-text-dim">{empty}</span>;
	return (
		<span className="inline-flex items-center gap-2 whitespace-nowrap">
			<Badge tone={badge.tone} dot>
				{badge.label}
			</Badge>
			{delivery?.sentAt ? (
				<span className="text-[12px] text-dashboard-text-dim tabular-nums">
					{clockTime(delivery.sentAt)}
				</span>
			) : null}
		</span>
	);
}

const columns: DataTableColumn<AlertLogEntry>[] = [
	{
		id: "student",
		header: "Student",
		renderCell: (row) => (
			<Link
				href={`/admin/messages?thread=${encodeURIComponent(row.threadId)}`}
				className="font-medium hover:underline"
			>
				{row.student.name}
				{row.student.sectionName ? (
					<span className="ms-1.5 font-normal text-dashboard-text-dim">
						{row.student.sectionName}
					</span>
				) : null}
			</Link>
		),
	},
	{ id: "guardian", header: "Guardian", renderCell: (row) => row.guardian.name },
	{
		id: "sent",
		header: "Alert",
		renderCell: (row) => <span className="tabular-nums">{clockTime(row.sentAt)}</span>,
	},
	{
		id: "whatsapp",
		header: "WhatsApp",
		renderCell: (row) => <DeliveryCell delivery={row.whatsapp} empty="Not connected" />,
	},
	{
		id: "sms",
		header: "SMS fallback",
		renderCell: (row) => <DeliveryCell delivery={row.sms} empty="—" />,
	},
	{
		id: "reply",
		header: "Reply",
		renderCell: (row) =>
			row.replied ? (
				<Badge tone="success">Replied</Badge>
			) : (
				<span className="text-dashboard-text-dim">No reply yet</span>
			),
	},
];

/**
 * Messages · Alerts log (tab in Figma `77:66449`): every absence alert the attendance rules sent
 * on a day, and whether it reached the family on WhatsApp or needed the SMS fallback.
 */
export function AlertsLogPage() {
	const { activeTenant } = useTenantContext();
	const { can, isLoading: permissionsLoading } = usePermissions();
	const tenantId = activeTenant?.id ?? null;
	const isLeadership = can(PermissionCodes.TENANT_SETTINGS_WRITE);
	const [date, setDate] = useState("");
	const query = useAlertsQuery(isLeadership ? tenantId : null, date);
	const table = useClientDataTable({ data: query.data?.alerts ?? [], pageSize: 50 });

	if (!permissionsLoading && !isLeadership) {
		return (
			<NoAccess
				title="Alerts log is for school leadership"
				description="Ask the principal if you need to see which families were alerted."
				backHref="/admin/messages"
			/>
		);
	}

	const alerts = query.data?.alerts ?? [];
	const shownDate = date || query.data?.date || "";
	const read = alerts.filter((row) => row.whatsapp?.status === "read" || row.readInApp).length;
	const sms = alerts.filter((row) => row.sms !== null).length;
	const replied = alerts.filter((row) => row.replied).length;

	return (
		<ListPage
			title="Messages"
			tabs={messagesTabs("alerts", true)}
			toolbar={
				<div className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-[13px] sm:px-6">
					<FilterPill label="Day">
						<DatePicker
							id="alerts-date"
							value={shownDate}
							onValueChange={setDate}
							className={PILL_CONTROL}
						/>
					</FilterPill>
					<p className="ms-auto text-[12px] text-dashboard-text-dim">
						Alerts go once roll call closes. Unread after 15 minutes, they go by SMS too.
					</p>
				</div>
			}
			footer={
				<DataTableFooterBar
					shown={table.rows.length}
					total={table.totalRows}
					noun="alerts"
					stats={[
						{ label: "Read", value: read, tone: "success" },
						{ label: "SMS fallback", value: sms, tone: sms > 0 ? "warning" : undefined },
						{ label: "Replied", value: replied },
					]}
					pageIndex={table.pageIndex}
					pageCount={table.pageCount}
					pageSize={table.pageSize}
					onPageChange={table.setPageIndex}
					onPageSizeChange={table.setPageSize}
				/>
			}
		>
			{query.error ? (
				<ErrorState error={query.error} onRetry={() => void query.refetch()} />
			) : (
				<DataTable
					fullBleed
					columns={columns}
					rows={table.rows}
					getRowId={(row) => row.id}
					loading={query.isLoading || permissionsLoading}
					emptyState={
						<div className="px-6 py-14 text-center">
							<p className="font-medium text-[14px] text-dashboard-text-primary">
								No absence alerts on this day
							</p>
							<p className="mt-1 text-[13px] text-dashboard-text-dim">
								When a child is absent at roll call, their family is told here and on WhatsApp.
								Change the timing in Settings · Attendance rules.
							</p>
						</div>
					}
				/>
			)}
		</ListPage>
	);
}
