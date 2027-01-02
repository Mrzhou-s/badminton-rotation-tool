'use strict';
// Bounded projections never give unplayed games a score or change saved data.
const Horizon=(()=>{
  const depth=(n,left=Infinity)=>Math.max(1,Math.min(left||Infinity,n===7?7:n===8?8:n<=10?6:n<=12?4:n<=24?3:2));
  const spread=values=>Math.max(...values)-Math.min(...values);
  // Avoid a full wave followed by too few rested players. Compare every
  // feasible mix of doubles/singles in a stable cluster of interchangeable
  // courts; the actual match solver still applies all court and player rules.
  function capacity(s,players,courts,remaining){
    const n=players.length,m=courts.length,cap=Math.min(s.cfg.max,4);
    // When the fourth game is the only way to fill every court, compare
    // the attainable *final* counts before spending the last four rounds.
    const finish=cap===4&&remaining>0&&remaining<=cap&&n*(cap-1)<4*m*cap;
    if(m<2||n<2*m||(!finish&&n*cap>=4*m*(cap+1))||s.cfg.mode!=='sync')return;
    const limit=depth(n,remaining),unit=s.cfg.duration*60000;
    const initial=players.map(p=>s.cfg.fair==='time'?(p.ms+(p.estimatedMs||0)+p.timeCredit)/unit:p.games+p.credit);
    // Every cap + 1 consecutive rounds require at least one rest per player.
    // A full repeating window is more important than a one-round windfall.
    let states=[{load:initial,run:players.map(p=>p.streak),total:0,penalty:0,maxGap:0,steps:0,first:0}];
    const target=Math.min(n*cap,4*m*(cap+1));
    const budget=2*Math.floor(target/2);
    for(let j=0;j<limit;j++){
      const results=[];
      for(const p of states){
        const ranked=initial.map((_,i)=>i).filter(i=>p.run[i]<cap&&(j||!players[i].hold));
        ranked.sort((a,b)=>p.load[a]-p.load[b]||p.run[b]-p.run[a]||players[a].idle-players[b].idle);
        const max=Math.min(4*m,ranked.length);
        for(let size=2*m;size<=max;size+=2){
          const load=p.load.slice(),run=initial.map(()=>0);
          let fatigue=0;
          for(let k=0;k<size;k++){
            const i=ranked[k];load[i]++;run[i]=p.run[i]+1;
            if(run[i]===3)fatigue++;
            if(run[i]>3)fatigue+=12
          }
          let available=0;
          for(let i=0;i<n;i++)if(run[i]<cap)available++;
          const gap=spread(load),maxGap=Math.max(p.maxGap,gap);
          const penalty=p.penalty+gap*gap+fatigue*.5+Math.pow(size-budget/(cap+1),2)*2+
            (available<2*m?500:0);
          const total=p.total+size;
          const score=(available<2*m?1e6:0)+Math.max(0,maxGap-1)*10000+
            Math.abs(total-(j+1)*budget/(cap+1))*15+penalty;
          results.push({load,run,total,maxGap,steps:j+1,penalty,score,first:p.first||size,gap})
        }
      }
      if(!results.length)break;
      states=results.sort((a,b)=>a.score-b.score).slice(0,32)
    }
    if(!states[0].first)return;
    const best=states.sort((a,b)=>a.maxGap-b.maxGap||
      Math.max(0,a.penalty-200)-Math.max(0,b.penalty-200)||
      (remaining<=limit?a.gap-b.gap:0)||
      Math.abs(a.total-budget*a.steps/(cap+1))-Math.abs(b.total-budget*b.steps/(cap+1))||
      a.penalty-b.penalty||b.total-a.total||b.first-a.first)[0];
    return Math.max(0,Math.min(m,Math.floor((m*4-best.first)/2)))
  }

  // For wider pools compare reserve changes over the next few rounds.
  // This projection uses player indexes, including indexes 32–39.
  function evaluate(s,pool,used,horizon){
    const n=pool.length,load=[],run=[],idle=[],size=used.reduce((a,k)=>a+k,0),max=s.cfg.max;
    const unit=s.cfg.duration*60000;
    for(let i=0;i<n;i++){
      const p=pool[i];
      load[i]=s.cfg.fair==='time'?(p.ms+(p.estimatedMs||0)+p.timeCredit)/unit:p.games+p.credit;
      run[i]=p.streak;idle[i]=0
    }
    let cost=0,active=used;
    const order=pool.map((_,i)=>i);
    for(let step=0;step<horizon;step++){
      let penalty=0;
      for(let i=0;i<n;i++)if(active[i]){
        run[i]++;load[i]++;idle[i]=0;
        if(run[i]>max)penalty+=10000;
        else if(run[i]>=3)penalty+=run[i]===3?8:55
      }else{run[i]=0;penalty+=Math.max(0,++idle[i]-1)*12}
      cost+=(penalty+Math.max(0,spread(load)-1)*300)/(step+1);
      if(step+1===horizon)break;
      order.sort((a,b)=>(run[a]>=max)-(run[b]>=max)||load[a]-load[b]||idle[b]-idle[a]||run[a]-run[b]);
      active=new Uint8Array(n);
      for(let j=0;j<size;j++)active[order[j]]=1
    }
    return cost
  }
  return {depth,capacity,evaluate}
})();
if(typeof module!=='undefined')module.exports=Horizon;
