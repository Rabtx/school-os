"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { requireToken } from "@/lib/api/require-token";
import { useAuth } from "@/modules/auth/context/auth-context";
import { assistantService } from "../services/assistant.service";
import type { AskInput, AskResult, LiveAnswer, NewSchoolDocument } from "../types/assistant.types";

export const assistantKeys = {
	all: (tenantId: string) => ["assistant", tenantId] as const,
	status: (tenantId: string) => ["assistant", tenantId, "status"] as const,
	today: (tenantId: string) => ["assistant", tenantId, "today"] as const,
	settings: (tenantId: string) => ["assistant", tenantId, "settings"] as const,
	documents: (tenantId: string) => ["assistant", tenantId, "documents"] as const,
	conversations: (tenantId: string) => ["assistant", tenantId, "conversations"] as const,
	conversation: (tenantId: string, id: string) =>
		["assistant", tenantId, "conversation", id] as const,
};

export function useAssistantStatusQuery(tenantId: string | null) {
	const { token } = useAuth();
	return useQuery({
		queryKey: assistantKeys.status(tenantId ?? ""),
		queryFn: () => assistantService.status(requireToken(token), tenantId ?? ""),
		enabled: Boolean(token && tenantId),
		staleTime: 5 * 60_000,
		retry: false,
	});
}

/** What needs this person today; built from records, so it works with AI turned off. */
export function useTodayQuery(tenantId: string | null) {
	const { token } = useAuth();
	return useQuery({
		queryKey: assistantKeys.today(tenantId ?? ""),
		queryFn: () => assistantService.today(requireToken(token), tenantId ?? ""),
		enabled: Boolean(token && tenantId),
		staleTime: 60_000,
		refetchInterval: 5 * 60_000,
	});
}

export function useAssistantConversationsQuery(tenantId: string | null, enabled = true) {
	const { token } = useAuth();
	return useQuery({
		queryKey: assistantKeys.conversations(tenantId ?? ""),
		queryFn: () =>
			assistantService
				.conversations(requireToken(token), tenantId ?? "")
				.then((response) => response.conversations),
		enabled: enabled && Boolean(token && tenantId),
	});
}

export function useAssistantConversationQuery(
	tenantId: string | null,
	conversationId: string | null,
) {
	const { token } = useAuth();
	return useQuery({
		queryKey: assistantKeys.conversation(tenantId ?? "", conversationId ?? ""),
		queryFn: () =>
			assistantService.conversation(requireToken(token), tenantId ?? "", conversationId ?? ""),
		enabled: Boolean(token && tenantId && conversationId),
	});
}

type AskCallbacks = {
	onSuccess?: (result: AskResult) => void;
	onError?: (error: unknown) => void;
	onSettled?: () => void;
};

/**
 * Asks the assistant and streams the answer: `live` holds the words so far, or what it is checking.
 * Shaped like a mutation (`mutate`, `isPending`) so screens use it the same way.
 */
export function useAskAssistantMutation(tenantId: string | null) {
	const { token } = useAuth();
	const queryClient = useQueryClient();
	const [isPending, setPending] = useState(false);
	const [live, setLive] = useState<LiveAnswer | null>(null);

	const mutate = useCallback(
		(input: AskInput, callbacks: AskCallbacks = {}) => {
			setPending(true);
			setLive({ text: "", status: null });
			let result: AskResult | null = null;
			let failure: string | null = null;
			assistantService
				.askStream(requireToken(token), tenantId ?? "", input, (event) => {
					if (event.type === "text") {
						setLive((current) => ({ text: (current?.text ?? "") + event.delta, status: null }));
					} else if (event.type === "status") {
						setLive({ text: "", status: event.text });
					} else if (event.type === "reset") {
						setLive({ text: "", status: null });
					} else if (event.type === "turn") {
						result = { conversation: event.conversation, turn: event.turn };
					} else {
						failure = event.message;
					}
				})
				.then(() => {
					if (failure) throw new Error(failure);
					if (!result) throw new Error("The answer did not finish. Try again.");
					void queryClient.invalidateQueries({
						queryKey: assistantKeys.conversations(tenantId ?? ""),
					});
					callbacks.onSuccess?.(result);
				})
				.catch((error: unknown) => callbacks.onError?.(error))
				.finally(() => {
					setPending(false);
					setLive(null);
					callbacks.onSettled?.();
				});
		},
		[queryClient, tenantId, token],
	);

	return { mutate, isPending, live };
}

export function useArchiveConversationMutation(tenantId: string | null) {
	const { token } = useAuth();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (conversationId: string) =>
			assistantService.archive(requireToken(token), tenantId ?? "", conversationId),
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: assistantKeys.conversations(tenantId ?? "") }),
	});
}

/** Confirms or drops a proposal; the screen it changed refreshes too. */
export function useProposalMutation(tenantId: string | null) {
	const { token } = useAuth();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ actionId, decision }: { actionId: string; decision: "confirm" | "cancel" }) =>
			decision === "confirm"
				? assistantService.confirm(requireToken(token), tenantId ?? "", actionId)
				: assistantService.cancel(requireToken(token), tenantId ?? "", actionId),
		onSuccess: (result) => {
			if (result.status === "done") {
				void queryClient.invalidateQueries({ queryKey: ["notices"] });
				void queryClient.invalidateQueries({ queryKey: ["messages"] });
			}
		},
	});
}

export function useAiSettingsQuery(tenantId: string | null, enabled = true) {
	const { token } = useAuth();
	return useQuery({
		queryKey: assistantKeys.settings(tenantId ?? ""),
		queryFn: () => assistantService.settings(requireToken(token), tenantId ?? ""),
		enabled: enabled && Boolean(token && tenantId),
		retry: false,
	});
}

/** Saves the school switch or daily limit, or one person's switch; refreshes what depends on them. */
export function useAiSettingsMutations(tenantId: string | null) {
	const { token } = useAuth();
	const queryClient = useQueryClient();
	const refresh = () =>
		queryClient.invalidateQueries({ queryKey: assistantKeys.all(tenantId ?? "") });
	const school = useMutation({
		mutationFn: (input: { aiEnabled?: boolean; dailyLimit?: number | null }) =>
			assistantService.updateSettings(requireToken(token), tenantId ?? "", input),
		onSuccess: refresh,
	});
	const member = useMutation({
		mutationFn: ({ membershipId, aiEnabled }: { membershipId: string; aiEnabled: boolean }) =>
			assistantService.updateMember(requireToken(token), tenantId ?? "", membershipId, aiEnabled),
		onSuccess: refresh,
	});
	return { school, member };
}

export function useSchoolDocumentsQuery(tenantId: string | null, enabled = true) {
	const { token } = useAuth();
	return useQuery({
		queryKey: assistantKeys.documents(tenantId ?? ""),
		queryFn: () =>
			assistantService
				.documents(requireToken(token), tenantId ?? "")
				.then((response) => response.documents),
		enabled: enabled && Boolean(token && tenantId),
	});
}

export function useSchoolDocumentMutations(tenantId: string | null) {
	const { token } = useAuth();
	const queryClient = useQueryClient();
	const refresh = () =>
		queryClient.invalidateQueries({ queryKey: assistantKeys.documents(tenantId ?? "") });
	const add = useMutation({
		mutationFn: (input: NewSchoolDocument) =>
			assistantService.addDocument(requireToken(token), tenantId ?? "", input),
		onSuccess: refresh,
	});
	const remove = useMutation({
		mutationFn: (documentId: string) =>
			assistantService.removeDocument(requireToken(token), tenantId ?? "", documentId),
		onSuccess: refresh,
	});
	return { add, remove };
}
