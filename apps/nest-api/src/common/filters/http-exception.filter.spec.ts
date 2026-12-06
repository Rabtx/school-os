import { type ArgumentsHost, BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { HttpExceptionFilter } from './http-exception.filter';

function mockHost(originalUrl: string) {
	const json = vi.fn();
	const status = vi.fn().mockReturnValue({ json });
	const request = { method: 'GET', originalUrl, url: originalUrl, requestId: 'req_1' };
	const host = {
		switchToHttp: () => ({
			getRequest: () => request,
			getResponse: () => ({ status }),
		}),
	} as unknown as ArgumentsHost;
	return { host, status, json };
}

describe('HttpExceptionFilter', () => {
	it('strips the query string from the reported path', () => {
		const { host, json } = mockHost('/v1/tenants/abc/students?token=secret&search=amina');
		const filter = new HttpExceptionFilter();

		filter.catch(new BadRequestException('bad'), host);

		expect(json).toHaveBeenCalledTimes(1);
		const body = json.mock.calls[0][0];
		expect(body.path).toBe('/v1/tenants/abc/students');
		expect(JSON.stringify(body)).not.toContain('secret');
	});
});
