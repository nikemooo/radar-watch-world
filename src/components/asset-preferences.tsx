import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addCustomFeed, getAssetLimit, setAssetSensitivity } from "@/lib/assets/watch.functions";
import { asSensitivity, type Sensitivity } from "@/lib/assets/sensitivity";

const COPY = {
  en: {
    sensTitle: "How sensitive should alerts be?",
    sens: { low: "Only big moves", balanced: "Balanced", high: "Everything notable" } as Record<Sensitivity, string>,
    sensHint: "Radar scores every move from 1 to 5. This decides which scores reach you.",
    sensLocked: "Choosing sensitivity is part of the paid plans. Free accounts use Balanced.",
    srcTitle: "Your own news sources",
    srcHint: "Add your own RSS feeds (Plus: 3, Pro: 10). New articles arrive as alerts.",
    url: "https://example.com/feed.xml",
    label: "Name",
    add: "Add",
    errors: {
      paid_only: "Custom sources are part of the paid plans.",
      limit: "You have reached your plan's source limit.",
      invalid_url: "Use a public https address.",
      not_a_feed: "That address does not look like an RSS feed.",
      label: "Give the source a name.",
    } as Record<string, string>,
  },
  sv: {
    sensTitle: "Hur känsliga ska notiserna vara?",
    sens: { low: "Bara stora rörelser", balanced: "Balanserat", high: "Allt som är värt att notera" } as Record<Sensitivity, string>,
    sensHint: "Radar ger varje rörelse ett betyg från 1 till 5. Det här avgör vilka betyg som når dig.",
    sensLocked: "Att välja känslighet ingår i betalplanerna. Gratiskonton använder Balanserat.",
    srcTitle: "Dina egna nyhetskällor",
    srcHint: "Lägg till egna RSS-flöden (Plus: 3, Pro: 10). Nya artiklar kommer som notiser.",
    url: "https://exempel.se/feed.xml",
    label: "Namn",
    add: "Lägg till",
    errors: {
      paid_only: "Egna källor ingår i betalplanerna.",
      limit: "Du har nått gränsen för källor i din plan.",
      invalid_url: "Använd en publik https-adress.",
      not_a_feed: "Adressen ser inte ut som ett RSS-flöde.",
      label: "Ge källan ett namn.",
    } as Record<string, string>,
  },
};

export function AssetPreferences() {
  const { locale } = useI18n();
  const c = COPY[locale === "sv" ? "sv" : "en"];
  const queryClient = useQueryClient();
  const saveSens = useServerFn(setAssetSensitivity);
  const limitFn = useServerFn(getAssetLimit);
  const planQuery = useQuery({ queryKey: ["assets", "limit"], queryFn: () => limitFn() });
  const locked = planQuery.data?.planKey === "free";
  const addFeed = useServerFn(addCustomFeed);
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");

  const settings = useQuery({
    queryKey: ["assets", "settings"],
    queryFn: async () => {
      const [s, f] = await Promise.all([
        supabase.from("asset_settings").select("sensitivity").maybeSingle(),
        supabase.from("custom_feeds").select("id, label, url").order("created_at"),
      ]);
      return { sensitivity: asSensitivity(s.data?.sensitivity), feeds: f.data ?? [] };
    },
  });

  const sens = useMutation({
    mutationFn: async (value: Sensitivity) => {
      const res = await saveSens({ data: { sensitivity: value } });
      if ("error" in res) throw new Error(c.sensLocked);
    },
    onError: (e: Error) => toast.error(e.message),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assets", "settings"] }),
  });
  const add = useMutation({
    mutationFn: async () => {
      const res = await addFeed({ data: { url, label } });
      if ("error" in res) throw new Error(c.errors[res.error] ?? res.error);
    },
    onSuccess: () => {
      setUrl("");
      setLabel("");
      void queryClient.invalidateQueries({ queryKey: ["assets", "settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      await supabase.from("custom_feeds").delete().eq("id", id);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["assets", "settings"] }),
  });

  const current = settings.data?.sensitivity ?? "balanced";
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{c.sensTitle}</h2>
        <div className="flex flex-wrap gap-2">
          {(["low", "balanced", "high"] as Sensitivity[]).map((v) => (
            <Button key={v} size="sm" variant={current === v ? "default" : "outline"} disabled={locked && v !== "balanced"} onClick={() => sens.mutate(v)}>
              {c.sens[v]}
            </Button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{locked ? c.sensLocked : c.sensHint}</p>
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{c.srcTitle}</h2>
        <p className="text-xs text-muted-foreground">{c.srcHint}</p>
        {(settings.data?.feeds ?? []).map((f) => (
          <div key={f.id} className="flex items-center justify-between gap-2 rounded-lg border bg-card p-2 text-sm">
            <span className="min-w-0 truncate">{f.label} <span className="text-muted-foreground">· {f.url}</span></span>
            <Button size="icon" variant="ghost" onClick={() => remove.mutate(f.id)}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={c.label} className="sm:w-40" />
          <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={c.url} />
          <Button disabled={add.isPending || !url || !label} onClick={() => add.mutate()}>{c.add}</Button>
        </div>
      </section>
    </div>
  );
}
