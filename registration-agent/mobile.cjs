'use strict'
const {createHmac,randomUUID,webcrypto}=require('node:crypto')
const {valid,submitOnce,finish}=require('./finish.cjs')
const {consentBox,acceptDeclaration,withConfirmation}=require('./review-controls.cjs')
const table='dxn_mobile_completion'
const secret=(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim()
function tag(v){return createHmac('sha256',secret).update(v).digest('hex')}
async function db(path,method='GET',body){
 if(!secret)throw Error('configuration')
 const headers={apikey:secret,'Content-Type':'application/json',Prefer:'return=representation'}
 if(secret.startsWith('eyJ'))headers.Authorization='Bearer '+secret
 const res=await fetch('https://ryqpstkzppaifpvhezzn.supabase.co/rest/v1/'+path,{method,headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(9000),body:body?JSON.stringify(body):undefined})
 if(!res.ok)throw Error('storage')
 return res.json()
}
async function authorize(token,sponsor){
 if(typeof token!=='string'||typeof sponsor!=='string'||!/^[0-9a-f-]{36}$/i.test(token)||!/^\d{9}$/.test(sponsor))return false
 return (await db('rpc/dxn_mobile_actor_v1','POST',{p_token:token}))===true
}
async function ready(){
 if(process.env.DXN_AGENT_INBOX!=='enabled')return false
 const keys=await db('dxn_agent_keys?select=id,spki&limit=2')
 if(keys.length!==1)return false
 const key=await webcrypto.subtle.importKey('spki',Buffer.from(keys[0].spki,'base64'),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt'])
 await db(table+'?select=id&limit=0')
 return key.algorithm.modulusLength===3072
}
function owner(token,sponsor){return tag('session:'+token+':'+sponsor)}
async function decision({id,token,sponsor,action,accepted}){
 if(!/^[a-f0-9-]{36}$/.test(id||'')||!['approve','cancel'].includes(action)||action==='approve'&&accepted!==true)return false
 if(!await authorize(token,sponsor))return false
 const rows=await db(table+'?id=eq.'+id+'&owner_tag=eq.'+owner(token,sponsor)+'&phase=eq.review&expires_at=gt.now','PATCH',{phase:action==='approve'?'approved':'cancelled'})
 return rows.length===1
}
async function agreement(page){
 if(new URL(page.url()).origin!=='https://eworld.dxn2u.com')return ''
 return page.evaluate(()=>{
  const root=document.querySelector('main')||document.body
  const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible'
  const consent=/I\s+have\s+read\s+and\s+agree\s+to\s+the\s+above\s+declaration/i
  const labels=[...root.querySelectorAll('label')].filter(e=>visible(e)&&consent.test(e.innerText))
  if(labels.length!==1)return ''
  const label=labels[0]
  const heading=/^(?:[0-9]+[.)]\s*)?(?:(?:new\s+)?(?:dxn\s+)?(?:distributor|applicant|member|distributorship|registration|membership)(?:['’]s)?\s+)?(?:declaration(?:\s+(?:by|of)\s+(?:the\s+)?(?:applicant|distributor|member)|\s+(?:and|&)\s+(?:agreement|undertaking|consent))?|terms (?:and|&) conditions|إقرار(?: العضو| مقدم الطلب)?|الإقرار|الشروط والأحكام)\s*[:：*.-]*$/i
  const normalize=s=>s.replace(/[\u200b-\u200f\u061c]/g,'').replace(/[ \t]+/g,' ').trim()
  const raw=normalize(root.innerText)
  const matches=[...raw.matchAll(new RegExp(consent.source,'ig'))]
  if(matches.length!==1)return ''
  const lines=raw.slice(0,matches[0].index).split('\n').map(normalize).filter(Boolean)
  const start=lines.findIndex(l=>heading.test(l))
  const containers=[...root.querySelectorAll('textarea[readonly],textarea:disabled,[data-field="declaration"],[id*="declaration" i],[class~="declaration"],[aria-label*="declaration" i]')]
   .filter(e=>visible(e)&&!e.contains(label)&&!label.contains(e)&&(e.compareDocumentPosition(label)&4)&&!e.matches('button,input,label'))
  const bodies=[...new Set(containers.filter(e=>e.tagName!=='TEXTAREA'||(start>=0&&lines.length===start+1&&containers.length===1)||/declaration/i.test([e.name,e.id,e.className,e.getAttribute('aria-label'),e.dataset.field].join(' '))).map(e=>normalize(e.tagName==='TEXTAREA'?e.value:e.innerText)).filter(t=>t.length>=100))]
  if(bodies.length>1)return ''
  let text=start<0?'':lines.slice(start).join('\n')
  if(bodies.length){
   const body=bodies[0]
   if(!text||heading.test(text))text=[text,body].filter(Boolean).join('\n')
   else if(!text.replace(/\s+/g,' ').includes(body.replace(/\s+/g,' ')))return ''
  }
  if(!text||text.length>=60000||/password|sponsor code|passport no|full name\s*:|mobile no\s*:|[\w.+-]+@[\w.-]+|…|\.{3}\s*$|read more|show more|loading|عرض المزيد/i.test(text))return ''
  return text.split('\n').filter(l=>!heading.test(l)).join(' ').trim().length>=100?text:''
 })
}
function attemptKey(email){return tag('registration:'+email.trim().toLowerCase())}
async function alreadyReserved(email){
 const rows=await db(table+'?fingerprint=eq.'+attemptKey(email)+'&select=phase&limit=1')
 if(!Array.isArray(rows))throw Error('storage')
 return rows.length>0
}
async function settle(filter,stage){
 // The receipt is authoritative. Never release the unique key after a possible submission.
 const phase=stage==='completed'?'completed':'uncertain'
 try{
  const rows=await db(filter+'&phase=eq.sending','PATCH',{phase})
  if(rows.length!==1)throw Error('settle')
 }catch{console.warn('DXN preview: outcome status write not confirmed')}
}
async function run(s,token,emit,closed){
 const {page,draft,report}=s
 if(!valid(report))return {...report,liveBlocked:'fields'}
 if(!await consentBox(page,report.declaration))return {...report,liveBlocked:'control'}
 // The operator confirms the declaration separately. Never infer approval from a field match.
 const terms=await agreement(page)
 const message=terms||'لم يُعرض النص الكامل هنا. لا تضع علامة الموافقة إلا إذا قرأت إقرار DXN ووافقت عليه بصفتك صاحب الطلب أو ممثله المخوّل.'
 const id=randomUUID(),owner_tag=owner(token,draft.sponsorNo),deadline=Date.now()+145000
 const filter=table+'?id=eq.'+id+'&owner_tag=eq.'+owner_tag
 await db(table+'?fingerprint=is.null&expires_at=lt.now','DELETE')
 await db(table,'POST',{id,owner_tag,phase:'review',expires_at:new Date(deadline).toISOString()})
 emit({...report,terms:message,id,sponsorName:s.sponsorName,stage:'awaiting_consent'})
 let reserved=false
 try{
  while(Date.now()<deadline&&!closed()){
   await new Promise(r=>setTimeout(r,1800))
   const [row]=await db(filter+'&select=phase')
   if(!row||row.phase==='cancelled')return {stage:'cancelled'}
   if(row.phase==='approved'){
    if(closed()||!await authorize(token,draft.sponsorNo)||!await ready()||terms!==await agreement(page))return {stage:'blocked'}
    await acceptDeclaration(page,report.declaration)
    const result=await withConfirmation(s,async()=>{
     await submitOnce(s,async()=>!closed()&&terms===await agreement(page),async()=>{
      if(closed()||Date.now()>=deadline)throw Error()
      const rows=await db(filter+'&phase=eq.approved&expires_at=gt.now','PATCH',{phase:'sending',fingerprint:attemptKey(s.c.email)})
      if(rows.length!==1)throw Error()
      reserved=true
     })
     return finish(s,async()=>'skip',undefined,30000)
    })
    await settle(filter,result.stage)
    return result
   }
  }
  return {stage:'expired'}
 }catch{
  if(!reserved)return {stage:'blocked'}
  await settle(filter,'uncertain')
  const reason=s.checkpoint||'submission'
  console.warn('DXN preview: result unverified',reason)
  return {stage:'uncertain',reason}
 }
}
module.exports={authorize,decision,ready,agreement,run,alreadyReserved,settle}
