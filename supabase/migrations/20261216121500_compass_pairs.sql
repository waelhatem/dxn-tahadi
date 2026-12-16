CREATE OR REPLACE FUNCTION public.compass_ten(g text, actor uuid, leader boolean, demo boolean, label text, op text, payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare
 ns text:=case when demo then 'trial:' else 'compass:' end;
 ver int; uid uuid; target uuid; a uuid; item jsonb; w int; ax int; submitted timestamptz;
begin
 if not exists(select from public.compass_gate where digest=encode(sha256(convert_to(g,'UTF8')),'hex')) or actor is null then raise exception 'denied'; end if;
 perform pg_advisory_xact_lock(hashtextextended(ns||actor,0));
 select id into uid from public.app_users where login_no=ns||actor;
 if uid is null then
 insert into public.app_users(login_no,pin_hash,role,display_name,active) values(ns||actor,'!disabled!',case when leader then 'leader' else 'member' end,left(label,90),true) returning id into uid;
 end if;
 select coalesce((select version from public.leadership_assessments where user_id=uid order by created_at desc limit 1),2) into ver;
 if op='start' then
 return jsonb_build_object('version',ver,'groups',(select jsonb_agg(domain order by question_no) from public.compass_map where version=ver),'leader',leader,'demo',demo,'name',label,'uid',uid,
 'questions',(select jsonb_agg(question_text order by question_no) from public.leadership_questions where version=ver),
 'open',(select jsonb_agg(question_text order by question_no) from public.leadership_open_questions where version=ver),
 'people',case when leader then (select jsonb_agg(jsonb_build_object('id',u.id,'name',u.display_name) order by u.display_name) from public.app_users u where u.login_no like ns||'%' and u.id<>uid and exists(select from public.leadership_assessments l where l.user_id=u.id and submitted_at is not null)) end);
 end if;
 target:=coalesce((payload->>'target')::uuid,uid);
 if target<>uid and (not leader or op<>'report' or not exists(select from public.app_users where id=target and login_no like ns||'%')) then raise exception 'denied'; end if;
 select id,submitted_at,version into a,submitted,ver from public.leadership_assessments where user_id=target order by created_at desc limit 1;
 ver:=coalesce(ver,2);
 if op='save' or op='submit' then
 if submitted is not null then raise exception 'locked'; end if;
 if a is null then insert into public.leadership_assessments(user_id,version) values(uid,ver) returning id into a; end if;
 for item in select value from jsonb_array_elements(payload->'items') loop
 ax:=(item->>'n')::int;
 if ax between 1 and 72 and (item->>'v') ~ '^[1-5]$' then
 insert into public.leadership_answers(assessment_id,version,question_no,score) values(a,ver,ax,(item->>'v')::int) on conflict(assessment_id,question_no) do update set score=excluded.score;
 elsif ax between 73 and 78 and jsonb_typeof(item->'v')='string' and length(btrim(item->>'v')) between 1 and 1500 then
 insert into public.leadership_open_answers(assessment_id,version,question_no,answer_text) values(a,ver,ax-72,btrim(item->>'v')) on conflict(assessment_id,question_no) do update set answer_text=excluded.answer_text;
 else raise exception 'invalid'; end if;
 end loop;
 if op='save' then return 'true'; end if;
 if (select count(*) from public.leadership_answers where assessment_id=a)<>72 or (select count(*) from public.leadership_open_answers where assessment_id=a)<>6 then raise exception 'incomplete'; end if;
 update public.leadership_assessments set submitted_at=now() where id=a returning submitted_at into submitted;
 elsif op='tick' then
 w:=(payload->>'week')::int; ax:=(payload->>'axis')::int;
 if submitted is null or w is null or ax is null or w not between 1 and 13 or ax not between 1 and 10 then raise exception 'invalid'; end if;
 if payload->'done'='true'::jsonb then insert into public.compass_checks(assessment_id,week_no,domain) values(a,w,ax) on conflict do nothing;
 else delete from public.compass_checks where assessment_id=a and week_no=w and domain=ax; end if;
 return 'true';
 elsif op is distinct from 'report' then raise exception 'invalid'; end if;
 if submitted is null then
 if target<>uid then raise exception 'denied'; end if;
 return jsonb_build_object('answers', (select jsonb_object_agg(n,v) from
 (select question_no n,to_jsonb(score) v from public.leadership_answers where assessment_id=a union all
 select question_no+72,to_jsonb(answer_text) from public.leadership_open_answers where assessment_id=a) x));
 end if;
 return jsonb_build_object('date',submitted,'source',(select split_part(login_no,':',2) from public.app_users where id=target),
 'summary',jsonb_build_object('assessment_id',a,'version',ver),
 'pairs',case when target=uid then (select jsonb_agg(jsonb_build_object('n',r.question_no,'text',q.question_text,'answer',r.score) order by r.question_no) from public.leadership_answers r join public.leadership_questions q using(version,question_no) where r.assessment_id=a) end,
 'scores',(select jsonb_agg(to_jsonb(z) order by domain) from
 (select m.domain,round((avg(r.score)-1)*25,2) score,array_agg(r.question_no order by r.question_no) questions from public.leadership_answers r join public.compass_map m using(version,question_no) where r.assessment_id=a group by m.domain) z),
 'reflections',case when uid=target then (select jsonb_agg(answer_text order by question_no) from public.leadership_open_answers where assessment_id=a) end,
 'checks',coalesce((select jsonb_agg(jsonb_build_object('week',week_no,'axis',domain)) from public.compass_checks where assessment_id=a),'[]'::jsonb),
 'previous',(select count(*) from public.compass_progress where assessment_id=a));
end $function$
;
revoke all on function public.compass_ten from public,authenticated;
grant execute on function public.compass_ten to anon;

