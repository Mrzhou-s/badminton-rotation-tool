'use strict';
const assert=require('node:assert/strict');
const R=require('./engine'),S=require('./schedule'),F=R.Fixtures;
const time=1800000000000,dt=900000;
const base='AE-CD BE-DF AC-BF BD-CE AD-EF AF-BC CE-DF AE-BD AB-CF AD-BE CD-EF';
const original='AE-BD B-C AD-CE BE-CD A-B AD-CE BE-CD';
function event(seed=0,gap=false,old=false,E=R){
  let t=time;
  const s=E.create('朋友局',E.defaults(),t);s.seed=seed;
  Object.assign(s.cfg,{pref:'social',openStart:false,weights:[50,50,0,0],courts:[{...E.court(),d:['MM','XX'],s:'M'}]});
  const order=Array.from('ABCDEF'),names={};
  for(let i=order.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[order[i],order[j]]=[order[j],order[i]]}
  for(const name of order){const f='DE'.includes(name);names[name]=E.add(s,{name,sex:f?'F':'M',play:f?'d':'a',insert:!f},t)}
  const list=(base+(old?' '+original:'')).split(' ');
  for(const [i,g] of list.entries()){
    if(gap&&i===10)t+=360000;
    const teams=g.split('-').map(row=>[...row].map(ch=>names[ch].id));
    assert.equal(E.begin(s,[{c:0,teams,insert:teams[0].length===1}],t),'');
    E.finish(s,0,t+=dt,null);
    if(i===10)E.hold(s,names.F,'gone',t);
  }
  return {s,t,names}
}
function episode(seed,gap,preview,E=R){
  let {s,t,names}=event(seed,gap,false,E);
  const rows=preview?E.forecast(s,7,t).out:null;
  if(rows)assert.equal(rows.length,7);
  const pool=Array.from('ABCDE',x=>names[x]),sig=new Set();
  let peak=0,thirds=0,stops=0;
  for(let i=0;i<7;i++){
    E.tick(s,t);
    const games=preview?rows[i].games:E.draw(s,t);
    assert.equal(games.length,1);
    assert.equal(E.begin(s,games,t),'');E.finish(s,0,t+=dt,null);
    const delta=new Set(pool.map(p=>p.games));
    if((i===2||i===5)&&delta.size===1)stops++;
    sig.add(E.Match.sig(games[0].teams));
    peak=Math.max(peak,...pool.map(p=>p.streak));
    thirds+=pool.filter(p=>p.streak===3).length;
  }
  const rel=E.relations(s),keys=pool.slice(0,3).flatMap(p=>pool.slice(3).map(q=>E.key(p.id,q.id)));
  const tally=pool.map(p=>p.games).sort((a,b)=>a-b),singles=pool.slice(0,3).map(p=>p.singles);
  return {tally,singles,swaps:new Set(s.history.slice(-7).filter(g=>g.insert).map(g=>E.Match.sig(g.teams))).size,
    spread:[...keys.map(k=>rel.pairs[k]||0),...keys.map(k=>rel.opps[k]||0)],n:sig.size,peak,thirds,stops,retired:names.F.games}
}
function flexible(){
  const s=R.create('跳打',R.defaults(),time);
  s.cfg.openStart=true;s.cfg.courts=[R.court(),R.court()];s.cfg.pref='social';
  for(let i=0;i<16;i++)R.add(s,{name:'P'+i},time);
  F.install(s,R.forecast(s,12,time).out);
  const fixtures=new Set(s.plan.flatMap(r=>r.games).map(g=>g.fid));assert.equal(fixtures.size,24);
  const ref=g=>({refs:[F.token(g)],policy:'keep'}),start=s.plan[9].games[0];
  S.start(s,ref(start),time);
  assert.ok(s.plan.slice(0,9).every(r=>r.games.every(g=>g.deferred)));
  assert.equal(s.running[0].rnd,10);assert.equal(s.plan[9].games.length,1);
  assert.throws(()=>S.start(s,ref(start),time));
  const other=s.plan.filter(r=>r.round!==10).flatMap(r=>r.games).find(g=>!R.validate(s,[g]));
  assert.ok(other);S.start(s,ref(other),time);
  assert.equal(R.live(s).length,2);assert.equal(R.occupied(s).size,8);
  R.finish(s,1,time+60000,[21,19]);R.finish(s,0,time+dt,[12,21]);
  let t=time+dt+360000;
  const first=s.plan[0].games[0];
  S.start(s,{...ref(first),record:true,manualMs:660000,score:{winner:1}},t);
  assert.equal(F.ms(s.history.at(-1)),660000);
  const saved=JSON.stringify(s.history);
  while(s.plan.length){
    const r=s.plan[s.plan.length-1];
    S.start(s,{refs:r.games.map(F.token),policy:'keep',whole:true},t+=360000);
    for(const g of R.live(s))R.finish(s,g.c,t+dt);
    t+=dt
  }
  assert.equal(s.history.length,24);assert.equal(new Set(s.history.map(g=>g.fid)).size,24);
  assert.deepEqual(new Set(s.history.map(g=>g.fid)),fixtures);
  assert.equal(s.history.at(-1).finalPlan,true);
  assert.equal(JSON.stringify(s.history.slice(0,3)),saved);
  assert.equal(s.players.reduce((n,p)=>n+p.games,0),96)
}
function regression(){
  const create=(n,courts=['d'])=>{
    const s=R.create('保护赛程',R.defaults(),time);s.seed=209;
    Object.assign(s.cfg,{openStart:true,pref:'social',courts:courts.map(R.court)});
    for(let i=0;i<n;i++)R.add(s,{name:'P'+i},time);
    F.install(s,R.forecast(s,12,time).out);
    return s
  };
  const s=create(6),before=R.copy(s.plan);
  s.plan[9].locked=true;
  let t=time;
  for(const round of [1,10,2]){
    const g=s.plan.find(r=>r.round===round).games[0];
    S.start(s,{refs:[F.token(g)],policy:'keep',remember:true},t);
    R.finish(s,0,t+=dt,[21,19]);t+=300000;
    assert.equal(s.history.at(-1).rnd,round);
    assert.equal(s.history.at(-1).fid,before[round-1].games[0].fid)
  }
  assert.equal(s.jumpChoice,'keep');
  assert(s.plan.slice(0,7).every(r=>r.games[0].deferred));
  assert.deepEqual(s.plan.map(r=>r.games[0].teams),before.filter(r=>![1,10,2].includes(r.round)).map(r=>r.games[0].teams));
  assert.deepEqual(s.history.map(g=>g.serial),[1,2,3]);
  s.cfg.openStart=false;
  while(s.plan.length){
    const r=s.plan[0];assert.equal(s.round,r.round);assert.equal(R.begin(s,r.games,t),'');
    R.finish(s,0,t+=dt);t+=300000
  }
  assert.equal(s.round,13);assert.equal(s.jumpChoice,'keep');
  assert.equal(new Set(s.history.map(g=>g.fid)).size,12);
  const p=create(14,['d','d']);
  p.plan[1].games.pop();p.plan[4].games[0].locked=true;p.plan[6].games[1].manual=true;
  const backup=R.copy(p.plan),ref=p.plan[5].games[0],id=R.ids(ref).find(k=>!R.ids(p.plan[4].games[0]).concat(R.ids(p.plan[6].games[1])).includes(k));
  assert.ok(id);R.hold(p,R.byId(p,id),'gone',time);
  const impact=S.impact(p);assert(impact.size);
  for(const choice of ['affected','all']){
    const fix=S.repair(p,choice,time);assert.equal(fix.error,'');
    assert.deepEqual(fix.out.flatMap(r=>r.games.map(g=>g.fid)),backup.flatMap(r=>r.games.map(g=>g.fid)));
    for(const r of fix.out)for(const g of r.games){
      const old=F.locate(p,g.fid);
      if(F.protectedGame(old.r,old.g)||choice==='affected'&&!impact.has(g.fid))assert(F.same(g,old.g));
      assert(!R.ids(g).includes(id))
    }
  }
  p.plan[5].locked=true;
  const original=JSON.stringify(p.plan);
  assert(S.repair(p,'all',time).error);assert.equal(JSON.stringify(p.plan),original);
  const q=create(10,['s']);F.install(q,R.forecast(q,45,time).out);
  q.plan[30].games[0].manual=true;const lock=R.copy(q.plan[30].games[0]);
  S.start(q,{refs:[F.token(q.plan[9].games[0])],policy:'optimize'},time);
  R.finish(q,0,time+dt);
  const adjusted=S.repair(q,'all',time+dt);assert.equal(adjusted.error,'');F.install(q,adjusted.out);
  assert.deepEqual(F.locate(q,lock.fid).g,lock);
  assert.equal(new Set(q.history.concat(q.plan.flatMap(r=>r.games)).map(g=>R.Match.sig(g.teams))).size,45);
  for(const n of [4,5,6,9,10,20,40]){
    const event=create(n,['s']),count=n*(n-1)/2;
    F.install(event,R.forecast(event,count,time).out);
    for(const row of event.plan)if(row.round%5===0)row.locked=true;
    const next=R.forecast(event,count,time,event.plan,2);
    assert.equal(next.error,'');
    assert.equal(new Set(next.out.map(r=>R.Match.sig(r.games[0].teams))).size,count);
    for(const [i,r] of event.plan.entries())if(r.locked)assert.deepEqual(next.out[i].games[0],r.games[0])
  }
  for(const max of [3,4]){
    const pair=create(10,['d','d']);pair.cfg.max=max;
    const plan=R.forecast(pair,4,time);
    assert.equal(plan.error,'');
    const check=S.inspect(pair,plan.out);assert.equal(check.singles,1);assert.equal(check.doubles,7);
    assert.equal(check.peak,3);assert.ok(check.counts.every(n=>n===3))
  }
  const v=create(10,['d','d']),u=v.players[0];
  u.last=1;u.streak=2;R.hold(v,u,'skip',time);
  const cfg=R.copy(v.cfg);cfg.courts[1].mode='off';
  const closed=S.displaced(S.resting(v),cfg);assert.equal(closed.length,1);
  assert.throws(()=>S.moveRest(v,cfg));assert.throws(()=>S.moveRest(v,cfg,{before:closed,to:1}));
  S.moveRest(v,cfg,{before:closed,to:0});assert.equal(u.hold.c,0);assert.equal(u.streak,2);
  R.hold(v,u,'skip',time);S.moveRest(v,cfg,{before:closed,to:'clock'},time);
  R.tick(v,time+299999);assert.equal(u.streak,2);R.tick(v,time+300000);assert.equal(u.streak,0);
  const a=create(6);a.cfg.fair='time';const g=a.plan[0].games[0];
  S.start(a,{refs:[F.token(g)],record:true,score:null},time);
  const y=a.history[0],person=R.byId(a,R.ids(y)[0]);
  assert.equal(person.ms,0);assert.equal(person.estimatedMs,dt);
  F.setTime(a,y,500000);assert.equal(person.ms,500000);assert.equal(person.estimatedMs,0);
  F.setTime(a,y,null);assert.equal(person.ms,0);assert.equal(person.estimatedMs,dt);
  console.log('PASS #1→#10→#2, sparse sync recovery, protected local/global repair, singles reordering, rest transfer, untimed fairness')
}
function main(){
  flexible();regression();
  let {s,t}=event(7,true,true);const result=S.summary(s,t);
  assert.equal(result.base.gap,2);assert.equal(result.choices.at(-1).stats.gap,0);
  assert.equal(result.choices.at(-1).rows.length,2);
  let count=0;
  for(const preview of [false,true])for(const gap of [false,true])for(let i=0;i<50;i++){
    const r=episode(i,gap,preview),context=JSON.stringify({i,gap,preview,r});
    assert.deepEqual(r.tally,[11,12,12,12,12],context);assert.equal(r.retired,7);
    assert.deepEqual(r.singles,[2,2,2],context);assert.equal(r.swaps,3,context);
    assert.ok(r.spread.every(n=>n===3||n===4),context);assert.equal(r.n,7,context);
    assert.equal(r.stops,2,context);assert.equal(r.peak,2,context);count++
  }
  console.log('PASS',count,'five-player restarts, two perfect stopping points, 24 out-of-order games, end suggestions')
}
if(require.main===module)main();
module.exports={episode,event}
