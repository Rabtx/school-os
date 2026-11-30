import { apiClient } from "@/lib/api/client";
import type {
	ActionResult,
	AskInput,
	AskResult,
	AssistantConversationSummary,
	AssistantStatus,
	AssistantStreamEvent,
	AiSettings,
	AssistantTurn,
	NewSchoolDocument,
	SchoolDocument,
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
	settings: (accessToken: string, tenantId: string) =>
		apiClient.get<AiSettings>(`${base(tenantId)}/settings`, { accessToken }),
	updateSettings: (
		accessToken: string,
		tenantId: string,
		input: { aiEnabled?: boolean; dailyLimit?: number | null },
	) => apiClient.put<AiSettings>(`${base(tenantId)}/settings`, input, { accessToken }),
	updateMember: (accessToken: string, tenantId: string, membershipId: string, aiEnabled: boolean) =>
		apiClient.put<{ membershipId: string; aiEnabled: boolean }>(
			`${base(tenantId)}/settings/members/${membershipId}`,
			{ aiEnabled },
			{ accessToken },
		),
	documents: (accessToken: string, tenantId: string) =>
		apiClient.get<{ documents: SchoolDocument[] }>(`${base(tenantId)}/documents`, { accessToken }),
	addDocument: (accessToken: string, tenantId: string, input: NewSchoolDocument) =>
		apiClient.post<{ id: string; title: string; passages: number }>(
			`${base(tenantId)}/documents`,
			input,
			{ accessToken },
		),
	removeDocument: (accessToken: string, tenantId: string, documentId: string) =>
		apiClient.delete<void>(`${base(tenantId)}/documents/${documentId}`, { accessToken }),
};
