import { useIsNativeApp } from "@/hooks/use-native-app";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Loader2, Lock, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  createRadar,
  getSweepStatus,
  interpretRadarRequest,
  runRadarNow,
} from "@/lib/radar.functions";
import { completeOnboarding, getOnboardingState } from "@/lib/onboarding.functions";
import { AlertCard, type AlertRow } from "@/components/alert-card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RadarMark, Wordmark } from "@/components/radar-mark";
import { asConfig, frequencyToMinutes, type RadarConfig, type RadarFrequency } from "@/lib/radar-types";
import type { MonitoringWindow } from "@/lib/monitoring/temporal";
import { track } from "@/lib/analytics";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [
      { title: "Get started — Radar" },
      {
        name: "description",
        content: "Tell Radar which markets and events to watch and it alerts you when something important happens.",
      },
      { property: "og:title", content: "Get started — Radar" },
      {
        property: "og:description",
        content: "Create your first Radar in under a minute — stocks, crypto, gold, oil, currencies.",
      },
    ],
  }),
  component: Onboarding,
});

type Copy = {
  hero: { emoji: string; text: string }[];
  placeholders: string[];
  inspiration: { label: string; example: string }[];
  frequency: { value: RadarFrequency; label: string; hint: string }[];
  introTitle: string;
  introBody: string;
  introScope: string;
  create: string;
  skip: string;
  describeTitle: string;
  describePlaceholder: string;
  eg: string;
  inspirationLabel: string;
  cont: string;
  interpretingSteps: string[];
  creatingStep: string;
  fewSeconds: string;
  confirmEdit: string;
  youAsked: string;
  understood: string;
  howOften: string;
  availablePro: string;
  availableProPlus: string;
  startRadar: string;
  edit: string;
  sweepTitle: string;
  sweepInitial: string;
  sweepNote: string;
  failedTitle: string;
  failedBody: string;
  foundTitle: string;
  noAlertTitle: string;
  noAlertBody: string;
  watchingTitle: string;
  watchingLines: string[];
  watchingNote: string;
  notifyTitle: string;
  notifyOptions: { value: "in_app" | "email" | "both"; label: string; hint: string }[];
  goRadar: string;
  another: string;
  preparing: string;
  limitTitle: (plan: string) => string;
  limitBody: (n: number) => string;
  upgrade: string;
  backDashboard: string;
  back: string;
  notUnderstood: string;
  createFailed: string;
};

const COPY: Record<"en" | "sv", Copy> = {
  en: {
    hero: [
      { emoji: "📈", text: "Keep me updated on major NVIDIA news and events." },
      { emoji: "🪙", text: "Tell me when something moves Bitcoin significantly." },
      { emoji: "🥇", text: "Watch gold and everything in the world that can affect it." },
    ],
    placeholders: [
      "Watch gold and everything in the world that can affect it.",
      "Tell me when NVIDIA has major news that could affect the stock.",
      "Keep me updated on Bitcoin and crypto regulation.",
      "Tell me when oil moves because of events in the Middle East.",
      "Tell me what the Fed or ECB says that could move EUR/USD.",
    ],
    inspiration: [
      { label: "Stocks", example: "Tell me when NVIDIA has major news that could affect the stock." },
      { label: "Crypto", example: "Keep me updated on Bitcoin and crypto regulation." },
      { label: "Gold & oil", example: "Watch gold and everything in the world that can affect it." },
      { label: "Currencies", example: "Tell me what could move USD/SEK and EUR/USD." },
      { label: "Central banks", example: "Tell me what the Fed or ECB says that could move the markets." },
      { label: "Something else", example: "Tell me about major world events that could affect global markets." },
    ],
    frequency: [
      { value: "daily", label: "Daily", hint: "One check every day" },
      { value: "smart", label: "Every few hours", hint: "Roughly every 6 hours" },
      { value: "instant", label: "Every hour", hint: "Fastest available" },
    ],
    introTitle: "Tell Radar what to watch.",
    introBody: "Radar keeps watch on markets and world events for you and alerts you when something important happens.",
    introScope: "Stocks, crypto, gold, oil, currencies, central banks — name it and Radar follows it.",
    create: "Create my first Radar",
    skip: "Skip for now",
    describeTitle: "What should Radar watch?",
    describePlaceholder: "Describe what you want to follow, in your own words...",
    eg: "e.g.",
    inspirationLabel: "Need inspiration?",
    cont: "Continue",
    interpretingSteps: ["Understanding what you want…", "Setting up your Radar…", "Checking the data sources…"],
    creatingStep: "Setting up your Radar…",
    fewSeconds: "{c.fewSeconds}",
    confirmEdit: "Edit",
    youAsked: "You asked for",
    understood: "Radar understood",
    howOften: "How often should Radar check?",
    availablePro: "Available with Pro",
    availableProPlus: "Available with Pro+",
    startRadar: "Start Radar",
    edit: "Edit",
    sweepTitle: "Starting your Radar…",
    sweepInitial: "Getting ready…",
    sweepNote: "Radar is fetching the current price and the latest news so it knows the starting point. You only get alerts when something new and important happens.",
    failedTitle: "Radar couldn't complete the first check.",
    failedBody: "We'll try again automatically. Your Radar is saved and active.",
    foundTitle: "Radar found something.",
    noAlertTitle: "Your Radar is running.",
    noAlertBody: "Radar has checked the current situation and will alert you when something important happens.",
    watchingTitle: "Radar is now watching for you.",
    watchingLines: [
      "Radar keeps checking automatically",
      "It evaluates new information and market moves",
      "You only get an alert when something important happens",
    ],
    watchingNote: "You don't need to keep following the news yourself.",
    notifyTitle: "How do you want to hear from Radar?",
    notifyOptions: [
      { value: "in_app", label: "In-app notifications", hint: "Alerts appear in your Radar inbox" },
      { value: "email", label: "Email", hint: "Important alerts sent to your inbox" },
      { value: "both", label: "Both", hint: "In-app and email" },
    ],
    goRadar: "Go to my Radar",
    another: "Create another Radar",
    preparing: "Preparing your Radar…",
    limitTitle: (plan) => `You've reached your ${plan} plan limit.`,
    limitBody: (n) => `Your plan includes ${n} active radars. Nothing was changed or removed.`,
    upgrade: "Upgrade to Pro",
    backDashboard: "Back to dashboard",
    back: "Back",
    notUnderstood: "Radar couldn't confidently understand that request. Try describing it again.",
    createFailed: "Could not create radar.",
  },
  sv: {
    hero: [
      { emoji: "📈", text: "Håll mig uppdaterad om stora nyheter och händelser kring NVIDIA." },
      { emoji: "🪙", text: "Säg till när något får Bitcoin att röra sig kraftigt." },
      { emoji: "🥇", text: "Bevaka guldpriset och allt i världen som kan påverka det." },
    ],
    placeholders: [
      "Bevaka guldpriset och allt i världen som kan påverka det.",
      "Säg till när NVIDIA får stora nyheter som kan påverka aktien.",
      "Håll mig uppdaterad om Bitcoin och reglering av krypto.",
      "Säg till när oljan rör sig på grund av händelser i Mellanöstern.",
      "Berätta vad Fed eller ECB säger som kan påverka EUR/USD.",
    ],
    inspiration: [
      { label: "Aktier", example: "Säg till när NVIDIA får stora nyheter som kan påverka aktien." },
      { label: "Krypto", example: "Håll mig uppdaterad om Bitcoin och reglering av krypto." },
      { label: "Guld och olja", example: "Bevaka guldpriset och allt i världen som kan påverka det." },
      { label: "Valutor", example: "Berätta vad som kan påverka USD/SEK och EUR/USD." },
      { label: "Centralbanker", example: "Berätta vad Fed eller ECB säger som kan påverka marknaderna." },
      { label: "Något annat", example: "Berätta om stora världshändelser som kan påverka de globala marknaderna." },
    ],
    frequency: [
      { value: "daily", label: "Dagligen", hint: "En kontroll per dygn" },
      { value: "smart", label: "Var några timmar", hint: "Ungefär var sjätte timme" },
      { value: "instant", label: "Varje timme", hint: "Snabbaste möjliga" },
    ],
    introTitle: "Berätta vad Radar ska bevaka.",
    introBody: "Radar bevakar marknader och världshändelser åt dig och säger till när något viktigt händer.",
    introScope: "Aktier, krypto, guld, olja, valutor, centralbanker — säg vad du vill följa så följer Radar det.",
    create: "Skapa min första Radar",
    skip: "Hoppa över nu",
    describeTitle: "Vad ska Radar bevaka?",
    describePlaceholder: "Beskriv med egna ord vad du vill följa...",
    eg: "t.ex.",
    inspirationLabel: "Behöver du inspiration?",
    cont: "Fortsätt",
    interpretingSteps: ["Förstår vad du vill…", "Sätter upp din Radar…", "Kontrollerar datakällorna…"],
    creatingStep: "Sätter upp din Radar…",
    fewSeconds: "Det brukar ta några sekunder.",
    confirmEdit: "Ändra",
    youAsked: "Du bad om",
    understood: "Radar förstod",
    howOften: "Hur ofta ska Radar kontrollera?",
    availablePro: "Ingår i Pro",
    availableProPlus: "Ingår i Pro+",
    startRadar: "Starta Radar",
    edit: "Ändra",
    sweepTitle: "Startar din Radar…",
    sweepInitial: "Gör klart…",
    sweepNote: "Radar hämtar aktuellt pris och de senaste nyheterna så att den känner till utgångsläget. Du får bara larm när något nytt och viktigt händer.",
    failedTitle: "Radar kunde inte slutföra den första kontrollen.",
    failedBody: "Vi försöker igen automatiskt. Din Radar är sparad och aktiv.",
    foundTitle: "Radar hittade något.",
    noAlertTitle: "Din Radar är igång.",
    noAlertBody: "Radar har kontrollerat nuläget och säger till när något viktigt händer.",
    watchingTitle: "Radar bevakar nu åt dig.",
    watchingLines: [
      "Radar fortsätter kontrollera automatiskt",
      "Den värderar ny information och marknadsrörelser",
      "Du får bara larm när något viktigt händer",
    ],
    watchingNote: "Du behöver inte följa nyheterna själv.",
    notifyTitle: "Hur vill du få besked från Radar?",
    notifyOptions: [
      { value: "in_app", label: "Notiser i appen", hint: "Larmen visas i din Radar-inkorg" },
      { value: "email", label: "E-post", hint: "Viktiga larm skickas till din inkorg" },
      { value: "both", label: "Båda", hint: "I appen och via e-post" },
    ],
    goRadar: "Gå till min Radar",
    another: "Skapa en till Radar",
    preparing: "Förbereder din Radar…",
    limitTitle: (plan) => `Du har nått gränsen för din ${plan}-plan.`,
    limitBody: (n) => `Din plan innehåller ${n} aktiva radars. Inget har ändrats eller tagits bort.`,
    upgrade: "Uppgradera till Pro",
    backDashboard: "Tillbaka till översikten",
    back: "Tillbaka",
    notUnderstood: "Radar förstod inte riktigt den förfrågan. Försök beskriva den igen.",
    createFailed: "Det gick inte att skapa radarn.",
  },
};

/**
 * Progress text comes from the persisted run row (its current phase), never
 * from a timer — a fake progress animation cannot tell a working sweep from a
 * dead one.
 */


type Step =
  | "intro"
  | "describe"
  | "interpreting"
  | "confirm"
  | "creating"
  | "sweeping"
  | "result"
  | "notify";

function Onboarding() {
  const isNativeApp = useIsNativeApp();
  const { locale, t } = useI18n();
  const c = COPY[locale === "sv" ? "sv" : "en"];
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const loadState = useServerFn(getOnboardingState);
  const interpret = useServerFn(interpretRadarRequest);
  const createRadarFn = useServerFn(createRadar);
  const runSweep = useServerFn(runRadarNow);
  const sweepStatus = useServerFn(getSweepStatus);
  const finish = useServerFn(completeOnboarding);

  const [state, setState] = useState<Awaited<ReturnType<typeof getOnboardingState>> | null>(null);
  const [step, setStep] = useState<Step>("intro");
  const [request, setRequest] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("general");
  const [monitoringWindow, setMonitoringWindow] = useState<MonitoringWindow>("rolling");
  const [recencyDays, setRecencyDays] = useState(30);
  const [config, setConfig] = useState<RadarConfig | null>(null);
  const [frequency, setFrequency] = useState<RadarFrequency>("daily");
  const [radarId, setRadarId] = useState<string | null>(null);
  const [interpretPhase, setInterpretPhase] = useState(0);
  const [sweepPhaseLabel, setSweepPhaseLabel] = useState("");
  const [alert, setAlert] = useState<AlertRow | null>(null);
  const [sweepFailed, setSweepFailed] = useState(false);
  const [notify, setNotify] = useState<"in_app" | "email" | "both">("both");
  const [busy, setBusy] = useState(false);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
  const started = useRef(false);

  useEffect(() => {
    let cancelled = false;
    loadState({}).then((s) => {
      if (cancelled) return;
      setState(s);
      if (s.onboardingDone || s.radarCount > 0) {
        navigate({ to: "/dashboard", replace: true });
        return;
      }
      if (!started.current) {
        started.current = true;
        void track("onboarding_started");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loadState, navigate]);

  useEffect(() => {
    const t = window.setInterval(
      () => setPlaceholderIndex((i) => (i + 1) % c.placeholders.length),
      3500,
    );
    return () => window.clearInterval(t);
  }, []);

  /**
   * Polls the persisted monitor_run row until the sweep really finishes.
   * Only the run row decides success or failure — never a dropped request.
   */
  const waitForSweep = async (
    id: string,
    since: string,
  ): Promise<"completed" | "failed"> => {
    const deadline = Date.now() + 8 * 60_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 4000));
      try {
        const status = await sweepStatus({ data: { radarId: id, since } });
        // Real backend progress: whatever phase the run row actually reports.
        if (status.phase) {
          const key = `phase.${status.phase}` as Parameters<typeof t>[0];
          const label = t(key);
          if (label && label !== key) setSweepPhaseLabel(label);
        } else if (status.phaseLabel) setSweepPhaseLabel(status.phaseLabel);
        if (status.state === "completed") return "completed";
        if (status.state === "failed") return "failed";
      } catch {
        // transient network error while polling — keep waiting
      }
    }
    return "failed";
  };


  const skip = async () => {
    await track("onboarding_skipped");
    await finish({ data: {} }).catch(() => undefined);
    navigate({ to: "/dashboard", replace: true });
  };

  const analyze = async () => {
    setStep("interpreting");
    setInterpretPhase(0);
    const phases = window.setInterval(() => setInterpretPhase((p) => Math.min(p + 1, 2)), 1800);
    try {
      await track("first_radar_prompt_submitted");
      const result = await interpret({ data: { request } });
      const parsed = asConfig(result.config);
      if (!parsed.target && (parsed.search_queries ?? []).length === 0) {
        throw new Error("Radar couldn't confidently understand that request.");
      }
      setConfig(parsed);
      setName(result.name || parsed.target || request.slice(0, 60));
      setCategory(result.category || "general");
      if (result.monitoring_window) setMonitoringWindow(result.monitoring_window);
      if (result.recency_days) setRecencyDays(result.recency_days);
      await track("radar_interpretation_completed", { category: result.category });
      setStep("confirm");
    } catch {
      toast.error(c.notUnderstood);
      setStep("describe");
    } finally {
      window.clearInterval(phases);
    }
  };

  const start = async () => {
    if (!config) return;
    setBusy(true);
    setStep("creating");
    try {
      const created = await createRadarFn({
        data: {
          name,
          category,
          frequency,
          raw_request: request,
          monitoring_window: monitoringWindow,
          recency_days: recencyDays,
          language: typeof navigator !== "undefined" ? navigator.language.slice(0, 2) : "en",
          config,
        },
      });
      setRadarId(created.id);
      await track("radar_created", { category, frequency, source: "onboarding" });
      queryClient.invalidateQueries();
      setStep("sweeping");
      setSweepPhaseLabel("");
      const startedAt = new Date(Date.now() - 60_000).toISOString();
      try {
        // A full first sweep can run for minutes, so the server hands back
        // "running" and the persisted monitor_run row is the source of truth.
        // A dropped request is NOT a failed sweep — only the run row decides.
        let outcome = await runSweep({ data: { radarId: created.id } }).catch(
          () => ({ state: "running" as const, startedAt }),
        );
        let succeeded = outcome.state === "completed";
        if (!succeeded) {
          const since = "startedAt" in outcome ? outcome.startedAt : startedAt;
          const final = await waitForSweep(created.id, since);
          succeeded = final === "completed";
        }
        if (!succeeded) {
          setSweepFailed(true);
        } else {
          await track("first_sweep_completed");
          const { data: alerts } = await supabase
            .from("alerts")
            .select("*")
            .eq("radar_id", created.id)
            .order("created_at", { ascending: false })
            .limit(1);
          const strongest = (alerts?.[0] ?? null) as AlertRow | null;
          setAlert(strongest);
          if (strongest) await track("first_alert_seen", { alert_id: strongest.id });
        }
      } catch {
        setSweepFailed(true);
      }
      setStep("result");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : c.createFailed);
      setStep("confirm");
    } finally {
      setBusy(false);
    }
  };

  const complete = async (destination: "radar" | "another") => {
    setBusy(true);
    try {
      await finish({ data: { notificationEmail: notify !== "in_app" } });
      await track("onboarding_completed", { destination });
    } catch {
      // never block the user on a preference write
    } finally {
      setBusy(false);
    }
    if (destination === "another") navigate({ to: "/radars/new" });
    else if (radarId) navigate({ to: "/radars/$radarId", params: { radarId } });
    else navigate({ to: "/dashboard" });
  };

  if (!state) {
    return (
      <Screen>
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
          <p className="text-sm">{c.preparing}</p>
        </div>
      </Screen>
    );
  }

  if (state.atRadarLimit) {
    return (
      <Screen>
        <div className="w-full max-w-md text-center">
          <RadarMark className="mx-auto size-12" />
          <h1 className="mt-6 text-2xl font-semibold tracking-tight">
            {c.limitTitle(state.planName)}
          </h1>
          <p className="mt-3 text-sm text-muted-foreground">{c.limitBody(state.maxRadars)}</p>
          <div className="mt-8 space-y-3">
            {!isNativeApp && (
              <Button
                className="h-12 w-full text-base"
                onClick={async () => {
                  await track("upgrade_clicked", { source: "onboarding_limit" });
                  navigate({ to: "/billing" });
                }}
              >
                {c.upgrade}
              </Button>
            )}
            <Button variant="ghost" className="h-12 w-full" onClick={() => navigate({ to: "/dashboard" })}>
              {c.backDashboard}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  /* ---------------------------------------------------------------- screens */

  if (step === "intro") {
    return (
      <Screen>
        <div className="w-full max-w-md">
          <Wordmark />
          <h1 className="mt-8 text-3xl font-semibold leading-tight tracking-tight">
            {c.introTitle}
          </h1>
          <p className="mt-3 text-base text-muted-foreground">{c.introBody}</p>

          <ul className="mt-8 space-y-3">
            {c.hero.map((e) => (
              <li key={e.text} className="panel flex items-start gap-3 p-4 text-sm">
                <span className="text-lg leading-none">{e.emoji}</span>
                <span className="text-muted-foreground">{e.text}</span>
              </li>
            ))}
          </ul>

          <p className="mt-5 text-xs text-muted-foreground">
            {c.introScope}
          </p>

          <div className="mt-8 space-y-3">
            <Button className="h-12 w-full text-base" onClick={() => setStep("describe")}>
              {c.create}
            </Button>
            <Button variant="ghost" className="h-12 w-full" onClick={skip}>
              {c.skip}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  if (step === "describe") {
    return (
      <Screen>
        <div className="w-full max-w-md">
          <BackButton onClick={() => setStep("intro")} label={c.back} />
          <h1 className="mt-4 text-2xl font-semibold tracking-tight">{c.describeTitle}</h1>
          <Textarea
            autoFocus
            value={request}
            onChange={(e) => setRequest(e.target.value)}
            rows={5}
            placeholder={c.describePlaceholder}
            className="mt-5 resize-none text-base"
          />
          <p className="mt-2 text-xs text-muted-foreground">
            {c.eg} “{c.placeholders[placeholderIndex]}”
          </p>

          <p className="mono-label mt-6">{c.inspirationLabel}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {c.inspiration.map((i) => (
              <button
                key={i.label}
                onClick={() => setRequest(i.example)}
                className="rounded-full border border-border px-4 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
              >
                {i.label}
              </button>
            ))}
          </div>

          <Button
            className="mt-8 h-12 w-full gap-2 text-base"
            disabled={request.trim().length < 8}
            onClick={analyze}
          >
            <Sparkles className="size-4" />
            {c.cont}
          </Button>
        </div>
      </Screen>
    );
  }

  if (step === "interpreting" || step === "creating") {
    const messages = step === "creating" ? [c.creatingStep] : c.interpretingSteps;
    return (
      <Screen>
        <div className="flex w-full max-w-md flex-col items-center text-center">
          <RadarMark className="size-12" />
          <p className="mt-6 text-base">{messages[Math.min(interpretPhase, messages.length - 1)]}</p>
          <p className="mt-2 text-sm text-muted-foreground">This usually takes a few seconds.</p>
        </div>
      </Screen>
    );
  }

  if (step === "confirm" && config) {
    const understood = summarize(config);
    return (
      <Screen>
        <div className="w-full max-w-md">
          <BackButton onClick={() => setStep("describe")} label={c.confirmEdit} />
          <p className="mono-label mt-4">{c.youAsked}</p>
          <p className="mt-1 text-sm text-muted-foreground">“{request}”</p>

          <p className="mono-label mt-6">{c.understood}</p>
          <ul className="mt-3 space-y-2">
            {understood.map((line) => (
              <li key={line} className="panel px-4 py-3 text-sm">
                {line}
              </li>
            ))}
          </ul>

          <p className="mt-7 text-sm font-medium">{c.howOften}</p>
          <div className="mt-3 space-y-2">
            {c.frequency
              // Inside the iOS app no paid plans are mentioned or locked options shown.
              .filter((choice) => !(isNativeApp && frequencyToMinutes(choice.value) < state.minIntervalMinutes))
              .map((choice) => {
              const locked = frequencyToMinutes(choice.value) < state.minIntervalMinutes;
              const selected = frequency === choice.value;
              return (
                <button
                  key={choice.value}
                  disabled={locked}
                  onClick={() => setFrequency(choice.value)}
                  className={[
                    "flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors",
                    selected && !locked ? "border-primary bg-primary/5" : "border-border",
                    locked ? "opacity-60" : "hover:border-primary/60",
                  ].join(" ")}
                >
                  <span>
                    <span className="block text-sm font-medium">{choice.label}</span>
                    <span className="block text-xs text-muted-foreground">{choice.hint}</span>
                  </span>
                  {locked ? (
                    <span className="mono-label flex items-center gap-1.5">
                      <Lock className="size-3" />
                      {choice.value === "instant" ? c.availableProPlus : c.availablePro}
                    </span>
                  ) : (
                    selected && <Check className="size-4 text-primary" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-8 space-y-3">
            <Button className="h-12 w-full text-base" disabled={busy} onClick={start}>
              {c.startRadar}
            </Button>
            <Button variant="ghost" className="h-12 w-full" onClick={() => setStep("describe")}>
              {c.edit}
            </Button>
          </div>
        </div>
      </Screen>
    );
  }

  if (step === "sweeping") {
    return (
      <Screen>
        <div className="flex w-full max-w-md flex-col items-center text-center">
          <RadarMark className="size-12" />
          <h1 className="mt-6 text-xl font-semibold">{c.sweepTitle}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{sweepPhaseLabel || c.sweepInitial}</p>
          <p className="mt-6 text-xs text-muted-foreground">
            {c.sweepNote}
          </p>
        </div>
      </Screen>
    );
  }

  if (step === "result") {
    return (
      <Screen>
        <div className="w-full max-w-md">
          {sweepFailed ? (
            <>
              <h1 className="text-xl font-semibold">{c.failedTitle}</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {c.failedBody}
              </p>
            </>
          ) : alert ? (
            <>
              <h1 className="text-xl font-semibold">{c.foundTitle}</h1>
              <div className="mt-4">
                <AlertCard alert={alert} radarName={name} />
              </div>
            </>
          ) : (
            <>
              <h1 className="text-xl font-semibold">{c.noAlertTitle}</h1>
              <p className="mt-2 text-sm text-muted-foreground">{c.noAlertBody}</p>
            </>
          )}

          <div className="panel mt-6 p-5">
            <p className="text-sm font-medium">{c.watchingTitle}</p>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              {c.watchingLines.map((line) => (
                <li key={line} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {line}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm">{c.watchingNote}</p>
          </div>

          <Button className="mt-8 h-12 w-full text-base" onClick={() => setStep("notify")}>
            {c.cont}
          </Button>
        </div>
      </Screen>
    );
  }

  return (
    <Screen>
      <div className="w-full max-w-md">
        <h1 className="text-xl font-semibold">{c.notifyTitle}</h1>
        <div className="mt-5 space-y-2">
          {c.notifyOptions.map((option) => (
            <button
              key={option.value}
              onClick={() => setNotify(option.value)}
              className={[
                "flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors",
                notify === option.value ? "border-primary bg-primary/5" : "border-border hover:border-primary/60",
              ].join(" ")}
            >
              <span>
                <span className="block text-sm font-medium">{option.label}</span>
                <span className="block text-xs text-muted-foreground">{option.hint}</span>
              </span>
              {notify === option.value && <Check className="size-4 text-primary" />}
            </button>
          ))}
        </div>

        <div className="mt-8 space-y-3">
          <Button className="h-12 w-full text-base" disabled={busy} onClick={() => complete("radar")}>
            {c.goRadar}
          </Button>
          <Button
            variant="ghost"
            className="h-12 w-full"
            disabled={busy}
            onClick={() => complete("another")}
          >
            {c.another}
          </Button>
        </div>
      </div>
    </Screen>
  );
}

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-5 py-10">{children}</div>
  );
}

function BackButton({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return (
    <button
      onClick={onClick}
      className="mono-label inline-flex items-center gap-1.5 hover:text-foreground"
    >
      <ArrowLeft className="size-3" />
      {label}
    </button>
  );
}

/** Plain-language summary of what the existing interpreter returned. */
function summarize(config: RadarConfig): string[] {
  const lines: string[] = [];
  if (config.target) lines.push(`🎯 ${config.target}`);
  if (config.price_min !== null || config.price_max !== null) {
    const currency = config.currency ?? "";
    const range =
      config.price_min !== null && config.price_max !== null
        ? `${config.price_min.toLocaleString()} – ${config.price_max.toLocaleString()}`
        : config.price_max !== null
          ? `≤ ${config.price_max.toLocaleString()}`
          : `≥ ${config.price_min!.toLocaleString()}`;
    lines.push(`💰 ${range} ${currency}`.trim());
  }
  if (config.time_period) lines.push(`📅 ${config.time_period}`);
  if (config.locations.length) lines.push(`📍 ${config.locations.join(", ")}`);
  for (const criterion of config.important_criteria.slice(0, 3)) lines.push(`✓ ${criterion}`);
  if (lines.length === 0 && config.interpretation) lines.push(config.interpretation);
  return lines;
}
