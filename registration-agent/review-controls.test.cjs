'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const {consentBox,acceptDeclaration,confirmationText,confirmDialog,withConfirmation}=require('./review-controls.cjs')
const url=()=> 'https://eworld.dxn2u.com/auth/register/distributor/'
const statement='I have read and agree to the above declaration. *'
function mock(){
 const metrics={checked:false,clicked:0}
 const box={getClientRects:()=>[1],matches:q=>!q.includes('disabled'),closest:()=>null,isVisible:()=>true,isEnabled:()=>true,
  isChecked:()=>metrics.checked,click:()=>{metrics.checked=true;metrics.clicked++}}
 const label={closest:()=>null,control:box,querySelectorAll:()=>[],innerText:statement}
 const locator={filter:({hasText})=>{assert(hasText.test(statement));return locator},scrollIntoViewIfNeeded:async()=>{},count:async()=>1,
  evaluateHandle:async f=>({asElement:()=>f(label)})}
 return {page:{url,locator:()=>locator},metrics,label,locator}
}
test('select the associated declaration once, even when the prose is not extractable',async()=>{
 const {page,metrics}=mock()
 assert.equal(await consentBox(page,'Subscribe'),null)
 await acceptDeclaration(page,statement)
 await assert.rejects(()=>acceptDeclaration(page,statement))
 assert.equal(metrics.clicked,1)
})
test('never tick a non-unique control or unrelated page',async()=>{
 const {page,metrics,locator}=mock()
 locator.count=()=>2
 assert.equal(await consentBox(page,statement),null)
 locator.count=()=>1
 page.url=()=> 'https://example.com/'
 assert.equal(await consentBox(page,statement),null)
 assert.equal(metrics.clicked,0)
})
test('recognize only relevant confirmation texts',()=>{
 for(const message of ['Are you sure you want to continue?','Do you wish to proceed with your registration?','هل أنت متأكد من الاستمرار؟'])assert(confirmationText(message))
 for(const message of ['OK','Unable to submit, do you want to continue?', 'Please confirm payment to register','Do you want to continue shopping?','هل تريد متابعة الشراء؟','Are you sure you want to delete your application?','Do you want to reset your application?'])assert(!confirmationText(message))
})
test('native confirmation limited to one pending registration',async()=>{
 let handler,ok=0,no=0
 const page={url,on:(t,f)=>{handler=f},off:()=>{handler=null}}
 const dialog={type:()=> 'confirm',message:()=> 'Do you want to proceed?',accept:async()=>ok++,dismiss:async()=>no++}
 const s={sent:true,page}
 await withConfirmation(s,async()=>{await handler(dialog);await handler(dialog)})
 assert.equal(ok,1);assert.equal(no,1);assert.equal(handler,null)
})
test('never approve a purchase, even in a visible OK dialog',async()=>{
 let clicked=0
 const dialog={count:()=>1,first:()=>dialog,innerText:()=> 'Are you sure you want to continue?',getByRole:()=>({first:()=>({waitFor:async()=>{}}),count:()=>1,click:()=>clicked++}),locator:()=>({count:()=>0})}
 const page={url,locator:()=>dialog}
 await confirmDialog(page)
 dialog.innerText=()=> 'Do you want to continue to purchase?'
 await assert.rejects(()=>confirmDialog(page))
 assert.equal(clicked,1)
})
test('hold for explicit consent when the official text is not machine-readable',async()=>{
 process.env.SUPABASE_SECRET_KEY='test-only'
 const {run}=require('./mobile.cjs')
 const {page,metrics}=mock()
 const checks=Object.fromEntries('market sponsorNo sponsorName fullName birth gender nationality ic phone email en region city lang'.split(' ').map(k=>[k,'match']))
 const s={page,report:{stage:'review_reached',declaration:statement,checks},draft:{sponsorNo:'111111111'},sponsorName:'Test Sponsor'}
 const saved=global.fetch
 let pending
 page.evaluate=async()=>''
 global.fetch=async()=>({ok:true,json:async()=>[]})
 try{
  const res=await run(s,'mock',event=>{pending=event},()=>true)
  assert.equal(pending.stage,'awaiting_consent')
  assert.match(pending.terms,/لم يُعرض النص الكامل/)
  assert.equal(metrics.clicked,0)
  assert.equal(res.stage,'expired')
  s.report.checks.sponsorNo='different'
  assert.equal((await run(s,'mock',()=>assert.fail(),()=>true)).liveBlocked,'fields')
 }finally{global.fetch=saved}
})
test('protect pending and completed attempts without revealing applicant details',async()=>{
 const {alreadyReserved,settle}=require('./mobile.cjs')
 const saved=global.fetch
 const hits=[]
 global.fetch=async(url,options)=>{
  hits.push([url,options.method,options.body])
  return {ok:true,json:async()=>[{phase:'sending'}]}
 }
 try{
  assert.equal(await alreadyReserved(' Test@example.com '),true)
  assert.equal(await alreadyReserved('test@example.com'),true)
  assert.equal(hits[0][0],hits[1][0])
  assert(!hits[0][0].includes('example.com'))
  await settle('mock?test=eq.mock','unknown')
  assert.equal(hits[2][1],'PATCH')
  assert.match(hits[2][0],/phase=eq.sending$/)
  assert.deepEqual(JSON.parse(hits[2][2]),{phase:'uncertain'})
  await settle('mock?test=eq.mock','completed')
  assert.deepEqual(JSON.parse(hits[3][2]),{phase:'completed'})
 }finally{global.fetch=saved}
})
