const {submitOnce,finish,valid,readSuccess}=require('./finish.cjs')
const {begin}=require('./ticket.cjs')
const {inspectReview}=require('./agent.cjs')
const {chromium}=require('playwright-core')
const test=require('node:test'),assert=require('node:assert/strict')
test('private completion: consent, single submit, optional purchase, verified receipt and failed persistence',async()=>{
 const browser=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME}:{})
 try{
 const page=await browser.newPage()
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}))
 await page.goto('https://eworld.dxn2u.com/auth/register/distributor/')
 const draft={market:'IRAQ',sponsorNo:'111111111',fullName:'Test Applicant',birth:'1990-05-15',gender:'ذكر',nationality:'IRAQI',en:'House 5',reviewState:'-',city:'Basra',zip:'61001',lang:'English',email:'test@example.com'}
 const c={email:draft.email,phone:'+9647700000000',ic:'TEST123'}
 const rows=['Country: IRAQ','Sponsor Code: 111111111','Sponsor Name: Sponsor','Full Name: Test Applicant','Gender: Male','Nationality: IRAQI','Birth Date: 15 May 1990','IC No. / Passport No: TEST123','Mobile No: +9647700000000','E-mail: test@example.com','Address: House 5','City: Basra','State: -','Post Code: 61001','Language: English']
 const html='<main>'+rows.join('<br>')+'<br><label><input type=checkbox>I have read and agree to the above declaration. *</label><button>Continue</button></main>'
 const ok='<main>Registration Successful<br>Distributor Code: 222222222<br>Test Applicant<br>test@example.com<br>Sponsor Code: 111111111</main>'
 for(const purchase of [false,true]){
  await page.setContent(html)
  const report=await inspectReview(page,draft,'Sponsor',c)
  assert(valid(report),JSON.stringify(report.checks))
  const s={page,draft,c,report,sponsorName:'Sponsor',ticket:begin(draft)}
  let reserved=0,saved=0
  const submit=()=>submitOnce(s,async()=>true,()=>reserved++)
  await assert.rejects(submit)
  await page.check('input')
  await assert.rejects(()=>submitOnce(s,async()=>false,()=>reserved++))
  await page.evaluate(({ok,purchase})=>{
   document.querySelector('button').onclick=()=>{
    if(!purchase){document.body.innerHTML=ok;return}
    document.body.innerHTML='<button>Continue without purchase</button><button>Shop now</button>'
    document.querySelector('button').onclick=()=>document.body.innerHTML=ok
   }
  },{ok,purchase})
  await submit()
  await assert.rejects(submit)
  assert.equal(reserved,1)
  const result=await finish(s,async()=>'skip',async(ticket,receipt)=>{
   saved++
   if(purchase)throw Error('offline')
   return {code:receipt.code,added:true}
  },4000)
  assert.equal(saved,1)
  assert.equal(result.stored,!purchase)
  assert.equal(result.code,'222222222')
  assert.equal(result.activationStatus,'pending')
  await page.setContent(ok.replace('test@example.com','other@example.com'))
  assert.equal(await readSuccess(s),null)
 }
 }finally{await browser.close()}
})
