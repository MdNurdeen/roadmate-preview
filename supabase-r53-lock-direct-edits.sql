-- RoadMate r53: stop direct edits that bypass the app's secure RPCs
-- (security review, Dec 13 2026).
--
-- Run once in the Supabase SQL editor for project neardriver. Safe to
-- run before or after publishing r53; the client does not change.
--
-- Found with two test accounts, using only the public key and a normal
-- signed-in session (nothing an ordinary user could not do):
--   1. A driver could set their OWN rating and helps_given to any value
--      (e.g. 5 stars / 999 helps) with a direct profiles update.
--   2. Either matched driver could directly edit the request row,
--      including the OTHER driver's exact location and the note
--      (e.g. move the requester's pin somewhere else).
--
-- How the fix tells the app's RPCs apart from direct edits:
-- RPCs are SECURITY DEFINER functions owned by postgres, so inside them
-- current_user is the owner. A direct REST update from the app runs as
-- the 'authenticated' role. The triggers below only restrict the
-- 'authenticated' role, so every existing RPC keeps working unchanged.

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
  or new.reopened_at   is distinct from old.reopened_at then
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

-- ---------- Check ----------
-- After running, these should list the three new triggers:
select event_object_table as table_name, trigger_name
from information_schema.triggers
where trigger_name in ('trg_guard_profile_reputation',
                       'trg_guard_profile_reputation_insert',
                       'trg_guard_help_request_direct_edit');
