const test=require('node:test'),assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const {randomUUID,generateKeyPairSync}=require('node:crypto')
const {begin}=require('./ticket.cjs')
const {inspectReview}=require('./agent.cjs')
test('authenticated mobile approval is bound to owner and one DXN session',async()=>{
 const oldFetch=global.fetch
 const token=randomUUID(),other=randomUUID(),uid=randomUUID()
 const pub=generateKeyPairSync('rsa',{modulusLength:3072}).publicKey.export({type:'spki',format:'der'}).toString('base64')
 let row,commits=0
 process.env.SUPABASE_SECRET_KEY='local-only'
 process.env.DXN_AGENT_INBOX='enabled'
 global.fetch=async(url,opt)=>{
 const u=new URL(url),q=u.searchParams
 const body=opt.body&&JSON.parse(opt.body),res=v=>({ok:true,json:async()=>v})
 if(url.includes('app_current_user_id'))return res(uid)
 if(url.includes('app_users'))return res([{role:'member',member_id:uid}])
 if(url.includes('/members?'))return res([{member_no:'333333333'}])
 if(url.includes('/dxn_agent_keys'))return res([{id:uid,spki:pub}])
 if(url.includes('/agent_record_v1')){commits++;return res(true)}
 if(!url.includes('dxn_mobile_completion'))throw Error()
 if(opt.method==='DELETE'||q.has('limit'))return res([])
 if(opt.method==='POST'){row=body;return res([row])}
 if(q.get('owner_tag')!=='eq.'+row.owner_tag||q.get('id')!=='eq.'+row.id||q.has('phase')&&q.get('phase')!=='eq.'+row.phase)return res([])
 if(opt.method==='PATCH')Object.assign(row,body)
 return res([row])
 }
 const bridge=require('./mobile.cjs')
 const browser=await chromium.launch(process.env.TEST_CHROME?{executablePath:process.env.TEST_CHROME}:{})
 try{
 assert(await bridge.authorize(token,'333333333'))
 assert(await bridge.authorize(token,'111111111'))
 assert(!await bridge.authorize('', '111111111'))
 assert(!await bridge.authorize(token,'123'))
 const p=await browser.newPage()
 await p.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}))
 await p.goto('https://eworld.dxn2u.com/auth/register/distributor/')
 const draft={market:'IRAQ',sponsorNo:'111111111',fullName:'Test Applicant',birth:'1990-05-15',gender:'ذكر',nationality:'IRAQI',en:'House 5',reviewState:'-',city:'Basra',zip:'61001',lang:'English',email:'test@example.com'}
 const c={email:draft.email,phone:'+9647700000000',ic:'TEST123'}
 const rows=['Country: IRAQ','Sponsor Code: 111111111','Sponsor Name: Sponsor','Full Name: Test Applicant','Gender: Male','Nationality: IRAQI','Birth Date: 15 May 1990','IC No. / Passport No: TEST123','Mobile No: +9647700000000','E-mail: test@example.com','Address: House 5','City: Basra','State: -','Post Code: 61001','Language: English','Declaration','Example conditions for local testing only. '.repeat(5)]
 await p.setContent('<main>'+rows.join('<br>')+'<br><label><input type=checkbox>I have read and agree to the above declaration. *</label><button>Continue</button></main>')
 await p.evaluate(()=>{document.querySelector('button').onclick=()=>document.body.innerHTML='<main>Registration Successful<br>Distributor Code: 222222222<br>Test Applicant<br>test@example.com</main>'})
 const report=await inspectReview(p,draft,'Sponsor',c)
 const s={page:p,draft,c,report,sponsorName:'Sponsor',ticket:begin(draft)}
 let done
 const result=await bridge.run(s,token,event=>{
  done=(async()=>{
   assert.equal(event.sponsorName,"Sponsor")
   const args={token,id:event.id,sponsor:draft.sponsorNo,action:'approve',accepted:true}
   assert(!await bridge.decision({...args,token:other}))
   assert(!await bridge.decision({...args,sponsor:'333333333'}))
   assert(!await bridge.decision({...args,accepted:false}))
   assert(await bridge.decision(args))
   assert(!await bridge.decision(args))
  })()
 },()=>false)
 await done
 assert.equal(result.stage,'completed')
 assert.equal(result.stored,true)
 assert.equal(commits,1)
 assert.equal(row.phase,'completed')
 }finally{global.fetch=oldFetch;await browser.close()}
})
