DROP POLICY IF EXISTS "Markets are public" ON public.markets;
CREATE POLICY "Active markets are readable" ON public.markets FOR SELECT TO anon, authenticated USING (active = true);