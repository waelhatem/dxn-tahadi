'use strict'
// Private operator workstation. No public listener, no live URL parameter.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {createHash,webcrypto}=require('node:crypto')
const {chromium}=require('playwright-core')
const session=require('./session.cjs')
const {valid,submitOnce,finish}=require('./finish.cjs')
async function preflight(){
 const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY
 if(!secret||process.env.DXN_AGENT_INBOX!=='enabled'||process.env.DXN_LIVE!=='enabled')throw Error('Disabled')
 const headers={apikey:secret}
 if(secret.startsWith('eyJ'))headers.Authorization='Bearer '+secret
 const r=await fetch('https://ryqpstkzppaifpvhezzn.supabase.co/rest/v1/dxn_agent_keys?select=id,spki&limit=2',{headers,redirect:'error',signal:AbortSignal.timeout(8000)})
 if(!r.ok)throw Error('Inbox unavailable')
 const rows=await r.json()
 if(rows.length!==1)throw Error('Inbox unavailable')
 const pub=await webcrypto.subtle.importKey('spki',Buffer.from(rows[0].spki,'base64'),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt'])
 if(pub.algorithm.modulusLength!==3072)throw Error('Invalid inbox key')
}
function reserve(s){
 const dir=path.join(os.homedir(),'.dxn-completion')
 fs.mkdirSync(dir,{recursive:true,mode:0o700})
 const fingerprint=createHash('sha256').update(s.c.email.trim().toLowerCase()).digest('hex')
 fs.writeFileSync(path.join(dir,fingerprint),new Date().toISOString(),{flag:'wx',mode:0o600})
}
function render(){
 return fs.readFileSync(path.join(__dirname,'../registration-demo.html'),'utf8')
 .replace('نسخة تجريبية • استخدم بيانات وهمية فقط','تسجيل فعلي • بإذن صاحب العضوية فقط')
 .replace('رقم الهوية أو جواز السفر التجريبي','رقم الهوية أو جواز السفر')
 .replace('TEST12345','').replace('بيانات الاختبار إلى خادم المجتمع ثم إلى DXN','بيانات التسجيل إلى DXN')
 .replace('استخدم بيانات تجريبية فقط. يتوقف الوكيل عند المراجعة دون قبول الاتفاقية أو إتمام التسجيل أو الحفظ في الخزنة.','يُنشئ الإتمام عضوية فعلية ويُرسل بطاقة العضوية مشفرة إلى خزنة القائد والسجل.')
 .replace('أكّد رغبتك في الاختبار','أكّد رغبتك في التسجيل')
 .replace("$('#ackRow').hidden=!ready","$('#ackRow').hidden=true")
 .replace('<p id="ackStatus"','<button type="button" id="liveReview" hidden>قراءة الاتفاقية في DXN</button><button type="button" id="liveSend" hidden>إتمام التسجيل الفعلي الآن</button><p id="ackStatus"')
 .replace("$('#audit').hidden=false","$('#audit').hidden=false;$('#liveReview').hidden=!result.canFinish;$('#liveSend').hidden=true")
 .replace('</script>',fs.readFileSync(path.join(__dirname,'operator-ui.js'),'utf8')+'\n</script>')
}
module.exports={render}
async function main(){
 await preflight()
 const browser=await chromium.launch({headless:false,channel:process.env.DXN_BROWSER||'chrome'})
 const ui=await browser.newPage({serviceWorkers:'block'})
 const origin='https://registration.invalid'
 const html=render()
 let current,locked=false,processing=false
 await ui.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url())
  if(url.origin==='https://photon.komoot.io'&&url.pathname==='/api/'&&req.method()==='GET')return route.continue()
  if(url.origin!==origin)return route.abort()
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:html})
  if(url.pathname!=='/api/dxn-preview'||req.method()!=='POST'||processing||locked)return route.fulfill({status:403,body:''})
  processing=true
  try{
   if(current)await current.page.close()
   current=null
   const body=req.postDataJSON()
   if(!body.review||!body.read||!body.contact||!body.draft||!/^\d{9}$/.test(body.sponsor))throw Error()
   const page=await browser.newPage({locale:'en-US',serviceWorkers:'block'})
   await ui.bringToFront()
   page.setDefaultTimeout(12000)
   try{
    const report=await session({page,req:{body},res:{json:v=>v},probe:false,review:true,c:body.contact,x:body.draft,mark:()=>{},save:s=>{current=s}})
    await route.fulfill({json:{...report,canFinish:valid(report)}})
   }finally{if(!current)await page.close();await ui.bringToFront()}
  }catch{await route.fulfill({json:{stage:'profile_unknown'}})}
  finally{processing=false}
 })
 await ui.exposeBinding('readTerms',async({frame})=>{
  if(frame!==ui.mainFrame()||new URL(frame.url()).origin!==origin||!current||locked||processing)return false
  await current.page.bringToFront()
  current.read=true
  return true
 })
 await ui.exposeBinding('sendOnce',async({frame})=>{
  if(frame!==ui.mainFrame()||new URL(frame.url()).origin!==origin||!current?.read||locked||processing)return {stage:'blocked'}
  const s=current
  locked=true
  try{
   await preflight()
   await submitOnce(s,async()=>true,()=>reserve(s))
   return await finish(s,async()=>{
    await ui.bringToFront()
    const skip=await ui.evaluate(()=>confirm('هل تريد إتمام العضوية دون شراء؟ اختر إلغاء لفتح صفحة DXN وإدارة الشراء بنفسك.'))
    if(!skip)await s.page.bringToFront()
    return skip?'skip':'manual'
   })
  }catch{return {stage:s.sent?'unknown':'blocked'}}
  finally{locked=s.sent;await ui.bringToFront()}
 })
 ui.on('close',()=>browser.close())
 await ui.goto(origin+'/#start')
}
if(require.main===module)main().catch(()=>{console.error('تعذّر بدء التشغيل الخاص. تحقق من إعدادات الخزنة والمتصفح.');process.exitCode=1})
