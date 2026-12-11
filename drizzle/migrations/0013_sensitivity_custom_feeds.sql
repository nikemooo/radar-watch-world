-- Per-user alert sensitivity for asset alerts, and user-added RSS sources.

CREATE TABLE public.asset_settings (
 user_id uuid PRIMARY KEY,
 sensitivity text NOT NULL DEFAULT 'balanced' CHECK (sensitivity IN ('low','balanced','high')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.asset_settings FROM anon, authenticated;
GRANT SELECT ON public.asset_settings TO authenticated;
GRANT ALL ON public.asset_settings TO service_role;
ALTER TABLE public.asset_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own asset settings" ON public.asset_settings FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.custom_feeds (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 url text NOT NULL CHECK (length(url) BETWEEN 12 AND 500),
 label text NOT NULL CHECK (length(label) BETWEEN 1 AND 80),
 last_checked_at timestamptz,
 last_item_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (user_id, url)
);
CREATE INDEX custom_feeds_due_idx ON public.custom_feeds (last_checked_at NULLS FIRST);
REVOKE ALL ON public.custom_feeds FROM anon, authenticated;
GRANT SELECT, DELETE ON public.custom_feeds TO authenticated;
GRANT ALL ON public.custom_feeds TO service_role;
ALTER TABLE public.custom_feeds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own custom feeds" ON public.custom_feeds FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users remove own custom feeds" ON public.custom_feeds FOR DELETE TO authenticated USING (user_id = auth.uid());
