/**
 * iOS push registration for the Capacitor shell.
 *
 * The native plugin is reached through Capacitor's plugin registry instead of a
 * static import, so the web build works before @capacitor/push-notifications is
 * installed. In a browser, or in an iOS build without the plugin, every function
 * here is a harmless no-op.
 */
import { registerPlugin, Capacitor } from "@capacitor/core";
import { supabase } from "@/integrations/supabase/client";

type PermissionState = "prompt" | "prompt-with-rationale" | "granted" | "denied";
type ListenerHandle = { remove: () => Promise<void> };
interface PushNotificationsPlugin {
  checkPermissions(): Promise<{ receive: PermissionState }>;
  requestPermissions(): Promise<{ receive: PermissionState }>;
  register(): Promise<void>;
  addListener(event: "registration", cb: (token: { value: string }) => void): Promise<ListenerHandle>;
  addListener(event: "registrationError", cb: (error: { error: string }) => void): Promise<ListenerHandle>;
  addListener(event: "pushNotificationActionPerformed", cb: (action: unknown) => void): Promise<ListenerHandle>;
}

const plugin = registerPlugin<PushNotificationsPlugin>("PushNotifications");

export function isPushSupported(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("PushNotifications");
  } catch {
    return false;
  }
}

/**
 * Builds from Xcode use the sandbox APNs, TestFlight and the App Store use
 * production. The web layer cannot tell which it is, so we store "production"
 * and the server corrects the value the first time Apple rejects a token.
 */
const DEFAULT_ENVIRONMENT = "production";

export async function getPushPermission(): Promise<PermissionState | "unsupported"> {
  if (!isPushSupported()) return "unsupported";
  try {
    return (await plugin.checkPermissions()).receive;
  } catch {
    return "unsupported";
  }
}

/** Ask for permission (shows the iOS prompt once) and register this device. */
export async function enablePush(): Promise<"enabled" | "denied" | "unsupported" | "failed"> {
  if (!isPushSupported()) return "unsupported";
  try {
    let state = (await plugin.checkPermissions()).receive;
    if (state === "prompt" || state === "prompt-with-rationale") {
      state = (await plugin.requestPermissions()).receive;
    }
    if (state !== "granted") return "denied";
    return (await registerThisDevice()) ? "enabled" : "failed";
  } catch {
    return "failed";
  }
}

/** Turn push off for every device on this account. Does not touch OS permissions. */
export async function disablePush(): Promise<boolean> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return false;
  const { error } = await supabase.from("push_devices").update({ enabled: false }).eq("user_id", data.user.id);
  return !error;
}

/**
 * Refresh the token silently when permission was already granted (iOS can
 * rotate tokens). Never shows a prompt, and respects a user who switched push off.
 */
export async function syncPushRegistration(): Promise<void> {
  if (!isPushSupported()) return;
  try {
    if ((await plugin.checkPermissions()).receive !== "granted") return;
    const { data: user } = await supabase.auth.getUser();
    if (!user.user) return;
    const { data: devices } = await supabase.from("push_devices").select("id, enabled");
    // Only refresh when the user has enabled push before and not switched it off.
    if (!devices || devices.length === 0 || devices.every((d) => !d.enabled)) return;
    await registerThisDevice();
  } catch {
    /* Best effort; the next app start tries again. */
  }
}

async function registerThisDevice(): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const handles: ListenerHandle[] = [];
    const done = (ok: boolean) => {
      handles.forEach((h) => void h.remove().catch(() => undefined));
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), 15_000);
    void (async () => {
      try {
        handles.push(
          await plugin.addListener("registration", async ({ value }) => {
            clearTimeout(timer);
            const { error } = await supabase.rpc("register_push_device", {
              p_token: value,
              p_environment: DEFAULT_ENVIRONMENT,
            });
            done(!error);
          }),
          await plugin.addListener("registrationError", () => {
            clearTimeout(timer);
            done(false);
          }),
        );
        await plugin.register();
      } catch {
        clearTimeout(timer);
        done(false);
      }
    })();
  });
}

/** Open the alerts page when the user taps a notification. */
export async function onNotificationTap(handler: () => void): Promise<() => void> {
  if (!isPushSupported()) return () => undefined;
  try {
    const handle = await plugin.addListener("pushNotificationActionPerformed", () => handler());
    return () => void handle.remove().catch(() => undefined);
  } catch {
    return () => undefined;
  }
}
