/**
 * A cookie on the web app's own domain that only says "this browser has a session". The API's
 * refresh cookie lives on the API's domain, which the web server cannot read, so `proxy.ts` uses
 * this to send signed-out visitors to the login page before an admin page renders.
 *
 * It is a hint, not a credential: the API checks every request, and a forged hint only shows an
 * empty shell that loads no data.
 */
export const SESSION_HINT_COOKIE = "school_os_signed_in";

const THIRTY_DAYS = 30 * 24 * 60 * 60;

function write(value: string, maxAge: number) {
	if (typeof document === "undefined") return;
	const secure = window.location.protocol === "https:" ? "; Secure" : "";
	document.cookie = `${SESSION_HINT_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function setSessionHint() {
	write("1", THIRTY_DAYS);
}

export function clearSessionHint() {
	write("", 0);
}

/** Where to go after signing in: only a path inside the admin app, never another site. */
export function safeNextPath(next: string | null): string | null {
	if (!next || !next.startsWith("/admin") || next.startsWith("//")) return null;
	return next;
}
