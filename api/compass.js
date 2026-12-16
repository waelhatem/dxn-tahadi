const {analyze,directStats,followStats}=require('../lib/compass-ten.cjs');
const {makePlan}=require('../lib/daily.cjs');
const crypto=require('node:crypto');
const gate=process.env.COMPASS_STAGING_GATE;
const pk='sb_publishable_TyD232a_tgzoFJJecrRO8w_x8tfRc82';
const sandbox='https://xmzbibwfetbepzuxeffs.supabase.co/rest/v1/rpc/compass_ten';
const dbKey=(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim();
async function read(table,params){
 if(!dbKey)throw Error('config');
 const headers={apikey:dbKey};
 if(dbKey.startsWith('eyJ'))headers.Authorization='Bearer '+dbKey;
 const r=await fetch('https://ryqpstkzppaifpvhezzn.supabase.co/rest/v1/'+table+'?'+new URLSearchParams(params),{method:'GET',headers,signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('read');
 return r.json();
}
// These existing SECURITY DEFINER functions only select data. Never forward a caller-supplied function.
async function lookup(fn,token){
 if(!['bootstrap','advanced_financial_overview','get_training_data','training_get_session','followup_list'].includes(fn)||!dbKey)throw Error('config');
 const key=fn==='followup_list'?(process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY||'sb_publishable_pD9m1Z3gN--2HAfhf_t2YA_2RiAeUh').trim():dbKey;
 const headers={apikey:key,'Content-Type':'application/json'};
 if(key.startsWith('eyJ'))headers.Authorization='Bearer '+key;
 const r=await fetch('https://ryqpstkzppaifpvhezzn.supabase.co/rest/v1/rpc/'+fn,{method:'POST',headers,body:JSON.stringify({p_token:token}),signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('lookup');
 return r.json();
}
function summarize(rows){
 const scores=rows.filter(x=>x.passed||x.best_score>0);
 return rows.length?{watched:rows.filter(x=>x.watch_completed||x.completed).length,passed:rows.filter(x=>x.passed).length,mean:scores.length?Math.round(scores.reduce((n,x)=>n+Number(x.best_score),0)/scores.length):null}:null;
}
async function evidence(id,token,memberId){
 const boot=await lookup('bootstrap',token);
 if(boot.user_id!==id)throw Error('auth');
 const no=boot.current_member?.member_no||(boot.role==='leader'?process.env.COMPASS_LEADER_ROOT:null);
 const jobs=[
 no?read('dxn_team_members',{sponsor_member_no:'eq.'+no,source:'eq.excel_sync',select:'sponsor_member_no,personal_pv,join_date',limit:1000}):null,
 lookup('followup_list',token),
 ...['basic_training_lessons','professional_training_lessons'].map(t=>read(t,{active:'eq.true',select:'title'})),
 no?read('dxn_team_members',{member_no:'eq.'+no,source:'eq.excel_sync',select:'rank,personal_pv,personal_group_pv,total_group_pv,source_updated_at'}):[],
 ...['basic_training_progress','professional_training_progress'].map(t=>read(t,{user_id:'eq.'+id,select:'watch_completed,passed,best_score'})),
 lookup('advanced_financial_overview',token),
 memberId?lookup('get_training_data',token):null,
 memberId?read('ragwan_training_progress',{trainee_member_id:'eq.'+memberId,select:'step',status:'eq.completed'}):[]
 ];
 const [direct,follow,bc,pc,dxn,basic,professional,financial,recorded,steps]=await Promise.all(jobs.map(j=>Promise.resolve(j).catch(()=>null)));
 const training=[basic,professional,financial?.lessons?.filter(x=>x.active&&(x.watched||x.completed||x.best_score||x.passed))].map((rows,i)=>{
 const stats=rows?.length?summarize(rows):null;
 return stats&&{...stats,total:[bc?.length,pc?.length,financial?.lessons?.filter(x=>x.active).length][i]};
 });
 return {dxn:dxn?.[0]||null,direct:directStats(direct,no,dxn?.[0]?.source_updated_at),follow:followStats(follow,id),training,
 lessons:memberId&&recorded?.my_progress?new Set(recorded.my_progress.filter(x=>x.member_id===memberId&&x.completed).map(x=>x.lesson_id)).size:null,
 steps:memberId&&steps?new Set(steps.map(x=>x.step)).size:null};
}
async function measure(data,actor,leader,token,memberId){
 const own=data.source===actor;
 const metrics=own?await evidence(actor,token,memberId):null;
 const r=await fetch(sandbox.replace('compass_ten','compass_metrics'),{method:'POST',headers:{apikey:pk,'Content-Type':'application/json'},body:JSON.stringify({g:gate,actor,leader,assessment:data.summary.assessment_id,metrics}),signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('metrics');
 const value=await r.json();
 return value.asOf?value:{unavailable:true};
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(!gate||process.env.VERCEL_ENV!=='preview')return res.status(404).end();
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return res.status(405).end();
 try{
 const {token,code,op:requested,payload={}}=req.body;
 const daily=['complete','undo','daily'].includes(requested);
 const op=daily?'report':requested;
 if(daily&&requested!=='daily'&&payload.target)throw Error('auth');
 let actor,leader,label,memberId,demo=!!code,comparison;
 if(demo&&typeof code==='string'&&process.env.COMPASS_COMPARISON_1216){
 const snapshot=JSON.parse(process.env.COMPASS_COMPARISON_1216);
 if(Date.now()<Date.parse(snapshot.until)&&crypto.createHash('sha256').update(code).digest('hex')===snapshot.hash)comparison=snapshot.evidence;
 }
 if(demo){
 const sign=s=>crypto.createHmac('sha256',gate).update(s).digest('hex').slice(0,24);
 const role=comparison?'leader':['leader','member','qa'].find(s=>sign(s)===code);
 if(comparison&&(payload.target||!['start','report','tick'].includes(op)))throw Error('auth');
 if(!role)throw Error('auth');
 leader=role==='leader';
 actor='00000000-0000-4000-8000-00000000000'+(leader?1:role==='member'?2:3);
 label=leader?'قائد التجربة':role==='member'?'عضو التجربة':'فحص تقني';
 }else{
 if(typeof token!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token))throw Error('auth');
 const [s]=await lookup('training_get_session',token);
 if(!s?.user_id)throw Error('auth');
 actor=s.user_id;leader=s.role==='leader';memberId=s.member_id;
 label=leader?'القائد':'عضو';
 if(op==='start'||op==='report'){
 const boot=await lookup('bootstrap',token);
 label=boot.current_member?.name||boot.current_user?.display_name||label;
 }
 }
 const r=await fetch(sandbox,{method:'POST',headers:{apikey:pk,'Content-Type':'application/json'},body:JSON.stringify({g:gate,actor,leader,label,demo,op,payload}),signal:AbortSignal.timeout(15000)});
 if(!r.ok){
 const {message}=await r.json();
 return res.status(400).json({error:['locked','invalid','incomplete','denied'].includes(message)?message:'storage'});
 }
 const data=await r.json();
 if(comparison&&op==='start'){data.comparison=true;data.people=[];data.leader=false;}
 if(data?.summary){
 if(comparison)data.evidence=comparison;
 if(!demo)data.evidence=await measure(data,actor,leader,token,memberId).catch(()=>({unavailable:true}));
 delete data.source;
 data.model=analyze(data);delete data.scores;
 if(daily){
 const cmd=requested==='daily'?'read':requested;
 const pr=await fetch(sandbox.replace('compass_ten','compass_daily'),{method:'POST',headers:{apikey:pk,'Content-Type':'application/json'},body:JSON.stringify({g:gate,actor,leader,demo,private_view:!!comparison,aid:data.summary.assessment_id,seed:cmd==='read'&&!payload.target?makePlan(data):null,cmd,step_no:payload.day??null}),signal:AbortSignal.timeout(12000)});
 if(!pr.ok){const err=await pr.json();return res.status(409).json({error:err.message==='sequence'?'sequence':'storage'});}
 return res.status(200).json(await pr.json());
 }
 if(demo&&actor.endsWith('003')){
 // Non-identifying read-only health check for the QA fixture.
 data.check=await Promise.all([
 lookup('training_get_session',actor).then(x=>!x.length),
 read('dxn_team_members',{member_no:'eq.'+process.env.COMPASS_LEADER_ROOT,source:'eq.excel_sync',select:'personal_pv,personal_group_pv,total_group_pv'}).then(x=>x.length===1),
 ...['basic_training_progress','professional_training_progress','ragwan_training_progress'].map(t=>read(t,{limit:1,select:t==='ragwan_training_progress'?'step':'passed'}).then(Array.isArray))
 ].map(p=>p.catch(()=>false)));
 }
 }
 return res.status(200).json(data);
 }catch(e){return res.status(e.message==='auth'?401:503).json({error:e.message==='auth'?'auth':'connection'});}
};
