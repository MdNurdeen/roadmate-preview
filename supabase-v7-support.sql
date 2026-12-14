-- =====================================================================
-- RoadMate: Help section / Contact us (Dec 2026)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once. Needs the admin v2 file (rm_is_admin).
--
-- People send RoadMate a message from Help. It shows in the admin
-- panel's Support section; the admin replies there and the person sees
-- the reply in the app. Nobody reads the tables directly: each person
-- only ever gets their own conversations, admins get all of them.
-- =====================================================================

create table if not exists public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  topic       text not null,
  request_id  uuid references public.help_requests(id) on delete set null,
  status      text not null default 'open' check (status in ('open','answered','closed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists public.support_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets(id) on delete cascade,
  from_admin  boolean not null default false,
  body        text not null,
  created_at  timestamptz not null default now(),
  read_at     timestamptz
);
create index if not exists support_tickets_user on public.support_tickets(user_id, updated_at desc);
create index if not exists support_messages_ticket on public.support_messages(ticket_id, created_at);
alter table public.support_tickets enable row level security;
alter table public.support_messages enable row level security;
revoke all on public.support_tickets, public.support_messages from anon, authenticated;

-- ---------- for people using the app ----------
create or replace function public.support_send(p_topic text, p_body text, p_request uuid default null, p_ticket uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tk uuid := p_ticket; b text := btrim(coalesce(p_body, ''));
begin
  if me is null then raise exception 'not signed in'; end if;
  if length(b) < 2 then raise exception 'Write a little more so we can help.'; end if;
  if length(b) > 2000 then raise exception 'That message is too long.'; end if;
  if (select count(*) from public.support_messages m join public.support_tickets t on t.id = m.ticket_id
       where t.user_id = me and not m.from_admin and m.created_at > now() - interval '1 day') >= 20 then
    raise exception 'You''ve sent a lot of messages today. We''ll get back to you soon.';
  end if;
  if tk is null then
    if p_topic is null or p_topic not in ('account','job','payment','safety','app','other') then raise exception 'Pick a topic.'; end if;
    -- only your own job can be attached
    if p_request is not null and not exists (select 1 from public.help_requests r where r.id = p_request and (r.requester_id = me or r.helper_id = me)) then
      p_request := null;
    end if;
    insert into public.support_tickets(user_id, topic, request_id) values (me, p_topic, p_request) returning id into tk;
  else
    if not exists (select 1 from public.support_tickets where id = tk and user_id = me) then raise exception 'That conversation isn''t yours.'; end if;
    update public.support_tickets set status = 'open', updated_at = now() where id = tk;
  end if;
  insert into public.support_messages(ticket_id, from_admin, body) values (tk, false, b);
  return tk;
end $$;
revoke all on function public.support_send(text, text, uuid, uuid) from public, anon;
grant execute on function public.support_send(text, text, uuid, uuid) to authenticated;

create or replace function public.my_support()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'topic', t.topic, 'status', t.status, 'created_at', t.created_at, 'updated_at', t.updated_at,
    'unread', (select count(*) from public.support_messages m where m.ticket_id = t.id and m.from_admin and m.read_at is null),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('from_admin', m.from_admin, 'body', m.body, 'at', m.created_at) order by m.created_at), '[]')
                   from public.support_messages m where m.ticket_id = t.id)
  ) order by t.updated_at desc), '[]')
  from public.support_tickets t where t.user_id = auth.uid();
$$;
revoke all on function public.my_support() from public, anon;
grant execute on function public.my_support() to authenticated;

create or replace function public.support_mark_read()
returns void language sql security definer set search_path = public as $$
  update public.support_messages m set read_at = now()
    from public.support_tickets t
   where t.id = m.ticket_id and t.user_id = auth.uid() and m.from_admin and m.read_at is null;
$$;
revoke all on function public.support_mark_read() from public, anon;
grant execute on function public.support_mark_read() to authenticated;

-- ---------- for admins ----------
create or replace function public.admin_support(p_status text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.rm_is_admin() then raise exception 'Admins only.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'topic', t.topic, 'status', t.status, 'created_at', t.created_at, 'updated_at', t.updated_at,
    'request_id', t.request_id, 'user_id', t.user_id, 'name', p.first_name, 'email', u.email,
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('from_admin', m.from_admin, 'body', m.body, 'at', m.created_at) order by m.created_at), '[]')
                   from public.support_messages m where m.ticket_id = t.id)
  ) order by (t.status = 'open') desc, t.updated_at desc), '[]') into out
  from public.support_tickets t left join public.profiles p on p.id = t.user_id left join auth.users u on u.id = t.user_id
  where p_status is null or p_status = '' or t.status = p_status;
  return out;
end $$;
revoke all on function public.admin_support(text) from public, anon;
grant execute on function public.admin_support(text) to authenticated;

create or replace function public.admin_support_reply(p_ticket uuid, p_body text, p_close boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare b text := btrim(coalesce(p_body, ''));
begin
  if not public.rm_is_admin() then raise exception 'Admins only.'; end if;
  if not exists (select 1 from public.support_tickets where id = p_ticket) then raise exception 'That conversation no longer exists.'; end if;
  if length(b) > 0 then
    if length(b) > 4000 then raise exception 'That reply is too long.'; end if;
    insert into public.support_messages(ticket_id, from_admin, body) values (p_ticket, true, b);
  end if;
  update public.support_tickets set status = case when coalesce(p_close, false) then 'closed' when length(b) > 0 then 'answered' else status end,
         updated_at = now() where id = p_ticket;
end $$;
revoke all on function public.admin_support_reply(uuid, text, boolean) from public, anon;
grant execute on function public.admin_support_reply(uuid, text, boolean) to authenticated;

select 'support' as part,
       case when to_regclass('public.support_tickets') is not null and to_regclass('public.support_messages') is not null
             and (select count(*) from pg_proc where proname in ('support_send','my_support','support_mark_read','admin_support','admin_support_reply')) = 5
            then 'ok' else 'MISSING' end as result;
