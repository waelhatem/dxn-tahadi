'use strict';
const weights=[10,10,10,10,10,10,15,10,10,5];
const ratio=(n,d)=>d>0?Math.min(100,100*n/d):null;
const mean=items=>{
 const valid=items.filter(([v,w])=>Number.isFinite(v)&&w>0);
 return valid.length?Math.round(valid.reduce((a,[v,w])=>a+v*w,0)*100/valid.reduce((a,[v,w])=>a+w,0))/100:null;
};
function directStats(rows,no,stamp){
 if(!stamp||!Array.isArray(rows)||rows.length>=1000)return null;
 const date=Date.parse(new Date(Date.parse(stamp)+10800000).toISOString().slice(0,10));
 const direct=rows.filter(x=>x.sponsor_member_no===no);
 const recent=direct.filter(x=>x.join_date&&date>=Date.parse(x.join_date)&&date-Date.parse(x.join_date)<30*86400000);
 const measured=direct.filter(x=>x.personal_pv!=null);
 return {direct:direct.length,measured:measured.length,active:measured.filter(x=>Number(x.personal_pv)>0).length,recent:direct.some(x=>!x.join_date)?null:recent.length};
}
function followStats(rows,id){
 if(!Array.isArray(rows))return null;
 const own=rows.filter(x=>x.assigned_user_id===id);
 const active=own.filter(x=>['active','interested','deferred'].includes(x.status));
 const trainees=own.filter(x=>x.kind==='new_member'&&!['blocked','refused'].includes(x.status));
 return {active:active.length,scheduled:active.filter(x=>x.next_due_at&&Date.parse(x.next_due_at)>=Date.now()).length,
 late:active.filter(x=>x.next_due_at&&Date.parse(x.next_due_at)<Date.now()).length,
 trainees:trainees.length,lastStage:trainees.filter(x=>x.stage===5).length};
}
function analyze(d){
 const e=d.evidence||{}, f=e.follow,t=e.direct;
 const metrics=weights.map(()=>[]);
 function add(i,source,weight,value,description){if(Number.isFinite(value))metrics[i-1].push({source,weight,value:mean([[value,1]]),description})}
 if(t){
 if(t.recent!=null)add(4,'DXN',40,ratio(t.recent,1),'المباشرون الجدد خلال ٣٠ يومًا حتى تاريخ الملف · '+t.recent+' من هدف تجريبي قدره ١');
 add(7,'DXN',40,ratio(t.active,t.measured),'مباشرون بنقاط شخصية موجبة · '+t.active+' من '+t.measured+' قابلين للقياس من أصل '+t.direct);
 }
 if(f){
 add(5,'مركز المتابعة',25,ratio(f.scheduled,f.active),'الحالات المفتوحة ذات الموعد غير المتأخر · '+f.scheduled+' من '+f.active+'، المتأخرة '+f.late);
 add(6,'مركز المتابعة',25,ratio(f.lastStage,f.trainees),'الأعضاء الجدد الذين بلغوا المرحلة الأخيرة · '+f.lastStage+' من '+f.trainees);
 }
 const courses=(e.training||[]).filter(x=>x&&x.total>0);
 if(courses.length){
 const passed=courses.reduce((a,c)=>a+c.passed,0),total=courses.reduce((a,c)=>a+c.total,0);
 add(8,'الأكاديمية',15,ratio(passed,total),'الاجتياز في المسارات ذات السجلات · '+passed+' من '+total);
 }
 const axes=d.scores.map(({domain:i,score,questions})=>{
 const sources=metrics[i-1],parts=sources.map(m=>[m.value,m.weight]);
 return {i,questions,self:score,weight:weights[i-1],sources,actual:mean(parts),value:mean(parts)??score};
 });
 const avg=(key,rows=axes)=>mean(rows.map(a=>[a[key],a.weight]));
 const measured=axes.filter(a=>a.actual!=null);
 const priorities=axes.slice().sort((a,b)=>Number(a.actual==null)-Number(b.actual==null)||a.value-b.value||b.weight-a.weight||a.i-b.i).slice(0,3).map(a=>a.i);
 return {axes,priorities,readiness:avg('self'),performance:avg('actual'),coverage:measured.length,
 gap:measured.length?mean([[avg('self',measured)-avg('actual'),1]]):null};
}
module.exports={analyze,directStats,followStats};
