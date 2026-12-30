const {begin}=require('./ticket.cjs'),assert=require('node:assert/strict')
const t=begin({fullName:'Test Applicant',market:'IRAQ',email:'test@example.com',sponsorNo:'111111111'})
const receipt={stage:'completed',email:'test@example.com',sponsorName:'Sponsor',sponsorCode:'111111111',code:'222222222'}
assert.throws(()=>t.record({...receipt,code:'DEMO-123'}))
assert.throws(()=>t.record({...receipt,email:'other@example.com'}))
const field=()=>({v:'',async inputValue(){return this.v},async fill(v){this.v=v},async isEditable(){return true}})
const a=field(),b=field()
;(async()=>{
assert.ok(await t.fill({url:()=>'https://eworld.dxn2u.com/auth/register/distributor/',locator:()=>({count:()=>2,first:()=>a,last:()=>b})}))
const row=t.record(receipt)
assert.equal(row.password,a.v);assert.equal(a.v,b.v);assert.match(a.v,/^[A-Z]{3}[a-z]{3}\d{3}$/)
assert.equal(row,t.record(receipt));assert.throws(()=>t.record({...receipt,code:'333333333'}))
assert.equal(JSON.stringify(t),'{}')
})()
const status=require('./ticket.cjs').activationStatus
const row={id:'t',code:'123456789'}
assert.equal(status(null),'unissued')
assert.equal(status(row),'pending')
const event={ticketId:'t',code:row.code}
assert.equal(status(row,event),'unknown')
assert.equal(status(row,{...event,confirmation:'explicit_active'}),'active')
assert.equal(status(row,{...event,confirmation:'explicit_active',ticketId:'other'}),'unknown')

assert.equal(status(row,{...event,step:'first_login_activation_form'}),'inactive')
assert.equal(status(row,{...event,step:'first_login_activation_form',confirmation:'explicit_active'}),'active')
assert.equal(status(row,{...event,step:'network_error'}),'unknown')
