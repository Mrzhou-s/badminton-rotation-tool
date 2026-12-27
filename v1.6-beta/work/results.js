'use strict';
// Keep all calculations derived from finished games. Score edits, undo and
// renamed players therefore need no separate mutable leaderboard.
const Results=(()=>{
  function standings(s){
    const players=new Map();
    for(const p of s.players)if(!p.hidden||p.games){
      players.set(p.id,{id:p.id,name:p.name,games:0,w:0,l:0,d:0,net:0,full:0,only:0,rank:0,incomplete:false})
    }
    for(const g of s.history){
      if(g.projected)continue;
      for(let i=0;i<2;i++)for(const id of g.teams[i]){
        const row=players.get(id);
        if(!row)continue;
        row.games++;
        if(!g.score)continue;
        const full=Array.isArray(g.score);
        const margin=full?g.score[i]-g.score[1-i]:g.score.winner===i?1:-1;
        if(full){row.full++;row.net+=margin}else row.only++;
        row[margin>0?'w':margin<0?'l':'d']++
      }
    }
    const active=[],waiting=[],partial=new Set();
    for(const r of players.values()){
      if(r.only)partial.add(r.w);
      (r.full||r.only?active:waiting).push(r)
    }
    // Apply one comparison rule per entire win group. Pairwise exceptions
    // would make the order depend on the incoming order of the players.
    active.sort((a,b)=>b.w-a.w||(!partial.has(a.w)?b.net-a.net:0)||a.id-b.id);
    active.forEach((r,i)=>{
      const prev=active[i-1];
      r.incomplete=partial.has(r.w);
      r.rank=prev&&prev.w===r.w&&(r.incomplete||prev.net===r.net)?prev.rank:i+1
    });
    return active.concat(waiting)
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
  return {standings,end,resume}
})();
if(typeof module!=='undefined')module.exports=Results;
