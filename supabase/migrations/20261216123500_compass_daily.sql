create table public.compass_daily_plans (
 assessment_id uuid references public.leadership_assessments(id),
 private_snapshot boolean not null default false,
 started date not null default (now() at time zone 'Asia/Baghdad')::date,
 steps jsonb not null check(jsonb_array_length(steps)=90),
 baseline jsonb not null,
 primary key(assessment_id,private_snapshot)
);
create table public.compass_daily_marks(
 assessment_id uuid,private_snapshot boolean,day_number int check(day_number between 1 and 90),
 completed_at timestamptz not null default now(),
 primary key(assessment_id,private_snapshot,day_number),
 foreign key(assessment_id,private_snapshot) references public.compass_daily_plans
);
alter table public.compass_daily_plans enable row level security;
alter table public.compass_daily_marks enable row level security;
revoke all on public.compass_daily_plans,public.compass_daily_marks from public,anon,authenticated;
create function public.compass_daily(g text,actor uuid,leader boolean,demo boolean,private_view boolean,aid uuid,seed jsonb,cmd text,step_no int)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare login text; ns text:=case when demo then 'trial:' else 'compass:' end; mine boolean; total int; result jsonb;
begin
 if actor is null or not exists(select from public.compass_gate where digest=encode(sha256(convert_to(g,'UTF8')),'hex')) then raise exception 'denied'; end if;
 select u.login_no into login from public.leadership_assessments a join public.app_users u on u.id=a.user_id where a.id=aid and a.submitted_at is not null;
 mine:=login=ns||actor;
 if login is null or login not like ns||'%' or (not mine and (not leader or cmd<>'read')) or (private_view and not (mine and demo and leader)) then raise exception 'denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(aid::text,1));
 if cmd='read' then
 if mine and seed is not null then
 insert into public.compass_daily_plans(assessment_id,private_snapshot,steps,baseline)
 values(aid,private_view,seed->'steps',seed->'baseline') on conflict do nothing;
 end if;
 elsif cmd in ('complete','undo') then
 select count(*) into total from public.compass_daily_marks where assessment_id=aid and private_snapshot=private_view;
 if step_no is null or step_no not between 1 and 90 then raise exception 'invalid'; end if;
 if cmd='complete' then
 if step_no<>total+1 then raise exception 'sequence'; end if;
 insert into public.compass_daily_marks(assessment_id,private_snapshot,day_number) values(aid,private_view,step_no);
 else
 if step_no<>total then raise exception 'sequence'; end if;
 delete from public.compass_daily_marks where assessment_id=aid and private_snapshot=private_view and day_number=step_no;
 end if;
 else raise exception 'invalid'; end if;
 select jsonb_build_object('started',p.started,'steps',p.steps,'baseline',p.baseline,
 'marks',coalesce((select jsonb_agg(m.completed_at order by m.day_number) from public.compass_daily_marks m where m.assessment_id=aid and m.private_snapshot=private_view),'[]'::jsonb))
 into result from public.compass_daily_plans p where p.assessment_id=aid and p.private_snapshot=private_view;
 return coalesce(result,'{}'::jsonb);
end $$;
revoke all on function public.compass_daily from public,authenticated;
grant execute on function public.compass_daily to anon;
