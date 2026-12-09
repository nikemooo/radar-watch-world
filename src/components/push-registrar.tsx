import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { onNotificationTap, syncPushRegistration } from "@/lib/push/native-push";

/** Mounted once inside the signed-in shell: refreshes the token and routes taps. */
export function PushRegistrar() {
  const navigate = useNavigate();
  useEffect(() => {
    void syncPushRegistration();
    let stop: (() => void) | undefined;
    let cancelled = false;
    void onNotificationTap(() => void navigate({ to: "/alerts" })).then((remove) => {
      if (cancelled) remove();
      else stop = remove;
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [navigate]);
  return null;
}
