"use client";

import type { AssistantTurn } from "../types/assistant.types";
import { AiBadge, AssistantBlocks } from "./assistant-blocks";

/** The answer panel: the short answer on the blue AI panel, then its cards. */
export function AssistantAnswer({
	turn,
	tenantId,
	onAsk,
}: {
	turn: Pick<AssistantTurn, "answer" | "blocks" | "status">;
	tenantId: string | null;
	onAsk?: (question: string) => void;
}) {
	return (
		<div className="flex flex-col gap-3">
			<div className="flex items-start gap-3 rounded-[12px] border border-[color-mix(in_srgb,var(--rx-accent)_55%,transparent)] bg-[var(--rx-accent-subtle)] px-4 py-3">
				<AiBadge className="mt-px" />
				<p className="min-w-0 whitespace-pre-line text-[14px]/5 text-dashboard-text-primary">
					{turn.answer}
				</p>
			</div>
			<AssistantBlocks blocks={turn.blocks} tenantId={tenantId} onAsk={onAsk} />
		</div>
	);
}

/** A question and its answer in the conversation. */
export function AssistantTurnView({
	turn,
	tenantId,
	onAsk,
}: {
	turn: AssistantTurn;
	tenantId: string | null;
	onAsk?: (question: string) => void;
}) {
	return (
		<article className="flex flex-col gap-3" aria-label={turn.question}>
			<p className="max-w-[80%] self-end whitespace-pre-line rounded-[12px] bg-dashboard-surface-strong px-3.5 py-2 text-[14px] text-dashboard-text-primary">
				{turn.question}
			</p>
			<AssistantAnswer turn={turn} tenantId={tenantId} onAsk={onAsk} />
		</article>
	);
}

/** While the assistant works: the panel with a quiet "Looking into it" line. */
export function AssistantThinking({ question }: { question: string }) {
	return (
		<article className="flex flex-col gap-3" aria-busy>
			<p className="max-w-[80%] self-end whitespace-pre-line rounded-[12px] bg-dashboard-surface-strong px-3.5 py-2 text-[14px] text-dashboard-text-primary">
				{question}
			</p>
			<div
				role="status"
				className="flex items-center gap-3 rounded-[12px] border border-[color-mix(in_srgb,var(--rx-accent)_55%,transparent)] bg-[var(--rx-accent-subtle)] px-4 py-3"
			>
				<AiBadge />
				<span className="animate-pulse text-[14px] text-dashboard-text-secondary motion-reduce:animate-none">
					Looking into it…
				</span>
			</div>
		</article>
	);
}
