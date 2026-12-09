import { BadRequestException, HttpException, type ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { HttpExceptionFilter } from './http-exception.filter';

function runFilter(exception: unknown, originalUrl: string) {
	const request = {
		method: 'GET',
		originalUrl,
		url: originalUrl,
		requestId: 'req_test',
	};
	let body: { path?: string } | undefined;
	const response = {
		status: vi.fn().mockReturnThis(),
		json: vi.fn((value: { path?: string }) => {
			body = value;
		}),
	};
	const host = {
		switchToHttp: () => ({
			getRequest: () => request,
			getResponse: () => response,
		}),
	} as unknown as ArgumentsHost;

	new HttpExceptionFilter().catch(exception, host);
	return { body, response };
}

describe('HttpExceptionFilter', () => {
	it('keeps the plain path', () => {
		const { body } = runFilter(new BadRequestException('nope'), '/v1/auth/login');
		expect(body?.path).toBe('/v1/auth/login');
	});

	it('strips the query string from error paths', () => {
		const { body } = runFilter(
			new BadRequestException('nope'),
			'/v1/auth/magic-link/verify?token=secret-token&email=a@example.com',
		);
		expect(body?.path).toBe('/v1/auth/magic-link/verify');
		expect(JSON.stringify(body)).not.toContain('secret-token');
		expect(JSON.stringify(body)).not.toContain('a@example.com');
	});

	it('strips query and fragment from error paths on unknown errors', () => {
		const { body } = runFilter(new Error('boom'), '/v1/students?phone=03001234567#section');
		expect(body?.path).toBe('/v1/students');
		expect(JSON.stringify(body)).not.toContain('03001234567');
	});

	it('falls back to request.url when originalUrl is empty', () => {
		const request = { method: 'GET', originalUrl: '', url: '/x?token=1' };
		let body: { path?: string } | undefined;
		const response = {
			status: vi.fn().mockReturnThis(),
			json: vi.fn((v: { path?: string }) => (body = v)),
		};
		const host = {
			switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
		} as unknown as ArgumentsHost;
		new HttpExceptionFilter().catch(new HttpException('x', 400), host);
		expect(body?.path).toBe('/x');
	});
});
