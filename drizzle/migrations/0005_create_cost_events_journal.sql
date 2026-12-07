CREATE TABLE public.cost_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid,
 radar_id uuid REFERENCES public.radars(id),
 run_id uuid REFERENCES public.monitor_runs(id),
 operation_key text NOT NULL,
 attempt_id uuid NOT NULL UNIQUE,
 provider text NOT NULL,
 model text,
 operation text NOT NULL CHECK (operation IN ('search','contents','analysis','market_quote','page_read')),
 status text NOT NULL DEFAULT 'started' CHECK (status IN ('started','reserved','succeeded','failed','unknown','cancelled')),
 request_count integer NOT NULL DEFAULT 1 CHECK (request_count >= 0),
 search_count integer CHECK (search_count >= 0),
 input_tokens bigint CHECK (input_tokens >= 0),
 output_tokens bigint CHECK (output_tokens >= 0),
 cached_input_tokens bigint CHECK (cached_input_tokens >= 0),
 reserved_usd numeric(18,8) NOT NULL DEFAULT 0 CHECK (reserved_usd >= 0),
 estimated_usd numeric(18,8) CHECK (estimated_usd >= 0),
 actual_usd numeric(18,8) CHECK (actual_usd >= 0),
 cost_basis text NOT NULL DEFAULT 'unknown' CHECK (cost_basis IN ('provider_reported','rate_estimate','unknown','no_direct_fee')),
 rate_version text,
 provider_request_id text,
 http_status integer,
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz,
 billing_month date NOT NULL DEFAULT (date_trunc('month', now() AT TIME ZONE 'UTC'))::date
);
GRANT SELECT ON public.cost_events TO authenticated;
GRANT ALL ON public.cost_events TO service_role;
ALTER TABLE public.cost_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read cost journal" ON public.cost_events FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.monitoring_operators op WHERE op.user_id = auth.uid()));
CREATE INDEX cost_events_month_idx ON public.cost_events (billing_month, status);
CREATE INDEX cost_events_run_idx ON public.cost_events (run_id);
COMMENT ON TABLE public.cost_events IS 'Per physical provider attempt. No prompts, query text, credentials or response content. Logging only until budget reservation is implemented.';