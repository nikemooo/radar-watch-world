import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { EyeOff, ExternalLink, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ASSET_CATALOG } from "@/lib/assets/catalog";
import { setPulseHidden, getAssetLimit } from "@/lib/assets/watch.functions";
import { UpgradeBanner } from "@/components/upgrade-banner";
import { summarise, type OutcomeRow } from "@/lib/assets/outcomes";

export const Route = createFileRoute("/_authenticated/pulse")({
  head: () => ({
    meta: [
      { title: "Market Pulse — Radar" },
      { name: "description", content: "What just moved in the markets, and why." },
    ],
  }),
  component: Pulse,
});

const COPY = {
  en: {
    title: "Market Pulse",
    intro: "Notable moves across the markets Radar follows, including ones you do not watch. Hide the assets you do not care about.",
    empty: "Nothing notable has moved yet. New moves appear here as they happen.",
    hide: "Hide",
    hidden: "Hidden assets (tap to show again)",
    watchMore: "Choose what to watch",
    sources: "Sources",
    strength: "Strength",
    teaser: "The full analysis is part of the paid plans.",
    trackTitle: (d: number) => `Track record, last ${d} days`,
    trackHint: "After each flagged move we check the price 1, 4 and 24 hours later. \"Continued\" means the price kept going in the same direction. This is statistics, not a forecast or advice.",
    trackNone: "Collecting data. Results appear after a few flagged moves.",
    trackRow: (h: string, n: number, k: number) => `${h} later: continued ${k} of ${n} times`,
  },
  sv: {
    title: "Marknadspuls",
    intro: "Anmärkningsvärda rörelser på de marknader Radar följer, även sådana du inte bevakar. Dölj de tillgångar du inte bryr dig om.",
    empty: "Inget anmärkningsvärt har hänt ännu. Nya rörelser dyker upp här när de sker.",
    hide: "Dölj",
    hidden: "Dolda tillgångar (tryck för att visa igen)",
    watchMore: "Välj vad du vill bevaka",
    sources: "Källor",
    strength: "Styrka",
    teaser: "Hela analysen ingår i betalplanerna.",
    trackTitle: (d: number) => `Spårrekord, senaste ${d} dagarna`,
    trackHint: "Efter varje flaggad rörelse kontrollerar vi priset 1, 4 och 24 timmar senare. \"Fortsatte\" betyder att priset fortsatte åt samma håll. Det är statistik, inte en prognos eller rådgivning.",
    trackNone: "Samlar in data. Resultat visas efter några flaggade rörelser.",
    trackRow: (h: string, n: number, k: number) => `${h} senare: fortsatte ${k} av ${n} gånger`,
  },
};

function timeAgo(iso: string, lang: string): string {
  const mins = Math.round((Date.parse(iso) - Date.now()) / 60_000);
  const f = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
  if (Math.abs(mins) < 60) return f.format(mins, "minute");
  if (Math.abs(mins) < 60 * 48) return f.format(Math.round(mins / 60), "hour");
  return f.format(Math.round(mins / 1440), "day");
}

function Pulse() {
  const { locale } = useI18n();
  const lang = locale === "sv" ? "sv" : "en";
  const c = COPY[lang];
  const queryClient = useQueryClient();
  const hideFn = useServerFn(setPulseHidden);
  const limitFn = useServerFn(getAssetLimit);
  const planQuery = useQuery({ queryKey: ["assets", "limit"], queryFn: () => limitFn() });
  const teaser = planQuery.data?.planKey === "free";
  const historyDays = planQuery.data?.historyDays ?? 7;
  const track = useQuery({
    queryKey: ["assets", "outcomes", historyDays],
    queryFn: async () => {
      const since = new Date(Date.now() - historyDays * 86_400_000).toISOString();
      const { data: rows } = await (supabase as any)
        .from("asset_outcomes")
        .select("direction, price_at, price_1h, price_4h, price_24h")
        .gte("detected_at", since)
        .limit(2000);
      return (rows ?? []) as OutcomeRow[];
    },
  });

  const { data, isLoading } = useQuery({
    queryKey: ["pulse"],
    queryFn: async () => {
      const since = new Date(Date.now() - 72 * 3_600_000).toISOString();
      const [analyses, custom, settings] = await Promise.all([
        supabase
          .from("asset_analyses")
          .select("id, asset_id, direction, strength, headline_en, headline_sv, summary_en, summary_sv, sources, created_at")
          .gte("created_at", since)
          .gte("strength", 2)
          .order("created_at", { ascending: false })
          .limit(100),
        supabase.from("custom_assets").select("id, name").limit(500),
        supabase.from("asset_settings").select("hidden_assets").maybeSingle(),
      ]);
      const names = new Map<string, string>(ASSET_CATALOG.map((a) => [a.id, a.name[lang]]));
      for (const a of custom.data ?? []) names.set(a.id, a.name);
      return { rows: analyses.data ?? [], names, hidden: (settings.data?.hidden_assets ?? []) as string[] };
    },
    refetchInterval: 60_000,
  });

  const toggle = useMutation({
    mutationFn: (v: { assetId: string; hidden: boolean }) => hideFn({ data: v }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pulse"] }),
  });

  const hiddenSet = new Set(data?.hidden ?? []);
  const visible = (data?.rows ?? []).filter((r) => !hiddenSet.has(r.asset_id));

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{c.intro}</p>
      </div>
      <UpgradeBanner />

      {isLoading || !data ? (
        <Skeleton className="h-64 w-full" />
      ) : visible.length === 0 ? (
        <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
          {c.empty}{" "}
          <Link to="/assets" className="underline">{c.watchMore}</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((r) => {
            const sources = (Array.isArray(r.sources) ? r.sources : []) as { title: string; url: string }[];
            const Icon = r.direction === "up" ? TrendingUp : r.direction === "down" ? TrendingDown : Minus;
            const color = r.direction === "up" ? "text-emerald-500" : r.direction === "down" ? "text-red-500" : "text-muted-foreground";
            return (
              <article key={r.id} className="space-y-2 rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Icon className={`h-4 w-4 ${color}`} />
                      <span className="font-medium text-foreground">{data.names.get(r.asset_id) ?? r.asset_id}</span>
                      <span>· {timeAgo(r.created_at, lang)}</span>
                      <span>· {c.strength} {r.strength}/5</span>
                    </div>
                    <h2 className="mt-1 font-medium">{lang === "sv" ? r.headline_sv : r.headline_en}</h2>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => toggle.mutate({ assetId: r.asset_id, hidden: true })}>
                    <EyeOff className="mr-1 h-4 w-4" />{c.hide}
                  </Button>
                </div>
                {teaser ? (
                  <TeaserText text={(lang === "sv" ? r.summary_sv : r.summary_en) ?? ""} note={c.teaser} />
                ) : (
                  <p className="whitespace-pre-line text-sm text-muted-foreground">{lang === "sv" ? r.summary_sv : r.summary_en}</p>
                )}
                {!teaser && sources.length > 0 && (
                  <div className="space-y-1 text-xs">
                    <div className="text-muted-foreground">{c.sources}</div>
                    {sources.slice(0, 4).map((s) => (
                      <a key={s.url} href={s.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 text-primary hover:underline">
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{s.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <section className="space-y-2 rounded-lg border bg-card p-4">
        <h2 className="text-sm font-medium">{c.trackTitle(historyDays)}</h2>
        {(["1h", "4h", "24h"] as const).map((h) => {
          const r = summarise(track.data ?? [], h);
          return r.measured >= 3 ? (
            <p key={h} className="text-sm">{c.trackRow(h, r.measured, r.continued)}</p>
          ) : null;
        })}
        {summarise(track.data ?? [], "1h").measured < 3 && <p className="text-sm text-muted-foreground">{c.trackNone}</p>}
        <p className="text-xs text-muted-foreground">{c.trackHint}</p>
      </section>

      {data && data.hidden.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{c.hidden}</h2>
          <div className="flex flex-wrap gap-2">
            {data.hidden.map((id) => (
              <Button key={id} size="sm" variant="outline" onClick={() => toggle.mutate({ assetId: id, hidden: false })}>
                {data.names.get(id) ?? id}
              </Button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** First sentence in the clear, the rest blurred. A teaser, not a security boundary. */
function TeaserText({ text, note }: { text: string; note: string }) {
  const m = text.match(/^(.+?[.!?])(\s|$)/s);
  const head = m ? m[1]! : text.slice(0, 80);
  const rest = text.slice(head.length).trim();
  return (
    <div className="text-sm text-muted-foreground">
      <p>{head}</p>
      {rest && (
        <p aria-hidden className="mt-1 select-none whitespace-pre-line blur-sm">
          {rest.slice(0, 240)}
        </p>
      )}
      <p className="mt-1 text-xs text-primary">{note}</p>
    </div>
  );
}
