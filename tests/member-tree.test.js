'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(path.join(__dirname,'../api/rpc.js'),'utf8');
const leader='820469486', first='100000001', second='100000002', target='000000003';
function row(member_no,sponsor_member_no,member_name='عضو'){
  return {member_no,sponsor_member_no,member_name,rank:'SA',personal_pv:123};
}
const records=[
  row(target,second),row(leader,'999999999','WAEL'),row(first,leader),row(second,first),
  row('200000000',leader,'خط آخر'),row('999999999',null,'خارج الفريق')
];

// Exercise the actual HTTP handler with an isolated, in-memory registry.
function fixture({role='member',own=first,root=leader,rows=records}={}){
  const scope=vm.createContext({module:{exports:{}},require:()=>({}),URL,
    process:{env:{SUPABASE_SECRET_KEY:'test-only'}},console:{error(){}}});
  vm.runInContext(source,scope);
  scope.supabaseRpcRequest=async(fn,args)=>{
    if(fn==='team_member_search'){
      if(args.p_token!=='test')return {ok:false,data:{message:'invalid session'}};
      assert.equal(args.p_root_member_no,null);
      const rootNo=role==='leader'?root:own;
      const targetRow=rows.find(m=>m.member_no===args.p_member_no);
      let cursor=targetRow,depth=0;const seen=new Set();
      while(cursor&&!seen.has(cursor.member_no)){
        if(cursor.member_no===rootNo)return {ok:true,data:{found:true,in_team:true,member:{...targetRow,depth_from_target:depth},depth_from_target:depth}};
        seen.add(cursor.member_no);cursor=rows.find(m=>m.member_no===cursor.sponsor_member_no);depth++;
      }
      return {ok:true,data:{found:!!targetRow,in_team:false,member:null}};
    }
    assert.equal(fn,'bootstrap');
    if(args.p_token!=='test') return {ok:false};
    return {ok:true,data:{
      role,user_id:'session-user',current_member:role==='member'?{member_no:own}:null,
      // Leaderboard order must not determine the root of either account.
      members:[{member_no:second}]
    }};
  };
  scope.supabaseRestRequest=async url=>{
    if(url.startsWith('/rest/v1/app_users?')){
      assert.match(url,/active=eq\.true&id=eq\.session-user/);
      return {ok:true,data:[{role,team_root_member_no:root}]};
    }
    assert.match(url,/^\/rest\/v1\/dxn_team_members\?/);
    const params=new URL(url,'https://test.invalid').searchParams;
    const after=(params.get('member_no')||'').slice(3);
    return {ok:true,data:rows.filter(m=>m.member_no>after)
      .sort((a,b)=>a.member_no.localeCompare(b.member_no)).slice(0,Number(params.get('limit')))};
  };
  return async (number,args={},fn='team_member_tree')=>{
    const res={headers:{},setHeader(key,value){this.headers[key]=value;},
      status(status){this.code=status;return this;},json(body){this.body=JSON.parse(JSON.stringify(body));}};
    await scope.module.exports({method:'POST',body:{fn,args:{p_token:'test',p_member_no:number,...args}}},res);
    return res;
  };
}

test('leader sees the exact selected chain up to Wael, irrespective of leaderboard order',async()=>{
  const call=fixture({role:'leader'});
  const result=await call(target,{p_root_member_no:second});
  assert.equal(result.code,200);
  assert.match(result.headers['Cache-Control'],/no-store/);
  assert.deepEqual(result.body.path.map(m=>m.member_no),[target,second,first,leader]);
  assert.equal(result.body.path.at(-1).member_name,'وائل حاتم');
  assert.equal(result.body.ends_at_leader,true);
  for(const m of result.body.path) assert.deepEqual(Object.keys(m).sort(),['member_name','member_no','rank']);
});

test('member path stops at the signed-in member even when another root or role is supplied',async()=>{
  const call=fixture();
  const args={p_root_member_no:leader,role:'leader'};
  const result=await call(target,args);
  assert.deepEqual(result.body.path.map(m=>m.member_no),[target,second,first]);
  assert.equal(result.body.ends_at_leader,false);
  for(const no of [leader,'200000000','999999999','555555555']){
    const r=await call(no,args);
    assert.deepEqual(r.body,{path:[],reason:'unavailable'});
  }
});

test('self appears once, and a direct sponsor is never duplicated',async()=>{
  for(const [call,own,child] of [[fixture(),first,second],[fixture({role:'leader'}),leader,first]]){
    assert.deepEqual((await call(own)).body.path.map(m=>m.member_no),[own]);
    assert.deepEqual((await call(child)).body.path.map(m=>m.member_no),[child,own]);
  }
});

test('cyclic, self-sponsored and missing links disclose no partial path',async()=>{
  for(const sponsor of [target,second,'555555555','']){
    const rows=[row(leader,null),row(target,second),row(second,sponsor)];
    assert.deepEqual((await fixture({role:'leader',rows})(target)).body,{path:[],reason:'disconnected'});
    assert.deepEqual((await fixture({rows})(target)).body,{path:[],reason:'unavailable'});
  }
});

test('incorrect numbers, expired sessions and unrecognized roles are rejected',async()=>{
  const call=fixture();
  for(const no of ['',undefined,'12345678','1234567890','abcdefghi']){
    assert.equal((await call(no)).code,400);
  }
  for(const p_token of ['','invalid']) assert.equal((await call(target,{p_token})).code,400);
  assert.equal((await fixture({role:'visitor'})(target)).code,400);
});

test('a registry larger than a page can connect the last row to the first',async()=>{
  const rows=Array.from({length:1006},(_,i)=>row(String(300000000+i),first)).concat(records);
  const result=await fixture({role:'leader',rows})('300001005');
  assert.deepEqual(result.body.path.map(m=>m.member_no),['300001005',first,leader]);
});

test('the loaded team and the existing search use the same signed-in scope',async()=>{
  const call=fixture({role:'leader'});
  const team=await call(null,{p_mode:'downline'},'get_dxn_team_intelligence');
  assert.equal(team.body.root_member_no,leader);
  assert.equal(team.body.count,4);
  const found=await call(target,{},'team_member_search');
  assert.equal(found.body.depth_from_target,3);
  assert.equal(found.body.member.personal_pv,123);
  const denied=await fixture()(target,{p_root_member_no:leader},'team_member_search');
  assert.equal(denied.code,200);
  assert.equal(denied.body.depth_from_target,2);
  const outside=await fixture()(leader,{p_root_member_no:leader},'team_member_search');
  assert.equal(outside.body.in_team,false);
  assert.equal((await call(leader,{},'team_member_search')).body.depth_from_target,0);
});

test('the team tab opens a dedicated dialog independent of the normal search field',()=>{
  const app=fs.readFileSync(path.join(__dirname,'../app/index.html'),'utf8');
  assert.match(app,/src="\.\/member-tree\.js/);
  assert.match(app,/href="\.\/member-tree\.css/);
  assert.match(app,/id="teamTreeButton"[^>]*>.*شجرة العضو/);
  assert.match(app,/window\.openTeamMemberTree\(panel,rpc,sessionToken\)/);
  const ui=fs.readFileSync(path.join(__dirname,'../app/member-tree.js'),'utf8');
  new vm.Script(ui);
  assert.doesNotMatch(ui,/teamSearchInput|teamSearchResult|p_root_member_no/);
});
