'use strict';
// Pre-match diagnostics only. No generated score is used as a real result.
// --compare loads the same modules at the previous public tag into ignored output.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const R=require('./engine'),seven=require('./seven-test.cjs');
const at=1800000000000,dt=15*R.MIN;
const avg=a=>+(a.reduce((n,v)=>n+v,0)/a.length).toFixed(3);
function previous(){
  const dir='output/control-beta2';
  fs.mkdirSync(dir,{recursive:true});
  for(const k of ['match','learning','form','rotation','planner','league','engine']){
    const file=k+'.js';
    fs.writeFileSync(dir+'/'+file,execFileSync('git',['show','v1.6-beta.2:v1.6-beta/work/'+file]))
  }
  return require('./'+dir+'/engine')
}
const old=process.argv.includes('--compare')?previous():null;
function roster(E,levels,count,pref,seed){
  const s=E.create('场地对照',E.defaults(),at);
  s.seed=Math.imul(seed,754877861)>>>0;
  Object.assign(s.cfg,{pref,weights:[25,25,50,0],courts:Array.from({length:count},()=>E.court())});
  for(const [i,skill] of levels.entries())E.add(s,{name:'P'+i,sex:'M',skill,play:'d',insert:false},at);
  return s
}
// Hold the measuring function constant across releases. A wrong-way
// advantage on both positions is tracked separately from the mean.
function stackedSide([[a,b],[c,d]],x){
  // One side is stronger in BOTH positions. This count does not use any
  // solver weights, quality score, risk cutoff or prediction of actual points.
  const l=id=>x.base[id],sex=id=>x.sex[id];
  const mixed=sex(a)!==sex(b)&&sex(c)!==sex(d);
  const positions=(i,j)=>mixed?(sex(i)==='M'?[l(i),l(j)]:[l(j),l(i)]):[Math.max(l(i),l(j)),Math.min(l(i),l(j))];
  const [hi,lo]=positions(a,b),[u,v]=positions(c,d);
  return (hi-u)*(lo-v)>0&&Math.min(Math.abs(hi-u),Math.abs(lo-v))>=.5
}
function sample(E,v){
  const distances=[],quality=[],coverage=[],opponents=[],durations=[];
  let peak=0,worst=0,stacked=0,oneSide=0;
  for(let seed=1;seed<=v.n;seed++){
    const s=v.levels?roster(E,v.levels,v.count,v.pref,seed):seven.init(E,{seed,...v});
    const x=E.profile(s),start=performance.now(),f=E.forecast(s,18,at);
    durations.push(performance.now()-start);
    assert.equal(f.error,'');assert.equal(f.out.length,18);
    for(const [j,r] of f.out.entries()){
      const time=at+j*dt;E.tick(s,time);
      assert.equal(r.games.length,v.count||1);
      const ids=r.games.flatMap(E.ids);
      assert.equal(new Set(ids).size,ids.length);
      assert.equal(E.begin(s,r.games,time),'');
      for(const g of r.games){
        assert.equal(g.teams[0].length,2);
        const m=R.Match.details(g.teams,x.base,x.sex);
        distances.push(Math.abs(m.edge));quality.push(m.balance);
        if(m.risk===2)stacked++;
        if(stackedSide(g.teams,x))oneSide++;
        assert(E.finish(s,g.c,time+dt,null))
      }
      const loads=s.players.map(p=>p.games);
      worst=Math.max(worst,Math.max(...loads)-Math.min(...loads));
      peak=Math.max(peak,...s.players.map(p=>p.peak))
    }
    const rel=E.relations(s);
    coverage.push(Object.keys(rel.pairs).length);opponents.push(Object.keys(rel.opps).length)
  }
  assert.ok(worst<=1&&peak<=3);
  return {n:v.n,games:distances.length,edge:avg(distances),over2:distances.filter(g=>g>2.000001).length,
    stacked,oneSide,balance:avg(quality),partners:avg(coverage),opponents:avg(opponents),gap:worst,peak,forecastMs:avg(durations)}
}
function feedback(){
  const s=roster(R,[4,4,4,4,4,4,4,4],1,'custom',83);
  const first={c:0,insert:false,teams:[[1,2],[3,4]]},sig=R.Match.sig(first.teams);
  const other={c:0,insert:false,teams:[[5,6],[7,8]]};
  s.cfg.formScale=0;
  const play=(a,points)=>{
    const now=at+s.history.length*dt;
    R.tick(s,now);assert.equal(R.begin(s,[a],now),'');assert(R.finish(s,0,now+dt,points))
  };
  play(first,[21,8]);play(other,null);
  const risk=()=>{
    const x=R.profile(s);
    assert.deepEqual(x.double,x.base,'0 does not change estimates');
    return R.Match.doubles(x,R.relations(s),first.teams,['1-2','3-4'],0,'1,2,3,4',sig,false).cost
  };
  assert.ok(risk()>0);
  assert.notEqual(R.Match.sig(R.draw(s,at+2*dt)[0].teams),sig);
  for(const score of [[21,19],{winner:0},[8,8],null]){
    s.history[0].score=score;assert.equal(risk(),0)
  }
  s.history[0].score=[21,8];s.cfg.adapt=false;assert.equal(risk(),0);
  s.cfg.adapt=true;s.cfg.weights=[25,25,0,50];assert.equal(risk(),0);
  s.cfg.weights=[25,25,50,0];assert.ok(risk()>0);
  for(let i=0;i<6;i++)play(i%2?other:{...first,teams:[[1,3],[2,4]]},null);
  assert.equal(risk(),0,'old team evidence expires');
  for(const [pref,auto] of [['even',.5],['skill',.75],['challenge',1],['custom',.5]]){
    const cfg={...s.cfg,pref,formScale:null};
    assert.equal(R.Match.config(cfg).scale,auto);
    for(const v of [0,25,50,75,100]){
      const x=R.Match.config({...cfg,formScale:v});assert.equal(x.scale,v/100);assert.equal(x.intensity,v/100)
    }
  }
  for(const pref of ['social','random']){
    s.cfg.pref=pref;
    const score=R.copy(s);score.history[0].score=null;
    assert.deepEqual(R.draw(s,at+8*dt),R.draw(score,at+8*dt));
    if(old)assert.deepEqual(R.forecast(s,9,at+8*dt).out,old.forecast(s,9,at+8*dt).out)
  }
  console.log('PASS result edits, recent matchups, opt-out, outcome levels, ordinary and random modes')
}
feedback();
const field=[2.5,2.5,3,3,3.5,3.5,4,4,4.5,5,5,5.5];
const cases={
 seven:{pref:'custom',n:100},sevenEven:{pref:'even',n:100},cross:{pref:'custom',mix:1,n:100},
 twoLeaders:{levels:[6,6,3,3,3,3],pref:'even',count:1,n:25},
 eight:{levels:[2,2.5,3,3.5,4,4.5,5,6],pref:'custom',count:1,n:25},
 twelve:{levels:field,pref:'even',count:2,n:25},
 forty:{levels:Array.from({length:40},(_,i)=>1.5+(i*7%13)*.5),pref:'even',count:6,n:12}
};
const report={};
for(const [name,v] of Object.entries(cases)){
  const after=sample(R,v),before=old?sample(old,v):null;
  console.log(name,JSON.stringify({before,after}));
  assert.equal(after.stacked,0);
  if(!v.levels){
    assert.equal(after.over2,0);
    assert.ok(after.partners>=12&&after.opponents>=17);
    assert.ok(after.edge<=1.3)
  }
  if(name==='twoLeaders')assert.equal(after.edge,0);
  if(before){
    assert.ok(after.edge<before.edge);
    assert.ok(after.oneSide<before.oneSide);
    assert.ok(after.balance>=before.balance);
    assert.ok(after.over2<=before.over2)
  }
  report[name]={before,after}
}
fs.mkdirSync('output',{recursive:true});
fs.writeFileSync('output/competitive'+(old?'-compare':'')+'.json',JSON.stringify(report,null,2));
