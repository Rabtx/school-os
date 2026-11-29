"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { requireToken } from "@/lib/api/require-token";
import { useAuth } from "@/modules/auth/context/auth-context";
import { consentQueryKeys } from "../queries/consent-query-keys";
import { consentService } from "../services/consent.service";
import type { ConsentChannel } from "../types/consent.types";

export function useConsentSummaryQuery(tenantId: string | null, enabled: boolean) {
	const { token } = useAuth();
	return useQuery({
		queryKey: consentQueryKeys.summary(tenantId ?? ""),
		queryFn: () => consentService.summary(requireToken(token), tenantId ?? ""),
		enabled: Boolean(token && tenantId && enabled),
	});
}

export function useSendConsentLinkMutation(tenantId: string | null) {
	const { token } = useAuth();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () => consentService.sendLink(requireToken(token), tenantId ?? ""),
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: consentQueryKeys.summary(tenantId ?? "") }),
	});
}

export function useMyConsentQuery(tenantId: string | null) {
	const { token } = useAuth();
	return useQuery({
		queryKey: consentQueryKeys.mine(tenantId ?? ""),
		queryFn: () => consentService.mine(requireToken(token), tenantId ?? ""),
		enabled: Boolean(token && tenantId),
	});
}

export function useUpdateMyConsentMutation(tenantId: string | null) {
	const { token } = useAuth();
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: { channel: ConsentChannel; granted: boolean }) =>
			consentService.updateMine(requireToken(token), tenantId ?? "", input),
		onSuccess: (mine) => queryClient.setQueryData(consentQueryKeys.mine(tenantId ?? ""), mine),
	});
}
