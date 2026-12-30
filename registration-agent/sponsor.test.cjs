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
 await page.locator('[name=sponsorCode]').evaluate(el=>el.setAttribute('aria-invalid','true'))
 assert.equal((await scan())[0].key,'')
 await page.locator('[name=sponsorCode]').fill('')
 assert.equal((await scan())[0].key,'sponsorNo')
 }finally{await b.close()}
})