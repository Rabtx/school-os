import Anthropic, { InternalServerError, RateLimitError } from '@anthropic-ai/sdk';
import { betaZodTool } from '@anthropic-ai/sdk/helpers/beta/zod';
import type { BetaMessage, BetaMessageParam } from '@anthropic-ai/sdk/resources/beta';
import {
	ForbiddenException,
	HttpException,
	HttpStatus,
	Inject,
	Injectable,
	Logger,
	NotFoundException,
	ServiceUnavailableException,
} from '@nestjs/common';

import { AppConfigService } from '@/config/app-config.service';
import type { AiActionRecord, AiTurnRecord, MembershipRecord } from '@/database/schema';
import { hasManagementRole } from '@/modules/memberships/membership-roles';
import { MembershipsService } from '@/modules/memberships/memberships.service';
import { localClock } from '@/modules/rules/attendance-rules';
import { RulesService } from '@/modules/rules/rules.service';
import { CLAUDE_CLIENT, type ClaudeClient, FALLBACK_BETA } from '../claude.client';
import type { AssistantBlock } from './assistant.blocks';
import { ASSISTANT_SYSTEM_PROMPT, type PageContext, questionContext } from './assistant.prompt';
import { AssistantRegistry } from './assistant.registry';
import { AssistantRepository } from './assistant.repository';
import type { AssistantContext, AssistantTool } from './assistant.tool';
import { TodayService } from './today.service';

type RunnableTool = ReturnType<typeof betaZodTool>;

/** Model requests in one turn, tool rounds included. */
const MAX_ITERATIONS = 8;
/** Turns of a conversation replayed to the model; older ones stay readable on screen. */
const HISTORY_TURNS = 20;
/** Longest answer kept (audit S-32). */
const MAX_ANSWER_CHARS = 6000;
const PROPOSAL_TTL_MS = 24 * 60 * 60_000;
const DAY_MS = 24 * 60 * 60_000;

const ROLE_LABEL: Partial<Record<MembershipRecord['role'], string>> = {
	owner: 'school owner',
	principal: 'principal',
	vice_principal: 'vice principal',
	admin: 'school administrator',
	teacher: 'teacher',
};

/** What the streaming route sends, one server-sent event each. */
export type AssistantStreamEvent =
	| { type: 'status'; text: string }
	| { type: 'text'; delta: string }
	| { type: 'reset' }
	| {
			type: 'turn';
			conversation: { id: string; title: string };
			turn: AssistantTurnView;
	  }
	| { type: 'error'; code: string; message: string };

export type AssistantTurnView = {
	id: string;
	question: string;
	answer: string;
	blocks: AssistantBlock[];
	status: AiTurnRecord['status'];
	createdAt: string;
};

/**
 * The assistant: one question at a time, answered by Claude using tools that run as the person
 * asking. Writes come back as proposals and only happen when the person confirms them.
 */
@Injectable()
export class AssistantService {
	private readonly logger = new Logger(AssistantService.name);

	constructor(
		@Inject(CLAUDE_CLIENT) private readonly claude: ClaudeClient,
		private readonly config: AppConfigService,
		private readonly repository: AssistantRepository,
		private readonly registry: AssistantRegistry,
		private readonly membershipAccess: MembershipsService,
		private readonly rules: RulesService,
		private readonly todayService: TodayService,
	) {}

	async status(userId: string, tenantId: string) {
		const { context, membership } = await this.resolve(userId, tenantId);
		const school = await this.repository.findSchool(tenantId);
		const reason = !this.claude
			? 'not_configured'
			: !school.aiEnabled
				? 'turned_off'
				: !membership.aiEnabled
					? 'turned_off_for_you'
					: null;
		return {
			ok: reason === null,
			reason,
			provider: this.claude ? 'anthropic' : undefined,
			model: this.claude ? this.config.ai.model : undefined,
			tools: this.registry.forContext(context).map((tool) => tool.name),
		};
	}

	/** The few things that need this person today, for the dashboard. */
	async today(userId: string, tenantId: string, now = new Date()) {
		const { context } = await this.resolve(userId, tenantId);
		return this.todayService.build(context, now);
	}

	async ask(
		userId: string,
		tenantId: string,
		input: { question: string; conversationId?: string; page?: PageContext | null },
		now = new Date(),
		emit?: (event: AssistantStreamEvent) => void,
	) {
		const claude = this.requireClaude();
		const { context: base, membership } = await this.resolve(userId, tenantId);
		const school = await this.repository.findSchool(tenantId);
		if (!school.aiEnabled) {
			throw new ForbiddenException({
				code: 'AI_TURNED_OFF',
				message: 'Your school has turned the assistant off.',
			});
		}
		if (!membership.aiEnabled) {
			throw new ForbiddenException({
				code: 'AI_TURNED_OFF_FOR_YOU',
				message: 'Your school has turned the assistant off for your account.',
			});
		}
		const used = await this.repository.countTurnsSince(
			membership.id,
			new Date(now.getTime() - DAY_MS),
		);
		if (used >= (school.dailyLimit ?? this.config.ai.dailyTurnsPerPerson)) {
			throw new HttpException(
				{
					code: 'AI_DAILY_LIMIT',
					message: 'You have asked a lot today. The assistant is back tomorrow.',
				},
				HttpStatus.TOO_MANY_REQUESTS,
			);
		}

		const conversation = input.conversationId
			? await this.repository.findConversation(tenantId, membership.id, input.conversationId)
			: await this.repository.createConversation(
					tenantId,
					membership.id,
					titleFrom(input.question),
				);
		if (!conversation) throw conversationNotFound();

		const { clock } = await this.rules.getAttendancePolicy(tenantId);
		const context: AssistantContext = {
			...base,
			today: localClock(now, clock.timeZone).date,
			conversationId: conversation.id,
		};
		const history = await this.history(conversation.id);
		const question: BetaMessageParam = {
			role: 'user',
			content: [
				{
					type: 'text',
					text: questionContext({
						schoolName: school.name,
						roleLabel: roleLabel(context.roles),
						today: context.today,
						page: input.page,
					}),
				},
				{ type: 'text', text: input.question },
			],
		};

		const blocks: AssistantBlock[] = [];
		const toolsUsed: string[] = [];
		const params = {
			model: this.config.ai.model,
			max_tokens: 16000,
			max_iterations: MAX_ITERATIONS,
			thread: false as const,
			betas: [FALLBACK_BETA],
			fallbacks: 'default' as const,
			output_config: { effort: this.config.ai.effort },
			system: [
				{
					type: 'text' as const,
					text: ASSISTANT_SYSTEM_PROMPT,
					cache_control: { type: 'ephemeral' as const },
				},
			],
			tools: this.registry
				.forContext(context)
				.map((tool) => this.runnable(tool, context, blocks, toolsUsed, emit)),
			messages: [...history, question],
		};

		let final: BetaMessage | null = null;
		let sent: BetaMessageParam[] = [];
		let inputTokens = 0;
		let outputTokens = 0;
		const count = (message: BetaMessage) => {
			final = message;
			inputTokens +=
				message.usage.input_tokens +
				(message.usage.cache_read_input_tokens ?? 0) +
				(message.usage.cache_creation_input_tokens ?? 0);
			outputTokens += message.usage.output_tokens;
		};
		try {
			if (emit) {
				// Word by word: each model reply streams; text before a tool call is thinking aloud,
				// so the screen clears it when the tool starts.
				const runner = claude.beta.messages.toolRunner({ ...params, stream: true });
				for await (const stream of runner) {
					stream.on('text', (delta) => emit({ type: 'text', delta }));
					const message = await stream.finalMessage();
					count(message);
					if (message.stop_reason === 'tool_use') emit({ type: 'reset' });
				}
				sent = runner.params.messages;
			} else {
				const runner = claude.beta.messages.toolRunner(params);
				for await (const message of runner) count(message);
				sent = runner.params.messages;
			}
		} catch (error) {
			throw this.unavailable(error);
		}
		if (!final) throw this.unavailable(new Error('The model returned no message'));
		final = final as BetaMessage;

		const refused = final.stop_reason === 'refusal';
		const text = final.content
			.flatMap((block) => (block.type === 'text' ? [block.text] : []))
			.join('\n\n')
			.trim();
		let answer = refused
			? 'I can’t help with that one.'
			: text || 'I could not find an answer to that.';
		if (final.stop_reason === 'max_tokens') answer += '\n\n(My answer was cut short.)';
		if (answer.length > MAX_ANSWER_CHARS) answer = `${answer.slice(0, MAX_ANSWER_CHARS)}…`;

		// Exactly what was exchanged this turn, so the next turn replays it unchanged.
		const transcript: BetaMessageParam[] = sent.slice(history.length);
		if (transcript.at(-1)?.role !== 'assistant') {
			transcript.push({ role: 'assistant', content: final.content });
		}
		const turn = await this.repository.saveTurn({
			tenantId,
			conversationId: conversation.id,
			membershipId: membership.id,
			question: input.question,
			pageContext: input.page ?? null,
			transcript,
			answer,
			blocks,
			status: refused ? 'refused' : 'answered',
			model: final.model,
			toolsUsed,
			inputTokens,
			outputTokens,
			now,
		});
		return {
			conversation: { id: conversation.id, title: conversation.title },
			turn: toTurnView(turn),
		};
	}

	async listConversations(userId: string, tenantId: string) {
		const { membership } = await this.resolve(userId, tenantId);
		const rows = await this.repository.listConversations(tenantId, membership.id);
		return {
			conversations: rows.map((row) => ({
				id: row.id,
				title: row.title,
				updatedAt: row.updatedAt.toISOString(),
			})),
		};
	}

	async getConversation(
		userId: string,
		tenantId: string,
		conversationId: string,
		now = new Date(),
	) {
		const { membership } = await this.resolve(userId, tenantId);
		const conversation = await this.repository.findConversation(
			tenantId,
			membership.id,
			conversationId,
		);
		if (!conversation) throw conversationNotFound();
		await this.repository.expireActions(now);
		const turns = await this.repository.listTurns(conversation.id);
		const views = turns.map(toTurnView);
		const actionIds = views.flatMap((turn) =>
			turn.blocks.flatMap((block) => (block.type === 'proposal' ? [block.actionId] : [])),
		);
		const actions = new Map(
			(await this.repository.listActions(actionIds)).map((action) => [action.id, action]),
		);
		return {
			conversation: { id: conversation.id, title: conversation.title },
			turns: views.map((turn) =>
				Object.assign(turn, {
					blocks: turn.blocks.map((block) =>
						block.type === 'proposal' ? withActionState(block, actions.get(block.actionId)) : block,
					),
				}),
			),
		};
	}

	async archiveConversation(
		userId: string,
		tenantId: string,
		conversationId: string,
		now = new Date(),
	) {
		const { membership } = await this.resolve(userId, tenantId);
		const conversation = await this.repository.findConversation(
			tenantId,
			membership.id,
			conversationId,
		);
		if (!conversation) throw conversationNotFound();
		await this.repository.archiveConversation(conversation.id, now);
	}

	/** Runs a proposal the person has read, as them, through the same service as the screens. */
	async confirmAction(userId: string, tenantId: string, actionId: string, now = new Date()) {
		const { context: base, membership } = await this.resolve(userId, tenantId);
		const action = await this.requireAction(tenantId, membership.id, actionId, now);
		const tool = this.registry.find(action.tool);
		if (tool?.kind !== 'write') throw actionNotFound();
		const claimed = await this.repository.decideAction(action.id, 'done', now);
		if (!claimed) throw actionAlreadyDecided();
		const { clock } = await this.rules.getAttendancePolicy(tenantId);
		const context: AssistantContext = {
			...base,
			today: localClock(now, clock.timeZone).date,
			conversationId: action.conversationId ?? '',
		};
		try {
			const { example, ...result } = await tool.execute(context, tool.input.parse(action.input));
			await this.repository.finishAction(action.id, 'done', { result });
			if (example) await this.repository.saveExample(tenantId, example);
			return { actionId: action.id, status: 'done' as const, ...result };
		} catch (error) {
			const message =
				error instanceof HttpException ? messageOf(error) : 'It did not work. Nothing was changed.';
			if (!(error instanceof HttpException))
				this.logger.error(`AI action ${action.id} failed`, error);
			await this.repository.finishAction(action.id, 'failed', { error: message });
			return { actionId: action.id, status: 'failed' as const, summary: message };
		}
	}

	async cancelAction(userId: string, tenantId: string, actionId: string, now = new Date()) {
		const { membership } = await this.resolve(userId, tenantId);
		const action = await this.requireAction(tenantId, membership.id, actionId, now);
		if (!(await this.repository.decideAction(action.id, 'cancelled', now)))
			throw actionAlreadyDecided();
		return { actionId: action.id, status: 'cancelled' as const };
	}

	/** A tool as the runner calls it: reads answer now, writes become proposals. */
	private runnable(
		tool: AssistantTool,
		context: AssistantContext,
		blocks: AssistantBlock[],
		toolsUsed: string[],
		emit?: (event: AssistantStreamEvent) => void,
	): RunnableTool {
		return betaZodTool({
			name: tool.name,
			description: tool.description,
			inputSchema: tool.input,
			// Streaming tool input arrives as it is written; the Zod schema still checks it before `run`.
			...(emit ? { eager_input_streaming: true } : {}),
			run: async (input) => {
				toolsUsed.push(tool.name);
				emit?.({ type: 'status', text: tool.status ?? 'Looking into it…' });
				try {
					if (tool.kind === 'read') {
						const output = await tool.run(context, input);
						blocks.push(...output.blocks);
						return JSON.stringify(output.data);
					}
					const proposal = await tool.describe(context, input);
					const action = await this.repository.createAction({
						tenantId: context.tenantId,
						membershipId: context.membershipId,
						conversationId: context.conversationId,
						tool: tool.name,
						input,
						summary: proposal.title,
						expiresAt: new Date(Date.now() + PROPOSAL_TTL_MS),
					});
					blocks.push({ type: 'proposal', actionId: action.id, status: 'proposed', ...proposal });
					return 'Proposed. The person sees it with a button to confirm; nothing has happened yet.';
				} catch (error) {
					if (error instanceof HttpException) return `Not possible: ${messageOf(error)}`;
					this.logger.error(`Assistant tool ${tool.name} failed`, error);
					return 'That tool failed. Tell the person it did not work and to try the screen instead.';
				}
			},
		}) as RunnableTool;
	}

	private async history(conversationId: string): Promise<BetaMessageParam[]> {
		const turns = await this.repository.oldestTurnsFirst(conversationId);
		return turns
			.filter((turn) => turn.status !== 'failed')
			.slice(-HISTORY_TURNS)
			.flatMap((turn) => turn.transcript as BetaMessageParam[]);
	}

	private async resolve(userId: string, tenantId: string) {
		const membership = await this.membershipAccess.requireActiveMembership(userId, tenantId);
		const roles = await this.membershipAccess.listRoleCodes(membership.id, membership.role);
		if (!roles.some((role) => role in ROLE_LABEL)) {
			throw new ForbiddenException({
				code: 'AI_NOT_AVAILABLE',
				message: 'The assistant is for school staff.',
			});
		}
		const context: Omit<AssistantContext, 'today' | 'conversationId'> = {
			userId,
			tenantId,
			membershipId: membership.id,
			role: membership.role,
			roles,
			campusId: membership.campusId ?? null,
			leadership: hasManagementRole(roles),
		};
		return { membership, context };
	}

	private requireClaude(): Anthropic {
		if (!this.claude) {
			throw new ServiceUnavailableException({
				code: 'AI_NOT_CONFIGURED',
				message: 'AI assistance is not set up yet',
			});
		}
		return this.claude;
	}

	private async requireAction(tenantId: string, membershipId: string, actionId: string, now: Date) {
		await this.repository.expireActions(now);
		const action = await this.repository.findAction(tenantId, membershipId, actionId);
		if (!action) throw actionNotFound();
		if (action.status !== 'proposed') throw actionAlreadyDecided();
		return action;
	}

	private unavailable(error: unknown) {
		if (error instanceof HttpException) return error;
		const busy = error instanceof RateLimitError || error instanceof InternalServerError;
		this.logger.error('Assistant request failed', error);
		return new ServiceUnavailableException({
			code: 'AI_UNAVAILABLE',
			message: busy
				? 'The assistant is busy. Try again in a minute.'
				: 'The assistant could not answer just now.',
		});
	}
}

function toTurnView(turn: AiTurnRecord): AssistantTurnView {
	return {
		id: turn.id,
		question: turn.question,
		answer: turn.answer,
		blocks: turn.blocks as AssistantBlock[],
		status: turn.status,
		createdAt: turn.createdAt.toISOString(),
	};
}

function withActionState(
	block: Extract<AssistantBlock, { type: 'proposal' }>,
	action: AiActionRecord | undefined,
): AssistantBlock {
	if (!action) return block;
	const result = action.result as { href?: string } | null;
	return { ...block, status: action.status, href: result?.href ?? block.href };
}

function roleLabel(roles: MembershipRecord['role'][]): string {
	for (const role of ['owner', 'principal', 'vice_principal', 'admin', 'teacher'] as const) {
		if (roles.includes(role)) return ROLE_LABEL[role] ?? role;
	}
	return 'staff member';
}

function titleFrom(question: string): string {
	const line = question.trim().split('\n')[0] ?? 'Question';
	return line.length > 80 ? `${line.slice(0, 77)}…` : line;
}

function messageOf(error: HttpException): string {
	const response = error.getResponse();
	if (typeof response === 'object' && response && 'message' in response) {
		const message = (response as { message: unknown }).message;
		if (typeof message === 'string') return message;
		if (Array.isArray(message)) return message.join(', ');
	}
	return error.message;
}

function conversationNotFound() {
	return new NotFoundException({
		code: 'AI_CONVERSATION_NOT_FOUND',
		message: 'Conversation not found',
	});
}

function actionNotFound() {
	return new NotFoundException({
		code: 'AI_ACTION_NOT_FOUND',
		message: 'That suggestion was not found',
	});
}

function actionAlreadyDecided() {
	return new HttpException(
		{
			code: 'AI_ACTION_DECIDED',
			message: 'That suggestion was already confirmed, cancelled or expired.',
		},
		HttpStatus.CONFLICT,
	);
}
