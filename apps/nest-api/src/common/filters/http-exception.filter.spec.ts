import { BadRequestException, type ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import type { ApiErrorResponse } from '@/common/types/api-response.type';
import { HttpExceptionFilter } from './http-exception.filter';

function runFilter(url: string): ApiErrorResponse {
	const json = vi.fn();
	const response = { status: vi.fn().mockReturnValue({ json }), json };
	const request = { method: 'GET', originalUrl: url, url, requestId: 'req_test' };
	const host = {
		switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
	} as unknown as ArgumentsHost;
	new HttpExceptionFilter().catch(new BadRequestException('nope'), host);
	expect(response.status).toHaveBeenCalledWith(400);
	return json.mock.calls[0]?.[0] as ApiErrorResponse;
}

describe('HttpExceptionFilter', () => {
	it('returns the request path without query string or fragment', () => {
		const body = runFilter('/api/v1/auth/invites/preview?token=secret#section');
		expect(body.path).toBe('/api/v1/auth/invites/preview');
	});

	it('strips sensitive query parameters such as webhook verify tokens', () => {
		const body = runFilter('/api/v1/webhooks/whatsapp?hub.verify_token=s3cr3t&hub.challenge=123');
		expect(body.path).toBe('/api/v1/webhooks/whatsapp');
	});

	it('keeps plain paths unchanged', () => {
		const body = runFilter('/api/v1/students');
		expect(body.path).toBe('/api/v1/students');
	});
});
