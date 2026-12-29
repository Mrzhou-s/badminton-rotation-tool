'use strict';
// Synthetic data only. These fixtures do not include player exports.
const assert=require('node:assert/strict');
const R=require('./engine'),beta=require('../../v1.5-beta/work/engine'),prior=require('../../v1.5.1/work/engine');
const {performance}=require('node:perf_hooks');
const at=1800000000000;
const spread=v=>Math.max(...v)-Math.min(...v);
const templates=['MMMFFF','MFMFMF','FFFMMM','FMFFMM','FFMMMF','FMMFMF'];
function setup(E,i,sex=templates[i%templates.length],courts=1){
 const s=E.create('双打',E.defaults(),at);
 s.seed=(i*918209+3417)>>>0;
 s.cfg.pref='social';
 s.cfg.courts=Array.from({length:courts},()=>({...E.court(),d:['XX']}));
 for(const [k,x] of [...sex].entries())E.add(s,{name:'球员'+(k+1),sex:x},at);
 return s
}
function play(E,s,games,t){
 const ids=games.flatMap(E.ids);
 assert.equal(new Set(ids).size,ids.length);
 assert.equal(E.validate(s,games),'');
 for(const g of games)for(const team of g.teams)if(team.length===2){
   assert.notEqual(E.byId(s,team[0]).sex,E.byId(s,team[1]).sex)
 }
 assert.equal(E.begin(s,games,t),'');
 for(const g of games)assert(E.finish(s,g.c,t+15*E.MIN,s.cfg.pref==='social'?[21,10]:null))
}
const old=require('../../v1.5.2/work/engine');
let total=0;
function matrix(s){
 const rel=R.relations(s),p=[],o=[],same=[];
 for(const a of s.players)for(const b of s.players)if(a.id<b.id){
   const k=R.key(a.id,b.id);
   if(a.sex===b.sex)same.push(rel.opps[k]||0);
   else{p.push(rel.pairs[k]||0);o.push(rel.opps[k]||0)}
 }
 return [p,o,same].map(v=>v.sort((a,b)=>a-b))
}
function manual(s,p){
 s.cfg.pref='custom';s.cfg.weights=[p,100-p,0,0];return s
}
function advance(E,s,j,salt=0){
 const t=at+j*15*E.MIN;E.tick(s,t);
 const games=E.draw(s,t,{salt});play(E,s,games,t);
 if(E===R)total++;
 return games
}
function stable(){
 const start=performance.now(),cases=180,rounds=90,first=new Set();
 let three=0,adjacent=0;
 for(let i=0;i<cases;i++){
  const s=setup(R,i);
  s.cfg.mode=i%4===0?'free':'sync';s.cfg.rest=['skip','clock','queue'][Math.floor(i/2)%3];
  if(i%2)manual(s,50);
  const clock=s.players.map(()=>0),bench=s.players.map(()=>0);
  const preview=i%10===0?R.forecast(s,30,at).out:null;
  if(preview)assert.deepEqual(preview,R.forecast(manual(R.copy(s),50),30,at).out);
  let prev=[];
  for(let j=1;j<=rounds;j++){
   const games=advance(R,s,j-1,preview?0:i%2?j:0);
   assert.equal(games.length,1);const [g]=games;assert(!g.insert);
   if(preview&&j<=30)assert.deepEqual(preview[j-1].games,games);
   if(j===1)first.add(R.Match.sig(g.teams));
   const keys=g.teams.map(t=>R.key(...t));if(keys.some(k=>prev.includes(k)))adjacent++;prev=keys;
   const [p,o,same]=matrix(s);
   assert(spread(p)<=2&&spread(o)<=2&&spread(same)<=1,[i,j,p,o]);
   assert(spread(s.players.map(x=>x.games))<=1);
   for(const [k,x] of s.players.entries()){
     if(x.streak===3)clock[k]++;
     bench[k]=R.ids(g).includes(x.id)?0:bench[k]+1;
     assert(bench[k]<=1&&x.peak<=3);
     if(j%3===0)assert.equal(x.games,2*j/3)
   }
   if(j===5)assert(p.every(n=>n>0));
   if(j===6)assert(o.every(n=>n>0));
   if(j%18===0){
    assert.deepEqual(p,Array(9).fill(2*j/9));assert.deepEqual(o,p);
    assert.deepEqual(same,Array(6).fill(j/3))
   }
   if(j===18){
    assert.equal(new Set(s.history.map(g=>R.Match.sig(g.teams))).size,18);
    assert(clock.every(n=>n===1||n===2),clock);
    assert(clock.reduce((a,b)=>a+b,0)<=8);three+=clock.reduce((a,b)=>a+b,0)
   }
   if(j===20){assert.deepEqual(p,[4,4,4,4,4,5,5,5,5]);assert.deepEqual(o,p)}
  }
 }
 assert(first.size>=10);assert.equal(adjacent,0);
 console.log('PASS 3+3',JSON.stringify({cases,rounds,finished:cases*rounds,threeInFirst18:three,adjacent,openings:first.size,ms:Math.round(performance.now()-start)}))
}
function weights(){
 assert.deepEqual(R.Match.presets.social,[50,50,0,0]);
 const table=[];
 for(const cap of [2,3,4])for(const p of [100,75,50,25,0]){
   const s=manual(setup(R,2),p);s.cfg.max=cap;
   const early=[0,0],gap=[0,0];
   for(let j=0;j<18;j++){
     advance(R,s,j);
     matrix(s).slice(0,2).forEach((v,k)=>{early[k]+=spread(v);gap[k]=Math.max(gap[k],spread(v))});
     assert(s.players.every(x=>x.peak<=cap));
   }
   const [a,b]=matrix(s).map(spread);
   if(cap>=3)assert.deepEqual([a,b],[0,0]);
   if(p===100){assert.equal(gap[0],1);assert(early[0]<early[1])}
   if(p===0){assert.equal(gap[1],1);assert(early[0]>early[1])}
   if(cap===2&&p===50)assert.deepEqual([a,b],[3,3]);
   if(cap===2&&[0,100].includes(p))assert.deepEqual([a,b],p?[0,6]:[6,0]);
   table.push({cap,p,a,b,gap})
 }
 console.log('PASS absolute weight effects',JSON.stringify(table))
}
function versions(){
 for(const [label,E] of [['1.5 Beta',beta],['1.5.1',prior],['1.5.2',old],['1.6.2-beta',R]]){
  const gaps=[],n=60;
  for(let i=0;i<n;i++){
   const s=manual(setup(E,i),50);
   for(let j=0;j<18;j++)advance(E,s,j);
   const [p,o,same]=matrix(s);
   if(E===old||E===R){
    assert.deepEqual(p,Array(9).fill(4));
    assert.deepEqual(o,E===old?[2,2,2,2,2,2,8,8,8]:p);
    assert.deepEqual(same,Array(6).fill(6))
   }
   gaps.push(spread(o))
  }
  console.log('PASS '+label+' 18-round cross-gender opponent spread',Math.min(...gaps),Math.max(...gaps),'seeds',n)
 }
}
function rebuild(){
 const s=manual(setup(R,2,'MFMFMF'),50);
 for(let j=0;j<18;j++)advance(old,s,j);
 const past=JSON.stringify(s.history),t=at+18*15*R.MIN;
 const a=R.forecast(s,18,t);assert.equal(a.error,'');assert.equal(a.out.length,18);
 assert.equal(JSON.stringify(s.history),past);
 const locked={...a.out[2],locked:true};
 const b=R.forecast(s,18,t,[locked],12);assert.equal(b.error,'');assert.deepEqual(b.out[2].games,locked.games);
 const progress=[];
 for(let j=18;j<54;j++){
   advance(R,s,j);
   if((j+1)%9===0)progress.push(matrix(s).map(spread))
 }
 assert.deepEqual(matrix(s).map(spread),[0,0,0]);
 assert.equal(JSON.stringify(s.history.slice(0,18)),past);
 console.log('PASS old session catch-up',JSON.stringify(progress));
 const x=setup(R,1,'MMMFFF');x.rules['1-4']='ban';
 const plan=R.forecast(x,18,at);assert(!plan.error);
 for(const r of plan.out)assert(!r.games.some(g=>g.teams.some(t=>R.key(...t)==='1-4')));
 x.rules['1-4']='fix';
 const fixed=R.forecast(x,9,at);assert.equal(fixed.out.length,9);
 for(const row of fixed.out)for(const g of row.games)for(const t of g.teams)if(t.includes(1)||t.includes(4))assert.equal(R.key(...t),'1-4');
 R.hold(x,x.players[2],'away',at);
 assert(!R.draw(x,at).flatMap(R.ids).includes(3));
 console.log('PASS uneven history, forecast/lock, forbidden/fixed pairs and absence')
}
function other(){
 const rows=[[4,3,1,36],[5,3,1,45],[4,4,1,40],[5,5,1,50],[6,6,2,36],[8,8,2,32],[12,12,3,36]];
 for(const [m,f,c,n] of rows){
  const gaps=[];
  for(const E of [beta,R]){
   let sum=0;
   for(let k=0;k<8;k++){
    const s=setup(E,k,'M'.repeat(m)+'F'.repeat(f),c);
    for(let j=0;j<n;j++){
     const t=at+15*j*E.MIN,gs=E.draw(s,t);assert.equal(gs.length,c);
     assert(gs.every(g=>!g.insert));play(E,s,gs,t);
     if(E===R)total+=gs.length
    }
    const counts=R.relations(s).pairs;
    const values=Array.from({length:m*f},(_,i)=>counts[R.key(1+i%m,1+m+Math.floor(i/m))]||0);
    sum+=spread(values)/8;
    for(const sex of ['M','F']){
     assert(spread(s.players.filter(p=>p.sex===sex).map(p=>p.games))<=1)
    }
    assert(s.players.every(p=>p.peak<=s.cfg.max))
   }
   gaps.push(sum)
  }
  console.log('PASS mixed M/F/courts/rounds',[m,f,c,n].join('/'),'average gap before and after',...gaps)
 }
}
function sliders(){
 const {percentages,presets}=R.Match;
 const samples=[...Object.values(presets),[0,100,0,0],[100,0,0,0],[0,0,100,0],[0,0,0,100],[47,31,0,0],[1,2,3,4],[99,99,99,99]];
 let checks=0;
 for(const weights of samples)for(let j=0;j<4;j++)for(let v=0;v<=100;v++){
  const w=percentages(weights,j,v);assert.equal(w[j],v);
  assert(w.every(x=>Number.isInteger(x)&&x>=0&&x<=100));
  assert.equal(w.reduce((a,b)=>a+b),100);
  assert.deepEqual(percentages(w),w);
  assert.deepEqual(R.Match.config({...R.defaults(),weights:w,pref:'custom'}).weights,w);
  checks++
 }
 assert.deepEqual(percentages([70,30,0,0],0,50),[50,50,0,0]);
 assert.deepEqual(percentages([50,20,0,0]),[71,29,0,0]);
 assert.deepEqual(percentages([20,10,30,40],1,11),[20,11,30,39]);
 console.log('PASS slider percentages, inputs',checks)
}
sliders();versions();weights();rebuild();stable();other();console.log('PASS total mixed completed by 1.6.2-beta (includes comparison cases)',total);
