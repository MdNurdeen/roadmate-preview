-- RoadMate v8: becoming a Mate (ID check before taking jobs)
-- A Mate sends a licence photo, a selfie and proof of insurance. An admin approves or rejects it,
-- and the photos are deleted as soon as it is reviewed. Only approved Mates (and helpers who were
-- already helping before this, marked "legacy") can take a job or send a counter-offer.
-- Safe to run more than once.

-- 1) where each person stands
alter table public.profiles add column if not exists mate_status text not null default 'none';
alter table public.profiles add column if not exists mate_reason text;
alter table public.profiles add column if not exists mate_reviewed_at timestamptz;
do $$ begin
  alter table public.profiles add constraint profiles_mate_status_chk
    check (mate_status in ('none','pending','approved','rejected','legacy'));
exception when duplicate_object then null; end $$;

-- people who were already helping keep working, and the app asks them to get verified
update public.profiles set mate_status = 'legacy' where is_helper and mate_status = 'none';

-- nobody can change their own status directly: only these functions (flag below) or an admin
create or replace function public.guard_mate_status() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.mate_status is distinct from old.mate_status or new.mate_reason is distinct from old.mate_reason
      or new.mate_reviewed_at is distinct from old.mate_reviewed_at)
     and coalesce(current_setting('roadmate.mate_rpc', true), '') <> '1'
     and coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role','') <> 'service_role'
     and not public.rm_is_admin() then
    raise exception 'Only RoadMate can change your Mate status.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_mate_status on public.profiles;
create trigger trg_guard_mate_status before update on public.profiles
  for each row execute function public.guard_mate_status();
-- and nobody can create a profile that is already approved
create or replace function public.guard_mate_status_insert() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role','') <> 'service_role' then
    new.mate_status := 'none'; new.mate_reason := null; new.mate_reviewed_at := null;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_mate_status_insert on public.profiles;
create trigger trg_guard_mate_status_insert before insert on public.profiles
  for each row execute function public.guard_mate_status_insert();

-- 2) applications and their photos (photos are private: no one reads them except through admin functions)
create table if not exists public.mate_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected','withdrawn')),
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  reason text
);
create index if not exists mate_applications_user on public.mate_applications(user_id, submitted_at desc);
create index if not exists mate_applications_pending on public.mate_applications(submitted_at) where status = 'pending';
create table if not exists public.mate_docs (
  application_id uuid not null references public.mate_applications(id) on delete cascade,
  kind text not null check (kind in ('licence','selfie','insurance')),
  data text not null,
  primary key (application_id, kind)
);
alter table public.mate_applications enable row level security;
alter table public.mate_docs enable row level security;
revoke all on public.mate_applications from anon, authenticated;
revoke all on public.mate_docs from anon, authenticated;

-- 3) can this person take jobs?
create or replace function public.rm_can_help(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles p where p.id = p_user and p.mate_status in ('approved','legacy'));
$$;
revoke all on function public.rm_can_help(uuid) from public, anon;

create or replace function public.guard_mate_can_take() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.helper_id is not null and new.helper_id is distinct from old.helper_id
     and coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role','') <> 'service_role'
     and not public.rm_can_help(new.helper_id) then
    raise exception 'MATE_NOT_APPROVED: Your Mate application needs to be approved before you can take jobs.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_mate_can_take on public.help_requests;
create trigger trg_guard_mate_can_take before update on public.help_requests
  for each row execute function public.guard_mate_can_take();

create or replace function public.guard_mate_can_counter() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('request.jwt.claims', true)::jsonb->>'role','') <> 'service_role'
     and not public.rm_can_help(new.helper_id) then
    raise exception 'MATE_NOT_APPROVED: Your Mate application needs to be approved before you can take jobs.';
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_mate_can_counter on public.counter_offers;
create trigger trg_guard_mate_can_counter before insert on public.counter_offers
  for each row execute function public.guard_mate_can_counter();
revoke execute on function public.guard_mate_status(), public.guard_mate_status_insert(),
  public.guard_mate_can_take(), public.guard_mate_can_counter() from public, anon, authenticated;

-- 4) the Mate's side
create or replace function public.rm_photo_ok(p text) returns boolean
language sql immutable set search_path = public as $$
  select p is not null and p ~ '^data:image/(jpeg|png|webp);base64,' and length(p) between 2000 and 2500000;
$$;

create or replace function public.submit_mate_application(p_licence text, p_selfie text, p_insurance text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not (public.rm_photo_ok(p_licence) and public.rm_photo_ok(p_selfie) and public.rm_photo_ok(p_insurance)) then
    raise exception 'Add all three photos: your licence, a selfie and your insurance.';
  end if;
  select mate_status into v_status from public.profiles where id = auth.uid();
  if v_status is null then raise exception 'Finish setting up your account first.'; end if;
  if v_status = 'approved' then raise exception 'You are already an approved Mate.'; end if;
  if exists (select 1 from public.mate_applications where user_id = auth.uid() and status = 'pending') then
    raise exception 'Your application is already being reviewed.';
  end if;
  insert into public.mate_applications (user_id) values (auth.uid()) returning id into v_id;
  insert into public.mate_docs (application_id, kind, data) values
    (v_id, 'licence', p_licence), (v_id, 'selfie', p_selfie), (v_id, 'insurance', p_insurance);
  perform set_config('roadmate.mate_rpc', '1', true);
  -- helpers who were already helping keep working while they are reviewed
  update public.profiles set mate_status = case when mate_status = 'legacy' then 'legacy' else 'pending' end,
         mate_reason = null where id = auth.uid();
  return jsonb_build_object('id', v_id, 'status', 'pending');
end $$;

create or replace function public.my_mate_status() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'status', p.mate_status, 'reason', p.mate_reason, 'reviewed_at', p.mate_reviewed_at,
    'pending', exists (select 1 from public.mate_applications a where a.user_id = p.id and a.status = 'pending'),
    'submitted_at', (select max(a.submitted_at) from public.mate_applications a where a.user_id = p.id))
  from public.profiles p where p.id = auth.uid();
$$;

-- 5) the admin's side
create or replace function public.admin_mate_applications(p_all boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.rm_admin_check();
  return coalesce((select jsonb_agg(x order by x.submitted_at desc) from (
    select a.id, a.user_id, a.status, a.submitted_at, a.reviewed_at, a.reason,
           p.first_name, u.email, p.created_at as joined, p.rating, p.helps_given, p.mate_status,
           p.help_types, p.gear, (select row_to_json(v) from (select make, colour, plate from public.driver_vehicle where driver_id = a.user_id) v) as vehicle,
           exists (select 1 from public.mate_docs d where d.application_id = a.id) as has_docs
      from public.mate_applications a
      join public.profiles p on p.id = a.user_id
      left join auth.users u on u.id = a.user_id
     where p_all or a.status = 'pending'
     order by a.submitted_at desc limit 200) x), '[]'::jsonb);
end $$;

create or replace function public.admin_mate_docs(p_application uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.rm_admin_check();
  return coalesce((select jsonb_object_agg(kind, data) from public.mate_docs where application_id = p_application), '{}'::jsonb);
end $$;

create or replace function public.admin_review_mate(p_application uuid, p_approve boolean, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a public.mate_applications;
begin
  perform public.rm_admin_check();
  select * into a from public.mate_applications where id = p_application for update;
  if not found then raise exception 'This application no longer exists.'; end if;
  if a.status <> 'pending' then raise exception 'This application was already reviewed.'; end if;
  if not coalesce(p_approve, false) and nullif(trim(coalesce(p_reason,'')), '') is null then
    raise exception 'Write a short reason so they know what to fix.';
  end if;
  update public.mate_applications
     set status = case when p_approve then 'approved' else 'rejected' end,
         reviewed_at = now(), reviewed_by = auth.uid(),
         reason = case when p_approve then null else left(trim(p_reason), 300) end
   where id = p_application;
  -- the ID photos are only needed for the review
  delete from public.mate_docs where application_id = p_application;
  perform set_config('roadmate.mate_rpc', '1', true);
  update public.profiles
     set mate_status = case when p_approve then 'approved' else 'rejected' end,
         mate_reason = case when p_approve then null else left(trim(p_reason), 300) end,
         mate_reviewed_at = now(),
         verified = coalesce(p_approve, false) or verified,
         is_helper = case when p_approve then true else is_helper end
   where id = a.user_id;
  return jsonb_build_object('ok', true);
end $$;

-- an admin can also take someone's Mate access away (or give it back) from their profile
create or replace function public.admin_set_mate(p_user uuid, p_status text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.rm_admin_check();
  if p_status not in ('none','approved','rejected','legacy') then raise exception 'Unknown status.'; end if;
  perform set_config('roadmate.mate_rpc', '1', true);
  update public.profiles set mate_status = p_status, mate_reason = nullif(left(trim(coalesce(p_reason,'')),300),''),
         mate_reviewed_at = now(), verified = (p_status = 'approved') where id = p_user;
  if not found then raise exception 'This person no longer exists.'; end if;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.rm_photo_ok(text) from public, anon;
revoke all on function public.submit_mate_application(text,text,text), public.my_mate_status(),
  public.admin_mate_applications(boolean), public.admin_mate_docs(uuid),
  public.admin_review_mate(uuid,boolean,text), public.admin_set_mate(uuid,text,text) from public, anon;
grant execute on function public.submit_mate_application(text,text,text), public.my_mate_status(),
  public.admin_mate_applications(boolean), public.admin_mate_docs(uuid),
  public.admin_review_mate(uuid,boolean,text), public.admin_set_mate(uuid,text,text), public.rm_photo_ok(text)
  to authenticated;
