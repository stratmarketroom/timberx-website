-- Reserve the same row for the pilot, classic bundles and file deletion.
begin;
create function public.lock_bundle_files() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
declare n integer;
begin
 perform 1 from public.lead_files f where f.client_id=new.client_id
 and (f.lead_id=new.lead_id or f.lead_id is null)
 and f.id in (select (x->>'id')::uuid from jsonb_array_elements(new.metadata->'files') x)
 order by f.id for update;
 get diagnostics n=row_count;
 if n=0 or n<>jsonb_array_length(new.metadata->'files') then raise exception 'missing bundle files'; end if;
 return new;
end $$;
create trigger lock_bundle_files before insert on public.lead_events
 for each row when (new.event_type='document_bundle') execute function public.lock_bundle_files();
create function public.crm_remove_file(p_code text,p_file uuid,p_actor text,p_bucket text,p_path text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare l public.leads%rowtype; f public.lead_files%rowtype;
begin
 select * into strict l from public.leads where public_id=p_code and archived_at is null for update;
 select * into f from public.lead_files where id=p_file and client_id=l.client_id and
  (lead_id=l.id or lead_id is null) and storage_bucket=p_bucket and storage_path=p_path for update;
 if not found or nullif(btrim(p_actor),'') is null then return false; end if;
 if exists(select from public.lead_file_shares where file_id=f.id and revoked_at is null and expires_at>clock_timestamp())
 or exists(select from public.lead_events where event_type='document_bundle'
  and metadata->'files' @> jsonb_build_array(jsonb_build_object('id',f.id))
  and coalesce((metadata->>'expiresAt')::timestamptz,'infinity')>clock_timestamp())
 or exists(select from public.lead_files where storage_bucket=p_bucket and storage_path=p_path and id<>f.id)
 then return false; end if;
 delete from public.lead_files where id=f.id;
 insert into public.lead_events(client_id,lead_id,channel,event_type,source_cta,metadata)
 values(l.client_id,l.id,'admin','file_deleted','admin_panel',jsonb_build_object(
 'file_id',f.id,'file_name',f.file_name,'file_type',f.file_type,'file_size',f.file_size,
 'file_category',f.file_category,'storage_bucket',p_bucket,'storage_path',p_path,'actor',p_actor));
 return true;
end $$;
revoke all on function public.crm_remove_file(text,uuid,text,text,text),public.lock_bundle_files() from public,anon,authenticated;
grant execute on function public.crm_remove_file(text,uuid,text,text,text) to service_role;
commit;
