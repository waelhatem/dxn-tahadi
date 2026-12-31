// Server only. Called after verified completion, never by the public test route.
const {webcrypto:{subtle},randomBytes}=require('node:crypto')
async function completeRegistration(ticket,receipt,db){
 const entry=ticket.record(receipt)
 const e={...entry,source:'agent',joinDate:receipt.joinDate}
 if(receipt.completionJpeg){
  const jpeg=receipt.completionJpeg
  if(!Buffer.isBuffer(jpeg)||jpeg.length>320000||jpeg.readUInt16BE(0)!==0xffd8||jpeg.readUInt16BE(jpeg.length-2)!==0xffd9)throw Error('Invalid completion image')
  e.registrationImage={dataUrl:'data:image/jpeg;base64,'+jpeg.toString('base64'),addedAt:e.createdAt}
 }
 if(!/^\d{9}$/.test(e.code)||!/^\d{9}$/.test(e.sponsorCode)||e.code===e.sponsorCode||!/^\d{4}-\d{2}-\d{2}$/.test(receipt.joinDate)||new Date(receipt.joinDate).toISOString().slice(0,10)!==receipt.joinDate)throw Error('Missing registry fields')
 const [key]=await db('GET','/rest/v1/dxn_agent_keys?select=id,spki&limit=1')
 if(!key)throw Error('Inbox not provisioned')
 const pub=await subtle.importKey('spki',Buffer.from(key.spki,'base64'),{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt'])
 if(pub.algorithm.modulusLength!==3072)throw Error('Unexpected inbox key')
 const raw=randomBytes(32),iv=randomBytes(12)
 const aes=await subtle.importKey('raw',raw,'AES-GCM',false,['encrypt'])
 const wrapped=await subtle.encrypt('RSA-OAEP',pub,raw)
 raw.fill(0)
 const data=await subtle.encrypt({name:'AES-GCM',iv,additionalData:Buffer.from([key.id,e.id,e.code,e.sponsorCode].join(':'))},aes,Buffer.from(JSON.stringify(e)))
 const packet={iv:iv.toString('base64'),data:Buffer.from(data).toString('base64'),wrapped:Buffer.from(wrapped).toString('base64')}
 const added=await db('POST','/rest/v1/rpc/dxn_mobile_record_v1',{ticket:e.id,kid:key.id,code:e.code,applicant:e.name,sponsor:e.sponsorCode,joined:receipt.joinDate,packet})
 if(typeof added!=='boolean')throw Error('Unconfirmed write')
 return {id:e.id,code:e.code,added}
}
// Internal completion handler, deliberately not exposed as an HTTP endpoint.
async function persistCompleted(ticket,receipt){
 if(process.env.DXN_AGENT_INBOX!=='enabled')throw Error('Inbox disabled')
 const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY
 if(!secret)throw Error('Missing server configuration')
 return completeRegistration(ticket,receipt,async(method,path,payload)=>{
  const headers={apikey:secret,'Content-Type':'application/json'}
  if(secret.startsWith('eyJ'))headers.Authorization='Bearer '+secret
  const response=await fetch('https://ryqpstkzppaifpvhezzn.supabase.co'+path,{
   method,headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),
   body:payload?JSON.stringify(payload):undefined
  })
  if(!response.ok)throw Error('Inbox storage unavailable')
  return response.json()
 })
}
// Invoked only by a verified success-page handler, never for the draft screen.
async function saveCompletedCard(ticket,receipt,confirmation){
 if(receipt.stage!=='completed'||!/^\d{9}$/.test(receipt.code)||confirmation.page().url().split('/')[2]!=='eworld.dxn2u.com'||!confirmation.page().url().startsWith('https://'))throw Error('Unconfirmed page')
 const text=await confirmation.innerText()
 if(!text.split(/\D+/).includes(receipt.code)||!text.toLowerCase().includes(receipt.email.toLowerCase()))throw Error('Receipt mismatch')
 const mask=[confirmation.locator('input[type=password]')]
 let completionJpeg
 for(const quality of [80,58,38]){
  completionJpeg=await confirmation.screenshot({type:'jpeg',quality,mask,scale:'css'})
  if(completionJpeg.length<=320000)break
 }
 return persistCompleted(ticket,{...receipt,completionJpeg})
}
module.exports={completeRegistration,persistCompleted,saveCompletedCard}
