<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Monitoring HTTP handlers authenticate operator credentials or the generated managed-cron helper through `monitoring/endpoint.server.ts` before loading privileged modules; missing/invalid credentials return 401 and its request-scoped database observer retains query failures even if an engine catches them, so cron cannot report healthy work after database errors.
- Search callers label their research purpose through `search/fallback-policy.server.ts`; paid OpenAI fallback is opt-in for discovery and excluded from event/market research because it supplies no reliable publication timestamps.
- Operational status is restricted by the separate monitoring_operators access table before privileged reads; diagnostics only read scheduling and write warnings, never invoke sweep/recovery functions, so observing operations cannot start work.
- Existing ticks persist health only after successful database work; market analysis/discovery failures produce terminal partial runs without advancing successful-sweep or news-watermark timestamps, so outages cannot masquerade as successful monitoring.
- Journal provider attempts at the physical fetch boundary using costs/journal.server.ts; propagate sweep identity through isolated async context and store only allowlisted counters so retries are counted and request content is never retained.
- Reserve provider spend through service-only SQL RPCs under the singleton budget-row lock; share read-only admission logic with dry runs, accept only verified rates or explicitly approved rate_estimate entries, allow zero-direct-fee requests without clearing sweep holds, and retain unknown reservations so concurrent calls cannot over-admit or restart at rollover. Database rates are authoritative; Exa search units cover ten results including text, contents units count URLs.
- Operations cost summaries use read-only, paginated current-UTC-month reads and the reservation RPC's maximum-of-actual/estimate/reservation accounting; bounded recent entries and persistent stops must not reserve spend or restart work.
- Apple sign-in uses the Button apple variant and official Apple logo assets with theme-specific monochrome tokens; preserve the existing web/native OAuth paths so visual changes do not alter session handling.
- Pending asset-table types live in a separate schema extension using the existing authenticated client, so generated backend types remain untouched and typing does not imply migration deployment.
