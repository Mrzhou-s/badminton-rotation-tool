'use strict';
const R=require('./engine');
const Fixtures=require('./fixtures');

// Review, start and repair the exact same fixture on the host and on guests.
// A preview uses a copy. A reference identifies the slot AND the revision seen.
const Schedule=(()=>{
  const validModes=['keep','optimize'];
  const spread=a=>a.length?Math.max(...a)-Math.min(...a):0;
  // A same-sex opponent is mandatory in mixed doubles. Compare counts
  // inside each relationship category instead of pooling unequal quotas.
  function breakdown(s,pairs,values,keys,active=null){
    const x=R.Match.config(s.cfg),open=x.open;
    const mixed=open.length&&open.every(c=>c.mode==='d'&&c.d.length===1&&c.d[0]==='XX');
    const forced=R.fixed(s),groups={},base=pairs?'搭档':'交手';
    const byId=new Map(s.players.map(p=>[p.id,p]));
    const count=sex=>s.players.filter(p=>p.status!=='gone'&&p.sex===sex&&p.play!=='s').length;
    const balanced=mixed&&count('M')===count('F');
    let total=0,used=0;
    for(const key of keys){
      const [a,b]=key.split('-').map(id=>byId.get(+id));
      if(!a||!b||active&&(!active.has(a.id)||!active.has(b.id)))continue;
      let label=base;
      if(pairs&&forced[a.id]===b.id)label='固定搭档';
      else if(mixed&&balanced&&!pairs)label=a.sex===b.sex?'同性交手':'异性交手';
      else if(x.paired||mixed&&!pairs)label=(a.sex!==b.sex?'男女':a.sex==='M'?'男男':'女女')+base;
      const n=values[key]||0;
      (groups[label]??=[]).push(n);total++;if(n)used++
    }
    const items=Object.entries(groups).map(([label,ns])=>({label,min:Math.min(...ns),max:Math.max(...ns),gap:spread(ns),used:ns.filter(Boolean).length,total:ns.length}));
    return {total,used,gap:Math.max(0,...items.map(i=>i.gap)),items}
  }
  function inspect(s,rows=s.plan){
    const pool=R.people(s),pos=new Map(pool.map((p,i)=>[p.id,i]));
    const counts=pool.map(p=>p.games),runs=pool.map(p=>p.streak),wait=pool.map(()=>0);
    const times=pool.map(p=>p.ms+(p.estimatedMs||0)),duration=s.cfg.duration*R.MIN;
    const rel=R.relations(s),elig=R.eligibility(s),p=rel.pairs,o=rel.opps;
    let singles=0,doubles=0,added=0,peak=0,idle=0,third=0,fourth=0;
    function add(g,future){
      const players=R.ids(g);
      for(const id of players)if(pos.has(id)){
        const i=pos.get(id);counts[i]++;times[i]+=duration;wait[i]=0;
        if(future)added++;
        peak=Math.max(peak,++runs[i]);
        if(runs[i]===3)third++;
        if(runs[i]===4)fourth++
      }
      const [a,b]=g.teams;
      if(a.length===1){if(future)singles++}
      else{
        if(future)doubles++;
        for(const side of g.teams){const k=R.key(...side);p[k]=(p[k]||0)+1}
      }
      for(const x of a)for(const y of b){const k=R.key(x,y);o[k]=(o[k]||0)+1}
    }
    for(const g of R.live(s))add(g,false);
    for(const r of rows){
      if(r.pause)runs.fill(0);
      const playing=new Set(r.games.flatMap(R.ids));
      pool.forEach((v,i)=>{if(!playing.has(v.id)){runs[i]=0;idle=Math.max(idle,++wait[i])}});
      for(const g of r.games)add(g,true)
    }
    return {counts,times,min:counts.length?Math.min(...counts):0,max:counts.length?Math.max(...counts):0,
      gap:spread(counts),timeGap:spread(times),peak,idle,third,fourth,singles,doubles,added,
      pairs:breakdown(s,true,p,elig.matches,pos),opponents:breakdown(s,false,o,elig.opponents,pos)}
  }
  function resting(s){
    return s.players.filter(p=>p.hold?.type==='skip').map(p=>[p.id,p.name,p.hold.c,p.hold.after,!!p.hold.auto])
  }
  const displaced=(list,cfg)=>list.filter(item=>!cfg.courts[item[2]]||cfg.courts[item[2]].mode==='off');
  function moveRest(s,cfg,move,now=Date.now()){
    const closed=displaced(resting(s),cfg);
    if(!closed.length&&!move)return;
    if(!closed.length||JSON.stringify(closed)!==JSON.stringify(move?.before))throw Error('原场休息安排有变化，请重新核对关闭的场地');
    const {to}=move;
    if(to!=='clock'&&!R.courtIds({cfg}).includes(to))throw Error('请选择仍然开放的休息场地');
    for(const [id,,,,auto] of closed){
      const p=R.byId(s,id);
      p.hold=to==='clock'?{type:'clock',until:now+cfg.mins*R.MIN}:{type:'skip',c:to,after:s.serial-1};
      if(auto)p.hold.auto=true
    }
  }
  function impact(s){
    const changed=new Map(),open=R.courtIds(s);
    const structural={...s,running:{},players:s.players.map(p=>({...p,streak:0,hold:null}))};
    for(const r of s.plan)for(const g of r.games){
      let why=!open.includes(g.c)?'原场地已关闭':R.check(structural,g);
      if(!why&&g.insert&&s.insertPolicy==='off')why='本次活动已关闭穿插单打';
      if(!why&&r===s.plan[0]&&R.ids(g).some(id=>R.byId(s,id)?.hold&&!R.byId(s,id).hold.auto))why='球员已申请休息';
      if(why)changed.set(g.fid,{why,protected:Fixtures.protectedGame(r,g)})
    }
    return changed
  }
  function repair(s,scope,now=Date.now()){
    if(!['affected','all'].includes(scope))throw Error('请指定调整范围');
    const bad=impact(s);
    const keep=R.copy(s.plan);
    const usedCourts=R.courtIds(s);
    for(const r of keep){
      const used=new Set(r.games.filter(g=>usedCourts.includes(g.c)).map(g=>g.c));
      for(const g of r.games){
        if(bad.has(g.fid)&&Fixtures.protectedGame(r,g))return {error:'第 '+r.round+' 轮含锁定、暂缓或手动对阵，请先核对并解除保护'};
        if(scope==='affected'&&!bad.has(g.fid))g.preserve=true;
        if(!usedCourts.includes(g.c)){
          const next=usedCourts.find(c=>!used.has(c));
          if(next==null)return {error:'第 '+r.round+' 轮场地不足，请重新开放或手动调整该轮'};
          g.c=next;used.add(next)
        }
      }
    }
    // In a singles cycle, rearrange only the edges still in the draw.
    // A future protected match must never be generated again in another slot.
    if(!bad.size&&R.Match.config(s.cfg).fullCycle&&usedCourts.length===1){
      return reorderSingles(s,keep,now)
    }
    const proposal=R.forecast(s,keep.length,now,keep,0,true);
    if(proposal.error)return proposal;
    for(const [i,r] of proposal.out.entries()){
      if(r.games.length!==keep[i].games.length||r.games.some(g=>!keep[i].games.some(v=>v.c===g.c)))return {error:'第 '+r.round+' 轮无法完整补位，原表仍然保留'};
      for(const g of r.games){
        const prev=keep[i].games.find(v=>v.c===g.c);
        if(prev){g.fid=prev.fid;g.orig=prev.orig;g.rev=prev.rev}
      }
    }
    return proposal
  }
  function reorderSingles(s,rows,now){
    const {t,when}=R.project(s,now),out=[];
    t.plan=[];delete t.plannedThrough;
    let at=when;
    const pinned=r=>Fixtures.protectedGame(r,r.games[0])||r.games[0].preserve;
    const available=rows.filter(r=>!pinned(r)).map(r=>r.games[0].teams);
    for(const row of rows){
      R.tick(t,at);
      const g=row.games[0],fixed=pinned(row);
      const pick=()=>{
        if(fixed)return !R.validate(t,[g]);
        let best=Infinity,index=-1;
        for(const [i,teams] of available.entries()){
          const players=teams.map(side=>R.byId(t,side[0]));
          if(players.some(p=>R.blocked(t,p,false)))continue;
          const score=players.reduce((v,p)=>v+(s.cfg.fair==='games'?p.games+p.credit:(p.ms+p.estimatedMs+p.timeCredit)/(t.cfg.duration*R.MIN))+
            Math.min(0,(p.idle-at)/(t.cfg.duration*R.MIN))*.001+p.streak*.01,0);
          if(score<best){best=score;index=i}
        }
        if(index<0)return false;
        g.teams=available.splice(index,1)[0];return true
      };
      row.pause=!!t.clock||!pick();
      if(row.pause){
        at=t.clock=Math.max(at+t.cfg.mins*R.MIN,t.clock||0);R.tick(t,at);
        if(!pick())return {error:'第 '+row.round+' 轮暂时无法安排，已保留原表'}
      }
      delete g.preserve;t.round=row.round;
      const why=R.begin(t,[g],at);if(why)return {error:why};
      at+=t.cfg.duration*R.MIN;R.finish(t,g.c,at);
      out.push(row)
    }
    return {out,error:''}
  }
  function choices(s,game,allowExtra=false){
    const options=R.courtIds(s).map(c=>({...game,c})).filter(g=>!R.validate(s,[g],allowExtra));
    return options.sort((a,b)=>(b.c===game.c)-(a.c===game.c))
  }
  function select(s,v){
    if(!Fixtures.flexible(s))throw Error('请先在比赛节奏中开启自由开赛');
    const items=Fixtures.read(s,v.refs),row=items[0].r;
    const games=items.map(x=>R.copy(x.g));
    if(v.c!=null){
      if(games.length!==1||!R.courtIds(s).includes(v.c))throw Error('请核对实际场地');
      games[0].c=v.c
    }
    if(v.whole&&games.length!==row.games.length)throw Error('本轮比赛已变化，请重新核对');
    const why=R.validate(s,games,!!v.extra);if(why)throw Error(why);
    return {games,jump:row!==s.plan[0],row}
  }
  function start(s,v,now=Date.now()){
    R.tick(s,now);
    const {games,jump,row}=select(s,v);
    if(jump&&!validModes.includes(v.policy||s.jumpChoice))throw Error('请选择后续对阵如何处理');
    if(v.record){
      if(games.length!==1||!R.Form.validScore(v.score))throw Error('请核对要补记的场次和比分');
      if(v.manualMs!=null&&(!Number.isInteger(v.manualMs)||v.manualMs<1000||v.manualMs>86400000))throw Error('请填写 1 秒至 24 小时的时长')
    }
    if(jump){
      s.followPlan=v.policy||s.jumpChoice;
      if(v.remember)s.jumpChoice=s.followPlan
    }
    const message=R.begin(s,games,now,!!v.extra);
    if(message)throw Error(message);
    if(v.record)record(s,games[0].c,now,v.score,v.manualMs);
    return row.round
  }
  function record(s,c,now,score,manualMs){
    const g=s.running[c];g.unclocked=true;
    R.finish(s,c,now,score);
    if(manualMs!=null)Fixtures.setTime(s,g,manualMs)
  }
  function summary(s,now=Date.now(),draft=[]){
    const choices=[];
    const metric=x=>s.cfg.fair==='games'?x.gap:x.timeGap;
    const base=inspect(s,[]);
    if(!s.history.length||!metric(base)||R.shortage(s)||s.clock||R.live(s).length)return {base,choices};
    const preview=R.copy(s);
    const current=s.plan.length?s.plan:draft.length?[{round:s.round,games:draft}]:[];
    const fixed=current.length||s.cfg.mode!=='sync';
    if(fixed&&!current.length)return {base,choices};
    const sample=preview;sample.plan=[];delete sample.plannedThrough;
    const short=R.courtIds(sample).length===1&&sample.cfg.courts[R.courtIds(sample)[0]].mode==='d';
    let best=metric(base);
    for(let n=1;n<=3;n++){
      const options=[];
      if(fixed){
        if(n>current.length)break;
        const g=current[n-1].games;
        if(current[n-1].pause||R.begin(preview,g,now))break;
        now+=s.cfg.duration*R.MIN;
        for(const game of g)R.finish(preview,game.c,now);
        options.push(current.slice(0,n))
      }else options.push(R.forecast(sample,n,now).out);
      if(!fixed&&short&&s.insertPolicy!=='off'){
        // Compare consecutive singles, too. These are often the only way
        // to catch up with partners who can play doubles only.
        const t=R.copy(sample),rows=[];
        for(let i=0;i<n;i++){
          const at=now+i*t.cfg.duration*R.MIN,c=R.courtIds(t)[0];R.tick(t,at);
          const games=R.draw(t,at,{force:c});
          if(!games[0]?.insert||R.validate(t,games))break;
          rows.push({round:t.round,games,pause:false,locked:false});
          R.begin(t,games,at);R.finish(t,c,at+t.cfg.duration*R.MIN,null)
        }
        options.push(rows)
      }
      for(const rows of options){
        if(rows.length!==n||rows.some(r=>r.pause))continue;
        const count=rows.reduce((sum,r)=>sum+r.games.length,0);
        if(count>3)continue;
        const x=inspect(s,rows);
        if(metric(x)<best){
          best=metric(x);
          if(choices[choices.length-1]?.count===count)choices.pop();
          choices.push({rows,stats:x,count,fixed:!!fixed})
        }
      }
    }
    return {base,choices}
  }
  return {inspect,breakdown,resting,displaced,moveRest,impact,repair,choices,select,start,record,summary}
})();
if(typeof module!=='undefined')module.exports=Schedule;
