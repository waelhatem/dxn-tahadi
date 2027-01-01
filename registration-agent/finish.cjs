'use strict'
const {inspectReview,afterReview}=require('./agent.cjs')
const {saveCompletedCard}=require('./complete.cjs')
const {confirmDialog,consentBox}=require('./review-controls.cjs')
const origin='https://eworld.dxn2u.com'
function valid(report){
 const keys='market sponsorNo sponsorName fullName birth gender nationality ic phone email en region city lang'.split(' ')
 return report?.stage==='review_reached'&&!!report.declaration&&keys.every(k=>report.checks[k]==='match')&&Object.values(report.checks).every(v=>v==='match')
}
function trusted(page){
 if(new URL(page.url()).origin!==origin)throw Error('Unexpected page')
}
async function submitOnce(s,authorize,reserve){
 if(s.sent||!valid(s.report))throw Error('Review required')
 const {page,draft,c,sponsorName}=s
 trusted(page)
 const check=page.locator('label:visible').filter({hasText:/I (?:have read and )?agree|أوافق/i})
 const next=page.getByRole('button',{name:/^(Continue|Submit|Complete Registration|Confirm Registration|استمرار|إتمام التسجيل|استمر|متابعة|موافق|OK)$/i})
 if(await check.count()!==1||await next.count()!==1)throw Error('Unexpected controls')
 const accepted=async()=>{
  const box=await consentBox(page,s.report.declaration)
  return !!box&&await box.isChecked()
 }
 if(!await authorize()||!await accepted())throw Error('Approval missing')
 const fresh=await inspectReview(page,draft,sponsorName,c)
 if(!valid(fresh)||fresh.declaration!==s.report.declaration||JSON.stringify(fresh.checks)!==JSON.stringify(s.report.checks))throw Error('Changed review')
 if(!await next.isEnabled()||!await accepted()||s.sent)throw Error('Not ready')
 trusted(page)
 s.sent=true
 await reserve()
 trusted(page)
 s.checkpoint='continue'
 await next.click({timeout:8000})
 s.checkpoint='response'
}
async function readSuccess(s){
 const {page,draft,c,sponsorName}=s
 trusted(page)
 if(!s.sent)return null
 const card=page.locator('main:visible')
 if(await card.count()!==1)return null
 const text=await card.innerText()
 if(!/registration (?:is |was )?(?:successful|completed)|successfully registered|تم التسجيل بنجاح/i.test(text))return null
 const codes=[...text.matchAll(/(?:^|\n)\s*(?:DXN\s+)?(?:distributor|member(?:ship)?|DXN)\s*(?:ID|code|number|no\.?|#)\s*[:：]?\s*(\d{9})(?!\d)/gim)].map(m=>m[1])
 if(new Set(codes).size!==1||codes[0]===draft.sponsorNo)return null
 const emails=text.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]+/g)||[]
 if(!emails.some(v=>v.toLowerCase()===c.email.toLowerCase()))return null
 if(!text.toUpperCase().replace(/\s+/g,' ').includes(draft.fullName.toUpperCase().replace(/\s+/g,' ')))return null
 const sponsor=text.match(/sponsor\s*(?:code|no\.?|ID)\s*[:：]?\s*(\d+)/i)
 if(sponsor&&sponsor[1]!==draft.sponsorNo)return null
 if(/password\s*[:：]\s*[a-z0-9]/i.test(text))return null
 const joinDate=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Baghdad'}).format(new Date())
 return {card,receipt:{stage:'completed',email:c.email,sponsorCode:draft.sponsorNo,sponsorName,code:codes[0],joinDate}}
}
async function finish(s,choose,persist=saveCompletedCard,limit=120000){
 if(!s.sent)throw Error('Not submitted')
 const until=Date.now()+limit
 let asked=false
 while(Date.now()<until){
  s.checkpoint='receipt'
  const success=await readSuccess(s)
  if(success){
   const {card,receipt}=success
   const entry=s.ticket.record(receipt)
   let stored=false
   try{const saved=await persist(s.ticket,receipt,card);stored=saved.code===entry.code&&saved.added===true}catch{}
   return {stage:'completed',code:entry.code,password:entry.password,activationStatus:'pending',stored}
  }
  s.checkpoint='dialog'
  if(s.unrecognizedDialog)return {stage:'uncertain',reason:'dialog'}
  if(!s.confirmed&&await confirmDialog(s.page)){s.confirmed=true;continue}
  s.checkpoint='afterReview'
  if(!asked&&(await afterReview(s.page)).stage==='purchase_choice'){
   asked=true
   const choice=await choose()
   if(choice==='skip'){
    trusted(s.page)
    s.checkpoint='skip'
    const skip=s.page.getByRole('button',{name:/without (?:any )?(?:purchase|purchasing|shopping)|skip (?:the )?purchase|(?:بدون|دون) (?:ال)?شراء/i})
    if(await skip.count()!==1)throw Error('Manual selection required')
    await skip.click({timeout:4500})
   }else if(choice!=='manual')throw Error('No choice')
  }
  await s.page.waitForTimeout(650)
 }
 return {stage:'unknown',reason:'timeout'}
}
module.exports={submitOnce,finish,readSuccess,valid}
