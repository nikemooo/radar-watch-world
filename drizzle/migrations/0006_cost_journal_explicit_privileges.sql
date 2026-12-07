REVOKE ALL ON public.cost_events FROM anon, authenticated;
GRANT SELECT ON public.cost_events TO authenticated;
GRANT ALL ON public.cost_events TO service_role;