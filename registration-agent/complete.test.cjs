const {completeRegistration}=require('./complete.cjs')
const {begin}=require('./ticket.cjs')
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs')
test('encrypted roundtrip, failed commit, retry and tamper rejection',async()=>{
 const html=fs.readFileSync(__dirname+'/../app/membership-keys.html','utf8')
 const source=html.slice(html.indexOf('  async function importAgentInbox'),html.indexOf('  async function enter('))
 let pub,fail=false,acks=0,failPhoto=true
 const cloudImageRevisions=new Map(),refreshCloudImageIndex=async()=>{},imageAvailable=e=>e.registrationImage.dataUrl.startsWith('data:image/jpeg;base64,')
 const saveCloudImage=async(id,picture)=>{if(failPhoto)throw Error('photo');assert.ok(imageAvailable({registrationImage:picture}));cloudImageRevisions.set(id,1)}
 const document={getElementById:()=>({})}
 const vault={entries:[]},box={enabled:true,items:[]}
 const cloud=async(action,p)=>{
 if(action==='agent_key'){pub=p;box.kid=p.id;return}
 if(action==='agent_ack'){assert.equal(vault.entries.length,1);acks++;return}
 return box}
 const commit=async fn=>{if(fail)throw Error('conflict');fn(vault)}
 const run=eval('('+source.trim()+')'),key={},b64=x=>Buffer.from(x).toString('base64'),unb64=x=>Buffer.from(x,'base64'),encoder=new TextEncoder(),decoder=new TextDecoder(),validPassword=x=>x.length===9,validateName=x=>x.length>2
 await run()
 assert.equal(pub.spki.length,564)
 const t=begin({market:'IRAQ',fullName:'Test Applicant',email:'test@example.com',sponsorNo:'111111111'})
 const receipt={completionJpeg:Buffer.from('ffd8ffdbffd9','hex'),stage:'completed',code:'222222222',sponsorCode:'111111111',sponsorName:'Test Sponsor',email:'test@example.com',joinDate:'2026-12-30'}
 await completeRegistration(t,receipt,async(method,path,p)=>{
 if(method==='GET')return [pub]
 assert.ok(!JSON.stringify(p).includes(receipt.email))
 box.items=[{id:p.ticket,member_no:p.code,sponsor_no:p.sponsor,envelope:p.packet}];return true
 })
 fail=true;await assert.rejects(run());assert.equal(acks,0)
 fail=false;await assert.rejects(run(),/photo/);assert.equal(acks,0)
 failPhoto=false;await run();await run();assert.equal(cloudImageRevisions.size,1)
 assert.equal(acks,2);assert.deepEqual({...t.record(receipt),source:'agent',joinDate:receipt.joinDate},vault.entries[0])
 box.items[0].member_no='333333333';await assert.rejects(run());assert.equal(acks,2)
})