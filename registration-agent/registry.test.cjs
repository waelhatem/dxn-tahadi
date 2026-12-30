const {syncRegistration,statusFor}=require('./registry.cjs')
const assert=require('node:assert/strict'),test=require('node:test')
const entry={id:'test',name:'Test Member',code:'123456789',sponsorCode:'111111111',email:'test@example.org',password:'fixture'}
const receipt={...entry,stage:'completed',joinDate:'2026-12-30'}
test('only four fields, verified receipt, no replay or overwrite',async()=>{
 let count=0,row=null
 const ctx={entry,receipt,lookup:async()=>row,leaderRpc:async(fn,args)=>{
  assert.equal(fn,'leader_add_dxn_team_member_manual')
  assert.deepEqual(args,{p_member_name:entry.name,p_member_no:entry.code,p_sponsor_member_no:entry.sponsorCode,p_join_date:receipt.joinDate})
  count++;row={member_name:entry.name,member_no:entry.code,sponsor_member_no:entry.sponsorCode,join_date:receipt.joinDate};return {ok:true}
 }}
 for(const change of [{code:'DEMO-1'},{stage:'pending'},{joinDate:'2026-02-30'}])await assert.rejects(syncRegistration({...ctx,receipt:{...receipt,...change}}))
 assert.equal((await syncRegistration(ctx)).existing,false)
 assert.equal((await syncRegistration(ctx)).existing,true)
 row.member_name='Other';await assert.rejects(syncRegistration(ctx));assert.equal(count,1)
})
test('status excludes secrets and denies unrelated members',()=>{
 assert.throws(()=>statusFor(entry,{role:'member',memberNo:'222222222'}))
 assert.deepEqual(statusFor(entry,{role:'member',memberNo:entry.sponsorCode}),{memberNo:entry.code,name:entry.name,activation:'pending'})
 assert.equal(statusFor(entry,{role:'leader'},{ticketId:'test',code:entry.code,step:'first_login_activation_form'}).activation,'inactive')
})