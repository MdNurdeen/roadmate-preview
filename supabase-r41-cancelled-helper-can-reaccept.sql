-- RoadMate r41: helper who accepted then cancelled can see the
-- reopened request in Offers and re-accept it (Noor, Dec 12 2026
-- 17:48 AST). Reverses the r35 exclusion for visibility/re-accept.
--
-- Run once in the Supabase SQL editor for project neardriver
-- (sign in with GitHub). Safe to run before or after publishing
-- r41: before it runs, the r41 client fails safe (clear message,
-- offer stays quiet for the canceller); after it runs, the
-- reopened offer appears in the cancelling helper's Offers with
-- Accept+Map and can be re-accepted while still open.
--
-- request_exclusions rows are KEPT (history of who cancelled and
-- why). Alert suppression for the canceller is client-side
-- (suppressedOffers: no beep, no incoming sheet), so no server
-- change is needed for that. Note: reopened requests are UPDATEs,
-- not INSERTs, so the push webhook does not re-push them to anyone.

-- 1. View: stop hiding reopened requests from the cancelling helper.
--    (Column order kept identical to r35: reopened_at last, so
--    create-or-replace cannot hit the 42P16 column-name error;
--    drop first anyway to be safe.)
drop view if exists public.open_requests_approx;
create view public.open_requests_approx as
  select id, requester_id, help_type, offer_amount, note, status, created_at,
         round(exact_lat::numeric, 2) as approx_lat,
         round(exact_lng::numeric, 2) as approx_lng,
         reopened_at
  from public.help_requests
  where status = 'open'
    and coalesce(reopened_at, created_at) > now() - interval '30 minutes';
revoke all on public.open_requests_approx from anon;
grant select on public.open_requests_approx to authenticated;

-- 2. Accept guard: remove the trigger/function that blocked the
--    cancelling helper from re-accepting.
drop trigger if exists trg_guard_excluded_match on public.help_requests;
drop function if exists public.guard_excluded_match();

-- helper_cancel_request / cancel_help_request are unchanged:
-- helper cancel still reopens the request, clears exact locations
-- and trip shares, stores the reason, and records the exclusion
-- row for history.
