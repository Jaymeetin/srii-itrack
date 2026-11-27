-- v98: the endorsement and transmittal letters can be edited before printing,
-- and the edits are kept with the transmittal so reprints look the same.
-- Edits are stored as short pieces of text keyed by their place in the
-- letter (for example the name of a document, or the person bringing them).
-- Additive only: one new column with an empty default and one function.
-- No existing value is changed.

ALTER TABLE public.division_transmittals
 ADD COLUMN IF NOT EXISTS print_edits jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.division_transmittals
 ADD CONSTRAINT division_transmittals_print_edits_shape
 CHECK (jsonb_typeof(print_edits) = 'object' AND pg_column_size(print_edits) <= 65536);

CREATE FUNCTION public.i_track_save_transmittal_print_edits(p_transmittal uuid, p_edits jsonb)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
declare
 t public.division_transmittals%rowtype;
 k text;
 v jsonb;
 n integer := 0;
begin
 if not coalesce((select private.i_track_is_operator()), false) then
  raise exception 'Approved account required';
 end if;
 select * into t from public.division_transmittals where id = p_transmittal for update;
 if not found then raise exception 'Transmittal not found'; end if;
 if not (t.prepared_by = auth.uid() or t.assigned_submitter = auth.uid()
   or coalesce((select private.i_track_is_admin()), false)) then
  raise exception 'Only the person who prepared or brings this transmittal can save changes to its letters';
 end if;
 if p_edits is null or jsonb_typeof(p_edits) <> 'object' then
  raise exception 'Invalid letter changes';
 end if;
 for k, v in select e.key, e.value from jsonb_each(p_edits) e loop
  n := n + 1;
  if n > 400 or length(k) > 80 or k !~ '^[a-z][a-z0-9.:_-]*$'
    or jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 4000 then
   raise exception 'Invalid letter changes';
  end if;
 end loop;
 if pg_column_size(p_edits) > 60000 then
  raise exception 'The letter changes are too long';
 end if;
 update public.division_transmittals set print_edits = p_edits, updated_at = now() where id = t.id;
 -- Audit log only: a transmittal event would notify everyone on the transmittal.
 insert into public.audit_log(actor_user_id, action, entity_type, entity_id, details)
 values (auth.uid(), 'transmittal_letters_edited', 'division_transmittal', t.id,
  jsonb_build_object('transmittal_number', t.transmittal_number, 'changes', n));
 return true;
end
$function$;
REVOKE ALL ON FUNCTION public.i_track_save_transmittal_print_edits(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.i_track_save_transmittal_print_edits(uuid, jsonb) TO authenticated, service_role;
