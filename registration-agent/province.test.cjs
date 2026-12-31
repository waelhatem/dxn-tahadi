const {selectState}=require('./agent.cjs')
const assert=require('node:assert/strict')
const test=require('node:test')
async function run(names,requested='Hama',market='SYRIA'){
 let selected='Select State'
 const box={count:async()=>1,innerText:async()=>selected,getAttribute:async()=>null,isEnabled:async()=>true,click:async()=>{}}
 const group={locator:()=>box}
 const list={count:async()=>0,waitFor:async()=>{},getByRole:()=>({first:()=>list,allTextContents:async()=>names,nth:i=>({click:async()=>{selected=names[i]}})})}
 return selectState({url:()=> 'https://eworld.dxn2u.com/auth/register/distributor/',locator:()=>({filter:()=>group}),getByRole:()=>list},requested,market)
}
test('Syrian provinces require one exact alias',async()=>{
 for(const label of ['HAMA','HAMAH','Hama Governorate','حماة','Hamah Province'])assert.equal(await run(['HOMS',label]),'named')
 assert.equal(await run(['HAMA','HAMAH']),null)
 assert.equal(await run(['HOMS']),null)
 assert.equal(await run(['HAMAH'],'Hama','IRAQ'),null)
 assert.equal(await run(['-']),'dash_only')
 assert.equal(await run(['Damascus'],'Rural Damascus / Rif Dimashq'),null)
})