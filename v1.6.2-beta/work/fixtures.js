'use strict';
// A slot keeps its identity through postponements, court changes and lineup repairs.
// Serial numbers describe play order, never indexes in the remaining schedule.
const Fixtures=(()=>{
  const flexible=s=>s.cfg.mode==='sync'&&s.cfg.openStart===true;
  const protectedGame=(r,g)=>!!(r.locked||g.locked||g.manual||g.deferred);
  const same=(a,b)=>a.c===b.c&&!!a.insert===!!b.insert&&JSON.stringify(a.teams)===JSON.stringify(b.teams);
  const ms=g=>g.manualMs!=null?g.manualMs:g.unclocked?0:Math.max(0,g.end-g.start);
  const timeLabel=g=>g.manualMs!=null?'手动补时':g.unclocked?'未计时':g.end!=null?'实际计时':'计时中';
  const token=g=>[g.fid,g.rev];
  function locate(s,id){
    for(const r of s.plan){
      const g=r.games.find(v=>v.fid===id);
      if(g)return {r,g}
    }
    throw Error('这场比赛已开赛或赛程已更新，请核对最新状态')
  }
  function read(s,refs){
    if(!Array.isArray(refs)||!refs.length||refs.length>6)throw Error('请选择本次要开始的场次');
    const list=refs.map(ref=>{
      if(!Array.isArray(ref)||!Number.isSafeInteger(ref[0]))throw Error('比赛编号不正确');
      const item=locate(s,ref[0]);
      if(item.g.rev!==ref[1])throw Error('该场对阵已有调整，请核对后再试');
      return item
    });
    if(list.some(x=>x.r!==list[0].r)||new Set(list.map(x=>x.g.fid)).size!==list.length)throw Error('请在同一轮中选择不重复的场次');
    return list
  }
  function identify(s,g){
    if(!g.fid)g.fid=s.nextMatch++;
    g.rev=g.rev||1;
    if(g.orig==null)g.orig=g.c;
    return g
  }
  function normalize(s){
    const games=s.history.concat(Object.values(s.running),s.plan.flatMap(r=>r.games));
    const seen=new Set(),seq=new Set();
    let next=1;
    for(const g of games){
      if(g.serial!=null){
        if(seq.has(g.serial)||g.serial>=s.serial)throw Error('实际开赛编号重复或超出范围');
        seq.add(g.serial)
      }
      if(g.fid==null)continue;
      if(!Number.isSafeInteger(g.fid)||g.fid<1||g.fid>=1e9||seen.has(g.fid))throw Error('比赛编号重复或无效');
      seen.add(g.fid);next=Math.max(next,g.fid+1)
    }
    s.nextMatch=Math.max(next,s.nextMatch||1);
    for(const g of games)identify(s,g);
    for(const p of s.players)if(p.estimatedMs==null)p.estimatedMs=0;
    s.version=13;return s
  }
  function install(s,rows){
    const previous=new Map(s.plan.map(r=>[r.round,r]));
    for(const r of rows)for(const g of r.games){
      const old=previous.get(r.round)?.games.find(a=>g.fid?a.fid===g.fid:a.c===g.c);
      if(old&&old.fid){
        g.fid=old.fid;g.orig=old.orig;
        g.rev=Math.max(g.rev||1,old.rev+(same(g,old)?0:1))
      }
      identify(s,g)
    }
    s.plan=rows;
    if(rows.length){
      s.plannedThrough=Math.max(rows[rows.length-1].round,...s.history.concat(Object.values(s.running)).filter(g=>g.sync).map(g=>g.rnd));
      if(!s.wave)s.round=rows[0].round
    }else{delete s.plannedThrough;delete s.followPlan}
  }
  // All selected games have already passed availability and revision checks.
  function consume(s,games){
    const take=new Set(games.map(g=>g.fid));
    const r=s.plan.find(row=>row.games.some(g=>take.has(g.fid)));
    if(!r||!games.every(g=>r.games.some(v=>v.fid===g.fid)))throw Error('请重新选择待赛对阵');
    for(const earlier of s.plan){
      if(earlier===r)break;
      for(const g of earlier.games)if(!g.deferred){g.deferred=true;g.rev++}
    }
    r.games=r.games.filter(g=>!take.has(g.fid));
    s.plan=s.plan.filter(q=>q.games.length);
    s.round=s.plan[0]?.round||Math.max(s.plannedThrough||0,r.round)+1;
    return r.round
  }
  function setTime(s,g,value){
    if(value!==null&&(!Number.isInteger(value)||value<1000||value>24*3600000))throw Error('实际时长需大于 0 且不超过 24 小时');
    const prev=ms(g),est=g.unclocked?(g.estimatedMs||s.cfg.duration*60000):0;
    if(value===null){
      delete g.manualMs;
      g.unclocked=!!g.recorded
    }else{g.manualMs=value;g.unclocked=false}
    const delta=ms(g)-prev,project=(g.unclocked?(g.estimatedMs||s.cfg.duration*60000):0)-est;
    for(const id of g.teams.flat()){
      const p=s.players.find(x=>x.id===id);p.ms+=delta;p.estimatedMs=Math.max(0,(p.estimatedMs||0)+project)
    }
  }
  return {flexible,protectedGame,same,ms,timeLabel,token,locate,read,identify,normalize,install,consume,setTime}
})();
if(typeof module!=='undefined')module.exports=Fixtures;
