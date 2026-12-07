import { afterEach, describe, expect, it, vi } from "vitest";
import { allowSearchProvider, openAiFallbackEnabled } from "@/lib/search/fallback-policy.server";
import { discoveryCooldowns, researchQueries } from "@/lib/search/providers.server";

// This suite isolates provider selection; physical journal writes have their own integration tests.
vi.mock("@/lib/costs/journal.server", () => ({
  costFetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
}));

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("paid OpenAI fallback", () => {
  it("defaults off without a server flag", () => {
    vi.stubEnv("ENABLE_OPENAI_WEB_SEARCH_FALLBACK", "");
    expect(openAiFallbackEnabled()).toBe(false);
    expect(allowSearchProvider("openai-web-search", "discovery")).toBe(false);
  });
  it("off disables discovery even with an OpenAI credential", () => {
    vi.stubEnv("ENABLE_OPENAI_WEB_SEARCH_FALLBACK", "false");
    vi.stubEnv("OPENAI_API_KEY", "non-secret-test-fixture");
    expect(allowSearchProvider("openai-web-search", "discovery")).toBe(false);
  });
  it.each(["events", "market"] as const)("never permits OpenAI in the %s path even if explicitly enabled", (purpose) => {
    vi.stubEnv("ENABLE_OPENAI_WEB_SEARCH_FALLBACK", "true");
    expect(allowSearchProvider("openai-web-search", purpose)).toBe(false);
    expect(allowSearchProvider("exa", purpose)).toBe(true);
    expect(allowSearchProvider("duckduckgo", purpose)).toBe(true);
  });
  it("allows discovery only with explicit opt-in", () => {
    vi.stubEnv("ENABLE_OPENAI_WEB_SEARCH_FALLBACK", "true");
    expect(allowSearchProvider("openai-web-search", "discovery")).toBe(true);
  });
  it.each(["events", "market", "discovery"] as const)("%s fallback makes zero OpenAI calls when disabled", async (purpose) => {
    vi.stubEnv("ENABLE_OPENAI_WEB_SEARCH_FALLBACK", "false");
    vi.stubEnv("OPENAI_API_KEY", "non-secret-test-fixture");
    vi.stubEnv("EXA_API_KEY", "non-secret-test-fixture");
    vi.stubEnv("BRAVE_SEARCH_API_KEY", "");
    discoveryCooldowns.clear();
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      const address = String(url);
      if (address.includes("api.exa.ai")) return new Response("NO_MORE_CREDITS", { status: 402 });
      if (address.includes("duckduckgo")) return new Response('<a class="result__a" href="https://news.test/story">Article</a>');
      throw new Error("Unexpected paid provider request");
    });
    vi.stubGlobal("fetch", fetcher);
    const result = await researchQueries(["currency event fixture"], 5, 1, purpose);
    expect(result.provider).toBe("duckduckgo");
    expect(result.documents).toHaveLength(1);
    expect(fetcher.mock.calls.some(([url]) => String(url).includes("api.openai.com"))).toBe(false);
    expect(result.attempts?.some((attempt) => attempt.provider === "openai-web-search")).toBe(false);
  });
});