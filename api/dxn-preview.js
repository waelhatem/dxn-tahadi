const worker=require('../registration-agent/agent.cjs')
let busy=false, next=0
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store')
 if(process.env.VERCEL_ENV!=='preview')return res.status(404).end()
 const probe=req.method==='GET'&&req.query?.check==='browser'
 if(!probe&&req.method==='GET')return res.json({stage:'ready'})
 if(!probe&&(req.method!=='POST'||req.headers.origin!=='https://'+req.headers.host||req.headers['x-draft-test']!=='1'||req.body?.read!==true||!/^\d{9}$/.test(String(req.body?.sponsor||''))))return res.status(403).end()
 const x=req.body?.draft,fields=['market','fullName','birth','gender','nationality','lang','en','city','region','zip',...(x&&Object.hasOwn(x,'area')?['area']:[])]
 if(x!==undefined&&(!x||Object.keys(x).length!==fields.length||fields.some(k=>typeof x[k]!=='string'||(!['area','city','zip','gender','nationality','en'].includes(k)&&!x[k].trim())||x[k].length>(k==='en'?400:k==='zip'?16:140)||/[\x00-\x1F]/.test(x[k]))||!/^\d{4}-\d{2}-\d{2}$/.test(x.birth)||!(Date.parse(x.birth)<Date.now())||new Date(x.birth).toISOString().slice(0,10)!==x.birth||!['','ذكر','أنثى'].includes(x.gender)||!['English','العربية'].includes(x.lang)))return res.status(400).json({stage:'invalid_draft'})
 const review=!probe&&req.body?.review===true,c=req.body?.contact
 if(review&&(!x||!c||typeof c.residence!=='string'||!/^[A-Z]{2}$/.test(c.residence)||!['ic','email','phone'].every(k=>typeof c[k]==='string')||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email)||c.email.length>254||!/^\+?[1-9]\d{6,14}$/.test(c.phone)||!c.ic.trim()||c.ic.length>40||/[\x00-\x1f]/.test(c.ic)))return res.status(400).json({stage:'invalid_draft'})
 if(busy||Date.now()<next)return res.status(429).json({stage:'busy'})
 busy=true;next=Date.now()+45000
 let browser,stage='runtime',timer
 try{
  const binary=(await import('@sparticuz/chromium')).default
  const {chromium}=require('playwright-core')
  stage='launch'
  browser=await chromium.launch({args:binary.args,executablePath:await binary.executablePath(),headless:true,timeout:12000})
  timer=setTimeout(()=>browser.close().catch(()=>{}),38000)
  const page=await browser.newPage({viewport:{width:1280,height:900},locale:'en-US',serviceWorkers:'block'})
  await page.route('**/*',route=>['image','media','font'].includes(route.request().resourceType())?route.abort():route.continue())
  page.setDefaultTimeout(11000)
  page.setDefaultNavigationTimeout(15000)
  stage='open'
  await worker.openRegistration(page)
  stage='intro'
  const enter=page.locator('button').filter({hasText:/I have read and understand/i})
  stage="wait_intro"

  stage='intro_click'
  stage='store_prompt'
  const dialog=page.getByRole('alertdialog').filter({hasText:/Switch Country/i})
  const dismissed=await dialog.waitFor({state:'visible',timeout:7500}).then(()=>true,()=>false)
  if(dismissed){
   await dialog.getByText('Close',{exact:true}).click({timeout:9500})
   await dialog.waitFor({state:'hidden',timeout:4000})
  }
  stage='intro_click'
  stage='retail_prompt'
  const retail=page.getByRole('dialog').filter({hasText:'Choose Retail Purchase Location'})
  if(await retail.waitFor({state:'visible',timeout:5500}).then(()=>true,()=>false)){
   await retail.getByRole('button',{name:'Close',exact:true}).click({timeout:6500})
   await retail.waitFor({state:'hidden',timeout:4000})
  }
  stage='intro_click'
  await enter.click({trial:probe&&req.query.field!=="sponsor",timeout:14000})
  if(probe&&req.query.field==='sponsor'){
  await page.getByText('-- Select Country --',{exact:true}).click()
  await page.getByRole('option',{name:'IRAQ',exact:true}).click()
  const input=page.locator('input[name=mobileNo]:visible')
  await input.waitFor()
  const rows=[]
  for(const value of ['7700000000','07700000000']){
    await input.fill(value);await input.blur();await page.waitForTimeout(400)
    rows.push(await input.evaluate(e=>[e.value.replace(/\d/g,'#'),e.maxLength,e.pattern,e.validity.valid,e.getAttribute('aria-invalid'),e.closest('[data-slot=form-item]')?.innerText.replace(/\d/g,'#').slice(0,140)]))
  }
  const c={ic:'TEST12345',phone:'+9647700000000',email:'test@example.com',residence:'IQ'}
  const issue=await worker.contactFields(page,c)
  const pending=await worker.requiredFields(page,{gender:'ذكر',sponsorNo:''},'')
  return res.json({issue,keys:pending.map(r=>r.key),verify:await worker.contactFields(page,c,true),equal:await input.inputValue()==='7700000000'})
  }
  if(probe)return res.json({stage:'intro_clickable',dismissed})
  stage='profile'
  await page.getByText('-- Select Country --',{exact:true}).waitFor()
  const draft=x?{...x,sponsorNo:String(req.body.sponsor)}:{market:'IRAQ',sponsorNo:String(req.body.sponsor),fullName:'Test Applicant',birth:'1990-05-15',gender:'ذكر',nationality:'IRAQI',lang:'English',en:'Al Hussein District, Street 15, House 24, Al Zubair, Basra',city:'Basra',region:'Basra',zip:'61006'}
  const ticket=require('../registration-agent/ticket.cjs').begin(draft)
  const result=await worker.prepare(page,draft,value=>{stage=value})
  if(result.stage!=='stopped_before_continue'){console.warn("DXN preview",result.stage);return res.json({stage:result.stage})}
  stage='password'
  const matched=await ticket.fill(page)
  if(!matched)result.needsReview.push('password')
  if(review){
   stage='profile_unknown'
   const issue=await worker.contactFields(page,c)
   if(issue)return res.json(issue)
  }
  stage='requirements'
  const pending=await worker.requiredFields(page,draft,result.sponsorName)
  const fullName=page.locator('input[name="fullName"]:visible')
  const normalizeName=s=>s.trim().replace(/\s+/g,' ').toUpperCase()
  if(await fullName.count()!==1||!normalizeName(draft.fullName)||normalizeName(await fullName.inputValue())!==normalizeName(draft.fullName))result.needsReview.push('fullName')
  const names={language:['lang','اللغة'],province:['region','المحافظة'],birth:['birth','تاريخ الميلاد'],gender:['gender','الجنس'],nationality:['nationality','الجنسية'],fullName:['fullName','الاسم الكامل'],'addressFull.address':['en','العنوان الإنجليزي'],'addressFull.city':['city','المدينة'],'addressFull.postCode':['zip','الرمز البريدي'],password:['password','كلمة المرور']}
  for(const issue of result.needsReview){
   const [key,label]=names[issue]||['','حقل يحتاج مراجعة']
   pending.push({key,label})
  }
  if(pending.length){
   const withheld=review?[]:pending.filter(r=>['ic','phone','email'].includes(r.key))
   const required=pending.filter(r=>!withheld.includes(r))
   if(required.length)return res.json({stage:'needs_fields',keys:[...new Set(required.map(r=>r.key))],labels:[...new Set(required.map(r=>r.label))],withheld:!!withheld.length})
  }
  if(review){
   stage='review_click'
   return res.json(await worker.reviewOnly(page,draft,result.sponsorName,c))
  }
  stage='capture'
  const shot=await page.screenshot({type:'jpeg',quality:72,fullPage:true,mask:[page.locator('input[type=password],input[name="sponsorCode"],input[name="sponsorName"]')]})
  return res.json({stage:result.stage,activationStatus:require('../registration-agent/ticket.cjs').activationStatus(null),state:result.stateMode,withheld:pending.length>0,missing:result.needsReview,image:shot.toString('base64')})
  }catch(e){const reason=e?.name==='TimeoutError'?'timeout':e?.code==='ENOENT'?'missing_file':e?.code==='ERR_MODULE_NOT_FOUND'?'missing_module':/net::ERR/.test(e?.message)?'network':'failed'
 console.warn('DXN preview',stage,reason);return res.status(probe?200:502).json({stage,reason})}
 finally{clearTimeout(timer);if(browser)await browser.close().catch(()=>{});busy=false}
}