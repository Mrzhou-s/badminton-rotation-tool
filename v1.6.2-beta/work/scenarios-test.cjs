'use strict';
// Realistic but synthetic fixtures. Vary both the roster order and the tie-breaker.
const assert=require('node:assert/strict'),R=require('./engine'),before=require('../../v1.5.2/work/engine');
const start=1800000000000,dt=15*R.MIN;
const gap=v=>Math.max(...v)-Math.min(...v);
const avg=v=>+(v.reduce((n,a)=>n+a,0)/v.length).toFixed(2);
let games=0,controls=0;
function play({E=R,sex,levels=[],d=['MM'],courts=1,n=18,max=3,seed=1,pref='social',scores=false,inspect}){
 const s=E.create('朋友约球',E.defaults(),start);
 s.seed=seed*271213+4571;
 Object.assign(s.cfg,{pref,max,courts:Array.from({length:courts},()=>({...E.court(),d})),weights:[50,50,0,0]});
 const order=Array.from(sex,(_,i)=>i);
 let k=s.seed;
 for(let i=order.length-1;i>0;i--){
   k=(Math.imul(k,1664525)+1013904223)>>>0;
   const j=k%(i+1);[order[i],order[j]]=[order[j],order[i]]
 }
 const byIndex=[];
 for(const i of order)byIndex[i]=E.add(s,{name:'球友'+i,sex:sex[i],skill:levels[i]||0},start);
 let peak=0,worst=0;
 for(let j=0;j<n;j++){
   const now=start+j*dt;E.tick(s,now);
   const list=E.draw(s,now);
   assert.equal(list.length,courts,[j,seed,sex]);
   assert.equal(new Set(list.flatMap(E.ids)).size,courts*4);
   assert.equal(E.begin(s,list,now),'');
   for(const g of list){
     assert.equal(g.insert,false);
     E.finish(s,g.c,now+dt,scores?(j%2?[21,19]:[8,21]):null);
     if(E===R)games++;else controls++
   }
   peak=Math.max(peak,...s.players.map(p=>p.peak));assert(peak<=max);
   worst=Math.max(worst,gap(s.players.map(p=>p.games)));
   if(inspect)inspect(s,j+1)
 }
 const rel=E.relations(s),groups={};
 for(const a of s.players)for(const b of s.players)if(a.id<b.id){
   const key=E.key(a.id,b.id),code=[a.sex,b.sex].sort().join('');
   const [p,o]=groups[code]??=[[],[]];
   p.push(rel.pairs[key]||0);o.push(rel.opps[key]||0)
 }
 return {s,rel,byIndex,groups,peak,worst}
}
function six(){
 for(const [sex,d] of [['MMMMMM',['MM']],['FFFFFF',['FF']],['MMMMFF',['MM','XX']],['MMFFFF',['FF','XX']]]){
   for(let seed=0;seed<100;seed++){
     const {s,groups,worst}=play({sex,d,levels:[3,3.4,3.5,4,2.5,4],seed,pref:seed%2?'custom':'social',max:seed%5?3:4});
     assert(s.players.every(p=>p.games===12&&p.skips===6&&p.peak<=3),[seed,sex,s.players.map(p=>[p.games,p.skips,p.peak])]);assert.equal(worst,1);
     if(d.length===1){
       for(const a of Object.values(groups)[0])assert.equal(gap(a),1);
       assert.equal(Math.min(...Object.values(groups)[0][0]),2);
       assert.equal(Math.min(...Object.values(groups)[0][1]),4)
     }else{
       const main=groups[d[0]],minor=groups[d[0]==='MM'?'FF':'MM'];
       for(const [list,n] of [[main[0],2],[main[1],6],[minor[0],0],[minor[1],12],[groups.FM[0],3],[groups.FM[1],3]])
         assert(list.every(k=>k===n),[seed,sex,n,list])
     }
   }
   console.log('PASS ordinary',sex,'100 x 18, both matrices, 12 plays / 6 rests')
 }
}
function seven(){
 const opts={sex:'MMMMMFF',d:['MM','XX'],n:14,pref:'even'};
 for(const levels of [[6.5,5.5,2.5,3,3.5,3.5,1.8],[6,5,2.5,3,3.5,3.5,2],[7,5,2.5,3,3.5,3.5,1.5]]){
  for(const E of [before,R]){
    const together=[],opposite=[],onTime=[],peaks=[],quality=[],worst=[],compensate=[];
    for(let seed=0;seed<100;seed++){
      let fair=true;
      const {s,rel,byIndex:p,peak,worst:diff}=play({...opts,E,levels,seed,inspect:(s,i)=>{
        if(i%7===0&&!s.players.every(x=>x.games===4*i/7))fair=false
      }});
      const k=E.key(p[0].id,p[1].id),t=rel.pairs[k]||0,o=rel.opps[k]||0;
      together.push(t);opposite.push(o);onTime.push(+fair);peaks.push(peak);worst.push(diff);
      const x=E.profile(s);
      const xx=s.history.filter(g=>E.ids(g).includes(p[5].id));
      const assist=xx.filter(g=>g.teams.some(team=>team.includes(p[0].id)&&team.includes(p[6].id))).length;
      compensate.push(assist);
      if(E===R){
        assert(fair&&diff<=1);assert.equal(t,0);assert.equal(o,8);
        assert.equal(xx.length,8);assert.equal(assist,2)
      }
      for(const g of s.history)quality.push(E.Match.details(g.teams,x.double,x.sex).balance);
    }
    console.log('PASS 7 players',levels[0],levels[1],E===R?'1.6.2-beta':'1.5.2',JSON.stringify({fair:avg(onTime),peak:Math.max(...peaks),worst:Math.max(...worst),opposite:avg(opposite),partners:avg(together),support:avg(compensate),balance:avg(quality)}))
  }
 }
 for(let seed=0;seed<12;seed++){
   const {s,worst}=play({...opts,seed,levels:[6.5,5.5,2.5,3,3.5,3.5,1.8],scores:true,n:21,max:2+seed%3});
   assert.equal(worst,1);assert(s.players.every(p=>p.games===12));
 }
 console.log('PASS 7 players with scores, 2/3/4-game caps')
}
function multi(){
 for(const [size,courts,n] of [[7,1,21],[8,1,24],[12,2,18],[18,3,18],[24,4,24],[36,6,24],[40,6,25]]){
   for(const E of [before,R]){
     const p=[],o=[],pm=[],om=[];
     for(let seed=0;seed<12;seed++){
       const {groups,worst}=play({E,sex:'M'.repeat(size),d:['*'],n,courts,seed,pref:'custom'});
       const [a,b]=groups.MM;
       p.push(gap(a));o.push(gap(b));pm.push(a.filter(Boolean).length);om.push(b.filter(Boolean).length);
       assert(worst<=1)
     }
     console.log('PASS ordinary 50/50',size,courts,n,E===R?'1.6.2-beta':'1.5.2',[p,o,pm,om].map(avg).join('/'))
   }
 }
 const levels=[5.5,5,5,4.5,4,4,3.5,3.5,3,3,2.5,2.5];
 for(const pref of ['even','skill']){
  const spans=[];
  for(let seed=0;seed<20;seed++){
   const params={levels,sex:'M'.repeat(12),d:['*'],n:18,courts:2,seed,pref};
   const {s,worst}=play(params);
   const prior=play({...params,E:before}).s;
   // Team selection changed in 1.6. Compare the actual fairness,
   // proximity and safety invariants with the historical baseline.
   const byLevel=(s,g)=>gap(g.teams.flat().map(id=>R.byId(s,id).skill));
   assert.equal(prior.history.length,s.history.length);
   assert(s.history.every(g=>byLevel(s,g)<2));
   assert(avg(s.history.map(g=>byLevel(s,g)))<=avg(prior.history.map(g=>byLevel(prior,g)))+.25);
   assert(s.players.every(p=>p.games===12&&p.peak<=3));
   assert.equal(worst,1);
   for(const g of s.history)spans.push(gap(R.ids(g).map(id=>R.byId(s,id).skill)))
  }
  console.log('PASS 12 players 3 tiers 2 courts',pref,'mean span',avg(spans),'max',Math.max(...spans),'tier and attendance checks')
 }
}
function limits(){
 assert.equal(R.defaults().max,3);
 for(const pref of ['social','daily','even','skill','challenge','random']){
   const {s,peak}=play({sex:'MMMMM',levels:[3,3.1,3.3,3.4,3.6],n:10,pref,max:4});
   assert.equal(peak,4);assert(s.players.every(p=>p.games===8&&p.skips===2))
 }
 for(const rest of ['skip','queue','clock']){
   const s=R.create('4 人测试',{...R.defaults(),rest,max:4},start);
   for(let i=0;i<4;i++)R.add(s,{name:String(i)},start);
   for(let i=0;i<4;i++){
     const now=start+dt*i;
     const a=R.draw(s,now);assert.equal(R.begin(s,a,now),'');R.finish(s,0,now+dt)
   }
   const t=start+4*dt;
   assert.equal(R.draw(s,t).length,0);assert(s.players.every(p=>R.blocked(s,p)));
   s.clock=t+5*R.MIN;R.tick(s,s.clock);assert.equal(R.draw(s,t+5*R.MIN).length,1)
 }
 console.log('PASS default 3, limit 4, no automatic fifth game')
}
six();limits();seven();multi();
console.log('PASS 1.6.2-beta games',games,'1.5.2 controls',controls);