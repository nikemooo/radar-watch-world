-- Read-only admission and rollback-only reservations; no sweeps/providers.
BEGIN;
DO $$
DECLARE d jsonb; p text; attempt uuid := gen_random_uuid(); before_count bigint;
BEGIN
 SELECT count(*) INTO before_count FROM public.cost_events;
 d := public.cost_event_admission('{"provider":"lovable_ai","operation":"analysis","model":"google/gemini-3.6-flash"}',1);
 IF d->>'allowed' <> 'true' OR (d->>'reserved_usd')::numeric <> 0.10 OR d->>'cost_basis' <> 'rate_estimate' OR d->>'rate_verified' <> 'false' THEN RAISE EXCEPTION 'Flash estimate admission failed'; END IF;
 d := public.cost_event_admission('{"provider":"lovable_ai","operation":"analysis","model":"google/gemini-2.5-pro"}',1);
 IF d->>'allowed' <> 'true' OR (d->>'reserved_usd')::numeric <> 0.50 THEN RAISE EXCEPTION 'Deep estimate admission failed'; END IF;
 d := public.cost_event_admission('{"provider":"exa","operation":"search"}',1);
 IF d->>'allowed' <> 'true' OR (d->>'reserved_usd')::numeric <> 0.03 OR d->>'cost_basis' <> 'rate_estimate' OR d->>'rate_verified' <> 'false' THEN RAISE EXCEPTION 'Exa estimate admission failed'; END IF;
 d := public.cost_event_admission('{"provider":"exa","operation":"search"}',2);
 IF (d->>'reserved_usd')::numeric <> 0.06 THEN RAISE EXCEPTION 'Wide search estimate failed'; END IF;
 d := public.cost_event_admission('{"provider":"exa","operation":"contents"}',2);
 IF d->>'allowed' <> 'true' OR (d->>'reserved_usd')::numeric <> 0.004 THEN RAISE EXCEPTION 'Contents per-URL estimate failed'; END IF;
 IF public.cost_event_admission('{"provider":"brave","operation":"search"}',1)->>'reason' <> 'cost_rate_missing' THEN RAISE EXCEPTION 'Unapproved Brave estimate admitted'; END IF;
 IF public.cost_event_admission('{"provider":"openai","operation":"search","model":"gpt-4o"}',1)->>'allowed' <> 'false' THEN RAISE EXCEPTION 'OpenAI admitted'; END IF;
 IF public.cost_event_admission('{"provider":"lovable_ai","operation":"analysis","model":"unknown-model"}',1)->>'reason' <> 'cost_rate_missing' THEN RAISE EXCEPTION 'Unknown model admitted'; END IF;
 IF (SELECT count(*) FROM public.cost_events) <> before_count THEN RAISE EXCEPTION 'Dry run wrote journal entries'; END IF;
 d := public.reserve_cost_event(jsonb_build_object('attempt_id',attempt,'provider','lovable_ai','operation','analysis','model','google/gemini-3.6-flash'),1);
 IF d->>'allowed' <> 'true' OR NOT EXISTS(SELECT 1 FROM public.cost_events WHERE attempt_id=attempt AND reserved_usd=0.10 AND estimated_usd=0.10 AND actual_usd IS NULL AND cost_basis='rate_estimate') THEN RAISE EXCEPTION 'Estimate not reserved/persisted accurately'; END IF;
 -- Stop state is temporary and rolled back; no user radar or run is touched.
 UPDATE public.cost_budget_settings SET stop_latched_at=now() WHERE key='MONTHLY_BUDGET_USD';
 FOREACH p IN ARRAY ARRAY['yahoo','stooq','frankfurter','coingecko','binance'] LOOP
  d := public.cost_event_admission(jsonb_build_object('provider',p,'operation','market_quote'),1);
  IF d->>'allowed' <> 'true' OR (d->>'reserved_usd')::numeric <> 0 OR d->>'cost_basis' <> 'no_direct_fee' THEN RAISE EXCEPTION 'Free source blocked: %',p; END IF;
 END LOOP;
 IF public.cost_event_admission('{"provider":"direct_http","operation":"page_read"}',1)->>'allowed' <> 'true' THEN RAISE EXCEPTION 'Free page read blocked'; END IF;
 IF public.cost_event_admission('{"provider":"lovable_ai","operation":"analysis","model":"google/gemini-3.6-flash"}',1)->>'reason' <> 'monthly_budget_exhausted' THEN RAISE EXCEPTION 'Paid AI bypassed latched stop'; END IF;
 IF public.check_cost_budget(NULL)->>'allowed' <> 'false' THEN RAISE EXCEPTION 'Free admission cleared sweep hold'; END IF;
 IF has_function_privilege('anon','public.cost_event_admission(jsonb,integer)','EXECUTE') OR has_function_privilege('authenticated','public.cost_event_admission(jsonb,integer)','EXECUTE') THEN RAISE EXCEPTION 'Private costs exposed'; END IF;
END $$;
ROLLBACK;