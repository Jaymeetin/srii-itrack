-- v104: every open document can go on a District or a Division transmittal,
-- including ones saved for "My school" and personal records.
--
-- Additive only: four new functions. No existing function, table or row is
-- changed by this migration. When a person adds such a document to a
-- transmittal, the new functions:
--   1. check it is theirs (they made it, or it was last routed to them and they
--      acknowledged it), still open, not removed, and not already on an active
--      transmittal;
--   2. set where it is going to the District or the Division, with the person's
--      "Comes back?" answer (For Return / No Return), and log that in its history;
--   3. call the existing transmittal function, which runs all of its own checks.
-- All of this happens in one step: if anything fails, nothing changes.

create or replace function private.i_track_switch_for_transmittal(
  p_document uuid, p_target text, p_return_required boolean, p_school uuid default null)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare u uuid:=auth.uid(); d public.documents%rowtype;
begin
 if u is null or not coalesce((select private.i_track_is_operator()),false) then
  raise exception 'Approved account required';end if;
 if p_target not in ('district','division') then raise exception 'Choose District or Division';end if;
 if p_return_required is null then raise exception 'Choose whether each added document comes back';end if;
 select * into d from public.documents where id=p_document for update;
 if not found or d.admin_removed_at is not null then raise exception 'Document not found';end if;
 if d.destination not in ('school','personal') then
  raise exception 'Document % is already going to the %',d.tracking_number,d.destination;end if;
 if d.status='completed' and not (d.destination='personal' and d.completion_kind='personal_record') then
  raise exception 'Document % is already completed',d.tracking_number;end if;
 if d.created_by<>u and not exists(
   select 1 from public.document_routes r where r.document_id=d.id and r.to_user_id=u
    and r.acknowledged_at is not null
    and r.id=(select lr.id from public.document_routes lr where lr.document_id=d.id
              order by lr.sent_at desc,lr.id desc limit 1))
 then raise exception 'Document % is not yours or currently acknowledged to you',d.tracking_number;end if;
 if p_school is not null and d.origin_school_id is not null and d.origin_school_id<>p_school then
  raise exception 'Document % belongs to another school',d.tracking_number;end if;
 if exists(select 1 from public.district_transmittal_items di where di.document_id=d.id
     and di.item_status in ('in_transmittal','submitted_for_return','ready_for_owner'))
  or exists(select 1 from public.division_transmittal_items vi where vi.document_id=d.id
     and vi.division_status not in ('cancelled','received_by_sender','not_for_return','lost'))
 then raise exception 'Document % is already in an active transmittal',d.tracking_number;end if;
 update public.documents set destination=p_target,return_required=p_return_required,
  completion_kind=null,
  status=case when d.status='completed' then 'in_school' else d.status end,
  updated_at=now()
 where id=d.id;
 insert into public.document_events(document_id,actor_user_id,event_type,note)
 values(d.id,u,'destination_changed',
  'Added to a '||case when p_target='district' then 'District' else 'Division' end||' transmittal (was '||
  case when d.destination='school' then 'for the school' else 'a personal record' end||'); '||
  case when p_return_required then 'For Return' else 'No Return' end);
end $function$;
revoke all on function private.i_track_switch_for_transmittal(uuid,text,boolean,uuid) from public, anon, authenticated;

-- Documents the signed-in person can add although they are not going to the District or Division yet.
create or replace function public.i_track_transmittal_other_eligible()
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare u uuid:=auth.uid();
begin
 if u is null or not coalesce((select private.i_track_is_operator()),false) then
  raise exception 'Approved account required';end if;
 return coalesce((select jsonb_agg(x.j order by x.created_at desc) from (
  select d.created_at,jsonb_build_object(
   'id',d.id,'tracking_number',d.tracking_number,'subject',d.subject,'document_type',d.document_type,
   'school_id',d.origin_school_id,'school_name',coalesce(s.name,'District Office'),
   'destination',d.destination,'status',d.status,'return_required',d.return_required,
   'default_owner_id',coalesce(d.rightful_owner_id,d.created_by)) j
  from public.documents d
  left join public.schools s on s.id=d.origin_school_id
  where d.admin_removed_at is null
   and ((d.destination='school' and d.status<>'completed')
     or (d.destination='personal' and d.status='completed' and d.completion_kind='personal_record'))
   and (d.created_by=u or exists(
    select 1 from public.document_routes r where r.document_id=d.id and r.to_user_id=u
     and r.acknowledged_at is not null
     and r.id=(select lr.id from public.document_routes lr where lr.document_id=d.id
               order by lr.sent_at desc,lr.id desc limit 1)))
   and not exists(select 1 from public.district_transmittal_items di where di.document_id=d.id
     and di.item_status in ('in_transmittal','submitted_for_return','ready_for_owner'))
   and not exists(select 1 from public.division_transmittal_items vi where vi.document_id=d.id
     and vi.division_status not in ('cancelled','received_by_sender','not_for_return','lost'))
  order by d.created_at desc limit 200) x),'[]'::jsonb);
end $function$;
revoke all on function public.i_track_transmittal_other_eligible() from public, anon;
grant execute on function public.i_track_transmittal_other_eligible() to authenticated;

-- New District transmittal: the usual District documents plus added ones.
-- p_others: [{"id": "<document uuid>", "return_required": true|false}, ...]
create or replace function public.i_track_district_create_with_others(
  p_school uuid, p_address text default null, p_document_ids uuid[] default '{}'::uuid[], p_others jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare item jsonb; ids uuid[]:=coalesce(p_document_ids,'{}'::uuid[]); other uuid;
begin
 if p_others is null or jsonb_typeof(p_others)<>'array' or jsonb_array_length(p_others)>100 then
  raise exception 'Invalid list of added documents';end if;
 for item in select value from jsonb_array_elements(p_others) loop
  if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'return_required') is distinct from 'boolean' then
   raise exception 'Choose whether each added document comes back';end if;
  other:=(item->>'id')::uuid;
  if other is null or other=any(ids) then raise exception 'Duplicate or invalid document';end if;
  perform private.i_track_switch_for_transmittal(other,'district',(item->>'return_required')::boolean,p_school);
  ids:=array_append(ids,other);
 end loop;
 return public.i_track_district_action(p_action=>'create',p_school=>p_school,p_address=>p_address,p_document_ids=>ids);
end $function$;
revoke all on function public.i_track_district_create_with_others(uuid,text,uuid[],jsonb) from public, anon;
grant execute on function public.i_track_district_create_with_others(uuid,text,uuid[],jsonb) to authenticated;

-- New Division transmittal: the usual Division documents and school submissions plus added ones.
-- p_owners as in i_track_create_mixed_transmittal_with_owners; p_others as above.
create or replace function public.i_track_division_create_with_others(
  p_documents uuid[] default '{}'::uuid[], p_compliances uuid[] default '{}'::uuid[], p_submitter uuid default null,
  p_owners jsonb default '[]'::jsonb, p_others jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare item jsonb; ids uuid[]:=coalesce(p_documents,'{}'::uuid[]); other uuid;
begin
 if p_others is null or jsonb_typeof(p_others)<>'array' or jsonb_array_length(p_others)>100 then
  raise exception 'Invalid list of added documents';end if;
 for item in select value from jsonb_array_elements(p_others) loop
  if jsonb_typeof(item)<>'object' or jsonb_typeof(item->'return_required') is distinct from 'boolean' then
   raise exception 'Choose whether each added document comes back';end if;
  other:=(item->>'id')::uuid;
  if other is null or other=any(ids) then raise exception 'Duplicate or invalid document';end if;
  perform private.i_track_switch_for_transmittal(other,'division',(item->>'return_required')::boolean,null);
  ids:=array_append(ids,other);
 end loop;
 return public.i_track_create_mixed_transmittal_with_owners(ids,coalesce(p_compliances,'{}'::uuid[]),p_submitter,coalesce(p_owners,'[]'::jsonb));
end $function$;
revoke all on function public.i_track_division_create_with_others(uuid[],uuid[],uuid,jsonb,jsonb) from public, anon;
grant execute on function public.i_track_division_create_with_others(uuid[],uuid[],uuid,jsonb,jsonb) to authenticated;

-- Add one such document to a Division transmittal that is still a draft.
create or replace function public.i_track_division_add_other(
  p_transmittal uuid, p_document uuid, p_return_required boolean)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
 perform private.i_track_switch_for_transmittal(p_document,'division',p_return_required,null);
 return public.i_track_edit_draft_transmittal(p_transmittal,'add_document',p_document,null,null);
end $function$;
revoke all on function public.i_track_division_add_other(uuid,uuid,boolean) from public, anon;
grant execute on function public.i_track_division_add_other(uuid,uuid,boolean) to authenticated;
