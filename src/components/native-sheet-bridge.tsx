import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Wordmark } from "@/components/radar-mark";

// The iOS app opens sign-in in a Safari sheet (a separate browsing context).
// The OAuth broker can drop the hand-off marker from the redirect URL, so the
// marker is kept in this sheet's own sessionStorage instead: the app opens
// `/auth?radar_native_start=<provider>&state=<hex>`, this component stores the
// flag and forwards to the broker, and once a session exists anywhere in the
// sheet it offers (and attempts) the jump back to the app via radar://.
const FLAG = "radar:native-sheet";

function isNativeShell(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function readFlag(): string | null {
  try {
    return window.sessionStorage.getItem(FLAG);
  } catch {
    return null;
  }
}

export function NativeSheetBridge() {
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || isNativeShell()) return;

    const params = new URLSearchParams(window.location.search);
    const start = params.get("radar_native_start");
    if (start) {
      const state = params.get("state") ?? "";
      try {
        window.sessionStorage.setItem(FLAG, state || "1");
      } catch {
        // ignore
      }
      const q = new URLSearchParams({
        provider: start,
        redirect_uri: `${window.location.origin}/auth/callback?native=1`,
        state,
      });
      window.location.replace(`/~oauth/initiate?${q.toString()}`);
      return;
    }

    const flag = readFlag();
    if (!flag) return;

    let done = false;
    const check = async () => {
      if (done) return;
      const { data } = await supabase.auth.getSession();
      const s = data.session;
      if (!s) return;
      done = true;
      const frag = new URLSearchParams({
        access_token: s.access_token,
        refresh_token: s.refresh_token,
      });
      if (flag !== "1") frag.set("state", flag);
      const url = `radar://auth-callback#${frag.toString()}`;
      try {
        window.sessionStorage.removeItem(FLAG);
      } catch {
        // ignore
      }
      setLink(url);
      window.setTimeout(() => window.location.assign(url), 300);
    };

    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) void check();
    });
    void check();
    const timer = window.setInterval(() => void check(), 500);
    const stop = window.setTimeout(() => window.clearInterval(timer), 60_000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
      sub.subscription.unsubscribe();
    };
  }, []);

  if (!link) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background px-4">
      <div className="panel w-full max-w-sm p-6 text-center">
        <Wordmark />
        <p className="mt-4 text-sm text-muted-foreground">You're signed in.</p>
        <a
          href={link}
          className="mt-4 inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Open the Radar app
        </a>
      </div>
    </div>
  );
}
