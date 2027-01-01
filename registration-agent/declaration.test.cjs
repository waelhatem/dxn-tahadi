const {agreement}=require('./mobile.cjs')
const assert=require('node:assert/strict')
const test=require('node:test')
test('review text and read-only declaration fallback',async()=>{
 const consent='I have read and agree to the above declaration. *'
 const body='Complete example condition for testing only. '.repeat(4).trim()
 const visible={getClientRects:()=>[1],contains:()=>false,matches:()=>false,compareDocumentPosition:()=>4}
 const label={...visible,innerText:consent}
 const box={...visible,tagName:'TEXTAREA',value:body,dataset:{},getAttribute:()=>''}
 const read=(prefix,controls=[])=>agreement({url:()=> 'https://eworld.dxn2u.com/test',evaluate:fn=>Function('document','getComputedStyle','return ('+fn+')()')({querySelector:()=>({innerText:prefix+'\n'+consent,querySelectorAll:q=>q==='label'?[label]:controls})},()=>({visibility:'visible'}))})
 for(const h of ['Declaration','Declaration by the Applicant','إقرار العضو']){
 assert.equal(await read(h+'\n'+body),h+'\n'+body)
 assert.equal(await read(h,[box]),h+'\n'+body)
 }
 for(const s of ['',body,'Declaration\nShort','Declaration\n'+body+'…','Declaration\n'+body+consent,'Declaration\n'+body+' Sponsor Code'])assert.equal(await read(s),'')
 assert.equal(await read('',[box]),'')
 assert.equal(await read('',[{...box,id:'declaration'}]),body)
})