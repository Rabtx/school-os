"use client";

import { Calendar03Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { buttonClass } from "@rabtx/ui/button/styles";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useTenantContext } from "@/modules/tenants";
import { useAssistantStatusQuery, useTodayQuery } from "../hooks/use-assistant";
import type { TodayItem } from "../types/assistant.types";
import { AiBadge } from "./assistant-blocks";

const DOT: Record<TodayItem["tone"], string> = {
	warn: "bg-[var(--rx-warning)]",
	info: "bg-[var(--rx-accent)]",
	good: "bg-[var(--rx-success)]",
};

/**
 * "Today": the few things that need this person now, each with the screen that fixes it and, when
 * the assistant is on, a question to ask about it.
 */
export function TodayCard({ className }: { className?: string }) {
	const tenantId = useTenantContext().activeTenant?.id ?? null;
	const today = useTodayQuery(tenantId);
	const assistant = useAssistantStatusQuery(tenantId);
	const canAsk = assistant.data?.ok === true;

	if (today.isError) return null;
	const items = today.data?.items ?? [];

	return (
		<section
			aria-label="Today"
			className={cn(
				"flex min-w-0 flex-col rounded-[12px] border border-dashboard-border bg-dashboard-surface tracking-[-0.15px]",
				className,
			)}
		>
			<header className="flex items-center gap-2.5 px-4 pt-3.5 pb-3">
				<span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-dashboard-hover text-dashboard-text-secondary">
					<HugeiconsIcon icon={Calendar03Icon} size={14} strokeWidth={1.8} />
				</span>
				<h2 className="min-w-0 flex-1 truncate font-medium text-[14px] text-dashboard-text-primary leading-5">
					Needs you today
				</h2>
				{canAsk ? (
					<Link
						href="/admin/ai"
						className="flex items-center gap-2 text-[12px] text-dashboard-text-dim hover:text-dashboard-text-primary"
					>
						<AiBadge />
						Ask School OS
					</Link>
				) : null}
			</header>
			{today.isLoading ? (
				<p className="px-4 pb-4 text-[13px] text-dashboard-text-dim">Checking…</p>
			) : items.length === 0 ? (
				<p className="px-4 pb-4 text-[13px] text-dashboard-text-secondary">
					All caught up. Nothing needs you right now.
				</p>
			) : (
				<ul className="flex flex-col">
					{items.map((item) => (
						<li
							key={item.id}
							className="flex flex-wrap items-center gap-x-3 gap-y-2 border-dashboard-border border-t px-4 py-3"
						>
							<span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[item.tone])} />
							<div className="min-w-0 flex-1">
								<p className="text-[14px] text-dashboard-text-primary">{item.title}</p>
								{item.detail ? (
									<p className="truncate text-[12px] text-dashboard-text-dim">{item.detail}</p>
								) : null}
							</div>
							<div className="flex shrink-0 gap-2">
								{canAsk && item.ask ? (
									<Link
										href={`/admin/ai?q=${encodeURIComponent(item.ask)}`}
										className={buttonClass({ variant: "ghost", size: "md" })}
									>
										Ask
									</Link>
								) : null}
								<Link
									href={item.action.href}
									className={buttonClass({ variant: "secondary", size: "md" })}
								>
									{item.action.label}
								</Link>
							</div>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
