import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { SESSION_HINT_COOKIE } from "@/lib/session-hint";

/**
 * Signed-out visitors go to the login page before an admin page renders, instead of seeing the
 * app shell and a loading flash. The API still checks every request; see `lib/session-hint.ts`.
 */
export function proxy(request: NextRequest) {
	if (request.cookies.get(SESSION_HINT_COOKIE)?.value) return NextResponse.next();
	const login = new URL("/login", request.url);
	login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
	return NextResponse.redirect(login);
}

export const config = {
	matcher: ["/admin/:path*", "/account/:path*"],
};
