import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { ASSET_CATALOG, POPULAR_ASSET_IDS } from "@/lib/assets/catalog";
import { getAssetLimit, setAssetWatch } from "@/lib/assets/watch.functions";
import { completeOnboarding } from "@/lib/onboarding.functions";
import { enablePush, isPushSupported } from "@/lib/push/native-push";

export const Route = createFileRoute("/_authenticated/welcome")({
  head: () => ({ meta: [{ title: "Welcome — Radar" }] }),
  component: Welcome,
});

const COPY = {
  en: {
    title: "What should Radar watch for you?",
    sub: (n: number) => `Pick up to ${n}. You can change this any time and add any stock, crypto or currency later.`,
    next: "Continue",
    skip: "Skip for now",
    pushTitle: "Get alerts the moment something moves",
    pushBody: "Allow notifications so Radar can reach you when a market moves. Without them you will only see alerts when you open the app.",
    pushOn: "Allow notifications",
    pushDone: "Notifications are on.",
    pushDenied: "Notifications are blocked. You can turn them on later in Settings.",
    emailNote: "You will also get alerts by email unless you turn that off in Settings.",
    finish: "Go to Market Pulse",
    limit: (n: number) => `Your plan includes ${n} watched assets.`,
  },
  sv: {
    title: "Vad ska Radar bevaka åt dig?",
    sub: (n: number) => `Välj upp till ${n}. Du kan ändra när som helst och lägga till valfri aktie, krypto eller valuta senare.`,
    next: "Fortsätt",
    skip: "Hoppa över",
    pushTitle: "Få larm direkt när något rör sig",
    pushBody: "Tillåt notiser så att Radar når dig när en marknad rör sig. Utan dem ser du larmen först när du öppnar appen.",
    pushOn: "Tillåt notiser",
    pushDone: "Notiser är på.",
    pushDenied: "Notiser är blockerade. Du kan slå på dem senare i Inställningar.",
    emailNote: "Du får också larm via e-post om du inte stänger av det i Inställningar.",
    finish: "Gå till Marknadspulsen",
    limit: (n: number) => `Din plan ingår ${n} bevakade tillgångar.`,
  },
};

function Welcome() {
  const { locale } = useI18n();
  const lang = locale === "sv" ? "sv" : "en";
  const c = COPY[lang];
  const navigate = useNavigate();
  const limitFn = useServerFn(getAssetLimit);
  const watchFn = useServerFn(setAssetWatch);
  const doneFn = useServerFn(completeOnboarding);
  const [step, setStep] = useState<"assets" | "push">("assets");
  const [picked, setPicked] = useState<string[]>([]);
  const [pushState, setPushState] = useState<"idle" | "on" | "denied">("idle");
  const [native] = useState(() => isPushSupported());

  const { data: limit } = useQuery({ queryKey: ["assets", "limit"], queryFn: () => limitFn() });
  const max = limit?.limit ?? 2;

  useEffect(() => {
    if (picked.length > max) setPicked((p) => p.slice(0, max));
  }, [max, picked.length]);

  const save = useMutation({
    mutationFn: async () => {
      for (const id of picked) {
        const res = await watchFn({ data: { assetId: id, on: true } });
        if ("error" in res) throw new Error(res.error === "limit" ? c.limit(res.limit ?? max) : "error");
      }
    },
    onSuccess: () => setStep("push"),
    onError: (e: Error) => toast.error(e.message),
  });

  const finish = useMutation({
    mutationFn: () => doneFn({ data: { notificationEmail: true } }),
    onSuccess: () => navigate({ to: "/pulse", replace: true }),
  });

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= max ? p : [...p, id]));

  const popular = POPULAR_ASSET_IDS.map((id) => ASSET_CATALOG.find((a) => a.id === id)!).filter(Boolean);

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center gap-6 p-6">
      {step === "assets" ? (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{c.title}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{c.sub(max)}</p>
          </div>
          <div className="space-y-2">
            {popular.map((a) => {
              const on = picked.includes(a.id);
              const disabled = !on && picked.length >= max;
              return (
                <button
                  key={a.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggle(a.id)}
                  className={`flex w-full items-center justify-between rounded-lg border p-4 text-left transition ${on ? "border-primary bg-primary/10" : "bg-card"} ${disabled ? "opacity-50" : ""}`}
                >
                  <span>
                    <span className="block font-medium">{a.name[lang]}</span>
                    <span className="text-xs text-muted-foreground">{a.symbol}</span>
                  </span>
                  {on && <Check className="h-5 w-5 text-primary" />}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <Button className="flex-1" disabled={picked.length === 0 || save.isPending} onClick={() => save.mutate()}>
              {c.next}
            </Button>
            <Button variant="ghost" onClick={() => setStep("push")}>{c.skip}</Button>
          </div>
        </>
      ) : (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{c.pushTitle}</h1>
            <p className="mt-2 text-sm text-muted-foreground">{c.pushBody}</p>
          </div>
          {native && pushState === "idle" && (
            <Button
              onClick={async () => {
                const r = await enablePush();
                setPushState(r === "enabled" ? "on" : "denied");
              }}
            >
              {c.pushOn}
            </Button>
          )}
          {pushState === "on" && <p className="text-sm text-emerald-500">{c.pushDone}</p>}
          {pushState === "denied" && <p className="text-sm text-muted-foreground">{c.pushDenied}</p>}
          <p className="text-xs text-muted-foreground">{c.emailNote}</p>
          <Button disabled={finish.isPending} onClick={() => finish.mutate()}>{c.finish}</Button>
        </>
      )}
    </div>
  );
}
