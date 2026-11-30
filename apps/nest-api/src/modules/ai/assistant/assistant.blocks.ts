/**
 * What an answer is drawn with (Figma `211:145794`, `209:105359`, `209:114804`). Blocks are built
 * from tool results, never typed by the model, so every number on screen comes from the school's
 * own records.
 */
export type AssistantTone = 'good' | 'warn' | 'bad';

export type AssistantBlock =
	| {
			type: 'stats';
			items: Array<{ label: string; value: string; hint?: string; tone?: AssistantTone }>;
	  }
	| {
			type: 'facts';
			title: string;
			rows: Array<{ label: string; value: string; href?: string }>;
	  }
	| {
			type: 'table';
			title: string;
			columns: string[];
			rows: Array<{ cells: string[]; href?: string }>;
			/** Rows the school has in all, when the table shows only the first few. */
			total?: number;
	  }
	| { type: 'links'; items: Array<{ label: string; href: string }> }
	| {
			type: 'proposal';
			actionId: string;
			title: string;
			facts: Array<{ label: string; value: string }>;
			confirmLabel: string;
			status: 'proposed' | 'done' | 'cancelled' | 'expired' | 'failed';
			/** Where the result lives once confirmed. */
			href?: string;
	  }
	| {
			/** Passages from the school's documents that the answer cites as [1], [2]. */
			type: 'sources';
			items: Array<{ cite: number; title: string; section?: string; excerpt: string }>;
	  }
	| {
			/** "AI is not sure": the person picks, and the pick is sent back as their next question. */
			type: 'choices';
			title: string;
			options: Array<{ label: string; detail: string; prompt: string; likely?: boolean }>;
	  };
