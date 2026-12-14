-- =====================================================================
-- RoadMate: photos in the chat (Dec 2026)
-- SAFE TO RUN NOW. Older app versions just show "Photo" as a message.
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once. Needs supabase-v4-request-photo.sql
-- (for rm_is_admin) and the admin v2 file.
--
-- Either person on a matched job can send a photo (shrunk on the phone).
-- Only the two of them, and RoadMate admins, can see it.
-- Photos are deleted 30 days after the job ends.
-- =====================================================================

alter table public.messages add column if not exists is_photo boolean not null default false;

create table if not exists public.chat_photos (
  message_id uuid primary key references public.messages(id) on delete cascade,
  request_id uuid not null references public.help_requests(id) on delete cascade,
  data       text not null,
  created_at timestamptz not null default now()
);
alter table public.chat_photos enable row level security;
revoke all on public.chat_photos from anon, authenticated;

-- a plain message can't pretend to be a photo
create or replace function public.guard_message_photo_flag()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated','anon') then
    if tg_op = 'INSERT' then new.is_photo := false;
    elsif new.is_photo is distinct from old.is_photo then new.is_photo := old.is_photo; end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_message_photo_flag on public.messages;
create trigger trg_guard_message_photo_flag before insert or update on public.messages
  for each row execute function public.guard_message_photo_flag();

create or replace function public.send_chat_photo(p_request uuid, p_data text)
returns public.messages language plpgsql security definer set search_path = public as $$
declare r public.help_requests; me uuid := auth.uid(); other uuid; m public.messages;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into r from public.help_requests where id = p_request;
  if not found then raise exception 'This request no longer exists.'; end if;
  if me = r.requester_id then other := r.helper_id; elsif me = r.helper_id then other := r.requester_id;
  else raise exception 'Only the two people on this job can send photos.'; end if;
  if other is null or r.status <> 'accepted' then raise exception 'Photos can be sent while the job is active.'; end if;
  if public.is_blocked_pair(me, other) then raise exception 'You can''t message this person.'; end if;
  if p_data is null or p_data !~ '^data:image/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$' then raise exception 'That photo could not be read.'; end if;
  if length(p_data) > 600000 then raise exception 'That photo is too big.'; end if;
  if (select count(*) from public.chat_photos where request_id = p_request) >= 20 then raise exception 'That''s the most photos for one job.'; end if;
  insert into public.messages(request_id, sender_id, body, is_photo) values (p_request, me, '📷 Photo', true) returning * into m;
  insert into public.chat_photos(message_id, request_id, data) values (m.id, p_request, p_data);
  delete from public.chat_photos ph using public.help_requests h
   where h.id = ph.request_id and h.status in ('resolved','cancelled') and h.closed_at < now() - interval '30 days';
  return m;
end $$;
revoke all on function public.send_chat_photo(uuid, text) from public, anon;
grant execute on function public.send_chat_photo(uuid, text) to authenticated;

create or replace function public.get_chat_photo(p_message uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare out text; r public.help_requests;
begin
  if auth.uid() is null then return null; end if;
  select h.* into r from public.chat_photos ph join public.help_requests h on h.id = ph.request_id where ph.message_id = p_message;
  if not found then return null; end if;
  if not (auth.uid() = r.requester_id or auth.uid() = r.helper_id or public.rm_is_admin()) then return null; end if;
  select data into out from public.chat_photos where message_id = p_message;
  return out;
end $$;
revoke all on function public.get_chat_photo(uuid) from public, anon;
grant execute on function public.get_chat_photo(uuid) to authenticated;

select 'chat photos' as part,
       case when to_regclass('public.chat_photos') is not null
             and exists (select 1 from information_schema.columns where table_name = 'messages' and column_name = 'is_photo')
             and (select count(*) from pg_proc where proname in ('send_chat_photo','get_chat_photo')) = 2
            then 'ok' else 'MISSING' end as result;
