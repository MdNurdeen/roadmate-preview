-- =====================================================================
-- RoadMate: change a rating for 3 days after the help (Dec 2026)
-- SAFE TO RUN NOW. The live app keeps working exactly as before.
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Needs supabase-v2.sql. Safe to run more than once.
--
-- The person who gave a rating can change it (stars, compliments or
-- what went wrong, private note) until 3 days after the job finished.
-- The other person's average is worked out again from all their
-- ratings. Nobody else can change it, and it can't be changed later.
--
-- The stars live in the existing "ratings" table from the first app.
-- This file finds that table's columns by itself. The check at the end
-- says "ok" when it found them; if it says "NOT RECOGNISED", send that
-- line to Claude and nothing has been changed for anyone.
-- =====================================================================

-- Which columns of public.ratings hold the request, the rater, the
-- person rated and the stars. Internal: nobody can call it directly.
create or replace function public.rm_ratings_cols(
  out c_req text, out c_rater text, out c_ratee text, out c_stars text)
language plpgsql stable security definer set search_path = public as $$
declare pick text[];
begin
  select array_agg(column_name::text) into pick
    from information_schema.columns where table_schema = 'public' and table_name = 'ratings';
  if pick is null then return; end if;
  select x into c_req   from unnest(array['request_id','help_request_id','req_id']) x where x = any(pick) limit 1;
  select x into c_rater from unnest(array['rater_id','from_id','from_user','from_user_id','rated_by','reviewer_id','author_id','by_id','user_id']) x where x = any(pick) limit 1;
  select x into c_ratee from unnest(array['ratee_id','rated_id','rated_user','rated_user_id','to_id','to_user','to_user_id','target_id','driver_id']) x where x = any(pick) limit 1;
  select x into c_stars from unnest(array['stars','rating','score','value']) x where x = any(pick) limit 1;
end $$;
revoke all on function public.rm_ratings_cols() from public, anon, authenticated;

create or replace function public.change_rating(
  p_request uuid, p_stars int, p_compliments text[], p_reason text, p_note text)
returns public.rating_details
language plpgsql security definer set search_path = public as $$
declare r public.help_requests; me uuid := auth.uid(); other uuid; d public.rating_details;
  c record; n int; ended timestamptz;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into r from public.help_requests where id = p_request;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.status <> 'resolved' then raise exception 'You can rate once the help is done.'; end if;
  if me = r.requester_id then other := r.helper_id;
  elsif me = r.helper_id then other := r.requester_id;
  else raise exception 'Only the two people on this request can rate it.'; end if;
  if other is null then raise exception 'There is no one to rate.'; end if;
  ended := coalesce(r.closed_at, greatest(r.done_by_requester_at, r.done_by_helper_at), r.accepted_at, r.created_at);
  if ended < now() - interval '3 days' then
    raise exception 'Ratings can only be changed for 3 days after the help.';
  end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'Choose 1 to 5 stars.'; end if;

  select * into c from public.rm_ratings_cols();
  if c.c_req is null or c.c_rater is null or c.c_stars is null then
    raise exception 'Changing ratings is not set up yet.';
  end if;
  execute format('update public.ratings set %I = $1 where %I = $2 and %I = $3', c.c_stars, c.c_req, c.c_rater)
    using p_stars, p_request, me;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'You haven''t rated this request yet.'; end if;

  -- details: replace yours (save_rating_details checks the reasons and compliments)
  delete from public.rating_details where request_id = p_request and rater_id = me;
  d := public.save_rating_details(p_request, p_stars, p_compliments, p_reason, p_note);

  -- their average, from all of their ratings
  if c.c_ratee is not null then
    execute format('update public.profiles set rating = (select round(avg(%I)::numeric, 2) from public.ratings where %I = $1) where id = $1',
                   c.c_stars, c.c_ratee) using other;
  end if;
  return d;
end $$;
revoke all on function public.change_rating(uuid, int, text[], text, text) from public, anon;
grant execute on function public.change_rating(uuid, int, text[], text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Check: should say "ok".
-- ---------------------------------------------------------------------
select 'ratings table' as part,
       case when c_req is not null and c_rater is not null and c_ratee is not null and c_stars is not null
            then 'ok' else 'NOT RECOGNISED' end as result,
       format('request=%s rater=%s rated=%s stars=%s', c_req, c_rater, c_ratee, c_stars) as found
  from public.rm_ratings_cols();
