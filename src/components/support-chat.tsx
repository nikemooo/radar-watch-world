import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bot } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useQuery } from "@tanstack/react-query";
import { askSupport } from "@/lib/support/support.functions";
import { getAssetLimit } from "@/lib/assets/watch.functions";
import { supportEmailFor } from "@/lib/support/contact";

type Turn = { role: "user" | "assistant"; text: string };

const COPY = {
  en: {
    title: "Ask Radar support",
    intro: "You are chatting with an AI assistant. It answers simple questions and points you to a human when needed.",
    placeholder: "Type your question",
    send: "Send",
    hello: "Hi! I'm Radar's AI assistant. What can I help you with?",
    rate: "You have asked a lot of questions in a short time. Please try again later or email us.",
    down: "I could not answer right now. Please email us instead.",
    human: "Email a human",
  },
  sv: {
    title: "Fråga Radar-support",
    intro: "Du chattar med en AI-assistent. Den svarar på enkla frågor och hänvisar till en människa när det behövs.",
    placeholder: "Skriv din fråga",
    send: "Skicka",
    hello: "Hej! Jag är Radars AI-assistent. Vad kan jag hjälpa dig med?",
    rate: "Du har ställt många frågor på kort tid. Försök igen senare eller mejla oss.",
    down: "Jag kunde inte svara just nu. Mejla oss i stället.",
    human: "Mejla en människa",
  },
};

export function SupportChat() {
  const { locale } = useI18n();
  const c = COPY[locale === "sv" ? "sv" : "en"];
  const ask = useServerFn(askSupport);
  const limitFn = useServerFn(getAssetLimit);
  const plan = useQuery({ queryKey: ["assets", "limit"], queryFn: () => limitFn() });
  const [turns, setTurns] = useState<Turn[]>([{ role: "assistant", text: c.hello }]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [escalate, setEscalate] = useState(false);

  async function send() {
    const q = text.trim();
    if (!q || busy) return;
    const next: Turn[] = [...turns, { role: "user", text: q }];
    setTurns(next);
    setText("");
    setBusy(true);
    try {
      const res = await ask({ data: { history: next.slice(1) } });
      if ("error" in res) {
        setTurns([...next, { role: "assistant", text: res.error === "rate" ? c.rate : c.down }]);
        setEscalate(true);
      } else {
        setTurns([...next, { role: "assistant", text: res.answer }]);
        setEscalate(res.escalate);
      }
    } catch {
      setTurns([...next, { role: "assistant", text: c.down }]);
      setEscalate(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel space-y-3 p-5">
      <h2 className="flex items-center gap-2 text-lg font-medium"><Bot className="size-5" />{c.title}</h2>
      <p className="text-xs text-muted-foreground">{c.intro}</p>
      <div className="max-h-72 space-y-2 overflow-y-auto">
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "ml-8 rounded-lg bg-primary/10 p-2 text-sm" : "mr-8 rounded-lg bg-muted p-2 text-sm"}>
            {t.text}
          </div>
        ))}
      </div>
      {escalate && (
        <a className="text-sm font-medium text-primary underline" href={`mailto:${supportEmailFor(plan.data?.isPro ?? false)}`}>{c.human}</a>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={c.placeholder} maxLength={600} />
        <Button type="submit" disabled={busy || !text.trim()}>{c.send}</Button>
      </form>
    </section>
  );
}
