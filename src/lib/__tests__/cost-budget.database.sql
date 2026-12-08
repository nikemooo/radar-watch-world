-- Database regression test. Run as the database operator; always rolls back.
-- Only temporary fixture costs/rates/settings are touched. No radars or sweeps.
BEGIN;
DO $$
DECLARE result jsonb; attempt uuid := gen_random_uuid(); event jsonb;
BEGIN
 IF (SELECT monthly_budget_usd FROM public.cost_budget_settings WHERE key='MONTHLY_BUDGET_USD') <> 25 THEN RAISE EXCEPTION 'Expected configured budget 25 USD'; END IF;
 IF EXISTS (SELECT 1 FROM public.cost_events WHERE billing_month=date_trunc('month',now() AT TIME ZONE 'UTC')::date) THEN RAISE EXCEPTION 'Test requires empty current-month cost journal; do not modify real costs'; END IF;
 INSERT INTO public.cost_provider_rates(provider,operation,model,reservation_unit_usd,verified,rate_version) VALUES('fixture_budget_test','analysis','*',17.49,true,'rollback-test');
 event := jsonb_build_object('attempt_id',attempt,'provider','fixture_budget_test','operation','analysis');
 result := public.reserve_cost_event(event,1);
 IF result->>'allowed' <> 'true' OR (result->>'committed_usd')::numeric <> 17.49 THEN RAISE EXCEPTION 'Reservation below 70 percent failed'; END IF;
 IF EXISTS (SELECT 1 FROM public.cost_budget_warnings WHERE billing_month=date_trunc('month',now() AT TIME ZONE 'UTC')::date) THEN RAISE EXCEPTION 'Warning fired below 17.50'; END IF;
 result := public.reserve_cost_event(event,1);
 IF result->>'reason' <> 'cost_attempt_already_recorded' THEN RAISE EXCEPTION 'Duplicate attempt admitted'; END IF;
 UPDATE public.cost_provider_rates SET reservation_unit_usd=0.01 WHERE provider='fixture_budget_test';
 event := jsonb_set(event,'{attempt_id}',to_jsonb(gen_random_uuid()));
 result := public.reserve_cost_event(event,1);
 IF (result->>'committed_usd')::numeric <> 17.50 OR (SELECT count(*) FROM public.cost_budget_warnings WHERE billing_month=date_trunc('month',now() AT TIME ZONE 'UTC')::date) <> 1 THEN RAISE EXCEPTION '70 percent warning failed at 17.50'; END IF;
 UPDATE public.cost_provider_rates SET reservation_unit_usd=7.50 WHERE provider='fixture_budget_test';
 event := jsonb_set(event,'{attempt_id}',to_jsonb(gen_random_uuid()));
 result := public.reserve_cost_event(event,1);
 IF result->>'allowed' <> 'true' OR (result->>'committed_usd')::numeric <> 25 THEN RAISE EXCEPTION 'Exact 25 USD reservation failed'; END IF;
 result := public.check_cost_budget(NULL);
 IF result->>'allowed' <> 'false' OR result->>'reason' <> 'monthly_budget_exhausted' THEN RAISE EXCEPTION '100 percent stop failed'; END IF;
 result := public.reserve_cost_event(jsonb_build_object('attempt_id',gen_random_uuid(),'provider','exa','operation','search','user_id','00000000-0000-0000-0000-000000000123'),1);
 IF result->>'allowed' <> 'false' THEN RAISE EXCEPTION 'Paid market/internal-user path bypassed budget stop'; END IF;
 result := public.reserve_cost_event(jsonb_build_object('attempt_id',gen_random_uuid(),'provider','yahoo','operation','market_quote'),1);
 IF result->>'allowed' <> 'true' OR (result->>'reserved_usd')::numeric <> 0 THEN RAISE EXCEPTION 'Free Yahoo call blocked by spend ceiling'; END IF;
 IF (SELECT count(*) FROM public.cost_budget_warnings WHERE billing_month=date_trunc('month',now() AT TIME ZONE 'UTC')::date) <> 1 THEN RAISE EXCEPTION 'Monthly warning duplicated'; END IF;
 UPDATE public.cost_events SET billing_month=(date_trunc('month',now() AT TIME ZONE 'UTC')-interval '1 month')::date WHERE provider='fixture_budget_test';
 IF public.check_cost_budget(NULL)->>'allowed' <> 'false' THEN RAISE EXCEPTION 'Month rollover automatically cleared stop'; END IF;
 UPDATE public.cost_budget_settings SET monthly_budget_usd=50 WHERE key='MONTHLY_BUDGET_USD';
 IF public.check_cost_budget(NULL)->>'allowed' <> 'false' THEN RAISE EXCEPTION 'Budget increase automatically restarted work'; END IF;
 UPDATE public.cost_budget_settings SET monthly_budget_usd=25,stop_latched_at=NULL WHERE key='MONTHLY_BUDGET_USD';
 result := public.reserve_cost_event(jsonb_build_object('attempt_id',gen_random_uuid(),'provider','unpriced_fixture','operation','analysis'),1);
 IF result->>'reason' <> 'cost_rate_missing' THEN RAISE EXCEPTION 'Unverified price was not blocked'; END IF;
 IF has_function_privilege('anon','public.reserve_cost_event(jsonb,integer)','EXECUTE') OR has_function_privilege('authenticated','public.reserve_cost_event(jsonb,integer)','EXECUTE') THEN RAISE EXCEPTION 'Unprivileged budget write access'; END IF;
END $$;
ROLLBACK;