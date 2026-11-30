/** Mirrors `AssistantBlock` in the API: answers are drawn from these, never from model text. */
export type AssistantTone = "good" | "warn" | "bad";

export type ProposalStatus = "proposed" | "done" | "cancelled" | "expired" | "failed";

export type AssistantBlock =
	| {
			type: "stats";
			items: Array<{ label: string; value: string; hint?: string; tone?: AssistantTone }>;
	  }
	| { type: "facts"; title: string; rows: Array<{ label: string; value: string; href?: string }> }
	| {
			type: "table";
			title: string;
			columns: string[];
			rows: Array<{ cells: string[]; href?: string }>;
			total?: number;
	  }
	| { type: "links"; items: Array<{ label: string; href: string }> }
	| {
			type: "proposal";
			actionId: string;
			title: string;
			facts: Array<{ label: string; value: string }>;
			confirmLabel: string;
			status: ProposalStatus;
			href?: string;
	  }
	| {
			type: "sources";
			items: Array<{ cite: number; title: string; section?: string; excerpt: string }>;
	  }
	| {
			type: "choices";
			title: string;
			options: Array<{ label: string; detail: string; prompt: string; likely?: boolean }>;
	  };

export type AssistantTurn = {
	id: string;
	question: string;
	answer: string;
	blocks: AssistantBlock[];
	status: "answered" | "refused" | "failed";
	createdAt: string;
};

export type AssistantStatus = {
	ok: boolean;
	reason: "not_configured" | "turned_off" | "turned_off_for_you" | null;
	model?: string;
	tools: string[];
};

export type AssistantConversationSummary = { id: string; title: string; updatedAt: string };

/** Where the person is, sent with each question so answers fit the screen. */
export type AssistantPageContext = {
	path: string;
	title?: string;
	studentId?: string;
	sectionId?: string;
};

export type AskInput = {
	question: string;
	conversationId?: string;
	page?: AssistantPageContext | null;
};

export type AskResult = {
	conversation: { id: string; title: string };
	turn: AssistantTurn;
};

export type ActionResult = {
	actionId: string;
	status: ProposalStatus;
	summary?: string;
	href?: string;
};

export type TodayItem = {
	id: string;
	tone: "good" | "warn" | "info";
	title: string;
	detail: string;
	action: { label: string; href: string };
	ask?: string;
};

/** One server-sent event from `ask/stream`. */
export type AssistantStreamEvent =
	| { type: "status"; text: string }
	| { type: "text"; delta: string }
	| { type: "reset" }
	| { type: "turn"; conversation: { id: string; title: string }; turn: AssistantTurn }
	| { type: "error"; code: string; message: string };

/** What the screen shows while an answer is on its way. */
export type LiveAnswer = { text: string; status: string | null };

export type AiSettings = {
	configured: boolean;
	aiEnabled: boolean;
	dailyLimit: number | null;
	defaultDailyLimit: number;
	members: Array<{
		membershipId: string;
		name: string;
		role: string;
		aiEnabled: boolean;
		questionsToday: number;
	}>;
};

export type DocumentKind = "handbook" | "fee_policy" | "syllabus" | "policy" | "other";
export type DocumentAudience = "staff" | "leadership";

export type SchoolDocument = {
	id: string;
	title: string;
	kind: DocumentKind;
	audience: DocumentAudience;
	passages: number;
	createdAt: string;
};

export type NewSchoolDocument = {
	title: string;
	kind: DocumentKind;
	audience: DocumentAudience;
	body: string;
};
