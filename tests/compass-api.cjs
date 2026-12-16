const assert=require('node:assert/strict');
Object.assign(process.env,{VERCEL_ENV:'preview',COMPASS_STAGING_GATE:'stub',SUPABASE_SECRET_KEY:'stub'});
const handler=require('../api/compass.js');
const token='12345678-1234-1234-1234-123456789abc';
let role='member',uid='stub',report;
global.fetch=async(url,opts)=>{
 const path=new URL(url).pathname.split('/').pop();
 const body=JSON.parse(opts.body||'{}');
 if(url.includes('ryqpstkzppaifpvhezzn')){
 if(opts.method==='POST')assert.deepEqual(body,{p_token:token});
 else assert.equal(opts.method,'GET');
 }
 const fixtures={
 training_get_session:[{user_id:uid,member_id:'a',role}],
 bootstrap:{user_id:uid,current_member:{member_no:'1',name:'member'}},
 compass_ten:{scores:Array.from({length:10},(_,i)=>({domain:i+1,score:50,questions:[1]})),source:'stub',summary:{assessment_id:'sample'}},
 followup_list:[],basic_training_lessons:[],professional_training_lessons:[],dxn_team_members:[{personal_pv:40,personal_group_pv:150,total_group_pv:300}],
 basic_training_progress:[{passed:true,best_score:18,watch_completed:true}],
 professional_training_progress:[],advanced_financial_overview:{lessons:[{active:true,completed:true,passed:true,best_score:16}]},
 get_training_data:{my_progress:[{member_id:'a',lesson_id:1,completed:true},{member_id:'b',lesson_id:2,completed:true}]},
 ragwan_training_progress:[{step:3},{step:3}]
 };
 if(path==='compass_metrics'){
 if(body.metrics)report={...body.metrics,asOf:'today'};
 else assert.equal(body.leader,true);
 return Response.json(report);
 }
 assert.ok(fixtures[path]);return Response.json(fixtures[path]);
};
async function request(){
 const res={setHeader(){},status(n){this.n=n;return this},json(x){return x}};
 const data=await handler({method:'POST',headers:{'content-type':'application/json'},body:{op:'report',token,leader:true}},res);
 assert.equal(res.n,200);
 assert.equal(data.evidence.dxn.personal_pv,40);
 assert.equal(data.evidence.lessons,1);assert.equal(data.evidence.steps,1);
 assert.equal(data.evidence.training[2].mean,16);
 assert.equal(data.evidence.training[0].passed,1);
 assert.equal(data.evidence.training[1],null);
}
(async()=>{await request();role='leader';uid='leader';await request();console.log('PASS preview member and leader fixtures')})();
