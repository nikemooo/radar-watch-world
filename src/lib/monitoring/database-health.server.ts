import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type MonitoringDb = SupabaseClient<Database>;

/** Sticky failure tracking: even an engine catch cannot make a failed tick healthy. */
export function observeMonitoringDatabase(db: MonitoringDb) {
  let failed = false;
  let category = "database";
  const observe = (value: unknown): void => {
    failed = true;
    if (value && typeof value === "object" && "message" in value && typeof value.message === "string") {
      if (/JWT issued at future/i.test(value.message)) category = "jwt_issued_at_future";
      else if (/jwt|unauthorized|permission denied/i.test(value.message)) category = "database_auth";
    }
  };
  const wrap = <T extends object>(target: T): T => new Proxy(target, {
    get(object, property) {
      const value: unknown = Reflect.get(object, property, object);
      if (typeof value !== "function") return value;
      if (property === "then") {
        return (fulfilled: (result: unknown) => unknown, rejected: (error: unknown) => unknown) => {
          const promise = new Promise<unknown>((resolve, reject) => {
            Reflect.apply(value, object, [resolve, reject]);
          }).then((result: unknown) => {
            if (result && typeof result === "object" && "error" in result && result.error) {
              observe(result.error);
              throw new Error("Monitoring database request failed");
            }
            return result;
          }, (error: unknown) => {
            observe(error);
            throw new Error("Monitoring database transport failed");
          });
          return promise.then(fulfilled, rejected);
        };
      }
      return (...args: unknown[]) => {
        const result: unknown = Reflect.apply(value, object, args);
        return result && typeof result === "object" ? wrap(result) : result;
      };
    },
  });
  const client = new Proxy(db, {
    get(target, property) {
      if (property === "from" || property === "rpc") {
        return (...args: unknown[]) => wrap(Reflect.apply(Reflect.get(target, property), target, args) as object);
      }
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  return { db: client, failure: () => failed ? category : null };
}