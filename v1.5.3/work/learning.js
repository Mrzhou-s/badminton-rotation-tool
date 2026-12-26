'use strict';
const Match=require('./match');
// Fit the relative contribution of each player to this session's results.
// One observation is a team difference, never two independent player wins.
// A small ridge penalty keeps unobserved players neutral, and teammates who
// never separate indistinguishable. No public grade or persistent player ID.
const Learning=(()=>{
  const daily=[Match.opening,[55,25,10,10],[45,20,15,20],[35,15,20,30],[30,15,25,30]];
  function weights(pref,target,experience){
    if(!experience)return daily[0];
    const stage=experience<3?1:experience<5?2:experience<8?3:4;
    if(pref==='daily')return daily[stage];
    const share=[0,.3,.6,.85,1][stage];
    return target.map((v,i)=>daily[0][i]*(1-share)+v*share)
  }
  function fit(rows,levels,base,sex,known,policy){
    const data=new Map(),repeats=new Map();
    const experience={},variety=new Map();
    for(const {game,result} of rows){
      const teams=game.teams,one=teams[0].length===1;
      const ids=teams.flat(),sign=i=>i<ids.length/2?1:-1;
      const partners=one?ids:teams.map(t=>t.slice().sort((a,b)=>a-b).join('-'));
      const key=one?Match.sig(teams):null;
      let repeat=0;
      for(const pair of one?[key]:partners){
        const n=(repeats.get(pair)||0)+1;
        repeats.set(pair,n);repeat+=n/(one?1:2)
      }
      const certainty=result.only ? .35 : Math.min(1,Math.max(...game.score)/11);
      const weight=certainty/Math.sqrt(repeat);
      // A win without points tells us direction only. A tight game carries
      // information about closeness even though its target margin is small.
      const target=result.sign*(result.only ? .75 : Math.min(3.6,.08+4*result.ratio));
      const residual=target-Match.details(teams,base,sex).edge;
      for(let i=0;i<ids.length;i++){
        const id=ids[i];
        experience[id]=(experience[id]||0)+certainty;
        if(!variety.has(id))variety.set(id,new Set());
        variety.get(id).add(one?ids[1-i]:ids[i^1]);
        if(!data.has(id))data.set(id,{b:0,values:new Map()});
        const row=data.get(id);
        row.b+=weight*sign(i)*residual;
        for(let j=0;j<ids.length;j++){
          const k=ids[j];
          row.values.set(k,(row.values.get(k)||0)+weight*sign(i)*sign(j))
        }
      }
    }
    // Solve a sparse regularized system. Simultaneous, damped updates make
    // the result independent of the order of the players or sides.
    let prev={};
    for(let pass=0;pass<24&&data.size;pass++){
      const next={};let change=0;
      for(const [id,row] of data){
        const anchor=known.has(id),start=prev[id]||0;
        let sum=row.b;
        for(const [k,v] of row.values)if(k!==id)sum-=v*(prev[k]||0);
        const step=sum/(row.values.get(id)+(anchor?6:1.65));
        next[id]=start+.45*(step-start);
        change=Math.max(change,Math.abs(next[id]-start))
      }
      prev=next;if(change<.00001)break
    }
    const intensity=policy.intensity;
    const playerWeights={};
    for(const id of Object.keys(base).map(Number)){
      const n=experience[id]||0,partners=variety.get(id)?.size||0;
      const anchor=known.has(id);
      const support=Math.min(1,.45+n*.12,partners<=1 ? .55 : partners===2 ? .85 : 1);
      const bound=anchor?policy.cap:2.8;
      const delta=Math.min(bound,Math.max(-bound,(prev[id]||0)*support*intensity));
      levels[id]=Math.max(.5,Math.min(10,base[id]+delta));
      playerWeights[id]=weights(policy.pref,policy.weights,anchor?8:n)
    }
    return {experience,playerWeights,count:rows.length}
  }
  return {fit,weights}
})();
if(typeof module!=='undefined')module.exports=Learning;
