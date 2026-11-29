import { apiClient } from "@/lib/api/client";
import type { ConsentChannel, ConsentSummary, MyConsent } from "../types/consent.types";

const base = (tenantId: string) => `/tenants/${tenantId}/consent`;

export const consentService = {
	summary: (accessToken: string, tenantId: string) =>
		apiClient.get<ConsentSummary>(base(tenantId), { accessToken }),
	sendLink: (accessToken: string, tenantId: string) =>
		apiClient.post<{ sent: number; consentLinkSentAt: string }>(
			`${base(tenantId)}/link`,
			undefined,
			{
				accessToken,
			},
		),
	mine: (accessToken: string, tenantId: string) =>
		apiClient.get<MyConsent>(`${base(tenantId)}/mine`, { accessToken }),
	updateMine: (
		accessToken: string,
		tenantId: string,
		input: { channel: ConsentChannel; granted: boolean },
	) => apiClient.put<MyConsent>(`${base(tenantId)}/mine`, input, { accessToken }),
};
