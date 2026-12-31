'use strict'
const {createHmac,randomUUID,webcrypto}=require('node:crypto')
const {valid,submitOnce,finish}=require('./finish.cjs')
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
 const uid=await db('rpc/app_current_user_id','POST',{p_token:token})
 if(typeof uid!=='string'||!/^[0-9a-f-]{36}$/i.test(uid))return false
 const [row]=await db('app_users?select=role,member_id&active=eq.true&id=eq.'+uid)
 if(row?.role==='leader')return true
 if(row?.role!=='member'||!row.member_id)return false
 const [m]=await db('members?select=member_no&id=eq.'+encodeURIComponent(row.member_id))
 // The operator is authenticated by the community. DXN resolves the chosen sponsor separately.
 return !!String(m?.member_no||'').trim()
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
  const lines=root.innerText.split('\n').map(s=>s.trim()).filter(Boolean)
  const end=lines.findIndex(l=>/^I have read and agree to the above declaration/i.test(l))
  const start=lines.findIndex(l=>/^(?:(?:distributor|applicant|member|distributorship|registration)(?:'s)?\s+)?(?:declaration|terms (?:and|&) conditions)\s*[:*]?$/i.test(l))
  if(start<0||end<=start)return ''
  const text=lines.slice(start,end).join('\n')
  return text.length>=100&&text.length<60000&&!/password|sponsor code|passport no|[\w.+-]+@[\w.-]+|…/i.test(text)?text:''
 })
}
async function run(s,token,emit,closed){
 const {page,draft,report}=s
 if(!valid(report))return {...report,liveBlocked:'fields'}
 const terms=await agreement(page)
 if(!terms)return {...report,liveBlocked:'terms'}
 const id=randomUUID(),owner_tag=owner(token,draft.sponsorNo),deadline=Date.now()+145000
 const filter=table+'?id=eq.'+id+'&owner_tag=eq.'+owner_tag
 await db(table+'?fingerprint=is.null&expires_at=lt.now','DELETE')
 await db(table,'POST',{id,owner_tag,phase:'review',expires_at:new Date(deadline).toISOString()})
 emit({...report,terms,id,sponsorName:s.sponsorName,stage:'awaiting_consent'})
 let reserved=false
 try{
  while(Date.now()<deadline&&!closed()){
   await new Promise(r=>setTimeout(r,1800))
   const [row]=await db(filter+'&select=phase')
   if(!row||row.phase==='cancelled')return {stage:'cancelled'}
   if(row.phase==='approved'){
    if(closed()||!await authorize(token,draft.sponsorNo)||!await ready()||terms!==await agreement(page))return {stage:'blocked'}
    const label=page.locator('label:visible').filter({hasText:/I have read and agree to the above declaration/i})
    if(await label.count()!==1)return {stage:'blocked'}
    const control=await label.evaluateHandle(l=>l.control||l.querySelector('[role=checkbox],input[type=checkbox]')||document.getElementById(l.htmlFor))
    const box=control.asElement()
    if(!box||!await box.evaluate(e=>e.matches('input[type=checkbox],[role=checkbox]')&&!e.checked&&e.getAttribute('aria-checked')!=='true'))return {stage:'blocked'}
    await box.click({timeout:3500})
    await submitOnce(s,async()=>!closed()&&terms===await agreement(page),async()=>{
     if(closed()||Date.now()>=deadline)throw Error()
     const rows=await db(filter+'&phase=eq.approved&expires_at=gt.now','PATCH',{phase:'sending',fingerprint:tag('registration:'+s.c.email.trim().toLowerCase())})
     if(rows.length!==1)throw Error()
     reserved=true
    })
    const result=await finish(s,async()=>'skip',undefined,20000)
    await db(filter,'PATCH',{phase:result.stage==='completed'?'completed':'uncertain'}).catch(()=>{})
    return result
   }
  }
  return {stage:'expired'}
 }catch{return {stage:reserved?'uncertain':'blocked'}}
}
module.exports={authorize,decision,ready,agreement,run}
