
$('#liveReview').onclick=async()=>{
 if(await window.readTerms()){
  $('#liveSend').hidden=false
  $('#ackStatus').textContent='اقرأ الاتفاقية كاملة في تبويب DXN وحدّد مربع الموافقة هناك بنفسك. عد إلى هنا دون الضغط على استمرار في DXN.'
 }
}
$('#liveSend').onclick=async()=>{
 if(busy||!confirm('هل تؤكد أنك مخوّل بإتمام عضوية حقيقية بهذه البيانات وحفظها في خزنة القائد؟'))return
 busy=true
 $('#liveSend').disabled=back.disabled=$('[data-close]').disabled=true
 const prevent=e=>e.preventDefault()
 d.addEventListener('cancel',prevent)
 out.textContent='جارٍ التحقق من الموافقة ونتيجة التسجيل. لا تغلق النافذة.'
 let result
 try{result=await window.sendOnce()}catch{result={stage:'unknown'}}
 d.removeEventListener('cancel',prevent)
 $('[data-close]').disabled=false
 if(result.stage==='blocked'){
  out.textContent='لم يُرسل الطلب. تحقّق من الموافقة داخل DXN ومن تطابق البيانات.'
  busy=back.disabled=$('#liveSend').disabled=false
  return
 }
 $('#audit').hidden=true
 if(result.stage!=='completed'){
  out.textContent='تعذّر تأكيد النتيجة. راجع تبويب DXN وسجل العضويات قبل أي محاولة أخرى.'
  return
 }
 out.textContent='تم إنشاء العضوية رقم '+result.code+' • بانتظار التفعيل من البريد الإلكتروني. '+(result.stored?'أُكدت الكتابة في السجل وصندوق الخزنة المشفّر.':'تعذّر تأكيد الحفظ. احتفظ بالبيانات ولا تعِد التسجيل.')
 const secret=document.createElement('input'),reveal=document.createElement('button')
 secret.type='password';secret.readOnly=true;secret.dir='ltr';secret.autocomplete='off'
 secret.value=result.password
 reveal.type='button';reveal.textContent='إظهار كلمة المرور مؤقتًا'
 reveal.onclick=()=>{secret.type='text';setTimeout(()=>secret.type='password',15000)}
 out.append(secret,reveal)
 d.addEventListener('close',()=>{secret.value='';window.close()},{once:true})
}
