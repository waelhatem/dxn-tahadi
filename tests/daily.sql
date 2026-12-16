begin;
insert into compass_gate values(encode(sha256(convert_to('only-test','UTF8')),'hex'));
do $$
declare a uuid; actor uuid; s jsonb; r jsonb;
begin
select l.id,split_part(u.login_no,':',2)::uuid into a,actor from leadership_assessments l join app_users u on u.id=l.user_id where u.login_no like 'trial:%' and l.submitted_at is not null limit 1;
select jsonb_build_object('steps',jsonb_agg(i),'baseline','{}'::jsonb) into s from generate_series(1,90)i;
r:=compass_daily('only-test',actor,true,true,true,a,s,'read',null);
assert jsonb_array_length(r->'steps')=90;
begin
 perform compass_daily('only-test',actor,true,true,true,a,null,'complete',2);
 raise exception 'skipped'; exception when others then if sqlerrm<>'sequence' then raise;end if;
end;
for i in 1..90 loop
 r:=compass_daily('only-test',actor,true,true,true,a,null,'complete',i);
 assert jsonb_array_length(r->'marks')=i;
end loop;
r:=compass_daily('only-test',actor,true,true,true,a,null,'read',null);
assert jsonb_array_length(r->'marks')=90;
r:=compass_daily('only-test',actor,true,true,true,a,null,'undo',90);
assert jsonb_array_length(r->'marks')=89;
begin
 perform compass_daily('only-test',gen_random_uuid(),true,true,true,a,null,'read',null);
 raise exception 'leaked'; exception when others then if sqlerrm<>'denied' then raise;end if;
end;
end $$;
select count(*) n from compass_daily_marks;
rollback;
