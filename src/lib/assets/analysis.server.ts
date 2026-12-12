import type { SupabaseClient } from "@supabase/supabase-js";
import { ALWAYS_ON_ASSET_IDS, MOVE_THRESHOLD_PCT, type CatalogAsset } from "./catalog";
import { loadAssetMap } from "./registry.server";
import type { Headline } from "./news";

type Db = SupabaseClient<any, any, any>;

export const MAX_ANALYSES_PER_TICK = 3;
export const MAX_ANALYSES_PER_ASSET_PER_DAY = 6;
/** A trigger older than this is no longer news; skip instead of analysing late. */
/** Hard ceiling on paid AI analyses per day across everything. Beyond it, template alerts only. */
export const MAX_AI_ANALYSES_PER_DAY = 150;
/**
 * Launch pool: this many AI analyses per day may go to assets that only free
 * users watch, so the product is not empty before the first paying users exist.
 * Lower it (or set 0) when paying users carry the load.
 */
export const FREE_AI_POOL_PER_DAY = 40;
export const FREE_POOL_MARK = ":free-pool";
export const MAX_TRIGGER_AGE_MS = 2 * 3_600_000;

export interface AnalysisDraft {
  direction: "up" | "down" | "mixed";
  strength: number;
  headline_en: string;
  headline_sv: string;
  summary_en: string;
  summary_sv: string;
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["direction", "strength", "headline_en", "headline_sv", "summary_en", "summary_sv"],
  properties: {
    direction: { type: "string", enum: ["up", "down", "mixed"] },
    strength: { type: "integer", minimum: 1, maximum: 5 },
    headline_en: { type: "string" },
    headline_sv: { type: "string" },
    summary_en: { type: "string" },
    summary_sv: { type: "string" },
  },
};

const SYSTEM = `You write short market alerts for retail investors. A price just moved unusually.
Rules:
- Facts first: state the move using the numbers given. Then, separately, give the likely driver ONLY if one of the provided headlines plausibly explains it. If no headline does, say the cause is unclear. Never invent news, numbers or sources.
- Label interpretation as interpretation ("may reflect", "likely linked to"). Correlation is not proof.
- No investment advice, no buy/sell language, no predictions of future prices.
- direction: the direction the price moved (up/down), or "mixed" if the picture is conflicting.
- strength 1-5: how significant this looks (size of move for this kind of asset plus whether a clear driver exists).
- headline: max 80 characters. summary: 2-3 sentences, plain language.
- Write every field in BOTH English and Swedish.`;

export function buildPrompt(
  asset: CatalogAsset,
  trigger: { window_kind: string; direction: string; change_pct: number; price_from: number; price_to: number },
  headlines: Headline[],
): string {
  const windowText = trigger.window_kind === "short" ? "the last hour" : "the last 24 hours";
  const lines = headlines.length
    ? headlines.map((h, i) => `${i + 1}. [${h.source}] ${h.title}`).join("\n")
    : "(no recent headlines found)";
  return `Asset: ${asset.name.en} (${asset.symbol}), type ${asset.kind}.
Move: ${trigger.change_pct > 0 ? "+" : ""}${trigger.change_pct}% over ${windowText} (from ${trigger.price_from} to ${trigger.price_to}).
Recent headlines:
${lines}`;
}

type Analyze = (asset: CatalogAsset, prompt: string) => Promise<AnalysisDraft>;
type Headlines = (asset: CatalogAsset) => Promise<Headline[]>;

async function defaultAnalyze(_asset: CatalogAsset, prompt: string): Promise<AnalysisDraft> {
  const { chatJson, MODELS } = await import("../ai/gateway.server");
  return chatJson<AnalysisDraft>({
    model: MODELS.fast,
    system: SYSTEM,
    user: prompt,
    schemaName: "asset_alert",
    schema: SCHEMA,
  });
}

export function clampDraft(d: AnalysisDraft): AnalysisDraft {
  const strength = Math.min(5, Math.max(1, Math.round(d.strength)));
  const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  return {
    direction: d.direction,
    strength,
    headline_en: cut(d.headline_en, 120),
    headline_sv: cut(d.headline_sv, 120),
    summary_en: cut(d.summary_en, 700),
    summary_sv: cut(d.summary_sv, 700),
  };
}


/** Strength 1-5 from how far the move exceeded this asset type's alert threshold. */
export function templateStrength(kind: CatalogAsset["kind"], windowKind: string, changePct: number): number {
  const limits = MOVE_THRESHOLD_PCT[kind];
  const ratio = Math.abs(changePct) / (windowKind === "short" ? limits.short : limits.day);
  if (ratio >= 3) return 5;
  if (ratio >= 2) return 4;
  if (ratio >= 1.5) return 3;
  return 2;
}

/** Plain, factual alert text with no AI: numbers plus the headlines found. */
export function templateDraft(
  asset: CatalogAsset,
  trig: { window_kind: string; direction: string; change_pct: number; price_from: number; price_to: number },
  headlineCount: number,
): AnalysisDraft {
  const pct = `${trig.change_pct > 0 ? "+" : ""}${trig.change_pct}%`;
  const up = trig.direction === "up";
  const en = trig.window_kind === "short" ? "in the last hour" : "in the last 24 hours";
  const sv = trig.window_kind === "short" ? "den senaste timmen" : "de senaste 24 timmarna";
  const moved = `${trig.price_from} → ${trig.price_to}`;
  return {
    direction: up ? "up" : "down",
    strength: templateStrength(asset.kind, trig.window_kind, trig.change_pct),
    headline_en: `${asset.name.en} ${up ? "rose" : "fell"} ${pct} ${en}`,
    headline_sv: `${asset.name.sv} ${up ? "steg" : "föll"} ${pct} ${sv}`,
    summary_en: `Unusual move: ${moved}. ${headlineCount ? "Recent headlines are linked below; Radar has not analysed the cause." : "No related headlines were found, so the cause is unclear."} Upgrade for a full written analysis.`,
    summary_sv: `Ovanlig rörelse: ${moved}. ${headlineCount ? "Senaste rubriker finns som länkar nedan; Radar har inte analyserat orsaken." : "Inga relaterade rubriker hittades, så orsaken är oklar."} Uppgradera för en fullständig analys.`,
  };
}

/** Does anyone on a paid plan (or an internal account) watch this asset? */
export async function hasPayingWatcher(db: Db, assetId: string): Promise<boolean> {
  const { data: w } = await db.from("asset_watches").select("user_id").eq("asset_id", assetId).limit(1000);
  const ids = (w ?? []).map((r: { user_id: string }) => r.user_id);
  if (ids.length === 0) return false;
  const [{ data: subs }, { data: internal }] = await Promise.all([
    db.from("subscriptions").select("user_id, current_period_end").in("user_id", ids).in("status", ["active", "trialing", "past_due"]).limit(1000),
    db.from("profiles").select("id").in("id", ids).eq("is_internal", true).neq("plan_key", "free").limit(1),
  ]);
  const now = Date.now();
  const paying = (subs ?? []).some((s: { current_period_end: string | null }) => !s.current_period_end || Date.parse(s.current_period_end) > now);
  return paying || (internal ?? []).length > 0;
}

/**
 * Analyse pending triggers once per move — the result is shared by everyone who
 * watches the asset, so cost does not grow with the number of users.
 */
export async function analysePendingTriggers(
  db: Db,
  options: { now?: number; analyze?: Analyze; headlines?: Headlines; model?: string } = {},
): Promise<{ analysed: number; skipped: number; failed: number }> {
  const now = options.now ?? Date.now();
  const out = { analysed: 0, skipped: 0, failed: 0 };
  const analyze = options.analyze ?? defaultAnalyze;
  const assetMap = await loadAssetMap(db);
  const headlinesFor =
    options.headlines ?? (async (a: CatalogAsset) => (await import("./news.server")).fetchHeadlines(a, now));

  const { data: pending } = await db
    .from("asset_triggers")
    .select("*")
    .eq("analysis_status", "pending")
    .order("detected_at", { ascending: true })
    .limit(20);

  let done = 0;
  for (const trig of pending ?? []) {
    const finish = (status: string) => db.from("asset_triggers").update({ analysis_status: status }).eq("id", trig.id);
    const asset = assetMap.get(trig.asset_id);
    if (!asset || now - Date.parse(trig.detected_at) > MAX_TRIGGER_AGE_MS) {
      await finish("skipped");
      out.skipped++;
      continue;
    }
    if (done >= MAX_ANALYSES_PER_TICK) break;

    const { count: watchers } = await db
      .from("asset_watches")
      .select("user_id", { count: "exact", head: true })
      .eq("asset_id", asset.id);
    const { count: today } = await db
      .from("asset_analyses")
      .select("id", { count: "exact", head: true })
      .eq("asset_id", asset.id)
      .gte("created_at", new Date(now - 24 * 3_600_000).toISOString());
    if ((!watchers && !ALWAYS_ON_ASSET_IDS.includes(asset.id)) || (today ?? 0) >= MAX_ANALYSES_PER_ASSET_PER_DAY) {
      await finish("skipped");
      out.skipped++;
      continue;
    }

    // Claim before paying for anything: only one worker moves pending -> analysing.
    const { data: claimed } = await db
      .from("asset_triggers")
      .update({ analysis_status: "failed" })
      .eq("id", trig.id)
      .eq("analysis_status", "pending")
      .select("id");
    if (!claimed || claimed.length === 0) continue;
    done++;

    try {
      const headlines = await headlinesFor(asset);
      // AI is paid for by paying watchers (and a daily ceiling); everyone else gets a factual template.
      const since = new Date(now - 24 * 3_600_000).toISOString();
      const { count: aiToday } = await db
        .from("asset_analyses")
        .select("id", { count: "exact", head: true })
        .neq("model", "template")
        .gte("created_at", since);
      const underCeiling = (aiToday ?? 0) < MAX_AI_ANALYSES_PER_DAY;
      const paid = underCeiling && (await hasPayingWatcher(db, asset.id));
      let fromPool = false;
      if (underCeiling && !paid) {
        const { count: poolToday } = await db
          .from("asset_analyses")
          .select("id", { count: "exact", head: true })
          .like("model", `%${FREE_POOL_MARK}`)
          .gte("created_at", since);
        fromPool = (poolToday ?? 0) < FREE_AI_POOL_PER_DAY;
      }
      const useAi = paid || fromPool;
      const draft = useAi
        ? clampDraft(await analyze(asset, buildPrompt(asset, trig, headlines)))
        : templateDraft(asset, trig, headlines.length);
      const { error } = await db.from("asset_analyses").insert({
        trigger_id: trig.id,
        asset_id: asset.id,
        ...draft,
        sources: headlines.map((h) => ({ title: `${h.source}: ${h.title}`, url: h.url })),
        model: useAi ? `${options.model ?? "google/gemini-3.6-flash"}${fromPool ? FREE_POOL_MARK : ""}` : "template",
      });
      if (error) throw new Error("analysis insert failed");
      await finish("done");
      out.analysed++;
    } catch {
      out.failed++; // stays "failed": never retried, never paid twice
    }
  }
  return out;
}
