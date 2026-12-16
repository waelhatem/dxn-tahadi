-- Preview only. Provision a single SHA-256 digest independently of the source tree.
create table public.compass_gate(digest text primary key);
create table public.compass_progress(
 assessment_id uuid references public.leadership_assessments on delete cascade,
 week_no int check(week_no between 1 and 13),axis_no int check(axis_no between 1 and 12),
 primary key(assessment_id,week_no,axis_no));
alter table public.compass_gate enable row level security;
alter table public.compass_progress enable row level security;
revoke all on public.compass_gate,public.compass_progress from public,anon,authenticated;
create function public.compass_preview(g text, actor uuid, leader boolean, demo boolean, label text, op text, payload jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 ns text:=case when demo then 'trial:' else 'compass:' end;
 uid uuid; target uuid; a uuid; item jsonb; w int; ax int; submitted timestamptz;
begin
 if not exists(select from public.compass_gate where digest=encode(sha256(convert_to(g,'UTF8')),'hex')) or actor is null then raise exception 'denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(ns||actor,0));
 select id into uid from public.app_users where login_no=ns||actor;
 if uid is null then
 insert into public.app_users(login_no,pin_hash,role,display_name,active) values(ns||actor,'!disabled!',case when leader then 'leader' else 'member' end,left(label,90),true) returning id into uid;
 end if;
 if op='start' then
 return jsonb_build_object('leader',leader,'demo',demo,'name',label,'uid',uid,
 'questions',(select jsonb_agg(question_text order by question_no) from public.leadership_questions where version=1),
 'open',(select jsonb_agg(question_text order by question_no) from public.leadership_open_questions where version=1),
 'people',case when leader then (select jsonb_agg(jsonb_build_object('id',u.id,'name',u.display_name) order by u.display_name) from public.app_users u where u.login_no like ns||'%' and u.id<>uid and exists(select from public.leadership_assessments l where l.user_id=u.id and submitted_at is not null)) end);
 end if;
 target:=coalesce((payload->>'target')::uuid,uid);
 if target<>uid and (not leader or op<>'report' or not exists(select from public.app_users where id=target and login_no like ns||'%')) then raise exception 'denied'; end if;
 select id,submitted_at into a,submitted from public.leadership_assessments where user_id=target and version=1 order by created_at desc limit 1;
 if op='save' or op='submit' then
 if submitted is not null then raise exception 'locked'; end if;
 if a is null then insert into public.leadership_assessments(user_id,version) values(uid,1) returning id into a; end if;
 for item in select value from jsonb_array_elements(payload->'items') loop
 ax:=(item->>'n')::int;
 if ax between 1 and 72 and (item->>'v') ~ '^[1-5]$' then
 insert into public.leadership_answers(assessment_id,version,question_no,score) values(a,1,ax,(item->>'v')::int) on conflict(assessment_id,question_no) do update set score=excluded.score;
 elsif ax between 73 and 78 and jsonb_typeof(item->'v')='string' and length(btrim(item->>'v')) between 1 and 1500 then
 insert into public.leadership_open_answers(assessment_id,version,question_no,answer_text) values(a,1,ax-72,btrim(item->>'v')) on conflict(assessment_id,question_no) do update set answer_text=excluded.answer_text;
 else raise exception 'invalid'; end if;
 end loop;
 if op='save' then return 'true'; end if;
 if (select count(*) from public.leadership_answers where assessment_id=a)<>72 or (select count(*) from public.leadership_open_answers where assessment_id=a)<>6 then raise exception 'incomplete'; end if;
 update public.leadership_assessments set submitted_at=now() where id=a returning submitted_at into submitted;
 elsif op='tick' then
 w:=(payload->>'week')::int; ax:=(payload->>'axis')::int;
 if not exists(select from public.leadership_development_plan where assessment_id=a and week_no=w and axis_no=ax) then raise exception 'invalid'; end if;
 if payload->'done'='true'::jsonb then insert into public.compass_progress values(a,w,ax) on conflict do nothing;
 else delete from public.compass_progress where assessment_id=a and week_no=w and axis_no=ax; end if;
 return 'true';
 elsif op is distinct from 'report' then raise exception 'invalid'; end if;
 if submitted is null then
 if target<>uid then raise exception 'denied'; end if;
 return jsonb_build_object('answers', (select jsonb_object_agg(n,v) from
 (select question_no n,to_jsonb(score) v from public.leadership_answers where assessment_id=a union all
 select question_no+72,to_jsonb(answer_text) from public.leadership_open_answers where assessment_id=a) x));
 end if;
 return jsonb_build_object('date',submitted,'source',(select split_part(login_no,':',2) from public.app_users where id=target),
 'summary',(select to_jsonb(s) from public.leadership_integrated_report s where assessment_id=a),
 'axes',(select jsonb_agg(axis_score order by axis_no) from public.leadership_axis_scores where assessment_id=a),
 'gaps',(select jsonb_agg(to_jsonb(x) order by gap desc) from public.leadership_diagnostic_gaps x where assessment_id=a),
 'reflections',case when uid=target then (select jsonb_agg(answer_text order by question_no) from public.leadership_open_answers where assessment_id=a) end,
 'plan',(select jsonb_agg(to_jsonb(p)||jsonb_build_object('done',c.week_no is not null) order by p.week_no,p.priority_rank)
 from public.leadership_development_plan p left join public.compass_progress c using(assessment_id,week_no,axis_no) where p.assessment_id=a));
end $$;
revoke all on function public.compass_preview from public,authenticated;
grant execute on function public.compass_preview to anon;
