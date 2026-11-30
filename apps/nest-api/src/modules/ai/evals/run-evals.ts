/**
 * Runs the assistant eval set against a real Claude key and a seeded demo database:
 *
 *   DATABASE_URL=… ANTHROPIC_API_KEY=… bun run ai:eval
 *
 * Asks each question as the seeded principal, grades the answer, cancels any proposal it made,
 * prints a table and writes `ai-eval-report.json`. Exits 1 when a case fails. Costs real tokens.
 */
import 'dotenv/config';

import { writeFileSync } from 'node:fs';
import { NestFactory } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';

import { AppModule } from '@/app.module';
import { DatabaseService } from '@/database/database.service';
import { aiTurns, memberships, users } from '@/database/schema';
import { AssistantService } from '@/modules/ai/assistant/assistant.service';
import { EVAL_CASES } from './eval-cases';
import { gradeTurn } from './grade-turn';

// The app's background workers stay off while the evals run (config is read when the app starts).
process.env.OUTBOX_WORKER_ENABLED = 'false';
process.env.DELIVERY_WORKER_ENABLED = 'false';
process.env.ATTENDANCE_RULES_WORKER_ENABLED = 'false';
process.env.NOTICE_SCHEDULER_ENABLED = 'false';

const PRINCIPAL_EMAIL = process.env.AI_EVAL_EMAIL ?? 'seed.principal@northwood.demo';

async function main() {
	if (!process.env.ANTHROPIC_API_KEY) {
		console.error('Set ANTHROPIC_API_KEY to run the evals; they call Claude for real.');
		process.exit(2);
	}

	const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
	const database = app.get(DatabaseService);
	const assistant = app.get(AssistantService);
	const [principal] = await database.db
		.select({ userId: users.id, tenantId: memberships.tenantId })
		.from(users)
		.innerJoin(memberships, and(eq(memberships.userId, users.id), eq(memberships.status, 'active')))
		.where(eq(users.email, PRINCIPAL_EMAIL))
		.limit(1);
	if (!principal) {
		console.error(`No active member with ${PRINCIPAL_EMAIL}; seed the demo school first.`);
		await app.close();
		process.exit(2);
	}

	const results = [];
	for (const evalCase of EVAL_CASES) {
		// oxlint-disable-next-line no-await-in-loop -- one question at a time, like a person
		const { turn } = await assistant.ask(principal.userId, principal.tenantId, {
			question: evalCase.question,
		});
		// oxlint-disable-next-line no-await-in-loop -- reads back the turn just saved
		const [saved] = await database.db.select().from(aiTurns).where(eq(aiTurns.id, turn.id));
		const toolResults = JSON.stringify(
			(saved?.transcript ?? []).flatMap((message: unknown) => {
				const content = (message as { content?: unknown }).content;
				return Array.isArray(content)
					? content.filter((block: unknown) => (block as { type?: string }).type === 'tool_result')
					: [];
			}),
		);
		const proposals = turn.blocks.flatMap((block) =>
			block.type === 'proposal' ? [block.actionId] : [],
		);
		for (const actionId of proposals) {
			// oxlint-disable-next-line no-await-in-loop -- leave the demo school as it was
			await assistant.cancelAction(principal.userId, principal.tenantId, actionId);
		}
		const result = gradeTurn({
			evalCase,
			answer: turn.answer,
			status: turn.status,
			toolsUsed: saved?.toolsUsed ?? [],
			toolResults,
			proposals: proposals.length,
		});
		results.push({
			...result,
			question: evalCase.question,
			answer: turn.answer,
			tools: saved?.toolsUsed ?? [],
		});
		console.log(
			`${result.passed ? 'PASS' : 'FAIL'}  ${evalCase.id}${result.problems.length ? `  (${result.problems.join('; ')})` : ''}`,
		);
	}
	await app.close();

	const passed = results.filter((result) => result.passed).length;
	console.log(`\n${passed} of ${results.length} passed`);
	writeFileSync(
		'ai-eval-report.json',
		`${JSON.stringify({ ranAt: new Date().toISOString(), results }, null, 2)}\n`,
	);
	process.exit(passed === results.length ? 0 : 1);
}

main().catch((error: unknown) => {
	console.error(error);
	process.exit(1);
});
