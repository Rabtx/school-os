import { HttpException, HttpStatus } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { HttpExceptionFilter } from './http-exception.filter';

function createHost(request: { method: string; originalUrl?: string; url?: string }) {
	const json = vi.fn();
	const status = vi.fn().mockReturnValue({ json });
	const host = {
		switchToHttp: () => ({
			getRequest: () => request,
			getResponse: () => ({ status }),
		}),
	} as unknown as ArgumentsHost;
	return { host, status, json };
}

describe('HttpExceptionFilter', () => {
	it('strips query string and fragment from response path and logs', () => {
		const filter = new HttpExceptionFilter();
		const { host, json } = createHost({
			method: 'GET',
			originalUrl: '/v1/auth/verify?token=secret-token&email=a@b.c#frag',
		});

		filter.catch(new HttpException('nope', HttpStatus.UNAUTHORIZED), host);

		expect(json).toHaveBeenCalledTimes(1);
		const body = json.mock.calls[0][0];
		expect(body.path).toBe('/v1/auth/verify');
		expect(JSON.stringify(body)).not.toContain('secret-token');
		expect(JSON.stringify(body)).not.toContain('a@b.c');
	});

	it('falls back to url and still strips query string', () => {
		const filter = new HttpExceptionFilter();
		const { host, json } = createHost({ method: 'GET', url: '/v1/x?apiKey=zzz' });

		filter.catch(new HttpException('nope', HttpStatus.BAD_REQUEST), host);

		const body = json.mock.calls[0][0];
		expect(body.path).toBe('/v1/x');
		expect(JSON.stringify(body)).not.toContain('zzz');
	});

	it('keeps a path without query string unchanged', () => {
		const filter = new HttpExceptionFilter();
		const { host, json } = createHost({ method: 'GET', originalUrl: '/v1/students/123' });

		filter.catch(new HttpException('nope', HttpStatus.NOT_FOUND), host);

		expect(json.mock.calls[0][0].path).toBe('/v1/students/123');
	});
});
