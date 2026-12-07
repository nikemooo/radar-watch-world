CREATE TABLE public.cost_budget_settings (
 key text PRIMARY KEY CHECK (key = 'MONTHLY_BUDGET_USD'),
 monthly_budget_usd numeric(18,8) NOT NULL DEFAULT 25 CHECK (monthly_budget_usd > 0),
 warning_percent integer NOT NULL DEFAULT 70 CHECK (warning_percent = 70),
 stop_latched_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.cost_budget_settings FROM anon, authenticated;
GRANT SELECT ON public.cost_budget_settings TO authenticated;
GRANT UPDATE (monthly_budget_usd) ON public.cost_budget_settings TO authenticated;
GRANT ALL ON public.cost_budget_settings TO service_role;
ALTER TABLE public.cost_budget_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read budget settings" ON public.cost_budget_settings FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.monitoring_operators WHERE user_id = auth.uid()));
CREATE POLICY "Operators change budget amount" ON public.cost_budget_settings FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.monitoring_operators WHERE user_id = auth.uid())) WITH CHECK (EXISTS (SELECT 1 FROM public.monitoring_operators WHERE user_id = auth.uid()));
INSERT INTO public.cost_budget_settings (key, monthly_budget_usd) VALUES ('MONTHLY_BUDGET_USD',25);
CREATE TABLE public.cost_provider_rates (
 provider text NOT NULL, operation text NOT NULL, model text NOT NULL DEFAULT '*',
 reservation_unit_usd numeric(18,8) CHECK (reservation_unit_usd > 0),
 verified boolean NOT NULL DEFAULT false, rate_version text NOT NULL,
 PRIMARY KEY (provider, operation, model)
);
REVOKE ALL ON public.cost_provider_rates FROM anon, authenticated;
GRANT SELECT ON public.cost_provider_rates TO authenticated;
GRANT ALL ON public.cost_provider_rates TO service_role;
ALTER TABLE public.cost_provider_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read provider rates" ON public.cost_provider_rates FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.monitoring_operators WHERE user_id = auth.uid()));
INSERT INTO public.cost_provider_rates (provider,operation,model,reservation_unit_usd,verified,rate_version) VALUES
 ('exa','search','*',0.005,false,'legacy-unverified'),
 ('exa','contents','*',0.001,false,'legacy-unverified'),
 ('brave','search','*',0.003,false,'legacy-unverified'),
 ('lovable_ai','analysis','google/gemini-3.6-flash',NULL,false,'missing-upper-bound'),
 ('lovable_ai','analysis','google/gemini-2.5-pro',NULL,false,'missing-upper-bound'),
 ('openai','search','gpt-4o',NULL,false,'missing-upper-bound');
CREATE TABLE public.cost_budget_warnings (
 billing_month date PRIMARY KEY, warned_at timestamptz NOT NULL DEFAULT now(),
 committed_usd numeric(18,8) NOT NULL, budget_usd numeric(18,8) NOT NULL
);
REVOKE ALL ON public.cost_budget_warnings FROM anon, authenticated;
GRANT SELECT ON public.cost_budget_warnings TO authenticated;
GRANT ALL ON public.cost_budget_warnings TO service_role;
ALTER TABLE public.cost_budget_warnings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read cost warnings" ON public.cost_budget_warnings FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.monitoring_operators WHERE user_id = auth.uid()));
CREATE TABLE public.cost_budget_blocks (
 radar_id uuid PRIMARY KEY REFERENCES public.radars(id), run_id uuid REFERENCES public.monitor_runs(id),
 reason text NOT NULL, blocked_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.cost_budget_blocks FROM anon, authenticated;
GRANT SELECT ON public.cost_budget_blocks TO authenticated;
GRANT ALL ON public.cost_budget_blocks TO service_role;
ALTER TABLE public.cost_budget_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Operators read budget blocks" ON public.cost_budget_blocks FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.monitoring_operators WHERE user_id = auth.uid()));
CREATE FUNCTION public.check_cost_budget(p_radar_id uuid DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE s public.cost_budget_settings%ROWTYPE; spent numeric; why text;
BEGIN
 SELECT * INTO STRICT s FROM public.cost_budget_settings WHERE key='MONTHLY_BUDGET_USD' FOR UPDATE;
 SELECT coalesce(sum(greatest(coalesce(actual_usd,0),coalesce(estimated_usd,0),reserved_usd)),0) INTO spent
 FROM public.cost_events WHERE billing_month=date_trunc('month',now() AT TIME ZONE 'UTC')::date AND status <> 'cancelled';
 SELECT reason INTO why FROM public.cost_budget_blocks WHERE radar_id=p_radar_id;
 IF s.stop_latched_at IS NOT NULL OR spent >= s.monthly_budget_usd THEN
  why := 'monthly_budget_exhausted';
  UPDATE public.cost_budget_settings SET stop_latched_at=coalesce(stop_latched_at,now()) WHERE key=s.key;
 END IF;
 IF why IS NULL AND EXISTS (SELECT 1 FROM public.cost_events WHERE billing_month=date_trunc('month',now() AT TIME ZONE 'UTC')::date AND status <> 'cancelled' AND cost_basis='unknown' AND reserved_usd=0 AND actual_usd IS NULL) THEN why := 'cost_unpriced_history'; END IF;
 RETURN jsonb_build_object('allowed',why IS NULL,'reason',why,'committed_usd',spent,'budget_usd',s.monthly_budget_usd,'warning',spent >= s.monthly_budget_usd*0.70);
END $$;
REVOKE ALL ON FUNCTION public.check_cost_budget(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.check_cost_budget(uuid) TO service_role;
CREATE FUNCTION public.reserve_cost_event(p_event jsonb, p_units integer DEFAULT 1) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE s public.cost_budget_settings%ROWTYPE; r public.cost_provider_rates%ROWTYPE;
 spent numeric; amount numeric; why text; month date := date_trunc('month',now() AT TIME ZONE 'UTC')::date;
 radar uuid := nullif(p_event->>'radar_id','')::uuid; run uuid := nullif(p_event->>'run_id','')::uuid;
 attempt uuid := (p_event->>'attempt_id')::uuid; no_fee boolean;
BEGIN
 IF p_units < 1 OR p_units > 1000 THEN RAISE EXCEPTION 'Invalid cost units'; END IF;
 SELECT * INTO STRICT s FROM public.cost_budget_settings WHERE key='MONTHLY_BUDGET_USD' FOR UPDATE;
 IF EXISTS (SELECT 1 FROM public.cost_events WHERE attempt_id=attempt) THEN RETURN jsonb_build_object('allowed',false,'reason','cost_attempt_already_recorded'); END IF;
 SELECT coalesce(sum(greatest(coalesce(actual_usd,0),coalesce(estimated_usd,0),reserved_usd)),0) INTO spent FROM public.cost_events WHERE billing_month=month AND status <> 'cancelled';
 SELECT reason INTO why FROM public.cost_budget_blocks WHERE radar_id=radar;
 IF s.stop_latched_at IS NOT NULL OR spent >= s.monthly_budget_usd THEN why := 'monthly_budget_exhausted'; END IF;
 IF why IS NULL AND EXISTS (SELECT 1 FROM public.cost_events WHERE billing_month=month AND status <> 'cancelled' AND cost_basis='unknown' AND reserved_usd=0 AND actual_usd IS NULL) THEN why := 'cost_unpriced_history'; END IF;
 no_fee := (p_event->>'provider',p_event->>'operation') IN (('direct_http','page_read'),('duckduckgo','search'),('yahoo','market_quote'),('stooq','market_quote'),('frankfurter','market_quote'),('coingecko','market_quote'),('binance','market_quote'));
 amount := 0;
 IF why IS NULL AND NOT no_fee THEN
  SELECT * INTO r FROM public.cost_provider_rates WHERE provider=p_event->>'provider' AND operation=p_event->>'operation' AND model IN (coalesce(p_event->>'model','*'),'*') ORDER BY (model='*') ASC LIMIT 1;
  IF NOT FOUND OR NOT r.verified OR r.reservation_unit_usd IS NULL THEN why := 'cost_rate_missing';
  ELSE amount := r.reservation_unit_usd*p_units; END IF;
 END IF;
 IF why IS NULL AND spent+amount > s.monthly_budget_usd THEN why := 'monthly_budget_exhausted'; END IF;
 IF why IS NOT NULL THEN
  IF why='monthly_budget_exhausted' THEN UPDATE public.cost_budget_settings SET stop_latched_at=coalesce(stop_latched_at,now()) WHERE key=s.key; END IF;
  IF radar IS NOT NULL THEN INSERT INTO public.cost_budget_blocks(radar_id,run_id,reason) VALUES(radar,run,why) ON CONFLICT(radar_id) DO NOTHING; END IF;
  RETURN jsonb_build_object('allowed',false,'reason',why,'committed_usd',spent,'budget_usd',s.monthly_budget_usd);
 END IF;
 INSERT INTO public.cost_events(user_id,radar_id,run_id,operation_key,attempt_id,provider,model,operation,status,request_count,search_count,reserved_usd,estimated_usd,cost_basis,rate_version,started_at,billing_month)
 VALUES(nullif(p_event->>'user_id','')::uuid,radar,run,p_event->>'operation',attempt,p_event->>'provider',p_event->>'model',p_event->>'operation','reserved',1,CASE WHEN p_event->>'operation'='search' THEN 1 ELSE NULL END,amount,CASE WHEN no_fee THEN 0 ELSE NULL END,CASE WHEN no_fee THEN 'no_direct_fee' ELSE 'unknown' END,CASE WHEN no_fee THEN NULL ELSE r.rate_version END,now(),month);
 IF spent+amount >= s.monthly_budget_usd*0.70 THEN INSERT INTO public.cost_budget_warnings(billing_month,committed_usd,budget_usd) VALUES(month,spent+amount,s.monthly_budget_usd) ON CONFLICT(billing_month) DO NOTHING; END IF;
 IF spent+amount >= s.monthly_budget_usd THEN UPDATE public.cost_budget_settings SET stop_latched_at=coalesce(stop_latched_at,now()) WHERE key=s.key; END IF;
 RETURN jsonb_build_object('allowed',true,'reserved_usd',amount,'committed_usd',spent+amount,'budget_usd',s.monthly_budget_usd);
END $$;
REVOKE ALL ON FUNCTION public.reserve_cost_event(jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_cost_event(jsonb,integer) TO service_role;
COMMENT ON TABLE public.cost_provider_rates IS 'Verified conservative upper bounds, not invoice totals. Unknown pricing is denied. Do not enable AI without a verified request-size bound.';
COMMENT ON COLUMN public.cost_budget_settings.stop_latched_at IS 'Persistent stop; never cleared automatically by month rollover or budget increase. Explicit operator-approved recovery required.';