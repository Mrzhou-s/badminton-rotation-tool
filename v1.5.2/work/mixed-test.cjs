'use strict';
// Synthetic data only. These fixtures do not include player exports.
const assert=require('node:assert/strict');
const R=require('./engine'),beta=require('../../v1.5-beta/work/engine'),prior=require('../../v1.5.1/work/engine');
const {performance}=require('node:perf_hooks');
const at=1800000000000;
const spread=v=>Math.max(...v)-Math.min(...v);
const sorted=p=>Object.values(p).sort((a,b)=>a-b);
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
const stamps=()=>({a:0,b:0,c:0});
let total=0;
function stable(){
 const start=performance.now(),cases=180,rounds=90;
 let peak=0,backToBack=0,smallest=9,maxRange=0;
 const first=new Set();
 for(let i=0;i<cases;i++){
  const s=setup(R,i),ck=stamps();
  s.cfg.max=2+i%2;s.cfg.mode=i%4===0?'free':'sync';
  s.cfg.rest=['skip','clock','queue'][Math.floor(i/2)%3];
  if(i%10===8)s.cfg.pref='daily';
  if(i%10===9){s.cfg.pref='custom';s.cfg.weights=[80,20,0,0]}
  const freq={},bench={},again={};let previous=[];
  for(const p of s.players)for(const q of s.players)if(p.sex==='M'&&q.sex==='F')freq[R.key(p.id,q.id)]=0;
  const snapshot=i%15===0?R.forecast(s,30,at).out:null;
  for(let j=1;j<=rounds;j++){
   const t=at+(j-1)*15*R.MIN;
   R.tick(s,t);
   const games=R.draw(s,t,{salt:snapshot?0:i%2?j:0});
   assert.equal(games.length,1);const g=games[0];
   if(snapshot&&j<=30)assert.deepEqual(snapshot[j-1].games,games);
   assert(!g.insert);if(j===1)first.add(R.Match.sig(g.teams));
   play(R,s,games,t);total++;
   const next=g.teams.map(t=>R.key(...t));
   for(const k of next){freq[k]++;if(previous.includes(k)){backToBack++;again[k]=(again[k]||0)+1}}
   previous=next;
   const counts=sorted(freq);
   assert(spread(counts)<=1,'case '+i+' round '+j+' '+counts.join('/'));
   assert(spread(s.players.map(p=>p.games))<=1);
   for(const p of s.players){
    bench[p.id]=R.ids(g).includes(p.id)?0:(bench[p.id]||0)+1;
    assert(bench[p.id]<=1);assert(p.peak<=2);
    peak=Math.max(peak,p.peak)
   }
   if(j%9===0){
     assert.equal(counts[0],j*2/9);assert.equal(counts[8],counts[0]);
     assert(s.players.every(p=>p.games===j*2/3))
   }
   if(j===9)ck.a++;
   if(j===18)ck.b++;
   if(j===20){
    assert.deepEqual(counts,[4,4,4,4,4,5,5,5,5]);ck.c++;
    smallest=Math.min(smallest,counts[0]);maxRange=Math.max(maxRange,counts[8])
   }
  }
  assert.deepEqual(sorted(again),[3,3,3]);assert.deepEqual(ck,{a:1,b:1,c:1});assert.deepEqual(R.relations(s).pairs,freq)
 }
 assert(first.size>=10);
 console.log('PASS 3+3',JSON.stringify({cases,rounds,total,peak,range20:[smallest,maxRange],backToBack,openings:first.size,ms:Math.round(performance.now()-start)}))
}
function versions(){
 for(const [label,E] of [['1.5 Beta',beta],['1.5.1',prior],['1.5.2',R]]){
  const gaps=[],n=100;
  for(let i=0;i<n;i++){
   const s=setup(E,i);
   for(let j=0;j<20;j++){
    const t=at+15*j*E.MIN;play(E,s,E.draw(s,t),t)
   }
   gaps.push(spread(Object.values(E.relations(s).pairs)))
  }
  if(E===R)assert(gaps.every(x=>x===1));
  else assert(gaps.some(x=>x>1));
  console.log('PASS '+label+' 20-round partner spread',Math.min(...gaps),Math.max(...gaps),'seeds',n)
 }
}
function rebuild(){
 const s=setup(R,2,'MFMFMF'),ids=[0,1,2].map(i=>[2*i+1,2*i+2]);
 // A synthetic uneven history. Alternate straight and crossed teams.
 for(let i=0;i<20;i++){
   const [a,b]=ids[i%3],[x,y]=ids[(i+1)%3];
   const teams=i<18&&i%2===0?[[a,b],[x,y]]:[[a,y],[x,b]];
   play(R,s,[{teams,c:0,insert:false}],at+15*i*R.MIN)
 }
 const past=JSON.stringify(s.history),t=at+20*15*R.MIN;
 const a=R.forecast(s,11,t);assert.equal(a.error,'');assert.equal(a.out.length,11);
 assert.equal(JSON.stringify(s.history),past);
 const locked={...a.out[2],locked:true};
 const b=R.forecast(s,11,t,[locked],12);assert.equal(b.error,'');assert.deepEqual(b.out[2].games,locked.games);
 for(const [i,row] of a.out.entries()){
  play(R,s,row.games,t+15*i*R.MIN);const counts=sorted(R.relations(s).pairs);
  if(i===3)assert.equal(spread(counts),1);
  if(i===6)assert.deepEqual(counts,Array(9).fill(6));
  if(i===10)assert.equal(spread(counts),1)
 }
 assert.equal(JSON.stringify(s.history.slice(0,20)),past);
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
sliders();versions();rebuild();stable();other();console.log('PASS total mixed completed (excluding before/after + history)',total);
