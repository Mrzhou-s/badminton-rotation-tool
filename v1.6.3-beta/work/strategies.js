'use strict';
const Match=require('./match');
const Strategies=(()=>{
  // The core solver owns attendance. These policies can only repartition
  // people in the same wave, with the same number and kind of courts.
  const sig=g=>Match.sig(g.teams);
  const key=(a,b)=>a<b?a+'-'+b:b+'-'+a;
  const load=(r,a,b)=>r[key(a,b)]||0;

  function fairness(x,g,rel){
    const [[a,b],[c,d]]=g.teams;
    const mate=load(rel.pairs,a,b)+load(rel.pairs,c,d);
    const opp=load(rel.opps,a,c)+load(rel.opps,a,d)+load(rel.opps,b,c)+load(rel.opps,b,d);
    const [p,o]=x.weights;
    return (2*p*mate+o*opp)/100+3*(rel.splits[sig(g)]||0)
  }
  function rate(x,g,rel){
    const m=Match.details(g.teams,x.double,x.sex);
    const recent=x.recent[sig(g)],ban=Match.banned(x,sig(g),g.teams.flat());
    const loss=100-m.balance+(recent>=3?40:0);
    return {m,loss,risk:(ban?100:0)+(m.risk===2?10:m.risk),repeat:fairness(x,g,rel)}
  }
  // Recombine two courts after a forecasted mismatch. Preserve both
  // courts' own discipline, sex restrictions and partner constraints.
  function splits(g,ids,legal,accept){
    for(let i=1;i<4;i++){
      const t={...g,teams:[[ids[0],ids[i]],ids.filter((_,j)=>j&&i!==j)]};
      if(legal(t))accept(t)
    }
  }
  function regroup(a,b,legal,evaluate){
    const ids=a.teams.flat().concat(b.teams.flat());
    for(let i=0;i<5;i++)for(let j=i+1;j<6;j++)for(let k=j+1;k<7;k++)for(let l=k+1;l<8;l++){
      const left=[ids[i],ids[j],ids[k],ids[l]];
      const right=ids.filter(v=>!left.includes(v));
      evaluate(a,b,left,right,legal)
    }
  }
  const balance={
    improve(games,x,rel,legal){
      if(!x.weights[2])return;
      const cost=g=>rate(x,g,rel);
      const grade=v=>v.risk*10000+v.loss+Math.min(14,v.repeat);
      const best=(g,ids)=>{
        let score=Infinity,winner;
        splits(g,ids,legal,t=>{
          const n=grade(cost(t));
          if(n<score){winner=t;score=n}
        });
        return {winner,score}
      };
      for(let i=0;i<games.length;i++){
        const g=games[i];
        if(g.teams[0].length!==2||!cost(g).risk)continue;
        const local=best(g,g.teams.flat());
        if(local.winner&&cost(local.winner).risk<cost(g).risk)games[i]=local.winner;
        if(!cost(games[i]).risk)continue;
        let improvement=0,pick;
        for(let j=0;j<games.length;j++){
          const h=games[j];
          if(i===j||h.teams[0].length!==2)continue;
          const a=cost(games[i]),b=cost(h);
          regroup(games[i],h,legal,(first,second,left,right)=>{
            const u=best(first,left),v=best(second,right);
            const delta=grade(a)+grade(b)-u.score-v.score;
            if(delta<=improvement) return;
            const c=cost(u.winner),d=cost(v.winner);
            // Do not turn two playable courts into a two-grade jump to
            // fix one side's score. In a tie, keep the narrower grouping.
            if(x.weights[3]&&Math.max(c.m.span,d.m.span)>=2&&
               Math.max(c.m.span,d.m.span)>Math.max(a.m.span,b.m.span))return;
            if(c.risk+d.risk<a.risk+b.risk){
              improvement=delta;pick=[j,u.winner,v.winner]
            }
          })
        }
        if(pick){games[i]=pick[1];games[pick[0]]=pick[2]}
      }
    }
  };

  // Cross two neighbouring groups only after both have had time to rotate.
  // Record deliberate exchanges separately from unavoidable wide courts.
  const levels={
    improve(s,games,x,rel,legal){
      if(games.length<2||!x.adapt)return;
      const tier={},sorted=s.players.filter(p=>p.status==='ready').map(p=>p.id).sort((a,b)=>x.double[a]-x.double[b]);
      let n=0;
      for(let i=0;i<sorted.length;i++){
        if(i&&x.double[sorted[i]]-x.double[sorted[i-1]]>.5)n++;
        tier[sorted[i]]=n
      }
      if(!n&&sorted.length>=8&&x.double[sorted[sorted.length-1]]-x.double[sorted[0]]>1.5){
        // A continuous ladder has no large gaps. Use the nearest quartet
        // boundary as a candidate split but never cut through equal levels.
        let start=0;
        for(let i=1;i<sorted.length;i++){
          if(i-start>=4&&x.double[sorted[i]]>x.double[sorted[i-1]]){start=i;n++}
          tier[sorted[i]]=n
        }
      }
      if(!n)return;
      const recent={},chances={};
      for(let i=s.history.length-1;i>=0;i--){
        const g=s.history[i];
        for(const id of g.teams.flat()){
          if((chances[id]||0)>=3)continue;
          chances[id]=(chances[id]||0)+1;
          if(g.exchange)recent[id]=true
        }
      }
      const waiting=games.map((g,i)=>{
        const ids=g.teams.flat(),group=tier[ids[0]];
        if(ids.length!==4||ids.some(k=>tier[k]!==group||recent[k]||chances[k]!==3))return;
        const quad=ids.slice().sort((a,b)=>a-b).join(',');
        if(!rel.splits[sig(g)]&&!(rel.quads[quad]>=3))return;
        return {g,i,group,ids}
      }).filter(Boolean);
      const options=[];
      for(const a of waiting)for(const b of waiting){
        if(a.group+1!==b.group)continue;
        let pick,score=Infinity;
        const choose=(g,ids,legal)=>{
          let best=Infinity,choice;
          splits(g,ids,legal,t=>{
            const z=rate(x,t,rel);
            if(z.risk||z.m.span>1.500001||z.m.balance<80||rel.splits[sig(t)])return;
            const cost=z.loss+z.repeat;
            if(cost<best){choice=t;best=cost}
          });
          return {choice,best}
        };
        regroup(a.g,b.g,legal,(g,h,left,right,ok)=>{
          if(left.filter(id=>tier[id]===a.group).length!==2)return;
          const u=choose(g,left,ok);
          if(!u.choice||u.best>=score)return;
          const v=choose(h,right,ok);
          if(u.best+v.best<score){pick=[u.choice,v.choice];score=u.best+v.best}
        });
        if(pick)options.push({a,b,pick,score})
      }
      const used=new Set();
      for(const {a,b,pick} of options.sort((u,v)=>u.score-v.score)){
        if(used.has(a.i)||used.has(b.i))continue;
        games[a.i]={...pick[0],exchange:true};
        games[b.i]={...pick[1],exchange:true};
        used.add(a.i);used.add(b.i)
      }
    }
  };
  function improve(s,games,x,rel,legal){
    if(!games.length||!x.rated||x.learning&&!x.learning.ready&&!x.learning.anchored)return games;
    // The dedicated six-player cycle already evaluates all nine matches,
    // including a lone outlier. Do not tear it apart for one local optimum.
    if(x.size===6&&x.open.length===1&&x.adapt&&!x.special.duo&&
      (x.learning||x.special.high||x.special.low||x.close))return games;
    balance.improve(games,x,rel,legal);
    if(x.target==='near')levels.improve(s,games,x,rel,legal);
    return games
  }
  return {improve}
})();
if(typeof module!=='undefined')module.exports=Strategies;
