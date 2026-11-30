"use client";

import type { AssistantTurn, LiveAnswer } from "../types/assistant.types";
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

/** While the assistant works: the words so far, or what it is checking. */
export function AssistantThinking({
	question,
	live,
}: {
	question: string;
	live?: LiveAnswer | null;
}) {
	const text = live?.text ?? "";
	return (
		<article className="flex flex-col gap-3" aria-busy>
			<p className="max-w-[80%] self-end whitespace-pre-line rounded-[12px] bg-dashboard-surface-strong px-3.5 py-2 text-[14px] text-dashboard-text-primary">
				{question}
			</p>
			<LiveAnswerPanel live={live} fallback={text ? null : "Looking into it…"} />
		</article>
	);
}

/** The blue AI panel filling in as the answer streams. */
export function LiveAnswerPanel({
	live,
	fallback = "Looking into it…",
}: {
	live?: LiveAnswer | null;
	fallback?: string | null;
}) {
	const text = live?.text ?? "";
	const waiting = live?.status ?? (text ? null : fallback);
	return (
		<div
			role="status"
			aria-live="polite"
			className="flex items-start gap-3 rounded-[12px] border border-[color-mix(in_srgb,var(--rx-accent)_55%,transparent)] bg-[var(--rx-accent-subtle)] px-4 py-3"
		>
			<AiBadge className="mt-px" />
			{text ? (
				<p className="min-w-0 whitespace-pre-line text-[14px]/5 text-dashboard-text-primary">
					{text}
					<span
						aria-hidden
						className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-[var(--rx-accent)] motion-reduce:animate-none"
					/>
				</p>
			) : (
				<span className="animate-pulse text-[14px] text-dashboard-text-secondary motion-reduce:animate-none">
					{waiting}
				</span>
			)}
		</div>
	);
}
