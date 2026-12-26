'use strict';
const R=require('./engine'), assert=require('node:assert/strict'),fs=require('node:fs');
const t=1800000000000,minutes=R.MIN;
const report={bySize:{},unrestricted:0,singles:0,restricted:0,edits:0};
function create(n,pref,seed,courts='dddddd'){
  const s=R.create('大场测试',R.defaults(),t);
  s.seed=seed;s.cfg.pref=pref;s.cfg.courts=Array.from(courts,c=>R.court(c));
  for(let i=1;i<=n;i++)R.add(s,{name:'球友'+i,skill:2+(i*7+seed)%9*.5,sex:i%2?'M':'F'},t);
  return s
}
function play(s,games,time,score=false){
  const roster=games.flatMap(R.ids);
  assert.equal(new Set(roster).size,roster.length);
  assert.equal(R.begin(s,games,time),'');
  for(const g of games)R.finish(s,g.c,time+s.cfg.duration*minutes,score?[21,8+g.c*2]:null);
  return time+s.cfg.duration*minutes
}
function checkCapacity(){
  for(let n=36;n<=40;n++){
    const data=report.bySize[n]={min:999,max:0,maxStreak:0,worstGap:0,minCourts:6,maxBenched:0,rounds:0};
    for(const [j,pref] of ['social','daily','even','skill','challenge','random','custom','social'].entries()){
      const s=create(n,pref,1337+j*177);
      if(j===6)s.cfg.max=2;
      if(j===7)s.cfg.fair='time';
      const e=R.eligibility(s);
      assert.equal(e.matches.size,n*(n-1)/2);
      assert.equal(e.opponents.size,e.matches.size);
      assert.equal(e.counts.c5,n*(n-1)*(n-2)*(n-3)/8);
      const wait=s.players.map(()=>0);
      let at=t;
      for(let r=1;r<=45;r++){
        const games=R.draw(s,at);
        assert.equal(games.length,6);
        assert(games.every(g=>g.teams[0].length===2&&!g.insert));
        data.minCourts=Math.min(data.minCourts,games.length);
        const active=new Set(games.flatMap(R.ids));assert.equal(active.size,24);
        s.players.forEach((p,k)=>{wait[k]=active.has(p.id)?0:wait[k]+1});
        data.maxBenched=Math.max(data.maxBenched,...wait);
        at=play(s,games,at,j>0);
        const totals=s.players.map(p=>p.games);
        const min=Math.min(...totals),max=Math.max(...totals);
        data.maxStreak=Math.max(data.maxStreak,...s.players.map(p=>p.peak));
        data.worstGap=Math.max(data.worstGap,max-min);
        assert(max-min<=1,[n,j,r,min,max].join(','));
        if(24*r%n===0)assert(totals.every(k=>k===24*r/n));
        data.rounds++;report.unrestricted+=games.length
      }
      data.min=Math.min(data.min,...s.players.map(p=>p.games));
      data.max=Math.max(data.max,...s.players.map(p=>p.games))
    }
    assert.equal(data.maxStreak,2);
    console.log(n,JSON.stringify(data))
  }
}
function restricted(){
  for(const n of [36,37,38,39,40]){
    for(const rule of ['XX','MM FF','MX FX','MF','MM,XX FF,XX']){
      const s=create(n,'daily',n+rule.length);
      const rules=rule.split(' ');
      s.cfg.courts.forEach((c,i)=>c.d=rules[i%rules.length].split(','));
      let at=t;
      for(let k=0;k<9;k++){
        const gs=R.draw(s,at);
        assert.equal(gs.length,6,JSON.stringify([n,rule,k,gs.length]));
        assert(gs.every(g=>R.ids(g).length===4));
        at=play(s,gs,at,true);report.restricted+=gs.length
      }
    }
  }
  for(let n=21;n<=40;n++)for(let k=1;k<=6;k++){
    const s=create(n,k%2?'even':'social',n*k,'dasdds'.slice(0,k));
    s.cfg.mode=k%2?'sync':'free';
    s.rules={'1-2':'fix','3-4':'ban','32-33':'wish'};
    if(n<33)delete s.rules['32-33'];
    s.players[6].play='s';s.players[11].play='d';
    s.cfg.courts[0].d=['XX','MF'];
    if(k>2)s.cfg.courts[2].s='F';
    const e=R.eligibility(s);
    assert(!e.matches.has('1-3')&&!e.matches.has('3-4')&&!e.matches.has('1-7'));
    let at=t;
    for(let r=0;r<10;r++){
      if(r===1)R.hold(s,s.players[n-1],'away',at);
      if(r===2)R.hold(s,s.players[5],'skip',at);
      if(r===3)R.hold(s,s.players[n-1],'resume',at);
      if(r===5)R.hold(s,s.players[3],'gone',at);
      if(r===7){s.players[3].hidden=true;R.add(s,{name:'晚到',skill:4,sex:'M'},at)}
      const games=R.draw(s,at);
      assert(games.length>0);
      at=play(s,games,at,r%3===0);report.edits+=games.length;
      assert(s.players.every(p=>p.peak<=3))
    }
  }
  const a=create(40,'even',823,'dddddd');
  a.cfg.mode='free';const start=R.draw(a,t);assert.equal(R.begin(a,start,t),'');
  R.finish(a,2,t+minutes*9,[21,14]);
  const next=R.draw(a,t+minutes*9);assert.deepEqual(next.map(g=>g.c),[2]);
  assert.equal(R.validate(a,next),'');
  assert(!next.flatMap(R.ids).some(id=>R.occupied(a).has(id)));
  const s=create(40,'social',406);
  const f=R.forecast(s,30,t);
  assert(!f.error);assert.equal(f.out.flatMap(r=>r.games).length,180);
  f.out[10].locked=true;
  const locked=R.forecast(s,30,t,f.out,30);
  assert.equal(locked.error,'');assert.deepEqual(locked.out[10].games,f.out[10].games);
  for(const n of [21,31,32,33,36,37,38,39,40]){
    const a=create(n,'social',444,'s');
    const all=R.forecast(a,n*(n-1)/2,t);
    assert.equal(all.error,'');const pairs=new Set(all.out.flatMap(r=>r.games.map(g=>R.key(...R.ids(g)))));
    assert.equal(pairs.size,n*(n-1)/2);report.singles+=pairs.size
  }
}
function run(){
  const start=performance.now();
  checkCapacity();restricted();
  report.elapsed=Math.round(performance.now()-start);
  console.log('PASS',JSON.stringify(report));
  fs.mkdirSync('output',{recursive:true});
  fs.writeFileSync('output/large-report.json',JSON.stringify(report,null,2))
}
run();
