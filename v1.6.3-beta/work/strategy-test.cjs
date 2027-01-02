'use strict';
// Exercise the real action boundaries: a forecast, a preview while playing,
// results arriving in reverse order, protection, roster and score changes.
const assert=require('node:assert/strict');
const R=require('./engine'),F=R.Fixtures,Rolling=require('./rolling');
const t0=1800000000000,M=R.MIN;
function activity(n,k,pref='social',seed=799){
  const s=R.create('策略回归',R.defaults(),t0);
  s.seed=seed;s.cfg.courts=Array.from({length:k},()=>R.court());s.cfg.pref=pref;
  for(let i=1;i<=n;i++)R.add(s,{name:'P'+i,sex:i%2?'M':'F',skill:2+(i%4)*.5},t0);
  return s
}
const key=games=>games.map(g=>[g.c,!!g.insert,R.Match.sig(g.teams),!!g.exchange]);
const next=(s,t)=>{const {t:p,when}=R.project(s,t);return R.draw(p,when)};
function playPair(s,t,games) {
  if(games.some(g=>g.insert))s.insertPolicy='auto';
  assert.equal(R.begin(s,games,t),'');
  const before=next(s,t);
  const b=games[1],a=games[0];
  assert(R.finish(s,b.c,t+14*M,[18,21]));
  const inFlight=next(s,t+14*M);
  assert.deepEqual(key(inFlight),key(before));
  assert(R.finish(s,a.c,t+15*M,[21,8]));
  return inFlight
}
for(const seed of [2,53,799,184225]){
  const s=activity(9,2,'social',seed);
  const plan=R.forecast(s,24,t0);
  assert.equal(plan.error,'');
  const before=JSON.stringify(s);
  const dummy=R.draw(s,t0);
  dummy[0].teams[0].pop();
  assert.equal(JSON.stringify(s),before);
  let previous;
  for(const [i,row] of plan.out.entries()){
    const t=t0+i*15*M;R.tick(s,t);
    const games=R.draw(s,t);
    assert.deepEqual(key(games),key(row.games));
    if(previous)assert.deepEqual(key(games),key(previous));
    assert.equal(R.validate(s,games),'');
    previous=playPair(s,t,games)
  }
  assert.equal(s.history.length,48);
  assert.equal(s.plan.length,0);
  assert.equal(Object.keys(R.relations(s).pairs).length,36)
}
console.log('PASS: synchronized live, forecast and projected lineups agree after reverse finishes; scores ignored in rotation.');
{
  // Check successful reuse and invalidation independently of whether a
  // recomputed lineup happens to be identical after a small input change.
  const s=activity(12,2,'skill'),x=R.Match.config(s.cfg);
  let calls=0;
  const lookup=()=>Rolling.obtain(s,x,{},4,n=>{calls++;return R.forecast(s,n,t0+s.history.length*8*M)},games=>!R.validate(s,games));
  const g=lookup();assert.equal(calls,1);
  assert.deepEqual(key(lookup()),key(g));assert.equal(calls,1);
  assert.equal(R.begin(s,g,t0),'');
  for(const row of g.slice().reverse())R.finish(s,row.c,t0+15*M);
  lookup();assert.equal(calls,1);
  s.history[0].score=[21,10];lookup();assert.equal(calls,2);
  s.history[0].score=[10,21];lookup();assert.equal(calls,3);
  s.players[0].skill=5;lookup();assert.equal(calls,4);
  s.rules['1-2']='ban';lookup();assert.equal(calls,5);
  s.players[4].play='s';lookup();assert.equal(calls,6);
  const out=R.draw(s,t0+16*M),id=R.ids(out[0])[0];
  R.hold(s,R.byId(s,id),'gone',t0+16*M);
  const fresh=R.draw(s,t0+16*M);assert(fresh.length);assert(!fresh.flatMap(R.ids).includes(id));
  const p=R.byId(s,R.ids(fresh[0])[0]);R.hold(s,p,'clock',t0+16*M);
  const rested=R.draw(s,t0+16*M);assert(rested.length);assert(!rested.flatMap(R.ids).includes(p.id));
  assert.equal(Rolling.span(s,x,{}),0);
  assert.equal(R.validate(s,rested),'')
}
console.log('PASS: edited score, rating, partner rule, willingness, early exit and timed rest invalidate stale suggestions.');
{
  const s=activity(12,2),base=JSON.stringify(s);
  const plan=R.forecast(s,60,t0,[],3);
  let sliced=R.forecast(s,60,t0,[],3,false,true);
  while(sliced.resume)sliced=sliced.resume();
  assert(!plan.error);assert.deepEqual(sliced,plan);
  assert.equal(JSON.stringify(s),base);
  F.install(s,plan.out);s.plan[0].locked=true;
  s.plan[1].games[1].manual=true;s.plan[2].games[0].deferred=true;
  const old=JSON.stringify(s);
  const again=R.forecast(s,60,t0,s.plan,7,true);
  assert(!again.error,again.error);assert.equal(JSON.stringify(s),old);
  F.install(s,again.out);
  for(const i of [0,1,2])for(const g of plan.out[i].games)if(F.protectedGame(plan.out[i],g)){
    assert.deepEqual(F.locate(s,g.fid).g,g)
  }
}
console.log('PASS: sliced planning matches synchronous planning; locked, manual and postponed matches retain IDs.');
for(const [pref,weights,name] of [
  ['social',null,'rotate'],['even',null,'balance'],['daily',null,'balance'],
  ['skill',null,'near'],['challenge',null,'near'],['random',null,'random'],
  ['custom',[30,70,0,0],'rotate'],['custom',[25,25,50,0],'balance'],
  ['custom',[20,10,30,40],'balance'],['custom',[5,10,10,75],'near']]){
  const cfg=R.defaults();cfg.pref=pref;if(weights)cfg.weights=weights;
  assert.equal(R.Match.config(cfg).target,name);
  cfg.courts=[R.court('s')];assert.equal(R.Match.config(cfg).target,pref==='random'?'random':'cycle')
}
console.log('PASS: mode-specific dispatch, old preset identifiers, custom weights and single court cycle.');

for(const seed of [421,5992,643778])for(const n of [7,8])for(const rest of ['queue','clock','skip']){
  const s=activity(n,1,'social',seed);s.cfg.max=2;s.cfg.rest=rest;
  const rows=R.forecast(s,n===8?28:21,t0,[],1);
  assert(!rows.error,rows.error);
  let t=t0;
  for(const r of rows.out){
    assert(!r.pause);R.tick(s,t);assert.equal(R.begin(s,r.games,t),'');
    t+=15*M;R.finish(s,0,t);
    assert(Math.max(...s.players.map(p=>p.games))-Math.min(...s.players.map(p=>p.games))<=1)
  }
  const {pairs,opps}=R.relations(s);
  assert.equal(Object.keys(pairs).length,n*(n-1)/2);
  assert.equal(Object.keys(opps).length,n*(n-1)/2);
  assert(Object.values(pairs).every(v=>v===2),[seed,n,rest,'pairs']);
  assert(Object.values(opps).every(v=>v===4),[seed,n,rest,'opps']);
  assert(s.players.every(p=>p.peak<=2))
}
console.log('PASS: unrestricted seven- and eight-player cycles, three rest policies, 2-game cap.');

// The same continuous 12-player ladder, seeds, timeline and courts. Mode
// changes must be visible in matches, not just in a label or a config key.
function compareModes(pref){
  let total=0,cover=0,quality=0,span=0,risk=0,repeated=0;
  const levels=[5.5,5,5,4.5,4,4,3.5,3.5,3,3,2.5,2.5];
  for(let seed=1;seed<=20;seed++){
    const s=activity(12,2,pref,seed);
    for(const [i,p] of s.players.entries()){p.sex='M';p.skill=levels[i]}
    const x=R.profile(s),signatures=new Set();
    for(let i=0;i<18;i++){
      const t=t0+i*15*M,games=R.draw(s,t);
      assert.equal(games.length,2);assert.equal(R.begin(s,games,t),'');
      for(const g of games){
        const value=R.Match.details(g.teams,x.double,x.sex);
        total++;quality+=value.balance;span+=value.raw;
        if(value.risk)risk++;
        const sig=R.Match.sig(g.teams);if(signatures.has(sig))repeated++;signatures.add(sig);
        R.finish(s,g.c,t+15*M)
      }
      const gamesPlayed=s.players.map(p=>p.games);
      assert(Math.max(...gamesPlayed)-Math.min(...gamesPlayed)<=1)
    }
    cover+=Object.keys(R.relations(s).pairs).length;
    assert(s.players.every(p=>p.games===12&&p.peak<=3))
  }
  return {pref,total,risk,repeated,pairs:cover/20,quality:+(quality/total).toFixed(3),span:+(span/total).toFixed(3)}
}
const byMode=['social','even','skill'].map(compareModes);
console.log('Equal-input modes',JSON.stringify(byMode));
const [rotation,balanced,close]=byMode;
assert(rotation.pairs>balanced.pairs&&balanced.pairs>close.pairs);
assert(balanced.risk<rotation.risk&&balanced.quality>rotation.quality);
assert(close.span<balanced.span&&balanced.span<rotation.span);
console.log('PASS: distinct lineups by goal under identical conditions.');
