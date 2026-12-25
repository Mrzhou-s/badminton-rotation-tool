const R=require('./engine'),assert=require('node:assert/strict'),fs=require('node:fs');
const now=1_800_000_000_000,M=R.MIN,results=[],errors=[];
let checks=0,rounds=0,matches=0;
function test(name,fn){
  try{const v=fn();console.log('PASS',name,v||'');results.push([name,v||''])}
  catch(e){console.error('FAIL',name,e.message,e.stack.split('\n')[2]);errors.push([name,e.stack])}
}
const gen=(n,modes='d',m=0,seed=148)=>{
 const s=R.create('测试',R.defaults(),now);s.seed=seed;
 for(let i=0;i<n;i++)R.add(s,{name:i<26?String.fromCharCode(65+i):String(i),sex:m===0?'U':i<m?'M':'F'},now);
 s.cfg.courts=modes.split('').map(a=>R.court(a));
 return s
};
function block(s,n,mins=15,loadPlan=false){
 let at=now;
 const info=[];
 if(loadPlan){const r=R.forecast(s,n,now);assert.equal(r.error,'');s.plan=r.out}
 for(let r=0;r<n;r++){
   const x=s.plan[0];
   if(x?.pause)at+=s.cfg.mins*M;
   R.tick(s,at);let q=x?.games||R.draw(s,at);
   if(!q.length){
     at+=s.cfg.mins*M;R.tick(s,at);
     q=R.draw(s,at)
   }
   if(!q.length)break;
   const used=q.flatMap(R.ids);
   assert.equal(used.length,new Set(used).size,'同人多场');
   assert.equal(q.length,new Set(q.map(g=>g.c)).size,'重复占场');
   assert.equal(R.validate(s,q),'');
   const groups=R.buildGroups(s,q,at),members=Object.values(groups).flat();
   assert.equal(members.concat(used).length,new Set(members.concat(used)).size,'替补重叠');
   for(const id of used)assert.ok(!R.blocked(s,R.byId(s,id)),'使用受保护人员');
   assert.equal(R.begin(s,q,at),'');
   at+=mins*M;
   q.forEach(g=>R.finish(s,g.c,at));
   assert.ok(s.players.every(p=>p.peak<=s.cfg.max),'超连打上限');
   const counts=s.players.map(x=>x.games),peak=Math.max(...s.players.map(x=>x.peak));
   info.push({n:q.length,played:used.length,ins:q.filter(g=>g.insert).length,roster:q.flatMap(R.ids),groups,counts,diff:Math.max(...counts)-Math.min(...counts),peak});
   rounds++;matches+=q.length;checks+=used.length;
 }
 return info
}
test('4人双打与集体休息',()=>{
 const s=gen(4);let rows=block(s,3);
 assert.equal(Object.keys(R.relations(s).pairs).length,6);assert.match(R.loadAdvice(s),/集体/);
 assert.equal(R.draw(s,now+45*M).length,0);R.tick(s,now+50*M);assert.equal(R.draw(s,now+50*M).length,1);
 assert.equal(rows[2].peak,3);return '3轮6种搭档，满上限后5分钟解锁'
});
test('5人双双单循环',()=>{
 for(let seed=0;seed<50;seed++){
  const s=gen(5,'d',0,seed);
  const r=block(s,15,15,seed%2);
  assert.deepEqual(r.slice(0,3).map(x=>x.played),[4,4,2]);
  assert.ok(r[2].counts.every(x=>x===2));
  assert.ok(r.at(-1).counts.every(x=>x===10));
  assert.ok(s.players.every(p=>p.singles===2),JSON.stringify(s.players.map(x=>x.singles)))
 }
 return '50组种子，每组15轮均10场、2次单打'
});
test('6人9轮15对搭档',()=>{
 for(let seed=0;seed<250;seed++){
  const s=gen(6,'d',0,seed);
  const r=block(s,9,seed%2?15:0.0001,seed%3===0);
  assert.equal(r[8].peak,2);assert.equal(Object.keys(R.relations(s).pairs).length,15);
  assert.ok(r[8].counts.every(x=>x===6));assert.ok(s.players.every(p=>p.skips===3))
 }
 return '250 组均为每人上6休3、连打≤2'
});
test('7至9人单场双打',()=>{
 const count=[];
 for(let n=7;n<=9;n++){
  const s=gen(n);const r=block(s,36);
  assert.equal(r.length,36);assert.ok(r.every(x=>x.diff<=1));
  count.push([n,Math.min(...r.at(-1).counts),Math.max(...r.at(-1).counts),Object.keys(R.relations(s).pairs).length])
 }
 return JSON.stringify(count)
});
test('10人2场4轮',()=>{
 for(let seed=0;seed<100;seed++){
  const s=gen(10,'dd',0,seed),r=block(s,4,15,seed%2===0);
  assert.deepEqual(r.map(x=>x.played),[8,8,6,8]);assert.ok(r[3].counts.every(x=>x===3))
 }
 return '100 组，第3轮一片改单打，4轮人人打3场'
});
test('12人与18人均分双打',()=>{
 for(const n of [12,18]){
   const s=gen(n,'d'.repeat(n/6));const r=block(s,12);
   assert.ok(r.every(x=>x.diff<=1));assert.ok(r.at(-1).counts.every(x=>x===8))
 }
 return '12 轮每人8场'
});
test('7男3女，5男1女，4男6女，严格性别组合',()=>{
 for(const [m,f] of [[7,3],[5,1],[4,6]]){
  for(const codes of [['XX'],['XX','MM'],['MX'],['MM'],['FF'],['MF'],['FX'],['FF','XX']]){
   const s=gen(m+f,'d',m);s.cfg.courts[0].d=codes;
   const e=R.eligibility(s);
   if(m===5&&codes.join()==='XX,MM')assert.deepEqual(e.excluded.map(p=>p.id),[6]);
   const rows=block(s,9);
   for(const g of s.history){
     if(g.insert)continue;
     const code=R.sexCode(g.teams.map(t=>t.map(id=>R.byId(s,id))));
     assert.ok(codes.includes(code))
   }
   if(m===5&&codes.join()==='MX')assert.ok(rows.length&&s.players[5].games>0);
  }
 }
 const u=gen(6);u.cfg.courts[0].d=['MM'];assert.equal(R.draw(u,now).length,0);
 return '24种比例和规则组合，另测未填性别'
});
test('4至20人单打及跨组',()=>{
 for(let n=4;n<=20;n++){
   const k=Math.min(6,Math.floor(n/3));
   const s=gen(n,'s'.repeat(k)),r=block(s,18);
   assert.equal(r.length,18);assert.ok(r.every(x=>x.diff<=1),`${n}人单打`);assert.ok(s.players.every(p=>p.games>0));
   assert.ok(r.every(x=>x.n===k&&Object.values(x.groups).every(g=>g.length===1||g.length===2)));
   if(k>1)assert.ok(s.players.some(p=>new Set(s.history.filter(g=>R.ids(g).includes(p.id)).map(g=>g.c)).size>1))
 }
 const s=gen(4,'s');block(s,6);assert.equal(Object.keys(R.relations(s).opps).length,6);
 return '1至6片场，17种人数，4人6轮全交手'
});
test('男女混单和混合场地',()=>{
 const s=gen(15,'dds',10);s.cfg.courts[0].d=['MM'];s.cfg.courts[1].d=['XX'];s.cfg.courts[2].s='X';
 s.players[0].play='s';s.players[7].play='d';const r=block(s,18);
 assert.ok(r.every(x=>x.n===3));assert.equal(s.players[0].games,s.players[0].singles);assert.equal(s.players[7].singles,0);
 assert.ok(s.players.every(p=>p.games>0));
 const constrained=gen(14,'dds',9);constrained.cfg.courts=R.copy(s.cfg.courts);
 constrained.players[0].play='s';constrained.players[7].play='d';
 assert.match(R.constraints(constrained),/至少需 10 名/);
 const z=block(constrained,18);assert.ok(z.some(x=>x.n<3)&&z.every(x=>x.peak<=3));
 return '10男5女连续18轮开满。9男5女给出缺员提醒并保护休息'
});
test('20人6片场上限',()=>{
 const s=gen(20,'dddddd');assert.match(R.loadAdvice(s),/24/);assert.equal(R.draw(s,now).length,5);
 const a=gen(20,'aaaaaa');const r=block(a,15);assert.ok(r.every(x=>x.n===6));assert.ok(r.every(x=>x.diff<=1));
 return '6双打明确需24人，自动模式15轮'+r.at(-1).counts.join('/')
});
test('迟到、提前离场与恢复',()=>{
 const s=gen(7);block(s,7);const at=now+105*M;
 const x=R.add(s,{name:'迟到者'},at);assert.equal(x.credit,4);R.hold(s,s.players[0],'away',at);
 const g=R.draw(s,at);assert.ok(!g.flatMap(R.ids).includes(1));
 R.hold(s,s.players[0],'resume',at+M);R.hold(s,s.players[1],'gone',at+M);assert.ok(!R.draw(s,at+M).flatMap(R.ids).includes(2));
 return '以加入时在场球员进度为基准'
});
test('单场独立计时和重复占场拦截',()=>{
 const s=gen(12,'dds');s.cfg.mode='free';s.cfg.fair='time';
 const all=R.draw(s,now);assert.equal(all.length,3);R.begin(s,all,now);R.finish(s,0,now+8*M);
 assert.equal(R.live(s).length,2);
 assert.ok(R.check(s,{c:0,teams:all[1].teams}).includes('另一场'));
 const next=R.draw(s,now+8*M);assert.equal(R.validate(s,next),'');R.begin(s,next,now+8*M);
 R.finish(s,1,now+11*M);R.finish(s,2,now+14*M);R.finish(s,0,now+17*M);
 assert.equal(s.players.reduce((sum,p)=>sum+p.ms,0),(8*4+11*4+14*2+9*4)*M);
 return '8 / 11 / 14 / 9 分钟无重叠'
});
test('按时间优先与实力匹配',()=>{
 const s=gen(6);s.players.forEach((p,i)=>{p.games=i>=4?0:1;p.ms=i>=4?28*M:5*M});
 s.cfg.fair='time';assert.deepEqual(R.draw(s,now).flatMap(R.ids).sort(),[1,2,3,4]);
 s.cfg.fair='games';assert.ok(R.draw(s,now).flatMap(R.ids).includes(6));
 const a=gen(4);[1,3,7,9].forEach((x,i)=>a.players[i].skill=x);
 a.cfg.pref='skill';a.cfg.balance=95;
 const g=R.draw(a,now)[0];assert.ok(g.teams.every(t=>R.byId(a,t[0]).skill+R.byId(a,t[1]).skill===10));
 a.cfg.pref='random';block(a,3);return '按时长选短时球员，实力相加 10 对 10'
});
test('固定、禁止、优先搭档和意愿',()=>{
 const s=gen(6);s.rules={'1-2':'fix','3-4':'ban','3-5':'wish'};block(s,12);
 const pairs=R.relations(s).pairs;assert.ok(pairs['1-2']>0);assert.ok(!pairs['3-4']);
 for(const g of s.history)for(const t of g.teams)if(t.length===2&&t.includes(1))assert.ok(t.includes(2));
 const m=gen(5);m.players.forEach(p=>p.insert=false);block(m,6);assert.ok(!m.history.some(g=>g.insert));
 const u=gen(4);u.rules['1-3']='wish';assert.ok(R.draw(u,now)[0].teams.some(t=>t.includes(1)&&t.includes(3)));
 return '硬约束无违规，优先搭档在条件相同时命中'
});
test('三种休息方式、跨场连打保护',()=>{
 for(const m of ['queue','clock','skip']){
  const s=gen(8,'dd');s.cfg.rest=m;s.cfg.max=1;s.cfg.mode='free';
  const a=R.draw(s,now,{only:[0]});R.begin(s,a,now);R.finish(s,0,now+M);
  const p=R.byId(s,R.ids(a[0])[0]);assert.equal(p.streak,1);
  assert.ok(!R.draw(s,now+M,{only:[1]}).flatMap(R.ids).includes(p.id));
  if(m==='skip'){
    R.tick(s,now+10*M);assert.ok(p.hold);
    const b=R.draw(s,now+10*M,{only:[0]});R.begin(s,b,now+10*M);R.finish(s,0,now+12*M);assert.equal(p.hold,null)
  }else{
    R.tick(s,now+5*M);assert.equal(p.streak,1);R.tick(s,now+6*M);assert.equal(p.streak,0)
  }
 }
 return '原场歇一局、定时5分钟、候场'
});
test('原场轮空无解时允许完整集体短休',()=>{
 const s=gen(4);s.cfg.rest='skip';const f=R.forecast(s,9,now);
 assert.equal(f.out.length,9);assert.ok(f.out[3].pause&&f.out[6].pause);
 block(s,3);s.clock=now+50*M;R.tick(s,s.clock);
 assert.equal(R.draw(s,now+50*M).length,1);
 R.hold(s,s.players[0],'skip',now+50*M);s.clock=now+55*M;R.tick(s,s.clock);
 assert.ok(s.players[0].hold);
 return '仅解除自动轮休保护，保留主动休息'
});
test('锁定重排与刷新增量',()=>{
 const s=gen(6);const a=R.forecast(s,9,now);a.out[2].locked=true;
 const b=R.forecast(s,9,now,a.out,3);assert.ok(!b.error,b.error);assert.deepEqual(a.out[2].games,b.out[2].games);
 const g=b.out[0].games;R.begin(s,g,now);s.running[0].score=[21,16];
 const restored=JSON.parse(JSON.stringify(s));R.finish(restored,0,now+10*M);
 const rel=R.relations(restored);assert.equal(rel.wld[g[0].teams[0][0]][0],1);
 return '保留锁定对阵、比分和计时'
});
console.log({tests:results.length,errors:errors.length,rounds,matches,checks});
fs.writeFileSync('simulation.json',JSON.stringify({results,errors,rounds,matches,checks},null,2));
if(errors.length)process.exitCode=1
