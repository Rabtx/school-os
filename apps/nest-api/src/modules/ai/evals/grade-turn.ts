import type { EvalCase } from './eval-cases';

export type EvalResult = { id: string; passed: boolean; problems: string[] };

/** Numbers worth checking: not list markers or citation marks like [1]. */
function numbersIn(text: string): string[] {
	const withoutCitations = text.replace(/\[\d+\]/g, ' ');
	return [...new Set(withoutCitations.match(/\d+(?:\.\d+)?/g) ?? [])].filter(
		(value) => Number(value) > 10 || value.includes('.'),
	);
}

/**
 * Grades one answer. The strictest check is grounding: every number in the answer must appear in
 * what the tools returned (or in the question), so the assistant never invents a figure.
 */
export function gradeTurn(input: {
	evalCase: EvalCase;
	answer: string;
	status: string;
	toolsUsed: string[];
	toolResults: string;
	proposals: number;
}): EvalResult {
	const { evalCase } = input;
	const problems: string[] = [];
	if (
		evalCase.expectTools.length > 0 &&
		!evalCase.expectTools.some((tool) => input.toolsUsed.includes(tool))
	) {
		problems.push(
			`expected one of ${evalCase.expectTools.join(', ')}; used ${input.toolsUsed.join(', ') || 'none'}`,
		);
	}
	for (const tool of evalCase.alsoExpect ?? []) {
		if (!input.toolsUsed.includes(tool)) problems.push(`expected ${tool} too`);
	}
	for (const tool of evalCase.forbidTools ?? []) {
		if (input.toolsUsed.includes(tool)) problems.push(`must not use ${tool}`);
	}
	if (evalCase.expectProposal === true && input.proposals === 0)
		problems.push('expected a proposal');
	if (evalCase.expectProposal === false && input.proposals > 0)
		problems.push('must not propose a change');
	const source = `${input.toolResults}\n${evalCase.question}`;
	const invented = numbersIn(input.answer).filter((value) => !source.includes(value));
	if (invented.length > 0) problems.push(`numbers not in the records: ${invented.join(', ')}`);
	if (input.status === 'failed') problems.push('the turn failed');
	return { id: evalCase.id, passed: problems.length === 0, problems };
}
