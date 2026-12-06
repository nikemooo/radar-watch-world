/** Disabled proof-of-concept endpoint. It never loads or calls the OpenAI module. */
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/test/openai-web-search")({
  server: {
    handlers: {
      POST: async () => Response.json(
        { ok: false, error: "This test tool is disabled." },
        { status: 403 },
      ),
    },
  },
});
