const bridge=require('../registration-agent/mobile.cjs')
const session=require('../registration-agent/session.cjs')
let busy=false, next=0
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store')
 if(process.env.VERCEL_ENV!=='preview')return res.status(404).end()
 const probe=false
 if(req.method==='GET')return res.json({stage:await bridge.ready().then(x=>x?'available':'disabled',()=> 'unavailable')})
 if(!probe&&(req.method!=='POST'||req.headers.origin!=='https://'+req.headers.host||req.headers['x-draft-test']!=='1'||req.body?.read!==true||!/^\d{9}$/.test(String(req.body?.sponsor||''))))return res.status(403).end()
 const {token,sponsor,action}=req.body
 if(action==='approve'||action==='cancel'){
  const ok=await bridge.decision(req.body).catch(()=>false)
  return res.status(ok?200:403).json({ok})
 }
 if(action!=='start')return res.status(403).end()
 const allowed=await bridge.authorize(token,sponsor).catch(()=>null)
 if(allowed===null)return res.status(503).json({stage:'auth_unavailable'})
 if(!allowed)return res.status(403).json({stage:'auth'})
 if(!await bridge.ready().catch(()=>false))return res.status(503).json({stage:'disabled'})
 const x=req.body?.draft,fields=['market','fullName','birth','gender','nationality','lang','en','city','region','zip',...(x&&Object.hasOwn(x,'area')?['area']:[])]
 if(x!==undefined&&(!x||Object.keys(x).length!==fields.length||fields.some(k=>typeof x[k]!=='string'||(!['area','city','zip','gender','nationality','en'].includes(k)&&!x[k].trim())||x[k].length>(k==='en'?400:k==='zip'?16:140)||/[\x00-\x1F]/.test(x[k]))||!/^\d{4}-\d{2}-\d{2}$/.test(x.birth)||!(Date.parse(x.birth)<Date.now())||new Date(x.birth).toISOString().slice(0,10)!==x.birth||!['','ذكر','أنثى'].includes(x.gender)||!['English','العربية'].includes(x.lang)))return res.status(400).json({stage:'invalid_draft'})
 const review=!probe&&req.body?.review===true,c=req.body?.contact
 if(review&&(!x||!c||typeof c.residence!=='string'||!/^[A-Z]{2}$/.test(c.residence)||!['ic','email','phone'].every(k=>typeof c[k]==='string')||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)||c.email.length>254||!/^\+?[1-9]\d{6,14}$/.test(c.phone)||!c.ic.trim()||c.ic.length>40||/[\x00-\x1f]/.test(c.ic)))return res.status(400).json({stage:'invalid_draft'})
 if(!review||!x||!c||!x.en.trim()||!x.gender||!x.nationality)return res.status(400).json({stage:"invalid_draft"})
 if(busy||Date.now()<next)return res.status(429).json({stage:'busy'})
 busy=true;next=Date.now()+45000
 let browser,stage='runtime',timer
 try{
  // Avoid starting another DXN session for any unresolved or completed request.
  const reserved=await bridge.alreadyReserved(c.email).catch(()=>null)
  if(reserved===null)return res.status(503).json({stage:'auth_unavailable'})
  if(reserved)return res.status(409).json({stage:'uncertain',reason:'existing'})
  const binary=(await import('@sparticuz/chromium')).default
  const {chromium}=require('playwright-core')
  stage='launch'
  browser=await chromium.launch({args:binary.args,executablePath:await binary.executablePath(),headless:true,timeout:12000})
  // Vercel limit: 300s. Keep the browser alive through the 145s review and receipt check.
  timer=setTimeout(()=>browser.close().catch(()=>{}),265000)
  const page=await browser.newPage({viewport:{width:1280,height:900},locale:'en-US',serviceWorkers:'block'})
  await page.route('**/*',route=>['image','media','font'].includes(route.request().resourceType())?route.abort():route.continue())
  page.setDefaultTimeout(11000)
  page.setDefaultNavigationTimeout(15000)
  let active
  const report=await session({page,req,res:{json:x=>x},probe,review,c,x,mark:value=>{stage=value},save:s=>{active=s}})
  if(!active)return res.json(report)
  stage='completion'
  res.setHeader('Content-Type','application/x-ndjson; charset=utf-8')
  const emit=obj=>res.write(JSON.stringify(obj)+'\n')
  const result=await bridge.run(active,token,emit,()=>res.destroyed||res.writableEnded)
  if(!res.destroyed){emit(result);res.end()}
  return
  }catch(e){if(res.headersSent){if(!res.destroyed)res.end('{"stage":"uncertain"}\n');return}const reason=e?.name==='TimeoutError'?'timeout':e?.code==='ENOENT'?'missing_file':e?.code==='ERR_MODULE_NOT_FOUND'?'missing_module':/net::ERR/.test(e?.message)?'network':'failed'
 console.warn('DXN preview',stage,reason);return res.status(probe?200:502).json({stage,reason})}
 finally{clearTimeout(timer);if(browser)await browser.close().catch(()=>{});busy=false}
}
