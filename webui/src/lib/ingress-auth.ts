/**
 * Distinguish "the proxy in front of the gateway no longer trusts this browser" from
 * "the gateway rejected the WebUI secret".
 *
 * A deployment behind forward auth answers its own API surface with a plain
 * `401 login_required` once the ingress session expires, while a top-level document
 * request to the same path gets a 302 to the login service. The gateway's own 401 is
 * a different event with a different body ("Unauthorized") and a different cure: no
 * secret typed into the WebUI form can satisfy a proxy that never asked for it.
 */

/** Body the ingress returns for an expired session on `/api/*` and `/webui/*`. */
export const INGRESS_AUTH_BODY = "login_required";

/** Raised when `/webui/bootstrap` is rejected by the ingress, not by the gateway. */
export class IngressAuthRequiredError extends Error {
  constructor(message = INGRESS_AUTH_BODY) {
    super(message);
    this.name = "IngressAuthRequiredError";
  }
}

/** One redirect per cooldown; a broken login service must not cause a reload loop. */
const REDIRECT_COOLDOWN_MS = 30_000;
const REDIRECT_AT_KEY = "nanobot.ingress-login-at";

interface StatusedError {
  status?: unknown;
  message?: unknown;
}

/** True when a response body is the ingress's expired-session marker. */
export function isIngressAuthBody(text: string): boolean {
  return text.trim() === INGRESS_AUTH_BODY;
}

/**
 * True when the rejection came from the ingress rather than the gateway. Duck-typed
 * on purpose: `ApiError` lives in `lib/api.ts`, which imports this module's callers.
 */
export function isIngressAuthError(error: unknown): boolean {
  if (error instanceof Error && error.name === "IngressAuthRequiredError") return true;
  const candidate = error as StatusedError | null;
  if (!candidate || typeof candidate !== "object") return false;
  return candidate.status === 401 && isIngressAuthBody(String(candidate.message ?? ""));
}

function lastRedirectAt(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = Number.parseInt(window.sessionStorage.getItem(REDIRECT_AT_KEY) ?? "", 10);
    return Number.isFinite(raw) ? raw : null;
  } catch {
    // Private mode or a disabled storage: unknown, which must not block the redirect.
    return null;
  }
}

/**
 * Hand the whole document back to the proxy so its login redirect applies. Returns
 * false when a redirect already happened inside the cooldown, which is the caller's
 * signal to show a message instead of navigating again.
 */
export function redirectToIngressLogin(href?: string, now = Date.now()): boolean {
  if (typeof window === "undefined") return false;
  const previous = lastRedirectAt();
  if (previous !== null && now - previous < REDIRECT_COOLDOWN_MS) return false;
  try {
    window.sessionStorage.setItem(REDIRECT_AT_KEY, String(now));
  } catch {
    // Storage unavailable: navigating is still the right cure, the guard just weakens.
  }
  window.location.assign(href ?? `${window.location.origin}/`);
  return true;
}
