-- Track record: what the price did after each flagged move (1h / 4h / 24h later).
CREATE TABLE public.asset_outcomes (
 trigger_id uuid PRIMARY KEY,
 asset_id text NOT NULL,
 direction text NOT NULL CHECK (direction IN ('up','down')),
 price_at double precision NOT NULL,
 detected_at timestamptz NOT NULL,
 price_1h double precision,
 price_4h double precision,
 price_24h double precision,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX asset_outcomes_time_idx ON public.asset_outcomes (detected_at DESC);
REVOKE ALL ON public.asset_outcomes FROM anon, authenticated;
GRANT SELECT ON public.asset_outcomes TO authenticated;
GRANT ALL ON public.asset_outcomes TO service_role;
ALTER TABLE public.asset_outcomes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read asset outcomes" ON public.asset_outcomes FOR SELECT TO authenticated USING (true);
