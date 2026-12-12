-- Signed-in users may read what an asset is, but not who added it.
REVOKE SELECT ON public.custom_assets FROM authenticated;
GRANT SELECT (id, yahoo, symbol, name, kind, created_at) ON public.custom_assets TO authenticated;
