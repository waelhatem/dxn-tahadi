create function public.dxn_mobile_actor_v1(p_token uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.app_users u where u.id=public.app_current_user_id(p_token)
 and u.active and (u.role='leader' or (u.role='member' and exists(select 1 from public.members m where m.id=u.member_id and trim(m.member_no::text)<>''))))
$$;
CREATE OR REPLACE FUNCTION public.dxn_mobile_record_v1(ticket uuid, code text, applicant text, sponsor text, joined date, kid uuid, packet jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare parent public.dxn_team_members%rowtype;
begin
 if joined is null or joined>current_date+1 or coalesce(length(trim(applicant)),0) not between 3 and 180 or
 jsonb_typeof(packet) is distinct from 'object' or (packet - 'iv' - 'wrapped' - 'data')<>'{}'::jsonb or
 coalesce(packet->>'iv','') !~ '^[A-Za-z0-9+/]{16}$' or length(packet->>'wrapped')<>512 or coalesce(packet->>'wrapped','') !~ '^[A-Za-z0-9+/=]+$' or
 length(packet->>'data') not between 100 and 600000 or coalesce(packet->>'data','') !~ '^[A-Za-z0-9+/=]+$' then raise exception 'invalid receipt'; end if;
 perform pg_advisory_xact_lock(hashtext(code));
 if exists(select 1 from public.dxn_agent_receipts r left join public.dxn_team_members m on r.member_no=m.member_no
 where r.id=ticket and r.member_no=code and r.sponsor_no=sponsor and r.key_id=kid and (m.member_no is null or (m.member_name=trim(applicant) and m.join_date=joined and m.sponsor_member_no=sponsor))) then return false; end if;
 select * into parent from public.dxn_team_members where member_no=sponsor for key share;
 if found then
 insert into public.dxn_team_members(member_no,member_name,sponsor_member_no,sponsor_name,generation,rank,join_date,source,source_updated_at,personal_pv,personal_group_pv,total_group_pv,accumulated_group_pv,accumulated_promotion_pv,diamond_group_pv)
 values(code,trim(applicant),sponsor,parent.member_name,parent.generation+1,'MEM',joined,'agent',now(),0,0,0,0,0,0);
 elsif exists(select 1 from public.dxn_team_members where member_no=code) then
 raise exception 'existing team member';
 end if;
 insert into public.dxn_agent_receipts(id,member_no,sponsor_no,key_id,envelope) values(ticket,code,sponsor,kid,packet);
 return true;
end $function$;
revoke all on function public.dxn_mobile_actor_v1(uuid),public.dxn_mobile_record_v1(uuid,text,text,text,date,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.dxn_mobile_actor_v1(uuid),public.dxn_mobile_record_v1(uuid,text,text,text,date,uuid,jsonb) to service_role;