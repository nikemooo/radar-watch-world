import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { getEntitlements, effectiveRunLimits } from '../billing/entitlements.server';
import { computeNextRunAt } from './schedule';
import { effectiveDueAt, needsDriftWarning, schedulerEarliestAt } from './operational-status';
import { budgetUsage, committedCost } from '../costs/usage';

type Db = SupabaseClient<Database>;
function check(error: unknown): void { if (error) throw new Error('Operational status database unavailable'); }

/** Read-only budget snapshot; never reserves spend, clears holds or starts work. */
export async function readCostUsage(db: Db, now = Date.now()) {
  const month = `${new Date(now).toISOString().slice(0, 7)}-01`;
  const [settings, warning, recent] = await Promise.all([
    db.from('cost_budget_settings').select('monthly_budget_usd,warning_percent,stop_latched_at').eq('key','MONTHLY_BUDGET_USD').single(),
    db.from('cost_budget_warnings').select('billing_month,committed_usd,budget_usd').eq('billing_month',month).maybeSingle(),
    db.from('cost_events').select('id,provider,operation,model,status,cost_basis,reserved_usd,estimated_usd,actual_usd,input_tokens,output_tokens,cached_input_tokens,started_at,billing_month').order('started_at',{ascending:false}).order('id',{ascending:false}).limit(20),
  ]);
  for (const result of [settings,warning,recent]) check(result.error);
  if (!settings.data) throw new Error('Cost budget settings unavailable');
  let committedUsd = 0;
  let unpricedCount = 0;
  for (let offset = 0; ; offset += 500) {
    const page = await db.from('cost_events').select('actual_usd,estimated_usd,reserved_usd,cost_basis').eq('billing_month',month).neq('status','cancelled').order('id').range(offset,offset+499);
    check(page.error);
    for (const row of page.data ?? []) {
      committedUsd += committedCost(row);
      if (row.cost_basis === 'unknown' && Number(row.reserved_usd) === 0 && row.actual_usd === null) unpricedCount++;
    }
    if ((page.data?.length ?? 0) < 500) break;
  }
  return { month, ...budgetUsage(committedUsd,Number(settings.data.monthly_budget_usd),settings.data.warning_percent,settings.data.stop_latched_at,warning.data !== null),
    unpricedCount, warning: warning.data, recent: (recent.data ?? []).map(row=>({...row,committedUsd:committedCost(row)})) };
}

/** Read-only: never calls recovery, starts runs, or changes scheduling. */
export async function readOperationalStatus(db: Db, now = Date.now()) {
  const [health, radars, failures, free] = await Promise.all([
    db.from('monitoring_health').select('*'),
    db.from('radars').select('id,name,user_id,status,frequency,next_run_at,last_run_at,last_successful_sweep_at,active_run_id').eq('status','active'),
    db.from('monitor_runs').select('id,radar_id,status,failure_reason,finished_at').in('status',['failed','partial','error']).order('started_at',{ascending:false}).limit(1),
    db.from('plans').select('min_check_interval_minutes').eq('key','free').single(),
  ]);
  for (const result of [health,radars,failures,free]) check(result.error);
  if (!free.data) throw new Error('Free plan is unavailable');
  const limitsByUser = new Map<string, Awaited<ReturnType<typeof getEntitlements>>>();
  const rows = [];
  for (const radar of radars.data ?? []) {
    let entitlement = limitsByUser.get(radar.user_id);
    if (!entitlement) { entitlement = await getEntitlements(db,radar.user_id); limitsByUser.set(radar.user_id,entitlement); }
    const minutes = effectiveRunLimits(entitlement).minCheckIntervalMinutes;
    const due = effectiveDueAt(radar.next_run_at,schedulerEarliestAt(radar.last_run_at,minutes));
    // Failed attempts move next_run_at forward, but must not reset the outage clock.
    const expectedSuccessAt = radar.last_successful_sweep_at
      ? computeNextRunAt(radar.frequency,radar.last_successful_sweep_at,'active',minutes)
      : null;
    const expectedDue = expectedSuccessAt ? Date.parse(expectedSuccessAt) : due;
    const successDue = expectedDue === null ? due : due === null ? expectedDue : Math.min(due,expectedDue);
    rows.push({ id:radar.id,name:radar.name,plan:entitlement.planKey,internal:entitlement.isInternal,minIntervalMinutes:minutes,nextRunAt:radar.next_run_at,lastSuccessAt:radar.last_successful_sweep_at,overdue:successDue !== null && successDue <= now,warning:needsDriftWarning(successDue,radar.last_successful_sweep_at,now),running:radar.active_run_id !== null });
  }
  const tick = health.data?.find(row=>row.endpoint==='tick');
  const latestError = [...(health.data ?? [])].filter(row=>row.last_error_at).sort((a,b)=>(b.last_error_at ?? '').localeCompare(a.last_error_at ?? ''))[0];
  const min = free.data.min_check_interval_minutes;
  const from = '2026-12-07T00:00:00.000Z';
  return { at:new Date(now).toISOString(),lastSuccessfulTick:tick?.last_success_at ?? null,latestError:latestError ? { at:latestError.last_error_at,category:latestError.last_error,endpoint:latestError.endpoint } : null,lastFailedRun:failures.data?.[0] ?? null,overdueCount:rows.filter(row=>row.overdue).length,radars:rows,schedulerVerification:{ freeMinIntervalMinutes:min,smartNextRunAt:computeNextRunAt('smart',from,'active',min),earliestFromLastRun:new Date(schedulerEarliestAt(from,min) ?? Date.parse(from)).toISOString(),from,readOnly:true } };
}

/** Only writes warnings, never changes radar records or triggers a sweep. */
export async function refreshDriftWarnings(db: Db, snapshot: Awaited<ReturnType<typeof readOperationalStatus>>) {
  const existing = await db.from('monitoring_warnings').select('*').is('resolved_at',null);
  check(existing.error);
  const open = new Set((existing.data ?? []).map(row=>row.radar_id));
  const wanted = snapshot.radars.filter(row=>row.warning);
  const wantedIds = new Set(wanted.map(row=>row.id));
  for (const radar of wanted) {
    if (open.has(radar.id)) continue;
    const result = await db.from('monitoring_warnings').upsert({radar_id:radar.id,detected_at:snapshot.at,last_success_at:radar.lastSuccessAt,reason:'no_success_12h',resolved_at:null});
    check(result.error);
  }
  const resolved = [...open].filter(id=>!wantedIds.has(id));
  if (resolved.length) { const result = await db.from('monitoring_warnings').update({resolved_at:snapshot.at}).in('radar_id',resolved); check(result.error); }
  return wanted;
}

export async function recordMonitoringHealth(db: Db, endpoint:'tick'|'reap'|'resume',errorCategory:string|null) {
  const at = new Date().toISOString();
  const result = await db.from('monitoring_health').upsert({endpoint,...(errorCategory ? {last_error_at:at,last_error:errorCategory} : {last_success_at:at})});
  check(result.error);
}
