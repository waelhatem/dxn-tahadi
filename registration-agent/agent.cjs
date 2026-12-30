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
async function prepare(page,draft){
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
 await click(exact('-- Select Country --'))
 if(!await pick(country))return {stage:'country_unconfirmed'}
 await page.getByRole('button',{name:country,exact:true}).waitFor({timeout:6000})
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
 for(const [field,value] of Object.entries({'fullName':draft.fullName,'addressFull.address':draft.en,'addressFull.city':draft.city,'addressFull.postCode':draft.zip})){
  if(field==='addressFull.postCode'&&!value)continue
  if(!await fill(field,value))missing.add(field)
 }
 const combo=text=>page.getByRole('combobox').filter({has:exact(text)})
 const gender=draft.gender==='ذكر'?'Male':draft.gender==='أنثى'?'Female':''
 if(!gender)missing.add('gender')
 else if(await combo(gender).count()!==1){
  await click(combo(gender==='Male'?'Female':'Male'))
  if(!await pick(gender)||await combo(gender).count()!==1)missing.add('gender')
 }
 const nat=nationalities[clean(draft.nationality)]||clean(draft.nationality)
 if(nat){
  await click(exact('-- Select Nationality --'))
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('combobox').fill(nat,{timeout:4000})
  const candidate=dialog.getByText(nat,{exact:true})
  if(await candidate.waitFor({state:'visible',timeout:2500}).then(()=>true,()=>false)){await click(candidate)}
  else await page.keyboard.press('Escape')
 }
 if(!nat||await exact(nat).count()!==1)missing.add('nationality')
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
 const language=draft.lang==='العربية'?'العربية':'English'
 if(language!=='English'&&await combo('English').count()===1){
  await click(combo('English'));await pick(language)
 }
 if(!(await page.getByRole('combobox').allTextContents()).some(t=>match(t,language)))missing.add('language')
 guard(page)
 if(!match(await sponsor.inputValue(),name)||await input('sponsorCode').inputValue()!==code)return {stage:'sponsor_changed'}
 return {stage:'stopped_before_continue',sponsorName:name,stateMode:dashOnly?'dash_only':'named',needsReview:[...missing],untouched:['identity','mobile','email','password','confirmPassword','beneficiary','purchase']}
}
module.exports={openRegistration,readDraft,prepare}
