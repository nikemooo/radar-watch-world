-- Shared asset layer: free price ticks, unusual-move triggers and per-user watches.
-- The catalogue itself lives in code (src/lib/assets/catalog.ts); asset_id is its slug.

CREATE TABLE public.asset_ticks (
 id bigserial PRIMARY KEY,
 asset_id text NOT NULL,
 price double precision NOT NULL CHECK (price > 0),
 currency text,
 observed_at timestamptz NOT NULL,
 fetched_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX asset_ticks_asset_time_idx ON public.asset_ticks (asset_id, fetched_at DESC);
REVOKE ALL ON public.asset_ticks FROM anon, authenticated;
GRANT SELECT ON public.asset_ticks TO authenticated;
GRANT ALL ON public.asset_ticks TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.asset_ticks_id_seq TO service_role;
ALTER TABLE public.asset_ticks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read asset ticks" ON public.asset_ticks FOR SELECT TO authenticated USING (true);

CREATE TABLE public.asset_triggers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 asset_id text NOT NULL,
 window_kind text NOT NULL CHECK (window_kind IN ('short','day')),
 direction text NOT NULL CHECK (direction IN ('up','down')),
 change_pct double precision NOT NULL,
 price_from double precision NOT NULL,
 price_to double precision NOT NULL,
 detected_at timestamptz NOT NULL DEFAULT now(),
 analysis_status text NOT NULL DEFAULT 'pending' CHECK (analysis_status IN ('pending','done','skipped','failed'))
);
CREATE INDEX asset_triggers_asset_time_idx ON public.asset_triggers (asset_id, detected_at DESC);
REVOKE ALL ON public.asset_triggers FROM anon, authenticated;
GRANT SELECT ON public.asset_triggers TO authenticated;
GRANT ALL ON public.asset_triggers TO service_role;
ALTER TABLE public.asset_triggers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read asset triggers" ON public.asset_triggers FOR SELECT TO authenticated USING (true);

CREATE TABLE public.asset_watches (
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 asset_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (user_id, asset_id)
);
CREATE INDEX asset_watches_asset_idx ON public.asset_watches (asset_id);
REVOKE ALL ON public.asset_watches FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.asset_watches TO authenticated;
GRANT ALL ON public.asset_watches TO service_role;
ALTER TABLE public.asset_watches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own asset watches" ON public.asset_watches FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users add own asset watches" ON public.asset_watches FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users remove own asset watches" ON public.asset_watches FOR DELETE TO authenticated USING (user_id = auth.uid());
