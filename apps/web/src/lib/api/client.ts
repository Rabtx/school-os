interface ApiSuccess<T> {
	success: true;
	statusCode: number;
	data: T;
}

interface ApiFailure {
	success: false;
	statusCode: number;
	code?: string;
	message?: string;
	detail?: string;
	errors?: ReadonlyArray<{ path?: string; message?: string }>;
}

export class ApiError extends Error {
	constructor(
		message: string,
		readonly statusCode: number,
		readonly code?: string,
		readonly issues?: ApiFailure["errors"],
		readonly detail?: string,
	) {
		super(message);
		this.name = "ApiError";
	}
}

const apiOrigin = resolveApiOrigin(process.env.NEXT_PUBLIC_NEST_API_URL ?? "http://localhost:4000");
const apiPrefix = "/api/v1";

export type ApiRequestOptions = RequestInit & { accessToken?: string };

export const apiClient = {
	get<T>(path: string, options?: ApiRequestOptions): Promise<T> {
		return request<T>(path, { ...options, method: "GET" });
	},
	post<T>(path: string, body?: unknown, options?: ApiRequestOptions): Promise<T> {
		return request<T>(path, {
			...options,
			method: "POST",
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
		});
	},
	postForm<T>(path: string, body: FormData, options?: ApiRequestOptions): Promise<T> {
		return request<T>(path, { ...options, method: "POST", body }, { multipart: true });
	},
	patch<T>(path: string, body: unknown, options?: ApiRequestOptions): Promise<T> {
		return request<T>(path, { ...options, method: "PATCH", body: JSON.stringify(body) });
	},
	put<T>(path: string, body: unknown, options?: ApiRequestOptions): Promise<T> {
		return request<T>(path, { ...options, method: "PUT", body: JSON.stringify(body) });
	},
	delete<T>(path: string, options?: ApiRequestOptions): Promise<T> {
		return request<T>(path, { ...options, method: "DELETE" });
	},
	/**
	 * POSTs and reads a server-sent event stream, calling `onEvent` with each `data:` payload as it
	 * arrives. A failure before the stream starts throws the same `ApiError` as other calls.
	 */
	async stream<E>(
		path: string,
		body: unknown,
		options: ApiRequestOptions & { onEvent: (event: E) => void },
	): Promise<void> {
		const { accessToken, onEvent, ...init } = options;
		const headers = new Headers(init.headers);
		headers.set("Content-Type", "application/json");
		headers.set("Accept", "text/event-stream");
		headers.set("X-Requested-With", "XMLHttpRequest");
		if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
		const response = await fetch(`${apiOrigin}${apiPrefix}${normalizePath(path)}`, {
			...init,
			method: "POST",
			body: JSON.stringify(body),
			headers,
			credentials: "include",
		});
		if (!response.ok || !response.body) {
			throw await toApiError(response);
		}
		const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
		let buffer = "";
		for (;;) {
			// oxlint-disable-next-line no-await-in-loop -- a stream is read one chunk at a time
			const { value, done } = await reader.read();
			if (done) break;
			buffer += value;
			let boundary = buffer.indexOf("\n\n");
			while (boundary !== -1) {
				const chunk = buffer.slice(0, boundary);
				buffer = buffer.slice(boundary + 2);
				const data = chunk
					.split("\n")
					.filter((line) => line.startsWith("data:"))
					.map((line) => line.slice(5).trimStart())
					.join("\n");
				if (data) onEvent(JSON.parse(data) as E);
				boundary = buffer.indexOf("\n\n");
			}
		}
	},
};

async function toApiError(response: Response): Promise<ApiError> {
	const failure = (await response.json().catch(() => ({}))) as ApiFailure;
	const message =
		typeof failure.message === "string" ? failure.message : response.statusText || "Request failed";
	const withDetail =
		typeof failure.detail === "string" && failure.detail.length > 0
			? `${message} (${failure.detail})`
			: message;
	return new ApiError(withDetail, response.status, failure.code, failure.errors, failure.detail);
}

export function getApiOrigin(): string {
	return apiOrigin;
}

async function request<T>(
	path: string,
	options: ApiRequestOptions = {},
	flags: { multipart?: boolean } = {},
): Promise<T> {
	const { accessToken, ...init } = options;
	const headers = new Headers(init.headers);
	if (init.body && !flags.multipart) headers.set("Content-Type", "application/json");
	if (init.method && init.method !== "GET") {
		headers.set("X-Requested-With", "XMLHttpRequest");
	}
	if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);

	const response = await fetch(`${apiOrigin}${apiPrefix}${normalizePath(path)}`, {
		...init,
		headers,
		credentials: "include",
	});
	if (response.status === 204) return undefined as T;

	const payload: unknown = await response.json().catch(() => ({}));
	if (!response.ok) {
		const failure = payload as ApiFailure;
		const message =
			typeof failure.message === "string"
				? failure.message
				: response.statusText || "Request failed";
		const withDetail =
			typeof failure.detail === "string" && failure.detail.length > 0
				? `${message} (${failure.detail})`
				: message;
		throw new ApiError(withDetail, response.status, failure.code, failure.errors, failure.detail);
	}
	return isSuccess<T>(payload) ? payload.data : (payload as T);
}

function resolveApiOrigin(value: string): string {
	try {
		return new URL(value).origin;
	} catch {
		throw new Error(`Invalid NEXT_PUBLIC_NEST_API_URL: ${value}`);
	}
}

function normalizePath(path: string): string {
	return path.startsWith("/") ? path : `/${path}`;
}

function isSuccess<T>(payload: unknown): payload is ApiSuccess<T> {
	return (
		typeof payload === "object" &&
		payload !== null &&
		"success" in payload &&
		payload.success === true &&
		"data" in payload
	);
}
