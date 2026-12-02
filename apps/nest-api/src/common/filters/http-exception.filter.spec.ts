import { HttpException, HttpStatus, type ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { HttpExceptionFilter } from './http-exception.filter';

function createHost(request: Record<string, unknown>) {
	const json = vi.fn();
	const status = vi.fn().mockReturnValue({ json });
	const response = { status };
	const host = {
		switchToHttp: () => ({
			getRequest: () => request,
			getResponse: () => response,
		}),
	} as unknown as ArgumentsHost;
	return { host, status, json };
}

describe('HttpExceptionFilter', () => {
	it('strips the query string from the returned path and from logs', () => {
		const filter = new HttpExceptionFilter();
		const request = {
			method: 'GET',
			originalUrl: '/v1/auth/invites/preview?token=secret-invite-token&x=1',
			url: '/v1/auth/invites/preview?token=secret-invite-token&x=1',
			requestId: 'req_test',
		};
		const { host, json } = createHost(request);
		const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

		filter.catch(new HttpException('nope', HttpStatus.BAD_REQUEST), host);

		const body = json.mock.calls[0]?.[0] as { path: string };
		expect(body.path).toBe('/v1/auth/invites/preview');
		expect(JSON.stringify(body)).not.toContain('secret-invite-token');
		errorSpy.mockRestore();
	});

	it('strips the query string from server-error logs', () => {
		const filter = new HttpExceptionFilter();
		const request = {
			method: 'GET',
			originalUrl: '/v1/webhooks/whatsapp?hub.verify_token=shh&hub.challenge=1',
			url: '/v1/webhooks/whatsapp?hub.verify_token=shh&hub.challenge=1',
			requestId: 'req_test',
		};
		const { host } = createHost(request);

		// Capture Nest Logger output.
		const logged: string[] = [];
		const nestLogger = (filter as unknown as { logger: { error: (msg: string) => void } }).logger;
		nestLogger.error = (msg: string) => {
			logged.push(msg);
		};

		filter.catch(new Error('boom'), host);

		expect(logged.join('\n')).not.toContain('hub.verify_token');
		expect(logged.join('\n')).not.toContain('shh');
		expect(logged.join('\n')).toContain('/v1/webhooks/whatsapp');
	});
});
