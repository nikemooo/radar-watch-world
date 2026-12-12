import { UpgradeBanner } from "@/components/upgrade-banner";
import { createFileRoute } from "@tanstack/react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, TrendingDown, TrendingUp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ASSET_CATALOG, type AssetKind } from "@/lib/assets/catalog";
import { addCustomAsset, getAssetLimit, searchAssets, setAssetWatch } from "@/lib/assets/watch.functions";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import type { SearchHit } from "@/lib/assets/yahoo-search";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { AssetPreferences } from "@/components/asset-preferences";
import type { AssetDatabase } from "@/lib/assets/database";

// Reuse the existing authenticated client; this does not apply the pending schema.
const assetClient = supabase as unknown as SupabaseClient<AssetDatabase>;

export const Route = createFileRoute("/_authenticated/assets")({
  head: () => ({
    meta: [
      { title: "Assets — Radar" },
      { name: "description", content: "Choose which markets Radar should watch for you." },
      { property: "og:title", content: "Assets — Radar" },
      { property: "og:description", content: "Choose which markets Radar should watch for you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Assets,
});

const COPY = {
  en: {
    title: "Assets",
    intro: "Pick the markets you want Radar to watch. Prices are checked every few minutes; Radar reacts when something moves unusually.",
    watch: "Watch",
    watching: "Watching",
    searchTitle: "Watch anything",
    searchHint: "Search any stock, crypto, currency, index or commodity by name or ticker.",
    searchPlaceholder: "e.g. Spotify, SAAB-B.ST, DOGE-USD",
    searchBtn: "Search",
    noHits: "No matches.",
    yours: "Your own",
    notice: { unknown_symbol: "Could not find a live price for that symbol.", invalid: "That is not a valid symbol.", capacity: "Radar cannot add more new symbols right now." } as Record<string, string>,
    last: "Last price",
    noPrice: "Waiting for first price",
    moved: "Recent move",
    limitInfo: (n: number, max: number, delay: number) => `You are watching ${n} of ${max} assets on your plan.${delay ? ` Alerts arrive about ${delay} minutes after the move; paid plans get them immediately.` : ""}`,
    limitHit: (max: number) => `Your plan allows ${max} watched assets. Stop watching one first, or upgrade.`,
    kinds: { crypto: "Crypto", commodity: "Gold, oil & commodities", fx: "Currencies", index: "Indices", stock: "Stocks" } as Record<AssetKind, string>,
  },
  sv: {
    title: "Tillgångar",
    intro: "Välj vilka marknader Radar ska bevaka åt dig. Priser kontrolleras med några minuters mellanrum, och Radar reagerar när något rör sig ovanligt mycket.",
    watch: "Bevaka",
    watching: "Bevakar",
    searchTitle: "Bevaka vad du vill",
    searchHint: "Sök efter valfri aktie, krypto, valuta, index eller råvara med namn eller ticker.",
    searchPlaceholder: "t.ex. Spotify, SAAB-B.ST, DOGE-USD",
    searchBtn: "Sök",
    noHits: "Inga träffar.",
    yours: "Dina egna",
    notice: { unknown_symbol: "Hittade inget aktuellt pris för den symbolen.", invalid: "Det är inte en giltig symbol.", capacity: "Radar kan inte lägga till fler nya symboler just nu." } as Record<string, string>,
    last: "Senaste pris",
    noPrice: "Väntar på första priset",
    moved: "Senaste rörelse",
    limitInfo: (n: number, max: number, delay: number) => `Du bevakar ${n} av ${max} tillgångar i din plan.${delay ? ` Notiser kommer cirka ${delay} minuter efter rörelsen; betalplaner får dem direkt.` : ""}`,
    limitHit: (max: number) => `Din plan tillåter ${max} bevakade tillgångar. Sluta bevaka en först, eller uppgradera.`,
    kinds: { crypto: "Krypto", commodity: "Guld, olja & råvaror", fx: "Valutor", index: "Index", stock: "Aktier" } as Record<AssetKind, string>,
  },
};

const ORDER: AssetKind[] = ["crypto", "commodity", "fx", "index", "stock"];

function Assets() {
  const { locale } = useI18n();
  const c = COPY[locale === "sv" ? "sv" : "en"];
  const lang = locale === "sv" ? "sv" : "en";
  const queryClient = useQueryClient();
  const setWatch = useServerFn(setAssetWatch);
  const limitFn = useServerFn(getAssetLimit);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const searchFn = useServerFn(searchAssets);
  const addFn = useServerFn(addCustomAsset);
  const search = useMutation({ mutationFn: async () => (await searchFn({ data: { query: q } })).hits, onSuccess: setHits });
  const addAsset = useMutation({
    mutationFn: async (yahoo: string) => {
      const res = await addFn({ data: { yahoo } });
      if ("error" in res) throw new Error(res.error === "limit" ? c.limitHit(res.limit ?? 0) : (c.notice[res.error] ?? res.error));
    },
    onError: (e: Error) => toast.error(e.message),
    onSuccess: () => {
      setHits(null);
      setQ("");
      void queryClient.invalidateQueries({ queryKey: ["assets", "overview"] });
    },
  });
  const limitQuery = useQuery({ queryKey: ["assets", "limit"], queryFn: () => limitFn() });

  const { data, isLoading } = useQuery({
    queryKey: ["assets", "overview"],
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
      const [watches, ticks, triggers, custom] = await Promise.all([
        assetClient.from("asset_watches").select("asset_id"),
        assetClient.from("asset_ticks").select("asset_id, price, currency, fetched_at").order("fetched_at", { ascending: false }).limit(400),
        assetClient.from("asset_triggers").select("asset_id, direction, change_pct, detected_at").gte("detected_at", since).order("detected_at", { ascending: false }).limit(100),
        assetClient.from("custom_assets").select("id, yahoo, symbol, name, kind"),
      ]);
      if (watches.error) throw watches.error;
      const price = new Map<string, { price: number; currency: string | null }>();
      for (const t of ticks.data ?? []) if (!price.has(t.asset_id)) price.set(t.asset_id, { price: t.price, currency: t.currency });
      const move = new Map<string, { direction: string; pct: number }>();
      for (const t of triggers.data ?? []) if (!move.has(t.asset_id)) move.set(t.asset_id, { direction: t.direction, pct: t.change_pct });
      const watched = new Set((watches.data ?? []).map((w) => w.asset_id));
      const mine = (custom.data ?? []).filter((a) => watched.has(a.id));
      return { watched, price, move, mine };
    },
  });

  const toggle = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => {
      const res = await setWatch({ data: { assetId: id, on } });
      if ("error" in res) {
        if (res.error === "limit") throw new Error(c.limitHit(res.limit ?? 0));
        throw new Error("Unknown asset");
      }
    },
    onError: (e: Error) => toast.error(e.message),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assets", "overview"] }),
  });

  return (
    <div className="mx-auto max-w-3xl space-y-8 p-4 md:p-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{c.intro}</p>
        {limitQuery.data && data && (
          <p className="mt-2 text-sm">{c.limitInfo(data.watched.size, limitQuery.data.limit, limitQuery.data.delayMinutes)}</p>
        )}
      </div>
      <UpgradeBanner />
      {isLoading || !data ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <section className="space-y-3">
            <h2 className="text-sm font-medium">{c.searchTitle}</h2>
            <p className="text-xs text-muted-foreground">{c.searchHint}</p>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (q.trim().length >= 2) search.mutate();
              }}
            >
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={c.searchPlaceholder} />
              <Button type="submit" disabled={search.isPending || q.trim().length < 2}>{c.searchBtn}</Button>
            </form>
            {hits && hits.length === 0 && <p className="text-sm text-muted-foreground">{c.noHits}</p>}
            {hits?.map((h) => (
              <div key={h.yahoo} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3">
                <div className="min-w-0">
                  <div className="truncate font-medium">{h.name}</div>
                  <div className="text-xs text-muted-foreground">{h.yahoo}{h.exchange ? ` · ${h.exchange}` : ""} · {c.kinds[h.kind]}</div>
                </div>
                <Button size="sm" variant="outline" disabled={addAsset.isPending} onClick={() => addAsset.mutate(h.yahoo)}>
                  <Eye className="mr-1 h-4 w-4" />{c.watch}
                </Button>
              </div>
            ))}
          </section>
          {data.mine.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">{c.yours}</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.mine.map((a) => {
                  const p = data.price.get(a.id);
                  const m = data.move.get(a.id);
                  return (
                    <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3">
                      <div className="min-w-0">
                        <div className="truncate font-medium">{a.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {a.yahoo}{p ? ` · ${c.last}: ${p.price.toLocaleString(lang, { maximumFractionDigits: 4 })}${p.currency ? ` ${p.currency}` : ""}` : ` · ${c.noPrice}`}
                        </div>
                        {m && (
                          <div className={`mt-1 text-xs ${m.direction === "up" ? "text-emerald-500" : "text-red-500"}`}>
                            {c.moved}: {m.pct > 0 ? "+" : ""}{m.pct}%
                          </div>
                        )}
                      </div>
                      <Button size="sm" variant="secondary" disabled={toggle.isPending} onClick={() => toggle.mutate({ id: a.id, on: false })}>
                        <Eye className="mr-1 h-4 w-4" />{c.watching}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
          {ORDER.map((kind) => (
          <section key={kind} className="space-y-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">{c.kinds[kind]}</h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {ASSET_CATALOG.filter((a) => a.kind === kind).map((a) => {
                const on = data.watched.has(a.id);
                const p = data.price.get(a.id);
                const m = data.move.get(a.id);
                return (
                  <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg border bg-card p-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{a.name[lang]}</div>
                      <div className="text-xs text-muted-foreground">
                        {a.symbol}
                        {on && (p ? ` · ${c.last}: ${p.price.toLocaleString(lang, { maximumFractionDigits: 4 })}${p.currency ? ` ${p.currency}` : ""}` : ` · ${c.noPrice}`)}
                      </div>
                      {on && m && (
                        <div className={`mt-1 flex items-center gap-1 text-xs ${m.direction === "up" ? "text-emerald-500" : "text-red-500"}`}>
                          {m.direction === "up" ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                          {c.moved}: {m.pct > 0 ? "+" : ""}{m.pct}%
                        </div>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant={on ? "secondary" : "outline"}
                      disabled={toggle.isPending}
                      onClick={() => toggle.mutate({ id: a.id, on: !on })}
                    >
                      {on ? <Eye className="mr-1 h-4 w-4" /> : <EyeOff className="mr-1 h-4 w-4" />}
                      {on ? c.watching : c.watch}
                    </Button>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        </>
      )}
      <AssetPreferences />
    </div>
  );
}
