-- RoadMate r49: in-chat price update / counter-offer (Noor, Dec 12 23:11 AST).
-- Run once in the Supabase SQL editor for project neardriver BEFORE
-- publishing r49. Client fails with a clear in-chat error if missing;
-- it never falls back to a client-only price change.
--
-- Behaviour:
--   * Either participant of an ACCEPTED request can request a new price
--     from inside the chat. One pending request at a time; a new request
--     supersedes the old pending one.
--   * Only the OTHER participant can accept ("match") or decline it.
--     The sender can withdraw it. Nobody can respond to their own request.
--   * Accept updates help_requests.offer_amount atomically, only if the
--     current price still equals the price the request was made against
--     (race check). Decline/withdraw/supersede leave the price unchanged.
--   * Pending requests expire when the match ends/reopens.
--   * Direct offer_amount edits on an accepted request are blocked by
--     trigger: after a match, price changes go through this RPC only
--     (in chat, both sides agree). Open (unmatched) requests keep the
--     existing requester update-offer flow.

create table if not exists public.price_change_requests (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.help_requests(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  from_amount numeric(8,2) not null,
  to_amount numeric(8,2) not null check (to_amount > 0 and to_amount <= 1000),
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','withdrawn','superseded','expired')),
  created_at timestamptz not null default now(),
  responded_by uuid references public.profiles(id),
  responded_at timestamptz
);
create unique index if not exists price_change_one_pending
  on public.price_change_requests (request_id) where status = 'pending';
create index if not exists price_change_by_request
  on public.price_change_requests (request_id, created_at);

alter table public.price_change_requests enable row level security;
revoke all on public.price_change_requests from anon, authenticated;
grant select on public.price_change_requests to authenticated;
drop policy if exists "participants read price changes" on public.price_change_requests;
create policy "participants read price changes" on public.price_change_requests
  for select using (exists (
    select 1 from public.help_requests r
    where r.id = request_id
      and (r.requester_id = auth.uid() or r.helper_id = auth.uid())));
-- No insert/update/delete policies or grants: RPCs below are the only writes.

-- ---------- Send a price-change request ----------
create or replace function public.request_price_change(p_request uuid, p_amount numeric)
returns setof public.price_change_requests
language plpgsql security definer set search_path = public as $$
declare
  r public.help_requests;
  pc public.price_change_requests;
  v_amount numeric(8,2) := round(p_amount, 2);
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if v_amount is null or v_amount <= 0 or v_amount > 1000 then
    raise exception 'Enter a price between $1 and $1000.';
  end if;
  select * into r from public.help_requests where id = p_request for update;
  if not found then raise exception 'This request no longer exists.'; end if;
  if r.requester_id <> auth.uid() and r.helper_id is distinct from auth.uid() then
    raise exception 'Only the two matched drivers can change the price.';
  end if;
  if r.status <> 'accepted' then
    raise exception 'Price can only change while you are matched. This request has ended.';
  end if;
  if coalesce(r.offer_amount,0) = v_amount then
    raise exception 'That is already the agreed price.';
  end if;
  update public.price_change_requests
     set status = 'superseded', responded_at = now()
   where request_id = p_request and status = 'pending';
  insert into public.price_change_requests
    (request_id, requested_by, from_amount, to_amount)
  values (p_request, auth.uid(), coalesce(r.offer_amount,0), v_amount)
  returning * into pc;
  return next pc;
end $$;
revoke all on function public.request_price_change(uuid, numeric) from public, anon;
grant execute on function public.request_price_change(uuid, numeric) to authenticated;

-- ---------- Accept (match) or decline ----------
create or replace function public.respond_price_change(p_id uuid, p_accept boolean)
returns setof public.price_change_requests
language plpgsql security definer set search_path = public as $$
declare
  pc public.price_change_requests;
  r public.help_requests;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into pc from public.price_change_requests where id = p_id for update;
  if not found then raise exception 'This price request no longer exists.'; end if;
  select * into r from public.help_requests where id = pc.request_id for update;
  if r.requester_id <> auth.uid() and r.helper_id is distinct from auth.uid() then
    raise exception 'Only the two matched drivers can answer this.';
  end if;
  if pc.requested_by = auth.uid() then
    raise exception 'You cannot answer your own price request.';
  end if;
  if pc.status <> 'pending' then
    raise exception 'This price request was already answered.';
  end if;
  if r.status <> 'accepted' then
    update public.price_change_requests
       set status = 'expired', responded_at = now() where id = p_id
       returning * into pc;
    return next pc; return;
  end if;
  if coalesce(r.offer_amount,0) <> pc.from_amount then
    update public.price_change_requests
       set status = 'expired', responded_at = now() where id = p_id
       returning * into pc;
    raise exception 'The price already changed to $%. Send a new request.', coalesce(r.offer_amount,0);
  end if;
  if p_accept then
    perform set_config('roadmate.price_rpc', '1', true);
    update public.help_requests set offer_amount = pc.to_amount where id = r.id;
    perform set_config('roadmate.price_rpc', '', true);
    update public.price_change_requests
       set status = 'accepted', responded_by = auth.uid(), responded_at = now()
     where id = p_id returning * into pc;
  else
    update public.price_change_requests
       set status = 'declined', responded_by = auth.uid(), responded_at = now()
     where id = p_id returning * into pc;
  end if;
  return next pc;
end $$;
revoke all on function public.respond_price_change(uuid, boolean) from public, anon;
grant execute on function public.respond_price_change(uuid, boolean) to authenticated;

-- ---------- Withdraw your own pending request ----------
create or replace function public.withdraw_price_change(p_id uuid)
returns setof public.price_change_requests
language plpgsql security definer set search_path = public as $$
declare pc public.price_change_requests;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into pc from public.price_change_requests where id = p_id for update;
  if not found then raise exception 'This price request no longer exists.'; end if;
  if pc.requested_by <> auth.uid() then
    raise exception 'Only the driver who sent it can withdraw this request.';
  end if;
  if pc.status <> 'pending' then
    raise exception 'This price request was already answered.';
  end if;
  update public.price_change_requests
     set status = 'withdrawn', responded_at = now()
   where id = p_id returning * into pc;
  return next pc;
end $$;
revoke all on function public.withdraw_price_change(uuid) from public, anon;
grant execute on function public.withdraw_price_change(uuid) to authenticated;

-- ---------- Guard: matched price changes only via the RPC above ----------
create or replace function public.guard_matched_offer_amount()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.offer_amount is distinct from old.offer_amount
     and old.status = 'accepted'
     and coalesce(current_setting('roadmate.price_rpc', true), '') <> '1'
     and coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role','') <> 'service_role' then
    raise exception 'Matched price changes must be agreed in chat.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_matched_offer_amount on public.help_requests;
create trigger trg_guard_matched_offer_amount
  before update of offer_amount on public.help_requests
  for each row execute function public.guard_matched_offer_amount();

-- ---------- Expire pending price requests when the match ends ----------
create or replace function public.expire_price_changes_on_close()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'accepted' and new.status <> 'accepted' then
    update public.price_change_requests
       set status = 'expired', responded_at = now()
     where request_id = new.id and status = 'pending';
  end if;
  return new;
end $$;
drop trigger if exists trg_expire_price_changes on public.help_requests;
create trigger trg_expire_price_changes
  after update of status on public.help_requests
  for each row execute function public.expire_price_changes_on_close();
