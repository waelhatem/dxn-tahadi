do $$
declare v int;
begin
select count(*) into v from (select assessment_id,axis_no from leadership_development_plan group by 1,2 having count(distinct task)<>13 or count(distinct metric)<>13 or max(end_day)<>90 or min(start_day)<>1) a;
assert v=0;
assert not exists(select from leadership_development_plan where task like '%@%' or metric is null);
end $$;
