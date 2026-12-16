begin;
insert into compass_gate values(encode(sha256(convert_to('temporary-test','UTF8')),'hex'));
do $$
declare u uuid:=gen_random_uuid(); l uuid:=gen_random_uuid(); a jsonb; result jsonb; target jsonb; score int;
begin
for score in 1..5 loop
 u:=gen_random_uuid();
 a:=compass_ten('temporary-test',u,false,true,'TEST','start','{}');
 assert jsonb_array_length(a->'questions')=72 and jsonb_array_length(a->'open')=6;
 target:=jsonb_build_object('target',a->>'uid');
 begin
 perform compass_ten('temporary-test',u,false,true,'TEST','submit','{}');
 raise exception 'accepted incomplete';
 exception when others then if sqlerrm<>'incomplete' then raise; end if; end;
 select jsonb_build_object('items',jsonb_agg(jsonb_build_object('n',n,'v',case when n<=72 then to_jsonb(score) else '"نص تجريبي"'::jsonb end))) into a from generate_series(1,78)n;
 perform compass_ten('temporary-test',u,false,true,'TEST','save',a);
 result:=compass_ten('temporary-test',u,false,true,'TEST','report','{}');
 assert result->'answers'->>'78'='نص تجريبي';
 result:=compass_ten('temporary-test',u,false,true,'TEST','submit','{}');
 assert (result->'summary'->>'version')::int=2;
 assert jsonb_array_length(result->'scores')=10;
 assert (select bool_and((x->>'score')::numeric=(score-1)*25) from jsonb_array_elements(result->'scores') x);
 perform compass_ten('temporary-test',u,false,true,'TEST','tick','{"week":1,"axis":1,"done":true}');
 result:=compass_ten('temporary-test',l,true,true,'TEST','report',target);
 assert result->'checks'->0->>'axis'='1' and result->>'reflections' is null;
 begin
 perform compass_ten('temporary-test',l,false,true,'TEST','report',target);
 raise exception 'accepted cross read';
 exception when others then if sqlerrm<>'denied' then raise; end if; end;
 begin
 perform compass_ten('temporary-test',l,true,true,'TEST','tick',target);
 raise exception 'accepted cross write';
 exception when others then if sqlerrm<>'denied' then raise; end if; end;
end loop;
end $$;
rollback;

