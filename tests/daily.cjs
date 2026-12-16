const assert=require('node:assert/strict');
const {makePlan}=require('../lib/daily.cjs');
const {analyze}=require('../lib/compass-ten.cjs');
for(let i=1;i<=10;i++){
 const d={scores:Array.from({length:10},(_,k)=>({domain:k+1,score:k+1===i?10:90}))};
 d.model=analyze(d);
 const p=makePlan(d);
 assert.equal(p.steps.length,90);assert.equal(p.steps[0].i,i);
 assert.equal(new Set(p.steps.map(x=>x.i)).size,10);
 assert(p.steps.every(x=>x.metric&&x.action));
 assert.equal(new Set(p.steps.map(x=>x.action+x.metric)).size,90);
}
const sample={scores:Array.from({length:10},(_,k)=>({domain:k+1,score:90})),evidence:{follow:{active:4,late:2,scheduled:2},direct:{direct:216,measured:216,active:1,recent:0}}};
sample.model=analyze(sample);
const p=makePlan(sample);
assert.equal(p.baseline.teamCount,5);assert.equal(p.baseline.followCount,2);
console.log('PASS 10 weak-axis scenarios × 90 daily steps and targeted batches');
const {scheduled}=require('../lib/field.cjs');
for(let day=1;day<=90;day++)for(let i=1;i<=10;i++){
 const card=scheduled(day,i);
 if((day-1)%30<26){
 assert(card.field&&card.example&&card.action);
 assert(!/افتح مركز|افتح الأكاديمية|افتح فريقي/.test(card.action));
 }else assert.equal(card,null);
}
