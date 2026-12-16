'use strict';
const $=s=>document.querySelector(s),screenBox=$('#screen'),msg=$('#msg'),who=$('#who');
const axes='الرسالة والدافع|الممارسة القيادية|الرؤية والأهداف|الانضباط|النشاط اليومي|الدعوة والمتابعة|البيع وخدمة العملاء|الحضور الرقمي|بناء الفريق|عقلية النمو|التعلّم والتطوير|التخطيط والتنفيذ'.split('|');
const esc=x=>String(x??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const tile=(title,val)=>'<div>'+title+'<b>'+esc(val)+'</b></div>';
let code=sessionStorage.compassTrial||'',ctx,answers={},page=0,target='',busy=false;
async function call(op,payload={}){
 const r=await fetch('/api/compass',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,payload,code,token:code?null:localStorage.dxn_session})});
 const data=await r.json();
 if(!r.ok)throw Error(({auth:'تحقق من رمز التجربة أو صلاحية جلسة المجتمع.',locked:'سبق اعتماد التقرير. أعد تحميل الصفحة.',incomplete:'أكمل الأسئلة المتبقية.',denied:'لا تملك صلاحية هذا الإجراء.'})[data.error]||'تعذر تنفيذ العملية. تحقق من الاتصال وأعد المحاولة.');
 return data;
}
async function work(fn){
 if(busy)return;
 busy=true;msg.textContent='جارٍ الاتصال…';screenBox.inert=who.inert=true;
 try{await fn();msg.textContent=''}catch(e){msg.textContent=e.message}
 finally{busy=false;screenBox.inert=who.inert=false}
}
function cleanCode(value){
 const cleaned=value.replace(/[\s\u200b-\u200f\u202a-\u202e\u2066-\u2069\uFEFF]/g,'').toLowerCase();
 const matches=cleaned.match(/[a-f0-9]{24}/g)||[];
 return matches.length===1?matches[0]:cleaned;
}
function login(){
 who.innerHTML='';
 screenBox.innerHTML='<section><h2>الدخول إلى التجربة</h2><p>استخدم رمز التجربة الخاص بك. تُحفظ النتائج في قاعدة الاختبار فقط.</p><form class="row"><input required autocomplete="off" dir="ltr" autocapitalize="none" spellcheck="false" type="password" placeholder="رمز التجربة" aria-label="رمز التجربة"><button class="primary">دخول</button></form></section>';
 $('form').onsubmit=e=>{e.preventDefault();code=cleanCode($('input').value);if(!/^[a-f0-9]{24}$/.test(code)){msg.textContent='الصق رمزًا واحدًا فقط من 24 حرفًا ورقمًا.';return}work(start)};
}
async function start(){
 ctx=await call('start');
 if(ctx.questions.length!==72||ctx.open.length!==6)throw Error('نسخة الأسئلة غير مكتملة');
 sessionStorage.compassTrial=code;
 target='';
 who.innerHTML='<div class="row"><b>'+esc(ctx.name)+' · '+(ctx.leader?'قائد':'عضو')+'</b><button id="exit">خروج من البوصلة</button></div>'+
 (ctx.leader?'<label>عرض التقرير　<select id="person"><option value="">حسابي</option>'+(ctx.people||[]).map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label>':'')+
 (ctx.demo?'<p><small>حساب تجريبي معزول. استخدم إجابات تجريبية فقط. لا تُعرض نقاط أو تدريبات حقيقية هنا.</small></p>':'');
 $('#exit').onclick=()=>{sessionStorage.removeItem('compassTrial');location.replace('compass.html?enter=1')};
 if(ctx.leader)$('#person').onchange=e=>work(async()=>{const old=target;target=e.target.value;try{await load()}catch(err){e.target.value=target=old;throw err}});
 await load();
}
async function load(){
 const d=await call('report',{target:target||undefined});
 if(d.summary)return report(d);
 answers=d.answers||{};
 const next=Array.from({length:78},(_,i)=>i+1).find(i=>!answers[i])||78;
 page=Math.floor((next-1)/6);form();
}
function theme(i){
 const palette=['1255bb 007670','6634b4 2055aa','007366 10568b','a12e62 6532a7','a54413 a02450','1647a8 5643b6','006855 006d8f','7030ae ab225d','125a96 007562','9b3147 913e0f','533eb0 14619c','00665e 254998','243f81 6d37a8'];
 const [a,b]=palette[i].split(' ');
 document.documentElement.style.setProperty('--accent','#'+a);
 document.documentElement.style.setProperty('--end','#'+b);
}
function form(){
 theme(page);
 const qs=ctx.questions.concat(ctx.open);
 const numbers=Array.from({length:6},(_,i)=>page*6+i+1);
 const count=()=>Object.values(answers).filter(Boolean).length;
 screenBox.innerHTML='<section class="stage"><div class="eyebrow">الجزء '+(page+1)+' من 13</div><div class="row"><h2>'+(axes[page]||'تأملات شخصية')+'</h2><b id="count"></b></div><progress max="78"></progress><small>'+(page<12?'اختر مدى انطباق كل عبارة على ممارستك الحالية.':'إجاباتك النصية خاصة بك. اكتب «لا يوجد» عند عدم وجود ملاحظات.')+' تُحفظ الصفحة عند الانتقال أو الضغط على حفظ.</small></section>'+
 numbers.map(n=>'<div class="question" role="group" aria-labelledby="prompt'+n+'"><div class="prompt" id="prompt'+n+'"><span class="num">'+n+'</span><span>'+esc(qs[n-1])+'</span></div>'+(page===12?'<textarea aria-label="إجابة '+n+'" maxlength="1500" rows="3" name="q'+n+'">'+esc(answers[n]||'')+'</textarea>':'<div class="scale">'+['أبدًا','نادرًا','أحيانًا','غالبًا','دائمًا'].map((s,i)=>'<label><input type="radio" name="q'+n+'" value="'+(i+1)+'" '+(answers[n]==i+1?'checked':'')+'><span>'+s+'</span></label>').join('')+'</div>')+'</div>').join('')+
 '<nav><button id="back" '+(!page?'disabled':'')+'>السابق</button><button id="save">حفظ</button><button class="primary" id="next">'+(page===12?'اعتماد وإصدار التقرير':'التالي ←')+'</button></nav>';
 function progress(){$('#count').textContent=count()+' / 78';$('progress').value=count()}
 progress();
 screenBox.oninput=e=>{if(e.target.name){answers[e.target.name.slice(1)]=e.target.value.trim();progress();$('#save').textContent='حفظ';msg.textContent=''}};
 function move(step){
 const missing=numbers.find(n=>!answers[n]);
 if(step>0&&missing){msg.textContent='أكمل السؤال '+missing;$('[name=q'+missing+']').focus();return}
 const final=page===12&&step>0;
 if(final&&!confirm('بعد الاعتماد ستصبح الإجابات نهائية. هل تريد إصدار التقرير؟'))return;
 work(async()=>{
 const items=numbers.filter(n=>answers[n]).map(n=>({n,v:answers[n]}));
 const result=await call(final?'submit':'save',{items});
 if(final)return report(result);
 if(step){page+=step;form()}else $('#save').textContent='تم الحفظ ✓';
 });
 }
 $('#back').onclick=()=>move(-1);$('#save').onclick=()=>move(0);$('#next').onclick=()=>move(1);
 window.scrollTo(0,0);
}
function evidence(e){
 if(!e)return '';
 if(e.unavailable)return '<section>تعذر جلب بيانات المجتمع. أعد تحميل التقرير للمحاولة مجددًا.</section>';
 const x=e.dxn;
 return '<section><h2>بيانات DXN</h2>'+(x?'<p>آخر مزامنة لملف الفريق · '+esc(x.source_updated_at?.slice(0,10))+'</p><div class="tiles">'+tile('الرتبة',x.rank)+tile('النقاط الشخصية',x.personal_pv)+tile('المجموعة الشخصية',x.personal_group_pv)+tile('إجمالي المجموعة',x.total_group_pv)+'</div>':'لا يوجد سجل مستورد لهذا الحساب.')+
 '<h3>سجل التدريبات</h3>'+e.training.map((t,i)=>'<p>'+['الأساسي','الاحترافي','المالي'][i]+' · '+(t?'مشاهدة '+t.watched+'، اجتياز '+t.passed+'، متوسط أفضل الدرجات '+(t.mean??'—'):'لا توجد بيانات')+'</p>').join('')+'الدروس المكتملة '+esc(e.lessons)+' · خطوات التدريب المكتملة '+esc(e.steps)+'<p>تاريخ تحديث المؤشرات · '+esc(e.asOf?.slice(0,10))+'</p></section>';
}
function report(d){
 theme(0);
 screenBox.oninput=null;
 const s=d.summary,plan=d.plan||[],gaps=d.gaps||[];
 const date=new Date(d.date);
 const week=Math.min(13,Math.max(1,1+Math.floor((Date.now()-date)/604800000)));
 const day=n=>new Date(date.getTime()+(n-1)*86400000).toLocaleDateString('ar-IQ',{timeZone:'Asia/Baghdad'});
 screenBox.innerHTML='<section><div class="row"><h2>'+esc(s.readiness_level)+'</h2><small>'+day(1)+'</small></div><div class="tiles">'+tile('الجاهزية',s.readiness_score+'%')+tile('التوازن',s.balance_score+'%')+tile('محاور القوة',s.strength_axes?.length||0)+'</div><p>تستند الدرجة إلى التقييم الذاتي. تُعرض نتائج التدريب والنقاط للمقارنة فقط.</p><b>نقاط القوة</b> · '+(s.strength_axes?.map(n=>axes[n-1]).join('، ')||'لم يبلغ أي محور ٧٥٪ بعد')+
 '<details><summary>درجات المحاور الاثني عشر</summary>'+d.axes.map((v,i)=>'<div class="row">'+axes[i]+'<b>'+v+'%</b></div><progress value="'+v+'" max="100"></progress>').join('')+'</details><h3>الفجوات التشخيصية</h3>'+(gaps.map(x=>'<p>'+esc(x.diagnosis)+' · '+x.gap+' نقطة</p>').join('')||'لم تظهر فجوة وفق معايير التشخيص.')+'</section>'+evidence(d.evidence)+(d.check?'<section>فحص اتصالات القراءة · '+d.check.filter(Boolean).length+' / '+d.check.length+'</section>':'')+
 (d.reflections?'<details><summary>إجاباتي الخاصة</summary>'+d.reflections.map((x,i)=>'<b>'+esc(ctx.open[i])+'</b><p>'+esc(x)+'</p>').join('')+'</details>':'')+
 '<section><h2>خطة '+(Math.min(...d.axes)>=75?'المحافظة على المستوى':'التطوير الشخصي')+' · ٩٠ يومًا</h2><p>'+day(1)+' — '+day(90)+'</p><b id="total"></b><progress id="completion" max="'+plan.length+'"></progress>'+
 Array.from({length:13},(_,i)=>{
 const tasks=plan.filter(t=>t.week_no===i+1),first=tasks[0];
 return first?'<details '+(week===i+1?'open':'')+'><summary>الأسبوع '+(i+1)+' · '+esc(first.phase)+' · الأيام '+first.start_day+'–'+first.end_day+'</summary>'+tasks.map(t=>'<label class="task"><input type="checkbox" data-index="'+plan.indexOf(t)+'" '+(target?'disabled ':'')+(t.done?'checked':'')+'> <b>'+axes[t.axis_no-1]+'</b> · '+esc(t.task)+'<small>القياس · '+esc(t.metric)+'</small></label>').join('')+'</details>':'';
 }).join('')+'<button id="print">طباعة التقرير والخطة</button></section>';
 function update(){const done=plan.filter(t=>t.done).length;$('#total').textContent='المهام المنجزة　'+done+' / '+plan.length;$('#completion').value=done}
 update();
 document.querySelectorAll('[data-index]').forEach(el=>el.onchange=()=>work(async()=>{
 const t=plan[el.dataset.index];
 try{await call('tick',{week:t.week_no,axis:t.axis_no,done:el.checked});t.done=el.checked;update()}catch(e){el.checked=t.done;throw e}
 }));
 $('#print').onclick=()=>{const closed=[...document.querySelectorAll('details:not([open])')];closed.forEach(x=>x.open=true);window.print();closed.forEach(x=>x.open=false)};
 window.scrollTo(0,0);
}
const invite=location.hash.match(/^#trial=([a-f0-9]{24})$/i);
if(invite){
 code=invite[1].toLowerCase();
 history.replaceState(null,'',location.pathname);
}
if(location.search.includes('enter')||(!code&&!localStorage.dxn_session))login();
else work(async()=>{try{await start()}catch(e){login();throw e}});
