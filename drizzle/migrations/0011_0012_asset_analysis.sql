-- Shared analysis per asset move, and a delivery log per user (also measures latency).

CREATE TABLE public.asset_analyses (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 trigger_id uuid NOT NULL UNIQUE REFERENCES public.asset_triggers(id) ON DELETE CASCADE,
 asset_id text NOT NULL,
 direction text NOT NULL CHECK (direction IN ('up','down','mixed')),
 strength integer NOT NULL CHECK (strength BETWEEN 1 AND 5),
 headline_en text NOT NULL,
 headline_sv text NOT NULL,
 summary_en text NOT NULL,
 summary_sv text NOT NULL,
 sources jsonb NOT NULL DEFAULT '[]'::jsonb,
 model text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX asset_analyses_asset_time_idx ON public.asset_analyses (asset_id, created_at DESC);
REVOKE ALL ON public.asset_analyses FROM anon, authenticated;
GRANT SELECT ON public.asset_analyses TO authenticated;
GRANT ALL ON public.asset_analyses TO service_role;
ALTER TABLE public.asset_analyses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read asset analyses" ON public.asset_analyses FOR SELECT TO authenticated USING (true);

CREATE TABLE public.asset_deliveries (
 user_id uuid NOT NULL,
 analysis_id uuid NOT NULL REFERENCES public.asset_analyses(id) ON DELETE CASCADE,
 alert_id uuid,
 delivered_at timestamptz NOT NULL DEFAULT now(),
 trigger_detected_at timestamptz NOT NULL,
 latency_seconds integer NOT NULL,
 PRIMARY KEY (user_id, analysis_id)
);
REVOKE ALL ON public.asset_deliveries FROM anon, authenticated;
GRANT ALL ON public.asset_deliveries TO service_role;
ALTER TABLE public.asset_deliveries ENABLE ROW LEVEL SECURITY;

-- Watches are created only through the server function, which enforces the plan limit.
DROP POLICY IF EXISTS "Users add own asset watches" ON public.asset_watches;
REVOKE INSERT ON public.asset_watches FROM authenticated;
