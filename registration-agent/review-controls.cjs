'use strict'
const labelPattern=/^\s*I\s+have\s+read\s+and\s+agree\s+to\s+the\s+above\s+declaration[.\s*]*$/i
const target='https://eworld.dxn2u.com/auth/register/distributor'
function trusted(page){
 const u=new URL(page.url())
 return u.origin+u.pathname.replace(/\/$/,'')===target
}
// Only the single matching, visible declaration checkbox on the official review.
async function consentBox(page,statement){
 if(!trusted(page)||!labelPattern.test(statement))return null
 const label=page.locator('label:visible').filter({hasText:labelPattern})
 if(await label.count()!==1)return null
 await label.scrollIntoViewIfNeeded({timeout:2500})
 const handle=await label.evaluateHandle(l=>{
  const selector='[role="checkbox"],input[type="checkbox"]'
  const byId=l.htmlFor&&document.getElementById(l.htmlFor)
  const group=l.closest('[data-slot="form-item"]')||l.parentElement
  const own=[l.control,byId,...l.querySelectorAll(selector)].filter(e=>e&&e.matches(selector))
  const boxes=new Set((own.length?own:[...group.querySelectorAll(selector)]).filter(e=>e.getClientRects().length))
  if(boxes.size!==1)return null
  const [el]=boxes
  if(!own.length&&group.innerText.trim()!==l.innerText.trim())return null
  if(el.matches(':disabled,[aria-disabled=true]')||el.closest('header,footer,nav'))return null
  return el
 })
 const el=handle.asElement()
 if(!el||!await el.isVisible()||!await el.isEnabled())return null
 return el
}
async function acceptDeclaration(page,statement){
 const el=await consentBox(page,statement)
 if(!el||await el.isChecked())throw Error('Unexpected declaration state')
 await el.click({timeout:3500})
 if(!await el.isChecked())throw Error('Declaration not accepted')
}
function confirmationText(message){
 const m=String(message).replace(/\s+/g,' ').trim()
 if(m.length>520||/purchase|buy|charge|donat|transfer|order\b|pay(?:ment)?\b|cart|credit|product|shop|fee\b|price|amount|kit\b|subscribe|expired|failed|invalid|already|error|duplicate|unsuccessful|successful|cannot|unable|delete|reset|log ?out|cancel (?:the|this|your)|شراء|سعر|دفع|تسوق|خطأ|تعذر|مسبق|حذف|إلغاء الطلب|\d{5,}|https?:|@/i.test(m))return false
 return /(?:are you sure|do you (?:want|wish)|would you like|please confirm|confirm (?:your |this |the )?(?:registration|application|submission)|هل (?:أنت متأكد|تريد|ترغب)|تأكيد (?:التسجيل|الاستمرار))/i.test(m)&&/(?:proceed|continue|submit|register|registration|application|متابعة|استمرار|تسجيل|إرسال)/i.test(m)
}
async function confirmDialog(page){
 const dialogs=page.locator('[role=dialog]:visible,[role=alertdialog]:visible,dialog[open]:visible,.swal2-popup:visible')
 const count=await dialogs.count()
 if(!count)return false
 if(count!==1)throw Error('Ambiguous confirmation')
 const dialog=dialogs.first()
 const buttons=dialog.getByRole('button',{name:/^(?:OK|موافق|Yes|نعم|Confirm|تأكيد|Continue|استمرار)$/i})
 // Wait for an opening animation before evaluating the confirmation text.
 await buttons.first().waitFor({state:'visible',timeout:2000}).catch(()=>{})
 if(!confirmationText(await dialog.innerText({timeout:2200}))||await buttons.count()!==1||await dialog.locator('input:visible,select:visible,textarea:visible').count())throw Error('Unrecognized confirmation')
 if(!trusted(page))throw Error('Unexpected origin')
 await buttons.click({timeout:3000})
 return true
}
async function withConfirmation(s,action){
 const {page}=s
 const handler=async dialog=>{
  if(s.sent&&!s.confirmed&&!s.unrecognizedDialog&&trusted(page)&&dialog.type()==='confirm'&&confirmationText(dialog.message())){
   s.confirmed=true
   await dialog.accept().catch(()=>{s.unrecognizedDialog=true})
  }else{
   s.unrecognizedDialog=true
   await dialog.dismiss().catch(()=>{})
  }
 }
 page.on('dialog',handler)
 try{return await action()}finally{page.off('dialog',handler)}
}
module.exports={consentBox,acceptDeclaration,confirmationText,confirmDialog,withConfirmation}
