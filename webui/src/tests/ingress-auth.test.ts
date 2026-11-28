import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api";
import {
  isIngressAuthBody,
  isIngressAuthError,
  redirectToIngressLogin,
} from "@/lib/ingress-auth";

function stubWindow() {
  const store = new Map<string, string>();
  const assign = vi.fn();
  vi.stubGlobal("window", {
    location: { origin: "https://bot.example", assign },
    sessionStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
    },
  });
  return { assign, store };
}

describe("ingress auth detection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("recognizes the proxy's expired-session 401", () => {
    expect(isIngressAuthError(new ApiError(401, "login_required"))).toBe(true);
  });

  it("keeps the gateway's own 401 on the WebUI secret path", () => {
    expect(isIngressAuthError(new ApiError(401, "Unauthorized"))).toBe(false);
  });

  it("does not read a 403 as an expired ingress session", () => {
    expect(isIngressAuthError(new ApiError(403, "login_required"))).toBe(false);
  });

  it("ignores unrelated errors", () => {
    expect(isIngressAuthError(new Error("login_required"))).toBe(false);
    expect(isIngressAuthError(null)).toBe(false);
    expect(isIngressAuthError("login_required")).toBe(false);
  });

  it("matches the body marker with surrounding whitespace", () => {
    expect(isIngressAuthBody("login_required\n")).toBe(true);
    expect(isIngressAuthBody("<html>login_required</html>")).toBe(false);
  });
});

describe("redirectToIngressLogin", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the whole document to the site root so the proxy's login redirect applies", () => {
    const { assign } = stubWindow();
    expect(redirectToIngressLogin(undefined, 10_000)).toBe(true);
    expect(assign).toHaveBeenCalledWith("https://bot.example/");
  });

  it("refuses a second redirect inside the cooldown", () => {
    const { assign } = stubWindow();
    expect(redirectToIngressLogin(undefined, 10_000)).toBe(true);
    expect(redirectToIngressLogin(undefined, 20_000)).toBe(false);
    expect(assign).toHaveBeenCalledTimes(1);
    expect(redirectToIngressLogin(undefined, 41_000)).toBe(true);
    expect(assign).toHaveBeenCalledTimes(2);
  });

  it("still navigates when storage is unavailable", () => {
    vi.stubGlobal("window", {
      location: { origin: "https://bot.example", assign: vi.fn() },
      sessionStorage: {
        getItem: () => { throw new Error("blocked"); },
        setItem: () => { throw new Error("blocked"); },
      },
    });
    expect(redirectToIngressLogin(undefined, 10_000)).toBe(true);
  });
});
