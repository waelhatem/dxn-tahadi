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
 if(draft.gender&&!await selectGender(page,draft.gender))missing.add('gender')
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
 const mode=await selectState(page,state,draft.market)
 const dashOnly=mode==='dash_only'
 if(!mode)missing.add('province')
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

async function selectGender(page,value,verify=false){
 guard(page)
 const wanted=value==='أنثى'?'Female':value==='ذكر'?'Male':''
 if(!wanted)return false
 const group=page.locator('[data-slot="form-item"]').filter({has:page.locator('label').filter({hasText:/^\s*gender\b/i})})
 const scoped=group.locator('[role=combobox]:visible')
 const box=await scoped.count()===1?scoped:page.locator('[role=combobox]:visible').filter({hasText:/^\s*(male|female)\s*$/i})
 if(await box.count()!==1)return false
 const selected=box.filter({hasText:new RegExp('^\\s*'+wanted+'\\s*(page,state,market){
 guard(page)
 const group=page.locator('[data-slot="form-item"]').filter({has:page.locator('label').filter({hasText:/state\s*\/\s*province|^state\b|^province\b/i})})
 const scoped=group.locator('[role=combobox]:visible')
 const box=await scoped.count()===1?scoped:page.locator('[role=combobox]:visible').filter({hasText:/select state/i})
 if(await box.count()!==1)return null
 const dash=s=>/^[-–—]$/.test(s.trim())
 const current=(await box.innerText()).trim()
 if(await box.getAttribute('aria-invalid')==='true'&&await box.isDisabled())return null
 if(dash(current)&&!await box.evaluate(el=>el.hasAttribute('data-placeholder'))){
  const names=await group.locator('select option').allTextContents()
  if(names.some(dash)&&names.every(n=>dash(n)||!n.trim()||/select state/i.test(n))||(!names.length&&match(market,'IRAQ')))return 'dash_only'
 }
 if(state&&!dash(state)&&match(current,state))return 'named'
 if(!await box.isEnabled())return null
 const list=page.getByRole('listbox')
 try{
  await box.click({timeout:3500})
  const options=list.getByRole('option')
  await options.first().waitFor({timeout:4000})
  const names=(await options.allTextContents()).map(s=>s.trim())
  const only=names.length===1&&dash(names[0])
  if(!only&&(!state||dash(state)))return null
  const chosen=only?names[0]:state
  const hits=names.flatMap((n,i)=>match(n,chosen)?[i]:[])
  if(hits.length!==1)return null
  await options.nth(hits[0]).click({timeout:3000})
  await list.waitFor({state:'hidden',timeout:3000})
  const finalBox=await scoped.count()===1?scoped:page.locator('[role=combobox]:visible').filter({hasText:chosen})
  if(await finalBox.count()!==1||!match(await finalBox.innerText(),chosen)||await finalBox.getAttribute('aria-invalid')==='true')return null
  return only?'dash_only':'named'
 }finally{
  if(await list.count())await page.keyboard.press('Escape')
 }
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

const calling={"AC":"247","AD":"376","AE":"971","AF":"93","AG":"1","AI":"1","AL":"355","AM":"374","AO":"244","AR":"54","AS":"1","AT":"43","AU":"61","AW":"297","AX":"358","AZ":"994","BA":"387","BB":"1","BD":"880","BE":"32","BF":"226","BG":"359","BH":"973","BI":"257","BJ":"229","BL":"590","BM":"1","BN":"673","BO":"591","BQ":"599","BR":"55","BS":"1","BT":"975","BW":"267","BY":"375","BZ":"501","CA":"1","CC":"61","CD":"243","CF":"236","CG":"242","CH":"41","CI":"225","CK":"682","CL":"56","CM":"237","CN":"86","CO":"57","CR":"506","CU":"53","CV":"238","CW":"599","CX":"61","CY":"357","CZ":"420","DE":"49","DJ":"253","DK":"45","DM":"1","DO":"1","DZ":"213","EC":"593","EE":"372","EG":"20","EH":"212","ER":"291","ES":"34","ET":"251","FI":"358","FJ":"679","FK":"500","FM":"691","FO":"298","FR":"33","GA":"241","GB":"44","GD":"1","GE":"995","GF":"594","GG":"44","GH":"233","GI":"350","GL":"299","GM":"220","GN":"224","GP":"590","GQ":"240","GR":"30","GT":"502","GU":"1","GW":"245","GY":"592","HK":"852","HN":"504","HR":"385","HT":"509","HU":"36","ID":"62","IE":"353","IL":"972","IM":"44","IN":"91","IO":"246","IQ":"964","IR":"98","IS":"354","IT":"39","JE":"44","JM":"1","JO":"962","JP":"81","KE":"254","KG":"996","KH":"855","KI":"686","KM":"269","KN":"1","KP":"850","KR":"82","KW":"965","KY":"1","KZ":"7","LA":"856","LB":"961","LC":"1","LI":"423","LK":"94","LR":"231","LS":"266","LT":"370","LU":"352","LV":"371","LY":"218","MA":"212","MC":"377","MD":"373","ME":"382","MF":"590","MG":"261","MH":"692","MK":"389","ML":"223","MM":"95","MN":"976","MO":"853","MP":"1","MQ":"596","MR":"222","MS":"1","MT":"356","MU":"230","MV":"960","MW":"265","MX":"52","MY":"60","MZ":"258","NA":"264","NC":"687","NE":"227","NF":"672","NG":"234","NI":"505","NL":"31","NO":"47","NP":"977","NR":"674","NU":"683","NZ":"64","OM":"968","PA":"507","PE":"51","PF":"689","PG":"675","PH":"63","PK":"92","PL":"48","PM":"508","PR":"1","PS":"970","PT":"351","PW":"680","PY":"595","QA":"974","RE":"262","RO":"40","RS":"381","RU":"7","RW":"250","SA":"966","SB":"677","SC":"248","SD":"249","SE":"46","SG":"65","SH":"290","SI":"386","SJ":"47","SK":"421","SL":"232","SM":"378","SN":"221","SO":"252","SR":"597","SS":"211","ST":"239","SV":"503","SX":"1","SY":"963","SZ":"268","TA":"290","TC":"1","TD":"235","TG":"228","TH":"66","TJ":"992","TK":"690","TL":"670","TM":"993","TN":"216","TO":"676","TR":"90","TT":"1","TV":"688","TW":"886","TZ":"255","UA":"380","UG":"256","US":"1","UY":"598","UZ":"998","VA":"39","VC":"1","VE":"58","VG":"1","VI":"1","VN":"84","VU":"678","WF":"681","WS":"685","XK":"383","YE":"967","YT":"262","ZA":"27","ZM":"260","ZW":"263"}
const shared=["AG","AI","AS","AU","AX","BB","BL","BM","BQ","BS","CA","CC","CW","CX","DM","DO","EH","FI","GB","GD","GG","GP","GU","IM","IT","JE","JM","KN","KY","KZ","LC","MA","MF","MP","MS","NO","PR","RE","RU","SH","SJ","SX","TA","TC","TT","US","VA","VC","VG","VI","YT"]
const contactKeys={icPassportNo:'ic',mobileNo:'phone',email:'email',fullName:'fullName',sponsorCode:'sponsorNo',nationality:'nationality','addressFull.address':'en','addressFull.city':'city','addressFull.postCode':'zip'}
const need=key=>({stage:'needs_fields',keys:[key],labels:['راجع البيانات المطلوبة في DXN']})
async function emailIssue(page,fallback){
 const field=page.locator('input[name="email"]:visible')
 const reason=await field.evaluate(e=>{
  const ids=(e.getAttribute('aria-describedby')||'').split(/\s+/)
  const text=[...ids.map(id=>document.getElementById(id)?.innerText),e.closest('[data-slot=form-item]')?.innerText].join(' ')
  if(/already (?:been )?(?:used|registered|exists|in use|taken|in the system)|duplicate e-?mail|مستخدم مسبق|مسجل مسبق/i.test(text))return 'used'
  if(e.validity.typeMismatch||/invalid|not valid|valid e-?mail|format|غير صالح/i.test(text))return 'format'
  if(!e.value.trim())return 'empty'
 },null,{timeout:1000}).catch(()=>null)
 return {...need('email'),reason:reason||fallback}
}
async function phoneIssue(page,fallback){
 const field=page.locator('input[name="mobileNo"]:visible')
 const reason=await field.evaluate(e=>{
  const text=[e.closest('[data-slot=form-item]')?.innerText,...(e.getAttribute('aria-describedby')||'').split(' ').map(id=>document.getElementById(id)?.innerText)].join(' ')
  if(/already (?:been )?(?:used|registered|exists|in use|taken)|duplicate|مستخدم مسبق/iu.test(text))return 'used'
  if(/invalid|format|digits|length|غير صالح/iu.test(text))return 'format'
 },null,{timeout:800}).catch(()=>null)
 return {...need('phone'),reason:reason||fallback}
}
async function contactFields(page,c,verify=false){
 guard(page)
 const prefix=page.locator('button[role=combobox]:visible').filter({hasText:/\+\s*\d{1,4}\s*$/})
 if(await prefix.count()!==1)return {stage:'profile_unknown'}
 const dial=calling[c.residence]
 if(!dial)return need('residence')
 const label=new Intl.DisplayNames(['en'],{type:'region'}).of(c.residence)
 const matches=s=>s.trim().endsWith('+'+dial)&&(!shared.includes(c.residence)||match(s.split('+')[0],label))
 if(!matches(await prefix.innerText())){
  if(verify)return {...need('phone'),reason:'dial'}
  await prefix.click({timeout:3000})
  const options=page.getByRole('option').filter({hasText:new RegExp('\\+'+dial+'\\s*$')})
  await options.first().waitFor({timeout:2500}).catch(()=>{})
  const choices=(await options.allInnerTexts()).map((s,i)=>matches(s)?i:-1).filter(i=>i>=0)
  if(choices.length!==1)return need('residence')
  await options.nth(choices[0]).click({timeout:3000})
  if(!matches(await prefix.innerText()))return {...need('phone'),reason:'dial'}
 }
 const phone=c.phone.replace(/^\+?/,'')
 if(!phone.startsWith(dial)||phone.length-dial.length<5)return {...need('phone'),reason:'dial'}
 let local=phone.slice(dial.length)
 if(c.residence==='IQ'){
  local=local.replace(/^0(?=7\d{9}$)/,'')
  if(!/^7\d{9}$/.test(local))return {...need('phone'),reason:'length'}
 }
 for(const [name,value] of Object.entries({icPassportNo:c.ic,mobileNo:local,email:c.email})){
  const field=page.locator('input[name="'+name+'"]:visible')
  if(await field.count()!==1||!await field.isEditable())return {...need(contactKeys[name]),reason:'unavailable'}
  const mobile=name==='mobileNo'
  if(!verify&&(mobile||name==='email'||!await field.inputValue())){await field.fill(value);await field.blur()}
  const actual=(await field.inputValue()).trim()
  if(mobile){
   if(actual.replace(/[\s()-]/g,'')!==value)return phoneIssue(page,'changed')
  }else if(name==='email'){
   const canonical=s=>s.trim().replace(/@[^@]+$/,domain=>domain.toLowerCase())
   if(canonical(actual)!==canonical(value))return emailIssue(page,'changed')
  }else if(actual!==value)return need(contactKeys[name])
 }
}
async function reviewOnly(page,draft,sponsorName,c){
 guard(page)
 if(draft.gender&&!await selectGender(page,draft.gender,true))return {...need('gender'),reason:'changed'}
 const issue=await contactFields(page,c,true)
 if(issue)return issue
 for(const [key,value] of Object.entries({sponsorCode:draft.sponsorNo,sponsorName,fullName:draft.fullName})){
  const field=page.locator('input[name="'+key+'"]:visible')
  if(await field.count()!==1||!value||!match(await field.inputValue(),value))return need(contactKeys[key]||'sponsorNo')
 }
 const next=page.getByRole('button',{name:'Continue',exact:true})
 const unknown={stage:'profile_unknown'}
 if(await next.count()!==1||!await next.isEnabled()||!await page.getByText('Review',{exact:true}).count()||
    !await page.getByText('New Distributor Registration Form',{exact:true}).count())return unknown
 guard(page)
 await next.click({timeout:4000})
 // Read-only after this single profile action. Never click an agreement or a final button.
 const state=await page.waitForFunction(()=>{
  const visible=e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
  const profile=visible(document.querySelector('input[name="sponsorCode"]'))
  if(profile){
   const bad=[...document.querySelectorAll('[aria-invalid=true],input:invalid')].find(visible)
   if(bad)return {bad:bad.name||'unknown'}
   return false
  }
  const text=document.body.innerText
  if(/\bReview\b/i.test(text)&&/sponsor (code|name)/i.test(text)&&/full name|passport/i.test(text)&&/agree|declaration|terms and conditions/i.test(text))return {review:true}
  return false
 },null,{timeout:9000}).then(h=>h.jsonValue()).catch(()=>null)
 if(state?.bad==='email')return emailIssue(page,'rejected')
 if(state?.bad==='mobileNo')return phoneIssue(page,'rejected')
 if(state?.bad&&Object.hasOwn(contactKeys,state.bad))return need(contactKeys[state.bad])
 if(!state?.review)return {stage:'review_unknown'}
 return inspectReview(page,draft,sponsorName,c)
}

async function inspectReview(page,draft,sponsorName,c){
 if(new URL(page.url()).origin!=='https://eworld.dxn2u.com')return {stage:'review_unknown'}
 const snapshot=await page.evaluate(()=>{
  const root=document.querySelector('main')||document.body
  const lines=root.innerText.split(/\n/).map(s=>s.trim()).filter(Boolean)
  const labels=[...root.querySelectorAll('label,[role=checkbox],input[type=checkbox]')]
    .filter(e=>e.getClientRects().length&&!e.closest('header,footer,nav,[role=banner]'))
    .map(e=>e.closest('label')||e.labels?.[0]||e.closest('[data-slot=form-item]')||e.parentElement)
    .map(e=>e?.innerText?.trim()).filter(s=>s&&s.length<1600&&/I (?:hereby |have |fully )?(?:agree|read|confirm|declare|accept|acknowledge)|أوافق|أقر/.test(s)&&!/cookie|ملفات تعريف/i.test(s))
  return {lines,labels:[...new Set(labels)]}
 })
 const {lines,labels}=snapshot
 const plain=x=>clean(x).replace(/\s*[,،]\s*/g,',')
 const number=x=>digits(x).replace(/[+\s()-]/g,'')
 const birthKey=value=>{
  const s=digits(clean(value)).replace(/[,./\s-]+/g,'-')
  const m=s.match(/^(\d{4}|\d{1,2}|[A-Z]+)-(\d{1,2}|[A-Z]+)-(\d{4}|\d{1,2})$/)
  if(!m)return null
  let [,d,b,y]=m
  if(d.length===4&&/^\d+$/.test(d))[d,y]=[y,d]
  if(/^[A-Z]/.test(d))[d,b]=[b,d]
  const names='JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'.split(' ')
  if(/^[A-Z]/.test(b))b=String(names.findIndex(n=>n===b||n.slice(0,3)===b)+1)
  else if(+b>12&&+d<=12)[b,d]=[d,b]
  if(y.length!==4||!+b||+b>12||!+d||+d>31)return null
  return [y,b.padStart(2,'0'),d.padStart(2,'0')].join('-')
 }
 const marketKey=s=>{
  const key=plain(s)
  return countries[key]||({IQ:'IRAQ',IRQ:'IRAQ','IRAQ (IQ)':'IRAQ','IQ - IRAQ':'IRAQ'})[key]||key
 }
 const addressKey=s=>plain(digits(s)).replace(/[,،\s]+/g,' ').trim()
 const entries=[
 ['market',/^(?:registration country|country of registration|register(?:ed)? country|country\s*\/\s*region|country(?!\s+(?:code|of|calling|prefix))|دولة التسجيل)(?=\s|[:：*]|$)/i,draft.market,marketKey],
 ['sponsorNo',/^sponsor (?:code|id)\b/i,draft.sponsorNo,number],
 ['sponsorName',/^sponsor name\b/i,sponsorName],
 ['fullName',/^full name\b/i,draft.fullName],
 ['birth',/^(?:birth date|date of birth|dob)\b(?:\s*\([DMY/.-]+\))?/i,draft.birth,birthKey],
 ['gender',/^gender\b/i,({ذكر:'Male',أنثى:'Female'})[draft.gender]],
 ['nationality',/^nationality\b/i,nationalities[clean(draft.nationality)]||draft.nationality],
 ['ic',/^(?:IC\s*(?:No\.?)?\s*\/\s*Passport No\.?|Passport No\.?|IC No\.?)/i,c.ic],
 ['phone',/^mobile (?:number|no\.?)/i,c.phone,number],
 ['email',/^e-?mail(?: address)?\b/i,c.email],
 ['en',/^(?:(?:residential|mailing|home|street|permanent|full|contact)\s+)?address(?:\s*(?:line\s*)?(?:1|one))?(?!\s*(?:line|[23]|information|details))(?=\s|[:：*]|$)/i,draft.en,addressKey],
 ['region',/^(?:state(?:\s*\/\s*province)?|province)\b/i,draft.reviewState],
 ['city',/^city(?:\s*\/\s*town)?\b/i,draft.city],
 ['zip',/^post(?:al)? code\b/i,draft.zip],
 ['lang',/^(?:preferred )?language\b/i,draft.lang]
 ]
 const checks={},reasons={}
 for(const [key,rx,expected,normalize=plain] of entries){
  if(!expected)continue
  const values=[]
  for(let i=0;i<lines.length;i++){
   if(!rx.test(lines[i]))continue
   const rest=lines[i].replace(rx,'').replace(/^\s*\*?\s*[:：]?\s*/,'')
   let value=rest||lines[i+1]
   if(value===':'||value==='：')value=lines[i+2]
   if(key==='market'&&/^(?:code|of residence|of birth|calling code|of origin)\b/i.test(value))continue
   if(key==='en'&&/^(?:address|address line 1|address 1|address information|address details)$/i.test(value))continue
   if(key==='en'&&value&&value.endsWith(',')){
    const tail=lines[i+(rest?1:2)]
    if(tail&&!entries.some(([,r])=>r.test(tail)))value+=' '+tail
   }
   if(!value||/^x{3,}/i.test(value)||entries.some(([,pattern])=>pattern.test(value)&&pattern!==rx)||/[*•…]/.test(value))continue
   values.push(normalize(value))
  }
  const unique=[...new Set(values)]
  if(['market','en','birth'].includes(key)){
   if(!unique.length)reasons[key]='unreadable'
   else if(unique.length>1)reasons[key]='multiple'
   else if(unique[0]===null)reasons[key]='format'
  }
  checks[key]=unique.length!==1||unique[0]===null?'unknown':unique[0]===normalize(expected)?'match':'different'
 }
 // Only return the short public declaration. Never include raw review rows or field values.
 const declaration=labels.length===1&&[draft.fullName,sponsorName,c.ic,c.email].filter(Boolean).every(v=>!plain(labels[0]).includes(plain(v)))&&!/password|passport|@|\d{5}|sponsor code/i.test(labels[0])?labels[0]:''
 return {stage:'review_reached',checks,reasons,declaration}
}
module.exports={selectGender,inspectReview,emailIssue,selectState,phoneIssue,contactFields,reviewOnly,selectNationality,openRegistration,readDraft,prepare,requiredFields,afterReview}
,'i')})
 const list=page.getByRole('listbox')
 try{
  if(!await selected.count()){
   if(verify||!await box.isEnabled())return false
   await box.click({timeout:3500})
   const choice=list.getByRole('option').filter({hasText:new RegExp('^\\s*'+wanted+'\\s*(page,state,market){
 guard(page)
 const group=page.locator('[data-slot="form-item"]').filter({has:page.locator('label').filter({hasText:/state\s*\/\s*province|^state\b|^province\b/i})})
 const scoped=group.locator('[role=combobox]:visible')
 const box=await scoped.count()===1?scoped:page.locator('[role=combobox]:visible').filter({hasText:/select state/i})
 if(await box.count()!==1)return null
 const dash=s=>/^[-–—]$/.test(s.trim())
 const current=(await box.innerText()).trim()
 if(await box.getAttribute('aria-invalid')==='true'&&await box.isDisabled())return null
 if(dash(current)&&!await box.evaluate(el=>el.hasAttribute('data-placeholder'))){
  const names=await group.locator('select option').allTextContents()
  if(names.some(dash)&&names.every(n=>dash(n)||!n.trim()||/select state/i.test(n))||(!names.length&&match(market,'IRAQ')))return 'dash_only'
 }
 if(state&&!dash(state)&&match(current,state))return 'named'
 if(!await box.isEnabled())return null
 const list=page.getByRole('listbox')
 try{
  await box.click({timeout:3500})
  const options=list.getByRole('option')
  await options.first().waitFor({timeout:4000})
  const names=(await options.allTextContents()).map(s=>s.trim())
  const only=names.length===1&&dash(names[0])
  if(!only&&(!state||dash(state)))return null
  const chosen=only?names[0]:state
  const hits=names.flatMap((n,i)=>match(n,chosen)?[i]:[])
  if(hits.length!==1)return null
  await options.nth(hits[0]).click({timeout:3000})
  await list.waitFor({state:'hidden',timeout:3000})
  const finalBox=await scoped.count()===1?scoped:page.locator('[role=combobox]:visible').filter({hasText:chosen})
  if(await finalBox.count()!==1||!match(await finalBox.innerText(),chosen)||await finalBox.getAttribute('aria-invalid')==='true')return null
  return only?'dash_only':'named'
 }finally{
  if(await list.count())await page.keyboard.press('Escape')
 }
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

const calling={"AC":"247","AD":"376","AE":"971","AF":"93","AG":"1","AI":"1","AL":"355","AM":"374","AO":"244","AR":"54","AS":"1","AT":"43","AU":"61","AW":"297","AX":"358","AZ":"994","BA":"387","BB":"1","BD":"880","BE":"32","BF":"226","BG":"359","BH":"973","BI":"257","BJ":"229","BL":"590","BM":"1","BN":"673","BO":"591","BQ":"599","BR":"55","BS":"1","BT":"975","BW":"267","BY":"375","BZ":"501","CA":"1","CC":"61","CD":"243","CF":"236","CG":"242","CH":"41","CI":"225","CK":"682","CL":"56","CM":"237","CN":"86","CO":"57","CR":"506","CU":"53","CV":"238","CW":"599","CX":"61","CY":"357","CZ":"420","DE":"49","DJ":"253","DK":"45","DM":"1","DO":"1","DZ":"213","EC":"593","EE":"372","EG":"20","EH":"212","ER":"291","ES":"34","ET":"251","FI":"358","FJ":"679","FK":"500","FM":"691","FO":"298","FR":"33","GA":"241","GB":"44","GD":"1","GE":"995","GF":"594","GG":"44","GH":"233","GI":"350","GL":"299","GM":"220","GN":"224","GP":"590","GQ":"240","GR":"30","GT":"502","GU":"1","GW":"245","GY":"592","HK":"852","HN":"504","HR":"385","HT":"509","HU":"36","ID":"62","IE":"353","IL":"972","IM":"44","IN":"91","IO":"246","IQ":"964","IR":"98","IS":"354","IT":"39","JE":"44","JM":"1","JO":"962","JP":"81","KE":"254","KG":"996","KH":"855","KI":"686","KM":"269","KN":"1","KP":"850","KR":"82","KW":"965","KY":"1","KZ":"7","LA":"856","LB":"961","LC":"1","LI":"423","LK":"94","LR":"231","LS":"266","LT":"370","LU":"352","LV":"371","LY":"218","MA":"212","MC":"377","MD":"373","ME":"382","MF":"590","MG":"261","MH":"692","MK":"389","ML":"223","MM":"95","MN":"976","MO":"853","MP":"1","MQ":"596","MR":"222","MS":"1","MT":"356","MU":"230","MV":"960","MW":"265","MX":"52","MY":"60","MZ":"258","NA":"264","NC":"687","NE":"227","NF":"672","NG":"234","NI":"505","NL":"31","NO":"47","NP":"977","NR":"674","NU":"683","NZ":"64","OM":"968","PA":"507","PE":"51","PF":"689","PG":"675","PH":"63","PK":"92","PL":"48","PM":"508","PR":"1","PS":"970","PT":"351","PW":"680","PY":"595","QA":"974","RE":"262","RO":"40","RS":"381","RU":"7","RW":"250","SA":"966","SB":"677","SC":"248","SD":"249","SE":"46","SG":"65","SH":"290","SI":"386","SJ":"47","SK":"421","SL":"232","SM":"378","SN":"221","SO":"252","SR":"597","SS":"211","ST":"239","SV":"503","SX":"1","SY":"963","SZ":"268","TA":"290","TC":"1","TD":"235","TG":"228","TH":"66","TJ":"992","TK":"690","TL":"670","TM":"993","TN":"216","TO":"676","TR":"90","TT":"1","TV":"688","TW":"886","TZ":"255","UA":"380","UG":"256","US":"1","UY":"598","UZ":"998","VA":"39","VC":"1","VE":"58","VG":"1","VI":"1","VN":"84","VU":"678","WF":"681","WS":"685","XK":"383","YE":"967","YT":"262","ZA":"27","ZM":"260","ZW":"263"}
const shared=["AG","AI","AS","AU","AX","BB","BL","BM","BQ","BS","CA","CC","CW","CX","DM","DO","EH","FI","GB","GD","GG","GP","GU","IM","IT","JE","JM","KN","KY","KZ","LC","MA","MF","MP","MS","NO","PR","RE","RU","SH","SJ","SX","TA","TC","TT","US","VA","VC","VG","VI","YT"]
const contactKeys={icPassportNo:'ic',mobileNo:'phone',email:'email',fullName:'fullName',sponsorCode:'sponsorNo',nationality:'nationality','addressFull.address':'en','addressFull.city':'city','addressFull.postCode':'zip'}
const need=key=>({stage:'needs_fields',keys:[key],labels:['راجع البيانات المطلوبة في DXN']})
async function emailIssue(page,fallback){
 const field=page.locator('input[name="email"]:visible')
 const reason=await field.evaluate(e=>{
  const ids=(e.getAttribute('aria-describedby')||'').split(/\s+/)
  const text=[...ids.map(id=>document.getElementById(id)?.innerText),e.closest('[data-slot=form-item]')?.innerText].join(' ')
  if(/already (?:been )?(?:used|registered|exists|in use|taken|in the system)|duplicate e-?mail|مستخدم مسبق|مسجل مسبق/i.test(text))return 'used'
  if(e.validity.typeMismatch||/invalid|not valid|valid e-?mail|format|غير صالح/i.test(text))return 'format'
  if(!e.value.trim())return 'empty'
 },null,{timeout:1000}).catch(()=>null)
 return {...need('email'),reason:reason||fallback}
}
async function phoneIssue(page,fallback){
 const field=page.locator('input[name="mobileNo"]:visible')
 const reason=await field.evaluate(e=>{
  const text=[e.closest('[data-slot=form-item]')?.innerText,...(e.getAttribute('aria-describedby')||'').split(' ').map(id=>document.getElementById(id)?.innerText)].join(' ')
  if(/already (?:been )?(?:used|registered|exists|in use|taken)|duplicate|مستخدم مسبق/iu.test(text))return 'used'
  if(/invalid|format|digits|length|غير صالح/iu.test(text))return 'format'
 },null,{timeout:800}).catch(()=>null)
 return {...need('phone'),reason:reason||fallback}
}
async function contactFields(page,c,verify=false){
 guard(page)
 const prefix=page.locator('button[role=combobox]:visible').filter({hasText:/\+\s*\d{1,4}\s*$/})
 if(await prefix.count()!==1)return {stage:'profile_unknown'}
 const dial=calling[c.residence]
 if(!dial)return need('residence')
 const label=new Intl.DisplayNames(['en'],{type:'region'}).of(c.residence)
 const matches=s=>s.trim().endsWith('+'+dial)&&(!shared.includes(c.residence)||match(s.split('+')[0],label))
 if(!matches(await prefix.innerText())){
  if(verify)return {...need('phone'),reason:'dial'}
  await prefix.click({timeout:3000})
  const options=page.getByRole('option').filter({hasText:new RegExp('\\+'+dial+'\\s*$')})
  await options.first().waitFor({timeout:2500}).catch(()=>{})
  const choices=(await options.allInnerTexts()).map((s,i)=>matches(s)?i:-1).filter(i=>i>=0)
  if(choices.length!==1)return need('residence')
  await options.nth(choices[0]).click({timeout:3000})
  if(!matches(await prefix.innerText()))return {...need('phone'),reason:'dial'}
 }
 const phone=c.phone.replace(/^\+?/,'')
 if(!phone.startsWith(dial)||phone.length-dial.length<5)return {...need('phone'),reason:'dial'}
 let local=phone.slice(dial.length)
 if(c.residence==='IQ'){
  local=local.replace(/^0(?=7\d{9}$)/,'')
  if(!/^7\d{9}$/.test(local))return {...need('phone'),reason:'length'}
 }
 for(const [name,value] of Object.entries({icPassportNo:c.ic,mobileNo:local,email:c.email})){
  const field=page.locator('input[name="'+name+'"]:visible')
  if(await field.count()!==1||!await field.isEditable())return {...need(contactKeys[name]),reason:'unavailable'}
  const mobile=name==='mobileNo'
  if(!verify&&(mobile||name==='email'||!await field.inputValue())){await field.fill(value);await field.blur()}
  const actual=(await field.inputValue()).trim()
  if(mobile){
   if(actual.replace(/[\s()-]/g,'')!==value)return phoneIssue(page,'changed')
  }else if(name==='email'){
   const canonical=s=>s.trim().replace(/@[^@]+$/,domain=>domain.toLowerCase())
   if(canonical(actual)!==canonical(value))return emailIssue(page,'changed')
  }else if(actual!==value)return need(contactKeys[name])
 }
}
async function reviewOnly(page,draft,sponsorName,c){
 guard(page)
 const issue=await contactFields(page,c,true)
 if(issue)return issue
 for(const [key,value] of Object.entries({sponsorCode:draft.sponsorNo,sponsorName,fullName:draft.fullName})){
  const field=page.locator('input[name="'+key+'"]:visible')
  if(await field.count()!==1||!value||!match(await field.inputValue(),value))return need(contactKeys[key]||'sponsorNo')
 }
 const next=page.getByRole('button',{name:'Continue',exact:true})
 const unknown={stage:'profile_unknown'}
 if(await next.count()!==1||!await next.isEnabled()||!await page.getByText('Review',{exact:true}).count()||
    !await page.getByText('New Distributor Registration Form',{exact:true}).count())return unknown
 guard(page)
 await next.click({timeout:4000})
 // Read-only after this single profile action. Never click an agreement or a final button.
 const state=await page.waitForFunction(()=>{
  const visible=e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
  const profile=visible(document.querySelector('input[name="sponsorCode"]'))
  if(profile){
   const bad=[...document.querySelectorAll('[aria-invalid=true],input:invalid')].find(visible)
   if(bad)return {bad:bad.name||'unknown'}
   return false
  }
  const text=document.body.innerText
  if(/\bReview\b/i.test(text)&&/sponsor (code|name)/i.test(text)&&/full name|passport/i.test(text)&&/agree|declaration|terms and conditions/i.test(text))return {review:true}
  return false
 },null,{timeout:9000}).then(h=>h.jsonValue()).catch(()=>null)
 if(state?.bad==='email')return emailIssue(page,'rejected')
 if(state?.bad==='mobileNo')return phoneIssue(page,'rejected')
 if(state?.bad&&Object.hasOwn(contactKeys,state.bad))return need(contactKeys[state.bad])
 if(!state?.review)return {stage:'review_unknown'}
 return inspectReview(page,draft,sponsorName,c)
}

async function inspectReview(page,draft,sponsorName,c){
 if(new URL(page.url()).origin!=='https://eworld.dxn2u.com')return {stage:'review_unknown'}
 const snapshot=await page.evaluate(()=>{
  const root=document.querySelector('main')||document.body
  const lines=root.innerText.split(/\n/).map(s=>s.trim()).filter(Boolean)
  const labels=[...root.querySelectorAll('label,[role=checkbox],input[type=checkbox]')]
    .filter(e=>e.getClientRects().length&&!e.closest('header,footer,nav,[role=banner]'))
    .map(e=>e.closest('label')||e.labels?.[0]||e.closest('[data-slot=form-item]')||e.parentElement)
    .map(e=>e?.innerText?.trim()).filter(s=>s&&s.length<1600&&/I (?:hereby |have |fully )?(?:agree|read|confirm|declare|accept|acknowledge)|أوافق|أقر/.test(s)&&!/cookie|ملفات تعريف/i.test(s))
  return {lines,labels:[...new Set(labels)]}
 })
 const {lines,labels}=snapshot
 const plain=x=>clean(x).replace(/\s*[,،]\s*/g,',')
 const number=x=>digits(x).replace(/[+\s()-]/g,'')
 const birthKey=value=>{
  const s=digits(clean(value)).replace(/[,./\s-]+/g,'-')
  const m=s.match(/^(\d{4}|\d{1,2}|[A-Z]+)-(\d{1,2}|[A-Z]+)-(\d{4}|\d{1,2})$/)
  if(!m)return null
  let [,d,b,y]=m
  if(d.length===4&&/^\d+$/.test(d))[d,y]=[y,d]
  if(/^[A-Z]/.test(d))[d,b]=[b,d]
  const names='JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'.split(' ')
  if(/^[A-Z]/.test(b))b=String(names.findIndex(n=>n===b||n.slice(0,3)===b)+1)
  else if(+b>12&&+d<=12)[b,d]=[d,b]
  if(y.length!==4||!+b||+b>12||!+d||+d>31)return null
  return [y,b.padStart(2,'0'),d.padStart(2,'0')].join('-')
 }
 const marketKey=s=>{
  const key=plain(s)
  return countries[key]||({IQ:'IRAQ',IRQ:'IRAQ','IRAQ (IQ)':'IRAQ','IQ - IRAQ':'IRAQ'})[key]||key
 }
 const addressKey=s=>plain(digits(s)).replace(/[,،\s]+/g,' ').trim()
 const entries=[
 ['market',/^(?:registration country|country of registration|register(?:ed)? country|country\s*\/\s*region|country(?!\s+(?:code|of|calling|prefix))|دولة التسجيل)(?=\s|[:：*]|$)/i,draft.market,marketKey],
 ['sponsorNo',/^sponsor (?:code|id)\b/i,draft.sponsorNo,number],
 ['sponsorName',/^sponsor name\b/i,sponsorName],
 ['fullName',/^full name\b/i,draft.fullName],
 ['birth',/^(?:birth date|date of birth|dob)\b(?:\s*\([DMY/.-]+\))?/i,draft.birth,birthKey],
 ['gender',/^gender\b/i,({ذكر:'Male',أنثى:'Female'})[draft.gender]],
 ['nationality',/^nationality\b/i,nationalities[clean(draft.nationality)]||draft.nationality],
 ['ic',/^(?:IC\s*(?:No\.?)?\s*\/\s*Passport No\.?|Passport No\.?|IC No\.?)/i,c.ic],
 ['phone',/^mobile (?:number|no\.?)/i,c.phone,number],
 ['email',/^e-?mail(?: address)?\b/i,c.email],
 ['en',/^(?:(?:residential|mailing|home|street|permanent|full|contact)\s+)?address(?:\s*(?:line\s*)?(?:1|one))?(?!\s*(?:line|[23]|information|details))(?=\s|[:：*]|$)/i,draft.en,addressKey],
 ['region',/^(?:state(?:\s*\/\s*province)?|province)\b/i,draft.reviewState],
 ['city',/^city(?:\s*\/\s*town)?\b/i,draft.city],
 ['zip',/^post(?:al)? code\b/i,draft.zip],
 ['lang',/^(?:preferred )?language\b/i,draft.lang]
 ]
 const checks={},reasons={}
 for(const [key,rx,expected,normalize=plain] of entries){
  if(!expected)continue
  const values=[]
  for(let i=0;i<lines.length;i++){
   if(!rx.test(lines[i]))continue
   const rest=lines[i].replace(rx,'').replace(/^\s*\*?\s*[:：]?\s*/,'')
   let value=rest||lines[i+1]
   if(value===':'||value==='：')value=lines[i+2]
   if(key==='market'&&/^(?:code|of residence|of birth|calling code|of origin)\b/i.test(value))continue
   if(key==='en'&&/^(?:address|address line 1|address 1|address information|address details)$/i.test(value))continue
   if(key==='en'&&value&&value.endsWith(',')){
    const tail=lines[i+(rest?1:2)]
    if(tail&&!entries.some(([,r])=>r.test(tail)))value+=' '+tail
   }
   if(!value||/^x{3,}/i.test(value)||entries.some(([,pattern])=>pattern.test(value)&&pattern!==rx)||/[*•…]/.test(value))continue
   values.push(normalize(value))
  }
  const unique=[...new Set(values)]
  if(['market','en','birth'].includes(key)){
   if(!unique.length)reasons[key]='unreadable'
   else if(unique.length>1)reasons[key]='multiple'
   else if(unique[0]===null)reasons[key]='format'
  }
  checks[key]=unique.length!==1||unique[0]===null?'unknown':unique[0]===normalize(expected)?'match':'different'
 }
 // Only return the short public declaration. Never include raw review rows or field values.
 const declaration=labels.length===1&&[draft.fullName,sponsorName,c.ic,c.email].filter(Boolean).every(v=>!plain(labels[0]).includes(plain(v)))&&!/password|passport|@|\d{5}|sponsor code/i.test(labels[0])?labels[0]:''
 return {stage:'review_reached',checks,reasons,declaration}
}
module.exports={inspectReview,emailIssue,selectState,phoneIssue,contactFields,reviewOnly,selectNationality,openRegistration,readDraft,prepare,requiredFields,afterReview}
,'i')})
   await choice.click({timeout:3500})
   await list.waitFor({state:'hidden',timeout:3500})
  }
  await selected.waitFor({state:'visible',timeout:3000})
  return await selected.getAttribute('aria-invalid')!=='true'
 }catch{
  if(await list.count())await page.keyboard.press('Escape')
  return false
 }
}

async function selectState(page,state,market){
 guard(page)
 const group=page.locator('[data-slot="form-item"]').filter({has:page.locator('label').filter({hasText:/state\s*\/\s*province|^state\b|^province\b/i})})
 const scoped=group.locator('[role=combobox]:visible')
 const box=await scoped.count()===1?scoped:page.locator('[role=combobox]:visible').filter({hasText:/select state/i})
 if(await box.count()!==1)return null
 const dash=s=>/^[-–—]$/.test(s.trim())
 const current=(await box.innerText()).trim()
 if(await box.getAttribute('aria-invalid')==='true'&&await box.isDisabled())return null
 if(dash(current)&&!await box.evaluate(el=>el.hasAttribute('data-placeholder'))){
  const names=await group.locator('select option').allTextContents()
  if(names.some(dash)&&names.every(n=>dash(n)||!n.trim()||/select state/i.test(n))||(!names.length&&match(market,'IRAQ')))return 'dash_only'
 }
 if(state&&!dash(state)&&match(current,state))return 'named'
 if(!await box.isEnabled())return null
 const list=page.getByRole('listbox')
 try{
  await box.click({timeout:3500})
  const options=list.getByRole('option')
  await options.first().waitFor({timeout:4000})
  const names=(await options.allTextContents()).map(s=>s.trim())
  const only=names.length===1&&dash(names[0])
  if(!only&&(!state||dash(state)))return null
  const chosen=only?names[0]:state
  const hits=names.flatMap((n,i)=>match(n,chosen)?[i]:[])
  if(hits.length!==1)return null
  await options.nth(hits[0]).click({timeout:3000})
  await list.waitFor({state:'hidden',timeout:3000})
  const finalBox=await scoped.count()===1?scoped:page.locator('[role=combobox]:visible').filter({hasText:chosen})
  if(await finalBox.count()!==1||!match(await finalBox.innerText(),chosen)||await finalBox.getAttribute('aria-invalid')==='true')return null
  return only?'dash_only':'named'
 }finally{
  if(await list.count())await page.keyboard.press('Escape')
 }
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

const calling={"AC":"247","AD":"376","AE":"971","AF":"93","AG":"1","AI":"1","AL":"355","AM":"374","AO":"244","AR":"54","AS":"1","AT":"43","AU":"61","AW":"297","AX":"358","AZ":"994","BA":"387","BB":"1","BD":"880","BE":"32","BF":"226","BG":"359","BH":"973","BI":"257","BJ":"229","BL":"590","BM":"1","BN":"673","BO":"591","BQ":"599","BR":"55","BS":"1","BT":"975","BW":"267","BY":"375","BZ":"501","CA":"1","CC":"61","CD":"243","CF":"236","CG":"242","CH":"41","CI":"225","CK":"682","CL":"56","CM":"237","CN":"86","CO":"57","CR":"506","CU":"53","CV":"238","CW":"599","CX":"61","CY":"357","CZ":"420","DE":"49","DJ":"253","DK":"45","DM":"1","DO":"1","DZ":"213","EC":"593","EE":"372","EG":"20","EH":"212","ER":"291","ES":"34","ET":"251","FI":"358","FJ":"679","FK":"500","FM":"691","FO":"298","FR":"33","GA":"241","GB":"44","GD":"1","GE":"995","GF":"594","GG":"44","GH":"233","GI":"350","GL":"299","GM":"220","GN":"224","GP":"590","GQ":"240","GR":"30","GT":"502","GU":"1","GW":"245","GY":"592","HK":"852","HN":"504","HR":"385","HT":"509","HU":"36","ID":"62","IE":"353","IL":"972","IM":"44","IN":"91","IO":"246","IQ":"964","IR":"98","IS":"354","IT":"39","JE":"44","JM":"1","JO":"962","JP":"81","KE":"254","KG":"996","KH":"855","KI":"686","KM":"269","KN":"1","KP":"850","KR":"82","KW":"965","KY":"1","KZ":"7","LA":"856","LB":"961","LC":"1","LI":"423","LK":"94","LR":"231","LS":"266","LT":"370","LU":"352","LV":"371","LY":"218","MA":"212","MC":"377","MD":"373","ME":"382","MF":"590","MG":"261","MH":"692","MK":"389","ML":"223","MM":"95","MN":"976","MO":"853","MP":"1","MQ":"596","MR":"222","MS":"1","MT":"356","MU":"230","MV":"960","MW":"265","MX":"52","MY":"60","MZ":"258","NA":"264","NC":"687","NE":"227","NF":"672","NG":"234","NI":"505","NL":"31","NO":"47","NP":"977","NR":"674","NU":"683","NZ":"64","OM":"968","PA":"507","PE":"51","PF":"689","PG":"675","PH":"63","PK":"92","PL":"48","PM":"508","PR":"1","PS":"970","PT":"351","PW":"680","PY":"595","QA":"974","RE":"262","RO":"40","RS":"381","RU":"7","RW":"250","SA":"966","SB":"677","SC":"248","SD":"249","SE":"46","SG":"65","SH":"290","SI":"386","SJ":"47","SK":"421","SL":"232","SM":"378","SN":"221","SO":"252","SR":"597","SS":"211","ST":"239","SV":"503","SX":"1","SY":"963","SZ":"268","TA":"290","TC":"1","TD":"235","TG":"228","TH":"66","TJ":"992","TK":"690","TL":"670","TM":"993","TN":"216","TO":"676","TR":"90","TT":"1","TV":"688","TW":"886","TZ":"255","UA":"380","UG":"256","US":"1","UY":"598","UZ":"998","VA":"39","VC":"1","VE":"58","VG":"1","VI":"1","VN":"84","VU":"678","WF":"681","WS":"685","XK":"383","YE":"967","YT":"262","ZA":"27","ZM":"260","ZW":"263"}
const shared=["AG","AI","AS","AU","AX","BB","BL","BM","BQ","BS","CA","CC","CW","CX","DM","DO","EH","FI","GB","GD","GG","GP","GU","IM","IT","JE","JM","KN","KY","KZ","LC","MA","MF","MP","MS","NO","PR","RE","RU","SH","SJ","SX","TA","TC","TT","US","VA","VC","VG","VI","YT"]
const contactKeys={icPassportNo:'ic',mobileNo:'phone',email:'email',fullName:'fullName',sponsorCode:'sponsorNo',nationality:'nationality','addressFull.address':'en','addressFull.city':'city','addressFull.postCode':'zip'}
const need=key=>({stage:'needs_fields',keys:[key],labels:['راجع البيانات المطلوبة في DXN']})
async function emailIssue(page,fallback){
 const field=page.locator('input[name="email"]:visible')
 const reason=await field.evaluate(e=>{
  const ids=(e.getAttribute('aria-describedby')||'').split(/\s+/)
  const text=[...ids.map(id=>document.getElementById(id)?.innerText),e.closest('[data-slot=form-item]')?.innerText].join(' ')
  if(/already (?:been )?(?:used|registered|exists|in use|taken|in the system)|duplicate e-?mail|مستخدم مسبق|مسجل مسبق/i.test(text))return 'used'
  if(e.validity.typeMismatch||/invalid|not valid|valid e-?mail|format|غير صالح/i.test(text))return 'format'
  if(!e.value.trim())return 'empty'
 },null,{timeout:1000}).catch(()=>null)
 return {...need('email'),reason:reason||fallback}
}
async function phoneIssue(page,fallback){
 const field=page.locator('input[name="mobileNo"]:visible')
 const reason=await field.evaluate(e=>{
  const text=[e.closest('[data-slot=form-item]')?.innerText,...(e.getAttribute('aria-describedby')||'').split(' ').map(id=>document.getElementById(id)?.innerText)].join(' ')
  if(/already (?:been )?(?:used|registered|exists|in use|taken)|duplicate|مستخدم مسبق/iu.test(text))return 'used'
  if(/invalid|format|digits|length|غير صالح/iu.test(text))return 'format'
 },null,{timeout:800}).catch(()=>null)
 return {...need('phone'),reason:reason||fallback}
}
async function contactFields(page,c,verify=false){
 guard(page)
 const prefix=page.locator('button[role=combobox]:visible').filter({hasText:/\+\s*\d{1,4}\s*$/})
 if(await prefix.count()!==1)return {stage:'profile_unknown'}
 const dial=calling[c.residence]
 if(!dial)return need('residence')
 const label=new Intl.DisplayNames(['en'],{type:'region'}).of(c.residence)
 const matches=s=>s.trim().endsWith('+'+dial)&&(!shared.includes(c.residence)||match(s.split('+')[0],label))
 if(!matches(await prefix.innerText())){
  if(verify)return {...need('phone'),reason:'dial'}
  await prefix.click({timeout:3000})
  const options=page.getByRole('option').filter({hasText:new RegExp('\\+'+dial+'\\s*$')})
  await options.first().waitFor({timeout:2500}).catch(()=>{})
  const choices=(await options.allInnerTexts()).map((s,i)=>matches(s)?i:-1).filter(i=>i>=0)
  if(choices.length!==1)return need('residence')
  await options.nth(choices[0]).click({timeout:3000})
  if(!matches(await prefix.innerText()))return {...need('phone'),reason:'dial'}
 }
 const phone=c.phone.replace(/^\+?/,'')
 if(!phone.startsWith(dial)||phone.length-dial.length<5)return {...need('phone'),reason:'dial'}
 let local=phone.slice(dial.length)
 if(c.residence==='IQ'){
  local=local.replace(/^0(?=7\d{9}$)/,'')
  if(!/^7\d{9}$/.test(local))return {...need('phone'),reason:'length'}
 }
 for(const [name,value] of Object.entries({icPassportNo:c.ic,mobileNo:local,email:c.email})){
  const field=page.locator('input[name="'+name+'"]:visible')
  if(await field.count()!==1||!await field.isEditable())return {...need(contactKeys[name]),reason:'unavailable'}
  const mobile=name==='mobileNo'
  if(!verify&&(mobile||name==='email'||!await field.inputValue())){await field.fill(value);await field.blur()}
  const actual=(await field.inputValue()).trim()
  if(mobile){
   if(actual.replace(/[\s()-]/g,'')!==value)return phoneIssue(page,'changed')
  }else if(name==='email'){
   const canonical=s=>s.trim().replace(/@[^@]+$/,domain=>domain.toLowerCase())
   if(canonical(actual)!==canonical(value))return emailIssue(page,'changed')
  }else if(actual!==value)return need(contactKeys[name])
 }
}
async function reviewOnly(page,draft,sponsorName,c){
 guard(page)
 const issue=await contactFields(page,c,true)
 if(issue)return issue
 for(const [key,value] of Object.entries({sponsorCode:draft.sponsorNo,sponsorName,fullName:draft.fullName})){
  const field=page.locator('input[name="'+key+'"]:visible')
  if(await field.count()!==1||!value||!match(await field.inputValue(),value))return need(contactKeys[key]||'sponsorNo')
 }
 const next=page.getByRole('button',{name:'Continue',exact:true})
 const unknown={stage:'profile_unknown'}
 if(await next.count()!==1||!await next.isEnabled()||!await page.getByText('Review',{exact:true}).count()||
    !await page.getByText('New Distributor Registration Form',{exact:true}).count())return unknown
 guard(page)
 await next.click({timeout:4000})
 // Read-only after this single profile action. Never click an agreement or a final button.
 const state=await page.waitForFunction(()=>{
  const visible=e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
  const profile=visible(document.querySelector('input[name="sponsorCode"]'))
  if(profile){
   const bad=[...document.querySelectorAll('[aria-invalid=true],input:invalid')].find(visible)
   if(bad)return {bad:bad.name||'unknown'}
   return false
  }
  const text=document.body.innerText
  if(/\bReview\b/i.test(text)&&/sponsor (code|name)/i.test(text)&&/full name|passport/i.test(text)&&/agree|declaration|terms and conditions/i.test(text))return {review:true}
  return false
 },null,{timeout:9000}).then(h=>h.jsonValue()).catch(()=>null)
 if(state?.bad==='email')return emailIssue(page,'rejected')
 if(state?.bad==='mobileNo')return phoneIssue(page,'rejected')
 if(state?.bad&&Object.hasOwn(contactKeys,state.bad))return need(contactKeys[state.bad])
 if(!state?.review)return {stage:'review_unknown'}
 return inspectReview(page,draft,sponsorName,c)
}

async function inspectReview(page,draft,sponsorName,c){
 if(new URL(page.url()).origin!=='https://eworld.dxn2u.com')return {stage:'review_unknown'}
 const snapshot=await page.evaluate(()=>{
  const root=document.querySelector('main')||document.body
  const lines=root.innerText.split(/\n/).map(s=>s.trim()).filter(Boolean)
  const labels=[...root.querySelectorAll('label,[role=checkbox],input[type=checkbox]')]
    .filter(e=>e.getClientRects().length&&!e.closest('header,footer,nav,[role=banner]'))
    .map(e=>e.closest('label')||e.labels?.[0]||e.closest('[data-slot=form-item]')||e.parentElement)
    .map(e=>e?.innerText?.trim()).filter(s=>s&&s.length<1600&&/I (?:hereby |have |fully )?(?:agree|read|confirm|declare|accept|acknowledge)|أوافق|أقر/.test(s)&&!/cookie|ملفات تعريف/i.test(s))
  return {lines,labels:[...new Set(labels)]}
 })
 const {lines,labels}=snapshot
 const plain=x=>clean(x).replace(/\s*[,،]\s*/g,',')
 const number=x=>digits(x).replace(/[+\s()-]/g,'')
 const birthKey=value=>{
  const s=digits(clean(value)).replace(/[,./\s-]+/g,'-')
  const m=s.match(/^(\d{4}|\d{1,2}|[A-Z]+)-(\d{1,2}|[A-Z]+)-(\d{4}|\d{1,2})$/)
  if(!m)return null
  let [,d,b,y]=m
  if(d.length===4&&/^\d+$/.test(d))[d,y]=[y,d]
  if(/^[A-Z]/.test(d))[d,b]=[b,d]
  const names='JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER'.split(' ')
  if(/^[A-Z]/.test(b))b=String(names.findIndex(n=>n===b||n.slice(0,3)===b)+1)
  else if(+b>12&&+d<=12)[b,d]=[d,b]
  if(y.length!==4||!+b||+b>12||!+d||+d>31)return null
  return [y,b.padStart(2,'0'),d.padStart(2,'0')].join('-')
 }
 const marketKey=s=>{
  const key=plain(s)
  return countries[key]||({IQ:'IRAQ',IRQ:'IRAQ','IRAQ (IQ)':'IRAQ','IQ - IRAQ':'IRAQ'})[key]||key
 }
 const addressKey=s=>plain(digits(s)).replace(/[,،\s]+/g,' ').trim()
 const entries=[
 ['market',/^(?:registration country|country of registration|register(?:ed)? country|country\s*\/\s*region|country(?!\s+(?:code|of|calling|prefix))|دولة التسجيل)(?=\s|[:：*]|$)/i,draft.market,marketKey],
 ['sponsorNo',/^sponsor (?:code|id)\b/i,draft.sponsorNo,number],
 ['sponsorName',/^sponsor name\b/i,sponsorName],
 ['fullName',/^full name\b/i,draft.fullName],
 ['birth',/^(?:birth date|date of birth|dob)\b(?:\s*\([DMY/.-]+\))?/i,draft.birth,birthKey],
 ['gender',/^gender\b/i,({ذكر:'Male',أنثى:'Female'})[draft.gender]],
 ['nationality',/^nationality\b/i,nationalities[clean(draft.nationality)]||draft.nationality],
 ['ic',/^(?:IC\s*(?:No\.?)?\s*\/\s*Passport No\.?|Passport No\.?|IC No\.?)/i,c.ic],
 ['phone',/^mobile (?:number|no\.?)/i,c.phone,number],
 ['email',/^e-?mail(?: address)?\b/i,c.email],
 ['en',/^(?:(?:residential|mailing|home|street|permanent|full|contact)\s+)?address(?:\s*(?:line\s*)?(?:1|one))?(?!\s*(?:line|[23]|information|details))(?=\s|[:：*]|$)/i,draft.en,addressKey],
 ['region',/^(?:state(?:\s*\/\s*province)?|province)\b/i,draft.reviewState],
 ['city',/^city(?:\s*\/\s*town)?\b/i,draft.city],
 ['zip',/^post(?:al)? code\b/i,draft.zip],
 ['lang',/^(?:preferred )?language\b/i,draft.lang]
 ]
 const checks={},reasons={}
 for(const [key,rx,expected,normalize=plain] of entries){
  if(!expected)continue
  const values=[]
  for(let i=0;i<lines.length;i++){
   if(!rx.test(lines[i]))continue
   const rest=lines[i].replace(rx,'').replace(/^\s*\*?\s*[:：]?\s*/,'')
   let value=rest||lines[i+1]
   if(value===':'||value==='：')value=lines[i+2]
   if(key==='market'&&/^(?:code|of residence|of birth|calling code|of origin)\b/i.test(value))continue
   if(key==='en'&&/^(?:address|address line 1|address 1|address information|address details)$/i.test(value))continue
   if(key==='en'&&value&&value.endsWith(',')){
    const tail=lines[i+(rest?1:2)]
    if(tail&&!entries.some(([,r])=>r.test(tail)))value+=' '+tail
   }
   if(!value||/^x{3,}/i.test(value)||entries.some(([,pattern])=>pattern.test(value)&&pattern!==rx)||/[*•…]/.test(value))continue
   values.push(normalize(value))
  }
  const unique=[...new Set(values)]
  if(['market','en','birth'].includes(key)){
   if(!unique.length)reasons[key]='unreadable'
   else if(unique.length>1)reasons[key]='multiple'
   else if(unique[0]===null)reasons[key]='format'
  }
  checks[key]=unique.length!==1||unique[0]===null?'unknown':unique[0]===normalize(expected)?'match':'different'
 }
 // Only return the short public declaration. Never include raw review rows or field values.
 const declaration=labels.length===1&&[draft.fullName,sponsorName,c.ic,c.email].filter(Boolean).every(v=>!plain(labels[0]).includes(plain(v)))&&!/password|passport|@|\d{5}|sponsor code/i.test(labels[0])?labels[0]:''
 return {stage:'review_reached',checks,reasons,declaration}
}
module.exports={inspectReview,emailIssue,selectState,phoneIssue,contactFields,reviewOnly,selectNationality,openRegistration,readDraft,prepare,requiredFields,afterReview}
