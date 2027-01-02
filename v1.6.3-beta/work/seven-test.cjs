'use strict';
// Anonymous 5M + 2F fixture. The independent check compares equivalent
// positions, never infers a score or a winner from the levels.
const assert=require('node:assert/strict'),R=require('./engine'),old=require('../../v1.5.3/work/engine');
const at=1800000000000,dt=15*R.MIN,levels=[7,6,2.5,3,3.5,3.5,1.5];
const rules=[['MM','XX'],['MM','XX','MX']],custom=[25,25,50,0];
const avg=a=>+(a.reduce((s,n)=>s+n,0)/a.length).toFixed(2);
const gap=a=>Math.max(...a)-Math.min(...a);
const N=Number(process.env.BRT_TRIALS)||100;
function init(E,{mix=0,max=3,seed=1,pref='custom',weights=custom,adapt=true}={}){
  const s=E.create('七人测试',E.defaults(),at);
  s.seed=Math.imul(754877861,seed)>>>0;
  Object.assign(s.cfg,{max,pref,weights,adapt,courts:[{...E.court(),d:rules[mix]}]});
  const order=levels.map((_,i)=>i);
  let k=s.seed;
  for(let i=order.length-1;i>0;i--){
    k=(Math.imul(k,1664525)+1013904223)>>>0;
    const j=k%(i+1);[order[i],order[j]]=[order[j],order[i]]
  }
  for(const i of order)E.add(s,{name:'ABCDEFG'[i],sex:i<5?'M':'F',rating:{type:'sd',value:'L'+levels[i]},play:'a',insert:true},at);
  assert.equal(E.profile(s).scheme,'sd');
  return s
}
function inspect(E,s,mix,teams){
  const p=teams.map(row=>row.map(id=>E.byId(s,id)));
  const code=p.map(t=>t.every(v=>v.sex==='M')?'M':t.every(v=>v.sex==='F')?'F':'X').sort().join('');
  assert.ok(rules[mix].includes(code));
  const level=v=>levels['ABCDEFG'.indexOf(v.name)];
  for(const side of p)side.sort(code==='XX'?(a,b)=>b.sex.localeCompare(a.sex):(a,b)=>level(b)-level(a));
  const [[a,b],[u,v]]=p.map(t=>t.map(level)),x=a-u,y=b-v;
  const sig=p.map(t=>t.map(v=>v.name).sort().join('')).sort().join('-');
  return {sig,both:x*y>0&&Math.min(Math.abs(x),Math.abs(y))>=1.5,
    bad:['AF-DG','BF-CG','AE-DG','BE-CG'].includes(sig),
    edge:Math.abs(R.Match.details(teams,E.profile(s).base,E.profile(s).sex).edge)}
}
function play(E,settings,scored=false){
  const {max=3,mix=0}=settings,s=init(E,settings);
  const rows=[],runs=Array(7).fill(0);let largest=0;
  const fixed=scored?null:E.forecast(s,18,at);
  if(fixed){assert.equal(fixed.error,'');assert.equal(fixed.out.length,18)}
  for(let j=0;j<18;j++){
    const t=at+j*dt;E.tick(s,t);
    const g=fixed?fixed.out[j].games:E.draw(s,t);
    if(fixed?.out[j].pause){s.clock=t;E.tick(s,t)}
    assert.equal(g.length,1);assert.equal(new Set(E.ids(g[0])).size,4);assert.ok(!g[0].insert);
    rows.push(inspect(E,s,mix,g[0].teams));
    for(const id of E.ids(g[0]))if(E.byId(s,id).streak>=2)runs[id-1]++;
    assert.equal(E.begin(s,g,t),'');
    const points=scored?[[21,18],[8,21],null,[21,13],{winner:1},[15,21],[21,19]][j%7]:null;
    E.finish(s,0,t+dt,points);
    const games=s.players.map(p=>p.games);
    largest=Math.max(largest,gap(games));
    if(E===R){
      assert.ok(Math.max(...s.players.map(p=>p.peak))<=max);
      assert.ok(largest<=1,JSON.stringify({settings,j,games}));
      if((j+1)%7===0)assert.deepEqual(games,Array(7).fill((j+1)*4/7));
      if(j===17)assert.deepEqual(games.sort((a,b)=>a-b),[10,10,10,10,10,11,11])
    }
  }
  const r=E.relations(s),pairs=Object.values(r.pairs),opps=Object.values(r.opps);
  return {both:rows.filter(g=>g.both).length,bad:rows.filter(g=>g.bad).length,peak:Math.max(...s.players.map(p=>p.peak)),
    largest,pairs:pairs.length,opps:opps.length,third:runs.reduce((a,n)=>a+n,0),maxBurden:Math.max(...runs),
    pp:Math.max(...pairs),po:Math.max(...opps),edge:avg(rows.map(o=>o.edge)),sig:rows.map(g=>g.sig)}
}
function run(E,settings,n=N,scored=false){
  const rows=Array.from({length:n},(_,i)=>play(E,{...settings,seed:i+1},scored));
  const mean=k=>avg(rows.map(r=>r[k])),peak=k=>Math.max(...rows.map(r=>r[k]));
  const metrics={n,scored,both:mean('both'),bad:mean('bad'),worst:peak('both'),pairs:mean('pairs'),opps:mean('opps'),
    maxPair:peak('pp'),maxOpp:peak('po'),peak:peak('peak'),third:mean('third'),maxBurden:peak('maxBurden'),
    loadGap:peak('largest'),edge:mean('edge')};
  console.log(E===R?'1.6.3-beta':'1.5.3',JSON.stringify(settings),JSON.stringify(metrics));
  return metrics
}
function probes(){
  for(const pref of ['even','skill','challenge']){
    for(const mix of [0,1]){
      const one={mix,seed:37,pref};
      const same={...one,pref:'custom',weights:R.Match.presets[pref]};
      assert.deepEqual(play(R,one,true).sig,play(R,same,true).sig);
    }
  }
  const s=init(R),x=R.profile(s);
  const evalPair=t=>R.Match.details(t.split('-').map(v=>[...v].map(a=>s.players.find(p=>p.name===a).id)),x.base,x.sex);
  for(const [bad,better] of [['AF-DG','AG-DF'],['BF-CG','BG-CF'],['AE-DG','AG-DE'],['BE-CG','BG-CE']]){
    const a=evalPair(bad),b=evalPair(better);assert.equal(a.risk,2);assert.ok(b.risk<2&&b.balance>a.balance)
  }
  for(const w of [[0,0,100,0],[0,0,0,100],[0,50,50,0],[50,0,50,0]]){
    const s=init(R,{weights:w,adapt:false}),a=R.profile(s),rel=R.relations(s);
    const t=[[1,2],[3,4]],m=R.Match.details(t,a.double,a.sex);
    const q=R.Match.doubles(a,rel,t,['1-2','3-4'],0,'1-2-3-4','1-2/3-4',false);
    assert.ok(Math.abs(q.quality-(w[0]+w[1]+(w[2]*m.balance+w[3]*m.near)/100))<1e-6);assert.equal(q.risk,0)
  }
  const f=R.forecast(s,18,at);f.out[4].locked=true;
  const next=R.forecast(s,18,at,f.out,553);
  assert.deepEqual(next.out[4].games,f.out[4].games);
  const away=s.players[0];away.status='away';
  assert.ok(!R.draw(s,at).flatMap(R.ids).includes(away.id));away.status='ready';
  s.rules['1-2']='ban';const restricted=R.forecast(s,9,at);assert.equal(restricted.out.length,9);
  assert.ok(restricted.out.every(r=>r.games.every(g=>!g.teams.some(t=>t.includes(1)&&t.includes(2)))));
  console.log('PASS same preset weights including scores, direct rematches, zero weights, lock, leave and exclusion')
}
if(require.main===module){
  probes();
  for(const mix of [0,1]){
    const before=run(old,{mix,max:3});
    for(const max of [2,3,4]){
      const after=run(R,{mix,max});
      if(max===3){assert.equal(after.bad,0);assert.ok(after.both<=before.both)}
    }
    run(R,{mix,max:3,pref:'even'});
    run(R,{mix,max:3},Math.min(N,40),true);
    run(R,{mix,max:3,adapt:false},Math.min(N,40))
  }
}
module.exports={play,init,inspect,run};
