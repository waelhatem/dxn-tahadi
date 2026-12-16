const crypto=require('node:crypto');
const gate=process.env.COMPASS_STAGING_GATE;
const pk='sb_publishable_TyD232a_tgzoFJJecrRO8w_x8tfRc82';
const sandbox='https://xmzbibwfetbepzuxeffs.supabase.co/rest/v1/rpc/compass_preview';
const dbKey=(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY||'').trim();
async function read(table,params){
 if(!dbKey)throw Error('config');
 const headers={apikey:dbKey};
 if(dbKey.startsWith('eyJ'))headers.Authorization='Bearer '+dbKey;
 const r=await fetch('https://ryqpstkzppaifpvhezzn.supabase.co/rest/v1/'+table+'?'+new URLSearchParams(params),{method:'GET',headers,signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('read');
 return r.json();
}
async function user(id){
 const [u]=await read('app_users',{id:'eq.'+id,active:'eq.true',select:'id,role,member_id,team_root_member_no,display_name'});
 if(!u)throw Error('auth');
 const [m]=u.member_id?await read('members',{id:'eq.'+u.member_id,select:'member_no,name'}):[];
 return {...u,no:m?.member_no||u.team_root_member_no,label:m?.name||u.display_name||u.team_root_member_no||'عضو'};
}
async function evidence(id){
 const u=await user(id);
 const [dxn,...training]=await Promise.all([
 u.no?read('dxn_team_members',{member_no:'eq.'+u.no,source:'eq.excel_sync',select:'rank,personal_pv,personal_group_pv,total_group_pv,source_updated_at'}):[],
 ...['basic_training_progress','professional_training_progress','advanced_financial_progress'].map(async t=>{
 const rows=await read(t,{user_id:'eq.'+id,select:'watch_completed,passed,best_score'});
 const scores=rows.filter(x=>x.passed||x.best_score>0);
 return rows.length?{watched:rows.filter(x=>x.watch_completed).length,passed:rows.filter(x=>x.passed).length,mean:scores.length?Math.round(scores.reduce((n,x)=>n+Number(x.best_score),0)/scores.length):null}:null;
 }),
 u.member_id?read('training_progress',{member_id:'eq.'+u.member_id,select:'lesson_id',completed:'eq.true'}):[],
 u.member_id?read('ragwan_training_progress',{trainee_member_id:'eq.'+u.member_id,select:'step',status:'eq.completed'}):[]
 ]);
 return {dxn:dxn[0]||null,training:training.slice(0,3),lessons:new Set(training[3].map(x=>x.lesson_id)).size,steps:new Set(training[4].map(x=>x.step)).size};
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');
 if(!gate||process.env.VERCEL_ENV!=='preview')return res.status(404).end();
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return res.status(405).end();
 try{
 const {token,code,op,payload={}}=req.body;
 let actor,leader,label,demo=!!code;
 if(demo){
 const sign=s=>crypto.createHmac('sha256',gate).update(s).digest('hex').slice(0,24);
 const role=['leader','member','qa'].find(s=>sign(s)===code);
 if(!role)throw Error('auth');
 leader=role==='leader';
 actor='00000000-0000-4000-8000-00000000000'+(leader?1:role==='member'?2:3);
 label=leader?'قائد التجربة':role==='member'?'عضو التجربة':'فحص تقني';
 }else{
 if(typeof token!=='string'||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(token))throw Error('auth');
 const [s]=await read('sessions',{token:'eq.'+token,expires_at:'gt.'+new Date().toISOString(),select:'user_id'});
 if(!s)throw Error('auth');
 actor=s.user_id;
 const u=await user(actor); leader=u.role==='leader';label=u.label;
 }
 const r=await fetch(sandbox,{method:'POST',headers:{apikey:pk,'Content-Type':'application/json'},body:JSON.stringify({g:gate,actor,leader,label,demo,op,payload}),signal:AbortSignal.timeout(15000)});
 if(!r.ok){
 const {message}=await r.json();
 return res.status(400).json({error:['locked','invalid','incomplete','denied'].includes(message)?message:'storage'});
 }
 const data=await r.json();
 if(data?.summary){
 const id=data.source;delete data.source;
 if(!demo)data.evidence=await evidence(id).catch(()=>({unavailable:true}));
 }
 return res.status(200).json(data);
 }catch(e){return res.status(e.message==='auth'?401:503).json({error:e.message==='auth'?'auth':'connection'});}
};
