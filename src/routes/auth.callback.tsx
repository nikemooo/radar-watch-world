import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Wordmark } from "@/components/radar-mark";

// Public OAuth landing route. The provider (or the Lovable OAuth broker) returns
// here, never straight into a protected route: the session may still be settling
// when the browser lands, and a protected route would bounce the user to /auth.
export const Route = createFileRoute("/auth/callback")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Signing you in — Radar Intelligence" },
      { name: "description", content: "Completing your Radar sign-in." },
      { property: "og:title", content: "Signing you in — Radar Intelligence" },
      { property: "og:description", content: "Completing your Radar sign-in." },
    ],
  }),
  component: AuthCallback,
});

const SAFE_PATH = /^\/[A-Za-z0-9\-._~/?#[\]@!$&'()*+,;=%]*$/;

function nextPath(): string {
  if (typeof window === "undefined") return "/dashboard";
  const stored = window.sessionStorage.getItem("radar:auth-next");
  window.sessionStorage.removeItem("radar:auth-next");
  if (stored && SAFE_PATH.test(stored) && !stored.startsWith("//")) return stored;
  return "/dashboard";
}

// The native shell sends the user through an in-app browser sheet. That sheet
// is a separate browsing context, so the tokens must be handed back to the app
// through the custom URL scheme instead of being consumed here.
const NATIVE_STATE = /^[0-9a-f]{32}$/;

/**
 * The OAuth broker may drop our `?native=1` marker from the redirect URI, so the
 * 32-hex `state` we generate for native sign-ins (query or fragment) counts too.
 */
function isNativeHandoff(): boolean {
  if (typeof window === "undefined") return false;
  const search = new URLSearchParams(window.location.search);
  if (search.get("native") === "1") return true;
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const state = search.get("state") ?? hash.get("state");
  return Boolean(state && NATIVE_STATE.test(state));
}

/** Running inside the Capacitor app itself (not the in-app sign-in sheet). */
function isNativeShell(): boolean {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

/** iPhone/iPad browser tabs (including the in-app sign-in sheet), not the app itself. */
function isIosBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios;
}

function AuthCallback() {
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  const [appLink, setAppLink] = useState<string | null>(null);

  useEffect(() => {
    let done = false;
    const finish = async (to: string) => {
      if (done) return;
      done = true;
      // Signed in inside an iPhone browser tab (for example the in-app sign-in
      // sheet whose hand-off marker was lost): offer to continue in the app.
      if (isIosBrowser() && !isNativeShell()) {
        const { data } = await supabase.auth.getSession();
        const s = data.session;
        if (s) {
          const frag = new URLSearchParams({
            access_token: s.access_token,
            refresh_token: s.refresh_token,
          });
          const link = `radar://auth-callback#${frag.toString()}`;
          setAppLink(link);
          // Try to jump straight back; iOS may require a tap, so the button below stays.
          if (isNativeHandoff()) window.setTimeout(() => window.location.assign(link), 300);
          return;
        }
      }
      navigate({ to, replace: true });
    };

    // supabase-js parses the URL fragment/code asynchronously (detectSessionInUrl),
    // so subscribe first and also poll — whichever resolves first wins.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) finish(nextPath());
    });

    let tries = 0;
    const timer = window.setInterval(async () => {
      tries += 1;
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        window.clearInterval(timer);
        finish(nextPath());
      } else if (tries > 25) {
        window.clearInterval(timer);
        if (!done) setFailed(true);
      }
    }, 400);

    return () => {
      window.clearInterval(timer);
      sub.subscription.unsubscribe();
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="panel w-full max-w-sm p-6 text-center">
        <Wordmark />
        <p className="mt-4 text-sm text-muted-foreground">
          {appLink
            ? "You're signed in."
            : failed
              ? "We couldn't complete the sign-in."
              : "Establishing your session…"}
        </p>
        {appLink && (
          <div className="mt-4 space-y-2">
            <a
              href={appLink}
              className="inline-flex w-full items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Open the Radar app
            </a>
            <button
              className="block w-full text-sm underline hover:text-foreground"
              onClick={() => navigate({ to: nextPath(), replace: true })}
            >
              Continue in the browser
            </button>
          </div>
        )}
        {failed && (
          <button
            className="mt-4 text-sm underline hover:text-foreground"
            onClick={() => navigate({ to: "/auth", replace: true })}
          >
            Back to sign in
          </button>
        )}
      </div>
    </div>
  );
}
