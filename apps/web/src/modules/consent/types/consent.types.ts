export type ConsentSummary = {
	total: number;
	optedIn: number;
	declined: number;
	pending: number;
	requireConsent: boolean;
	consentLinkSentAt: string | null;
};

/** A parent's own answers; null means they have not answered yet. */
export type MyConsent = { whatsapp: boolean | null; sms: boolean | null; guardianRecords: number };

export type ConsentChannel = "whatsapp" | "sms";
