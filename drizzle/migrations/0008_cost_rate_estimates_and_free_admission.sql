ALTER TABLE public.cost_provider_rates ADD COLUMN rate_basis text NOT NULL DEFAULT 'unknown' CHECK (rate_basis IN ('unknown','rate_estimate','provider_verified'));
UPDATE public.cost_provider_rates SET rate_basis='provider_verified' WHERE verified;
COMMENT ON COLUMN public.cost_provider_rates.rate_basis IS 'Explicitly accepted estimates remain unverified; estimates are not invoice ceilings.';

CREATE OR REPLACE FUNCTION public.cost_event_admission(p_event jsonb, p_units integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=public AS $$
DECLARE s public.cost_budget_settings%ROWTYPE; r public.cost_provider_rates%ROWTYPE;
 spent numeric; amount numeric := 0; why text; basis text := 'no_direct_fee';
 month date := date_trunc('month',now() AT TIME ZONE 'UTC')::date;
 no_fee boolean := (p_event->>'provider',p_event->>'operation') IN (('direct_http','page_read'),('duckduckgo','search'),('yahoo','market_quote'),('stooq','market_quote'),('frankfurter','market_quote'),('coingecko','market_quote'),('binance','market_quote'));
BEGIN
 IF p_units IS NULL OR p_units < 1 OR p_units > 1000 THEN RAISE EXCEPTION 'Invalid cost units'; END IF;
 SELECT * INTO STRICT s FROM public.cost_budget_settings WHERE key='MONTHLY_BUDGET_USD';
 SELECT coalesce(sum(greatest(coalesce(actual_usd,0),coalesce(estimated_usd,0),reserved_usd)),0) INTO spent FROM public.cost_events WHERE billing_month=month AND status <> 'cancelled';
 IF NOT no_fee THEN
  SELECT reason INTO why FROM public.cost_budget_blocks WHERE radar_id=nullif(p_event->>'radar_id','')::uuid;
  IF s.stop_latched_at IS NOT NULL OR spent >= s.monthly_budget_usd THEN why := 'monthly_budget_exhausted'; END IF;
  IF why IS NULL AND EXISTS (SELECT 1 FROM public.cost_events WHERE billing_month=month AND status <> 'cancelled' AND cost_basis='unknown' AND reserved_usd=0 AND actual_usd IS NULL) THEN why := 'cost_unpriced_history'; END IF;
  SELECT * INTO r FROM public.cost_provider_rates WHERE provider=p_event->>'provider' AND operation=p_event->>'operation' AND model IN (coalesce(p_event->>'model','*'),'*') ORDER BY (model='*') ASC LIMIT 1;
  IF FOUND AND r.reservation_unit_usd > 0 AND (r.verified OR r.rate_basis='rate_estimate') THEN
   amount := r.reservation_unit_usd*p_units;
   basis := CASE WHEN r.verified THEN 'provider_reported' ELSE 'rate_estimate' END;
  ELSE
   basis := 'unknown';
   IF why IS NULL THEN why := 'cost_rate_missing'; END IF;
  END IF;
  IF why IS NULL AND spent+amount > s.monthly_budget_usd THEN why := 'monthly_budget_exhausted'; END IF;
 END IF;
 RETURN jsonb_build_object('allowed',why IS NULL,'reason',why,'reserved_usd',amount,'committed_usd',spent,'budget_usd',s.monthly_budget_usd,'cost_basis',basis,'rate_verified',CASE WHEN no_fee THEN NULL ELSE coalesce(r.verified,false) END,'rate_version',CASE WHEN no_fee THEN NULL ELSE r.rate_version END);
END $$;
REVOKE ALL ON FUNCTION public.cost_event_admission(jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.cost_event_admission(jsonb,integer) TO service_role;
COMMENT ON FUNCTION public.cost_event_admission(jsonb,integer) IS 'Read-only admission preview shared by reservations; never starts sweeps, writes events, or clears holds.';

CREATE OR REPLACE FUNCTION public.reserve_cost_event(p_event jsonb, p_units integer DEFAULT 1)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$
DECLARE s public.cost_budget_settings%ROWTYPE; d jsonb; spent numeric; amount numeric; why text;
 month date := date_trunc('month',now() AT TIME ZONE 'UTC')::date;
 radar uuid := nullif(p_event->>'radar_id','')::uuid; run uuid := nullif(p_event->>'run_id','')::uuid;
 attempt uuid := (p_event->>'attempt_id')::uuid; basis text;
BEGIN
 SELECT * INTO STRICT s FROM public.cost_budget_settings WHERE key='MONTHLY_BUDGET_USD' FOR UPDATE;
 IF EXISTS (SELECT 1 FROM public.cost_events WHERE attempt_id=attempt) THEN RETURN jsonb_build_object('allowed',false,'reason','cost_attempt_already_recorded'); END IF;
 d := public.cost_event_admission(p_event,p_units);
 spent := (d->>'committed_usd')::numeric; amount := (d->>'reserved_usd')::numeric;
 why := d->>'reason'; basis := d->>'cost_basis';
 IF why IS NOT NULL THEN
  IF why='monthly_budget_exhausted' THEN UPDATE public.cost_budget_settings SET stop_latched_at=coalesce(stop_latched_at,now()) WHERE key='MONTHLY_BUDGET_USD'; END IF;
  IF radar IS NOT NULL THEN INSERT INTO public.cost_budget_blocks(radar_id,run_id,reason) VALUES(radar,run,why) ON CONFLICT(radar_id) DO NOTHING; END IF;
  RETURN d;
 END IF;
 INSERT INTO public.cost_events(user_id,radar_id,run_id,operation_key,attempt_id,provider,model,operation,status,request_count,search_count,reserved_usd,estimated_usd,cost_basis,rate_version,started_at,billing_month)
 VALUES(nullif(p_event->>'user_id','')::uuid,radar,run,p_event->>'operation',attempt,p_event->>'provider',p_event->>'model',p_event->>'operation','reserved',1,CASE WHEN p_event->>'operation'='search' THEN 1 ELSE NULL END,amount,CASE WHEN basis IN ('no_direct_fee','rate_estimate') THEN amount ELSE NULL END,basis,d->>'rate_version',now(),month);
 IF amount > 0 THEN
  IF spent+amount >= s.monthly_budget_usd*0.70 THEN INSERT INTO public.cost_budget_warnings(billing_month,committed_usd,budget_usd) VALUES(month,spent+amount,s.monthly_budget_usd) ON CONFLICT(billing_month) DO NOTHING; END IF;
  IF spent+amount >= s.monthly_budget_usd THEN UPDATE public.cost_budget_settings SET stop_latched_at=coalesce(stop_latched_at,now()) WHERE key='MONTHLY_BUDGET_USD'; END IF;
 END IF;
 RETURN d || jsonb_build_object('committed_usd',spent+amount);
END $$;
REVOKE ALL ON FUNCTION public.reserve_cost_event(jsonb,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_cost_event(jsonb,integer) TO service_role;