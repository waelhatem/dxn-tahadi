// Playwright worker. Local preview only. Never submits, buys, accepts terms or reads secrets.
const target = 'https://eworld.dxn2u.com/auth/register/distributor/'
const clean = s => String(s||'').normalize('NFKC').replace(/[\u064b-\u065f\u200e\u200f\u0640]/g,'').trim().replace(/\s+/g,' ').toUpperCase()
const digits = s => String(s).replace(/[٠-٩۰-۹]/g,c=>c.charCodeAt(0)%16)
const countries = {العراق:'IRAQ',سوريا:'SYRIAN ARAB REPUBLIC',سورية:'SYRIAN ARAB REPUBLIC',SYRIA:'SYRIAN ARAB REPUBLIC',الإمارات:'UNITED ARAB EMIRATES',الأردن:'JORDAN',مصر:'EGYPT'}
const nationalities = {عراقي:'IRAQI',عراقية:'IRAQI',سوري:'SYRIAN',سورية:'SYRIAN',مصري:'EGYPTIAN',مصرية:'EGYPTIAN',أردني:'JORDANIAN',أردنية:'JORDANIAN'}
const match=(v,x)=>clean(v)===clean(x)
function guard(page){
 if(page.url()!==target)throw Error('Unexpected registration origin or page')
}
async function openRegistration(page){
 await page.goto(target,{waitUntil:'domcontentloaded'})
 guard(page)
 // The introductory notice is read and continued by the operator.
 return 'awaiting_profile_form'
}
async function readDraft(source, trustedOrigin){
 const url=new URL(source.url())
 if(url.protocol!=='https:'||url.origin!==trustedOrigin||url.pathname!=='/registration-demo.html')throw Error('Wrong preview')
 await source.locator('#ticket').waitFor({state:'visible',timeout:5000})
 if(!(await source.locator('#done').isHidden()))throw Error('Finished ticket')
 const result={}
 for(const key of ['market','sponsorNo','fullName','gender','birth','nationality','lang','en','city','region','province','zip']){
  result[key]=await source.locator('form [name="'+key+'"]').inputValue()
 }
 return result
}
async function selectNationality(page,raw){
 guard(page)
 const input=clean(raw)
 const nat=nationalities[input]||input
 if(!nat)return false
 const trigger=page.getByText('-- Select Nationality --',{exact:true})
 const selected=page.locator('button:visible').and(page.getByText(nat,{exact:true}).locator('xpath=ancestor-or-self::button[1]'))
 if(await trigger.count()===0&&await selected.count()===1)return true
 await trigger.click({timeout:6500})
 const dialog=page.getByRole('dialog').filter({has:page.getByRole('combobox')})
 await dialog.getByRole('combobox').fill(nat,{timeout:5500})
 const candidate=dialog.getByText(nat,{exact:true}).filter({visible:true})
 if(!await candidate.waitFor({state:'visible',timeout:5500}).then(()=>true,()=>false)){
   await page.keyboard.press('Escape')
   return false
 }
 guard(page)
 await candidate.click({timeout:5000})
 await dialog.waitFor({state:'hidden',timeout:5000})
 guard(page)
 return selected.waitFor({state:'visible',timeout:4500}).then(()=>true,()=>false)
}
async function prepare(page,draft,step=()=>{}){
 guard(page)
 const code=digits(draft.sponsorNo).trim()
 const country=countries[clean(draft.market)]||clean(draft.market)
 if(!/^[0-9]{9}$/.test(code)||!country)throw Error('Invalid request')
 const missing=new Set()
 const input=name=>page.locator('input[name="'+name+'"]:visible')
 const exact=text=>page.getByText(text,{exact:true})
 const click=async loc=>{guard(page);await loc.click({timeout:4500})}
 const fill=async(name,v)=>{
  guard(page)
  const field=input(name)
  if(!v||await field.count()!==1||!await field.isEditable())return false
  const prev=await field.inputValue()
  if(prev)return match(prev,v)
  await field.fill(v,{timeout:3500})
  await field.blur()
  return match(await field.inputValue(),v)
 }
 const pick=async(name)=>{
  const opts=page.getByRole('listbox').getByRole('option')
  await opts.first().waitFor({timeout:4500})
  const choices=await opts.allTextContents()
  const hits=choices.filter(c=>match(c,name))
  if(hits.length!==1){await page.keyboard.press('Escape');return false}
  await click(page.getByRole('listbox').getByRole('option',{name:hits[0].trim(),exact:true}))
  return true
 }
 step('country')
 await click(exact('-- Select Country --'))
 if(!await pick(country))return {stage:'country_unconfirmed'}
 await page.getByRole('button',{name:country,exact:true}).waitFor({timeout:6000})
 step('sponsor')
 const sponsor=input('sponsorName')
 if(await sponsor.count()!==1||(await sponsor.inputValue()).trim())return {stage:'fresh_form_required'}
 if(!await fill('sponsorCode',code))return {stage:'code_unconfirmed'}
 const name=await sponsor.evaluate(async el=>{
  const deadline=Date.now()+9000
  while(!el.value.trim()&&Date.now()<deadline)await new Promise(r=>setTimeout(r,150))
  return el.readOnly?el.value.trim():''
 })
 if(!name||await input('sponsorCode').inputValue()!==code)return {stage:'sponsor_unconfirmed'}
 // No applicant fields until the sponsor has been returned.
 step('applicant')
 for(const [field,value] of Object.entries({'fullName':draft.fullName,'addressFull.address':draft.en,'addressFull.city':draft.city,'addressFull.postCode':draft.zip})){
  if(['addressFull.postCode','addressFull.city','addressFull.address'].includes(field)&&!value)continue
  if(!await fill(field,value))missing.add(field)
 }
 const combo=text=>page.getByRole('combobox').filter({has:exact(text)})
 step('gender')
 const gender=draft.gender==='ذكر'?'Male':draft.gender==='أنثى'?'Female':''
 if(gender&&await combo(gender).count()!==1){
  await click(combo(gender==='Male'?'Female':'Male'))
  if(!await pick(gender)||await combo(gender).count()!==1)missing.add('gender')
 }
 step('nationality')
 if(draft.nationality&&!await selectNationality(page,draft.nationality))missing.add('nationality')
 step('birth')
 const date=new Date(draft.birth+'T00:00:00Z')
 if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==draft.birth||date>Date.now())missing.add('birth')
 else {
  const [year,month,day]=draft.birth.split('-')
  await click(page.getByRole('button',{name:'Birth Date',exact:true}))
  const select=name=>page.getByRole('combobox',{name,exact:true})
  await select('Choose the Year').selectOption({label:year},{timeout:3500})
  await select('Choose the Month').selectOption({label:date.toLocaleString('en-US',{month:'short',timeZone:'UTC'})},{timeout:3500})
  const long=date.toLocaleString('en-US',{month:'long',timeZone:'UTC'})
  await click(page.getByRole('button',{name:new RegExp(', '+long+' '+Number(day)+'(st|nd|rd|th), '+year+'$')}))
  if(await page.getByRole('button',{name:[day,month,year].join('/'),exact:true}).count()!==1)missing.add('birth')
 }
 const state=draft.province||({'البصرة':'Basra','بغداد':'Baghdad'}[draft.region]||draft.region)
 step('state')
 await click(exact('-- Select State --'))
 const stateOptions=page.getByRole('listbox').getByRole('option')
 await stateOptions.first().waitFor({timeout:4500})
 const offered=(await stateOptions.allTextContents()).map(x=>x.trim())
 const dashOnly=offered.length===1&&offered[0]==='-'
 const selected=dashOnly?'-':state
 if(!selected||(!dashOnly&&selected==='-')||!await pick(selected))missing.add('province')
 else {
  await page.getByRole('listbox').waitFor({state:'hidden',timeout:4000})
  if(!(await page.getByRole('combobox').allTextContents()).some(t=>match(t,selected)))missing.add('province')
 }
 if(missing.has('province'))await page.keyboard.press('Escape')
 step('language')
 const language=draft.lang==='العربية'?'العربية':'English'
 if(language!=='English'&&await combo('English').count()===1){
  await click(combo('English'));await pick(language)
 }
 if(!(await page.getByRole('combobox').allTextContents()).some(t=>match(t,language)))missing.add('language')
 guard(page)
 if(!match(await sponsor.inputValue(),name)||await input('sponsorCode').inputValue()!==code)return {stage:'sponsor_changed'}
 return {stage:'stopped_before_continue',sponsorName:name,stateMode:dashOnly?'dash_only':'named',needsReview:[...missing],untouched:['identity','mobile','email','password','confirmPassword','beneficiary','purchase']}
}

async function requiredFields(page,draft,verifiedName){
 guard(page)
 const root=page.locator('input[name="sponsorCode"]:visible')
 if(await root.count()!==1)throw Error('profile unavailable')
 const scan=()=>root.evaluate((el,{genderProvided,expectedCode,expectedName})=>{
  const returned=el.ownerDocument.querySelector('input[name="sponsorName"]')
  const confirmed=!!expectedName&&returned?.readOnly&&returned.value.trim()===expectedName&&el.value.trim()===expectedCode
  const form=el.form||el.closest('main')||document
  const controls=[...form.querySelectorAll('input:not([type=hidden]),select,textarea,[role=combobox],[role=checkbox]')]
  const result=[]
  for(const c of controls){
   if(!c.getClientRects().length||c.matches(':disabled,[aria-disabled=true]')||c.closest('[hidden],[inert]')||['submit','button','reset'].includes(c.type))continue
   const field=c.closest('[data-slot=form-item],.form-group,[data-field]')||(c.parentElement.querySelectorAll('input,select,textarea,[role=combobox]').length===1?c.parentElement:null)
   const label=c.labels?.[0]||document.getElementById((c.getAttribute('aria-labelledby')||'').split(' ')[0])||field?.querySelector('label')
   const title=(label?.textContent||c.getAttribute('aria-label')||c.name||c.getAttribute('placeholder')||'').trim()
   const star=label&&[label,...label.querySelectorAll('*')].some(n=>/[*＊]/.test(n.textContent)||['::before','::after'].some(p=>getComputedStyle(n,p).content.includes('*')))
   const required=c.required||c.getAttribute('aria-required')==='true'||star||/[*＊]/.test(title)||field?.querySelector('[data-required=true],.required')
   const invalid=c.getAttribute('aria-invalid')==='true'||c.validity?.valid===false
   const check=c.type==='checkbox'||c.getAttribute('role')==='checkbox'
   // DXN mirrors its no-sponsor button with an unnamed checkbox under the starred code label.
   const alternate=check&&c.type==='checkbox'&&!c.name&&!c.id&&!c.labels?.length&&c.parentElement.querySelector(':scope > #noSponsorCode[role=checkbox]')
   if(alternate&&confirmed&&!invalid&&!c.required&&c.getAttribute('aria-required')!=='true'&&!alternate.matches('[aria-required=true],[aria-invalid=true]')){
    if(c.checked||alternate.getAttribute('aria-checked')==='true')result.push({key:'',label:'خيار عدم وجود راعٍ محدد رغم وجود رقم الراعي'})
    continue
   }
   const v=String(c.tagName==='BUTTON'?(c.innerText||c.value||''):(c.value||c.innerText||'')).trim()
   const empty=check?!(c.checked||c.getAttribute('aria-checked')==='true'):c.type==='radio'?!controls.some(t=>t.type==='radio'&&t.name===c.name&&t.checked):!v||c.hasAttribute('data-placeholder')||/^(-+\s*)?(select|choose|اختر)\b/i.test(v)
   if(!invalid&&!(required&&(empty||(!genderProvided&&/^(male|female)$/i.test(v)))))continue
   const name=((c.name||'')+' '+title).toLowerCase()
   if(c===el||c===returned){
    const key=c===el&&!confirmed?'sponsorNo':''
    result.push({key,label:key?'رقم عضوية الراعي':c===el?'رقم الراعي مطابق لكن DXN أظهر تنبيهًا على الحقل':'حقل اسم الراعي التلقائي يحتاج إلى تحقق'})
    continue
   }
   if(check&&/sponsor/i.test(title+' '+c.name)&&!invalid&&!c.required&&c.getAttribute('aria-required')!=='true'&&!star)continue
   const match=[
    [/postal|post.?code|zip/,'zip','الرمز البريدي'],[/district|area|suburb|locality/,'area','المنطقة'],
    [/city|town/,'city','المدينة'],[/state|province/,'region','المحافظة'],[/address/,'en','العنوان الإنجليزي'],
    [/e.?mail/,'email','البريد الإلكتروني'],[/phone|mobile|tel\b/,'phone','رقم الهاتف'],[/passport|identity|national.?id|\bic\b/,'ic','رقم الهوية أو جواز السفر'],
    [/gender|sex/,'gender','الجنس'],[/nationality/,'nationality','الجنسية'],[/birth/,'birth','تاريخ الميلاد'],[/full.?name/,'fullName','الاسم الكامل'],[/country/,'market','الدولة'],[/language/,'lang','اللغة'],[/password/,'password','كلمة المرور']
   ].find(([rx])=>rx.test(name))
   const key=match?.[1]||''
   result.push({key,label:match?.[2]||title.replace(/[*＊]/g,'').trim().slice(0,65)||'حقل إلزامي غير معرّف',areaInput:key==='area'&&empty&&['text','search'].includes(c.type)&&!c.readOnly&&!c.hasAttribute('role')})
   if(result.at(-1).areaInput)result.at(-1).areaName=c.name||''
  }
  return result
 },{genderProvided:!!draft.gender,expectedCode:digits(draft.sponsorNo).trim(),expectedName:verifiedName})
 let rows=await scan()
 const areas=rows.filter(r=>r.areaInput)
 if(draft.area&&areas.length===1&&/^[a-zA-Z0-9._-]+$/.test(areas[0].areaName)){
  const area=page.locator('input[name="'+areas[0].areaName+'"]:visible')
  if(await area.count()===1&&!(await area.inputValue())){
   guard(page);await area.fill(draft.area);await area.blur()
   rows=await scan()
  }
 }
 guard(page)
 return rows
}
// Invoke only after the review step. Step numbers alone do not distinguish
// the ordinary "Completed" indicator from an optional shopping screen.
async function afterReview(page,receipt){
 const url=new URL(page.url())
 if(url.origin!=='https://eworld.dxn2u.com')throw Error('Unexpected origin')
 if(receipt?.stage==='completed'&&/^[0-9]{9}$/.test(receipt.code))return {stage:'completed'}
 const controls=page.locator('button:visible,a:visible,[role="button"]:visible')
 const labels=await controls.evaluateAll(nodes=>nodes.filter(n=>!n.disabled&&n.getAttribute('aria-disabled')!=='true'&&!n.closest('nav,header,footer')).map(n=>(n.innerText||n.getAttribute('aria-label')||'').trim()))
 const skip=labels.filter(t=>/without (?:any )?(?:purchas(?:e|ing)|buying|shopping)|skip (?:the )?(?:purchase|shopping)|(?:بدون|دون) (?:ال)?شراء|تخطي الشراء/i.test(t))
 const buy=labels.some(t=>/shop now|start shopping|buy now|purchase products|add to cart|select products|شراء المنتجات|تسوق الآن|أضف إلى السلة/i.test(t))
 if(skip.length===1&&buy)return {stage:'purchase_choice',afterReview:true}
 return {stage:'unconfirmed_after_review'}
}
module.exports={selectNationality,openRegistration,readDraft,prepare,requiredFields,afterReview}
