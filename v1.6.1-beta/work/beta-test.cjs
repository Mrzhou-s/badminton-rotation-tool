'use strict';
// Deterministic acceptance tests. Counts include only games actually finished
// by the 1.6.1-beta engine. Forecast samples and 1.4 control runs are separate.
const R=require('./engine'),V=require('../../v1.4/work/engine');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {performance}=require('node:perf_hooks');
const start=performance.now(),time=1800000000000,minute=60000;
const presets=['daily','even','skill','challenge'];
const range=n=>Array.from({length:n},(_,k)=>k);
const sum=a=>a.reduce((u,v)=>u+v,0),avg=a=>sum(a)/a.length;
const round=v=>Math.round(v*1000)/1000;
const span=a=>a.length?Math.max(...a)-Math.min(...a):0;
const sig=g=>R.Match.sig(g.teams);
const stats={version:process.version,finished:0,rounds:0,controls:0,pauses:0,groups:{}};
const put=(k,v)=>{stats.groups[k]=v;console.log('PASS',k,JSON.stringify(v).slice(0,360))};
function shuffled(values,seed){
 const a=values.slice();
 for(let i=a.length-1;i>0;i--){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  const j=seed%(i+1);[a[i],a[j]]=[a[j],a[i]]
 }
 return a
}
function make(levels,ct='d',pref='even',seed=0,sex='',E=R){
 const s=E.create('回归测试',E.defaults(),time);
 s.cfg.pref=pref;s.cfg.courts=Array.from(ct,c=>E.court(c));s.seed=(10091+seed*492113)>>>0;
 levels.forEach((skill,i)=>E.add(s,{name:'ABCDEFGHIJKLMNOPQRST'[i],skill,sex:sex[i]||'M'},time));
 return s
}
function run(s,rounds,o={}){
 const E=o.E||R,initial=s.history.length;
 let now=s.history.at(-1)?.end||time,worst=0,gap=0,pauses=0,maxWait=0;
 const waits=s.players.map(()=>0),times=[];
 for(let j=0;j<rounds;j++){
  const ts=performance.now();
  let games=E.draw(s,now,{salt:o.salt||0});
  if(!games.length){
   now+=s.cfg.mins*minute;E.tick(s,now);pauses++;
   games=E.draw(s,now,{salt:o.salt||0})
  }
  times.push(performance.now()-ts);
  assert.ok(games.length,'empty '+[s.players.length,s.cfg.pref,j,s.seed]);
  const ids=games.flatMap(E.ids);
  assert.equal(ids.length,new Set(ids).size,'overlap');
  assert.equal(new Set(games.map(g=>g.c)).size,games.length);
  assert.equal(E.validate(s,games),'');
  for(let i=0;i<waits.length;i++){
    waits[i]=ids.includes(s.players[i].id)?0:waits[i]+1;maxWait=Math.max(maxWait,waits[i])
  }
  if(o.inspect)o.inspect(s,games,j);
  assert.equal(E.begin(s,games,now),'');
  now+=minute*(o.minutes||15);
  for(const g of games){
   assert.ok(E.finish(s,g.c,now,o.score?o.score(g,j,s):null));
   if(E===R)stats.finished++;else stats.controls++
  }
  if(E===R)stats.rounds++;
  for(const p of s.players)assert.ok(p.peak<=s.cfg.max,'consecutive limit');
  gap=span(s.players.map(p=>p.games));
  worst=Math.max(worst,gap);
  if(o.until&&s.history.length-initial>=o.until)break
 }
 if(E===R)stats.pauses+=pauses;
 const rel=E.relations(s);
 return {gap,worst,maxWait,times,pauses,games:s.history.length-initial,pairs:Object.keys(rel.pairs).length,
  opp:Object.keys(rel.opps).length,peak:Math.max(...s.players.map(p=>p.peak))}
}
function singles(){
 let games=0,worst=0,peak=0;
 for(let i=0;i<5;i++)for(let n=4;n<=20;n++){
  const s=make(range(n).map(k=>i?1+(k%6):0),'s',i?presets[i-1]:'social',i);
  const N=n*(n-1)/2,r=run(s,N,{salt:i,score:(g,j)=>j%2?[21,19]:[6,21]});
  assert.equal(r.opp,N);assert.equal(r.worst,1);assert.equal(r.gap,0);
  assert.equal(R.Planner.singles(s).done,N);
  assert.ok(s.players.every(p=>p.singles===n-1));assert.equal(R.profile(s).rated,false);
  games+=N;peak=Math.max(peak,r.peak);worst=Math.max(worst,r.worst)
 }
 let multi=0;
 for(const ct of ['ss','sss'])for(let n=4;n<=20;n++){
  const s=make(Array(n).fill(0),ct,'cycle',n),total=n*(n-1)/2;
  const r=run(s,total,{until:total,salt:2});
  assert.equal(r.opp,total);assert.equal(r.games,total);assert.equal(r.gap,0);
  multi+=r.games
 }
 const filtered={};
 for(const [rule,n] of [['M',10],['F',3],['X',15]]){
  const s=make(Array(8).fill(0),'s','social',3,'MMMMMFFF');s.cfg.courts[0].s=rule;
  assert.equal(R.Planner.singles(s).total,n);
  const r=run(s,n);assert.equal(r.opp,n);filtered[rule]=r.opp
 }
 const s=make(Array(7).fill(0),'s','social');run(s,6);
 const z=s.players.find(p=>p.games<3);R.hold(s,z,'away',s.history.at(-1).end);
 run(s,12,{inspect:(state,g)=>assert.ok(!g.flatMap(R.ids).includes(z.id))});
 R.hold(s,z,'resume',s.history.at(-1).end);
 run(s,6);assert.equal(Object.keys(R.relations(s).opps).length,21);
 put('singles',{groups:85,games,worst,peak,multi,filtered})
}
function six(){
 const scenarios=[
  ['outlier',[6,3,3,3,2,2]],['uniformLow',[6,2,2,2,2,2]],['rookie',[5,5,5,5,5,2]],
  ['rookieTier',[5,4.5,4.5,4,4,1.5]],['duo',[6,6,3,3,3,3]],['duoSplit',[6,5.5,3,3,2.5,2.5]],['even',[3.5,3.4,3.5,3.7,3.3,3.6]],
  ['menMixed',[3,3,3,3,3,3],'MMMMFF',['MM','XX']],['mixed',[4,5,4.5,2,2.5,2],'MMMFFF',['XX']]
 ];
 const result={};let example=null;
 for(const [label,levels,sex,d] of scenarios){
  const summary={runs:0,games:0,pairs:0,peak:0,fullBy:0,minStrong:6,minBoth:6,repeat:0,maxTogether:0};
  for(let i=0;i<60;i++){
   const l=sex?levels:shuffled(levels,1399*i+378);
   // These cases require the supplied grades. Daily ignores them by design
   // and has its own 9-round regression in learning-test.cjs.
   const s=make(l,'d',['even','even','skill','challenge'][i%4],i,sex);if(d)s.cfg.courts[0].d=d;
   if(i%4===1){s.cfg.max=2;s.cfg.rest='skip'}
   if(i%4===2){s.cfg.max=2;s.cfg.rest='clock'}
   const total=R.eligibility(s).matches.size;
   const h=l.indexOf(6)+1;
   let fullAt=0,seen=new Set(),prev=new Set(),consecutive=0;
   const score=i%3?null:(g,j)=>R.ids(g).includes(h)&&label==='outlier'?(g.teams[0].includes(h)?[21,8]:[8,21]):j%2?[21,19]:[14,21];
   const r=run(s,9,{score,inspect:(v,g,j)=>{
      const keys=g[0].teams.map(x=>R.key(...x));
      if(keys.some(k=>prev.has(k)))consecutive++;
      prev=new Set(keys);for(const k of keys)seen.add(k);
      if(!fullAt&&seen.size===total)fullAt=j+1
   }});
   const separated=label.startsWith('duo');
   if(separated){
     // A full 15/15 cover requires both L6 players to team up against two
     // L3s. In competitive modes, give up that pairing instead.
     const leaders=s.players.filter(p=>p.skill>=5.5).map(p=>p.id);
     const k=R.key(...leaders),rel=R.relations(s);
     assert.equal(rel.pairs[k]||0,0);
     assert.equal(rel.opps[k],6);
     if(s.cfg.pref==='even')assert.equal(r.pairs,14);
     const x=R.profile(s);
     for(const g of s.history)assert.ok(Math.abs(R.Match.details(g.teams,x.base,x.sex).edge)<1)
   }else assert.equal(r.pairs,total,label+' seed '+i);
   assert.ok(s.players.every(p=>p.games===6&&p.skips===3&&p.peak<=2));
   assert.equal(r.pauses,0);assert.equal(r.worst,1);
   if(!sex&&!(separated&&s.cfg.pref==='challenge'))assert.equal(r.opp,15);
   summary.repeat+=9-new Set(s.history.map(sig)).size;
   assert.equal(consecutive,0,label+' repeated partner');
   summary.pairs=Math.max(summary.pairs,r.pairs);summary.fullBy=Math.max(summary.fullBy,fullAt);
   summary.peak=Math.max(summary.peak,r.peak);
   if(label==='outlier'){
     const matched=s.history.filter(g=>R.ids(g).includes(h));
     const counts=matched.map(g=>g.teams.find(q=>!q.includes(h)).filter(id=>l[id-1]===3).length);
     const strong=counts.filter(v=>v>0).length,both=counts.filter(v=>v===2).length;
     assert.equal(strong,6);assert.ok(both>=2);assert.ok(fullAt<=8);
     summary.minStrong=Math.min(summary.minStrong,strong);summary.minBoth=Math.min(summary.minBoth,both);
     if(!example)example={levels:l,draw:s.history.map(sig)}
   }
   if(label==='rookieTier'){
     const newcomer=l.indexOf(1.5)+1,leader=l.indexOf(5)+1;
     const rows=s.history.filter(g=>R.ids(g).includes(newcomer));
     const tough=rows.map(g=>g.teams.find(q=>!q.includes(newcomer)).every(id=>l[id-1]>=4.5));
     const repeats=tough.filter((v,j)=>v&&tough[j-1]).length;
     summary.backToBack=(summary.backToBack||0)+repeats;
     assert.equal(repeats,0);
     summary.withLeader=(summary.withLeader||0)+(R.relations(s).pairs[R.key(newcomer,leader)]||0)
   }
   if(label.startsWith('duo')){
     const number=s.history.filter(g=>g.teams.some(q=>q.every(id=>l[id-1]>=5.5))).length;
     assert.equal(number,0);summary.maxTogether=Math.max(summary.maxTogether,number)
   }
   summary.games+=9;summary.runs++
  }
  if(label!=='outlier'){delete summary.minStrong;delete summary.minBoth}
  if(!label.startsWith('duo'))delete summary.maxTogether;
  result[label]=summary
 }
 const demo=make([6,3,3,3,2,2]);demo.seed=148;
 run(demo,9);result.example=demo.history.map(sig);
 put('six',result)
}
function metrics(s){
 const gap=[],balance=[],diff=[];
 for(const g of s.history){
   const v={},sx={};
   for(const p of s.players){v[p.id]=p.skill;sx[p.id]=p.sex}
   const m=R.Match.details(g.teams,v,sx);
   gap.push(m.raw);balance.push(m.balance);diff.push(m.diff)
 }
 return {gap,balance,diff}
}
function groupMetric(q){
 return {n:q.gap.length,spread:round(avg(q.gap)),min:round(Math.min(...q.gap)),max:round(Math.max(...q.gap)),
  near:q.gap.filter(n=>n<=1.000001).length,wide:q.gap.filter(n=>n>=2-1e-8).length,
  mismatch:round(avg(q.diff)),balance:round(avg(q.balance))}
}
const values=()=>({gap:[],balance:[],diff:[]});
function append(a,b){for(const k of Object.keys(a))a[k].push(...b[k])}
function compare(){
 const singles={};
 for(const n of [4,6,8,10,12,16,20]){
   const numbers=[];
   for(let i=0;i<20;i++){
    const s=make(range(n).map(k=>2+k%5),'s','social',i,'',V);
    numbers.push(run(s,n*(n-1)/2,{E:V}).opp)
   }
   singles[n]=[Math.min(...numbers),round(avg(numbers)),Math.max(...numbers),n*(n-1)/2]
 }
 const tiers=[2,2.1,2.2,2.3,4,4.1,4.2,4.3],old=values(),beta=values();
 for(let i=0;i<100;i++){
  const l=shuffled(tiers,i*7193+83),v=make(l,'dd','skill',i,'',V),test=make(l,'dd','legacySkill',i);
  v.cfg.balance=test.cfg.balance=85;
  assert.deepEqual(R.draw(test,time),V.draw(v,time),'legacy parity');
  const b=make(l,'dd','skill',i);
  run(v,1,{E:V});run(b,1);
  append(old,metrics(v));append(beta,metrics(b))
 }
 assert.equal(groupMetric(beta).near,200);
 const field=[5.5,5,5,4.5,4,4,3.5,3.5,3,3,2.5,2.5];
 const distributions={};
 for(const pref of ['legacySkill','social',...presets]){
   const m=values(),coverage=[],wait=[],skew=[];let cross=0;
   for(let i=0;i<16;i++){
    const E=pref==='legacySkill'?V:R;
    const s=make(shuffled(field,1933*i+113),'dd',E===V?'skill':pref,i,'',E);
    if(E===V)s.cfg.balance=85;
    const result=run(s,12,{E});
    append(m,metrics(s));coverage.push(result.pairs);
    cross+=s.history.filter(g=>new Set(R.ids(g).map(id=>{
      const level=R.byId(s,id).skill;return level<=3?0:level>=4.5?2:1
    })).size>1).length;wait.push(result.maxWait);skew.push(result.worst)
   }
   distributions[pref]={...groupMetric(m),cross,pairs:round(avg(coverage)),wait:Math.max(...wait),worst:Math.max(...skew)}
 }
 for(const pref of presets){
  const v=distributions[pref];assert.ok(v.cross>0&&v.worst<=1,pref+JSON.stringify(v));
   if(pref!=='daily')assert.equal(v.wide,0,pref)
 }
 put('compare',{singles,old:groupMetric(old),beta:groupMetric(beta),distributions})
}
function dynamic(){
 const form=R.Form,labels=[];
 for(const [a,b,expected] of [[20,18,0],[20,16,1],[20,13,2],[20,10,3],[20,9,4],[21,19,0],[21,8,4],[10,3,4]]){
  const z=form.result({score:[a,b]});assert.equal(z.band,expected);labels.push(z.label)
 }
 assert.equal(form.result({score:[0,0]}),null);
 assert.equal(form.result({score:[11,11]}),null);
 assert.equal(form.result({score:null}),null);
 assert.equal(form.result({projected:true,score:[21,1]}),null);
 const close=make([2,3,3.5,4.5],'d','challenge',6);
 close.cfg.adapt=false;
 run(close,1,{score:()=>[21,19]});
 const g=close.history[0],when=g.end;
 assert.equal(sig(R.draw(close,when)[0]),sig(g),'close replay');
 const original=R.profile(close).double;
 g.score=[21,8];
 assert.notEqual(sig(R.draw(close,when)[0]),sig(g),'rematch after big loss');
 const changed=R.profile(close).double;
 assert.notDeepEqual(changed,original);
 assert.deepEqual(R.profile(close).double,changed);
 g.score=[21,19];assert.deepEqual(R.profile(close).double,original);
 g.score=null;assert.deepEqual(R.profile(close).double,R.profile(close).base);
 g.score=[21,8];assert.deepEqual(R.profile(close).single,R.profile(close).base);
 const a=make([6,3,3,3,2,2],'d','challenge'),a2=R.copy(a),b=R.copy(a);
 a2.cfg.adapt=false;
 const row=[{c:0,teams:[[1,5],[2,3]],insert:false}];
 for(const s of [a,a2,b]){
   assert.equal(R.begin(s,row,time),'');R.finish(s,0,time+minute*15,s===b?[8,21]:[21,8]);
   stats.finished++;stats.rounds++
 }
 const delta=R.profile(a).double[5]-2,normal=R.profile(a2).double[5]-2;
 assert.ok(Math.abs(delta/normal-.25)<1e-9,'discount');
 assert.ok(2-R.profile(b).double[5]>delta);
 const w=make([3,3.1,3.2,3.3,3.4,3.5],'ss','challenge');
 run(w,4,{score:()=>[21,5]});
 assert.deepEqual(R.profile(w).base,R.profile(w).double);
 assert.notDeepEqual(R.profile(w).base,R.profile(w).single);
 const results={};
 for(let i=0;i<4;i++){
   const s=make([3.4,3.5,3.6,3.7,3.8,3.9],'d',presets[i],i);
   const levels=s.players.map(p=>p.skill);
   const r=run(s,90,{score:g=>g.teams[0].includes(1)?[21,2]:g.teams[1].includes(1)?[2,21]:[18,21]});
   assert.equal(r.peak,2);assert.equal(r.gap,0);
   assert.deepEqual(s.players.map(p=>p.skill),levels);
   const x=R.profile(s),d=levels.map((v,i)=>Math.abs(x.double[i+1]-x.base[i+1]));
   assert.equal(x.cap,[.3,.5,.7,1][i]);
   assert.ok(Math.max(...d)<=(x.learning?2.8:x.cap)+1e-6);
   results[presets[i]]=round(Math.max(...d));
   const q=R.copy(s);q.cfg.formScale=0;assert.deepEqual(R.profile(q).double,x.base)
 }
 const unique=make([6,3,3,3,2,2],'d','challenge',777);
 const r=run(unique,45,{score:g=>g.teams[0].includes(1)?[21,8]:g.teams[1].includes(1)?[8,21]:null});
 const formEnd=R.profile(unique);
 assert.equal(r.peak,2);assert.equal(r.gap,0);
 assert.ok(Math.max(...[5,6].map(i=>formEnd.double[i]))<2.2);
 const base=make([3.1,0,3.2,3.3],'d','skill');
 assert.ok(R.missing(base));assert.equal(R.draw(base).length,0);
 base.cfg.pref='social';assert.equal(R.draw(base).length,1);
 base.cfg.pref='random';assert.equal(R.draw(base).length,1);
 base.cfg.pref='custom';base.cfg.weights=[0,80,0,0];assert.equal(R.draw(base).length,1);
 assert.deepEqual(R.Match.percentages([10,10,10,10]),[25,25,25,25]);
 const off=make([6,3,3,3,2,2]);
 assert.equal(R.profile(off).special.high,1);R.add(off,{name:'G',skill:5.5},time);
 assert.equal(R.profile(off).special.high,null);assert.deepEqual(R.profile(off).special.duo,[1,7]);
 off.cfg.adapt=false;assert.deepEqual(R.profile(off).special,{});
 const pairs=R.Match.details([[1,2],[3,4]],{1:5,2:3,3:4.9,4:3.1},{1:'M',2:'F',3:'M',4:'F'});
 assert.ok(pairs.aligned&&pairs.balance>90&&pairs.near>90);
 const cross=make([4,4,4,5],'d','even',2,'MMMF');cross.cfg.courts[0].d=['MX'];
 assert.equal(R.draw(cross).length,1);run(cross,3);
 put('dynamics',{labels,oneGameDiscount:round(delta/normal),limits:results,extremeAfter45:formEnd.double,
  mixed:[round(pairs.balance),round(pairs.near)]})
}
function rotation(){
 const levels=n=>range(n).map(i=>2+i%5*.5);
 const cases={};
 for(const [n,ct,rounds] of [[4,'d',9],[5,'d',15],[7,'d',28],[8,'d',28],[9,'d',36],[10,'dd',4],[12,'dd',24],[9,'ds',18],[14,'dds',14]]){
   let worst=0,maxWait=0,games=0,gap=0;
   for(let i=0;i<10;i++){
     const s=make(shuffled(levels(n),451*i+53),ct,presets[i%4],i);
     const r=run(s,rounds,{score:(g,j)=>j%7===0?[21,9]:j%3?[21,19]:[14,21]});
     games+=r.games;worst=Math.max(r.worst,worst);maxWait=Math.max(r.maxWait,maxWait);gap=Math.max(gap,r.gap);
     if(n===4)assert.ok(r.pauses&&r.pairs===6);
     if(n===5)assert.ok(s.players.every(p=>p.games===10&&p.singles===2),'five '+i+' '+s.players.map(p=>p.games+'-'+p.singles));
     if(n===10)assert.ok(s.players.every(p=>p.games===3&&p.skips===1),'ten');
     if(n===9&&ct==='ds')assert.ok(s.history.some(g=>g.teams[0].length===2)&&s.history.some(g=>g.teams[0].length===1))
   }
   cases[n+ct]={games,worst,gap,maxWait}
 }
 const sizes=[];
 for(const ct of ['aaaaaa','dddddd','ddssss','ssssss']){
   const s=make(levels(20),ct,'even',7);
   const r=run(s,24,{score:(g,j)=>j%2?[19,21]:[21,7]});
   const v=r.times.slice().sort((a,b)=>a-b);
   sizes.push({ct,games:r.games,gap:r.gap,worst:r.worst,maxWait:r.maxWait,peak:r.peak,avgMs:round(avg(v)),p95Ms:round(v[Math.floor(v.length*.95)])})
 }
 const rich=make(levels(20),'ddssss','even');
 const t=performance.now(),p=R.forecast(rich,30,time);
 assert.equal(p.error,'');assert.equal(p.out.length,30);const elapsed=round(performance.now()-t);
 put('rotation',{cases,sizes,forecastMs:elapsed,forecastGames:sum(p.out.map(row=>row.games.length))})
}
function rules(){
 const s=make([6,3,3,3,2,2],'d','even');
 const before=R.copy(s),a=R.forecast(s,9,time);
 assert.equal(a.error,'');assert.deepEqual(before,s);
 a.out[4].locked=true;
 assert.deepEqual(R.forecast(s,9,time,a.out,2).out[4].games,a.out[4].games);
 R.hold(s,R.byId(s,R.ids(a.out[4].games[0])[0]),'away',time);
 assert.ok(R.forecast(s,9,time,a.out).error.includes('已锁定'));
 const c=make(Array(10).fill(3),'ds','even',27,'MMMMMFFFFF');
 c.cfg.courts[0].d=['XX'];c.cfg.courts[1].s='X';
 c.cfg.mode='free';
 c.players[0].play='s';c.players[4].play='d';c.rules={'3-8':'ban','4-9':'fix'};
 const initial=R.draw(c,time);
 assert.equal(initial.length,2);assert.equal(R.begin(c,initial,time),'');
 const busy=R.ids(c.running[0]);
 R.finish(c,1,time+5*minute,[21,9]);stats.finished++;
 const more=R.draw(c,time+5*minute);
 assert.equal(more.length,1);assert.ok(R.ids(more[0]).every(id=>!busy.includes(id)));
 assert.equal(R.begin(c,more,time+5*minute),'');
 R.finish(c,0,time+8*minute,[18,21]);stats.finished++;
 R.finish(c,1,time+9*minute,[21,12]);stats.finished++;
 assert.ok(c.players.every(p=>p.ms>=0));
 R.add(c,{name:'迟到',sex:'F',skill:3},time+9*minute);
 assert.ok(c.players.at(-1).credit>0);
 c.cfg.fair='time';
 R.hold(c,c.players[1],'gone',time+9*minute);
 R.hold(c,c.players[6],'skip',time+9*minute);
 run(c,8,{inspect:(s,games)=>assert.ok(!games.flatMap(R.ids).includes(2))});
 const d=make([4,4,4,4,4,4],'d','daily');d.cfg.max=1;
 run(d,6);assert.ok(d.players.every(p=>p.peak<=1));
 const free=make([5,4,3,2],'d','even');free.rules={'1-2':'fix','3-4':'fix'};
 run(free,1,{score:()=>[21,1]});
 assert.ok(R.Match.banned(R.profile(free),sig(free.history[0]),R.ids(free.history[0])));
 const x=make([5,4,3,2,3,4],'d','daily');
 x.cfg.courts[0].d=['XX'];assert.equal(R.draw(x,time).length,0);
 assert.ok(R.constraints(x).includes('女'));
 put('changes',{lock:true,attendance:true,independent:true,restrictions:true,manualRest:true})
}
function continuity(){
 let boundaries=0,cycles=0,reused=0,backToBack=0;
 for(const ratings of [[6,3,3,3,2,2],[5,5,5,5,5,2],[5,5,5,5,5,5],[6,5.5,3,3,2.5,2.5]]){
   for(let i=0;i<20;i++){
     const s=make(ratings,'d',presets[i%4],i);
     const r=run(s,27);assert.equal(r.peak,2);assert.equal(r.gap,0);
     for(let k=0;k<27;k+=9){
       const block=s.history.slice(k,k+9),rel=R.relations({...s,history:block});
       if(ratings[1]===5.5&&s.cfg.pref!=='daily'){
         assert.equal(rel.pairs['1-2']||0,0);
         assert.equal(rel.opps['1-2'],6);
         const x=R.profile(s);
         assert.ok(block.every(g=>Math.abs(R.Match.details(g.teams,x.base,x.sex).edge)<1))
       }else{
         assert.equal(Object.keys(rel.pairs).length,15);
         assert.equal(Object.keys(rel.opps).length,15)
       }
       cycles++;
       if(k+9===27)continue;
       const last=block.at(-1).teams.map(g=>R.key(...g));
       const next=s.history[k+9].teams.map(g=>R.key(...g));
       if(next.some(p=>rel.pairs[p]>=2))reused++;
       if(next.some(p=>last.includes(p)))backToBack++;
       boundaries++
     }
   }
 }
 put('continuity',{cycles,boundaries,reused,backToBack})
}
function stress(){
 let seed=206715,finished=0,draws=0,changes=0,active=0,longest=0,highest=0;
 const roll=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(n*seed/4294967296)};
 const pick=items=>items[roll(items.length)];
 const modes=['social',...presets,'random','custom'];
 const bands=[0,0,0,0,0];
 for(let i=0;i<400;i++){
   const n=4+roll(17),courts=1+roll(6);
   const levels=range(n).map(()=>1+roll(80)/10);
   const sex=range(n).map(()=>pick('MMFFU')).join('');
   const s=make(levels,'d',pick(modes),i,sex);
   s.cfg.courts=range(courts).map(()=>({mode:pick('dasd'),d:pick([['*'],['*'],['MM','XX'],['XX'],['MX','FX'],['MF','FF','MM']]),s:pick(['*','*','M','F','X'])}));
   s.cfg.weights=[10,20,30,40];s.cfg.mode=pick(['sync','free']);s.cfg.max=1+roll(3);
   s.cfg.fair=pick(['time','games']);s.cfg.rest=pick(['skip','clock','queue']);
   for(const p of s.players){p.play=pick('aaads');p.insert=roll(4)>0}
   if(roll(2))s.rules={'1-2':pick(['wish','fix','ban']),'3-4':'ban'};
   let when=time;
   for(let j=0;j<15;j++){
     const busy=R.occupied(s),person=pick(s.players);
     if(!busy.has(person.id)&&roll(5)===0){
       R.hold(s,person,person.status!=='ready'?'resume':pick(['away','skip','clock','queue','resume']),when);changes++
     }
     R.tick(s,when);
     const begin=performance.now(),games=R.draw(s,when);
     longest=Math.max(longest,performance.now()-begin);draws++;
     if(games.length){
       const on=games.flatMap(R.ids);
       assert.equal(new Set(on).size,on.length);
       assert.ok(on.every(id=>!busy.has(id)));
       assert.equal(R.validate(s,games),'');
       for(const g of games){
         const teams=g.teams.map(team=>team.map(id=>R.byId(s,id))),kind=R.sexCode(teams);
         const rule=s.cfg.courts[g.c],single=teams[0].length===1;
         assert.ok(single?rule.s==='*'||rule.s===kind:rule.d.includes('*')||rule.d.includes(kind));
         assert.ok(teams.flat().every(p=>p.status==='ready'&&!p.hold&&p.streak<s.cfg.max&&p.play!==(single?'d':'s')));
         if(g.insert)assert.ok(teams.flat().every(p=>p.insert));
         if(!single)assert.ok(g.teams.every(team=>s.rules[R.key(...team)]!=='ban'))
       }
       assert.equal(R.begin(s,games,when),'');active++
     }
     const live=R.live(s);
     if(!live.length){when+=s.cfg.mins*minute;s.clock=when;R.tick(s,when);continue}
     const done=s.cfg.mode==='sync'||roll(3)===0?live:[pick(live)];
     for(const g of done){
       when+=minute*(1+roll(9));
       const score=roll(4)===0?null:[21,roll(21)];
       assert.ok(R.finish(s,g.c,when,score));finished++;
       const r=R.Form.result(g);if(r)bands[r.band]++
     }
     highest=Math.max(highest,...s.players.map(p=>p.peak));
     assert.ok(s.players.every(p=>p.peak<=s.cfg.max));
     const x=R.profile(s);
     for(const p of R.people(s))for(const vals of [x.single,x.double]){
       assert.ok(Number.isFinite(vals[p.id]));
       assert.ok(Math.abs(vals[p.id]-x.base[p.id])<=(x.learning?2.8:x.cap)+1e-7)
     }
   }
 }
 stats.finished+=finished;
 put('stress',{sessions:400,draws,active,changes,finished,highest,bands,longest:round(longest)})
}
for(const test of [singles,six,dynamic,rotation,rules,compare,continuity,stress]){
 if(process.argv[2]&&process.argv[2]!==test.name)continue;
 test()
}
if(!process.argv[2]){
 assert.ok(stats.finished>=10000);
 stats.elapsed=round(performance.now()-start);
 fs.mkdirSync('output',{recursive:true});fs.writeFileSync('output/verification.json',JSON.stringify(stats,null,2));
 console.log('FINISH',stats.finished,'games',stats.controls,'1.4 control games',stats.elapsed,'ms')
}
