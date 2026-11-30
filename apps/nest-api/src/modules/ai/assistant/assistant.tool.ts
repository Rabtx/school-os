import type * as z from 'zod';

import type { MembershipRecord } from '@/database/schema';
import type { AssistantBlock } from './assistant.blocks';

/** Who is asking. Every tool runs as this person, through the same services as the screens. */
export type AssistantContext = {
	userId: string;
	tenantId: string;
	membershipId: string;
	/** The membership's primary role; `roles` adds any extra ones. */
	role: MembershipRecord['role'];
	roles: MembershipRecord['role'][];
	campusId: string | null;
	leadership: boolean;
	/** The school's own date today, `YYYY-MM-DD`. */
	today: string;
	conversationId: string;
};

export type ToolOutput = {
	/** What the model reads: short and factual. */
	data: unknown;
	/** What the person sees. */
	blocks: AssistantBlock[];
};

/** Who may be offered a tool. Services still check permissions on every call. */
export type ToolAudience = 'leadership' | 'staff';

type ToolBase<Input extends z.ZodObject> = {
	name: string;
	description: string;
	input: Input;
	audience: ToolAudience;
	/** What the screen says while the tool runs, e.g. "Checking attendance…". */
	status?: string;
};

/** Reads run straight away. */
export type ReadTool<Input extends z.ZodObject = z.ZodObject> = ToolBase<Input> & {
	kind: 'read';
	run: (context: AssistantContext, input: z.infer<Input>) => Promise<ToolOutput>;
};

/**
 * Writes never act when the model calls them: `describe` turns the call into a proposal the person
 * confirms, and only then does `execute` run, as that person.
 */
export type WriteTool<Input extends z.ZodObject = z.ZodObject> = ToolBase<Input> & {
	kind: 'write';
	describe: (
		context: AssistantContext,
		input: z.infer<Input>,
	) => Promise<{
		title: string;
		facts: Array<{ label: string; value: string }>;
		confirmLabel: string;
	}>;
	execute: (
		context: AssistantContext,
		input: z.infer<Input>,
	) => Promise<{
		summary: string;
		href?: string;
		/** What the draft became, kept as an example of the school's own writing. */
		example?: { kind: string; refId: string; draft: string };
	}>;
};

export type AssistantTool = ReadTool | WriteTool;

export function readTool<Input extends z.ZodObject>(tool: Omit<ReadTool<Input>, 'kind'>) {
	return { ...tool, kind: 'read' } as unknown as AssistantTool;
}

export function writeTool<Input extends z.ZodObject>(tool: Omit<WriteTool<Input>, 'kind'>) {
	return { ...tool, kind: 'write' } as unknown as AssistantTool;
}
