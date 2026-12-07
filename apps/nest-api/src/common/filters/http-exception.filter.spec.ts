import { HttpException, HttpStatus } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import type { ApiErrorResponse } from '@/common/types/api-response.type';
import type { RequestWithId } from '@/common/types/request-with-id.type';

import { HttpExceptionFilter } from './http-exception.filter';

function runFilter(
	exception: unknown,
	request: Partial<RequestWithId> & { originalUrl?: string; url?: string },
): { body: ApiErrorResponse; status: number } {
	const filter = new HttpExceptionFilter();
	let body: ApiErrorResponse | undefined;
	let status = 0;
	const response = {
		status: vi.fn((code: number) => {
			status = code;
			return response;
		}),
		json: vi.fn((value: ApiErrorResponse) => {
			body = value;
			return response;
		}),
	};
	const host = {
		switchToHttp: () => ({
			getRequest: () => ({ method: 'GET', requestId: 'req-test', ...request }),
			getResponse: () => response,
		}),
	};
	filter.catch(exception, host as never);
	if (!body) throw new Error('response.json was not called');
	return { body, status };
}

describe('HttpExceptionFilter path', () => {
	it('strips the query string and fragment from the error path', () => {
		const { body } = runFilter(new HttpException('nope', HttpStatus.BAD_REQUEST), {
			originalUrl: '/auth/magic-link/consume?token=super-secret&email=a@b.c#frag',
			url: '/auth/magic-link/consume?token=super-secret&email=a@b.c#frag',
		});
		expect(body.path).toBe('/auth/magic-link/consume');
		expect(body.path).not.toContain('super-secret');
		expect(body.path).not.toContain('a@b.c');
	});

	it('keeps a path without a query string unchanged', () => {
		const { body } = runFilter(new Error('boom'), {
			originalUrl: '/tenants/abc/students',
			url: '/tenants/abc/students',
		});
		expect(body.path).toBe('/tenants/abc/students');
		expect(body.statusCode).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
	});

	it('falls back to url and strips its query when originalUrl is empty', () => {
		const { body } = runFilter(new HttpException('x', HttpStatus.NOT_FOUND), {
			originalUrl: '',
			url: '/invites/preview?token=hush',
		});
		expect(body.path).toBe('/invites/preview');
	});

	it('never returns a bare query string', () => {
		const { body } = runFilter(new HttpException('x', HttpStatus.BAD_REQUEST), {
			originalUrl: '?token=hush',
			url: '?token=hush',
		});
		expect(body.path).toBe('');
	});

	it('strips a fragment when there is no query string', () => {
		const { body } = runFilter(new HttpException('x', HttpStatus.BAD_REQUEST), {
			originalUrl: '/auth/callback#access_token=hush',
		});
		expect(body.path).toBe('/auth/callback');
	});
});
