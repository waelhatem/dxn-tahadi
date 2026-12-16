begin;
create table if not exists public.dxn_monthly_performance (
 member_no text not null, performance_month date not null,
 sponsor_member_no text, rank text, dxn_status text, join_date date,
 personal_pv numeric, personal_group_pv numeric, total_group_pv numeric,
 accumulated_group_pv numeric, accumulated_promotion_pv numeric, diamond_group_pv numeric,
 accumulated_group_pv_masked boolean not null default false,
 accumulated_promotion_pv_masked boolean not null default false,
 diamond_group_pv_masked boolean not null default false,
 captured_at timestamptz not null default now(),
 primary key(member_no,performance_month),
 check(extract(day from performance_month)=1)
);
alter table public.dxn_monthly_performance enable row level security;
revoke all on public.dxn_monthly_performance from public,anon,authenticated;
create index if not exists dxn_monthly_performance_month_idx on public.dxn_monthly_performance(performance_month,sponsor_member_no);
create or replace function public.capture_dxn_monthly_performance()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
begin
 if new.source is distinct from 'excel_sync' then return new; end if;
 if tg_op='UPDATE' then
   if new.source_updated_at is not distinct from old.source_updated_at then return new; end if;
 end if;
 if new.source_updated_at is null then return new; end if;
 insert into public.dxn_monthly_performance values(
 new.member_no,date_trunc('month',new.source_updated_at at time zone 'Asia/Baghdad')::date,
 new.sponsor_member_no,new.rank,new.dxn_status,new.join_date,
 new.personal_pv,new.personal_group_pv,new.total_group_pv,
 case when new.accumulated_group_pv_masked then null else new.accumulated_group_pv end,
 case when new.accumulated_promotion_pv_masked then null else new.accumulated_promotion_pv end,
 case when new.diamond_group_pv_masked then null else new.diamond_group_pv end,
 coalesce(new.accumulated_group_pv_masked,false),coalesce(new.accumulated_promotion_pv_masked,false),
 coalesce(new.diamond_group_pv_masked,false),new.source_updated_at)
 on conflict(member_no,performance_month) do update set
 sponsor_member_no=excluded.sponsor_member_no,rank=excluded.rank,dxn_status=excluded.dxn_status,join_date=excluded.join_date,
 personal_pv=excluded.personal_pv,personal_group_pv=excluded.personal_group_pv,total_group_pv=excluded.total_group_pv,
 accumulated_group_pv=excluded.accumulated_group_pv,accumulated_promotion_pv=excluded.accumulated_promotion_pv,diamond_group_pv=excluded.diamond_group_pv,
 accumulated_group_pv_masked=excluded.accumulated_group_pv_masked,accumulated_promotion_pv_masked=excluded.accumulated_promotion_pv_masked,diamond_group_pv_masked=excluded.diamond_group_pv_masked,captured_at=excluded.captured_at
 where excluded.captured_at>=dxn_monthly_performance.captured_at;
 return new;
end; $$;
revoke all on function public.capture_dxn_monthly_performance() from public,anon,authenticated;
drop trigger if exists capture_dxn_monthly_performance on public.dxn_team_members;
create trigger capture_dxn_monthly_performance after insert or update on public.dxn_team_members for each row execute function public.capture_dxn_monthly_performance();
commit;
