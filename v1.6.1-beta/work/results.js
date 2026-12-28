'use strict';
const Fixtures=require('./fixtures');
// Keep all calculations derived from finished games. Score edits, undo and
// renamed players therefore need no separate mutable leaderboard.
const Results=(()=>{
  const labels={M:'男子组',F:'女子组',U:'性别未设置'};
  function grouped(rows){
    // Older 1.6 hosts sent a single table without group or time fields.
    if(rows.length&&rows[0].sex==null)return [{sex:'legacy',label:'未分组',rows}];
    return Object.keys(labels).map(sex=>({sex,label:labels[sex],rows:rows.filter(r=>r.sex===sex)}))
      .filter(g=>g.rows.length)
  }
  function rankGroup(rows){
    const active=[],waiting=[],partial=new Set(),untimed=new Set();
    for(const r of rows){
      if(r.only)partial.add(r.w);
      if(r.unknown)untimed.add([r.w,r.net,r.games].join('/'));
      (r.full||r.only?active:waiting).push(r)
    }
    // Missing margins suspend tie-breaks for that win count in this group only.
    // Use the same whole seconds people see, after summing all match durations.
    const compare=(a,b)=>b.w-a.w||(partial.has(a.w)?0:
      b.net-a.net||b.games-a.games||(untimed.has([a.w,a.net,a.games].join('/'))?0:Math.floor(b.ms/1000)-Math.floor(a.ms/1000)));
    active.sort((a,b)=>compare(a,b)||a.id-b.id);
    active.forEach((r,i)=>{
      const prev=active[i-1];
      r.incomplete=partial.has(r.w);r.timeTie=untimed.has([r.w,r.net,r.games].join('/'));
      r.rank=prev&&!compare(prev,r)?prev.rank:i+1
    });
    return active.concat(waiting)
  }
  function standings(s){
    const players=new Map();
    for(const p of s.players)if(!p.hidden||p.games){
      const sex=p.sex==='M'||p.sex==='F'?p.sex:'U';
      players.set(p.id,{id:p.id,name:p.name,sex,games:0,singles:0,ms:0,unknown:0,w:0,l:0,d:0,net:0,full:0,only:0,rank:0,incomplete:false})
    }
    for(const g of s.history){
      if(g.projected)continue;
      const elapsed=Fixtures.ms(g);
      for(let i=0;i<2;i++)for(const id of g.teams[i]){
        const row=players.get(id);
        if(!row)continue;
        row.games++;
        if(g.teams[i].length===1)row.singles++;
        row.ms+=elapsed;if(g.unclocked)row.unknown++;
        if(!g.score)continue;
        const full=Array.isArray(g.score);
        const margin=full?g.score[i]-g.score[1-i]:g.score.winner===i?1:-1;
        if(full){row.full++;row.net+=margin}else row.only++;
        row[margin>0?'w':margin<0?'l':'d']++
      }
    }
    return grouped([...players.values()]).flatMap(g=>rankGroup(g.rows))
  }
  function end(s,now){
    if(s.endedAt)throw Error('活动已结束');
    if(s.wave||Object.keys(s.running).length)throw Error('请先结束场上比赛，再结束活动');
    if(!s.history.length)throw Error('还没有已完赛的比赛，可在我的活动中保留或删除草稿');
    s.endedAt=now
  }
  function resume(s,now){
    if(!s.endedAt)throw Error('活动正在进行');
    const gap=Math.max(0,now-s.endedAt);
    // Only the running wait/timeout anchors move. Historic timestamps,
    // match durations, streaks and completed rest periods stay intact.
    if(s.clock)s.clock+=gap;
    for(const p of s.players){
      if(p.status==='ready')p.idle+=gap;
      if(p.streak&&p.finished)p.finished+=gap;
      if(p.hold?.type==='clock')p.hold.until+=gap
    }
    delete s.endedAt
  }
  return {standings,grouped,labels,end,resume}
})();
if(typeof module!=='undefined')module.exports=Results;
