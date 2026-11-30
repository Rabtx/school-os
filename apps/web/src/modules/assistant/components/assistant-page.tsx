"use client";

import { Button } from "@rabtx/ui/button";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { useTenantContext } from "@/modules/tenants";
import {
	useArchiveConversationMutation,
	useAskAssistantMutation,
	useAssistantConversationQuery,
	useAssistantConversationsQuery,
	useAssistantStatusQuery,
} from "../hooks/use-assistant";
import { pageHelp } from "../lib/page-prompts";
import type { AssistantStatus, AssistantTurn } from "../types/assistant.types";
import { AiBadge } from "./assistant-blocks";
import { AssistantThinking, AssistantTurnView } from "./assistant-turn";

const UNAVAILABLE: Record<NonNullable<AssistantStatus["reason"]>, string> = {
	not_configured:
		"The assistant is not set up yet. Ask your School OS administrator to add the AI key.",
	turned_off: "Your school has turned the assistant off. Every screen still works as usual.",
	turned_off_for_you:
		"Your school has turned the assistant off for your account. Every screen still works as usual.",
};

/**
 * The central assistant (`/admin/ai`): ask about the school in your own words and get answers drawn
 * as cards from your own records; anything it would change waits for you to confirm.
 */
export function AssistantPage() {
	const router = useRouter();
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const tenantId = useTenantContext().activeTenant?.id ?? null;
	const conversationId = searchParams.get("c");
	const status = useAssistantStatusQuery(tenantId);
	const conversations = useAssistantConversationsQuery(tenantId, status.data?.ok === true);
	const conversation = useAssistantConversationQuery(tenantId, conversationId);
	const ask = useAskAssistantMutation(tenantId);
	const archive = useArchiveConversationMutation(tenantId);
	const [draft, setDraft] = useState("");
	const [asked, setAsked] = useState<AssistantTurn[]>([]);
	const [pending, setPending] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const endRef = useRef<HTMLDivElement>(null);
	const startedFromQuery = useRef(false);

	const turns = [
		...(conversation.data?.turns ?? []),
		...asked.filter((turn) => !conversation.data?.turns.some((saved) => saved.id === turn.id)),
	];

	const send = (question: string) => {
		const text = question.trim();
		if (!text || ask.isPending || !tenantId) return;
		setDraft("");
		setError(null);
		setPending(text);
		ask.mutate(
			{ question: text, conversationId: conversationId ?? undefined, page: null },
			{
				onSuccess: (result) => {
					setAsked((current) => [...current, result.turn]);
					if (result.conversation.id !== conversationId) {
						router.replace(`${pathname}?c=${result.conversation.id}`, { scroll: false });
					}
				},
				onError: (failure) => {
					setDraft(text);
					setError(
						failure instanceof ApiError
							? failure.message
							: "The assistant could not answer just now.",
					);
				},
				onSettled: () => setPending(null),
			},
		);
	};

	// A question handed over from command search or a page ("?q=…") is asked once on arrival.
	useEffect(() => {
		const question = searchParams.get("q");
		if (!question || startedFromQuery.current || status.data?.ok !== true) return;
		startedFromQuery.current = true;
		router.replace(pathname, { scroll: false });
		send(question);
		// oxlint-disable-next-line react-hooks/exhaustive-deps -- runs once when the status is known
	}, [status.data?.ok]);

	// oxlint-disable-next-line react-hooks/exhaustive-deps -- scroll when the thread grows
	useEffect(() => {
		endRef.current?.scrollIntoView({ block: "end" });
	}, [turns.length, pending]);

	const openConversation = (id: string | null) => {
		setAsked([]);
		setError(null);
		router.replace(id ? `${pathname}?c=${id}` : pathname, { scroll: false });
	};

	if (status.data && !status.data.ok) {
		return (
			<div className="mx-auto flex max-w-[640px] flex-col items-start gap-3 px-6 py-16">
				<AiBadge />
				<h1 className="font-[510] text-[24px]/8 text-dashboard-text-primary">Ask School OS</h1>
				<p className="text-[14px] text-dashboard-text-secondary">
					{status.data.reason ? UNAVAILABLE[status.data.reason] : UNAVAILABLE.not_configured}
				</p>
			</div>
		);
	}
	if (status.error instanceof ApiError && status.error.code === "AI_NOT_AVAILABLE") {
		return (
			<p className="px-6 py-16 text-[14px] text-dashboard-text-secondary">
				The assistant is for school staff.
			</p>
		);
	}

	const empty = turns.length === 0 && !pending;
	const suggestions = pageHelp("/admin").prompts;

	return (
		<div className="flex h-full min-h-0">
			<aside
				aria-label="Conversations"
				className="hidden w-[248px] shrink-0 flex-col border-dashboard-border border-r md:flex"
			>
				<div className="p-3">
					<Button
						variant="secondary"
						size="md"
						className="w-full"
						onClick={() => openConversation(null)}
					>
						New conversation
					</Button>
				</div>
				<nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
					{(conversations.data ?? []).map((item) => (
						<div
							key={item.id}
							className={cn(
								"group flex items-center rounded-[8px] text-[13px]",
								item.id === conversationId
									? "bg-dashboard-hover-strong text-dashboard-text-primary"
									: "text-dashboard-text-secondary hover:bg-dashboard-hover",
							)}
						>
							<button
								type="button"
								onClick={() => openConversation(item.id)}
								aria-current={item.id === conversationId ? "page" : undefined}
								className="min-w-0 flex-1 truncate px-3 py-2 text-left"
							>
								{item.title}
							</button>
							<button
								type="button"
								aria-label={`Remove "${item.title}"`}
								onClick={() =>
									archive.mutate(item.id, {
										onSuccess: () => item.id === conversationId && openConversation(null),
									})
								}
								className="mr-1 hidden rounded-[6px] px-2 py-1 text-dashboard-text-dim hover:text-dashboard-text-primary group-hover:block focus-visible:block"
							>
								×
							</button>
						</div>
					))}
				</nav>
			</aside>

			<section className="flex min-w-0 flex-1 flex-col">
				<div className="min-h-0 flex-1 overflow-y-auto">
					<div className="mx-auto flex w-full max-w-[760px] flex-col gap-6 px-4 py-8 sm:px-6">
						{empty ? (
							<div className="flex flex-col items-start gap-3 pt-8">
								<AiBadge />
								<h1 className="font-[510] text-[24px]/8 text-dashboard-text-primary">
									Ask School OS
								</h1>
								<p className="text-[14px] text-dashboard-text-secondary">
									Ask about attendance, students, homework, tests and notices. Answers come from
									your own records, and anything I would change waits for you to confirm.
								</p>
								<div className="mt-2 flex flex-wrap gap-2">
									{suggestions.map((prompt) => (
										<Button
											key={prompt}
											variant="secondary"
											size="md"
											disabled={!status.data?.ok}
											onClick={() => send(prompt)}
										>
											{prompt}
										</Button>
									))}
								</div>
							</div>
						) : null}
						{turns.map((turn) => (
							<AssistantTurnView key={turn.id} turn={turn} tenantId={tenantId} onAsk={send} />
						))}
						{pending ? <AssistantThinking question={pending} live={ask.live} /> : null}
						<div ref={endRef} />
					</div>
				</div>

				<form
					className="border-dashboard-border border-t px-4 py-3 sm:px-6"
					onSubmit={(event) => {
						event.preventDefault();
						send(draft);
					}}
				>
					<div className="mx-auto flex w-full max-w-[760px] flex-col gap-2">
						{error ? (
							<p role="alert" className="text-[13px] text-[var(--rx-danger)]">
								{error}
							</p>
						) : null}
						<div className="flex items-end gap-2 rounded-[12px] border border-dashboard-border-strong bg-dashboard-surface p-2 focus-within:border-[var(--rx-accent)]">
							<label htmlFor="assistant-question" className="sr-only">
								Ask School OS
							</label>
							<textarea
								id="assistant-question"
								value={draft}
								rows={1}
								maxLength={4000}
								onChange={(event) => setDraft(event.target.value)}
								onKeyDown={(event) => {
									if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
										event.preventDefault();
										send(draft);
									}
								}}
								placeholder="Ask in English or Urdu"
								className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-[14px] text-dashboard-text-primary outline-none placeholder:text-dashboard-text-dim"
							/>
							<Button
								type="submit"
								variant="accent"
								size="lg"
								loading={ask.isPending}
								disabled={!draft.trim() || !status.data?.ok}
							>
								Ask
							</Button>
						</div>
						<p className="text-[12px] text-dashboard-text-dim">
							Numbers come from your own records.
						</p>
					</div>
				</form>
			</section>
		</div>
	);
}
