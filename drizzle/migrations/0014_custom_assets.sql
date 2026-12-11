-- Any tradable symbol can be watched. Rows here extend the built-in catalogue.
CREATE TABLE public.custom_assets (
 id text PRIMARY KEY CHECK (id ~ '^y:[a-z0-9.=^_-]{1,24}$'),
 yahoo text NOT NULL UNIQUE CHECK (length(yahoo) BETWEEN 1 AND 24),
 symbol text NOT NULL CHECK (length(symbol) BETWEEN 1 AND 24),
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
 kind text NOT NULL CHECK (kind IN ('crypto','commodity','fx','index','stock')),
 created_by uuid,
 created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.custom_assets FROM anon, authenticated;
GRANT SELECT ON public.custom_assets TO authenticated;
GRANT ALL ON public.custom_assets TO service_role;
ALTER TABLE public.custom_assets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read custom assets" ON public.custom_assets FOR SELECT TO authenticated USING (true);
