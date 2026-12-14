-- =====================================================================
-- RoadMate: a photo of the problem on a help request (Dec 2026)
-- SAFE TO RUN NOW. Apps without the photo button keep working as before.
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once.
--
-- The requester can add one photo (shrunk on the phone to a small JPEG).
-- Who can see it:
--   * while the request is waiting: any signed-in person who could take
--     it (not someone the requester blocked, or who blocked them);
--   * once someone takes it: only the requester and that helper;
--   * always: RoadMate admins.
-- Photos are deleted 30 days after the job ends.
-- Nobody reads the table directly; everything goes through the functions.
-- =====================================================================

create table if not exists public.request_photos (
  request_id   uuid primary key references public.help_requests(id) on delete cascade,
  requester_id uuid not null,
  data         text not null,
  created_at   timestamptz not null default now()
);
alter table public.request_photos enable row level security;
revoke all on public.request_photos from anon, authenticated;

-- add or replace the photo on your own request
create or replace function public.set_request_photo(p_request uuid, p_data text)
returns boolean language plpgsql security definer set search_path = public as $$
declare r public.help_requests;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into r from public.help_requests where id = p_request;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.requester_id is distinct from auth.uid() then raise exception 'Only the person asking for help can add a photo.'; end if;
  if r.status not in ('open','accepted') then raise exception 'This request is already closed.'; end if;
  if p_data is null or p_data !~ '^data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$' then raise exception 'That photo could not be read.'; end if;
  if length(p_data) > 600000 then raise exception 'That photo is too big.'; end if;
  insert into public.request_photos(request_id, requester_id, data) values (p_request, auth.uid(), p_data)
    on conflict (request_id) do update set data = excluded.data, created_at = now();
  -- tidy up: photos of jobs that ended more than 30 days ago
  delete from public.request_photos ph using public.help_requests h
   where h.id = ph.request_id and h.status in ('resolved','cancelled') and h.closed_at < now() - interval '30 days';
  return true;
end $$;
revoke all on function public.set_request_photo(uuid, text) from public, anon;
grant execute on function public.set_request_photo(uuid, text) to authenticated;

-- remove the photo from your own request
create or replace function public.remove_request_photo(p_request uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.request_photos where request_id = p_request and requester_id = auth.uid();
  return found;
end $$;
revoke all on function public.remove_request_photo(uuid) from public, anon;
grant execute on function public.remove_request_photo(uuid) to authenticated;

-- the photo for a request, or null if there is none or you may not see it
create or replace function public.get_request_photo(p_request uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare r public.help_requests; me uuid := auth.uid(); out text;
begin
  if me is null then return null; end if;
  select * into r from public.help_requests where id = p_request;
  if not found then return null; end if;
  if not (
       me = r.requester_id
    or me = r.helper_id
    or public.rm_is_admin()
    or (r.status = 'open' and r.helper_id is null and not public.is_blocked_pair(me, r.requester_id))
  ) then return null; end if;
  select data into out from public.request_photos where request_id = p_request;
  return out;
end $$;
revoke all on function public.get_request_photo(uuid) from public, anon;
grant execute on function public.get_request_photo(uuid) to authenticated;

-- which of these requests have a photo (for the list of open requests)
create or replace function public.requests_with_photo(p_ids uuid[])
returns setof uuid language sql stable security definer set search_path = public as $$
  select ph.request_id from public.request_photos ph join public.help_requests h on h.id = ph.request_id
   where auth.uid() is not null and ph.request_id = any(p_ids)
     and (h.requester_id = auth.uid() or h.helper_id = auth.uid() or public.rm_is_admin()
          or (h.status = 'open' and h.helper_id is null and not public.is_blocked_pair(auth.uid(), h.requester_id)));
$$;
revoke all on function public.requests_with_photo(uuid[]) from public, anon;
grant execute on function public.requests_with_photo(uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Check: should say "ok".
-- ---------------------------------------------------------------------
select 'request photos' as part,
       case when to_regclass('public.request_photos') is not null
             and (select count(*) from pg_proc where proname in ('set_request_photo','remove_request_photo','get_request_photo','requests_with_photo')) = 4
            then 'ok' else 'MISSING' end as result;
