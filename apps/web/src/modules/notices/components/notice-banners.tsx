"use client";

import { Alert02Icon, Cancel01Icon, Megaphone01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "@/lib/utils";
import { useTenantContext } from "@/modules/tenants";
import { useDismissBanner, useNoticeBannersQuery } from "../hooks/use-notices";

/**
 * Announcement banners (Figma `295:161478`: "Shown as a banner for everyone until it ends"): live
 * notices marked as banners, under the top bar on every screen, until their time or dismissed.
 */
export function NoticeBanners() {
	const { activeTenant } = useTenantContext();
	const tenantId = activeTenant?.id ?? null;
	const banners = useNoticeBannersQuery(tenantId);
	const dismiss = useDismissBanner(tenantId);
	const rows = banners.data?.banners ?? [];
	if (rows.length === 0) return null;

	return (
		<div className="shrink-0 border-dashboard-border border-b">
			{rows.map((banner) => {
				const urgent = banner.importance === "urgent";
				return (
					<div
						key={banner.id}
						role={urgent ? "alert" : "status"}
						className={cn(
							"flex items-start gap-3 px-4 py-2.5 text-[13px] sm:px-6",
							urgent
								? "bg-[color-mix(in_oklab,var(--rx-danger)_14%,transparent)]"
								: "bg-[color-mix(in_oklab,var(--rx-accent)_10%,transparent)]",
						)}
					>
						<HugeiconsIcon
							icon={urgent ? Alert02Icon : Megaphone01Icon}
							size={16}
							strokeWidth={1.8}
							className={cn(
								"mt-0.5 shrink-0",
								urgent ? "text-[var(--rx-danger)]" : "text-[var(--rx-accent)]",
							)}
						/>
						<p className="min-w-0 flex-1 text-dashboard-text-primary">
							<span className="font-medium">{banner.title}</span>
							<span className="text-dashboard-text-secondary"> · {banner.body}</span>
						</p>
						<button
							type="button"
							aria-label={`Hide ${banner.title}`}
							disabled={dismiss.isPending}
							onClick={() => dismiss.mutate(banner.id)}
							className="flex size-6 shrink-0 items-center justify-center rounded-[6px] text-dashboard-text-dim hover:bg-dashboard-hover hover:text-dashboard-text-primary"
						>
							<HugeiconsIcon icon={Cancel01Icon} size={14} strokeWidth={2} />
						</button>
					</div>
				);
			})}
		</div>
	);
}
