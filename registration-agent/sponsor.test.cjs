const {chromium}=require('playwright-core'),assert=require('node:assert/strict')
const {requiredFields}=require('./agent.cjs')
require('node:test')('sponsor controls do not redirect to verified code',async()=>{
 const b=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME}:{})
 try{
 const page=await b.newPage()
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<form><input name="sponsorCode" value="111111111" required><input name="sponsorName" readonly value="Test Sponsor"><label>Other sponsor consent *<input name="sponsorConsent" type="checkbox" required></label><input name="mobile" required><input name="district" required></form>'}))
 await page.goto('https://eworld.dxn2u.com/auth/register/distributor/')
 const scan=()=>requiredFields(page,{sponsorNo:'111111111'},'Test Sponsor')
 assert.deepEqual((await scan()).map(r=>r.key),['','phone','area'])
 await page.locator('form').evaluate(form=>form.insertAdjacentHTML('beforeend','<div data-slot="form-item"><label>Sponsor Code *</label><div><button id="noSponsorCode" role="checkbox" type="button"></button><input type="checkbox"><label for="noSponsorCode">Tick here if you do not have Sponsor Code</label></div></div>'))
 assert.deepEqual((await scan()).map(r=>r.key),['','phone','area'])
 const mirror=page.locator('#noSponsorCode + input')
 await mirror.check()
 assert.match((await scan()).at(-1).label,/عدم وجود/)
 await mirror.uncheck()
 await mirror.evaluate(c=>c.required=true)
 assert.equal((await scan()).length,4)
 await mirror.evaluate(c=>c.closest('[data-slot]').remove())
 await page.locator('[name=sponsorCode]').evaluate(el=>el.setAttribute('aria-invalid','true'))
 assert.equal((await scan())[0].key,'')
 await page.locator('[name=sponsorCode]').fill('')
 assert.equal((await scan())[0].key,'sponsorNo')
 }finally{await b.close()}
})
require('node:test')('residence drives dial code and review is read only',async()=>{
 const {contactFields,reviewOnly}=require('./agent.cjs')
 const b=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME}:{})
 try{
 const p=await b.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:`<h1>New Distributor Registration Form</h1><span>Review</span>
 <button role=combobox onclick="document.querySelector('div').hidden=false">IRAQ +964</button>
 <div hidden role=option onclick="document.querySelector('button').innerText=this.innerText;this.hidden=true">SYRIAN ARAB REPUBLIC +963</div>
 <input name=sponsorCode value="111111111"><input name=sponsorName value="Sponsor"><input name=fullName value="Test Applicant">
 <input name=icPassportNo><input name=mobileNo><input name=email>
 <button onclick="window.clicks=1;document.body.innerHTML='Review Sponsor Code Full Name Terms and Conditions <button onclick=window.clicks++>Continue</button>'">Continue</button>`}))
 await p.goto('https://eworld.dxn2u.com/auth/register/distributor/')
 const c={residence:'SY',phone:'+963900000000',email:'test@example.com',ic:'TEST123'}
 const draft={market:'IRAQ',sponsorNo:'111111111',fullName:'Test Applicant'}
 const iraq={...c,residence:'IQ',phone:'+9647700000000'}
 const email=p.locator('[name=email]')
 await email.evaluate(e=>{e.type='email';e.value='prefilled@example.com';e.onblur=()=>e.value=e.value.replace('@example.com','@EXAMPLE.COM')})
 assert.equal(await contactFields(p,iraq),undefined)
 assert.equal(await email.inputValue(),'test@EXAMPLE.COM')
 await email.evaluate(e=>{e.setAttribute('aria-describedby','error');e.insertAdjacentHTML('afterend','<span id="error">Email already registered</span>')})
 assert.equal((await require('./agent.cjs').emailIssue(p,'rejected')).reason,'used')
 await p.locator('#error').evaluate(e=>e.remove())
 await email.fill('other@example.com')
 assert.equal((await contactFields(p,iraq,true)).reason,'changed')
 await p.locator('[name=mobileNo]').fill('0')
 assert.equal(await contactFields(p,iraq),undefined)
 assert.equal(await p.locator('[name=mobileNo]').inputValue(),'7700000000')
 await p.locator('[name=mobileNo]').fill('770 000 0000')
 assert.equal(await contactFields(p,iraq,true),undefined)
 await p.locator('[name=mobileNo]').fill('7700000001')
 assert.equal((await contactFields(p,iraq,true)).reason,'changed')
 await p.locator('[name=mobileNo]').evaluate(e=>e.parentElement.setAttribute('data-slot','form-item'))
 await p.evaluate(()=>document.body.append('Mobile already registered'))
 assert.equal((await require('./agent.cjs').phoneIssue(p,'rejected')).reason,'used')
 assert.equal(await contactFields(p,c),undefined)
 assert.equal(await p.locator('[name=mobileNo]').inputValue(),'900000000')
 assert.equal((await reviewOnly(p,draft,'Sponsor',{...c,phone:'+9647700000000'})).keys[0],'phone')
 assert.equal((await reviewOnly(p,draft,'Sponsor',c)).stage,'review_reached')
 assert.equal(await p.evaluate(()=>window.clicks),1)
 }finally{await b.close()}
})

require('node:test')('state supports preselected dash, dash list and named options',async()=>{
 const {selectState}=require('./agent.cjs')
 const b=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME}:{})
 try{
 const p=await b.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<body></body>'}))
 await p.goto('https://eworld.dxn2u.com/auth/register/distributor/')
 const render=(current,options)=>p.setContent(`<div data-slot=form-item><label>State / Province *</label><button role=combobox onclick="window.opened=true;document.querySelector('section').hidden=false">${current}</button><section hidden role=listbox>${options.map(n=>'<div role=option onclick="document.querySelector(\'button\').innerText=this.innerText;this.parentElement.hidden=true">'+n+'</div>').join('')}</section></div>`)
 await render('-',['-'])
 assert.equal(await selectState(p,'Basra','IRAQ'),'dash_only')
 assert.equal(await p.evaluate(()=>!!window.opened),false)
 await render('-- Select State --',['-'])
 assert.equal(await selectState(p,'Basra','IRAQ'),'dash_only')
 await render('-- Select State --',['Hama','Damascus'])
 assert.equal(await selectState(p,'Hama','SYRIA'),'named')
 assert.equal(await selectState(p,'Basra','SYRIA'),null)
 }finally{await b.close()}
})

require('node:test')('review compares labeled fields, excludes secrets, never presses purchase or agreement',async()=>{
 const {inspectReview,afterReview}=require('./agent.cjs')
 const b=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME}:{})
 try{
 const p=await b.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main>Review<br>Full Name<br>Test Applicant<br>Sponsor Code: 111111111<br>Mobile No: +964 7700000000<br>E-mail: other@example.com<br>IC No. / Passport No: ***123<br>Birth Date: 15/05/1990<br><label><input type=checkbox>I agree to the terms</label><button>Continue</button></main>'}))
 await p.goto('https://eworld.dxn2u.com/auth/register/distributor/')
 const draft={market:'IRAQ',sponsorNo:'111111111',fullName:'Test Applicant',birth:'1990-05-15',email:'test@example.com'}
 const result=await inspectReview(p,draft,'Sponsor',{email:draft.email,ic:'TEST123',phone:'+9647700000000'})
 assert.deepEqual(result.checks,{market:'unknown',sponsorNo:'match',sponsorName:'unknown',fullName:'match',birth:'match',ic:'unknown',phone:'match',email:'different'})
 assert.equal(result.declaration,'I agree to the terms')
 assert(!JSON.stringify(result).includes('@'))
 assert(!await p.locator('input').isChecked())
 const run=async html=>{
  await p.setContent('<main>'+html+'</main>')
  return inspectReview(p,{market:'IRAQ',birth:'1990-05-15',en:'Street 15, House 24'},'',{})
 }
 for(const date of ['15 May 1990','May 15, 1990','15/5/1990','1990/05/15','١٥-٠٥-١٩٩٠']){
  const report=await run('Country Code: +964<br>Country of Registration: Iraq<br>Address<br>Address 1<br>Street 15,<br>House 24<br>Address Line 2: -<br>Birth Date: '+date)
  assert.deepEqual(report.checks,{market:'match',birth:'match',en:'match'})
 }
 const conflict=await run('Country: Jordan<br>Country: Iraq<br>Address: House 25<br>Birth Date: 16 May 1990')
 assert.deepEqual(conflict.checks,{market:'unknown',birth:'different',en:'different'})
 assert.equal(conflict.reasons.market,'multiple')
 const absent=await run('Country of Residence: Iraq<br>Address Line 2: Street 15, House 24<br>Birth Date: unknown')
 assert.deepEqual(absent.checks,{market:'unknown',birth:'unknown',en:'unknown'})
 assert.equal((await afterReview(p)).stage,'unconfirmed_after_review')
 await p.setContent('<button>Continue without purchase</button><button>Shop now</button>')
 assert.equal((await afterReview(p)).stage,'purchase_choice')
 const ticket=require('./ticket.cjs').begin(draft)
 const receipt={stage:'completed',code:'222222222',email:draft.email,sponsorName:'Sponsor',sponsorCode:draft.sponsorNo}
 assert.throws(()=>ticket.record({...receipt,code:''}))
 assert.equal((await afterReview(p,receipt)).stage,'completed')
 const record=ticket.record(receipt)
 assert.equal(record.activationStatus,'pending')
 assert.equal(record.status,'not_delivered')
 assert.equal(ticket.record(receipt).id,record.id)
 }finally{await b.close()}
})

require('node:test')('gender waits for delayed rendering and rechecks without changing the form',async()=>{
 const {selectGender}=require('./agent.cjs')
 const b=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME}:{})
 try{
 const p=await b.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:`<div data-slot="form-item"><label>Gender *</label><button role=combobox onclick="document.querySelector('section').hidden=false">Male</button><section hidden role=listbox><div role=option>Male</div><div role=option>Female</div></section></div>
 <script>document.querySelector('section').onclick=e=>{e.currentTarget.hidden=true;setTimeout(()=>document.querySelector('button').innerText=e.target.innerText,180)}</script>`}))
 await p.goto('https://eworld.dxn2u.com/auth/register/distributor/')
 assert.equal(await selectGender(p,'أنثى'),true)
 assert.equal(await selectGender(p,'ذكر',true),false)
 assert.equal(await selectGender(p,'أنثى',true),true)
 assert.equal(await selectGender(p,'ذكر'),true)
 assert.equal(await selectGender(p,''),false)
 }finally{await b.close()}
})

require('node:test')('address overflow uses only necessary fields and never silently truncates',async()=>{
 const {writeAddress,inspectReview}=require('./agent.cjs')
 const b=await chromium.launch({executablePath:process.env.TEST_CHROME})
 try{
 const p=await b.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:['','2','3'].map(n=>'<input maxlength="30" name="addressFull.address'+n+'">').join('')}))
 await p.goto('https://eworld.dxn2u.com/auth/register/distributor/')
 for(const [i,en] of ['House 24','Al Mirbad Al Jadeed, Al Zubair, Basra','Street 15, House 24, Sample Test District, Test City, Basra, Iraq'].entries()){
  assert(await writeAddress(p,en))
  const lines=await p.locator('input').evaluateAll(es=>es.map(e=>e.value).filter(Boolean))
  assert.equal(lines.length,i===0?1:3)
  if(i===1)assert.deepEqual(lines,['Al Mirbad Al Jadeed','Al Zubair','Basra'])
  assert.equal(lines.join(' ').replaceAll(',',''),en.replaceAll(',',''))
 }
 await p.setContent('<main>Address (1): Al Mirbad Al Jadeed<br>Address (2): Al Zubair<br>Address (3): Basra<br>City: Basra</main>')
 const data={en:'Al Mirbad Al Jadeed, Al Zubair, Basra'}
 assert.equal((await inspectReview(p,data,'',{})).checks.en,'match')
 for(const html of ['<dt>Address</dt><dd>Al Mirbad Al Jadeed<br>Al Zubair<br>Basra</dd>','<address>Al Mirbad Al Jadeed<br>Al Zubair<br>Basra</address>','<h3>Delivery Address</h3>Al Mirbad Al Jadeed<br>Al Zubair<br>Basra<br>State / Province: -']){
  await p.setContent('<main>'+html+'</main>')
  assert.equal((await inspectReview(p,data,'',{})).checks.en,'match')
 }
 for(const html of ['Address: ***<br>City: Basra','Address 2: Al Zubair<br>Address 3: Basra','Address: Al Mirbad Al Jadeed<br>Al Zubair<br>City: Basra']){
  await p.setContent('<main>'+html+'</main>')
  assert.notEqual((await inspectReview(p,data,'',{})).checks.en,'match')
 }
 await p.setContent('<main>Address 1: Al Mirbad Al Jadeed<br>Address 3: Basra</main>')
 assert.notEqual((await inspectReview(p,data,'',{})).checks.en,'match')
 await p.setContent('<input maxlength="30" name="addressFull.address">')
 assert.equal(await writeAddress(p,'X'.repeat(31)),false)
 assert.equal(await writeAddress(p,'House '.repeat(20)),false)
 await p.setContent('<main>Address: House 24,<br>Address Line 2: Al Zubair<br>Address Line 3: Basra<br>City: Basra</main>')
 assert.equal((await inspectReview(p,{en:'House 24, Al Zubair, Basra'},'',{})).checks.en,'match')
 }finally{await b.close()}
})

require('node:test')('review distinguishes delays, errors and remaining form',async()=>{
 const {waitReview}=require('./agent.cjs')
 const b=await chromium.launch({executablePath:process.env.TEST_CHROME})
 try{
 const p=await b.newPage()
 await p.setContent('<input name=sponsorCode>Review Sponsor Code Full Name Agreement')
 assert.equal((await waitReview(p,350)).reason,'profile')
 await p.setContent('<div role=alert>Email already registered</div>')
 assert.deepEqual(await waitReview(p,600),{key:'email',reason:'used'})
 await p.setContent('<div role=alertdialog>Unexpected error</div>')
 assert.equal((await waitReview(p,600)).reason,'alert')
 await p.setContent('<div>Unrecognized</div>')
 assert.equal((await waitReview(p,350)).reason,'layout')
 await p.setContent('<input name=sponsorCode><script>setTimeout(()=>document.body.innerText="Review Sponsor ID Full Name Terms & Conditions",9500)</script>')
 assert.equal((await waitReview(p)).review,true)
 }finally{await b.close()}
})
