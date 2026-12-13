import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Zap } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useIsNativeApp } from "@/hooks/use-native-app";
import { getAssetLimit } from "@/lib/assets/watch.functions";

const COPY = {
  en: {
    text: (m: number) => `Free alerts arrive ${m} minutes late. Plus gets them after about 5 minutes, Pro first.`,
    cta: "See plans",
  },
  sv: {
    text: (m: number) => `Gratis-notiser kommer ${m} minuter sent. Plus får dem efter ca 5 minuter, Pro först.`,
    cta: "Se planer",
  },
};

/**
 * Small strip for free-plan users that explains the 20-minute head start.
 * In the iOS app there is no link to plans: Apple does not allow purchase
 * calls to action until in-app purchases exist.
 */
export function UpgradeBanner() {
  const { locale } = useI18n();
  const c = COPY[locale === "sv" ? "sv" : "en"];
  const native = useIsNativeApp();
  const limitFn = useServerFn(getAssetLimit);
  const { data } = useQuery({ queryKey: ["assets", "limit"], queryFn: () => limitFn() });
  if (!data || data.planKey !== "free") return null;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs sm:text-sm">
      <Zap className="size-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">{c.text(data.delayMinutes)}</span>
      {!native && (
        <Link to="/billing" className="shrink-0 font-medium text-primary underline-offset-2 hover:underline">
          {c.cta}
        </Link>
      )}
    </div>
  );
}
