-- Assets a user does not want in their Market Pulse feed.
ALTER TABLE public.asset_settings ADD COLUMN hidden_assets text[] NOT NULL DEFAULT '{}';
