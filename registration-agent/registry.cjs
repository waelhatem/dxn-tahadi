'use strict'
// Server only. Supply an authenticated leader RPC and a trusted completion receipt.
// Never call from the public preview route or accept client-supplied results.
const {activationStatus}=require('./ticket.cjs')
async function syncRegistration({entry,receipt,leaderRpc,lookup}){
 const {code,name,sponsorCode}=entry
 const date=receipt.joinDate
 if(receipt.stage!=='completed'||receipt.code!==code||receipt.sponsorCode!==sponsorCode||
    receipt.email!==entry.email||!entry.email||!entry.id||typeof name!=='string'||!name.trim()||
    typeof code!=='string'||typeof sponsorCode!=='string'||!/^\d{9}$/.test(code)||!/^\d{9}$/.test(sponsorCode)||code===sponsorCode||
    !/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
    throw Error('Unverified registration or missing registry fields')
 const prior=await lookup(code)
 if(prior===null){
   const result=await leaderRpc('leader_add_dxn_team_member_manual',{
    p_member_no:code,p_member_name:name.trim(),p_join_date:date,p_sponsor_member_no:sponsorCode
   })
   if(!result?.ok)throw Error('Registry write not confirmed')
 }else if(!prior||prior.member_no!==code||prior.sponsor_member_no!==sponsorCode||
   prior.member_name?.trim()!==name.trim()||prior.join_date!==date)throw Error('Registry conflict')
 return {ticketId:entry.id,memberNo:code,source:'agent',existing:prior!==null}
}
// actor must originate from the verified community session.
function statusFor(entry,actor,result){
 if(!entry?.id||!actor||!(actor.role==='leader'||(actor.role==='member'&&actor.memberNo&&actor.memberNo===entry.sponsorCode)))throw Error('Forbidden')
 return {memberNo:entry.code,name:entry.name,activation:activationStatus(entry,result)}
}
module.exports={syncRegistration,statusFor}
