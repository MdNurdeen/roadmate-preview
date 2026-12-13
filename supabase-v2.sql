-- =====================================================================
-- RoadMate new app: database additions for Stages 2 and 3 (Dec 2026)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
--
-- ADDITIONS ONLY. Nothing existing is deleted, and the old live app
-- keeps working. Safe to run more than once.
--
--   Part A. Security fix from the review (was supabase-r53-lock-direct-edits.sql)
--   Part B. Helper profile: is_helper, help types, gear, free help
--   Part C. "I've arrived" step (arrived_at + mark_arrived)
--   Part D. One counter-offer per helper (counter_offers + 3 functions)
--   Part E. Done needs both sides to confirm
--   Part F. Rating details: compliments, reasons, private notes, badges
--   Part G. Reports, warnings and automatic pausing
--   Part H. Admin page (serious cases only)
--   Part I. Waitlist for people outside the launch area
--
-- After running: make yourself admin (Part H, last step).
-- =====================================================================

-- ---------------------------------------------------------------------
-- Part A. Security fix
-- ---------------------------------------------------------------------
-- ---------- 1. profiles: rating and helps_given only via RPCs ----------
create or replace function public.guard_profile_reputation()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.rating is distinct from old.rating
          or new.helps_given is distinct from old.helps_given) then
    raise exception 'Rating and helps given are updated by RoadMate only.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile_reputation on public.profiles;
create trigger trg_guard_profile_reputation
  before update of rating, helps_given on public.profiles
  for each row execute function public.guard_profile_reputation();

-- New profile rows from the app cannot start with made-up helps.
-- (rating is left to its column default: the app never sends one.)
create or replace function public.guard_profile_reputation_insert()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.helps_given := 0;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile_reputation_insert on public.profiles;
create trigger trg_guard_profile_reputation_insert
  before insert on public.profiles
  for each row execute function public.guard_profile_reputation_insert();

-- ---------- 2. help_requests: direct edits limited to what the app does ----------
-- The app itself directly updates only:
--   * offer_amount, by the requester, while the request is open
--     (matched price changes already go through the r49/r50 RPCs);
--   * status -> resolved / cancelled, by either participant
--     (close fallback when the close RPC is unavailable).
-- Everything else (locations, note, help type, who is matched, times)
-- must go through RPCs.
create or replace function public.guard_help_request_direct_edit()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;  -- RPCs (security definer), triggers, service role
  end if;

  if new.id            is distinct from old.id
  or new.requester_id  is distinct from old.requester_id
  or new.helper_id     is distinct from old.helper_id
  or new.exact_lat     is distinct from old.exact_lat
  or new.exact_lng     is distinct from old.exact_lng
  or new.note          is distinct from old.note
  or new.help_type     is distinct from old.help_type
  or new.created_at    is distinct from old.created_at
  or new.accepted_at   is distinct from old.accepted_at
  or new.reopened_at   is distinct from old.reopened_at
  or to_jsonb(new) -> 'arrived_at' is distinct from to_jsonb(old) -> 'arrived_at' then
    raise exception 'This change has to go through RoadMate.';
  end if;

  if new.offer_amount is distinct from old.offer_amount
     and (old.requester_id is distinct from auth.uid() or old.status <> 'open') then
    raise exception 'Only the requester can change the offer while searching.';
  end if;

  if new.status is distinct from old.status
     and not (old.status in ('open', 'accepted')
              and new.status in ('resolved', 'cancelled')) then
    raise exception 'This change has to go through RoadMate.';
  end if;

  return new;
end $$;
drop trigger if exists trg_guard_help_request_direct_edit on public.help_requests;
create trigger trg_guard_help_request_direct_edit
  before update on public.help_requests
  for each row execute function public.guard_help_request_direct_edit();


-- ---------------------------------------------------------------------
-- Part B. Helper profile
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists is_helper boolean not null default false;
alter table public.profiles add column if not exists help_types text[] not null default '{}';
alter table public.profiles add column if not exists gear text[] not null default '{}';
alter table public.profiles add column if not exists free_help boolean not null default false;
alter table public.profiles add column if not exists helper_confirmed_at timestamptz;

-- ---------------------------------------------------------------------
-- Part C. "I've arrived"
-- ---------------------------------------------------------------------
alter table public.help_requests add column if not exists arrived_at timestamptz;

create or replace function public.mark_arrived(p_request uuid)
returns public.help_requests
language plpgsql security definer set search_path = public as $$
declare r public.help_requests;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into r from public.help_requests where id = p_request for update;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.helper_id is distinct from auth.uid() then
    raise exception 'Only the matched helper can mark arrival.';
  end if;
  if r.status <> 'accepted' then raise exception 'This request is not active.'; end if;
  update public.help_requests set arrived_at = coalesce(arrived_at, now())
   where id = p_request returning * into r;
  return r;
end $$;
revoke all on function public.mark_arrived(uuid) from public, anon;
grant execute on function public.mark_arrived(uuid) to authenticated;

-- A helper who cancels must not leave a stale "arrived" time behind.
create or replace function public.clear_arrived_on_reopen()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'open' and old.status = 'accepted' then
    new.arrived_at := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_clear_arrived_on_reopen on public.help_requests;
create trigger trg_clear_arrived_on_reopen
  before update of status on public.help_requests
  for each row execute function public.clear_arrived_on_reopen();

-- ---------------------------------------------------------------------
-- Part D. One counter-offer per helper per request
-- ---------------------------------------------------------------------
create table if not exists public.counter_offers (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.help_requests(id) on delete cascade,
  helper_id uuid not null references auth.users(id) on delete cascade,
  amount numeric(8,2) not null check (amount >= 1 and amount <= 1000),
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','withdrawn','expired')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (request_id, helper_id)
);
alter table public.counter_offers enable row level security;
revoke all on public.counter_offers from anon;
grant select on public.counter_offers to authenticated;

drop policy if exists counter_offers_read on public.counter_offers;
create policy counter_offers_read on public.counter_offers
  for select to authenticated
  using (helper_id = auth.uid()
         or exists (select 1 from public.help_requests h
                    where h.id = request_id and h.requester_id = auth.uid()));
-- No insert/update/delete policies: changes only go through the functions below.

-- Helper sends their one counter-offer on an open request.
create or replace function public.send_counter_offer(p_request uuid, p_amount numeric)
returns public.counter_offers
language plpgsql security definer set search_path = public as $$
declare r public.help_requests; c public.counter_offers;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if p_amount is null or p_amount < 1 or p_amount > 1000 then
    raise exception 'Enter a price between $1 and $1000.';
  end if;
  select * into r from public.help_requests where id = p_request;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.requester_id = auth.uid() then raise exception 'You cannot counter your own request.'; end if;
  if r.status <> 'open' then raise exception 'This request was already taken or closed.'; end if;
  if round(p_amount, 2) = round(coalesce(r.offer_amount, 0), 2) then
    raise exception 'That is the same as the offer. Just accept it.';
  end if;
  if exists (select 1 from public.counter_offers where request_id = p_request and helper_id = auth.uid()) then
    raise exception 'You already sent a counter-offer for this request.';
  end if;
  insert into public.counter_offers (request_id, helper_id, amount)
  values (p_request, auth.uid(), round(p_amount, 2)) returning * into c;
  return c;
end $$;
revoke all on function public.send_counter_offer(uuid, numeric) from public, anon;
grant execute on function public.send_counter_offer(uuid, numeric) to authenticated;

-- Requester accepts or declines a counter-offer. Accepting sets the
-- request's offer to that amount; the helper's app then accepts the
-- request through the normal accept_help_request function.
create or replace function public.respond_counter_offer(p_id uuid, p_accept boolean)
returns public.counter_offers
language plpgsql security definer set search_path = public as $$
declare c public.counter_offers; r public.help_requests;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into c from public.counter_offers where id = p_id for update;
  if not found then raise exception 'This counter-offer no longer exists.'; end if;
  select * into r from public.help_requests where id = c.request_id for update;
  if r.requester_id is distinct from auth.uid() then
    raise exception 'Only the person who asked for help can answer this.';
  end if;
  -- a declined offer stays on the list, so the requester can still change their mind and accept it
  if not (c.status = 'pending' or (p_accept and c.status = 'declined')) then
    raise exception 'This counter-offer was already answered.';
  end if;
  if r.status <> 'open' then
    update public.counter_offers set status = 'expired', responded_at = now() where id = p_id returning * into c;
    return c;
  end if;
  if p_accept then
    update public.help_requests set offer_amount = c.amount where id = r.id;
    update public.counter_offers set status = 'accepted', responded_at = now() where id = p_id returning * into c;
    -- other pending counters on this request are no longer relevant
    update public.counter_offers set status = 'expired', responded_at = now()
     where request_id = r.id and id <> p_id and status in ('pending','declined');
  else
    update public.counter_offers set status = 'declined', responded_at = now() where id = p_id returning * into c;
  end if;
  return c;
end $$;
revoke all on function public.respond_counter_offer(uuid, boolean) from public, anon;
grant execute on function public.respond_counter_offer(uuid, boolean) to authenticated;

-- Helper can take back a counter-offer (pending or declined), or pass on an accepted price before taking the job.
create or replace function public.withdraw_counter_offer(p_id uuid)
returns public.counter_offers
language plpgsql security definer set search_path = public as $$
declare c public.counter_offers;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  -- an accepted price can also be passed on (the helper decides after the requester agrees),
  -- as long as the helper hasn't taken the job yet
  update public.counter_offers set status = 'withdrawn', responded_at = now()
   where id = p_id and helper_id = auth.uid()
     and (status in ('pending','declined')
          or (status = 'accepted' and exists (select 1 from public.help_requests h where h.id = request_id and h.status = 'open')))
   returning * into c;
  if not found then raise exception 'This counter-offer can no longer be withdrawn.'; end if;
  return c;
end $$;
revoke all on function public.withdraw_counter_offer(uuid) from public, anon;
grant execute on function public.withdraw_counter_offer(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Part E. Done needs both sides to confirm
-- ---------------------------------------------------------------------
-- Each side taps "It's done". The request becomes resolved when both
-- have confirmed. If the other person never answers, the same person
-- can confirm again after 30 minutes and the request closes.
alter table public.help_requests add column if not exists done_by_requester_at timestamptz;
alter table public.help_requests add column if not exists done_by_helper_at timestamptz;

create or replace function public.clear_arrived_on_reopen()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status = 'open' and old.status = 'accepted' then
    new.arrived_at := null;
    new.done_by_requester_at := null;
    new.done_by_helper_at := null;
  end if;
  return new;
end $$;

-- The done times can only be set through confirm_done.
create or replace function public.guard_done_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon')
     and (new.done_by_requester_at is distinct from old.done_by_requester_at
          or new.done_by_helper_at is distinct from old.done_by_helper_at) then
    raise exception 'This change has to go through RoadMate.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_done_columns on public.help_requests;
create trigger trg_guard_done_columns
  before update on public.help_requests
  for each row execute function public.guard_done_columns();

create or replace function public.confirm_done(p_request uuid)
returns public.help_requests
language plpgsql security definer set search_path = public as $$
declare r public.help_requests; me uuid := auth.uid(); mine timestamptz;
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into r from public.help_requests where id = p_request for update;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.status = 'resolved' then return r; end if;
  if r.status <> 'accepted' then raise exception 'This request is not active.'; end if;
  if me = r.requester_id then
    mine := r.done_by_requester_at;
    update public.help_requests set done_by_requester_at = coalesce(done_by_requester_at, now())
     where id = p_request returning * into r;
  elsif me = r.helper_id then
    mine := r.done_by_helper_at;
    update public.help_requests set done_by_helper_at = coalesce(done_by_helper_at, now())
     where id = p_request returning * into r;
  else
    raise exception 'Only the two people on this request can confirm it.';
  end if;
  if (r.done_by_requester_at is not null and r.done_by_helper_at is not null)
     or (mine is not null and mine < now() - interval '30 minutes') then
    -- the existing close function keeps helps_given and history right
    perform public.close_help_request(p_request, 'resolved');
    select * into r from public.help_requests where id = p_request;
  end if;
  return r;
end $$;
revoke all on function public.confirm_done(uuid) from public, anon;
grant execute on function public.confirm_done(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Part F. Rating details, compliments, badges
-- ---------------------------------------------------------------------
-- Stars still go through the existing submit_rating. The details below
-- are stored next to them. A written note is readable only by the
-- person rated (and the person who wrote it).
create table if not exists public.rating_details (
  request_id uuid not null references public.help_requests(id) on delete cascade,
  rater_id uuid not null references auth.users(id) on delete cascade,
  ratee_id uuid not null references auth.users(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  compliments text[] not null default '{}',
  reason text,
  note text check (note is null or length(note) <= 300),
  created_at timestamptz not null default now(),
  primary key (request_id, rater_id)
);
create index if not exists rating_details_ratee on public.rating_details (ratee_id, created_at desc);
alter table public.rating_details enable row level security;
revoke all on public.rating_details from anon;
grant select on public.rating_details to authenticated;
drop policy if exists rating_details_read on public.rating_details;
create policy rating_details_read on public.rating_details
  for select to authenticated using (rater_id = auth.uid() or ratee_id = auth.uid());

-- account standing, set only by RoadMate (Parts F, G, H)
alter table public.profiles add column if not exists account_status text not null default 'active';
alter table public.profiles add column if not exists status_reason text;
alter table public.profiles add column if not exists status_at timestamptz;
alter table public.profiles add column if not exists reviewed_at timestamptz;  -- last admin review
do $$ begin
  alter table public.profiles add constraint profiles_account_status_check
    check (account_status in ('active','warned','paused','banned'));
exception when duplicate_object then null; end $$;

create or replace function public.guard_profile_status()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.account_status := 'active'; new.status_reason := null; new.status_at := null; new.reviewed_at := null;
    elsif new.account_status is distinct from old.account_status
       or new.status_reason is distinct from old.status_reason
       or new.status_at is distinct from old.status_at
       or new.reviewed_at is distinct from old.reviewed_at then
      raise exception 'Account standing is set by RoadMate only.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_profile_status on public.profiles;
create trigger trg_guard_profile_status
  before insert or update on public.profiles
  for each row execute function public.guard_profile_status();

-- internal: warn, then pause, when the same problem keeps coming up
create or replace function public.rm_check_standing(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare st text; since timestamptz; worst int; reporters int;
begin
  -- only what happened since the last admin review counts
  select account_status, coalesce(reviewed_at, '-infinity') into st, since from public.profiles where id = p_user;
  if st is null or st in ('paused','banned') then return; end if;
  -- the same low-rating reason from different people in 60 days
  select coalesce(max(n), 0) into worst from (
    select count(distinct rater_id) n from public.rating_details
     where ratee_id = p_user and stars <= 3 and reason is not null
       and created_at > now() - interval '60 days' and created_at > since
     group by reason) x;
  -- reports from different people in 90 days
  select count(distinct reporter_id) into reporters from public.user_reports
   where reported_id = p_user and created_at > now() - interval '90 days' and created_at > since;
  if reporters >= 3 or worst >= 3 then
    update public.profiles set account_status = 'paused', status_at = now(),
      status_reason = case when reporters >= 3 then 'Reported by 3 different people'
                           else 'The same problem was raised by 3 different people' end
     where id = p_user;
  elsif worst = 2 and st = 'active' then
    update public.profiles set account_status = 'warned', status_at = now(),
      status_reason = 'The same problem was raised by 2 different people'
     where id = p_user;
  end if;
end $$;
revoke all on function public.rm_check_standing(uuid) from public, anon, authenticated;

create or replace function public.save_rating_details(
  p_request uuid, p_stars int, p_compliments text[], p_reason text, p_note text)
returns public.rating_details
language plpgsql security definer set search_path = public as $$
declare r public.help_requests; me uuid := auth.uid(); other uuid; d public.rating_details;
  ok_compliments text[]; ok_reasons text[]; c text[];
begin
  if me is null then raise exception 'not signed in'; end if;
  select * into r from public.help_requests where id = p_request;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.status <> 'resolved' then raise exception 'You can rate once the help is done.'; end if;
  if me = r.requester_id then other := r.helper_id;
  elsif me = r.helper_id then other := r.requester_id;
  else raise exception 'Only the two people on this request can rate it.'; end if;
  if other is null then raise exception 'There is no one to rate.'; end if;
  -- the reasons depend on who is being rated
  if me = r.requester_id then   -- rating the helper
    ok_compliments := array['Arrived fast','Friendly','Knew what to do','Fair price'];
    ok_reasons := array['Late','Rude','Asked for more than agreed','Didn''t know what to do','Felt unsafe'];
  else                          -- rating the person who asked for help
    ok_compliments := array['Friendly','Clear directions','Paid as agreed'];
    ok_reasons := array['Rude','Didn''t pay as agreed','Wasn''t there','Wrong details','Felt unsafe'];
  end if;
  if p_stars is null or p_stars < 1 or p_stars > 5 then raise exception 'Choose 1 to 5 stars.'; end if;
  if p_stars <= 3 and (p_reason is null or not (p_reason = any(ok_reasons))) then
    raise exception 'Please choose what went wrong.';
  end if;
  select coalesce(array_agg(distinct x), '{}') into c
    from unnest(coalesce(p_compliments, '{}')) x where x = any(ok_compliments);
  insert into public.rating_details (request_id, rater_id, ratee_id, stars, compliments, reason, note)
  values (p_request, me, other, p_stars,
          case when p_stars >= 4 then c else '{}' end,
          case when p_stars <= 3 then p_reason end,
          nullif(left(btrim(coalesce(p_note, '')), 300), ''))
  on conflict (request_id, rater_id) do nothing
  returning * into d;
  if d.request_id is null then
    select * into d from public.rating_details where request_id = p_request and rater_id = me;
  end if;
  perform public.rm_check_standing(other);
  return d;
end $$;
revoke all on function public.save_rating_details(uuid, int, text[], text, text) from public, anon;
grant execute on function public.save_rating_details(uuid, int, text[], text, text) to authenticated;

-- What others see about a person: stars (after 3 ratings), top
-- compliments and badges. No notes, no reasons.
create or replace function public.get_reputation(p_user uuid)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n_details int; n_old int := 0; col text; avg_stars numeric; helps int; free_helps int;
  night int; winter int; top jsonb; p public.profiles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into p from public.profiles where id = p_user;
  if not found then return null; end if;
  select count(*), avg(stars) into n_details, avg_stars from public.rating_details where ratee_id = p_user;
  -- ratings from the old app, if its table can be read
  select column_name into col from information_schema.columns
   where table_schema = 'public' and table_name = 'ratings'
     and column_name in ('ratee_id','rated_id','rated_user','target_id','driver_id') limit 1;
  if col is not null then
    execute format('select count(*) from public.ratings where %I = $1', col) into n_old using p_user;
  end if;
  select count(*) filter (where true),
         count(*) filter (where coalesce(offer_amount, 0) <= 0),
         count(*) filter (where extract(hour from coalesce(accepted_at, created_at) at time zone 'America/Halifax') >= 22
                            or extract(hour from coalesce(accepted_at, created_at) at time zone 'America/Halifax') < 5),
         count(*) filter (where extract(month from coalesce(accepted_at, created_at) at time zone 'America/Halifax') in (12,1,2,3))
    into helps, free_helps, night, winter
    from public.help_requests where helper_id = p_user and status = 'resolved';
  select coalesce(jsonb_agg(jsonb_build_object('name', c, 'n', n) order by n desc), '[]') into top from (
    select c, count(*) n from public.rating_details, unnest(compliments) c
     where ratee_id = p_user group by c order by count(*) desc limit 3) t;
  return jsonb_build_object(
    'ratings', greatest(n_details, n_old),
    'stars', case when greatest(n_details, n_old) >= 3
                  then round(coalesce(nullif(p.rating, 0), avg_stars)::numeric, 1) end,
    'top_compliments', top,
    'helps', greatest(helps, coalesce(p.helps_given, 0)),
    'badges', to_jsonb(array_remove(array[
       case when p.verified then 'verified' end,
       case when greatest(helps, coalesce(p.helps_given, 0)) >= 1 then 'first_help' end,
       case when greatest(helps, coalesce(p.helps_given, 0)) >= 10 then 'ten_helps' end,
       case when night >= 1 then 'night_owl' end,
       case when winter >= 3 then 'winter_hero' end,
       case when free_helps >= 1 then 'good_samaritan' end], null)));
end $$;
revoke all on function public.get_reputation(uuid) from public, anon;
grant execute on function public.get_reputation(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- Part G. Reports
-- ---------------------------------------------------------------------
create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid references public.help_requests(id) on delete set null,
  reason text not null,
  note text check (note is null or length(note) <= 500),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists user_reports_reported on public.user_reports (reported_id, created_at desc);
create unique index if not exists user_reports_once
  on public.user_reports (reporter_id, reported_id, coalesce(request_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.user_reports enable row level security;
revoke all on public.user_reports from anon, authenticated;
-- no policies: reports are written by report_user and read only by admins

create or replace function public.report_user(p_reported uuid, p_request uuid, p_reason text, p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); r public.help_requests; ok_reasons text[];
begin
  if me is null then raise exception 'not signed in'; end if;
  if p_reported is null or p_reported = me then raise exception 'Choose someone to report.'; end if;
  if p_request is not null then
    select * into r from public.help_requests where id = p_request;
    if not found or not (me in (r.requester_id, r.helper_id) and p_reported in (r.requester_id, r.helper_id)) then
      raise exception 'You can only report someone from your own request.';
    end if;
  else
    -- without a request: the latest request you shared with them
    select * into r from public.help_requests
     where (requester_id = me and helper_id = p_reported) or (requester_id = p_reported and helper_id = me)
     order by created_at desc limit 1;
    if not found then raise exception 'You can only report someone you were matched with.'; end if;
  end if;
  -- the reasons depend on who did what
  if r.requester_id = me then   -- reporting the helper
    ok_reasons := array['Felt unsafe','Rude or abusive','Didn''t show up','Asked for more than agreed','Damaged my car','Other'];
  else                          -- reporting the person who asked for help
    ok_reasons := array['Felt unsafe','Rude or abusive','Didn''t pay as agreed','Fake request','Wasn''t there when I arrived','Other'];
  end if;
  if p_reason is null or not (p_reason = any(ok_reasons)) then raise exception 'Choose a reason.'; end if;
  if (select count(*) from public.user_reports where reporter_id = me and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many reports today. Please try again tomorrow.';
  end if;
  insert into public.user_reports (reporter_id, reported_id, request_id, reason, note)
  values (me, p_reported, p_request, p_reason, nullif(left(btrim(coalesce(p_note, '')), 500), ''))
  on conflict do nothing;
  perform public.rm_check_standing(p_reported);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.report_user(uuid, uuid, text, text) from public, anon;
grant execute on function public.report_user(uuid, uuid, text, text) to authenticated;

-- A paused or banned account cannot ask for help or accept a request.
create or replace function public.guard_account_standing()
returns trigger language plpgsql set search_path = public as $$
declare st text;
begin
  if tg_op = 'INSERT' then
    select account_status into st from public.profiles where id = new.requester_id;
    if st in ('paused','banned') then
      raise exception 'Your account is paused while RoadMate reviews reports.';
    end if;
  elsif new.helper_id is not null and new.helper_id is distinct from old.helper_id then
    select account_status into st from public.profiles where id = new.helper_id;
    if st in ('paused','banned') then
      raise exception 'Your account is paused while RoadMate reviews reports.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_account_standing on public.help_requests;
create trigger trg_guard_account_standing
  before insert or update of helper_id on public.help_requests
  for each row execute function public.guard_account_standing();

-- Let a person see their own standing (and why), nothing more.
create or replace function public.my_standing()
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('status', account_status, 'reason', status_reason, 'at', status_at)
    from public.profiles where id = auth.uid();
$$;
revoke all on function public.my_standing() from public, anon;
grant execute on function public.my_standing() to authenticated;

-- ---------------------------------------------------------------------
-- Part H. Admin page (admin.html)
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Serious cases only: paused accounts and "Felt unsafe" reports.
-- Nothing about payments is shown.
create or replace function public.admin_cases()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare out jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select coalesce(jsonb_agg(c order by (c->>'last_at') desc), '[]') into out from (
    select jsonb_build_object(
      'user_id', p.id, 'first_name', p.first_name, 'status', p.account_status,
      'status_reason', p.status_reason, 'status_at', p.status_at, 'joined', p.created_at,
      'helps', p.helps_given, 'rating', p.rating,
      'unsafe', (select count(*) from public.user_reports u where u.reported_id = p.id and u.reason = 'Felt unsafe')
              + (select count(*) from public.rating_details d where d.ratee_id = p.id and d.reason = 'Felt unsafe'),
      'reporters', (select count(distinct reporter_id) from public.user_reports u where u.reported_id = p.id),
      'reports', (select coalesce(jsonb_agg(jsonb_build_object('reason', u.reason, 'note', u.note, 'at', u.created_at,
                     'reviewed', u.reviewed_at is not null) order by u.created_at desc), '[]')
                    from public.user_reports u
                   where u.reported_id = p.id
                     and u.reason not in ('Didn''t pay as agreed','Asked for more than agreed')),
      'last_at', greatest(p.status_at,
                   (select max(created_at) from public.user_reports u where u.reported_id = p.id))) c
      from public.profiles p
     where p.account_status in ('paused','banned')
        or exists (select 1 from public.user_reports u
                    where u.reported_id = p.id and u.reason = 'Felt unsafe' and u.reviewed_at is null)
        or exists (select 1 from public.rating_details d
                    where d.ratee_id = p.id and d.reason = 'Felt unsafe'
                      and d.created_at > coalesce(p.status_at, '-infinity'))
  ) x;
  return out;
end $$;
revoke all on function public.admin_cases() from public, anon;
grant execute on function public.admin_cases() to authenticated;

create or replace function public.admin_set_status(p_user uuid, p_status text, p_note text)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  if p_status not in ('active','banned') then raise exception 'Choose unpause or ban.'; end if;
  update public.profiles set account_status = p_status, status_at = now(), reviewed_at = now(),
    status_reason = nullif(left(btrim(coalesce(p_note, '')), 200), '')
   where id = p_user;
  update public.user_reports set reviewed_at = now() where reported_id = p_user and reviewed_at is null;
  if p_status = 'banned' then
    update public.alert_shifts set active = false where driver_id = p_user;
    update public.presence set available = false where driver_id = p_user;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.admin_set_status(uuid, text, text) from public, anon;
grant execute on function public.admin_set_status(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Part I. Waitlist
-- ---------------------------------------------------------------------
create table if not exists public.waitlist (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  area_lat numeric(5,1),
  area_lng numeric(5,1),
  created_at timestamptz not null default now()
);
alter table public.waitlist enable row level security;
revoke all on public.waitlist from anon;
grant select, insert, delete on public.waitlist to authenticated;
drop policy if exists waitlist_own on public.waitlist;
create policy waitlist_own on public.waitlist
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Make yourself admin: replace the email below with yours, then run
-- just these two lines.
--
--   insert into public.admins (user_id)
--   select id from auth.users where email = 'YOUR-EMAIL-HERE' on conflict do nothing;
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- Check: each line below should say "ok".
-- ---------------------------------------------------------------------
select 'security triggers' as part, case when count(*) = 3 then 'ok' else 'MISSING' end as result
  from information_schema.triggers
 where trigger_name in ('trg_guard_profile_reputation','trg_guard_profile_reputation_insert','trg_guard_help_request_direct_edit')
union all
select 'helper columns', case when count(*) = 5 then 'ok' else 'MISSING' end
  from information_schema.columns
 where table_schema = 'public' and table_name = 'profiles'
   and column_name in ('is_helper','help_types','gear','free_help','helper_confirmed_at')
union all
select 'arrived + counters', case when count(*) = 4 then 'ok' else 'MISSING' end
  from pg_proc where proname in ('mark_arrived','send_counter_offer','respond_counter_offer','withdraw_counter_offer')
union all
select 'done, ratings, reports, admin', case when count(*) = 8 then 'ok' else 'MISSING' end
  from pg_proc where proname in ('confirm_done','save_rating_details','get_reputation','report_user',
                                 'my_standing','is_admin','admin_cases','admin_set_status')
union all
select 'new tables', case when count(*) = 5 then 'ok' else 'MISSING' end
  from information_schema.tables
 where table_schema = 'public' and table_name in ('counter_offers','rating_details','user_reports','admins','waitlist');
