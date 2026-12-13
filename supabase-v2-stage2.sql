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
--   Part D. One counter-offer per helper (counter_offers + 2 functions)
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
  if c.status <> 'pending' then raise exception 'This counter-offer was already answered.'; end if;
  if r.status <> 'open' then
    update public.counter_offers set status = 'expired', responded_at = now() where id = p_id returning * into c;
    return c;
  end if;
  if p_accept then
    update public.help_requests set offer_amount = c.amount where id = r.id;
    update public.counter_offers set status = 'accepted', responded_at = now() where id = p_id returning * into c;
    -- other pending counters on this request are no longer relevant
    update public.counter_offers set status = 'expired', responded_at = now()
     where request_id = r.id and id <> p_id and status = 'pending';
  else
    update public.counter_offers set status = 'declined', responded_at = now() where id = p_id returning * into c;
  end if;
  return c;
end $$;
revoke all on function public.respond_counter_offer(uuid, boolean) from public, anon;
grant execute on function public.respond_counter_offer(uuid, boolean) to authenticated;

-- Helper can take back a counter-offer that hasn't been answered.
create or replace function public.withdraw_counter_offer(p_id uuid)
returns public.counter_offers
language plpgsql security definer set search_path = public as $$
declare c public.counter_offers;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update public.counter_offers set status = 'withdrawn', responded_at = now()
   where id = p_id and helper_id = auth.uid() and status = 'pending'
   returning * into c;
  if not found then raise exception 'This counter-offer can no longer be withdrawn.'; end if;
  return c;
end $$;
revoke all on function public.withdraw_counter_offer(uuid) from public, anon;
grant execute on function public.withdraw_counter_offer(uuid) to authenticated;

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
  from pg_proc where proname in ('mark_arrived','send_counter_offer','respond_counter_offer','withdraw_counter_offer');
