import type { AssetKind } from "./catalog";

export interface SearchHit {
  yahoo: string;
  symbol: string;
  name: string;
  kind: AssetKind;
  exchange: string | null;
}

const KIND: Record<string, AssetKind> = {
  EQUITY: "stock",
  ETF: "stock",
  MUTUALFUND: "stock",
  CRYPTOCURRENCY: "crypto",
  CURRENCY: "fx",
  INDEX: "index",
  FUTURE: "commodity",
};

/** Stable asset id for a Yahoo ticker, e.g. "NVDA" -> "y:nvda", "BTC-USD" -> "y:btc-usd". */
export function slugFor(yahoo: string): string {
  return `y:${yahoo.toLowerCase()}`;
}

export function isValidYahooSymbol(s: string): boolean {
  return /^[A-Za-z0-9.=^_-]{1,24}$/.test(s);
}

/** Turn Yahoo's search response into the few fields we use. Ignores anything unknown. */
export function mapSearchResults(json: unknown): SearchHit[] {
  const quotes = (json as { quotes?: unknown[] } | null)?.quotes;
  if (!Array.isArray(quotes)) return [];
  const hits: SearchHit[] = [];
  for (const q of quotes) {
    const r = q as Record<string, unknown>;
    const yahoo = typeof r["symbol"] === "string" ? r["symbol"] : "";
    const kind = KIND[String(r["quoteType"] ?? "").toUpperCase()];
    if (!kind || !isValidYahooSymbol(yahoo)) continue;
    const name = String(r["longname"] ?? r["shortname"] ?? yahoo).slice(0, 120);
    hits.push({
      yahoo,
      symbol: yahoo.replace(/=X$/, "").slice(0, 24),
      name,
      kind,
      exchange: typeof r["exchDisp"] === "string" ? r["exchDisp"] : null,
    });
  }
  return hits.slice(0, 8);
}
