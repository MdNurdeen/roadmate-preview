-- =====================================================================
-- RoadMate: fix "Your week" ratings + attach a job to any Help message
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once.
--
--   * my_week(): this week's ratings now come from all ratings (stars),
--     not only the ones that had compliments; also returns the overall
--     rating shown on the profile.
--   * Help: each message can carry one of the sender's own jobs, in the
--     first message or in a reply.
-- =====================================================================

create or replace function public.my_week()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); out jsonb;
begin
  if me is null then raise exception 'not signed in'; end if;
  with r as (
    select * from public.help_requests
     where helper_id = me and status = 'resolved' and coalesce(closed_at, accepted_at) > now() - interval '7 days'),
  prev as (
    select count(*) n from public.help_requests
     where helper_id = me and status = 'resolved'
       and coalesce(closed_at, accepted_at) between now() - interval '14 days' and now() - interval '7 days'),
  g as (select stars from public.ratings where ratee_id = me and created_at > now() - interval '7 days'),
  c as (select d.compliments from public.rating_details d where d.ratee_id = me and d.created_at > now() - interval '7 days')
  select jsonb_build_object(
    'helps', (select count(*) from r),
    'earned', (select coalesce(sum(offer_amount), 0) from r where offer_amount > 0),
    'free', (select count(*) from r where coalesce(offer_amount, 0) <= 0),
    'prev_helps', (select n from prev),
    'ratings', (select count(*) from g),
    'avg_stars', (select round(avg(stars)::numeric, 1) from g),
    'overall', (select rating from public.profiles where id = me),
    'helps_total', (select count(*) from public.help_requests where helper_id = me and status = 'resolved'),
    'top_compliment', (select x from c, unnest(c.compliments) x group by x order by count(*) desc limit 1)
  ) into out;
  return out;
end $$;
revoke all on function public.my_week() from public, anon;
grant execute on function public.my_week() to authenticated;

alter table public.support_messages add column if not exists request_id uuid references public.help_requests(id) on delete set null;

create or replace function public.support_send(p_topic text, p_body text, p_request uuid default null, p_ticket uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tk uuid := p_ticket; b text := btrim(coalesce(p_body, '')); rq uuid := p_request;
begin
  if me is null then raise exception 'not signed in'; end if;
  if length(b) < 2 then raise exception 'Write a little more so we can help.'; end if;
  if length(b) > 2000 then raise exception 'That message is too long.'; end if;
  if (select count(*) from public.support_messages m join public.support_tickets t on t.id = m.ticket_id
       where t.user_id = me and not m.from_admin and m.created_at > now() - interval '1 day') >= 20 then
    raise exception 'You''ve sent a lot of messages today. We''ll get back to you soon.';
  end if;
  -- only your own job can be attached
  if rq is not null and not exists (select 1 from public.help_requests r where r.id = rq and (r.requester_id = me or r.helper_id = me)) then
    rq := null;
  end if;
  if tk is null then
    if p_topic is null or p_topic not in ('account','job','payment','safety','app','other') then raise exception 'Pick a topic.'; end if;
    insert into public.support_tickets(user_id, topic, request_id) values (me, p_topic, rq) returning id into tk;
  else
    if not exists (select 1 from public.support_tickets where id = tk and user_id = me) then raise exception 'That conversation isn''t yours.'; end if;
    update public.support_tickets set status = 'open', updated_at = now(), request_id = coalesce(request_id, rq) where id = tk;
  end if;
  insert into public.support_messages(ticket_id, from_admin, body, request_id) values (tk, false, b, rq);
  return tk;
end $$;
revoke all on function public.support_send(text, text, uuid, uuid) from public, anon;
grant execute on function public.support_send(text, text, uuid, uuid) to authenticated;

-- message lists now say which job a message is about
create or replace function public.my_support()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'topic', t.topic, 'status', t.status, 'created_at', t.created_at, 'updated_at', t.updated_at,
    'unread', (select count(*) from public.support_messages m where m.ticket_id = t.id and m.from_admin and m.read_at is null),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('from_admin', m.from_admin, 'body', m.body, 'at', m.created_at,
                   'job', case when r.id is null then null else jsonb_build_object('id', r.id, 'type', r.help_type, 'at', r.created_at) end) order by m.created_at), '[]')
                   from public.support_messages m left join public.help_requests r on r.id = m.request_id where m.ticket_id = t.id)
  ) order by t.updated_at desc), '[]')
  from public.support_tickets t where t.user_id = auth.uid();
$$;

create or replace function public.admin_support(p_status text default null)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.rm_is_admin() then raise exception 'Admins only.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', t.id, 'topic', t.topic, 'status', t.status, 'created_at', t.created_at, 'updated_at', t.updated_at,
    'request_id', t.request_id, 'user_id', t.user_id, 'name', p.first_name, 'email', u.email,
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('from_admin', m.from_admin, 'body', m.body, 'at', m.created_at,
                   'job', case when r.id is null then null else jsonb_build_object('id', r.id, 'type', r.help_type, 'at', r.created_at) end) order by m.created_at), '[]')
                   from public.support_messages m left join public.help_requests r on r.id = m.request_id where m.ticket_id = t.id)
  ) order by (t.status = 'open') desc, t.updated_at desc), '[]') into out
  from public.support_tickets t left join public.profiles p on p.id = t.user_id left join auth.users u on u.id = t.user_id
  where p_status is null or p_status = '' or t.status = p_status;
  return out;
end $$;

select 'week + help' as part,
       case when pg_get_functiondef('public.my_week'::regproc) like '%public.ratings%'
             and exists (select 1 from information_schema.columns where table_name = 'support_messages' and column_name = 'request_id')
            then 'ok' else 'MISSING' end as result;
