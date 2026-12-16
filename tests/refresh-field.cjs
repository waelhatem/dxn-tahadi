// Generate a preview-only data migration. Preserve every marked step, even on reruns.
const {field}=require('../lib/field.cjs');
const list=[];
for(let i=1;i<=10;i++)for(let j=0;j<6;j++)for(const extra of [false,true]){
 list.push('('+[i,j,extra].join(',')+",'"+JSON.stringify(field(i,j,extra)).replaceAll("'","''")+"'::jsonb)");
}
console.log(`with cards(domain,slot,extra,card) as (values ${list.join(',\n')})
update public.compass_daily_plans p set steps=(
select jsonb_agg(case when m.day_number is not null or c.card is null then t else c.card end order by k)
from jsonb_array_elements(p.steps) with ordinality a(t,k)
left join cards c on c.domain=(t->>'i')::int and (k-1)%30<26
 and c.slot=((k-1)/30)*2+((k-1)%30)/13 and c.extra=(((k-1)%30)%13>=10)
left join public.compass_daily_marks m on m.assessment_id=p.assessment_id and m.private_snapshot=p.private_snapshot and m.day_number=k)
where jsonb_array_length(p.steps)=90 and not exists (select from jsonb_array_elements(p.steps) v where v->>'field'='true')
returning private_snapshot,jsonb_array_length(steps) as total;`);
