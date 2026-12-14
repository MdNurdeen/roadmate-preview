-- =====================================================================
-- RoadMate security hardening (Dec 13, 2026), after a full access test.
-- SAFE TO RUN NOW. The app and admin panel keep working as before.
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once.
--
--   1. Admin check reads the account's confirmed email from Supabase's
--      own user list, not the email written in the sign-in token.
--   2. Takes away table rights the app never uses (empty a table,
--      add triggers, add references) from public and signed-in roles.
--   3. Internal check functions (triggers) can't be called directly.
--   4. The old admin panel's function is switched off for everyone.
--   5. is_verified() gets a fixed search path like every other function.
-- =====================================================================

-- 1. admin = signed in, in the admins table, or the account's confirmed
--    email is on the admin list
create or replace function public.rm_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    exists (select 1 from public.admins where user_id = auth.uid())
    or exists (select 1 from auth.users u join public.admin_allowlist a on lower(a.email) = lower(u.email)
                where u.id = auth.uid() and u.email_confirmed_at is not null));
$$;
revoke all on function public.rm_is_admin() from public, anon;
grant execute on function public.rm_is_admin() to authenticated;

create or replace function public.is_roadmate_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.rm_is_admin();
$$;

-- 2. table rights nobody needs
do $$
declare t record;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relkind in ('r','v')
              and not exists (select 1 from pg_depend d where d.objid = c.oid and d.deptype = 'e')
  loop
    execute format('revoke truncate, trigger, references on public.%I from anon, authenticated, public', t.relname);
  end loop;
end $$;

-- 3. trigger functions: only the database calls them
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
              and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- 4. the old admin panel is gone
revoke execute on function public.admin_dashboard() from public, anon, authenticated;

-- 5. fixed search path
alter function public.is_verified() set search_path = public;

-- ---------------------------------------------------------------------
-- Check: each line should say "ok".
-- ---------------------------------------------------------------------
select 'admin check uses confirmed email' as part,
       case when pg_get_functiondef('public.rm_is_admin'::regproc) like '%email_confirmed_at%' then 'ok' else 'NO' end as result
union all
select 'no unused table rights',
       case when not exists (select 1 from information_schema.role_table_grants
                              where table_schema = 'public' and grantee in ('anon','authenticated')
                                and privilege_type in ('TRUNCATE','TRIGGER','REFERENCES')
                                and table_name not in ('spatial_ref_sys','geography_columns','geometry_columns'))
            then 'ok' else 'NO' end
union all
select 'trigger functions locked',
       case when not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                              where n.nspname = 'public' and p.prorettype = 'trigger'::regtype
                                and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
                                and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')))
            then 'ok' else 'NO' end
union all
select 'old admin function off', case when not has_function_privilege('authenticated', 'public.admin_dashboard()', 'execute') then 'ok' else 'NO' end;
