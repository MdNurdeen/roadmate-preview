-- =====================================================================
-- RoadMate: helpers' weekly summary + storm alerts (Dec 2026)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once.
--
--   * my_week(): a helper's last 7 days (helps, agreed total, ratings)
--     for the "Your week" card in the app.
--   * A schedule (pg_cron) wakes the helper-nudges Edge Function every
--     3 hours. The function checks the Halifax forecast and pushes a
--     storm heads-up to helpers, and on Monday mornings sends each
--     helper who helped someone that week a short summary.
--   * The schedule proves itself to the function with a random secret
--     kept in push_config (no app user can read that table).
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
  g as (
    select d.stars, d.compliments from public.rating_details d
     where d.ratee_id = me and d.created_at > now() - interval '7 days')
  select jsonb_build_object(
    'helps', (select count(*) from r),
    'earned', (select coalesce(sum(offer_amount), 0) from r where offer_amount > 0),
    'free', (select count(*) from r where coalesce(offer_amount, 0) <= 0),
    'prev_helps', (select n from prev),
    'ratings', (select count(*) from g),
    'avg_stars', (select round(avg(stars)::numeric, 1) from g),
    'top_compliment', (select c from g, unnest(g.compliments) c group by c order by count(*) desc limit 1)
  ) into out;
  return out;
end $$;
revoke all on function public.my_week() from public, anon;
grant execute on function public.my_week() to authenticated;

-- the schedule's secret, made once
insert into public.push_config(key, value)
values ('nudge_secret', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (key) do nothing;

-- scheduler + web requests from the database
create extension if not exists pg_net;
create extension if not exists pg_cron;

select cron.unschedule(jobid) from cron.job where jobname = 'roadmate-helper-nudges';
select cron.schedule('roadmate-helper-nudges', '7 */3 * * *', $job$
  select net.http_post(
    url := 'https://wyljntcvemegfogokwbi.supabase.co/functions/v1/helper-nudges',
    headers := jsonb_build_object('Content-Type', 'application/json',
                 'apikey', 'sb_publishable_BCrY1y03auKd904Gxz9KdA_S2xg8pc4',
                 'x-nudge-secret', (select value from public.push_config where key = 'nudge_secret')),
    body := jsonb_build_object('action', 'tick'),
    timeout_milliseconds := 20000);
$job$);

select 'helper nudges' as part,
       case when exists (select 1 from cron.job where jobname = 'roadmate-helper-nudges')
             and exists (select 1 from public.push_config where key = 'nudge_secret')
             and exists (select 1 from pg_proc where proname = 'my_week')
            then 'ok' else 'MISSING' end as result;
