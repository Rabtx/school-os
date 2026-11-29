export const consentQueryKeys = {
	root: ["consent"] as const,
	summary: (tenantId: string) => [...consentQueryKeys.root, tenantId, "summary"] as const,
	mine: (tenantId: string) => [...consentQueryKeys.root, tenantId, "mine"] as const,
};
