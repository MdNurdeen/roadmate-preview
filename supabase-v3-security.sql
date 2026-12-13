-- =====================================================================
-- RoadMate security fixes, part 1 of 2 (Dec 2026)
-- SAFE TO RUN NOW. The live app keeps working exactly as before.
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Needs supabase-v2.sql (already run). Safe to run more than once.
--
--   1. Counter-offer hold: when the requester agrees to a helper's
--      price, only that helper can take the job for 3 minutes. If they
--      pass, the price goes back to what it was.
--   2. Direct edits: nobody can mark a matched job finished, or change
--      who cancelled and why, by editing the database directly.
--   3. Two small functions the new app uses:
--        my_profile()          your own profile, all of it
--        accept_lower_price()  the helper agrees to a lower price
--
-- Part 2 (supabase-v3-golive.sql) is run on the day the new app
-- replaces the live one.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Counter-offer hold
-- ---------------------------------------------------------------------
-- the price before the requester agreed, so it can be put back
alter table public.counter_offers add column if not exists prev_amount numeric(8,2);

create or replace function public.respond_counter_offer(p_id uuid, p_accept boolean)
returns public.counter_offers
language plpgsql security definer set search_path = public as $$
declare c public.counter_offers; r public.help_requests; v_prev numeric(8,2);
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
    -- the original price: from an earlier agreed counter if there is one, else the current offer
    select o.prev_amount into v_prev from public.counter_offers o
     where o.request_id = r.id and o.id <> p_id and o.status = 'accepted' and o.prev_amount is not null
     order by o.responded_at desc limit 1;
    v_prev := coalesce(v_prev, r.offer_amount, 0);
    update public.help_requests set offer_amount = c.amount where id = r.id;
    update public.counter_offers set status = 'accepted', responded_at = now(), prev_amount = v_prev
     where id = p_id returning * into c;
    -- every other counter on this request is no longer relevant (an earlier agreed one included)
    update public.counter_offers set status = 'expired', responded_at = now()
     where request_id = r.id and id <> p_id and status in ('pending','declined','accepted');
  else
    update public.counter_offers set status = 'declined', responded_at = now() where id = p_id returning * into c;
  end if;
  return c;
end $$;
revoke all on function public.respond_counter_offer(uuid, boolean) from public, anon;
grant execute on function public.respond_counter_offer(uuid, boolean) to authenticated;

-- Helper takes back a counter-offer, or passes on an agreed price.
-- Passing puts the request's price back to what it was.
create or replace function public.withdraw_counter_offer(p_id uuid)
returns public.counter_offers
language plpgsql security definer set search_path = public as $$
declare c public.counter_offers; was text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select status into was from public.counter_offers where id = p_id and helper_id = auth.uid() for update;
  update public.counter_offers set status = 'withdrawn', responded_at = now()
   where id = p_id and helper_id = auth.uid()
     and (status in ('pending','declined')
          or (status = 'accepted' and exists (select 1 from public.help_requests h where h.id = request_id and h.status = 'open')))
   returning * into c;
  if not found then raise exception 'This counter-offer can no longer be withdrawn.'; end if;
  if was = 'accepted' and c.prev_amount is not null then
    update public.help_requests set offer_amount = c.prev_amount
     where id = c.request_id and status = 'open' and offer_amount = c.amount;
  end if;
  return c;
end $$;
revoke all on function public.withdraw_counter_offer(uuid) from public, anon;
grant execute on function public.withdraw_counter_offer(uuid) to authenticated;

-- While a helper's price is agreed and fresh (3 minutes), nobody else
-- can take the request. After that anyone can, and the old counter ends.
create or replace function public.guard_counter_hold()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.helper_id is not null and new.helper_id is distinct from old.helper_id then
    if exists (select 1 from public.counter_offers c
                where c.request_id = new.id and c.status = 'accepted'
                  and c.helper_id <> new.helper_id
                  and c.responded_at > now() - interval '3 minutes') then
      raise exception 'Another helper is confirming this request. Try again in a few minutes.';
    end if;
    update public.counter_offers set status = 'expired', responded_at = now()
     where request_id = new.id and helper_id <> new.helper_id
       and status in ('pending','declined','accepted');
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_counter_hold on public.help_requests;
create trigger trg_guard_counter_hold
  before update of helper_id on public.help_requests
  for each row execute function public.guard_counter_hold();

-- ---------------------------------------------------------------------
-- 2. Direct edits on help_requests
-- ---------------------------------------------------------------------
-- Same as before (supabase-v2.sql Part A), plus:
--   * a matched job can't be marked finished by a direct edit
--     (it goes through confirm_done / close_help_request);
--   * only the requester can close their own request directly
--     (the old app's fallback when the close function can't be reached);
--   * who cancelled and why can't be changed directly;
--   * the close time can only be set together with closing.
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
  or to_jsonb(new) -> 'arrived_at'    is distinct from to_jsonb(old) -> 'arrived_at'
  or to_jsonb(new) -> 'cancel_reason' is distinct from to_jsonb(old) -> 'cancel_reason'
  or to_jsonb(new) -> 'cancelled_by'  is distinct from to_jsonb(old) -> 'cancelled_by' then
    raise exception 'This change has to go through RoadMate.';
  end if;

  if new.offer_amount is distinct from old.offer_amount
     and (old.requester_id is distinct from auth.uid() or old.status <> 'open') then
    raise exception 'Only the requester can change the offer while searching.';
  end if;

  if new.status is distinct from old.status then
    if old.requester_id is distinct from auth.uid()
       or not ((old.status = 'open' and new.status in ('resolved', 'cancelled'))
               or (old.status = 'accepted' and new.status = 'cancelled')) then
      raise exception 'This change has to go through RoadMate.';
    end if;
  elsif to_jsonb(new) -> 'closed_at' is distinct from to_jsonb(old) -> 'closed_at' then
    raise exception 'This change has to go through RoadMate.';
  end if;

  return new;
end $$;
drop trigger if exists trg_guard_help_request_direct_edit on public.help_requests;
create trigger trg_guard_help_request_direct_edit
  before update on public.help_requests
  for each row execute function public.guard_help_request_direct_edit();

-- ---------------------------------------------------------------------
-- 3. Functions the new app uses
-- ---------------------------------------------------------------------
-- Your own profile, every column (others only see the public part
-- once part 2 is run).
create or replace function public.my_profile()
returns setof public.profiles
language sql stable security definer set search_path = public as $$
  select * from public.profiles where id = auth.uid();
$$;
revoke all on function public.my_profile() from public, anon;
grant execute on function public.my_profile() to authenticated;

-- The matched helper agrees to a lower price the requester asked for
-- in chat. Only the helper can lower their own pay this way, and only
-- from the price they agreed to (p_from), so a stale tap does nothing.
create or replace function public.accept_lower_price(p_request uuid, p_from numeric, p_to numeric)
returns public.help_requests
language plpgsql security definer set search_path = public as $$
declare r public.help_requests;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into r from public.help_requests where id = p_request for update;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.helper_id is distinct from auth.uid() then
    raise exception 'Only the helper can agree to a lower price.';
  end if;
  if r.status <> 'accepted' then raise exception 'This request is not active.'; end if;
  if p_to is null or p_to < 0 or round(p_to, 2) >= round(coalesce(r.offer_amount, 0), 2) then
    raise exception 'That is not a lower price.';
  end if;
  if round(coalesce(r.offer_amount, 0), 2) <> round(coalesce(p_from, -1), 2) then
    raise exception 'The price already changed to $%.', coalesce(r.offer_amount, 0);
  end if;
  -- the r49 guard lets matched price changes through only with this flag
  perform set_config('roadmate.price_rpc', '1', true);
  update public.help_requests set offer_amount = round(p_to, 2) where id = p_request returning * into r;
  perform set_config('roadmate.price_rpc', '', true);
  return r;
end $$;
revoke all on function public.accept_lower_price(uuid, numeric, numeric) from public, anon;
grant execute on function public.accept_lower_price(uuid, numeric, numeric) to authenticated;

-- ---------------------------------------------------------------------
-- Check: each line should say "ok".
-- ---------------------------------------------------------------------
select 'counter hold' as part, case when count(*) = 1 then 'ok' else 'MISSING' end as result
  from information_schema.triggers where trigger_name = 'trg_guard_counter_hold'
union all
select 'direct edit guard', case when count(*) >= 1 then 'ok' else 'MISSING' end
  from information_schema.triggers where trigger_name = 'trg_guard_help_request_direct_edit'
union all
select 'new functions', case when count(*) = 2 then 'ok' else 'MISSING' end
  from pg_proc where proname in ('my_profile', 'accept_lower_price');
