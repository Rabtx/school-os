import 'dotenv/config';

import { randomUUID } from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { AppModule } from '@/app.module';
import { DatabaseService } from '@/database/database.service';
import {
	academicYears,
	aiActions,
	approvalRequests,
	aiTurns,
	campuses,
	classes,
	enrollments,
	guardians,
	memberships,
	messages,
	notices,
	sections,
	studentGuardians,
	students,
	tenantSettings,
	tenants,
	users,
} from '@/database/schema';
import { AssistantService } from '@/modules/ai/assistant/assistant.service';
import { CLAUDE_CLIENT } from '@/modules/ai/claude.client';
import { AiSettingsService } from '@/modules/ai/assistant/ai-settings.service';
import { DocumentsService } from '@/modules/ai/documents/documents.service';

type Sent = { body: Record<string, unknown>; headers: Headers };

/** The same reply as the API streams it: start, each block in pieces, stop. */
function asEventStream(reply: Record<string, unknown>): string {
	const events: Array<Record<string, unknown>> = [];
	const {
		content,
		stop_reason: stopReason,
		usage,
		...rest
	} = reply as {
		content: Array<Record<string, unknown>>;
		stop_reason: string;
		usage: Record<string, number>;
	};
	events.push({
		type: 'message_start',
		message: { ...rest, content: [], stop_reason: null, usage: { ...usage, output_tokens: 1 } },
	});
	content.forEach((block, index) => {
		if (block.type === 'text') {
			events.push({
				type: 'content_block_start',
				index,
				content_block: { type: 'text', text: '' },
			});
			for (const piece of String(block.text).match(/.{1,12}/gs) ?? []) {
				events.push({
					type: 'content_block_delta',
					index,
					delta: { type: 'text_delta', text: piece },
				});
			}
		} else {
			events.push({
				type: 'content_block_start',
				index,
				content_block: { ...block, input: {} },
			});
			events.push({
				type: 'content_block_delta',
				index,
				delta: { type: 'input_json_delta', partial_json: JSON.stringify(block.input) },
			});
		}
		events.push({ type: 'content_block_stop', index });
	});
	events.push({
		type: 'message_delta',
		delta: { stop_reason: stopReason, stop_sequence: null },
		usage: { output_tokens: usage.output_tokens },
	});
	events.push({ type: 'message_stop' });
	return events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join('');
}

/** A Claude client that replays scripted replies and keeps every request it was sent. */
function scriptedClaude() {
	const replies: Array<Record<string, unknown>> = [];
	const sent: Sent[] = [];
	const client = new Anthropic({
		apiKey: 'test-key',
		maxRetries: 0,
		fetch: async (_url, init) => {
			sent.push({
				body: JSON.parse(String(init?.body)) as Record<string, unknown>,
				headers: new Headers(init?.headers),
			});
			const reply = replies.shift();
			if (!reply) throw new Error('No scripted reply left');
			if (sent.at(-1)?.body.stream === true) {
				return new Response(asEventStream(reply), {
					status: 200,
					headers: { 'content-type': 'text/event-stream', 'request-id': `req_${sent.length}` },
				});
			}
			return new Response(JSON.stringify(reply), {
				status: 200,
				headers: { 'content-type': 'application/json', 'request-id': `req_${sent.length}` },
			});
		},
	});
	const message = (content: unknown[], stop: 'tool_use' | 'end_turn' | 'refusal') =>
		replies.push({
			id: `msg_${randomUUID()}`,
			type: 'message',
			role: 'assistant',
			model: 'claude-opus-5-5',
			content,
			stop_reason: stop,
			stop_sequence: null,
			stop_details: null,
			usage: {
				input_tokens: 100,
				output_tokens: 20,
				cache_creation_input_tokens: 0,
				cache_read_input_tokens: 0,
			},
		});
	return {
		client,
		sent,
		callTool: (name: string, input: unknown) =>
			message(
				[{ type: 'tool_use', id: `toolu_${randomUUID().slice(0, 8)}`, name, input }],
				'tool_use',
			),
		answer: (text: string) => message([{ type: 'text', text }], 'end_turn'),
		textThenTool: (text: string, name: string, input: unknown) =>
			message(
				[
					{ type: 'text', text },
					{ type: 'tool_use', id: `toolu_${randomUUID().slice(0, 8)}`, name, input },
				],
				'tool_use',
			),
		refuse: () => message([], 'refusal'),
	};
}

describe('AI assistant (e2e, scripted model)', () => {
	const claude = scriptedClaude();
	let database: DatabaseService;
	let assistant: AssistantService;
	let close: () => Promise<void>;
	let app: INestApplication;
	const emails: string[] = [];
	const userIds: Record<string, string> = {};
	let tenantId = '';
	let studentId = '';
	let guardianId = '';

	const addMember = async (key: string, role: 'principal' | 'teacher' | 'parent') => {
		const email = `ai-${key}-${randomUUID()}@example.com`;
		emails.push(email);
		const [user] = await database.db
			.insert(users)
			.values({
				email,
				username: `ai_${randomUUID().replaceAll('-', '').slice(0, 10)}`,
				passwordHash: 'hash',
			})
			.returning();
		await database.db
			.insert(memberships)
			.values({ tenantId, userId: user!.id, role, status: 'active' });
		userIds[key] = user!.id;
	};

	beforeAll(async () => {
		const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
			.overrideProvider(CLAUDE_CLIENT)
			.useValue(claude.client)
			.compile();
		app = moduleRef.createNestApplication();
		await app.init();
		close = () => app.close();
		database = app.get(DatabaseService);
		assistant = app.get(AssistantService);

		const [tenant] = await database.db
			.insert(tenants)
			.values({ name: 'Greenfield School', slug: `ai-${randomUUID().slice(0, 8)}` })
			.returning();
		tenantId = tenant!.id;
		await database.db.insert(tenantSettings).values({ tenantId });
		await addMember('principal', 'principal');
		await addMember('teacher', 'teacher');
		await addMember('parent', 'parent');
		const [campus] = await database.db
			.insert(campuses)
			.values({ tenantId, name: 'Main', code: 'MAIN' })
			.returning();
		const [year] = await database.db
			.insert(academicYears)
			.values({
				tenantId,
				name: '2026-27',
				startsOn: '2026-08-01',
				endsOn: '2027-06-30',
				status: 'active',
			})
			.returning();
		const [schoolClass] = await database.db
			.insert(classes)
			.values({ tenantId, name: 'Class 7' })
			.returning();
		const [section] = await database.db
			.insert(sections)
			.values({
				tenantId,
				campusId: campus!.id,
				classId: schoolClass!.id,
				academicYearId: year!.id,
				name: '7-B',
			})
			.returning();
		const [student] = await database.db
			.insert(students)
			.values({
				tenantId,
				campusId: campus!.id,
				studentCode: 'GF-1',
				firstName: 'Saad',
				lastName: 'Javed',
			})
			.returning();
		studentId = student!.id;
		await database.db
			.insert(enrollments)
			.values({ tenantId, studentId, sectionId: section!.id, academicYearId: year!.id });
		const [guardian] = await database.db
			.insert(guardians)
			.values({ tenantId, firstName: 'Javed', lastName: 'Akhtar', phone: '0300 1112223' })
			.returning();
		guardianId = guardian!.id;
		await database.db
			.insert(studentGuardians)
			.values({ tenantId, studentId, guardianId, relationship: 'father', isPrimary: true });
	});

	let conversationId = '';
	let actionId = '';

	it('answers from tools, draws the data as blocks and only proposes a message', async () => {
		claude.callTool('find_students', { query: 'saad' });
		claude.callTool('message_family', {
			studentId,
			guardianId,
			body: 'Saad was absent today. Is he well?',
		});
		claude.answer('Saad Javed is in 7-B. A message to his father is ready for you to check.');

		const result = await assistant.ask(userIds.principal!, tenantId, {
			question: 'Message Saad’s father that he was absent',
			page: { path: '/admin/attendance', title: 'Attendance' },
		});
		conversationId = result.conversation.id;

		expect(result.turn.answer).toContain('ready for you to check');
		const [table, proposal] = result.turn.blocks;
		expect(table).toMatchObject({
			type: 'table',
			rows: [
				{ cells: ['Saad Javed', 'GF-1', '7-B'], href: `/admin/students?student=${studentId}` },
			],
		});
		expect(proposal).toMatchObject({
			type: 'proposal',
			status: 'proposed',
			confirmLabel: 'Send message',
		});
		actionId = (proposal as { actionId: string }).actionId;

		// Nothing was sent: the message waits for the principal.
		const sentMessages = await database.db
			.select()
			.from(messages)
			.where(eq(messages.tenantId, tenantId));
		expect(sentMessages).toHaveLength(0);

		// The model saw the tool data and was told the write is only proposed.
		const first = claude.sent[0]!;
		expect(first.headers.get('anthropic-beta')).toContain('server-side-fallback-2026-07-01');
		expect(first.body).toMatchObject({ model: 'claude-opus-5-5', fallbacks: 'default' });
		expect((first.body.system as Array<{ cache_control?: unknown }>)[0]?.cache_control).toEqual({
			type: 'ephemeral',
		});
		const offered = (first.body.tools as Array<{ name: string }>).map((tool) => tool.name);
		expect(offered).toEqual(
			expect.arrayContaining(['school_today', 'find_students', 'message_family']),
		);
		const context = JSON.stringify(first.body.messages);
		expect(context).toContain('Greenfield School');
		expect(context).toContain('They are on: Attendance (/admin/attendance)');
		expect(JSON.stringify(claude.sent[1]!.body.messages)).toContain(studentId);
		expect(JSON.stringify(claude.sent[2]!.body.messages)).toContain('nothing has happened yet');

		const [turn] = await database.db
			.select()
			.from(aiTurns)
			.where(eq(aiTurns.conversationId, conversationId));
		expect(turn).toMatchObject({
			status: 'answered',
			toolsUsed: ['find_students', 'message_family'],
		});
		expect(turn!.transcript).toHaveLength(6);
	});

	it('sends the message only when the person confirms, and only once', async () => {
		const done = await assistant.confirmAction(userIds.principal!, tenantId, actionId);
		expect(done).toMatchObject({
			status: 'done',
			summary: 'Sent to Javed Akhtar.',
			href: '/admin/messages',
		});
		const sentMessages = await database.db
			.select()
			.from(messages)
			.where(and(eq(messages.tenantId, tenantId), eq(messages.direction, 'to_family')));
		expect(sentMessages.map((message) => message.body)).toEqual([
			'Saad was absent today. Is he well?',
		]);

		await expect(
			assistant.confirmAction(userIds.principal!, tenantId, actionId),
		).rejects.toMatchObject({
			response: { code: 'AI_ACTION_DECIDED' },
		});
		const { turns } = await assistant.getConversation(userIds.principal!, tenantId, conversationId);
		expect(turns[0]!.blocks[1]).toMatchObject({
			type: 'proposal',
			status: 'done',
			href: '/admin/messages',
		});
	});

	it('replays the conversation so far on the next question', async () => {
		claude.answer('You asked about Saad Javed.');
		await assistant.ask(userIds.principal!, tenantId, {
			question: 'Who did I ask about?',
			conversationId,
		});
		const replayed = claude.sent.at(-1)!.body.messages as unknown[];
		expect(replayed).toHaveLength(7);
		expect(JSON.stringify(replayed[0])).toContain('Message Saad’s father');
	});

	it('keeps leadership tools from teachers and the assistant from parents', async () => {
		claude.answer('Here is what I can see.');
		await assistant.ask(userIds.teacher!, tenantId, { question: 'How is today?' });
		const offered = (claude.sent.at(-1)!.body.tools as Array<{ name: string }>).map(
			(tool) => tool.name,
		);
		expect(offered).not.toContain('school_today');
		expect(offered).toContain('list_homework');

		await expect(
			assistant.ask(userIds.parent!, tenantId, { question: 'Hi' }),
		).rejects.toMatchObject({
			response: { code: 'AI_NOT_AVAILABLE' },
		});
	});

	it('records a refusal without making anything up', async () => {
		claude.refuse();
		const { turn } = await assistant.ask(userIds.principal!, tenantId, {
			question: 'Something off-limits',
		});
		expect(turn).toMatchObject({
			status: 'refused',
			answer: 'I can’t help with that one.',
			blocks: [],
		});
	});

	it('proposes declining a request only with a reason, and declines it on confirm', async () => {
		const parentMembership = await database.db
			.select({ id: memberships.id })
			.from(memberships)
			.where(and(eq(memberships.tenantId, tenantId), eq(memberships.role, 'parent')));
		const [request] = await database.db
			.insert(approvalRequests)
			.values({
				tenantId,
				type: 'leave',
				status: 'pending',
				approverRole: 'leadership',
				dedupeKey: `leave:${randomUUID()}`,
				requestedByMembershipId: parentMembership[0]!.id,
				payload: {
					studentId,
					studentName: 'Saad Javed',
					sectionId: randomUUID(),
					sectionName: '7-B',
					campusId: randomUUID(),
					fromDate: '2026-12-03',
					toDate: '2026-12-03',
					days: ['2026-12-03'],
					attendance: { marked: 0, attended: 0, excused: 0 },
					tests: [],
					reason: 'sick',
				},
			})
			.returning();

		claude.callTool('decide_request', { approvalId: request!.id, decision: 'decline' });
		claude.callTool('decide_request', {
			approvalId: request!.id,
			decision: 'decline',
			reason: 'Exams start that day',
		});
		claude.answer('Declining Saad’s leave is ready for you to confirm.');
		const { turn } = await assistant.ask(userIds.principal!, tenantId, {
			question: 'Decline Saad’s leave, exams start that day',
		});
		expect(JSON.stringify(claude.sent.at(-2)!.body.messages)).toContain('Not possible: Say why');
		const proposal = turn.blocks[0] as { type: string; actionId: string; title: string };
		expect(proposal).toMatchObject({ type: 'proposal', title: 'Decline: Leave for Saad Javed' });
		const [stillPending] = await database.db
			.select({ status: approvalRequests.status })
			.from(approvalRequests)
			.where(eq(approvalRequests.id, request!.id));
		expect(stillPending?.status).toBe('pending');

		const done = await assistant.confirmAction(userIds.principal!, tenantId, proposal.actionId);
		expect(done).toMatchObject({ status: 'done', summary: 'Declined Leave for Saad Javed.' });
		const [decided] = await database.db
			.select({ status: approvalRequests.status, reason: approvalRequests.decisionReason })
			.from(approvalRequests)
			.where(eq(approvalRequests.id, request!.id));
		expect(decided).toEqual({ status: 'declined', reason: 'Exams start that day' });
	});

	it('tells the dashboard what needs the person today, without the model', async () => {
		const sentBefore = claude.sent.length;
		const { items } = await assistant.today(userIds.principal!, tenantId);
		expect(items.map((item) => item.id)).toEqual(expect.arrayContaining(['attendance']));
		expect(items.find((item) => item.id === 'attendance')).toMatchObject({
			title: "No one is marked on today's roll call yet",
		});
		const teacher = await assistant.today(userIds.teacher!, tenantId);
		expect(teacher.items.map((item) => item.id)).not.toContain('approvals');
		expect(claude.sent).toHaveLength(sentBefore);
	});

	it('answers about a class it cannot find with the classes it can', async () => {
		claude.callTool('class_marks', { className: '9-Z' });
		claude.answer('There is no class 9-Z.');
		await assistant.ask(userIds.principal!, tenantId, { question: 'Marks in 9-Z?' });
		expect(JSON.stringify(claude.sent.at(-1)!.body.messages)).toContain(
			'No class called 9-Z. Classes: 7-B',
		);
	});

	it('streams the answer word by word, saying what it checks and clearing text before tools', async () => {
		// Text before a tool call is thinking aloud; the screen clears it when the tool starts.
		claude.textThenTool('Let me look.', 'find_students', { query: 'saad' });
		claude.answer('Saad Javed is in 7-B.');
		const events: Array<{ type: string; text?: string; delta?: string }> = [];
		claude.sent.length = 0;
		const result = await assistant.ask(
			userIds.principal!,
			tenantId,
			{ question: 'Which class is Saad in?' },
			new Date(),
			(event) => events.push(event as { type: string }),
		);
		expect(claude.sent.every((request) => request.body.stream === true)).toBe(true);
		const tools = (claude.sent[0]!.body.tools as Array<{ eager_input_streaming?: boolean }>) ?? [];
		expect(tools.every((tool) => tool.eager_input_streaming === true)).toBe(true);
		expect(events.filter((event) => event.type === 'status').map((event) => event.text)).toEqual([
			'Finding students…',
		]);
		const lastReset = events.map((event) => event.type).lastIndexOf('reset');
		const finalText = events
			.slice(lastReset + 1)
			.filter((event) => event.type === 'text')
			.map((event) => event.delta)
			.join('');
		expect(finalText).toBe('Saad Javed is in 7-B.');
		expect(result.turn.answer).toBe('Saad Javed is in 7-B.');
		expect(result.turn.blocks[0]).toMatchObject({ type: 'table' });
	});

	it("answers policy questions from school documents, citing them, within each reader's access", async () => {
		const documents = app.get(DocumentsService);
		await documents.create(userIds.principal!, tenantId, {
			title: 'Parent handbook',
			kind: 'handbook',
			audience: 'staff',
			body: '# Fees\n\nFees are due by the 10th of each month. A late fee of Rs 500 is added after that.\n\n# Uniform\n\nWhite shirt and grey trousers. Sports kit on Fridays.',
		});
		await documents.create(userIds.principal!, tenantId, {
			title: 'Leadership notes',
			kind: 'policy',
			audience: 'leadership',
			body: 'Fee waivers:\n\nThe principal may waive late fees for families in hardship.',
		});
		await expect(
			documents.create(userIds.teacher!, tenantId, {
				title: 'Mine',
				kind: 'other',
				audience: 'staff',
				body: 'A teacher cannot add school documents to the assistant.',
			}),
		).rejects.toMatchObject({ response: { code: 'DOCUMENTS_FORBIDDEN' } });

		expect(
			(await documents.search(userIds.principal!, tenantId, 'late fee waiver')).map((p) => p.title),
		).toEqual(expect.arrayContaining(['Parent handbook', 'Leadership notes']));
		const forTeacher = await documents.search(userIds.teacher!, tenantId, 'late fee waiver');
		expect(forTeacher.map((p) => p.title)).toEqual(['Parent handbook']);
		expect(await documents.search(userIds.teacher!, tenantId, 'the a')).toEqual([]);

		claude.callTool('search_school_documents', { query: 'late fee' });
		claude.answer('Fees are due by the 10th; after that a Rs 500 late fee is added [1].');
		const { turn } = await assistant.ask(userIds.teacher!, tenantId, {
			question: 'What is the late fee?',
		});
		expect(turn.blocks[0]).toMatchObject({
			type: 'sources',
			items: [{ cite: 1, title: 'Parent handbook', section: 'Fees' }],
		});
		expect(JSON.stringify(claude.sent.at(-1)!.body.messages)).not.toContain('hardship');
		expect((await documents.list(userIds.teacher!, tenantId)).documents).toHaveLength(1);
	});

	it('learns from drafts staff rewrote before sending', async () => {
		claude.callTool('draft_notice', {
			title: 'Holiday',
			body: 'School closed Friday.',
			audience: 'all_parents',
		});
		claude.answer('A notice is ready for you to check.');
		const { turn } = await assistant.ask(userIds.principal!, tenantId, {
			question: 'Tell parents school is closed Friday',
		});
		const proposal = turn.blocks.find((block) => block.type === 'proposal') as { actionId: string };
		await assistant.confirmAction(userIds.principal!, tenantId, proposal.actionId);
		const [draft] = await database.db
			.select()
			.from(notices)
			.where(and(eq(notices.tenantId, tenantId), eq(notices.title, 'Holiday')));
		await database.db
			.update(notices)
			.set({
				status: 'sent',
				sentAt: new Date(),
				body: 'Dear parents, the school will be closed this Friday for the public holiday.',
			})
			.where(eq(notices.id, draft!.id));

		claude.callTool('writing_examples', {});
		claude.answer('Noted.');
		await assistant.ask(userIds.principal!, tenantId, { question: 'Draft another notice' });
		const seen = JSON.stringify(claude.sent.at(-1)!.body.messages);
		expect(seen).toContain('School closed Friday.');
		expect(seen).toContain('Dear parents, the school will be closed this Friday');
	});

	it('lets leadership turn it off for one person and set the daily limit', async () => {
		const settings = app.get(AiSettingsService);
		await expect(settings.get(userIds.teacher!, tenantId)).rejects.toMatchObject({
			response: { code: 'AI_SETTINGS_FORBIDDEN' },
		});
		const before = await settings.get(userIds.principal!, tenantId);
		const teacher = before.members.find((member) => member.role === 'teacher')!;
		expect(teacher).toMatchObject({ aiEnabled: true });
		expect(
			before.members.find((member) => member.role === 'principal')!.questionsToday,
		).toBeGreaterThan(0);
		expect(before.members.map((member) => member.role)).not.toContain('parent');

		await settings.updateMember(userIds.principal!, tenantId, teacher.membershipId, {
			aiEnabled: false,
		});
		await expect(
			assistant.ask(userIds.teacher!, tenantId, { question: 'Hi' }),
		).rejects.toMatchObject({
			response: { code: 'AI_TURNED_OFF_FOR_YOU' },
		});
		expect(await assistant.status(userIds.teacher!, tenantId)).toMatchObject({
			reason: 'turned_off_for_you',
		});
		await settings.updateMember(userIds.principal!, tenantId, teacher.membershipId, {
			aiEnabled: true,
		});

		const used = before.members.find((member) => member.role === 'principal')!.questionsToday;
		await settings.update(userIds.principal!, tenantId, { dailyLimit: used });
		await expect(
			assistant.ask(userIds.principal!, tenantId, { question: 'Hi' }),
		).rejects.toMatchObject({
			response: { code: 'AI_DAILY_LIMIT' },
		});
		const after = await settings.update(userIds.principal!, tenantId, { dailyLimit: null });
		expect(after).toMatchObject({ dailyLimit: null, aiEnabled: true });
	});

	it('stays off when the school turns it off, and lets a proposal be cancelled', async () => {
		claude.callTool('draft_notice', {
			title: 'Sports day',
			body: 'Sports day is on Friday.',
			audience: 'classes',
			classNames: ['7-B'],
		});
		claude.answer('A notice for 7-B is ready for you to check.');
		const { turn } = await assistant.ask(userIds.principal!, tenantId, {
			question: 'Tell 7-B about sports day',
		});
		const proposal = turn.blocks[0] as { actionId: string; facts: Array<{ value: string }> };
		expect(proposal.facts[0]!.value).toBe('Parents of 7-B');
		expect(
			await assistant.cancelAction(userIds.principal!, tenantId, proposal.actionId),
		).toMatchObject({
			status: 'cancelled',
		});
		const [action] = await database.db
			.select()
			.from(aiActions)
			.where(eq(aiActions.id, proposal.actionId));
		expect(action?.status).toBe('cancelled');

		await database.db
			.update(tenantSettings)
			.set({ aiEnabled: false })
			.where(eq(tenantSettings.tenantId, tenantId));
		await expect(
			assistant.ask(userIds.principal!, tenantId, { question: 'Hello' }),
		).rejects.toMatchObject({
			response: { code: 'AI_TURNED_OFF' },
		});
		expect(await assistant.status(userIds.principal!, tenantId)).toMatchObject({
			ok: false,
			reason: 'turned_off',
		});
	});

	afterAll(async () => {
		if (tenantId) await database.db.delete(tenants).where(eq(tenants.id, tenantId));
		for (const email of emails) {
			// oxlint-disable-next-line no-await-in-loop -- a few test users
			await database.db.delete(users).where(eq(users.email, email));
		}
		await close();
	});
});
