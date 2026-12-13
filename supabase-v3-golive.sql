-- =====================================================================
-- RoadMate security fixes, part 2 of 2 (Dec 2026)
-- RUN ONLY ON THE DAY THE NEW APP REPLACES THE LIVE ONE.
-- The old app relies on the things this file closes: its requester
-- lowers the price directly, its "Done" closes the job one-sided, and
-- it reads every column of other people's profiles.
--
-- Needs supabase-v2.sql and supabase-v3-security.sql first.
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once. To undo, see the end of this file.
--
--   1. After a match, a lower price needs the helper's yes.
--   2. A matched job is finished only when both say it's done
--      (or one side confirms again after 30 minutes).
--   3. Other people see only the public part of your profile:
--      name, photo, rating, helps and the kind of help you offer.
--      Your car, account standing and sign-up details stay private.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Lower price after a match: only with the helper's yes
-- ---------------------------------------------------------------------
-- Allowed: the helper themselves (accept_lower_price, or answering a
-- price request), or the requester accepting a lower price the HELPER
-- asked for in chat (respond_price_change). Admins / service role
-- (no signed-in user) are not limited.
create or replace function public.guard_lower_price()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'accepted'
     and coalesce(new.offer_amount, 0) < coalesce(old.offer_amount, 0)
     and auth.uid() is not null
     and auth.uid() is distinct from old.helper_id
     and not exists (select 1 from public.price_change_requests p
                      where p.request_id = new.id and p.status = 'pending'
                        and p.requested_by = old.helper_id
                        and p.to_amount = new.offer_amount) then
    raise exception 'A lower price needs the helper''s OK. Ask them in chat.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_lower_price on public.help_requests;
create trigger trg_guard_lower_price
  before update of offer_amount on public.help_requests
  for each row execute function public.guard_lower_price();

-- ---------------------------------------------------------------------
-- 2. Finished only when both say so
-- ---------------------------------------------------------------------
-- confirm_done records each side and then closes the job through
-- close_help_request. Closing a matched job any other way, before both
-- have confirmed (or 30 minutes after one side did), is refused.
create or replace function public.guard_two_sided_done()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'accepted' and new.status = 'resolved'
     and auth.uid() is not null
     and not (   (new.done_by_requester_at is not null and new.done_by_helper_at is not null)
              or coalesce(least(new.done_by_requester_at, new.done_by_helper_at) < now() - interval '30 minutes', false)) then
    raise exception 'Both of you need to tap It''s done.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_two_sided_done on public.help_requests;
create trigger trg_guard_two_sided_done
  before update of status on public.help_requests
  for each row execute function public.guard_two_sided_done();

-- ---------------------------------------------------------------------
-- 3. Profiles: others see only the public columns
-- ---------------------------------------------------------------------
-- These checks read private profile columns, so they must run with
-- RoadMate's rights, not the signed-in person's.
alter function public.guard_account_standing() security definer;

do $$
declare bad text;
begin
  -- Stop here (and change nothing in this part) if some access rule
  -- elsewhere reads profiles as the signed-in person: hiding columns
  -- could break it. Everything else in this file still applies.
  select string_agg(format('%s on %s', policyname, tablename), ', ') into bad
    from pg_policies
   where schemaname = 'public' and tablename <> 'profiles'
     and (coalesce(qual, '') ilike '%profiles%' or coalesce(with_check, '') ilike '%profiles%');
  if bad is null then
    -- same for functions that read profiles without RoadMate's rights
    select string_agg(p.proname, ', ') into bad
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and not p.prosecdef
       and p.prosrc ~* '(from|join|update)\s+(public\.)?profiles\M';
  end if;
  if bad is not null then
    raise warning 'Profile privacy NOT applied: these read profiles: %. Send this message to Claude.', bad;
    return;
  end if;

  revoke select on public.profiles from anon, authenticated;
  grant select (id, first_name, photo_data, rating, helps_given, verified, created_at,
                platform, help_offered, is_helper, help_types, gear, free_help)
    on public.profiles to authenticated;
  raise notice 'Profile privacy applied.';
end $$;

-- ---------------------------------------------------------------------
-- Check: each line should say "ok".
-- ---------------------------------------------------------------------
select 'lower price guard' as part, case when count(*) = 1 then 'ok' else 'MISSING' end as result
  from information_schema.triggers where trigger_name = 'trg_guard_lower_price'
union all
select 'two-sided done', case when count(*) = 1 then 'ok' else 'MISSING' end
  from information_schema.triggers where trigger_name = 'trg_guard_two_sided_done'
union all
select 'profile privacy', case when not has_column_privilege('authenticated', 'public.profiles', 'vehicle', 'select')
                                and has_column_privilege('authenticated', 'public.profiles', 'first_name', 'select')
                               then 'ok' else 'NOT APPLIED' end;

-- ---------------------------------------------------------------------
-- To undo (only if something breaks), run these lines on their own:
--
--   drop trigger if exists trg_guard_lower_price on public.help_requests;
--   drop trigger if exists trg_guard_two_sided_done on public.help_requests;
--   grant select on public.profiles to authenticated;
-- ---------------------------------------------------------------------
