-- Data repair for the event/price correlation window fix (see MAX_OBSERVATION_GAP_HOURS
-- in src/lib/market/events.ts).
--
-- Before the fix, an event could be paired with observations weeks or months away, so
-- unrelated events shared one identical before/after pair (for example NVDA -39.46 %
-- across 1 345 hours). Those stored moves are not measurements of the event.
--
-- This clears ONLY the derived move. The event, its sources, analysis and any
-- market_reactions (the intraday windows) are untouched. It is idempotent.
-- Run once, after the code change is published. Review the count first with the SELECT.
--
--   SELECT count(*) FROM public.market_events
--   WHERE (correlation->>'hoursBetween')::numeric > 72;

UPDATE public.market_events
SET market_change_pct = NULL,
    correlation = jsonb_build_object(
      'before', NULL,
      'beforeAt', NULL,
      'after', NULL,
      'afterAt', NULL,
      'changePct', NULL,
      'hoursBetween', NULL,
      'observed', false,
      'unobservedReason', 'outside_event_window'
    )
WHERE (correlation->>'hoursBetween') IS NOT NULL
  AND (correlation->>'hoursBetween')::numeric > 72;
