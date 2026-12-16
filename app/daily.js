'use strict';
function renderDaily(p,d){
 const box=$('#daily');
 if(!p.steps){box.innerHTML='<section>لم يبدأ صاحب التقرير خطته بعد.</section>';return}
 const {steps,marks,baseline:b}=p,done=marks.length,current=steps[done],e=d.evidence||{};
 const planned=n=>new Date(Date.parse(p.started)+n*86400000).toLocaleDateString('ar-IQ',{timeZone:'Asia/Baghdad'});
 const batch=(n,i)=>n==null?'':n===0?'لا توجد دفعة مؤهلة في السجل. نفّذ محاكاة مع زميل وسجّلها كتدريب فقط.':'العدد المقترح لهذه الدفعة · '+n+' من '+(i===5?'الحالات التي وافقت على التواصل':'المباشرين الراغبين في الدعم')+' أو المتاح منهم.';
 const stats=()=>{
 const lines=[['النقاط الشخصية',b.dxn?.personal_pv,e.dxn?.personal_pv],['المجموعة الشخصية',b.dxn?.personal_group_pv,e.dxn?.personal_group_pv],['إجمالي المجموعة',b.dxn?.total_group_pv,e.dxn?.total_group_pv],['المباشرون',b.direct?.direct,e.direct?.direct],['مباشرون بنقاط موجبة',b.direct?.active,e.direct?.active],['تسجيلات آخر ٣٠ يومًا',b.direct?.recent,e.direct?.recent],['المواعيد المتأخرة',b.follow?.late,e.follow?.late]];
 return '<h3>سجل DXN والمتابعة</h3><small>تاريخ ملف البداية '+esc(b.dxn?.source_updated_at?.slice(0,10))+' · آخر ملف '+esc(e.dxn?.source_updated_at?.slice(0,10))+'</small><table><tr><th>المؤشر</th><th>البداية</th><th>آخر قراءة</th></tr>'+lines.map(([k,a,v])=>'<tr><td>'+k+'</td><td>'+esc(a)+'</td><td>'+esc(v)+'</td></tr>').join('')+'</table><small>الشرطة تعني أن البيانات غير متاحة. لا تضيف علامة الإنجاز نقاطًا. '+(e.snapshot?'هذه مقارنة ثابتة مع ملف ١٦ ديسمبر، وليست مزامنة حية.':'تتحدث القراءة عند إعادة فتح التقرير بحساب المجتمع.')+'</small>';
 };
 function advice(i){
 const a=d.model.axes[i-1],t=e.direct,f=e.follow;
 const tips=[
 'دوّن ما تستهلكه فعليًا بصورة مستقلة عن نقاط الحساب. تجنّب شراء ما لا تحتاج إليه.',
 'تابع عميلين راغبين وسجّل الطلبات الفعلية والمتكررة في سجل المبيعات.',
 'ابدأ بخمسة مهتمين، واستأذن قبل الدعوة. سجّل عدد العروض المقبولة.',
 'راجع آخر ثلاثة عروض. حدّد العائق، واتفق على خطوة تالية مع كل راغب. راجع التسجيلات الجديدة بعد تحديث الملف.',
 'ابدأ بمن وعدتهم بالمتابعة ثم المواعيد القريبة. اسأل كل شخص عن العائق، وسجّل النتيجة وموعدًا جديدًا بموافقته. استبعد الرافضين والمحظورين.',
 'اختر عضوًا جديدًا وراجع المراحل الست معه. نفّذا أول مرحلة ناقصة ثم راجعا تقدمه بعد أسبوع.',
 'راجع بيانات المباشرين قبل التواصل. اسأل الراغبين عن سبب التعثر وحدد تدريبًا أو موعد دعم لكل عضو. لا تفترض أن غياب النقاط يعني غياب العمل.',
 'ابدأ بأول تدريب ناقص وطبّق فكرة واحدة بعد كل درس. قارن عدد الدروس المجتازة شهريًا.',
 'دوّن ثلاث مهام في التقويم مع ساعة محددة لكل منها، ثم احسب المنجز من المخطط أسبوعيًا.',
 'احجز عشرين دقيقة بلا مشتتات في خمسة أيام وسجّل عدد الأيام التي التزمت فيها.'
 ];
 const n=i===5?b.followCount:i===7?b.teamCount:null;
 return '<h3>'+domains[i-1]+'</h3><b>'+(a.actual==null?'التقييم الذاتي فقط · '+pct(a.self):'مؤشر السجل · '+pct(a.actual))+'</b><p>'+a.sources.map(x=>esc(x.description)).join(' · ')+'</p><p>'+tips[i-1]+'</p>'+
 (n==null?'':'<div class="action">'+batch(n,i)+'<br><small>'+(i===5&&f?.active?'حسب المواعيد المتأخرة أو الحالات النشطة عند البداية، بحد أقصى ٥.':t?'عند البداية، عدد المباشرين دون نقاط موجبة '+(b.direct?b.direct.measured-b.direct.active:'—')+'. اختر حتى ٥ فقط بعد التحقق من رغبتهم.':'تقدير تدريبي عند غياب السجل. لا تسجّل المحاكاة كنشاط فعلي.')+'</small></div>')+
 '<p><b>التدريب المقترح</b><br>'+routes[i-1][0]+'</p>';
 }
 const list=(items)=>items.map(({t,j})=>'<article class="task"><b>'+(j<done?'✓ ':j===done?'◉ ':'')+'اليوم '+(j+1)+' · '+domains[t.i-1]+'</b><p>'+esc(t.action)+'</p><small>'+esc(t.metric)+'</small>'+(j<done?'<small>أُنجز في '+new Date(marks[j]).toLocaleDateString('ar-IQ',{timeZone:'Asia/Baghdad'})+'</small>':'')+'</article>').join('');
 const indexed=steps.map((t,j)=>({t,j}));
 const brief=t=>{
 if(t.field)return t.action;
 const text=t.action;
 const skill=['اختيار المنتج','خدمة العميل','تقديم الدعوة','شرح العضوية','تنظيم المتابعة','تأهيل عضو جديد','تدريب الفريق','تطبيق الدرس','تنظيم الوقت','الالتزام'][t.i-1];
 if(text.startsWith('راجع التدريب'))return 'راجع درس '+routes[t.i-1][0].split(' · ')[0]+' واكتب سؤالين عن '+skill+'.';
 if(text.startsWith('تدرّب مع زميل'))return 'جرّب '+skill+' مع زميل واطلب منه ملاحظة واحدة.';
 if(text.startsWith('أعد تنفيذ'))return 'خصّص ١٥ دقيقة لتجربة '+skill+' وقارنها بمحاولتك الأولى.';
 if(text.startsWith('جرّب تعديلًا'))return 'غيّر شيئًا واحدًا في طريقة '+skill+' وسجّل النتيجة.';
 if(text.startsWith('حوّل الإجراء'))return 'اكتب ٣ خطوات تشرح '+skill+' وجرّبها مع زميل.';
 if(text.startsWith('حدّد بديلًا'))return 'جرّب طريقة بديلة على مثال افتراضي عن '+skill+'.';
 if(text.startsWith('راجع آخر ثلاثة عروض'))return 'راجع آخر ٣ عروض وسجّل الخطوة التالية لكل عرض.';
 if(text.startsWith('افتح مركز المتابعة'))return 'رتّب المتابعات المتأخرة واختر أول دفعة من الموافقين على التواصل.';
 if(text.startsWith('افتح فريقي'))return 'من «فريقي»، اختر أعضاء بلا نقاط موجبة بعد التحقق من حداثة السجل.';
 if(text.startsWith('حدّد هدفًا أسبوعيًا'))return 'احجز ٣ مواعيد لمهامك هذا الأسبوع ونفّذ المهمة الأولى اليوم.';
 if(text.startsWith('راجع ما سجّلته'))return 'حدّد عائقًا واحدًا من سجل الشهر الأول.';
 if(text.startsWith('قارن مؤشر هذا'))return 'قارن نتيجة اليوم بنتيجة اليوم ٣٠ واختر تعديلًا واحدًا.';
 if(text.startsWith('قارن نتيجة هذا'))return 'قارن النتيجة بالبداية وحدّد ما ستستمر فيه.';
 return text.split('. ')[0].replace(/\.$/,'')+'.';
 };
 box.innerHTML='<section class="now"><div class="row"><b>مهمة اليوم</b><small>أنجزت '+done+' من 90</small></div><progress max="90" value="'+done+'"></progress>'+
 (current?'<small>'+domains[current.i-1]+'</small><h2>'+esc(brief(current))+'</h2>'+
 (current.n===null?'':'<p>'+(current.n?'العدد المقترح · حتى '+current.n+' أشخاص':'تدرّب مع زميل')+'</p>')+
 (target?'<small>للقراءة فقط</small>':'<label class="mark"><input id="finishDay" type="checkbox"> أنجزت المهمة</label>')+
 '<details><summary>تفاصيل المهمة</summary>'+(current.example?'<div class="action"><b>'+(current.i===1||current.i>=8?'مثال عملي':'ماذا أقول؟')+'</b><p>'+esc(current.example)+'</p></div>':'<p>'+esc(current.action)+'</p><p>'+batch(current.n,current.i)+'</p>')+'<p>'+esc(current.metric)+'</p><small>تدريب اختياري · '+routes[current.i-1][0]+'</small></details>':'<h2>أكملت خطتك ✓</h2>')+
 (done&&!target?'<button id="undoDay">تراجع عن آخر إنجاز</button>':'')+'</section>'+
 '<details><summary>كيف أرفع نتيجتي؟</summary><div class="tabs"><button id="followFocus">تحسين المتابعة</button><button id="currentFocus">محور اليوم</button></div><select id="axisHelp" aria-label="اختر المحور">'+domains.map((a,i)=>'<option value="'+(i+1)+'">'+(i+1)+' · '+a+'</option>').join('')+'</select><div id="guide"></div>'+stats()+'</details>'+
 '<details><summary>جميع الخطوات</summary><small>'+planned(0)+' — '+planned(89)+'</small>'+
 ['التأسيس','التطبيق','الاستقلالية والقياس'].map((title,i)=>'<details><summary>'+title+' · الأيام '+(i*30+1)+' إلى '+(i*30+30)+'</summary>'+list(indexed.slice(i*30,i*30+30))+'</details>').join('')+
 ((d.previous||d.checks.length)?'<small>الإنجازات السابقة · '+(d.previous+d.checks.length)+'</small>':'')+'</details>';
 const show=i=>{
 $('#axisHelp').value=String(i);
 const part=indexed.filter(x=>x.t.i===i);
 $('#guide').innerHTML=advice(i)+'<details><summary>خطوات هذا المحور · '+part.filter(x=>x.j<done).length+' من '+part.length+'</summary>'+list(part)+'</details>';
 };
 show(current?.i||b.priorities[0]);
 $('#axisHelp').onchange=ev=>show(Number(ev.target.value));
 $('#followFocus').onclick=()=>show(5);
 $('#currentFocus').onclick=()=>show(current?.i||b.priorities[0]);
 function advance(cmd,day){
 work(async()=>{
 try{
 const saved=await call(cmd,{day});
 if(!saved.steps||saved.marks.length!==done+(cmd==='complete'?1:-1))throw Error('تعذر التحقق من الحفظ. افتح الخطة مجددًا.');
 renderDaily(saved,d);window.scrollTo(0,0);
 }catch(err){if($('#finishDay'))$('#finishDay').checked=false;throw err}
 });
 }
 if($('#finishDay'))$('#finishDay').onchange=()=>advance('complete',done+1);
 if($('#undoDay'))$('#undoDay').onclick=()=>advance('undo',done);
}
