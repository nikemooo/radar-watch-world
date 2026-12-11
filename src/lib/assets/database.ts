import type { Database } from "@/integrations/supabase/types";

// Keep the pending migration's schema separate from generated backend types.
type Table<Row, Insert> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Insert>;
  Relationships: [];
};

type AssetTick = {
  id: number;
  asset_id: string;
  price: number;
  currency: string | null;
  observed_at: string;
  fetched_at: string;
};

type AssetTrigger = {
  id: string;
  asset_id: string;
  window_kind: "short" | "day";
  direction: "up" | "down";
  change_pct: number;
  price_from: number;
  price_to: number;
  detected_at: string;
  analysis_status: "pending" | "done" | "skipped" | "failed";
};

type AssetWatch = { user_id: string; asset_id: string; created_at: string };

export type AssetDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables"> & {
    Tables: Database["public"]["Tables"] & {
      asset_ticks: Table<AssetTick, Pick<AssetTick, "asset_id" | "price" | "observed_at"> & Partial<Omit<AssetTick, "asset_id" | "price" | "observed_at">>>;
      asset_triggers: Table<AssetTrigger, Omit<AssetTrigger, "id" | "detected_at" | "analysis_status"> & Partial<Pick<AssetTrigger, "id" | "detected_at" | "analysis_status">>>;
      asset_watches: Table<AssetWatch, Omit<AssetWatch, "created_at"> & Partial<Pick<AssetWatch, "created_at">>>;
    };
  };
};