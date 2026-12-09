import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  getMonitoringAccess,
  getMonitoringOperations,
} from "@/lib/monitoring/operations.functions";
import { useT } from "@/lib/i18n";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { RefreshCw } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin_/monitoring")({
  head: () => ({
    meta: [
      { title: "Driftstatus — RADAR" },
      { name: "description", content: "Intern driftstatus för RADAR:s övervakning." },
      { property: "og:title", content: "Driftstatus — RADAR" },
      {
        property: "og:description",
        content: "Senaste lyckade kontroll, driftvarningar och månadens kostnader mot budgeten.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MonitoringOperations,
});
function MonitoringOperations() {
  const t = useT();
  const accessFn = useServerFn(getMonitoringAccess);
  const statusFn = useServerFn(getMonitoringOperations);
  const access = useQuery({ queryKey: ["monitoring-access"], queryFn: () => accessFn({}) });
  const status = useQuery({
    queryKey: ["monitoring-operations"],
    enabled: access.data === true,
    queryFn: () => statusFn({}),
    refetchInterval: 60_000,
  });
  if (access.isPending) return <Skeleton className="h-32" />;
  if (access.data !== true) return <p role="alert">{t("ops.forbidden")}</p>;
  const data = status.data;
  return (
    <div className="space-y-6">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{t("ops.title")}</h1>
        <Button
          variant="outline"
          size="icon"
          aria-label={t("ops.refresh")}
          onClick={() => status.refetch()}
          disabled={status.isFetching}
        >
          <RefreshCw className="size-4" />
        </Button>
      </header>
      {status.isError && (
        <p role="alert" className="border-l-4 border-critical pl-4 text-critical">
          {t("ops.unavailable")}
        </p>
      )}
      {data && (
        <>
          <section className="space-y-4 border-y border-border py-6" aria-labelledby="monthly-costs">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 id="monthly-costs" className="font-semibold">{t("ops.costs")} · {data.costs.month.slice(0,7)} (UTC)</h2>
              <p role={data.costs.state === "normal" ? "status" : "alert"} className={data.costs.state === "normal" ? "text-muted-foreground" : "text-critical"}>{t(`ops.cost.${data.costs.state}`)}</p>
            </div>
            <dl className="grid gap-4 sm:grid-cols-3">
              <div><dt className="mono-label">{t("ops.costUsage")}</dt><dd className="mt-2 font-mono text-xl">{data.costs.committedUsd.toFixed(2)} USD · {data.costs.percent.toFixed(1)} %</dd></div>
              <div><dt className="mono-label">{t("ops.costBudget")}</dt><dd className="mt-2 font-mono text-xl">{data.costs.budgetUsd.toFixed(2)} USD</dd></div>
              <div><dt className="mono-label">{t("ops.costThreshold")}</dt><dd className="mt-2 font-mono text-xl">{data.costs.warningUsd.toFixed(2)} USD</dd></div>
            </dl>
            <progress className="h-2 w-full accent-primary" max={100} value={Math.min(100,data.costs.percent)} aria-label={t("ops.costUsage")} />
            <p className="text-sm text-muted-foreground">{t("ops.costEstimate")}</p>
            {data.costs.unpricedCount > 0 && <p role="alert" className="text-sm text-critical">{t("ops.costUnpriced",{count:data.costs.unpricedCount})}</p>}
            {data.costs.stopLatchedAt && <p className="text-sm text-muted-foreground">{new Date(data.costs.stopLatchedAt).toLocaleString()}</p>}
            <h3 className="font-semibold">{t("ops.costRecent")}</h3>
            {data.costs.recent.length === 0 ? <p className="text-sm text-muted-foreground">{t("ops.costEmpty")}</p> : <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border"><tr><th className="py-2 pr-4">{t("ops.costTime")}</th><th className="pr-4">{t("ops.costProvider")}</th><th className="pr-4">{t("ops.state")}</th><th className="pr-4">{t("ops.costBasis")}</th><th className="pr-4">{t("ops.costAmount")}</th><th>{t("ops.costTokens")}</th></tr></thead>
                <tbody>{data.costs.recent.map(row=><tr key={row.id} className="border-b border-border"><td className="whitespace-nowrap py-3 pr-4">{new Date(row.started_at).toLocaleString()}</td><td className="py-3 pr-4">{row.provider} · {row.operation}<span className="block text-xs text-muted-foreground">{row.model}</span></td><td className="pr-4">{row.status}</td><td className="pr-4">{row.cost_basis}</td><td className="pr-4 font-mono">{row.committedUsd.toFixed(4)}</td><td className="whitespace-nowrap font-mono">{row.input_tokens ?? "—"} / {row.output_tokens ?? "—"} / {row.cached_input_tokens ?? "—"}</td></tr>)}</tbody>
              </table>
            </div>}
          </section>
          {data.warnings.length > 0 && (
            <section
              role="alert"
              className="border-l-4 border-critical bg-critical/10 p-4 text-critical"
            >
              <h2 className="font-semibold">{t("ops.warning")}</h2>
              <p>{t("ops.warningBody", { count: data.warnings.length })}</p>
            </section>
          )}
          <dl className="grid gap-6 border-y border-border py-6 sm:grid-cols-3">
            <div>
              <dt className="mono-label">{t("ops.lastTick")}</dt>
              <dd className="mt-2 font-mono text-sm">
                {data.lastSuccessfulTick
                  ? new Date(data.lastSuccessfulTick).toLocaleString()
                  : t("ops.noTick")}
              </dd>
            </div>
            <div>
              <dt className="mono-label">{t("ops.overdue")}</dt>
              <dd className="mt-2 font-mono text-2xl">{data.overdueCount}</dd>
            </div>
            <div>
              <dt className="mono-label">{t("ops.lastError")}</dt>
              <dd className="mt-2 text-sm">
                {data.latestError
                  ? `${data.latestError.category} · ${data.latestError.at}`
                  : data.lastFailedRun
                    ? `${data.lastFailedRun.failure_reason ?? data.lastFailedRun.status} · ${data.lastFailedRun.finished_at ?? "—"}`
                    : "—"}
              </dd>
            </div>
          </dl>
          <section>
            <h2 className="mb-3 font-semibold">{t("ops.radars")}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border">
                  <tr>
                    <th className="py-2">Radar</th>
                    <th>{t("ops.interval")}</th>
                    <th>{t("ops.next")}</th>
                    <th>{t("ops.state")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.radars.map((row) => (
                    <tr key={row.id} className="border-b border-border">
                      <td className="py-3 pr-4">
                        {row.name}
                        <span className="block text-xs text-muted-foreground">
                          {row.plan}
                          {row.internal ? ` · ${t("ops.internal")}` : ""}
                        </span>
                      </td>
                      <td className="pr-4">{row.minIntervalMinutes} min</td>
                      <td className="pr-4">
                        {row.nextRunAt ? new Date(row.nextRunAt).toLocaleString() : "—"}
                      </td>
                      <td>
                        {t(
                          row.warning
                            ? "ops.warning"
                            : row.running
                              ? "ops.running"
                              : row.overdue
                                ? "ops.overdue"
                                : "ops.scheduled",
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="border-t border-border pt-4">
            <h2 className="font-semibold">{t("ops.scheduler")}</h2>
            <p className="mt-2 font-mono text-sm">
              Free: {data.schedulerVerification.freeMinIntervalMinutes} min · smart:{" "}
              {data.schedulerVerification.from} → {data.schedulerVerification.smartNextRunAt}
            </p>
          </section>
        </>
      )}
    </div>
  );
}
