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
 who.innerHTML='<div class="row"><b>'+esc(ctx.name)+' · '+(ctx.leader||ctx.comparison?'قائد':'عضو')+'</b><button id="exit">خروج من البوصلة</button></div>'+
 (ctx.leader?'<label>عرض التقرير　<select id="person"><option value="">حسابي</option>'+(ctx.people||[]).map(p=>'<option value="'+p.id+'">'+esc(p.name)+'</option>').join('')+'</select></label>':'')+
 (ctx.comparison?'<p><small>مقارنة خاصة بين إجابات قائد التجربة وملف DXN المؤرخ ١٦ ديسمبر ٢٠٢٦. بيانات التدريب والمتابعة الشخصية غير مرفقة بهذه المقارنة.</small></p>':ctx.demo?'<p><small>حساب تجريبي معزول. استخدم إجابات تجريبية فقط. لا تُعرض نقاط أو تدريبات حقيقية هنا.</small></p>':'');
 $('#exit').onclick=()=>{sessionStorage.removeItem('compassTrial');location.replace('compass.html?enter=1')};
 if(ctx.leader)$('#person').onchange=e=>work(async()=>{const old=target;target=e.target.value;try{await load()}catch(err){e.target.value=target=old;throw err}});
 await load();
}
async function load(){
 const d=await call('report',{target:target||undefined});
 if(d.summary)return report(d);
 answers=d.answers||{};
 const next=Array.from({length:78},(_,i)=>i+1).find(i=>!answers[i])||78;
 page=groups().findIndex(a=>a.includes(next));form();
}
function theme(i){
 const palette=['1255bb 007670','6634b4 2055aa','007366 10568b','a12e62 6532a7','a54413 a02450','1647a8 5643b6','006855 006d8f','7030ae ab225d','125a96 007562','9b3147 913e0f','533eb0 14619c','00665e 254998','243f81 6d37a8'];
 const [a,b]=palette[i].split(' ');
 document.documentElement.style.setProperty('--accent','#'+a);
 document.documentElement.style.setProperty('--end','#'+b);
}
function groups(){
 return domains.map((_,i)=>ctx.groups.flatMap((d,k)=>d===i+1?[k+1]:[])).concat([[73,74,75,76,77,78]]);
}
function form(){
 theme(page);
 const qs=ctx.questions.concat(ctx.open);
 const numbers=groups()[page];
 const count=()=>Object.values(answers).filter(Boolean).length;
 screenBox.innerHTML='<section class="stage"><div class="eyebrow">الجزء '+(page+1)+' من 11</div><div class="row"><h2>'+(domains[page]||'تأملات شخصية')+'</h2><b id="count"></b></div><progress max="78"></progress><small>'+(page<10?'اختر مدى انطباق كل عبارة على ممارستك الحالية.':'إجاباتك النصية خاصة بك. اكتب «لا يوجد» عند عدم وجود ملاحظات.')+' تُحفظ الصفحة عند الانتقال أو الضغط على حفظ.</small></section>'+
 numbers.map(n=>'<div class="question" role="group" aria-labelledby="prompt'+n+'"><div class="prompt" id="prompt'+n+'"><span class="num">'+n+'</span><span>'+esc(qs[n-1])+'</span></div>'+(page===10?'<textarea aria-label="إجابة '+n+'" maxlength="1500" rows="3" name="q'+n+'">'+esc(answers[n]||'')+'</textarea>':'<div class="scale">'+['أبدًا','نادرًا','أحيانًا','غالبًا','دائمًا'].map((s,i)=>'<label><input type="radio" name="q'+n+'" value="'+(i+1)+'" '+(answers[n]==i+1?'checked':'')+'><span>'+s+'</span></label>').join('')+'</div>')+'</div>').join('')+
 '<nav><button id="back" '+(!page?'disabled':'')+'>السابق</button><button id="save">حفظ</button><button class="primary" id="next">'+(page===10?'اعتماد وإصدار التقرير':'التالي ←')+'</button></nav>';
 function progress(){$('#count').textContent=count()+' / 78';$('progress').value=count()}
 progress();
 screenBox.oninput=e=>{if(e.target.name){answers[e.target.name.slice(1)]=e.target.value.trim();progress();$('#save').textContent='حفظ';msg.textContent=''}};
 function move(step){
 const missing=numbers.find(n=>!answers[n]);
 if(step>0&&missing){msg.textContent='أكمل السؤال '+missing;$('[name=q'+missing+']').focus();return}
 const final=page===10&&step>0;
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
 (e.snapshot?'</section>':'<h3>سجل التدريبات</h3>'+e.training.map((t,i)=>'<p>'+['الأساسي','الاحترافي','المالي'][i]+' · '+(t?'مشاهدة '+t.watched+'، اجتياز '+t.passed+'، متوسط أفضل الدرجات '+(t.mean??'—'):'لا توجد بيانات')+'</p>').join('')+'الدروس المكتملة '+esc(e.lessons)+' · خطوات التدريب المكتملة '+esc(e.steps)+'<p>تاريخ تحديث المؤشرات · '+esc(e.asOf?.slice(0,10))+'</p></section>');
}
const pct=x=>x==null?'غير متاح':x+'%';
const choices=['','أبدًا','نادرًا','أحيانًا','غالبًا','دائمًا'];
function contextFor(a,d){
 const x=d.evidence?.dxn,t=d.evidence?.direct;
 const context=[
 'النقاط الشخصية لا تحدد كمية الاستهلاك أو المعرفة بالمنتجات.',
 'لا يفصل الملف مبيعات العملاء عن الاستخدام الشخصي.',
 'عدد المسجلين لا يكشف عدد الدعوات أو العروض.',
 'التسجيل نتيجة محتملة للعرض. لا يتوافر عدد العروض لحساب نسبة التحويل.',
 'لا يتضمن سجل DXN مواعيد المتابعة أو عدد المحادثات.',
 'وجود النقاط لا يثبت اكتمال التأهيل أو تاريخ أول تفعيل.',
 'نشاط المباشرين مؤشر على النتيجة الجماعية، ولا يقيس عدد جلسات القيادة.',
 'الاجتياز يقيس إكمال التدريب فقط. التطبيق يحتاج إلى توثيق.',
 'ملف النقاط لا يسجل إعداد الخطط أو تنفيذ المهام.',
 'لا يمكن استنتاج الدافع أو الانضباط من رتبة أو شهر واحد.'
 ][a.i-1];
 const result=[x?'النقاط الشخصية '+esc(x.personal_pv):'',x?'المجموعة الشخصية '+esc(x.personal_group_pv):'',t?'التسجيلات المباشرة خلال ٣٠ يومًا · '+esc(t.recent):'','','','',x?'إجمالي نقاط المجموعة '+esc(x.total_group_pv):'','','',x?'الرتبة المسجلة '+esc(x.rank):''][a.i-1];
 return (result?result+' · ':'')+context;
}
function report(d){
 theme(0);screenBox.oninput=null;
 const {axes,priorities,readiness,performance,coverage,gap}=d.model;
 const start=new Date(d.date);
 const stamp=t=>Math.floor((+t+10800000)/86400000);
 const week=Math.min(13,Math.max(1,1+Math.floor((stamp(Date.now())-stamp(start))/7)));
 const day=n=>new Date(+start+(n-1)*86400000).toLocaleDateString('ar-IQ',{timeZone:'Asia/Baghdad'});
 const checks=d.checks||[],plan=[];
 for(let w=1;w<=13;w++){
 const previous=checks.filter(c=>c.week===w).map(c=>c.axis);
 for(const i of new Set([...priorities,...previous]))plan.push({i,w,...taskFor(i,w),done:previous.includes(i)});
 }
 const axisCard=a=>{
 const pairs=a.questions.map(n=>d.pairs?.[n-1]).filter(Boolean);
 const note=a.actual==null?'تقييم ذاتي فقط':a.self-a.actual>=20?'النتيجة المسجلة أقل من التقييم الذاتي. راجع الأسباب قبل تحديد الإجراء.':a.actual-a.self>=20?'النتيجة المسجلة أعلى من تقديرك الشخصي.':'الفارق أقل من ٢٠ نقطة.';
 return '<details class="domain"><summary><div class="row"><b>'+a.i+' · '+domains[a.i-1]+'</b><strong>'+(a.actual==null?'ذاتي ':'سجل ')+pct(a.value)+'</strong></div><progress max="100" value="'+a.value+'"></progress><small>ذاتي '+pct(a.self)+'　·　مؤشر السجل '+pct(a.actual)+'</small></summary>'+
 '<p>'+note+'</p><small>وزن المحور '+a.weight+'% · '+a.questions.length+' من الأسئلة'+(a.questions.length<3?' · تغطية محدودة في النسخة القديمة':'')+'</small>'+
 a.sources.map(s=>'<p><b>'+s.source+'</b> · '+esc(s.description)+'</p>').join('')+'<p>'+contextFor(a,d)+'</p>'+
 '<div class="action"><b>خطوة عملية</b><p>'+routes[a.i-1][1]+'</p><small>'+routes[a.i-1][0]+'</small></div>'+
 (pairs.length?'<details><summary>أسئلتي وإجاباتي ('+pairs.length+')</summary>'+pairs.map(p=>'<p><b>'+p.n+' · '+esc(p.text)+'</b><br>'+choices[p.answer]+' · '+(p.answer-1)*25+' من ١٠٠</p>').join('')+'</details>':'')+'</details>';
 };
 const direct=d.evidence?.direct;
 const weak=priorities[0];
 screenBox.innerHTML='<section><div class="row"><h2>تقرير الأداء · ١٠ محاور</h2><small>'+day(1)+'</small></div><div class="tiles">'+tile('الجاهزية الذاتية',pct(readiness))+tile('الأداء المرصود',pct(performance))+tile('الفجوة بالنقاط',gap)+'</div><p>تغطية الأداء المرصود · '+coverage+' من ١٠ محاور. '+(coverage<10?'النتائج جزئية، ولا تمثل تقييمًا شاملًا للنجاح. لا تدخل إجابات العضو في الأداء المرصود.':'')+'</p>'+
 '<details><summary>كيف حُسبت الدرجات؟</summary><p>من أبدًا إلى دائمًا تحصل الإجابة على ٠، ٢٥، ٥٠، ٧٥، ١٠٠. لكل محور متوسط مستقل. الأسئلة المفتوحة لا تضيف نقاطًا.</p><p>وزن بناء الفريق ١٥٪، والعقلية ٥٪، وكل محور آخر ١٠٪. الجاهزية هي المتوسط الذاتي الموزون. الأداء متوسط المؤشرات المتاحة فقط. الفجوة تطرح الأداء من التقييم الذاتي للمحاور المقاسة نفسها.</p><p>السجل وحده يحدد الأداء المرصود. لا ترفع الإجابات الشخصية مؤشر السجل ولا تخفّضه. نبدأ بالمحاور الموثقة المتدنية ثم نستعين بالتقييم الذاتي لاقتراح التدريب عند غياب السجل. هدف تسجيل عضو واحد في ٣٠ يومًا معيار تجريبي للمجتمع، وليس شرطًا من DXN.</p></details></section>'+
 '<section class="stage"><small>الأولوية الأولى · '+(axes[weak-1].actual==null?'تقييم ذاتي ':'سجل ')+pct(axes[weak-1].value)+'</small><h2>'+domains[weak-1]+'</h2><div id="today"></div><button id="jump">فتح مهام الأسبوع</button></section>'+
 evidence(d.evidence)+
 (direct?'<section><h2>مقارنة الإجابات بسجل DXN</h2>'+[4,7].map(i=>{
 const a=axes[i-1],pair=a.questions.map(n=>d.pairs?.[n-1]).find(p=>p&&(/الانتقال من عرض|أتابع أعضاء فريقي/.test(p.text)));
 return '<h3>'+domains[i-1]+'</h3>'+(pair?'<p>'+pair.n+' · '+esc(pair.text)+'<br><b>إجابتك · '+choices[pair.answer]+'</b></p>':'')+'<p>'+esc(a.sources[0]?.description||'لا توجد بيانات كافية')+'</p><small>'+contextFor(a,d)+'</small>';
 }).join('')+'<p>النقاط الموجبة تخص لقطة الملف فقط. تحقّق من فترة المزامنة قبل الحكم على النشاط.</p></section>':'')+
 '<section><h2>المحاور الموثقة ثم التقييم الذاتي</h2><small>افتح المحور لمراجعة الأسئلة والأدلة والتدريب المقترح.</small>'+axes.slice().sort((a,b)=>Number(a.actual==null)-Number(b.actual==null)||a.value-b.value).map(axisCard).join('')+'</section>'+
 (d.reflections?'<details><summary>إجاباتي المفتوحة الخاصة</summary>'+d.reflections.map((v,i)=>'<b>'+esc(ctx.open[i])+'</b><p>'+esc(v)+'</p>').join('')+'</details>':'')+
 '<section><h2>خطة ٩٠ يومًا</h2><p>'+day(1)+' — '+day(90)+'</p><p>أولوياتك · '+priorities.map(i=>domains[i-1]).join('، ')+'</p>'+
 (d.previous?'<small>إنجازات محفوظة في الخطة السابقة · '+d.previous+'، لا تُحتسب ضمن مهام الخطة الجديدة.</small>':'')+
 '<p id="total"></p><progress id="completion" max="'+plan.length+'"></progress>'+
 Array.from({length:13},(_,j)=>'<details id="week'+(j+1)+'" '+(week===j+1?'open':'')+'><summary>الأسبوع '+(j+1)+' · '+weekly[j][0]+'<br><small>من اليوم '+(j*7+1)+' إلى '+Math.min(90,j*7+7)+'</small></summary>'+
 plan.filter(t=>t.w===j+1).map(t=>'<article class="task"><b>'+domains[t.i-1]+'</b><p>'+t.task+'</p><small>معيار الإنجاز · '+t.measure+'</small><small>التدريب · '+t.lesson+'</small><label><input type="checkbox" data-index="'+plan.indexOf(t)+'" '+(target?'disabled ':'')+(t.done?'checked':'')+'> تم التنفيذ</label></article>').join('')+'</details>').join('')+'<button id="print">طباعة التقرير والخطة</button></section>';
 function update(){
 const done=plan.filter(t=>t.done).length;
 $('#total').textContent='المهام المنجزة · '+done+' من '+plan.length;
 $('#completion').value=done;
 const t=plan.find(x=>x.w===week&&!x.done);
 $('#today').innerHTML=t?'<b>إجراء اليوم · '+domains[t.i-1]+'</b><p>'+t.task+'</p><p>معيار الإنجاز · '+t.measure+'</p>':'اكتملت مهام هذا الأسبوع. راجع النتائج قبل الأسبوع التالي.';
 }
 update();
 $('#jump').onclick=()=>{const el=$('#week'+week);el.open=true;el.scrollIntoView()};
 document.querySelectorAll('[data-index]').forEach(el=>el.onchange=()=>work(async()=>{
 const t=plan[el.dataset.index];
 try{await call('tick',{week:t.w,axis:t.i,done:el.checked});t.done=el.checked;update()}catch(e){el.checked=t.done;throw e}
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
