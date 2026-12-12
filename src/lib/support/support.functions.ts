import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { allow, sanitizeHistory, type ChatTurn } from "./history";

const buckets = new Map<string, number[]>();

export type SupportReply = { answer: string; escalate: boolean } | { error: "rate" | "unavailable" };

/** Support chat for signed-in users. Answers from a fixed fact sheet; sends hard cases to a human. */
export const askSupport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { history: unknown }) => ({ history: sanitizeHistory(input?.history) }))
  .handler(async ({ data, context }): Promise<SupportReply> => {
    const userId = (context as { userId: string }).userId;
    if (!allow(buckets, userId, Date.now(), 20, 3_600_000)) return { error: "rate" };
    const history: ChatTurn[] = data.history;
    if (history.length === 0 || history[history.length - 1]!.role !== "user") return { error: "unavailable" };
    try {
      const { chatJson, MODELS } = await import("@/lib/ai/gateway.server");
      const { SUPPORT_SYSTEM } = await import("./kb");
      const convo = history.map((t) => `${t.role === "user" ? "User" : "Assistant"}: ${t.text}`).join("\n");
      const out = await chatJson<{ answer: string; escalate: boolean }>({
        model: MODELS.fast,
        system: SUPPORT_SYSTEM,
        user: `Conversation so far (the last line is the user's new message):\n${convo}`,
        schemaName: "support_reply",
        schema: {
          type: "object",
          additionalProperties: false,
          required: ["answer", "escalate"],
          properties: { answer: { type: "string" }, escalate: { type: "boolean" } },
        },
      });
      return { answer: String(out.answer ?? "").slice(0, 1200), escalate: Boolean(out.escalate) };
    } catch {
      return { error: "unavailable" };
    }
  });
