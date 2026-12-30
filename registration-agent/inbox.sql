create table public.dxn_agent_keys(id uuid primary key, spki text not null check(length(spki) between 350 and 1000), singleton boolean unique default true check(singleton) not null);
create table public.dxn_agent_receipts(
 id uuid primary key, member_no text unique not null check(member_no ~ '^[0-9]{9}$'),
 sponsor_no text not null check(sponsor_no ~ '^[0-9]{9}$' and sponsor_no<>member_no),
 activation text not null default 'pending' check(activation in ('pending','active','inactive','unknown')),
 key_id uuid not null references public.dxn_agent_keys(id), envelope jsonb,
 received_at timestamptz not null default now(), imported_at timestamptz,
 check((envelope is null)=(imported_at is not null)));
alter table public.dxn_agent_keys enable row level security;
alter table public.dxn_agent_receipts enable row level security;
revoke all on public.dxn_agent_keys,public.dxn_agent_receipts from public,anon,authenticated,service_role;
grant select,insert on public.dxn_agent_keys to service_role;
grant select,update(envelope,imported_at,activation) on public.dxn_agent_receipts to service_role;
create function public.agent_record_v1(ticket uuid,code text,applicant text,sponsor text,joined date,kid uuid,packet jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare parent public.dxn_team_members%rowtype;
begin
 if joined is null or joined>current_date+1 or coalesce(length(trim(applicant)),0) not between 3 and 180 or
 jsonb_typeof(packet) is distinct from 'object' or (packet - 'iv' - 'wrapped' - 'data')<>'{}'::jsonb or
 coalesce(packet->>'iv','') !~ '^[A-Za-z0-9+/]{16}$' or length(packet->>'wrapped')<>512 or coalesce(packet->>'wrapped','') !~ '^[A-Za-z0-9+/=]+$' or
 length(packet->>'data') not between 100 and 8000 or coalesce(packet->>'data','') !~ '^[A-Za-z0-9+/=]+$' then raise exception 'invalid receipt'; end if;
 perform pg_advisory_xact_lock(hashtext(code));
 if exists(select 1 from public.dxn_agent_receipts r join public.dxn_team_members m on r.member_no=m.member_no
 where r.id=ticket and r.member_no=code and r.sponsor_no=sponsor and r.key_id=kid and m.member_name=trim(applicant) and m.join_date=joined and m.sponsor_member_no=sponsor) then return false; end if;
 select * into strict parent from public.dxn_team_members where member_no=sponsor for key share;
 insert into public.dxn_team_members(member_no,member_name,sponsor_member_no,sponsor_name,generation,rank,join_date,source,source_updated_at,personal_pv,personal_group_pv,total_group_pv,accumulated_group_pv,accumulated_promotion_pv,diamond_group_pv)
 values(code,trim(applicant),sponsor,parent.member_name,parent.generation+1,'MEM',joined,'agent',now(),0,0,0,0,0,0);
 insert into public.dxn_agent_receipts(id,member_no,sponsor_no,key_id,envelope) values(ticket,code,sponsor,kid,packet);
 return true;
end $$;
revoke all on function public.agent_record_v1(uuid,text,text,text,date,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.agent_record_v1(uuid,text,text,text,date,uuid,jsonb) to service_role;