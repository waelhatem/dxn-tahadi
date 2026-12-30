const {randomInt,randomUUID}=require('node:crypto')
function begin(draft){
 const pick=s=>s[randomInt(s.length)]
 const c='bdfghjklmnprstvwz'
 const word=()=>pick(c)+pick('aeiou')+pick(c)
 const first=word()
 let second=word()
 while(first===second)second=word()
 const password=first.toUpperCase()+second+String(randomInt(1000)).padStart(3,'0')
 const id=randomUUID()
 const {fullName:name,market:country,email,sponsorNo:sponsorCode}=draft
 let issued
 return {
  async fill(page){
   if(page.url()!=='https://eworld.dxn2u.com/auth/register/distributor/')return false
   const fields=page.locator('input[type=password]:visible')
   if(await fields.count()!==2)return false
   for(const field of [fields.first(),fields.last()]){
    if(!await field.isEditable()||await field.inputValue())return false
   }
   for(const field of [fields.first(),fields.last()])await field.fill(password)
   return await fields.first().inputValue()===password&&await fields.last().inputValue()===password
  },
  // Only the completion handler may call this, never the preview HTTP route.
  record(receipt){
   if(receipt?.stage!=='completed'||!email||receipt.email!==email||!name||!country||!receipt.sponsorName||
      receipt.sponsorCode!==sponsorCode||!/^\d{5,15}$/.test(sponsorCode)||!/^\d{5,15}$/.test(receipt.code)||typeof receipt.code!=='string')throw Error('Incomplete receipt')
   if(issued&&issued.code!==receipt.code)throw Error('Ticket already assigned')
   const now=new Date().toISOString()
   issued??=Object.freeze({id,name,code:receipt.code,country,email,sponsor:receipt.sponsorName,sponsorCode,password,status:'not_delivered',activationStatus:'pending',createdAt:now,updatedAt:now})
   return issued
  }
 }
}
// Only consume a trusted result tied to this registration, never user form input.
function activationStatus(entry, result){
 if(!entry||!/^\d{5,15}$/.test(entry.code))return 'unissued'
 if(entry.activationStatus==='active')return 'active'
 if(!result)return entry.activationStatus||'pending'
 if(result.ticketId!==entry.id||result.code!==entry.code)return 'unknown'
 if(result.confirmation==='explicit_active')return 'active'
 if(result.confirmation==='explicit_inactive'||result.step==='first_login_activation_form')return 'inactive'
 return 'unknown'
}
module.exports={begin,activationStatus}
