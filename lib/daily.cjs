'use strict';
const {scheduled}=require('./field.cjs');
const indicators=['منتجات استخدمتها فعليًا','طلبات العملاء','الدعوات المقبولة','التسجيلات الجديدة','المتابعات المنجزة','الأعضاء الذين ساعدتهم على البدء','الأعضاء الذين درّبتهم','المهارات التي طبقتها','المواعيد التي التزمت بها','أيام الالتزام'];
function makePlan(d){
 const e=d.evidence||{},f=e.follow,t=e.direct;
 const available=t?Math.max(0,t.measured-t.active):null;
 const batch=n=>n==null?3:Math.min(5,Math.max(0,n));
 const followCount=batch(f?.late||f?.active||available);
 const teamCount=batch(available);
 const priorities=d.model.priorities;
 const order=[...priorities,...d.model.axes.map(a=>a.i).filter(i=>!priorities.includes(i))];
 const steps=[];
 const add=(i,action,metric)=>{
 const n=null;
 steps.push({i,action,metric,n});
 };
 for(let m=0;m<3;m++){
 for(let k=0;k<2;k++){
 for(const i of [...order,...priorities])steps.push(scheduled(steps.length+1,i));
 }
 for(const i of priorities)add(i,'راجع عدد '+indicators[i-1]+' هذا الشهر. '+[
 'راجع ما سجّلته لهذا المحور منذ اليوم الأول. اكتب أين توقفت واختر عائقًا واحدًا لمعالجته.',
 'قارن مؤشر هذا المحور بنتيجة اليوم ٣٠، وحدّد تغييرًا واحدًا لتجربته خلال الشهر الأخير.',
 'قارن نتيجة هذا المحور بخط البداية. اكتب قرارًا بالاستمرار في إجراء واحد وإيقاف آخر.'
 ][m],'مقارنة واحدة أو توثيق غياب القياس');
 add(priorities[0],['راجع مؤشراتك العشرة وحدد ثلاث نتائج فعلية من الشهر الأول واحجز أول جلسة للشهر الثاني.','قارن أرقام الشهرين باستخدام فترتين متماثلتين وحدد أولويتين للشهر الأخير.','راجع المحاور العشرة وقارن النقاط والتسجيلات والمتابعة بالبداية. اختر ثلاثة أهداف للشهر المقبل وحدد موعد مراجعتها.'][m],'مراجعة اليوم '+(30*(m+1))+' وموعد قادم');
 }
 if(steps.length!==90)throw Error('plan');
 return {steps,baseline:{priorities,followCount,teamCount,dxn:e.dxn||null,direct:t||null,follow:f||null,axes:d.model.axes.map(a=>({i:a.i,actual:a.actual,self:a.self}))}};
}
module.exports={makePlan};
