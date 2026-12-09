-- iOS push, part 1: device tokens and a delivery queue fed by a trigger on alerts.
-- Nothing is sent by this migration. The sender (part 2) reads push_outbox.

CREATE TABLE public.push_devices (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 token text NOT NULL UNIQUE CHECK (length(token) BETWEEN 32 AND 512),
 platform text NOT NULL DEFAULT 'ios' CHECK (platform = 'ios'),
 environment text NOT NULL CHECK (environment IN ('sandbox','production')),
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_seen_at timestamptz NOT NULL DEFAULT now(),
 invalidated_at timestamptz
);
CREATE INDEX push_devices_user_idx ON public.push_devices (user_id) WHERE enabled AND invalidated_at IS NULL;
REVOKE ALL ON public.push_devices FROM anon, authenticated;
GRANT SELECT, DELETE ON public.push_devices TO authenticated;
GRANT UPDATE (enabled) ON public.push_devices TO authenticated;
GRANT ALL ON public.push_devices TO service_role;
ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own push devices" ON public.push_devices FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users switch own push devices" ON public.push_devices FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users remove own push devices" ON public.push_devices FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Registration goes through this function so a token that moves to another
-- account (sign-out / sign-in on the same phone) is re-assigned, never duplicated.
CREATE FUNCTION public.register_push_device(p_token text, p_environment text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
 INSERT INTO public.push_devices (user_id, token, environment)
 VALUES (auth.uid(), p_token, p_environment)
 ON CONFLICT (token) DO UPDATE
 SET user_id = auth.uid(), environment = excluded.environment, enabled = true,
     invalidated_at = NULL, last_seen_at = now();
END $$;
REVOKE ALL ON FUNCTION public.register_push_device(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_push_device(text, text) TO authenticated, service_role;

CREATE TABLE public.push_outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 alert_id uuid NOT NULL UNIQUE REFERENCES public.alerts(id) ON DELETE CASCADE,
 user_id uuid NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','skipped','failed')),
 attempts integer NOT NULL DEFAULT 0,
 last_error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 sent_at timestamptz
);
CREATE INDEX push_outbox_pending_idx ON public.push_outbox (created_at) WHERE status = 'pending';
REVOKE ALL ON public.push_outbox FROM anon, authenticated;
GRANT ALL ON public.push_outbox TO service_role;
ALTER TABLE public.push_outbox ENABLE ROW LEVEL SECURITY;

-- One queue row per new alert, only for users with an active device. The trigger
-- must never block or fail alert creation, so every error is swallowed.
CREATE FUNCTION public.enqueue_push_for_alert() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF EXISTS (SELECT 1 FROM public.push_devices WHERE user_id = NEW.user_id AND enabled AND invalidated_at IS NULL) THEN
  INSERT INTO public.push_outbox (alert_id, user_id) VALUES (NEW.id, NEW.user_id) ON CONFLICT (alert_id) DO NOTHING;
 END IF;
 RETURN NEW;
EXCEPTION WHEN OTHERS THEN
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.enqueue_push_for_alert() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER alerts_enqueue_push AFTER INSERT ON public.alerts
 FOR EACH ROW EXECUTE FUNCTION public.enqueue_push_for_alert();
