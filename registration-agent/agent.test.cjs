// node --test registration-agent/agent.test.cjs (playwright-core with Chromium)
const test=require('node:test'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const agent=require('./agent.cjs')
const fs=require('node:fs')
const path=require('node:path')
const origin='https://preview.example.org'
test('preview ticket to isolated distributor profile',async()=>{
 const b=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME}:{});try{
 const p=await b.newPage()
 await p.route('**/*',r=>r.request().url()===origin+'/registration-demo.html'?r.fulfill({contentType:'text/html',body:fs.readFileSync(path.join(__dirname,'../registration-demo.html'))}):r.abort())
 await p.goto(origin+'/registration-demo.html#start')
 p.setDefaultTimeout(6000)
 const fill=async dict=>{for(const [k,v] of Object.entries(dict))await p.fill('[name="'+k+'"]',v)},next=()=>p.click('[type=submit]')
 await fill({market:'العراق',sponsorNo:'000000000'});await next()
 await fill({fullName:'Test Applicant',day:'15',month:'05',year:'1990',ic:'TEST123',nationality:'عراقية'})
 await p.selectOption('[name=gender]','ذكر');await next()
 await fill({residence:'العراق',region:'البصرة',city:'البصرة',area:'الزبير',address:'حي الحسين، شارع 15، منزل 24',phone:'+9640000000000',email:'demo@example.com'})
 await next()
 const draft=await agent.readDraft(p,origin)
 assert.equal(draft.zip,'61006')
 for(const key of ['ic','phone','email','password','key'])assert(!(key in draft))
 const page=await b.newPage()
 page.setDefaultTimeout(5000)
 let choices
 await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:`
 <button onclick="this.textContent='IRAQ';openMenu(this,['IRAQ'])">-- Select Country --</button>
 <input name="sponsorCode" onblur="document.querySelector('[readonly]').value='TEST SPONSOR'"><input readonly name="sponsorName">
 <input name="fullName"><input name="addressFull.address"><input name="addressFull.city"><input name="addressFull.postCode">
 <div role="combobox"><span>Male</span></div>
 <button onclick="document.querySelector('dialog').showModal()">-- Select Nationality --</button>
 <dialog><input role="combobox"><span onclick="document.querySelector('dialog').close();document.querySelector('dialog').remove();document.querySelector('output').textContent='IRAQI'">IRAQI</span></dialog><output></output>
 <button onclick="this.hidden=true;document.querySelector('article').hidden=false">Birth Date</button>
 <article hidden><select aria-label="Choose the Year"><option>1990</option></select><select aria-label="Choose the Month"><option>May</option></select>
 <button onclick="this.textContent='15/05/1990'">Tuesday, May 15th, 1990</button></article>
 <div role="combobox" onclick='openMenu(this,${JSON.stringify(choices)})'><span>-- Select State --</span></div>
 <div role="combobox"><span>English</span></div>
 <button onclick="document.title='submitted'">Continue</button>
 <script>
 function openMenu(el,opts){
 const box=document.createElement('div');box.role='listbox'
 for(const item of opts){const o=document.createElement('div');o.role='option';o.textContent=item;o.onclick=()=>{el.textContent=item;box.remove()};box.append(o)}
 document.body.append(box)
 }
 </script>`}))
 for(const [options,expected] of [[['-'],'-'],[['-','Basra'],'Basra'],[['-','Other'],null]]){
 choices=options
 await agent.openRegistration(page)
 const result=await agent.prepare(page,draft)
 assert.equal(result.stage,'stopped_before_continue')
 assert.equal(result.sponsorName,'TEST SPONSOR')
 assert.deepEqual(result.needsReview,expected?[]:['province'])
 assert.equal(await page.title(),'')
 assert.equal(await page.locator('input[name="addressFull.postCode"]').inputValue(),'61006')
 assert.match(await page.locator('input[name="addressFull.address"]').inputValue(),/Al Zubair, Basra/)
 if(expected)assert((await page.getByRole('combobox').allTextContents()).includes(expected))
 }
 }finally{await b.close()}
})