const worker=require('./agent.cjs')
module.exports=async function session({page,req,res,probe,review,c,x,mark,save}){
  mark('open')
  await worker.openRegistration(page)
  mark('intro')
  const enter=page.locator('button').filter({hasText:/I have read and understand/i})
  mark("wait_intro")

  mark('intro_click')
  mark('store_prompt')
  const dialog=page.getByRole('alertdialog').filter({hasText:/Switch Country/i})
  const dismissed=await dialog.waitFor({state:'visible',timeout:7500}).then(()=>true,()=>false)
  if(dismissed){
   await dialog.getByText('Close',{exact:true}).click({timeout:9500})
   await dialog.waitFor({state:'hidden',timeout:4000})
  }
  mark('intro_click')
  mark('retail_prompt')
  const retail=page.getByRole('dialog').filter({hasText:'Choose Retail Purchase Location'})
  if(await retail.waitFor({state:'visible',timeout:5500}).then(()=>true,()=>false)){
   await retail.getByRole('button',{name:'Close',exact:true}).click({timeout:6500})
   await retail.waitFor({state:'hidden',timeout:4000})
  }
  mark('intro_click')
  await enter.click({trial:probe,timeout:14000})
  if(probe)return res.json({stage:'intro_clickable',dismissed})
  mark('profile')
  await page.getByText('-- Select Country --',{exact:true}).waitFor()
  const draft=x?{...x,sponsorNo:String(req.body.sponsor)}:{market:'IRAQ',sponsorNo:String(req.body.sponsor),fullName:'Test Applicant',birth:'1990-05-15',gender:'ذكر',nationality:'IRAQI',lang:'English',en:'Al Hussein District, Street 15, House 24, Al Zubair, Basra',city:'Basra',region:'Basra',zip:'61006'}
  const ticket=require('../registration-agent/ticket.cjs').begin({...draft,email:c?.email})
  const result=await worker.prepare(page,draft,mark)
  if(result.stage!=='stopped_before_continue'){console.warn("DXN preview",result.stage);return res.json({stage:result.stage})}
  mark('password')
  const matched=await ticket.fill(page)
  if(!matched)result.needsReview.push('password')
  if(review){
   mark('profile_unknown')
   const issue=await worker.contactFields(page,c)
   if(issue)return res.json(issue)
  }
  mark('requirements')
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
   if(required[0]?.key==='email')return res.json(await worker.emailIssue(page,'pending'))
   if(required.length===1&&required[0].key==='phone')return res.json(await worker.phoneIssue(page,'pending'))
   if(required.length)return res.json({stage:'needs_fields',keys:[...new Set(required.map(r=>r.key))],labels:[...new Set(required.map(r=>r.label))],withheld:!!withheld.length})
  }
  if(review){
   mark('review_click')
   const checked={...draft,reviewState:result.stateMode==='dash_only'?'-':draft.region}
   const report=await worker.reviewOnly(page,checked,result.sponsorName,c)
   if(report.stage==='review_reached'&&save)save({page,ticket,draft:checked,sponsorName:result.sponsorName,c,report})
   return res.json(report)
  }
  mark('capture')
  const shot=await page.screenshot({type:'jpeg',quality:72,fullPage:true,mask:[page.locator('input[type=password],input[name="sponsorCode"],input[name="sponsorName"]')]})
  return res.json({stage:result.stage,activationStatus:require('../registration-agent/ticket.cjs').activationStatus(null),state:result.stateMode,withheld:pending.length>0,missing:result.needsReview,image:shot.toString('base64')})

}