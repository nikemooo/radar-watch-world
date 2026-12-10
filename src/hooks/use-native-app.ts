import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";

/**
 * True inside the iOS/Android shell. Starts false so server and first client
 * render match, then flips after mount. The store build sells nothing in-app:
 * subscriptions are bought on the website (App Store guideline 3.1.1).
 */
export function useIsNativeApp(): boolean {
  const [native, setNative] = useState(false);
  useEffect(() => {
    try {
      setNative(Capacitor.isNativePlatform());
    } catch {
      setNative(false);
    }
  }, []);
  return native;
}
