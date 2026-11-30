import { apiClient } from "@/lib/api/client";
import type {
	ActionResult,
	AskInput,
	AskResult,
	AssistantConversationSummary,
	AssistantStatus,
	AssistantStreamEvent,
	AssistantTurn,
	TodayItem,
} from "../types/assistant.types";

const base = (tenantId: string) => `/tenants/${tenantId}/ai`;

export const assistantService = {
	status: (accessToken: string, tenantId: string) =>
		apiClient.get<AssistantStatus>(`${base(tenantId)}/status`, { accessToken }),
	today: (accessToken: string, tenantId: string) =>
		apiClient.get<{ date: string; items: TodayItem[] }>(`${base(tenantId)}/today`, { accessToken }),
	askStream: (
		accessToken: string,
		tenantId: string,
		input: AskInput,
		onEvent: (event: AssistantStreamEvent) => void,
	) =>
		apiClient.stream<AssistantStreamEvent>(`${base(tenantId)}/ask/stream`, input, {
			accessToken,
			onEvent,
		}),
	ask: (accessToken: string, tenantId: string, input: AskInput) =>
		apiClient.post<AskResult>(`${base(tenantId)}/ask`, input, { accessToken }),
	conversations: (accessToken: string, tenantId: string) =>
		apiClient.get<{ conversations: AssistantConversationSummary[] }>(
			`${base(tenantId)}/conversations`,
			{ accessToken },
		),
	conversation: (accessToken: string, tenantId: string, conversationId: string) =>
		apiClient.get<{ conversation: { id: string; title: string }; turns: AssistantTurn[] }>(
			`${base(tenantId)}/conversations/${conversationId}`,
			{ accessToken },
		),
	archive: (accessToken: string, tenantId: string, conversationId: string) =>
		apiClient.delete<void>(`${base(tenantId)}/conversations/${conversationId}`, { accessToken }),
	confirm: (accessToken: string, tenantId: string, actionId: string) =>
		apiClient.post<ActionResult>(
			`${base(tenantId)}/actions/${actionId}/confirm`,
			{},
			{ accessToken },
		),
	cancel: (accessToken: string, tenantId: string, actionId: string) =>
		apiClient.post<ActionResult>(
			`${base(tenantId)}/actions/${actionId}/cancel`,
			{},
			{ accessToken },
		),
};
