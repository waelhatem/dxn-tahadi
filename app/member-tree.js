/* The order in the DOM follows the sponsorship path, starting with the requested number. */
(function(){
  'use strict';

  const icons={
    tree:'<circle cx="12" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><path d="M12 8v4m-7 4v-2a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2"/>',
    crown:'<path d="m3 6 4.5 4L12 4l4.5 6L21 6l-2.5 11h-13L3 6Z M6 20h12"/>',
    person:'<circle cx="12" cy="7.5" r="4"/><path d="M4.5 21v-1a7.5 6 0 0 1 15 0v1"/>',
    search:'<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 5 5"/>',
    close:'<path d="m6 6 12 12M18 6 6 18"/>',
    up:'<path d="M12 20V4m-7 7 7-7 7 7"/>',
    down:'<path d="M12 4v16m-7-7 7 7 7-7"/>'
  };
  function icon(name){
    return '<svg viewBox="0 0 24 24" aria-hidden="true">'+icons[name]+'</svg>';
  }

  function normalizeNumber(value){
    return value.replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0) & 15))
      .replace(/[\s\u200e\u200f\u061c-]/g,'');
  }

  function generation(depth){
    const ordinals=['','الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن','التاسع','العاشر'];
    return ordinals[depth] || String(depth);
  }

  function nodeFor(member,index,count,endsAtLeader){
    const top=index===count-1;
    const item=document.createElement('li');
    const level=top?'root':index===0?'selected':'sponsor';
    item.className='mt-node mt-'+level;
    item.style.setProperty('--step',String(Math.min(index,8)));
    if(level==='sponsor') item.dataset.tone=(index-1)%4;
    const label=top?(endsAtLeader?'قائد الفريق':'أنت'):
      index===0?'العضو المحدد':index===1?'الراعي المباشر':'الراعي '+generation(index);
    item.innerHTML=`
      <div class="mt-card">
        <span class="mt-avatar" aria-hidden="true"></span>
        <div class="mt-info">
          <bdi class="mt-name"></bdi>
          <div class="mt-meta"><bdi dir="ltr"></bdi><bdi class="mt-rank" dir="ltr"></bdi></div>
        </div>
        <span class="mt-role"></span>
      </div>`;
    if(!top){
      item.insertAdjacentHTML('afterbegin',`<svg class="mt-link" aria-hidden="true" viewBox="0 0 48 24">
        <path d="M24 24V3m-5 5 5-5 5 5"/>
        <path fill="currentColor" stroke="none" opacity=".62" d="M23 20Q12 20 10 11Q21 11 23 20M25 15Q28 6 38 8Q35 16 25 15"/>
      </svg>`);
    }
    const name=String(member.member_name||'').trim();
    const avatar=item.querySelector('.mt-avatar');
    if(top && endsAtLeader) avatar.innerHTML=icon('crown');
    else if(level==='sponsor' && name) avatar.textContent=Array.from(name)[0].toUpperCase();
    else avatar.innerHTML=icon('person');
    item.querySelector('.mt-name').textContent=name||'عضو بلا اسم';
    item.querySelector('.mt-meta bdi').textContent=member.member_no;
    item.querySelector('.mt-rank').textContent=member.rank||'';
    item.querySelector('.mt-role').textContent=label;
    return item;
  }

  window.openTeamMemberTree=function(panel,rpc,sessionToken){
    if(panel.querySelector('#teamTreeDialog[open]')) return;
    const dialog=document.createElement('dialog');
    dialog.id='teamTreeDialog';
    dialog.dir='rtl';
    dialog.setAttribute('aria-labelledby','mtTitle');
    dialog.innerHTML=`
      <header class="mt-header">
        <span class="mt-symbol">${icon('tree')}</span>
        <div><h2 id="mtTitle">شجرة العضو</h2><p>مسار الرعاية من العضو حتى حسابك</p></div>
        <button type="button" class="mt-close" aria-label="إغلاق شجرة العضو">${icon('close')}</button>
      </header>
      <form novalidate>
        <label for="mtNumber">رقم العضوية</label>
        <div class="mt-fields">
          <div class="mt-field">
            <input id="mtNumber" type="text" dir="ltr" inputmode="numeric" enterkeyhint="search"
              autocomplete="off" autofocus placeholder="أدخل 9 أرقام" aria-describedby="mtMessage">
            <button type="button" class="mt-clear" hidden aria-label="مسح الرقم">${icon('close')}</button>
          </div>
          <button type="submit" class="mt-submit">${icon('search')}عرض الشجرة</button>
        </div>
      </form>
      <div class="mt-feedback">
        <span id="mtMessage" role="status" aria-live="polite"></span>
        <div class="mt-jump" hidden>
          <button type="button" aria-label="أعلى الشجرة">${icon('up')}</button>
          <button type="button" aria-label="العضو المحدد">${icon('down')}</button>
        </div>
      </div>
      <div class="mt-view" hidden tabindex="0" role="region" aria-label="مسار الرعاية">
        <ol class="mt-list"></ol>
      </div>`;
    panel.appendChild(dialog);
    const get=selector=>dialog.querySelector(selector);
    const input=get('#mtNumber'), clear=get('.mt-clear'), submit=get('.mt-submit');
    const message=get('#mtMessage'), view=get('.mt-view'), list=get('.mt-list'), jump=get('.mt-jump');
    let timer,request;

    function reset(){
      clearTimeout(timer);
      request?.abort();
      request=null;
      submit.disabled=false;
      clear.hidden=!input.value;
      message.textContent='';
      message.dataset.state='';
      input.removeAttribute('aria-invalid');
      view.hidden=jump.hidden=true;
      list.replaceChildren();
    }
    function warn(text){
      message.dataset.state='warning';
      message.textContent=text;
    }
    function updateJump(){
      jump.hidden=view.hidden || view.scrollHeight<=view.clientHeight+1;
    }
    function showTree(data){
      const path=data.path;
      if(!path.length){
        warn(data.reason==='disconnected'?'مسار الرعاية غير مكتمل. راجع رقم الراعي في سجل الفريق.':
          'لم نجد هذا الرقم ضمن فريقك. تحقّق من رقم العضوية.');
        return;
      }
      list.replaceChildren(...path.map((m,i)=>nodeFor(m,i,path.length,data.ends_at_leader)));
      const depth=path.length-1;
      message.dataset.state='success';
      message.textContent=depth?'الجيل '+generation(depth)+' ضمن فريقك':'هذا رقم عضويتك.';
      view.hidden=false;
      input.blur();
      updateJump();
      view.scrollTop=view.scrollHeight;
    }

    async function lookup(){
      clearTimeout(timer);
      if(request) return;
      reset();
      const number=normalizeNumber(input.value);
      if(!/^\d{9}$/.test(number)){
        input.setAttribute('aria-invalid','true');
        warn('أدخل رقم العضوية كاملًا من 9 أرقام.');
        input.focus();
        return;
      }
      const token=sessionToken();
      if(!token) return warn('أعد تسجيل الدخول لعرض شجرة العضو.');
      request=new AbortController();
      const {signal}=request;
      submit.disabled=true;
      message.dataset.state='pending';
      message.textContent='جارٍ تتبّع الرعاة…';
      try{
        const data=await rpc('team_member_tree',{p_token:token,p_member_no:number},signal);
        if(signal.aborted || !dialog.open || !dialog.isConnected) return;
        if(token!==sessionToken()) return dialog.close();
        if(!Array.isArray(data?.path)) throw new Error();
        showTree(data);
      }catch(error){
        if(!signal.aborted) warn(/^[\u0600-\u06FF]/.test(error.message)?error.message:'تعذّر عرض الشجرة. تحقّق من الاتصال وأعد المحاولة.');
      }finally{
        if(!signal.aborted){ request=null; submit.disabled=false; }
      }
    }

    get('form').onsubmit=event=>{event.preventDefault();lookup();};
    input.oninput=()=>{
      const value=normalizeNumber(input.value);
      if(value!==input.value) input.value=value;
      reset();
      if(/^\d{9}$/.test(value)) timer=setTimeout(lookup,240);
      else if(!/^\d{0,8}$/.test(value)) warn('يجب أن يتكوّن رقم العضوية من 9 أرقام فقط.');
    };
    clear.onclick=()=>{input.value='';reset();input.focus();};
    get('.mt-close').onclick=()=>dialog.close();
    jump.firstElementChild.onclick=()=>{view.scrollTop=0;};
    jump.lastElementChild.onclick=()=>{view.scrollTop=view.scrollHeight;};
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog) return;
      const rect=dialog.getBoundingClientRect();
      if(event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom) dialog.close();
    });
    const resize=new ResizeObserver(updateJump);
    resize.observe(view);
    resize.observe(list);
    dialog.onclose=()=>{resize.disconnect();reset();dialog.remove();};
    dialog.showModal();
  };
})();

;(()=>{
 function mount(){
 const tree=document.getElementById('teamTreeButton');
 if(!tree||document.getElementById('leadershipCompass'))return;
 const btn=document.createElement('button');
 btn.type='button';btn.id='leadershipCompass';btn.textContent='بوصلة الجاهزية القيادية';
 btn.onclick=()=>{sessionStorage.removeItem('compassTrial');location.assign('/app/compass.html')};
 tree.after(btn);
 }
 new MutationObserver(mount).observe(document.body,{childList:true,subtree:true});mount();
})();
