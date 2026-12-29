'use strict';
// Unit-level contract for the host. No external accounts, rooms, or networking.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const R=require('./engine');
const s=R.create('日常轮转');
for(let i=0;i<6;i++)R.add(s,{name:'球友'+(i+1)});
const draft=R.draw(s);
assert.equal(R.begin(s,draft),'');
const env={R,s,draft:[],live:R.live,copy:R.copy,people:R.people,ids:R.ids,name:id=>R.byId(s,id).name,
  reversibleFinish:()=>0,afterSchedule:()=>false,planIssue:'',extra:false,changed:false,eligible:{},
  dlg:{open:false},page:'live',change:fn=>fn()};
const logic=vm.runInNewContext(['./operations','./collaboration'].map(n=>fs.readFileSync(require.resolve(n),'utf8')).join('\n')+'\nCoPlay',env);
const grants={
  view:[],
  score:['score'],
  play:['score','finish','start','swap','restore','fixtureStart','complete'],
  manage:['score','finish','start','swap','restore','fixtureStart','complete','settings','generate','repair','slot']
};
let checks=0;
for(const [role,actions] of Object.entries(grants)){
  for(const op of [...grants.manage,'clear','deleteP','roomGrant','roomStop','roomMode','roomReset','roomRenew','roomPause','roomResume','endActivity','resumeActivity','extra','backup','undo','delCurrent','signup','players','remove','status','rules','section']){
    assert.equal(logic.can(role,op),actions.includes(op),role+' / '+op);
    checks++;
  }
}
const room={activity:s.id,until:Date.now()+60000,permission:'score',grant:R.uid(),status:'online'};
const before=logic.description(room);
assert.ok(!before.config);
const g=s.running[0];
const edit={c:0,past:false,start:g.start,serial:g.serial,before:null,score:[13,12],grant:room.grant};
const attempt=(action,patch={})=>logic.execute(room,action,{...edit,...patch});
assert.throws(()=>attempt('finish'),/权限/);
assert.throws(()=>attempt('settings'),/权限/);
assert.throws(()=>attempt('score',{score:[12,1000]}),/比分/);
assert.equal(attempt('score').ok,true);
assert.throws(()=>attempt('score',{score:[13,14]}),/已被更新/);
room.permission='view';room.grant=R.uid();
assert.throws(()=>attempt('score',{before:[13,12]}),/权限/);
room.permission='play';room.grant=R.uid();
assert.throws(()=>attempt('score',{before:[13,12]}),/权限/);
assert.throws(()=>attempt('finish',{grant:room.grant,before:[13,12],serial:g.serial+1}),/切换/);
assert.equal(attempt('finish',{grant:room.grant,before:[13,12],score:[21,13]}).ok,true);
assert.throws(()=>attempt('finish',{grant:room.grant,before:[13,12],score:[21,13]}),/切换/);
assert.equal(s.history.length,1);
assert.deepEqual(s.history[0].score,[21,13]);
assert.equal(s.round,2);
assert.equal(R.people(s).reduce((n,p)=>n+p.games,0),4);
console.log('PASS',checks,'项角色和操作组合、撤权重开、比分范围、冲突保护、重复完赛只记一次');
