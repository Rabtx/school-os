import { type ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import type { ApiErrorResponse } from '@/common/types/api-response.type';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
	it('omits query strings from response paths and error logs', () => {
		const filter = new HttpExceptionFilter();
		const logger = vi.spyOn(
			(filter as unknown as { logger: { error: (...args: unknown[]) => void } }).logger,
			'error',
		);
		const json = vi.fn();
		const response = {
			status: vi.fn().mockReturnValue({ json }),
		};
		const request = {
			method: 'GET',
			originalUrl: '/students?token=secret&studentId=123',
			url: '/students?token=secret&studentId=123',
			requestId: 'req_1',
		};
		const host = {
			switchToHttp: () => ({
				getRequest: () => request,
				getResponse: () => response,
			}),
		} as unknown as ArgumentsHost;

		const exception = new Error('Bad request');
		filter.catch(exception, host);

		const body = json.mock.calls[0]?.[0] as ApiErrorResponse;
		expect(response.status).toHaveBeenCalledWith(500);
		expect(body.path).toBe('/students');
		expect(JSON.stringify(body)).not.toContain('secret');
		expect(logger).toHaveBeenCalledWith('GET /students', expect.any(String));
		expect(JSON.stringify(logger.mock.calls[0]?.[0])).not.toContain('secret');
	});
});
