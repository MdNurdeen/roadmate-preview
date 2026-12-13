-- =====================================================================
-- RoadMate v3 — profile privacy
-- =====================================================================
-- Today any signed-in user can read EVERY column of anyone else's
-- profile row: their car, account standing, sign-up platform and more.
-- The app only ever shows a small public part of other people
-- (name, photo, rating, helps and the kind of help they offer).
-- This file locks the rest down to that public part. Your own full
-- profile still loads, through my_profile().
--
-- Needs supabase-v2.sql first. Safe to run before or after
-- supabase-v3-security.sql, and safe to run more than once.
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- The check at the end should say "ok". To undo, see the end.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Your own profile, every column (so hiding columns from other people
-- never hides them from you). Also created by supabase-v3-security.sql;
-- repeated here so this file stands on its own.
-- ---------------------------------------------------------------------
create or replace function public.my_profile()
returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid();
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- ---------------------------------------------------------------------
-- Others see only the public columns
-- ---------------------------------------------------------------------
-- guard_account_standing reads private profile columns, so it must run
-- with RoadMate's rights, not the signed-in person's.
alter function public.guard_account_standing() security definer;

do $$
declare bad text;
begin
  -- Stop here (and change nothing) if some access rule elsewhere reads
  -- profiles as the signed-in person: hiding columns could break it.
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
-- Check: should say "ok".
-- ---------------------------------------------------------------------
select 'profile privacy' as part,
       case when not has_column_privilege('authenticated', 'public.profiles', 'vehicle', 'select')
             and not has_column_privilege('authenticated', 'public.profiles', 'account_status', 'select')
             and has_column_privilege('authenticated', 'public.profiles', 'first_name', 'select')
            then 'ok' else 'NOT APPLIED (see the warning above)' end as result;

-- ---------------------------------------------------------------------
-- To undo (only if something breaks), run this line on its own:
--
--   grant select on public.profiles to authenticated;
-- ---------------------------------------------------------------------
