import { describe, expect, it } from "vitest";
import { Route as WebSearchRoute } from "@/routes/api/test/openai-web-search";
import { Route as SearchLoopRoute } from "@/routes/api/test/openai-search-loop";

type PostRoute = {
  options: {
    server?: {
      handlers?: {
        POST?: (args: { request: Request }) => Promise<Response>;
      };
    };
  };
};

async function post(route: PostRoute): Promise<Response> {
  const handler = route.options.server?.handlers?.POST;
  expect(handler).toBeDefined();
  return handler!({
    request: new Request("https://radar.test/api/test/disabled", {
      method: "POST",
      headers: { authorization: "Bearer ordinary-user-token", "content-type": "application/json" },
      body: JSON.stringify({ prompt: "This request must not start a paid search." }),
    }),
  });
}

describe("disabled OpenAI test endpoints", () => {
  it.each([WebSearchRoute, SearchLoopRoute] as unknown as PostRoute[])(
    "returns 403 for an ordinary signed-in caller without running a search",
    async (route) => {
      const response = await post(route);
      expect(response.status).toBe(403);
      expect((await response.json()).ok).toBe(false);
    },
  );
});
