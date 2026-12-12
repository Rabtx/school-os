import type { ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { HttpExceptionFilter } from './http-exception.filter';

function buildHost(originalUrl: string) {
	const json = vi.fn();
	const status = vi.fn().mockReturnValue({ json });
	const request = { method: 'GET', originalUrl, url: originalUrl, requestId: 'req_1' };
	const host = {
		switchToHttp: () => ({
			getRequest: () => request,
			getResponse: () => ({ status }),
		}),
	} as unknown as ArgumentsHost;
	return { host, json, status };
}

describe('HttpExceptionFilter path handling', () => {
	it('strips query and fragment data (which can carry tokens) from `path`', () => {
		const filter = new HttpExceptionFilter();
		const { host, json } = buildHost(
			'/api/v1/auth/invites/preview?token=secret-invite-token#secret-fragment',
		);

		filter.catch(new Error('boom'), host);

		const body = json.mock.calls[0]?.[0] as { path: string };
		expect(body.path).toBe('/api/v1/auth/invites/preview');
		expect(JSON.stringify(body)).not.toContain('secret-invite-token');
		expect(JSON.stringify(body)).not.toContain('secret-fragment');
	});

	it('does not log query parameters on a 500', () => {
		const filter = new HttpExceptionFilter();
		const { host } = buildHost('/api/v1/auth/invites/preview?token=secret-invite-token');
		const errorSpy = vi.spyOn(filter['logger'], 'error').mockImplementation(() => undefined);

		filter.catch(new Error('boom'), host);

		const logged = errorSpy.mock.calls.map((call) => String(call[0])).join(' ');
		expect(logged).toContain('/api/v1/auth/invites/preview');
		expect(logged).not.toContain('secret-invite-token');
		expect(logged).not.toContain('?token');
	});
});
