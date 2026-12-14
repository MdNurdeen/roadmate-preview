-- RoadMate v8b: the licence and insurance can be a PDF as well as a photo (the selfie stays a photo).
-- Safe to run more than once.
create or replace function public.rm_doc_ok(p text) returns boolean
language sql immutable set search_path = public as $$
  select p is not null and (
    (p ~ '^data:image/(jpeg|png|webp);base64,' and length(p) between 2000 and 2500000)
    or (p ~ '^data:application/pdf;base64,' and length(p) between 1000 and 7000000));
$$;
revoke all on function public.rm_doc_ok(text) from public, anon;
grant execute on function public.rm_doc_ok(text) to authenticated;

create or replace function public.submit_mate_application(p_licence text, p_selfie text, p_insurance text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_status text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if not (public.rm_doc_ok(p_licence) and public.rm_photo_ok(p_selfie) and public.rm_doc_ok(p_insurance)) then
    raise exception 'Add all three: your licence, a selfie and your insurance.';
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
  update public.profiles set mate_status = case when mate_status = 'legacy' then 'legacy' else 'pending' end,
         mate_reason = null where id = auth.uid();
  return jsonb_build_object('id', v_id, 'status', 'pending');
end $$;
revoke all on function public.submit_mate_application(text,text,text) from public, anon;
grant execute on function public.submit_mate_application(text,text,text) to authenticated;
