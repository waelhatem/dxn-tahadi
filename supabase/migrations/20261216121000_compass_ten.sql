create table public.compass_map(version int,question_no int,domain int check(domain between 1 and 10),primary key(version,question_no),foreign key(version,question_no) references public.leadership_questions);
create table public.compass_checks(assessment_id uuid references public.leadership_assessments,week_no int check(week_no between 1 and 13),domain int check(domain between 1 and 10),checked_at timestamptz default now(),primary key(assessment_id,week_no,domain));
alter table public.compass_map enable row level security;
alter table public.compass_checks enable row level security;
revoke all on public.compass_map,public.compass_checks from anon,authenticated,public;
insert into public.leadership_open_questions(version,question_no,question_text) select 2,question_no,question_text from public.leadership_open_questions where version=1;
insert into public.leadership_questions(version,question_no,axis_no,question_text) values
(2,1,1,(select question_text from public.leadership_questions where version=1 and question_no=38)),
(2,2,1,'أفرّق في سجلي بين مشترياتي الشخصية وطلبات العملاء.'),
(2,3,1,'أختار المنتجات بحسب احتياجاتي وميزانيتي.'),
(2,4,1,'أراجع ما استخدمته فعليًا قبل تجديد الطلب.'),
(2,5,1,'أقرأ تعليمات الاستخدام والتحذيرات على عبوة المنتج.'),
(2,6,1,'أشرح تجربتي الشخصية دون تعميمها على الآخرين.'),
(2,7,2,(select question_text from public.leadership_questions where version=1 and question_no=37)),
(2,8,2,(select question_text from public.leadership_questions where version=1 and question_no=39)),
(2,9,2,(select question_text from public.leadership_questions where version=1 and question_no=40)),
(2,10,2,(select question_text from public.leadership_questions where version=1 and question_no=41)),
(2,11,2,(select question_text from public.leadership_questions where version=1 and question_no=42)),
(2,12,2,(select question_text from public.leadership_questions where version=1 and question_no=51)),
(2,13,3,'أوثّق المبيعات الفعلية والطلبات المتكررة لكل فترة.'),
(2,14,3,(select question_text from public.leadership_questions where version=1 and question_no=26)),
(2,15,3,(select question_text from public.leadership_questions where version=1 and question_no=27)),
(2,16,3,(select question_text from public.leadership_questions where version=1 and question_no=31)),
(2,17,3,(select question_text from public.leadership_questions where version=1 and question_no=32)),
(2,18,3,(select question_text from public.leadership_questions where version=1 and question_no=33)),
(2,19,4,(select question_text from public.leadership_questions where version=1 and question_no=34)),
(2,20,4,(select question_text from public.leadership_questions where version=1 and question_no=45)),
(2,21,4,(select question_text from public.leadership_questions where version=1 and question_no=46)),
(2,22,4,(select question_text from public.leadership_questions where version=1 and question_no=35)),
(2,23,4,(select question_text from public.leadership_questions where version=1 and question_no=36)),
(2,24,4,'أوضح شروط العضوية والتكاليف قبل طلب التسجيل.'),
(2,25,5,'أتأكد من رغبة المهتم وموافقته قبل تسجيل بياناته.'),
(2,26,5,'أتحقق من اكتمال التسجيل وصدور رقم العضوية.'),
(2,27,5,'أراجع أسباب عدم انتقال المهتمين من العرض إلى التسجيل.'),
(2,28,5,(select question_text from public.leadership_questions where version=1 and question_no=28)),
(2,29,5,(select question_text from public.leadership_questions where version=1 and question_no=29)),
(2,30,5,'أسجل نتيجة كل تواصل في مركز المتابعة.'),
(2,31,6,'أحدد موعد الخطوة التالية بالاتفاق مع المهتم.'),
(2,32,6,'أراجع المواعيد المتأخرة وأعالجها.'),
(2,33,6,'أتوقف عن التواصل عندما يطلب الشخص ذلك.'),
(2,34,6,(select question_text from public.leadership_questions where version=1 and question_no=52)),
(2,35,6,'أتواصل مع العضو الجديد للترحيب وتحديد هدفه.'),
(2,36,6,'أساعد العضو على الدخول إلى المجتمع وبدء أول تدريب.'),
(2,37,7,'أتابع تطبيق أول خطوة عملية مع العضو خلال أسبوعه الأول.'),
(2,38,7,'أراجع تقدم العضو عبر مراحل التأهيل الست.'),
(2,39,7,'أستفسر عن العوائق التي تواجه العضو خلال أول شهر.'),
(2,40,7,(select question_text from public.leadership_questions where version=1 and question_no=2)),
(2,41,7,(select question_text from public.leadership_questions where version=1 and question_no=5)),
(2,42,7,(select question_text from public.leadership_questions where version=1 and question_no=7)),
(2,43,8,(select question_text from public.leadership_questions where version=1 and question_no=10)),
(2,44,8,(select question_text from public.leadership_questions where version=1 and question_no=53)),
(2,45,8,(select question_text from public.leadership_questions where version=1 and question_no=54)),
(2,46,8,(select question_text from public.leadership_questions where version=1 and question_no=60)),
(2,47,8,'أتابع توزيع النشاط بين الخطوط وأساعد الأعضاء على العمل باستقلالية.'),
(2,48,8,(select question_text from public.leadership_questions where version=1 and question_no=61)),
(2,49,9,(select question_text from public.leadership_questions where version=1 and question_no=62)),
(2,50,9,(select question_text from public.leadership_questions where version=1 and question_no=63)),
(2,51,9,(select question_text from public.leadership_questions where version=1 and question_no=64)),
(2,52,9,(select question_text from public.leadership_questions where version=1 and question_no=65)),
(2,53,9,(select question_text from public.leadership_questions where version=1 and question_no=66)),
(2,54,9,(select question_text from public.leadership_questions where version=1 and question_no=8)),
(2,55,10,(select question_text from public.leadership_questions where version=1 and question_no=9)),
(2,56,10,(select question_text from public.leadership_questions where version=1 and question_no=30)),
(2,57,10,(select question_text from public.leadership_questions where version=1 and question_no=67)),
(2,58,10,(select question_text from public.leadership_questions where version=1 and question_no=68)),
(2,59,10,(select question_text from public.leadership_questions where version=1 and question_no=69)),
(2,60,10,(select question_text from public.leadership_questions where version=1 and question_no=70)),
(2,61,11,(select question_text from public.leadership_questions where version=1 and question_no=71)),
(2,62,11,(select question_text from public.leadership_questions where version=1 and question_no=72)),
(2,63,11,(select question_text from public.leadership_questions where version=1 and question_no=1)),
(2,64,11,(select question_text from public.leadership_questions where version=1 and question_no=3)),
(2,65,11,(select question_text from public.leadership_questions where version=1 and question_no=4)),
(2,66,11,(select question_text from public.leadership_questions where version=1 and question_no=11)),
(2,67,12,(select question_text from public.leadership_questions where version=1 and question_no=15)),
(2,68,12,(select question_text from public.leadership_questions where version=1 and question_no=19)),
(2,69,12,(select question_text from public.leadership_questions where version=1 and question_no=20)),
(2,70,12,(select question_text from public.leadership_questions where version=1 and question_no=22)),
(2,71,12,(select question_text from public.leadership_questions where version=1 and question_no=56)),
(2,72,12,(select question_text from public.leadership_questions where version=1 and question_no=59));
insert into public.compass_map values (1,38,1),(1,37,2),(1,39,2),(1,40,2),(1,41,2),(1,42,2),(1,51,2),(1,26,3),(1,27,3),(1,31,3),(1,32,3),(1,33,3),(1,34,3),(1,43,3),(1,44,3),(1,45,3),(1,46,3),(1,47,3),(1,48,3),(1,49,3),(1,50,3),(1,35,4),(1,36,4),(1,28,5),(1,29,5),(1,52,6),(1,2,7),(1,5,7),(1,7,7),(1,10,7),(1,53,7),(1,54,7),(1,60,7),(1,61,8),(1,62,8),(1,63,8),(1,64,8),(1,65,8),(1,66,8),(1,67,9),(1,68,9),(1,69,9),(1,70,9),(1,71,9),(1,72,9),(1,1,10),(1,3,10),(1,4,10),(1,6,10),(1,8,10),(1,9,10),(1,11,10),(1,12,10),(1,13,10),(1,14,10),(1,15,10),(1,16,10),(1,17,10),(1,18,10),(1,19,10),(1,20,10),(1,21,10),(1,22,10),(1,23,10),(1,24,10),(1,25,10),(1,30,10),(1,55,10),(1,56,10),(1,57,10),(1,58,10),(1,59,10),(2,1,1),(2,2,1),(2,3,1),(2,4,1),(2,5,1),(2,6,1),(2,7,2),(2,8,2),(2,9,2),(2,10,2),(2,11,2),(2,12,2),(2,13,2),(2,14,3),(2,15,3),(2,16,3),(2,17,3),(2,18,3),(2,19,3),(2,20,3),(2,21,3),(2,22,4),(2,23,4),(2,24,4),(2,25,4),(2,26,4),(2,27,4),(2,28,5),(2,29,5),(2,30,5),(2,31,5),(2,32,5),(2,33,5),(2,34,6),(2,35,6),(2,36,6),(2,37,6),(2,38,6),(2,39,6),(2,40,7),(2,41,7),(2,42,7),(2,43,7),(2,44,7),(2,45,7),(2,46,7),(2,47,7),(2,48,8),(2,49,8),(2,50,8),(2,51,8),(2,52,8),(2,53,8),(2,54,9),(2,55,9),(2,56,9),(2,57,9),(2,58,9),(2,59,9),(2,60,9),(2,61,9),(2,62,9),(2,63,10),(2,64,10),(2,65,10),(2,66,10),(2,67,10),(2,68,10),(2,69,10),(2,70,10),(2,71,10),(2,72,10);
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
 'scores',(select jsonb_agg(to_jsonb(z) order by domain) from
 (select m.domain,round((avg(r.score)-1)*25,2) score,array_agg(r.question_no order by r.question_no) questions from public.leadership_answers r join public.compass_map m using(version,question_no) where r.assessment_id=a group by m.domain) z),
 'reflections',case when uid=target then (select jsonb_agg(answer_text order by question_no) from public.leadership_open_answers where assessment_id=a) end,
 'checks',coalesce((select jsonb_agg(jsonb_build_object('week',week_no,'axis',domain)) from public.compass_checks where assessment_id=a),'[]'::jsonb),
 'previous',(select count(*) from public.compass_progress where assessment_id=a));
end $function$
;
revoke all on function public.compass_ten from public,authenticated;
grant execute on function public.compass_ten to anon;
