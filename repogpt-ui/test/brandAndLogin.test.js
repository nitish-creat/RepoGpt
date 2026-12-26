import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();
const searchParamMap = new Map();
const getUserMock = vi.fn();
const signInWithOAuthMock = vi.fn();

vi.mock("next/font/google", () => ({
  Geist: () => ({ variable: "--font-next-brand-sans" }),
  Geist_Mono: () => ({ variable: "--font-next-brand-mono" }),
  Instrument_Serif: () => ({ variable: "--font-next-brand-serif" }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }) =>
    React.createElement("a", { href, ...props }, children),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: replaceMock,
    refresh: vi.fn(),
  }),
  useSearchParams: () => ({
    get: (key) => searchParamMap.get(key) ?? null,
  }),
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: getUserMock,
      signInWithOAuth: signInWithOAuthMock,
    },
  }),
}));

import { Button, Container, Eyebrow, Stat } from "@/components/brand";
import BrandShell from "@/components/brand/BrandShell";
import LoginPage from "@/app/login/page";
import { LoginContent, startGitHubOAuth } from "@/components/login/LoginClient";

describe("Brand primitives", () => {
  it("renders Button variants, disabled, loading, and link modes", () => {
    const primaryHtml = renderToStaticMarkup(
      React.createElement(Button, { variant: "primary" }, "Primary CTA")
    );
    expect(primaryHtml).toContain("Primary CTA");
    expect(primaryHtml).toContain("bg-[#0A0A0A]");
    expect(primaryHtml).toContain("min-h-[44px]");

    const ghostHtml = renderToStaticMarkup(
      React.createElement(Button, { variant: "ghost" }, "Ghost Action")
    );
    expect(ghostHtml).toContain("border-[#E5E2DC]");
    expect(ghostHtml).toContain("Ghost Action");

    const textLinkHtml = renderToStaticMarkup(
      React.createElement(
        Button,
        { variant: "text-link", href: "#how-it-works" },
        "See how it works"
      )
    );
    expect(textLinkHtml).toContain("<a ");
    expect(textLinkHtml).toContain("text-[#2563EB]");

    const disabledHtml = renderToStaticMarkup(
      React.createElement(Button, { disabled: true }, "Disabled")
    );
    expect(disabledHtml).toContain("disabled");

    const loadingHtml = renderToStaticMarkup(
      React.createElement(
        Button,
        { loading: true, loadingText: "Signing in..." },
        "Sign in"
      )
    );
    expect(loadingHtml).toContain('aria-busy="true"');
    expect(loadingHtml).toContain("Signing in...");
    expect(loadingHtml).toContain("disabled");
  });

  it("renders Stat with tabular-nums and optional measuredLocally tag", () => {
    const html = renderToStaticMarkup(
      React.createElement(Stat, {
        value: "4.6 s",
        label: "Median answer latency",
        caption: "End to end",
        measuredLocally: true,
      })
    );
    expect(html).toContain("4.6 s");
    expect(html).toContain("tabular-nums");
    expect(html).toContain("font-brand-mono");
    expect(html).toContain("measured locally");
    expect(html).toContain("Median answer latency");
  });

  it("renders Eyebrow, Container, and scoped BrandShell cleanly", () => {
    const html = renderToStaticMarkup(
      React.createElement(
        BrandShell,
        null,
        React.createElement(
          Container,
          { size: "narrow" },
          React.createElement(Eyebrow, { tone: "accent" }, "Evaluated")
        )
      )
    );
    expect(html).toContain("brand");
    expect(html).toContain("--font-next-brand-sans");
    expect(html).toContain("max-w-[960px]");
    expect(html).toContain("Evaluated");
  });
});

describe("LoginPage & GitHub OAuth flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    searchParamMap.clear();
    getUserMock.mockResolvedValue({ data: { user: null } });
    signInWithOAuthMock.mockResolvedValue({ error: null });
    vi.stubGlobal("window", {
      location: { origin: "https://repogpt.vercel.app" },
    });
  });

  it("renders split layout with black primary GitHub CTA, real number, and legal links", () => {
    const html = renderToStaticMarkup(React.createElement(LoginContent));
    expect(html).toContain("Continue with GitHub");
    expect(html).toContain("bg-[#0A0A0A]");
    expect(html).toContain("99.5%");
    expect(html).toContain('href="/privacy"');
    expect(html).toContain('href="/terms"');
    expect(html).not.toContain("backdrop-blur");

    const shellHtml = renderToStaticMarkup(React.createElement(LoginPage));
    expect(shellHtml).toContain("brand");
  });

  it("surfaces URL error messages inside an alert banner", () => {
    searchParamMap.set("error", "oauth_denied");
    const html = renderToStaticMarkup(React.createElement(LoginContent));
    expect(html).toContain('role="alert"');
    expect(html).toContain("GitHub sign-in was cancelled or denied");
  });

  it("calls supabase.auth.signInWithOAuth with sanitized redirect URL", async () => {
    const ok = await startGitHubOAuth({ nextPath: "/app/notebooks/42" });
    expect(ok).toBe(true);
    expect(signInWithOAuthMock).toHaveBeenCalledWith({
      provider: "github",
      options: {
        redirectTo:
          "https://repogpt.vercel.app/auth/callback?next=%2Fapp%2Fnotebooks%2F42",
      },
    });

    await startGitHubOAuth({ nextPath: "https://evil.example/steal" });
    expect(signInWithOAuthMock).toHaveBeenLastCalledWith({
      provider: "github",
      options: {
        redirectTo: "https://repogpt.vercel.app/auth/callback?next=%2Fapp",
      },
    });
  });

  it("passes error message to onError when signInWithOAuth returns an error", async () => {
    signInWithOAuthMock.mockResolvedValue({
      error: { message: "OAuth provider unavailable" },
    });
    const onError = vi.fn();
    const ok = await startGitHubOAuth({ nextPath: "/app", onError });
    expect(ok).toBe(false);
    expect(onError).toHaveBeenCalledWith("OAuth provider unavailable");
  });
});
