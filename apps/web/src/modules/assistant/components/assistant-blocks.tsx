"use client";

import { Button } from "@rabtx/ui/button";
import { buttonClass } from "@rabtx/ui/button/styles";
import Link from "next/link";
import { useState } from "react";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { useProposalMutation } from "../hooks/use-assistant";
import type { AssistantBlock, AssistantTone, ProposalStatus } from "../types/assistant.types";

/** The small "AI" mark from the Figma AI panels (`211:145794`, `209:114804`). */
export function AiBadge({ className }: { className?: string }) {
	return (
		<span
			aria-hidden
			className={cn(
				"inline-flex h-5 shrink-0 items-center rounded-[4px] border border-[color-mix(in_srgb,var(--rx-accent)_45%,transparent)] px-1.5 font-[510] text-[11px] text-[var(--rx-accent)]",
				className,
			)}
		>
			AI
		</span>
	);
}

const TONE: Record<AssistantTone, string> = {
	good: "text-[var(--rx-success)]",
	warn: "text-[var(--rx-warning)]",
	bad: "text-[var(--rx-danger)]",
};

/**
 * An answer's cards, drawn from the school's own records. `onAsk` sends a follow-up question, for
 * "AI is not sure" choices.
 */
export function AssistantBlocks({
	blocks,
	tenantId,
	onAsk,
}: {
	blocks: AssistantBlock[];
	tenantId: string | null;
	onAsk?: (question: string) => void;
}) {
	if (blocks.length === 0) return null;
	return (
		<div className="flex flex-col gap-3">
			{blocks.map((block, index) => (
				// oxlint-disable-next-line no-array-index-key -- blocks never reorder within an answer
				<AssistantBlockView key={index} block={block} tenantId={tenantId} onAsk={onAsk} />
			))}
		</div>
	);
}

function AssistantBlockView({
	block,
	tenantId,
	onAsk,
}: {
	block: AssistantBlock;
	tenantId: string | null;
	onAsk?: (question: string) => void;
}) {
	switch (block.type) {
		case "stats":
			return (
				<dl className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(120px,1fr))]">
					{block.items.map((item) => (
						<div
							key={item.label}
							className="rounded-[10px] border border-dashboard-border bg-dashboard-surface px-3 py-2.5"
						>
							<dt className="text-[12px] text-dashboard-text-dim">{item.label}</dt>
							<dd
								className={cn(
									"mt-0.5 font-[510] font-mono text-[20px]/7 text-dashboard-text-primary tabular-nums",
									item.tone ? TONE[item.tone] : null,
								)}
							>
								{item.value}
							</dd>
							{item.hint ? (
								<dd className="text-[12px] text-dashboard-text-dim">{item.hint}</dd>
							) : null}
						</div>
					))}
				</dl>
			);
		case "facts":
			return (
				<section aria-label={block.title}>
					<p className="mb-1.5 text-[13px] text-dashboard-text-dim">{block.title}</p>
					<dl className="grid grid-cols-[minmax(96px,auto)_1fr] gap-x-6 gap-y-2 rounded-[10px] bg-dashboard-surface-strong px-3 py-3 text-[13px]">
						{block.rows.map((row) => (
							<div key={`${row.label}-${row.value}`} className="contents">
								<dt className="text-dashboard-text-dim">{row.label}</dt>
								<dd className="min-w-0 whitespace-pre-line break-words text-[14px] text-dashboard-text-primary">
									{row.href ? (
										<Link href={row.href} className="hover:underline">
											{row.value}
										</Link>
									) : (
										row.value
									)}
								</dd>
							</div>
						))}
					</dl>
				</section>
			);
		case "table":
			return <TableBlock block={block} />;
		case "links":
			return (
				<div className="flex flex-wrap gap-2">
					{block.items.map((item, index) => (
						<Link
							key={item.href + item.label}
							href={item.href}
							className={buttonClass({ variant: index === 0 ? "accent" : "secondary", size: "md" })}
						>
							{item.label}
						</Link>
					))}
				</div>
			);
		case "proposal":
			return <ProposalBlock block={block} tenantId={tenantId} />;
		case "sources":
			return (
				<section aria-label="Sources">
					<p className="mb-1.5 text-[13px] text-dashboard-text-dim">From your school's documents</p>
					<ol className="flex flex-col gap-2">
						{block.items.map((item) => (
							<li
								key={item.cite}
								className="flex gap-3 rounded-[10px] border border-dashboard-border bg-dashboard-surface px-3 py-2.5"
							>
								<span className="font-mono text-[12px] text-[var(--rx-accent)] tabular-nums">
									[{item.cite}]
								</span>
								<div className="min-w-0">
									<p className="text-[13px] text-dashboard-text-primary">
										{item.title}
										{item.section ? (
											<span className="text-dashboard-text-dim"> · {item.section}</span>
										) : null}
									</p>
									<p className="mt-0.5 whitespace-pre-line text-[12px] text-dashboard-text-secondary">
										{item.excerpt}
									</p>
								</div>
							</li>
						))}
					</ol>
				</section>
			);
		case "choices":
			return <ChoicesBlock block={block} onAsk={onAsk} />;
	}
}

function TableBlock({ block }: { block: Extract<AssistantBlock, { type: "table" }> }) {
	const more = block.total !== undefined && block.total > block.rows.length;
	return (
		<section aria-label={block.title}>
			<p className="mb-1.5 text-[13px] text-dashboard-text-dim">
				{block.title}
				{more ? ` · first ${block.rows.length} of ${block.total}` : ""}
			</p>
			<div className="overflow-x-auto rounded-[10px] border border-dashboard-border">
				<table className="w-full min-w-[420px] border-collapse text-[13px]">
					<thead>
						<tr className="text-left text-dashboard-text-dim">
							{block.columns.map((column) => (
								<th key={column} scope="col" className="px-3 py-2 font-normal">
									{column}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{block.rows.map((row, rowIndex) => (
							<tr
								// oxlint-disable-next-line no-array-index-key -- rows are a fixed snapshot
								key={rowIndex}
								className="border-dashboard-border border-t text-dashboard-text-secondary"
							>
								{row.cells.map((cell, cellIndex) => (
									<td
										// oxlint-disable-next-line no-array-index-key -- cells follow the columns
										key={cellIndex}
										className={cn(
											"px-3 py-2",
											cellIndex === 0 ? "text-dashboard-text-primary" : "tabular-nums",
										)}
									>
										{cellIndex === 0 && row.href ? (
											<Link href={row.href} className="hover:underline">
												{cell}
											</Link>
										) : (
											cell
										)}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</section>
	);
}

const STATUS_LINE: Record<ProposalStatus, string> = {
	proposed: "Waiting for you to confirm.",
	done: "Done.",
	cancelled: "Dropped. Nothing was changed.",
	expired: "This suggestion expired. Nothing was changed.",
	failed: "It did not work. Nothing was changed.",
};

/** A change the assistant proposed. Nothing happens until the person presses the button. */
function ProposalBlock({
	block,
	tenantId,
}: {
	block: Extract<AssistantBlock, { type: "proposal" }>;
	tenantId: string | null;
}) {
	const mutation = useProposalMutation(tenantId);
	const [state, setState] = useState<{ status: ProposalStatus; line?: string; href?: string }>({
		status: block.status,
		href: block.href,
	});
	const decide = (decision: "confirm" | "cancel") =>
		mutation.mutate(
			{ actionId: block.actionId, decision },
			{
				onSuccess: (result) =>
					setState({
						status: result.status,
						line: result.summary,
						href: result.href ?? state.href,
					}),
				onError: (error) =>
					setState({
						status: "failed",
						line: error instanceof ApiError ? error.message : STATUS_LINE.failed,
					}),
			},
		);
	const pending = state.status === "proposed";
	return (
		<section
			aria-label={block.title}
			className="rounded-[12px] border border-dashboard-border-strong bg-dashboard-surface p-3"
		>
			<p className="font-[510] text-[14px] text-dashboard-text-primary">{block.title}</p>
			<dl className="mt-2 grid grid-cols-[minmax(72px,auto)_1fr] gap-x-6 gap-y-1.5 text-[13px]">
				{block.facts.map((fact) => (
					<div key={fact.label} className="contents">
						<dt className="text-dashboard-text-dim">{fact.label}</dt>
						<dd className="min-w-0 whitespace-pre-line break-words text-dashboard-text-secondary">
							{fact.value}
						</dd>
					</div>
				))}
			</dl>
			<div className="mt-3 flex flex-wrap items-center gap-2">
				{pending ? (
					<>
						<Button
							variant="accent"
							size="md"
							loading={mutation.isPending && mutation.variables?.decision === "confirm"}
							disabled={mutation.isPending}
							onClick={() => decide("confirm")}
						>
							{block.confirmLabel}
						</Button>
						<Button
							variant="ghost"
							size="md"
							disabled={mutation.isPending}
							onClick={() => decide("cancel")}
						>
							Not now
						</Button>
						<span className="text-[12px] text-dashboard-text-dim">
							Nothing happens until you confirm.
						</span>
					</>
				) : (
					<>
						<p
							role="status"
							className={cn(
								"text-[13px]",
								state.status === "done" ? "text-[var(--rx-success)]" : "text-dashboard-text-dim",
							)}
						>
							{state.line ?? STATUS_LINE[state.status]}
						</p>
						{state.status === "done" && state.href ? (
							<Link href={state.href} className={buttonClass({ variant: "secondary", size: "md" })}>
								Open
							</Link>
						) : null}
					</>
				)}
			</div>
		</section>
	);
}

/** "AI is not sure" (Figma `209:114804`): the person picks, and the pick becomes the next question. */
function ChoicesBlock({
	block,
	onAsk,
}: {
	block: Extract<AssistantBlock, { type: "choices" }>;
	onAsk?: (question: string) => void;
}) {
	return (
		<section aria-label={block.title}>
			<p className="mb-2 text-[13px] text-dashboard-text-secondary">{block.title}</p>
			<div className="grid gap-2 sm:grid-cols-2">
				{block.options.map((option) => (
					<button
						key={option.prompt}
						type="button"
						disabled={!onAsk}
						onClick={() => onAsk?.(option.prompt)}
						className={cn(
							"rounded-[10px] border bg-dashboard-surface px-3 py-2.5 text-left transition-colors hover:bg-dashboard-hover focus-visible:outline-2 focus-visible:outline-[var(--rx-focus)] disabled:cursor-default",
							option.likely ? "border-[var(--rx-accent)]" : "border-dashboard-border-strong",
						)}
					>
						<span className="flex items-center justify-between gap-2">
							<span className="font-[510] text-[14px] text-dashboard-text-primary">
								{option.label}
							</span>
							{option.likely ? (
								<span className="rounded-[4px] border border-[var(--rx-accent)] px-1.5 text-[11px] text-[var(--rx-accent)]">
									Likely
								</span>
							) : null}
						</span>
						<span className="mt-0.5 block text-[12px] text-dashboard-text-dim">
							{option.detail}
						</span>
					</button>
				))}
			</div>
		</section>
	);
}
