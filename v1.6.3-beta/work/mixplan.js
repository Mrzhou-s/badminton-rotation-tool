'use strict';
// Search attendance separately from legal team splits. A five-player court has
// at most 15 attendance sets. Equal states share a future, so we keep one path.
const MixPlan=(()=>{
  const span=v=>Math.max(...v)-Math.min(...v);
  const cmp=(a,b)=>{
    for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>1e-7)return a[i]-b[i];
    return 0
  };
  function choose(s,players,cards,court,now,remaining,fit,bestSplit,rel,ordinary){
    const c=s.cfg.courts[court],clock=s.cfg.fair==='time',unit=s.cfg.duration*60000;
    const groups=new Map(),doubles=c.mode==='d';
    for(const list of [cards.doubles,cards.single])for(const g of list){
      const single=g.teams[0].length===1;
      if(!fit(c,g,single,single&&doubles))continue;
      if(!groups.has(g.mask))groups.set(g.mask,{mask:g.mask,single,options:[]});
      groups.get(g.mask).options.push(g)
    }
    const menu=Array.from(groups.values());
    if(!menu.some(x=>x.single)||!menu.some(x=>!x.single))return;
    const n=players.length,max=s.cfg.max;
    const all=players.map((p,i)=>1<<i);
    const load=players.map(p=>clock?(p.ms+(p.estimatedMs||0)+p.timeCredit)/unit:p.games+p.credit);
    const singles=players.map(p=>p.singles);
    const eligible=all.map((bit,i)=>menu.some(x=>x.single&&(x.mask&bit))?i:-1).filter(i=>i>=0);
    const initial=players.map(p=>p.streak);
    const singleCounts={};
    for(const g of s.history)if(g.teams[0].length===1){
      const k=g.teams.flat().sort((a,b)=>a-b).join('-');
      singleCounts[k]=(singleCounts[k]||0)+1
    }
    for(const x of menu){
      x.pick=x.single?x.options[0]:s.cfg.pref==='random'?x.options[0]:bestSplit(x.options);
      x.key=x.pick.teams.flat().sort((a,b)=>a-b).join('-');
      if(ordinary&&!x.single){
        const pair=t=>t.slice().sort((a,b)=>a-b).join('-');
        const same=g=>rel.splits[g.teams.map(pair).sort().join('/')]||0;
        const merit=g=>g.score-300*same(g);
        x.pick=x.options.reduce((a,b)=>merit(a)>merit(b)?a:b);
      }
      x.tiebreak=x.pick.score;
      x.count=x.single?2:4
    }
    const full=menu.length===15&&n===5;
    // In a uniform group end on the next complete 3-game block. If some can
    // only play doubles, look far enough ahead to pay down the existing gap.
    const block=full?3:n===5?7:n===7?7:6;
    const left=block-((s.history.length-(s.mixOrigin||0))%block);
    const horizon=Math.max(1,Math.min(remaining||left,full?left:9));
    const zero=all.map(()=>0);
    let beam=[{load,run:initial,skip:zero,singles,used:singleCounts,slots:0,spread:0,maxGap:0,wait:0,fatigue:0,repeat:0,first:null,tie:0}];
    for(let j=0;j<horizon;j++){
      const unique=new Map();
      for(const a of beam)for(const item of menu){
        const m=item.mask;
        let invalid=false;
        for(let i=0;i<n;i++)if((m&all[i])&&(a.run[i]>=max||(!j&&players[i].hold))){invalid=true;break}
        if(invalid)continue;
        const next=a.load.slice(),run=a.run.slice(),skip=a.skip.slice();
        const single=item.single?a.singles.slice():a.singles;
        let fatigue=a.fatigue,wait=a.wait;
        for(let i=0;i<n;i++)if(m&all[i]){
          next[i]++;run[i]++;skip[i]=0;
          if(item.single)single[i]++;
          if(run[i]>2)fatigue+=run[i]===3?1:5
        }else{
          run[i]=0;skip[i]++;
          wait+=skip[i]*skip[i]+(!j&&s.started?Math.min(5,Math.max(0,now-players[i].idle)/unit):0)
        }
        const gap=span(next),maxGap=Math.max(a.maxGap,gap),spread=a.spread+gap*gap;
        const slots=a.slots+item.count,first=a.first||item;
        const used=item.single?{...a.used,[item.key]:(a.used[item.key]||0)+1}:a.used;
        const repeat=a.repeat+(item.single?used[item.key]-1:0);
        const singleGap=span(eligible.map(i=>single[i]));
        const tie=a.tie+item.tiebreak/(1+j);
        const cost=[gap,maxGap,-slots,spread,fatigue,singleGap,repeat,wait,-first.count,-tie];
        const key=next.join(',')+'|'+run.join(',')+'|'+single.join(',');
        const prev=unique.get(key);
        if(!prev||cmp(cost,prev.cost)<0)unique.set(key,{first,load:next,run,skip,singles:single,used,slots,spread,maxGap,fatigue,wait,repeat,tie,cost})
      }
      if(!unique.size)break;
      beam=Array.from(unique.values()).sort((a,b)=>cmp(a.cost,b.cost)).slice(0,n>5?48:72)
    }
    const best=beam[0].first;
    if(best)return [{c:court,teams:best.pick.teams,insert:doubles&&best.single}]
  }
  return {choose}
})();
if(typeof module!=='undefined')module.exports=MixPlan;
