import type { SupabaseClient } from "@supabase/supabase-js";
import { ASSET_CATALOG, type CatalogAsset } from "./catalog";

type Db = SupabaseClient<any, any, any>;

/** Built-in catalogue plus every user-added symbol, keyed by asset id. */
export async function loadAssetMap(db: Db): Promise<Map<string, CatalogAsset>> {
  const map = new Map<string, CatalogAsset>(ASSET_CATALOG.map((a) => [a.id, a]));
  const { data } = await db.from("custom_assets").select("id, yahoo, symbol, name, kind").limit(2000);
  for (const r of (data ?? []) as { id: string; yahoo: string; symbol: string; name: string; kind: CatalogAsset["kind"] }[]) {
    map.set(r.id, { id: r.id, yahoo: r.yahoo, symbol: r.symbol, kind: r.kind, name: { en: r.name, sv: r.name } });
  }
  return map;
}
