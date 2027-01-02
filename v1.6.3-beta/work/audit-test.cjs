'use strict';
// Run from work/. Both engines receive identical inputs. No browser data is used.
const assert=require('node:assert/strict'),fs=require('node:fs');
const R=require('./engine'),previous=require('../../v1.6.2-beta/work/engine');
const {episode}=require('./schedule-test.cjs');
const gap=a=>a.length?Math.max(...a)-Math.min(...a):0;
const sum=a=>a.reduce((v,x)=>v+x,0);
const avg=a=>a.length?+(sum(a)/a.length).toFixed(3):null;
const breadth=(set,counts,s,grouped)=>{
  const groups={},list=[];
  for(const k of set){
    const key=grouped?k.split('-').map(i=>s.players[i-1].sex).sort().join(''):'all';
    (groups[key]??=[]).push(counts[k]||0);list.push(counts[k]||0)
  }
  return [list.length?100*list.filter(Boolean).length/list.length:null,Math.max(0,...Object.values(groups).map(gap)),gap(list)]
};
const start=1800000000000,M=60000;
function make(E,o,seed){
  const s=E.create('排场验证',E.defaults(),start);s.seed=seed;
  const {n,k=1,limit=3,format='d',pref='social',type,fair='games'}=o;
  s.cfg.courts=Array.from({length:k},(_,j)=>({...E.court(format[j]||format[0]),d:o.allow||['*'],s:o.single||'*'}));
  Object.assign(s.cfg,{pref,fair,max:limit,weights:[25,25,50,0]});
  for(let i=0;i<n;i++){
    const sex=i<(o.men??Math.ceil(n/2))?'M':'F',skill=o.level?.[i]??(type==='tier'?5.5-Math.floor(i/4)*1.5:3+(i%3)/2);
    E.add(s,{name:'P'+i,sex,skill},start)
  }
  if(type==='rules'){s.rules={'1-2':'fix','3-4':'ban','5-6':'wish'};s.players[7].play='d'}
  return s
}
function validate(E,s,games){
  const flat=games.flatMap(E.ids);
  assert.equal(new Set(flat).size,flat.length);
  assert.equal(new Set(games.map(g=>g.c)).size,games.length);
  for(const g of games){
    const c=s.cfg.courts[g.c],single=g.teams[0].length===1;
    const code=E.sexCode(g.teams.map(row=>row.map(i=>s.players[i-1])));
    assert(single?(c.s==='*'||c.s===code):(c.d.includes('*')||c.d.includes(code)));
    assert(single?(c.mode!=='d'||g.insert):c.mode!=='s'&&!g.insert);
    for(const side of g.teams)for(const id of side){
      const p=s.players[id-1];assert.equal(p.status,'ready');assert(!p.hold&&p.streak<s.cfg.max);
      assert(single?p.play!=='d'&&(!g.insert||p.insert):p.play!=='s');
      if(!single&&s.rules['1-2']==='fix'){
        if(id<3)assert(side.includes(3-id));
        assert(!side.includes(3)||!side.includes(4))
      }
    }
  }
  assert.equal(E.validate(s,games),'');
  return new Set(flat)
}
function play(E,o,seed,times){
  const s=make(E,o,seed),wait=s.players.map(()=>0),seen=new Set(),third=wait.slice(),fourth=wait.slice();
  const {n,rounds,k=1,type}=o,eligible=E.eligibility(s);
  const levels=Object.fromEntries(s.players.map(p=>[p.id,p.skill])),sex=Object.fromEntries(s.players.map(p=>[p.id,p.sex]));
  let t=start,maxGap=0,longest=0,byes=0,pauses=0,singles=0,heavy=0,close=0,scored=0,wide=0,repeat=0,count=0,spread=0,rateCount=0;
  if(o.preview){
    const mark=performance.now(),generated=E.forecast(s,rounds,t,[],o.name==='tierPreview'?0:1);
    times.push(performance.now()-mark);assert.equal(generated.error,'');assert.equal(generated.out.length,rounds);
    if(E.Fixtures)E.Fixtures.install(s,generated.out);else s.plan=generated.out
  }
  for(let r=0;r<rounds;r++){
    E.tick(s,t);
    const check=performance.now();let games=o.preview?s.plan[0].games:E.draw(s,t);
    if(!games.length){
      t+=s.cfg.mins*M;s.clock=t;E.tick(s,t);games=E.draw(s,t);pauses++
    }
    if(!o.preview)times.push(performance.now()-check);
    assert(games.length,JSON.stringify([o.name,seed,r]));
    const on=validate(E,s,games);
    if(E===R&&o.full)assert.equal(games.length,k,[o.name,r]);
    for(const [i,p] of s.players.entries()){
      if(on.has(p.id)){
        wait[i]=0;if(p.streak===2)third[i]++;if(p.streak===3)fourth[i]++;
        longest=Math.max(longest,(t-p.idle)/M)
      }else byes=Math.max(byes,++wait[i])
    }
    assert.equal(E.begin(s,games,t),'');
    const length=g=>type==='time'?7+(r*7+seed+g.c*5)%15:15;
    for(const g of games.slice().sort((a,b)=>length(a)-length(b))){
      const sig=E.Match.sig(g.teams);if(seen.has(sig))repeat++;seen.add(sig);count++;
      if(g.teams[0].length===1)singles++;
      else if(o.level||o.type==='tier'){
        const d=R.Match.details(g.teams,levels,sex);
        rateCount++;spread+=d.raw;if(d.risk>=1)heavy++
      }
      let score=null;
      if(o.scores){
        // A deterministic input to exercise re-learning, never a prediction.
        score=[[21,18],[8,21],[21,19],null,[21,13],[17,21]][(r+g.c+seed)%6];
        if(score){scored++;if(Math.abs(score[0]-score[1])/Math.max(...score)<=.1)close++;if(Math.abs(score[0]-score[1])/Math.max(...score)>.35)wide++}
      }
      E.finish(s,g.c,t+length(g)*M,score)
    }
    t+=Math.max(...games.map(length))*M;
    maxGap=Math.max(maxGap,gap(s.players.map(p=>p.games)));
    if(E===R&&o.tight)assert(maxGap<=1,[o.name,seed,r,maxGap].join('/'));
    if(E===R&&o.n===5&&o.name==='five'&&(r+1)%3===0)assert.equal(gap(s.players.map(p=>p.games)),0);
  }
  const {pairs,opps}=E.relations(s);
  const [pairPct,pairGap,pairRaw]=breadth(eligible.matches,pairs,s,!!o.allow);
  const [oppPct,oppGap,oppRaw]=breadth(eligible.opponents,opps,s,!!o.allow);
  assert.equal(sum(s.players.map(p=>p.games)),4*count-2*singles);
  if(E===R&&type==='cycle'){assert.equal(oppPct,100);assert.equal(repeat,0)}
  if(E===R&&o.name==='mixed3'){
    assert.equal(pairGap,0);assert.equal(oppGap,0);
    assert.equal(repeat,0);assert(sum(third)<=8);
    for(const a of s.players.slice(0,3))for(const b of s.players.slice(3)){
      assert.equal(pairs[E.key(a.id,b.id)],4);assert.equal(opps[E.key(a.id,b.id)],4)
    }
  }
  if(E===R&&o.name==='tierPreview'){
    assert.equal(heavy,0);
    assert.equal(gap(s.players.map(p=>p.games)),0);
    for(const g of s.history)assert(gap(E.ids(g).map(id=>levels[id]))<=1.500001);
    for(const p of s.players){
      let quiet=3;
      for(const g of s.history.filter(g=>E.ids(g).includes(p.id))){
        if(g.exchange){assert(quiet>=3);quiet=0}else quiet++
      }
    }
  }
  if(E===R&&['friends7','friends8'].includes(o.name)){
    assert.equal(pairGap,0);assert.equal(oppGap,0);assert.equal(repeat,0);
    const n=o.n===7?2:1;
    assert.equal(pairPct,100);assert.equal(oppPct,100);
    assert(Object.values(pairs).every(v=>v===n));assert(Object.values(opps).every(v=>v===2*n));
  }
  if(E===R&&o.name==='singles20'){
    assert.equal(repeat,0);assert.equal(oppGap,1);assert.equal(maxGap,1);assert.equal(byes,1)
  }
  if(E===R&&['six','women'].includes(o.name)){assert.equal(pairPct,100);assert(s.players.every(p=>p.games===6))}
  if(E===R&&o.name==='mixed42'){assert.equal(pairGap,0);assert.equal(oppGap,0)}
  if(E===R&&o.name==='four')assert.equal(seen.size,3);
  assert(s.players.every(p=>p.peak<=s.cfg.max));
  return {count,rounds,singles,pauses,finalGap:gap(s.players.map(p=>p.games)),maxGap,
    timeGap:gap(s.players.map(p=>p.ms/M)),byes,longest,peak:Math.max(...s.players.map(p=>p.peak)),
    third:sum(third),fourth:sum(fourth),thirdGap:gap(third),fourthGap:gap(fourth),
    pairPct,pairGap,pairRaw,oppPct,oppGap,oppRaw,repeat,heavy,rateCount,spread,scored,close,wide}
}
const cases=[
  {name:'four',n:4,rounds:12,N:50,full:true,tight:true},
  {name:'five',n:5,rounds:15,N:60,full:true,tight:true},
  {name:'five4',n:5,rounds:15,limit:4,N:30,full:true,tight:true},
  {name:'six',n:6,rounds:9,N:70,men:6,allow:['MM'],full:true,tight:true},
  {name:'women',n:6,rounds:9,N:70,men:0,allow:['FF'],full:true,tight:true},
  {name:'mixed2',n:6,rounds:18,N:60,limit:2,allow:['XX'],tight:true},
  {name:'mixed3',n:6,rounds:18,N:60,limit:3,allow:['XX'],tight:true},
  {name:'mixed4',n:6,rounds:18,N:60,limit:4,allow:['XX'],tight:true},
  {name:'mixed42',n:6,men:4,rounds:18,N:60,allow:['XX','MM'],tight:true},
  {name:'seven',n:7,men:5,rounds:21,N:24,level:[7,6,2.5,3,3.5,3.5,1.5],allow:['MM','XX'],pref:'even',tight:true},
  {name:'sevenCustom',n:7,men:5,rounds:21,N:24,level:[7,6,2.5,3,3.5,3.5,1.5],allow:['MM','XX'],pref:'custom',tight:true},
  {name:'friends7',n:7,rounds:21,N:30,tight:true},
  {name:'friends8',n:8,rounds:14,N:30,tight:true},
  ...[8,9,10].map(n=>({name:'double'+n,n,k:2,rounds:24,N:60,full:true,tight:true})),
  ...[8,9,10].map(n=>({name:'plan'+n,n,k:2,rounds:24,N:40,preview:true,full:true,tight:true})),
  {name:'tierPreview',n:12,k:2,type:'tier',pref:'skill',rounds:18,N:30,preview:true,men:12,full:true},
  {name:'multi',n:12,k:2,type:'tier',pref:'skill',rounds:18,N:45,full:true},
  {name:'scores',n:12,k:2,type:'tier',pref:'challenge',scores:true,rounds:18,N:25,full:true},
  {name:'asym',n:9,men:7,k:1,allow:['XX','MM'],rounds:25,N:24},
  {name:'rules',n:11,k:2,type:'rules',rounds:21,N:25},
  {name:'time',n:13,k:3,type:'time',format:'dds',fair:'time',rounds:28,N:30},
  {name:'singles20',n:20,k:6,format:'s',rounds:30,N:75,full:true},
  ...[36,37,38,39,40].map(n=>({name:'league'+n,n,k:6,rounds:42,N:78,full:true,tight:true})),
  {name:'cycle',type:'cycle',format:'s',pref:'cycle',N:37}
];
const smoke=process.argv.includes('--quick');
function run(E,o){
  const times=[],rows=[],n=smoke&&o.name!=='cycle'?2:o.N;
  for(let i=0;i<n;i++){
    const job=o.type==='cycle'?{...o,n:i+4,rounds:(i+4)*(i+3)/2}:o;
    if(smoke&&o.type==='cycle'&&i>9&&i!==36)continue;
    rows.push(play(E,job,o.name==='tierPreview'?i+1:(Math.imul(754877861,i+1)+129)>>>0,times))
  }
  times.sort((a,b)=>a-b);
  const pct=r=>+times[Math.floor((times.length-1)*r)].toFixed(3);
  const report={trials:rows.length,p50:pct(.5),p95:pct(.95),p99:pct(.99),slow:pct(1)};
  for(const key of Object.keys(rows[0])){
    const vals=rows.map(row=>row[key]).filter(x=>x!=null);
    if(['count','rounds','pauses','third','fourth','repeat','singles','rateCount','heavy','scored','close','wide','spread'].includes(key))report[key]=sum(vals);
    else if(vals.length){report[key]=avg(vals);report[key+'Max']=Math.max(...vals);report[key+'Min']=Math.min(...vals)}
  }
  return report
}
const baseline=process.argv.includes('--baseline');
const out={node:process.version,versions:['1.6.2-beta','1.6.3-beta'],tests:{}};
let total=0;
for(const o of cases){
  if(process.env.BRT_CASE&&!(new RegExp(process.env.BRT_CASE)).test(o.name))continue;
  const old=run(previous,o),cur=baseline?old:run(R,o);total+=cur.count;
  out.tests[o.name]={old,cur};
  console.log(o.name,cur.count,'gap',cur.finalGap,cur.maxGapMax,'p95',cur.p95,'total',total)
}
if(!smoke&&!process.env.BRT_CASE){
  fs.mkdirSync('output',{recursive:true});
  assert(total>=150000);
  if(baseline){fs.writeFileSync('output/baseline.json',JSON.stringify(out,null,2));console.log('Baseline',total);process.exit(0)}
  assert.equal(out.tests.double9.cur.pairPct,100);assert(out.tests.double9.cur.oppGap<=2);
  assert(out.tests.tierPreview.cur.repeat<=23*out.tests.tierPreview.cur.trials);
  out.replay={};
  for(const [tag,E] of [['1.5.3',require('../../v1.5.3/work/engine')],['1.6.2-beta',previous],['1.6.3-beta',R]]){
    const report=[];
    for(const gap of [true,false])for(const preview of [true,false]){
      const a=Array.from({length:50},(_,i)=>episode(i,gap,preview,E));
      report.push({gap,preview,n:a.length,maxGap:Math.max(...a.map(x=>x.tally[4]-x.tally[0])),singles:avg(a.map(x=>sum(x.singles)/2)),maxRun:Math.max(...a.map(x=>x.peak)),bothStops:a.filter(x=>x.stops===2).length})
    }
    out.replay[tag]=report
  }
  out.total=total;
  fs.writeFileSync('output/audit-summary.json',JSON.stringify(out,null,2))
}
console.log('PASS',total,'current and',Object.values(out.tests).reduce((n,r)=>n+r.old.count,0),'prior games, no illegal lineups or overlapping players.');
