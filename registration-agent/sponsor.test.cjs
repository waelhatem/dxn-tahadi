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
