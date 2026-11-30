import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiClient } from "./client";

function respond(body: BodyInit | null, init: ResponseInit) {
	const fetchMock = vi.fn().mockResolvedValue(new Response(body, init));
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

/** A body that arrives in the given pieces, as a slow network would deliver it. */
function chunked(pieces: string[]) {
	const encoder = new TextEncoder();
	return new ReadableStream<Uint8Array>({
		start(controller) {
			for (const piece of pieces) controller.enqueue(encoder.encode(piece));
			controller.close();
		},
	});
}

describe("apiClient", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("unwraps the success envelope and sends the token", async () => {
		const fetchMock = respond(JSON.stringify({ success: true, statusCode: 200, data: { ok: 1 } }), {
			status: 200,
		});
		await expect(apiClient.get("/thing", { accessToken: "t" })).resolves.toEqual({ ok: 1 });
		const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(new Headers(init.headers).get("Authorization")).toBe("Bearer t");
	});

	it("turns a failure into an ApiError with its code and detail", async () => {
		respond(
			JSON.stringify({
				success: false,
				statusCode: 403,
				code: "AI_TURNED_OFF",
				message: "Off",
				detail: "school",
			}),
			{ status: 403 },
		);
		const error = await apiClient.post("/x", { a: 1 }).catch((caught: unknown) => caught);
		expect(error).toBeInstanceOf(ApiError);
		expect(error).toMatchObject({
			statusCode: 403,
			code: "AI_TURNED_OFF",
			message: "Off (school)",
		});
	});

	it("returns nothing for 204", async () => {
		respond(null, { status: 204 });
		await expect(apiClient.delete("/x")).resolves.toBeUndefined();
	});

	it("reads server-sent events even when they arrive split across chunks", async () => {
		const fetchMock = respond(
			chunked([
				'data: {"type":"status","text":"Che',
				'cking"}\n\ndata: {"type":"text",',
				'"delta":"Hi"}\n\n',
			]),
			{ status: 200, headers: { "content-type": "text/event-stream" } },
		);
		const events: unknown[] = [];
		await apiClient.stream(
			"/ask",
			{ q: 1 },
			{ accessToken: "t", onEvent: (event) => events.push(event) },
		);
		expect(events).toEqual([
			{ type: "status", text: "Checking" },
			{ type: "text", delta: "Hi" },
		]);
		const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(init.method).toBe("POST");
		expect(new Headers(init.headers).get("Accept")).toBe("text/event-stream");
	});

	it("throws the API error when the stream is refused before it starts", async () => {
		respond(
			JSON.stringify({ success: false, statusCode: 429, code: "AI_DAILY_LIMIT", message: "Limit" }),
			{
				status: 429,
			},
		);
		await expect(apiClient.stream("/ask", {}, { onEvent: () => undefined })).rejects.toMatchObject({
			code: "AI_DAILY_LIMIT",
			statusCode: 429,
		});
	});
});
