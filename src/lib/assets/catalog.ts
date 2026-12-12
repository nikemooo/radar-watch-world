/**
 * The launch catalogue: 30 assets a user can choose to watch.
 *
 * Plain data, client-safe. `yahoo` is the free price-feed ticker. The list is
 * meant to grow: add a row here and the watcher picks it up.
 */
export type AssetKind = "crypto" | "commodity" | "fx" | "index" | "stock";

export interface CatalogAsset {
  id: string;
  symbol: string;
  name: { en: string; sv: string };
  kind: AssetKind;
  yahoo: string;
}

/** Price move (percent) inside the short window that counts as unusual. */
export const SHORT_WINDOW_MINUTES = 60;
export const MOVE_THRESHOLD_PCT: Record<AssetKind, { short: number; day: number }> = {
  fx: { short: 0.25, day: 0.8 },
  index: { short: 0.5, day: 1.5 },
  commodity: { short: 0.9, day: 3 },
  stock: { short: 1.5, day: 4 },
  crypto: { short: 2, day: 6 },
};

const a = (
  id: string,
  symbol: string,
  en: string,
  sv: string,
  kind: AssetKind,
  yahoo: string,
): CatalogAsset => ({ id, symbol, name: { en, sv }, kind, yahoo });

export const ASSET_CATALOG: readonly CatalogAsset[] = [
  a("bitcoin", "BTC", "Bitcoin", "Bitcoin", "crypto", "BTC-USD"),
  a("ethereum", "ETH", "Ethereum", "Ethereum", "crypto", "ETH-USD"),
  a("solana", "SOL", "Solana", "Solana", "crypto", "SOL-USD"),
  a("xrp", "XRP", "XRP", "XRP", "crypto", "XRP-USD"),
  a("gold", "XAU", "Gold", "Guld", "commodity", "GC=F"),
  a("silver", "XAG", "Silver", "Silver", "commodity", "SI=F"),
  a("brent", "BRENT", "Brent oil", "Brentolja", "commodity", "BZ=F"),
  a("wti", "WTI", "WTI oil", "WTI-olja", "commodity", "CL=F"),
  a("natgas", "NG", "Natural gas", "Naturgas", "commodity", "NG=F"),
  a("copper", "HG", "Copper", "Koppar", "commodity", "HG=F"),
  a("eurusd", "EUR/USD", "Euro / US dollar", "Euro / US-dollar", "fx", "EURUSD=X"),
  a("usdsek", "USD/SEK", "US dollar / Swedish krona", "US-dollar / svensk krona", "fx", "USDSEK=X"),
  a("eursek", "EUR/SEK", "Euro / Swedish krona", "Euro / svensk krona", "fx", "EURSEK=X"),
  a("gbpusd", "GBP/USD", "Pound / US dollar", "Pund / US-dollar", "fx", "GBPUSD=X"),
  a("usdjpy", "USD/JPY", "US dollar / Japanese yen", "US-dollar / japansk yen", "fx", "USDJPY=X"),
  a("spx", "S&P 500", "S&P 500", "S&P 500", "index", "^GSPC"),
  a("ndx", "NASDAQ 100", "Nasdaq 100", "Nasdaq 100", "index", "^NDX"),
  a("dax", "DAX", "DAX", "DAX", "index", "^GDAXI"),
  a("omx", "OMXS30", "OMX Stockholm 30", "OMXS30", "index", "^OMX"),
  a("nvda", "NVDA", "NVIDIA", "NVIDIA", "stock", "NVDA"),
  a("tsla", "TSLA", "Tesla", "Tesla", "stock", "TSLA"),
  a("aapl", "AAPL", "Apple", "Apple", "stock", "AAPL"),
  a("msft", "MSFT", "Microsoft", "Microsoft", "stock", "MSFT"),
  a("amzn", "AMZN", "Amazon", "Amazon", "stock", "AMZN"),
  a("googl", "GOOGL", "Alphabet (Google)", "Alphabet (Google)", "stock", "GOOGL"),
  a("meta", "META", "Meta", "Meta", "stock", "META"),
  a("volvb", "VOLV-B", "Volvo B", "Volvo B", "stock", "VOLV-B.ST"),
  a("ericb", "ERIC-B", "Ericsson B", "Ericsson B", "stock", "ERIC-B.ST"),
  a("investorb", "INVE-B", "Investor B", "Investor B", "stock", "INVE-B.ST"),
  a("hmb", "HM-B", "H&M B", "H&M B", "stock", "HM-B.ST"),
];

export function findAsset(id: string): CatalogAsset | undefined {
  return ASSET_CATALOG.find((x) => x.id === id);
}

/** Shown to new users as one-tap starting points. */
export const POPULAR_ASSET_IDS = ["bitcoin", "gold", "spx", "nvda", "usdsek"] as const;

/**
 * Priced and analysed even when nobody watches them, so the Market Pulse feed
 * is never empty. They draw on the free launch pool, not on paying users.
 */
export const ALWAYS_ON_ASSET_IDS: readonly string[] = POPULAR_ASSET_IDS;
