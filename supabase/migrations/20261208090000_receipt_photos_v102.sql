-- v102: a photo of the stamped or signed receiving copy counts as received.
-- The person handing a document over takes one photo of the receiving copy
-- after the receiver stamped or signed it. The app prints the date and time
-- on the photo. Saving it marks the document received, so the receiver does
-- not have to open i-TRACK and tap anything.
--   * Routing to a person: the sender records it while the route waits.
--   * Back from the District: the person who prepared the District
--     transmittal, or a District administrator, gives it back to its owner.
--   * Back from the Division: the person who brought it back from the
--     Division (or the District person it was turned over to, or a District
--     administrator) gives it back to its owner.
-- The receiver can still tap Acknowledge / Received as before.
-- Additive only: new functions, a new table and a new private bucket.
-- Existing rows change only when someone saves a receipt photo, and then in
-- exactly the way Acknowledge / Received already changes them.

-------------------------------------------------------------------------
-- 1. The photo records. Read and written only through the functions below.
-------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.receipt_proofs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK (kind IN ('route', 'district', 'division')),
 target_id uuid NOT NULL,
 document_id uuid REFERENCES public.documents(id),
 file_path text NOT NULL UNIQUE CHECK (length(file_path) BETWEEN 10 AND 200),
 receiver_name text NOT NULL CHECK (length(btrim(receiver_name)) BETWEEN 2 AND 120),
 receiver_position text CHECK (receiver_position IS NULL OR length(receiver_position) <= 120),
 file_size integer NOT NULL CHECK (file_size > 0 AND file_size <= 5242880),
 counted_as_receipt boolean NOT NULL DEFAULT false,
 taken_by uuid NOT NULL REFERENCES auth.users(id),
 taken_at timestamptz NOT NULL DEFAULT now(),
 hidden_at timestamptz,
 hidden_by uuid,
 hidden_reason text CHECK (hidden_reason IS NULL OR length(hidden_reason) <= 300)
);
CREATE INDEX IF NOT EXISTS receipt_proofs_target_idx
 ON public.receipt_proofs(kind, target_id) WHERE hidden_at IS NULL;
CREATE INDEX IF NOT EXISTS receipt_proofs_document_idx
 ON public.receipt_proofs(document_id) WHERE hidden_at IS NULL;
ALTER TABLE public.receipt_proofs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.receipt_proofs FROM anon, authenticated;

-------------------------------------------------------------------------
-- 2. Who may record, add and see receipt photos.
-------------------------------------------------------------------------
-- The document is still waiting, and the caller is the one handing it over.
CREATE FUNCTION private.i_track_receipt_can_record(p_kind text, p_target uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT coalesce((SELECT private.i_track_is_operator()), false) AND (
  (p_kind = 'route' AND EXISTS (
   SELECT 1 FROM public.document_routes r
   WHERE r.id = p_target AND r.status = 'awaiting_ack' AND r.processed_at IS NULL
    AND r.acknowledged_at IS NULL AND r.from_user_id = (SELECT auth.uid())))
  OR (p_kind = 'district' AND EXISTS (
   SELECT 1 FROM public.district_transmittal_items i
   JOIN public.district_transmittals t ON t.id = i.transmittal_id
   JOIN public.documents d ON d.id = i.document_id
   WHERE i.id = p_target AND i.item_status IN ('submitted_for_return', 'ready_for_owner')
    AND d.status <> 'completed'
    AND (t.prepared_by = (SELECT auth.uid()) OR coalesce((SELECT private.i_track_is_admin()), false))))
  OR (p_kind = 'division' AND EXISTS (
   SELECT 1 FROM public.division_transmittal_items i
   WHERE i.id = p_target
    AND i.division_status IN ('retrieved_from_division', 'forwarded_to_district', 'received_at_district')
    AND (coalesce((SELECT private.i_track_is_admin()), false)
     OR (i.division_status = 'retrieved_from_division' AND i.retrieved_from_division_by = (SELECT auth.uid()))
     OR (i.division_status IN ('forwarded_to_district', 'received_at_district')
         AND i.district_recipient_id = (SELECT auth.uid()))))))
$function$;

-- After it was received with a photo, the same person (or a District
-- administrator) may add a clearer photo; five at most.
CREATE FUNCTION private.i_track_receipt_can_add_more(p_kind text, p_target uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT coalesce((SELECT private.i_track_is_operator()), false)
  AND EXISTS (SELECT 1 FROM public.receipt_proofs p
   WHERE p.kind = p_kind AND p.target_id = p_target AND p.hidden_at IS NULL
    AND (p.taken_by = (SELECT auth.uid()) OR coalesce((SELECT private.i_track_is_admin()), false)))
  AND (SELECT count(*) FROM public.receipt_proofs p
   WHERE p.kind = p_kind AND p.target_id = p_target AND p.hidden_at IS NULL) < 5
$function$;

-- Seeing: the people who can already open the document or transmittal.
CREATE FUNCTION private.i_track_receipt_can_see(p_kind text, p_target uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT coalesce((SELECT private.i_track_is_operator()), false) AND (
  coalesce((SELECT private.i_track_is_admin()), false)
  OR (p_kind = 'route' AND EXISTS (
   SELECT 1 FROM public.document_routes r
   WHERE r.id = p_target AND (
    r.from_user_id = (SELECT auth.uid()) OR r.to_user_id = (SELECT auth.uid())
    OR coalesce((SELECT private.i_track_can_view_document(r.document_id)), false))))
  OR (p_kind = 'district' AND EXISTS (
   SELECT 1 FROM public.district_transmittal_items i
   WHERE i.id = p_target AND (
    coalesce((SELECT private.i_track_can_see_proof('district', i.transmittal_id)), false)
    OR coalesce((SELECT private.i_track_can_view_document(i.document_id)), false))))
  OR (p_kind = 'division' AND EXISTS (
   SELECT 1 FROM public.division_transmittal_items i
   WHERE i.id = p_target AND (
    i.retrieved_from_division_by = (SELECT auth.uid()) OR i.district_recipient_id = (SELECT auth.uid())
    OR coalesce((SELECT private.i_track_can_see_proof('division', i.transmittal_id)), false)
    OR (i.document_id IS NOT NULL
        AND coalesce((SELECT private.i_track_can_view_document(i.document_id)), false))))))
$function$;

-- Photo files are stored as <kind>/<route or item id>/<random id>.jpg
CREATE FUNCTION private.i_track_receipt_path_allowed(p_name text, p_write boolean)
RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
declare v_kind text; v_id uuid;
begin
 if p_name is null or p_name !~ '^(route|district|division)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.]jpg$' then
  return false;
 end if;
 v_kind := split_part(p_name, '/', 1);
 v_id := split_part(p_name, '/', 2)::uuid;
 if p_write then
  return coalesce(private.i_track_receipt_can_record(v_kind, v_id), false)
   or coalesce(private.i_track_receipt_can_add_more(v_kind, v_id), false);
 end if;
 return coalesce(private.i_track_receipt_can_see(v_kind, v_id), false);
end
$function$;

-------------------------------------------------------------------------
-- 3. Private storage (JPEG only, 5 MB at most; the app makes them small).
-------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('receipt-proofs', 'receipt-proofs', false, 5242880, ARRAY['image/jpeg'])
ON CONFLICT (id) DO NOTHING;
CREATE POLICY itrack_receipt_proofs_read ON storage.objects
 FOR SELECT TO authenticated
 USING (bucket_id = 'receipt-proofs' AND private.i_track_receipt_path_allowed(name, false));
CREATE POLICY itrack_receipt_proofs_add ON storage.objects
 FOR INSERT TO authenticated
 WITH CHECK (bucket_id = 'receipt-proofs' AND private.i_track_receipt_path_allowed(name, true));

-------------------------------------------------------------------------
-- 4. Save a receipt photo. The first photo marks the document received,
--    with the same changes Acknowledge / Received makes today.
-------------------------------------------------------------------------
CREATE FUNCTION public.i_track_record_receipt_photo(p_kind text, p_target uuid, p_file_path text,
 p_receiver_name text, p_receiver_position text, p_file_size integer)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare
 u uuid := auth.uid();
 v_name text := btrim(coalesce(p_receiver_name, ''));
 v_position text := nullif(btrim(coalesce(p_receiver_position, '')), '');
 v_receive boolean;
 v_size bigint;
 v_id uuid;
 v_doc uuid;
 v_owner uuid;
 v_note text;
 r public.document_routes%rowtype;
 di public.district_transmittal_items%rowtype;
 dt public.district_transmittals%rowtype;
 vi public.division_transmittal_items%rowtype;
 d public.documents%rowtype;
 c public.announcement_compliances%rowtype;
begin
 if u is null or not coalesce((select private.i_track_is_operator()), false) then
  raise exception 'Active approved account required';
 end if;
 if p_kind is null or p_kind not in ('route', 'district', 'division') or p_target is null then
  raise exception 'Choose the document that was received';
 end if;
 if length(v_name) < 2 or length(v_name) > 120 then
  raise exception 'Type the name of the person who received it';
 end if;
 if v_position is not null and length(v_position) > 120 then
  raise exception 'Position or office is too long (120 characters at most)';
 end if;
 if p_file_path is null or split_part(p_file_path, '/', 1) <> p_kind
   or split_part(p_file_path, '/', 2) <> p_target::text then
  raise exception 'The photo does not belong to this document';
 end if;

 -- Lock the row first so two people cannot record the same receipt at once.
 if p_kind = 'route' then
  select * into r from public.document_routes where id = p_target for update;
  if not found then raise exception 'Document route not found'; end if;
  v_doc := r.document_id;
 elsif p_kind = 'district' then
  select * into di from public.district_transmittal_items where id = p_target for update;
  if not found then raise exception 'District transmittal item not found'; end if;
  select * into dt from public.district_transmittals where id = di.transmittal_id;
  select * into d from public.documents where id = di.document_id for update;
  v_doc := di.document_id;
 else
  select * into vi from public.division_transmittal_items where id = p_target for update;
  if not found then raise exception 'Division transmittal item not found'; end if;
  select * into d from public.documents where id = vi.document_id;
  select * into c from public.announcement_compliances where id = vi.compliance_id;
  v_doc := vi.document_id;
 end if;

 v_receive := coalesce(private.i_track_receipt_can_record(p_kind, p_target), false);
 if not v_receive and not coalesce(private.i_track_receipt_can_add_more(p_kind, p_target), false) then
  raise exception 'Only the person handing this document over can save its receipt photo';
 end if;
 if not coalesce(private.i_track_receipt_path_allowed(p_file_path, true), false) then
  raise exception 'The photo does not belong to this document';
 end if;
 select coalesce((o.metadata->>'size')::bigint, p_file_size) into v_size
 from storage.objects o
 where o.bucket_id = 'receipt-proofs' and o.name = p_file_path
  and (o.owner = u or o.owner_id = u::text);
 if not found then
  raise exception 'The photo upload was not found. Please try again.';
 end if;

 insert into public.receipt_proofs(kind, target_id, document_id, file_path, receiver_name,
  receiver_position, file_size, counted_as_receipt, taken_by)
 values (p_kind, p_target, v_doc, p_file_path, v_name, v_position, v_size, v_receive, u)
 returning id into v_id;
 v_note := 'Received by ' || v_name || coalesce(' (' || v_position || ')', '') ||
  '; photo of the stamped or signed receiving copy saved';

 if v_receive and p_kind = 'route' then
  -- Same as Acknowledge Receipt.
  update public.document_routes set status = 'received', acknowledged_at = now() where id = r.id;
  update public.documents set status = 'received', updated_at = now() where id = r.document_id;
  insert into public.document_events(document_id, route_id, actor_user_id, event_type, note)
  values (r.document_id, r.id, u, 'received_with_photo', v_note);

 elsif v_receive and p_kind = 'district' then
  v_owner := coalesce(d.rightful_owner_id, d.created_by);
  if di.item_status = 'submitted_for_return' then
   -- Same as "Back from the District" when it was not recorded yet.
   update public.district_transmittal_items set item_status = 'ready_for_owner',
    ready_at = now(), ready_by = u where id = di.id;
   insert into public.document_events(document_id, actor_user_id, event_type, note)
   values (d.id, u, 'returned_from_district', 'Physical return from District recorded; ready for rightful owner');
   insert into public.district_transmittal_events(transmittal_id, item_id, actor_id, event_type)
   values (dt.id, di.id, u, 'ready_for_owner');
  end if;
  -- Same as the owner's "Received".
  update public.district_transmittal_items set item_status = 'received_by_owner',
   final_received_at = now(), final_received_by = v_owner where id = di.id;
  update public.documents set status = 'completed', completion_kind = 'returned_owner', updated_at = now()
  where id = d.id;
  update public.document_routes set status = 'withdrawn', processed_at = now()
  where document_id = d.id and status = 'awaiting_ack' and processed_at is null;
  insert into public.document_events(document_id, actor_user_id, event_type, note)
  values (d.id, u, 'district_final_receipt', v_note);
  insert into public.district_transmittal_events(transmittal_id, item_id, actor_id, event_type, details)
  values (dt.id, di.id, u, 'received_by_owner',
   jsonb_build_object('via', 'receipt_photo', 'photo_id', v_id, 'receiver_name', v_name, 'owner_id', v_owner));

 elsif v_receive and p_kind = 'division' then
  v_owner := coalesce(vi.rightful_owner_id, d.created_by, c.submitted_by);
  if v_owner is null then
   raise exception 'This document has no owner yet. Choose its rightful owner first.';
  end if;
  -- Same as the owner's "Document Received".
  update public.division_transmittal_items set division_status = 'received_by_sender',
   return_status = 'returned', final_received_at = now(), final_received_by = v_owner
  where id = vi.id;
  if vi.document_id is not null then
   update public.documents set status = 'completed', updated_at = now() where id = vi.document_id;
   update public.document_routes set status = 'withdrawn', processed_at = now()
   where document_id = vi.document_id and status = 'awaiting_ack' and processed_at is null;
   insert into public.document_events(document_id, actor_user_id, event_type, note)
   values (vi.document_id, u, 'division_final_receipt', v_note);
  end if;
  insert into public.division_transmittal_events(transmittal_id, item_id, actor_id, event_type, details)
  values (vi.transmittal_id, vi.id, u, 'retrieval_owner_received',
   jsonb_build_object('from', vi.division_status, 'to', 'received_by_sender', 'owner_id', v_owner,
    'via', 'receipt_photo', 'photo_id', v_id, 'receiver_name', v_name));
  if not exists (
   select 1 from public.division_transmittal_items j
   where j.transmittal_id = vi.transmittal_id
    and j.division_status not in ('received_by_sender', 'not_for_return', 'cancelled', 'lost')
  ) then
   update public.division_transmittals set status = 'completed', updated_at = now()
   where id = vi.transmittal_id;
  end if;
 end if;

 insert into public.audit_log(actor_user_id, action, entity_type, entity_id, details)
 values (u, case when v_receive then 'receipt_photo_received' else 'receipt_photo_added' end,
  p_kind || '_receipt', p_target::text,
  jsonb_build_object('photo_id', v_id, 'document_id', v_doc, 'receiver_name', v_name));
 return jsonb_build_object('ok', true, 'id', v_id, 'received', v_receive);
end
$function$;

-------------------------------------------------------------------------
-- 5. Reading the photos.
-------------------------------------------------------------------------
CREATE FUNCTION public.i_track_document_receipt_photos(p_document uuid)
RETURNS TABLE(id uuid, kind text, target_id uuid, file_path text, receiver_name text,
 receiver_position text, taken_by_name text, taken_at timestamptz, counted_as_receipt boolean, mine boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT p.id, p.kind, p.target_id, p.file_path, p.receiver_name, p.receiver_position,
  coalesce(nullif(pr.display_name, ''), 'i-TRACK user'), p.taken_at, p.counted_as_receipt,
  p.taken_by = (SELECT auth.uid())
 FROM public.receipt_proofs p
 LEFT JOIN public.profiles pr ON pr.id = p.taken_by
 WHERE p.document_id = p_document AND p.hidden_at IS NULL
  AND coalesce((SELECT private.i_track_receipt_can_see(p.kind, p.target_id)), false)
 ORDER BY p.taken_at DESC
$function$;

CREATE FUNCTION public.i_track_receipt_photos(p_kind text, p_targets uuid[])
RETURNS TABLE(id uuid, kind text, target_id uuid, file_path text, receiver_name text,
 receiver_position text, taken_by_name text, taken_at timestamptz, counted_as_receipt boolean, mine boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
 SELECT p.id, p.kind, p.target_id, p.file_path, p.receiver_name, p.receiver_position,
  coalesce(nullif(pr.display_name, ''), 'i-TRACK user'), p.taken_at, p.counted_as_receipt,
  p.taken_by = (SELECT auth.uid())
 FROM public.receipt_proofs p
 LEFT JOIN public.profiles pr ON pr.id = p.taken_by
 WHERE p.kind = p_kind AND p.target_id = ANY(coalesce(p_targets, '{}'::uuid[]))
  AND cardinality(coalesce(p_targets, '{}'::uuid[])) <= 500
  AND p.hidden_at IS NULL
  AND coalesce((SELECT private.i_track_receipt_can_see(p.kind, p.target_id)), false)
 ORDER BY p.taken_at DESC
$function$;

-- A District administrator may hide a wrong photo (with a reason). The
-- receipt itself stays recorded; the file and the record are kept.
CREATE FUNCTION public.i_track_hide_receipt_photo(p_photo uuid, p_reason text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare
 v public.receipt_proofs%rowtype;
 v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
begin
 if not coalesce((select private.i_track_is_admin()), false) then
  raise exception 'Only a District administrator can remove a receipt photo';
 end if;
 if v_reason is null or length(v_reason) > 300 then
  raise exception 'Give a short reason for removing the photo (300 characters at most)';
 end if;
 select * into v from public.receipt_proofs where id = p_photo and hidden_at is null for update;
 if not found then raise exception 'Photo not found'; end if;
 update public.receipt_proofs set hidden_at = now(), hidden_by = auth.uid(), hidden_reason = v_reason
 where id = v.id;
 insert into public.audit_log(actor_user_id, action, entity_type, entity_id, details)
 values (auth.uid(), 'receipt_photo_hidden', v.kind || '_receipt', v.target_id::text,
  jsonb_build_object('photo_id', v.id, 'reason', v_reason));
 return true;
end
$function$;

-------------------------------------------------------------------------
-- 6. Permissions.
-------------------------------------------------------------------------
REVOKE ALL ON FUNCTION private.i_track_receipt_can_record(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.i_track_receipt_can_add_more(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.i_track_receipt_can_see(text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.i_track_receipt_path_allowed(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.i_track_receipt_can_record(text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.i_track_receipt_can_add_more(text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.i_track_receipt_can_see(text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.i_track_receipt_path_allowed(text, boolean) TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.i_track_record_receipt_photo(text, uuid, text, text, text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.i_track_document_receipt_photos(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.i_track_receipt_photos(text, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.i_track_hide_receipt_photo(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.i_track_record_receipt_photo(text, uuid, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.i_track_document_receipt_photos(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.i_track_receipt_photos(text, uuid[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.i_track_hide_receipt_photo(uuid, text) TO authenticated;
