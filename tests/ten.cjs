const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {analyze,directStats,followStats}=require('../lib/compass-ten.cjs');
const scores=Array.from({length:10},(_,i)=>({domain:i+1,score:i===8?4.17:100,questions:[i+1]}));
const d={scores,evidence:{direct:{direct:216,active:1,measured:216,recent:0}}};
const result=analyze(d);
assert.equal(result.axes[3].value,0);assert.equal(result.axes[6].value,0.46);
assert.deepEqual(result.priorities,[4,7,9]);assert.equal(result.coverage,2);
assert.equal(analyze({scores}).performance,null);
assert.equal(analyze({...d,scores:scores.map(s=>({...s,score:0}))}).performance,result.performance);
assert.equal(analyze({scores,evidence:{direct:{measured:0,active:0,recent:null}}}).coverage,0);
assert.equal(followStats([{assigned_user_id:'b',status:'active'}],'a').active,0);
assert.equal(directStats([{sponsor_member_no:'x',personal_pv:0,join_date:'2026-11-17'}],'x','2026-12-16').recent,1);
const task=vm.runInNewContext(fs.readFileSync('app/ten-plan.js','utf8')+';taskFor');
for(let i=1;i<=10;i++){
 const actions=Array.from({length:13},(_,k)=>task(i,k+1));
 assert.equal(new Set(actions.map(t=>t.task)).size,13);
 assert(actions.every(t=>t.task&&t.lesson&&t.measure));
}
console.log('PASS ten domains, source precedence, no missing=zero, 130 weekly actions');
