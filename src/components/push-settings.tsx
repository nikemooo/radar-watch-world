import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { disablePush, enablePush, getPushPermission, isPushSupported } from "@/lib/push/native-push";
import { supabase } from "@/integrations/supabase/client";

/** Settings card for push notifications. Renders nothing outside the iOS app. */
export function PushSettings() {
  const t = useT();
  const [supported] = useState(() => isPushSupported());
  const [on, setOn] = useState(false);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supported) return;
    void (async () => {
      const [{ data }, permission] = await Promise.all([
        supabase.from("push_devices").select("enabled"),
        getPushPermission(),
      ]);
      setOn(Boolean(data?.some((d) => d.enabled)) && permission === "granted");
      setDenied(permission === "denied");
    })();
  }, [supported]);

  if (!supported) return null;

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) {
        if (await disablePush()) setOn(false);
        else toast.error(t("settings.pushFailed"));
        return;
      }
      const result = await enablePush();
      if (result === "enabled") {
        setOn(true);
        setDenied(false);
      } else if (result === "denied") {
        setDenied(true);
        toast.error(t("settings.pushDenied"));
      } else {
        toast.error(t("settings.pushFailed"));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel space-y-3 p-5">
      <h2 className="text-lg font-medium">{t("settings.push")}</h2>
      <p className="text-sm text-muted-foreground">
        {denied ? t("settings.pushDenied") : t("settings.pushBody")}
      </p>
      <Button variant={on ? "outline" : "default"} size="sm" onClick={toggle} disabled={busy}>
        {on ? t("settings.pushOff") : t("settings.pushOn")}
      </Button>
    </section>
  );
}
