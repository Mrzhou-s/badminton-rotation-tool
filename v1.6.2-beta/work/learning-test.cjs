'use strict';
// A synthetic player model, isolated from the app. Its hidden levels are used
// to generate match scores and audit the outcome; they are never in the roster.
const assert=require('node:assert/strict'),fs=require('node:fs');
const R=require('./engine'),L=require('./learning'),prior=require('../../v1.5.2/work/engine');
const fixed=1800000000000,dt=R.MIN*12;
const values=n=>Array.from({length:n},(_,i)=>i);
const gap=xs=>Math.max(...xs)-Math.min(...xs);
const rnd=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
function game(n,seed=30,pref='daily',courts='d',grades=[]){
 const s=R.create('球友约球',R.defaults(),fixed);s.seed=seed;
 s.cfg.pref=pref;s.cfg.courts=Array.from(courts,k=>R.court(k));
 for(const i of values(n))R.add(s,{name:'球友'+(i+1),skill:grades[i]||0,sex:i%2?'M':'F'},fixed);
 return s
}
function history(s,teams,score,extra={}){
 s.history.push({teams,score,serial:s.serial++,c:0,...extra})
}
function rules(){
 assert.equal(R.defaults().pref,'social');
 for(const n of [4,6,8,12,20,24,36,40]){
   const ct='d'.repeat(Math.max(1,Math.min(6,Math.floor(n/5))));
   for(const seed of [433,560,1013]){
    const a=game(n,seed,'daily',ct),b=R.copy(a);
    b.players.forEach((p,i)=>p.skill=i%9+1);
    const forecast=R.forecast(a,10,fixed);
    assert.deepEqual(forecast,R.forecast(b,10,fixed));
    // A longer forecast and rest-based planning can change later selections.
    // The cold start must still be level-blind, fair and independent of results.
    const control=prior.forecast(a,10,fixed);
    assert.ok(!forecast.error&&forecast.out.length===control.out.length);
    assert.deepEqual(forecast.out[0].games.map(g=>g.teams),control.out[0].games.map(g=>g.teams),'daily opening changed');
    const counts=Array(n).fill(0);
    for(const row of forecast.out){
      for(const g of row.games)for(const id of R.ids(g))counts[id-1]++;
      assert.ok(gap(counts)<=1,'cold start attendance')
    }
    assert.deepEqual(R.profile(b).base,R.profile(a).base);
    assert.deepEqual(R.profile(b).double,R.profile(b).base)
   }
 }
 for(const p of ['daily','even','challenge','social','skill','random','custom']){
   for(const grades of [[],[2,4,3],[2,4,3,6]]){
    const s=game(4,1,p,'d',grades),strict=['custom','skill'].includes(p)&&grades.length<4;
    assert.equal(!!R.missing(s),strict);assert.equal(R.draw(s,fixed).length,strict?0:1);
    if(!strict)assert.equal(R.validate(s,R.draw(s,fixed)),'');
    if(!strict&&['even','challenge'].includes(p)&&grades.length===3){
      const x=R.profile(s);assert.equal(x.double[1],2);assert.equal(x.double[4],3)
    }
    s.cfg.courts=[R.court('s')];assert.equal(R.missing(s),'')
   }
 }
 const list=[0,1,2,3,4,5,6,7,8,12];
 for(const k of list){
   const target=(k===0?[70,30,0,0]:k<=2?[55,25,10,10]:k<=4?[45,20,15,20]:k<=7?[35,15,20,30]:[30,15,25,30]);
   assert.deepEqual(L.weights('daily',[],k),target)
 }
 console.log('PASS 每种模式的评级门槛、带评级与空白同种子预排一致、5 阶段权重')
}
function evidence(){
 const s=game(6),teams=[[1,2],[3,4]];
 const init=R.profile(s),profile=()=>R.profile(s);
 const results=[{winner:0},{winner:1},null,[21,19],[0,0],[999,1]];
 for(const score of results)assert(R.Form.validScore(score));
 for(const score of [{winner:2},{winner:'1'},true,{},[],[0],[1.5,11],[11,1000],{winner:0,extra:1}])assert(!R.Form.validScore(score));
 for(const score of [null,[0,0],[2,2]])history(s,teams,score);
 history(s,teams,[21,1],{projected:true});history(s,teams,[21,0],{practice:true});
 assert.equal(profile().learning.games,0);assert.deepEqual(profile().double,init.base);
 history(s,teams,{winner:1});
 const w=profile();assert.equal(w.learning.only,1);assert.equal(w.learning.games,1);
 assert.deepEqual(w.count,[0,0,0,0,1]);assert.equal(w.double[1],w.double[2]);
 assert.ok(w.double[3]>w.double[1]);assert.deepEqual(w.single,init.single);
 assert.equal(w.last[4].band,-1);assert.equal(w.learning.d.experience[3],.35);
 assert.equal(R.Form.text({winner:0}),'A 胜');
 assert.equal(R.Form.text({winner:1}),'B 胜');
 const v=game(6);history(v,teams,{winner:1});
 assert.deepEqual(R.relations(v).wld[1],[0,1,0]);assert.deepEqual(R.relations(v).wld[4],[1,0,0]);
 const g=s.history.at(-1);g.score=[21,7];const a=profile();
 assert(a.double[1]-5>5-w.double[1]);assert.equal(a.learning.only,0);
 assert(R.Match.banned(a,R.Match.sig(teams),teams.flat()));
 g.score=[21,19];assert(profile().double[1]-5<a.double[1]-5);
 g.score={winner:1};assert.deepEqual(profile().double,w.double);
 g.score=null;assert.deepEqual(profile().double,init.double);
 history(s,[[3],[4]],[11,5]);assert.deepEqual(profile().double,init.double);
 assert.notDeepEqual(profile().single,init.single);
 s.cfg.formScale=0;assert.deepEqual(profile().single,init.single);
 s.cfg.formScale=null;
 const late=R.add(s,{name:'新到'},fixed+dt);assert.deepEqual(profile().learning.d.playerWeights[late.id],[70,30,0,0]);
 assert.equal(profile().single[late.id],5);assert(s.players.every(p=>!p.skill));
 const pair=game(6);
 for(let i=0;i<15;i++)history(pair,teams,[21,7]);
 const same=R.profile(pair);
 assert.equal(same.double[1],same.double[2]);assert.equal(same.double[3],same.double[4]);
 for(const row of [[[1,3],[2,5]],[[1,5],[2,4]],[[1,6],[2,3]],[[1,4],[2,6]]])history(pair,row,[21,8]);
 const split=R.profile(pair).double;
 assert(split[1]>split[2]+1);assert(split[1]>split[3]);assert(split[2]<5.5);
 const left=R.copy(pair);for(const g of left.history){g.teams.reverse();g.score.reverse()}
 assert.deepEqual(R.profile(left).double,split);
 console.log('PASS 仅胜负不算大胜、空白/平局/预测不学习、撤销重算、迟到、中途换搭档、单双打隔离')
}
function play(s,r,score){
 const now=fixed+r*dt;
 const games=R.draw(s,now),ids=games.flatMap(R.ids);
 assert.equal(games.length,s.cfg.courts.length);
 assert.equal(new Set(ids).size,ids.length);
 assert.equal(R.begin(s,games,now),'');
 for(const g of games)assert(R.finish(s,g.c,now+dt,score(g)));
 assert(gap(s.players.map(p=>p.games))<=1);
 assert(s.players.every(p=>p.peak<=2));
 return games
}
function six(){
 let different=new Set(),identified=0,top=0;
 for(const i of values(100)){
   const s=game(6,1000+i*7993);
   const id=i%6+1;
   for(let k=0;k<9;k++){
     const games=play(s,k,g=>{
       const side=g.teams.findIndex(t=>t.includes(id));
       return side===-1?[21,19]:side===0?[21,7]:[7,21]
     });
     if(k===0)different.add(R.Match.sig(games[0].teams))
   }
   assert.equal(Object.keys(R.relations(s).pairs).length,15);
   assert.equal(Object.keys(R.relations(s).opps).length,15);
   assert(s.players.every(p=>p.games===6&&p.skips===3&&p.peak===2));
   const x=R.profile(s);
   if(x.special.high===id)identified++;
   if(x.double[id]===Math.max(...Object.values(x.double)))top++
 }
 assert.equal(top,100);assert(different.size>20);
 console.log('PASS 六人 100 组 900 场，全部上 6 休 3、连打 ≤2、15 对搭档和对手，首轮不同对阵',different.size,'连续大胜者估计居首',top,'明确识别突出',identified)
}
function compare(){
 const start=performance.now(),report=[];
 for(const [n,courts,groups] of [[12,2,30],[36,6,32],[40,6,32]]){
  for(const mode of ['social','daily']){
   let played=0,worst=0,peak=0,only=0,loss=0,probes=0;
   const spans=[],diffs=[],hits=[],times=[],coverage=[],idle=[];
   for(const sample of values(groups)){
    const seed=70+sample*43111,random=rnd(seed),s=game(n,seed,mode,'d'.repeat(courts));
    const truth=values(n).map(i=>[2,3.4,5][i%3]+random()*.4);
    const bench=Array(n).fill(0);
    for(const i of values(24)){
     const tick=performance.now();
     const games=play(s,i,g=>{
       const squad=g.teams.map(t=>t.map(id=>truth[id-1]).sort((a,b)=>b-a));
       const strength=q=>q[0]*.65+q[1]*.35;
       const trueEdge=strength(squad[0])-strength(squad[1]);
       const edge=trueEdge+(random()-.5)*1.05;
       const low=21-Math.max(1,Math.min(20,Math.round(8*Math.abs(edge))));
       const choice=random();played++;
       if(i>=9){
         spans.push(gap(squad.flat()));diffs.push(Math.abs(trueEdge));
         if(low/21<.65)loss++;
         probes++
       }
       if(choice<.07)return null;
       if(choice<.22){only++;return {winner:edge>0?0:1}}
       return edge>0?[21,low]:[low,21]
     });
     times.push(performance.now()-tick);
     const ids=games.flatMap(R.ids);
     for(const j of values(n))bench[j]=ids.includes(j+1)?0:bench[j]+1;
     idle.push(Math.max(...bench));worst=Math.max(worst,gap(s.players.map(p=>p.games)));
     peak=Math.max(peak,...s.players.map(p=>p.peak))
    }
    coverage.push(Object.keys(R.relations(s).pairs).length);
    if(mode==='daily'){
      const x=R.profile(s);
      const estimate=truth.map((_,i)=>x.double[i+1]);
      const chosen=values(n).sort((a,b)=>estimate[b]-estimate[a]).slice(0,n/3);
      hits.push(chosen.filter(i=>truth[i]>=5).length/chosen.length);
      assert(s.players.every(p=>!p.skill))
    }
   }
   const round=v=>+v.toFixed(3);
   times.sort((a,b)=>a-b);
   const row={n,mode,played,only,worst,peak,wait:Math.max(...idle),span:round(mean(spans)),edge:round(mean(diffs)),
     loss:round(loss/probes),partners:round(mean(coverage)),top:hits.length?round(mean(hits)):null,p95:round(times[Math.floor(.95*times.length)])};
   console.log(JSON.stringify(row));report.push(row)
  }
  const [social,daily]=report.slice(-2);
  assert(daily.edge<social.edge&&daily.loss<social.loss&&daily.span<social.span);
 }
 const total=report.filter(r=>r.mode==='daily').reduce((n,r)=>n+r.played,0);
 assert(total>=10000);
 fs.mkdirSync('output',{recursive:true});fs.writeFileSync('output/learning.json',JSON.stringify(report,null,2));
 console.log('PASS 日常约球',total,'场，同样规模普通模式作对照，总耗时',Math.round(performance.now()-start),'ms')
}
for(const fn of [rules,evidence,six,compare])if(!process.argv[2]||process.argv[2]===fn.name)fn()
