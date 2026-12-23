-- Install before enabling TIMBERX_CRM_SIMPLE_LIST. No table changes.
begin;
create or replace function public.crm_list_action(p_code text,p_actor text,p_data jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare
 l public.leads%rowtype;
 proposed public.leads%rowtype;
 w public.lead_work_history%rowtype;
 op text:=p_data->>'op';
 patch jsonb:=p_data->'patch';
 reason text:=nullif(btrim(p_data->>'reason'),'');
 changed text[];
 versions uuid[];
 previous jsonb;
begin
 select * into strict l from public.leads where public_id=p_code and archived_at is null for update;
 if nullif(btrim(p_actor),'') is null or l.client_id is distinct from (p_data->>'client')::uuid then
   raise exception 'invalid request';
 end if;
 if op in ('finish','undo') then
   select * into strict w from public.lead_work_history where lead_id=l.id and task_id=(p_data->>'task')::uuid
   order by created_at desc,id desc limit 1;
   if w.id is distinct from (p_data->>'version')::uuid or
      (op='undo' and (w.kind<>'finish' or w.actor<>p_actor or w.created_at<clock_timestamp()-interval '2 minutes')) or
      (op='finish' and w.kind='finish') then
     raise exception 'stale task' using errcode='40001';
   end if;
   -- An edit reopens the same task and preserves the original finish in history.
   insert into public.lead_work_history(lead_id,kind,task_id,title,owner_name,due_at,actor)
   values(l.id,case when op='undo' then 'edit' else 'finish' end,w.task_id,w.title,w.owner_name,w.due_at,p_actor)
   returning id into w.id;
   return jsonb_build_object('version',w.id);
 end if;
 if op is distinct from 'close' or l.updated_at is distinct from (p_data->>'version')::timestamptz then
   raise exception 'stale lead' using errcode='40001';
 end if;
 if coalesce(patch->>'status','') not in ('won','lost') or patch->>'status'=l.status::text
    or (patch->>'status'='lost' and (reason is null or length(reason)>1200 or patch ?| array['won_amount','won_currency']))
    or (patch->>'status'='won' and (coalesce((patch->>'won_amount')::numeric,0)<=0 or coalesce(patch->>'won_currency','') not in ('UAH','USD','EUR'))) then
    raise exception 'invalid closure';
 end if;
 select array_agg(k),jsonb_object_agg(k,to_jsonb(l)->k) into changed,previous from jsonb_object_keys(patch) k;
 if not changed <@ array['status','won_amount','won_currency','priority','assigned_to','assigned_at','project_title','location','scale','timeline','product_interest','product_interest_other','project_type'] then raise exception 'unexpected fields'; end if;
 proposed:=jsonb_populate_record(l,patch);
 if p_data ? 'finish' then
   select array_agg(id order by id) into versions from (
     select distinct on (task_id) id,kind from public.lead_work_history where lead_id=l.id and task_id is not null
     order by task_id,created_at desc,id desc
   ) a where kind<>'finish';
   if versions is distinct from (select array_agg(v::uuid order by v::uuid) from jsonb_array_elements_text(p_data->'finish') v) then
     raise exception 'stale tasks' using errcode='40001';
   end if;
   insert into public.lead_work_history(lead_id,kind,task_id,title,owner_name,due_at,actor)
   select l.id,'finish',task_id,title,owner_name,due_at,p_actor from public.lead_work_history where lead_id=l.id and id=any(versions);
 end if;
 update public.leads set status=proposed.status,won_amount=proposed.won_amount,won_currency=proposed.won_currency,
 priority=proposed.priority,assigned_to=proposed.assigned_to,assigned_at=proposed.assigned_at,
 project_title=proposed.project_title,location=proposed.location,scale=proposed.scale,timeline=proposed.timeline,
 product_interest=proposed.product_interest,product_interest_other=proposed.product_interest_other,project_type=proposed.project_type,
 updated_at=clock_timestamp() where id=l.id;
 insert into public.lead_events(client_id,lead_id,event_type,channel,source_cta,metadata)
 values(l.client_id,l.id,'lead_updated','admin','admin_panel',jsonb_build_object('changed_fields',changed,'before',previous,'after',patch,'note',reason,'actor',p_actor));
 return jsonb_build_object('updated',true);
end
$$;
revoke all on function public.crm_list_action(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.crm_list_action(text,text,jsonb) to service_role;
commit;
