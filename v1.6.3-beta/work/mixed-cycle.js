'use strict';
// A 3+3 mixed game has 9 possible resting pairs and two splits per pair.
// Derive the cycle once in anonymous slots, then relabel against real history.
// A partial manual draw or a change of eligibility falls back to the general solver.
const MixedCycle=(()=>{
  let model;
  const orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  const bits=(a,b,c,d)=>(1<<(3*a+b))|(1<<(3*c+d));
  function generate(){
    // Within each three-round block every player rests once. Moving a
    // rest by two positions would give a fourth game or consecutive byes.
    function rests(order,history,third){
      if(history.length===18)return [{history,third}];
      const variants=[order,[order[1],order[0],order[2]],[order[0],order[2],order[1]]];
      const output=[];
      for(const next of variants){
        const load=third.slice();
        for(let j=0;j<3;j++)if(next.indexOf(order[j])>j)load[order[j]]++;
        if(load.some(n=>n>2)||load[0]+load[1]+load[2]>5)continue;
        output.push(...rests(next,history.concat(next),load))
      }
      return output
    }
    const patterns=rests(orders[0],orders[0],[0,0,0]);
    const cards=Array.from({length:9},(_,k)=>{
      const [a,c]=orders[0].filter(i=>i!==Math.floor(k/3));
      const [b,d]=orders[0].filter(i=>i!==k%3);
      return [bits(a,b,c,d),bits(a,d,c,b)]
    });
    let best=Infinity,result;
    const table=[],used=new Int8Array(9),counts=new Int8Array(18);
    function split(bench,i,partners,opponents,score){
      if(score>=best)return;
      if(i===18){best=score;result=table.slice();return}
      const key=bench[i],pair=cards[key];
      for(let j=0;j<2;j++){
        if(used[key]&(1<<j))continue;
        const p=pair[j],o=pair[1-j];
        if(i&&(p&table[i-1]))continue;
        const a=partners|p,b=opponents|o;
        // All nine partnerships after five matches, all meetings after six.
        if(i>=4&&a!==511||i>=5&&b!==511)continue;
        let cost=0;
        for(let k=0;k<9;k++){
          if(p>>k&1)cost+=counts[k]++;
          if(o>>k&1)cost+=counts[k+9]++
        }
        table[i]=p;used[key]|=1<<j;
        split(bench,i+1,a,b,score+(18-i)*cost);
        used[key]^=1<<j;
        for(let k=0;k<9;k++){
          if(p>>k&1)counts[k]--;
          if(o>>k&1)counts[k+9]--
        }
      }
    }
    for(const m of patterns)for(const f of patterns){
      const load=m.third.concat(f.third);
      if(Math.min(...load)<1||load.reduce((a,b)=>a+b,0)>8)continue;
      const bench=m.history.map((v,i)=>v*3+f.history[i]);
      const n=new Int8Array(9);
      if(bench.some(k=>++n[k]>2))continue;
      split(bench,0,0,0,0)
    }
    if(!result)return;
    return result.map(mask=>orders[0].flatMap(i=>orders[0].filter(j=>mask>>(3*i+j)&1).map(j=>[i,j])))
  }
  function next(pool,tail,rel,seed){
    const male=pool.filter(p=>p.sex==='M'),female=pool.filter(p=>p.sex==='F');
    if(male.length!==3||female.length!==3)return;
    const i=tail.length%18;
    // Do not discard the debt in an imported or edited rotation.
    if(pool.some(p=>p.games)){
      const key=(a,b)=>a<b?a+'-'+b:b+'-'+a;
      const mates={...rel.pairs},foes={...rel.opps};
      for(const {teams} of tail.slice(0,i)){
        for(const [a,b] of teams)mates[key(a,b)]--;
        for(const a of teams[0])for(const b of teams[1])foes[key(a,b)]--
      }
      const flat=table=>male.flatMap(a=>female.map(b=>table[key(a.id,b.id)]||0));
      if([mates,foes].some(t=>new Set(flat(t)).size>1))return
    }
    const cycle=model||(model=generate());
    if(!cycle)return;
    const history=tail.slice(0,i).reverse();
    let best=Infinity,chosen;
    const prior=tail[i];
    const load={};
    for(const g of tail.slice(i,i+36)){
      g.teams.flat().forEach((id,k)=>{if(g.run?.[k]===3)load[id]=(load[id]||0)+1})
    }
    for(const m of orders)for(const f of orders){
      const pair=([u,v])=>[male[m[u]].id,female[f[v]].id];
      const same=(row,g)=>row.some(t=>{
        const [a,b]=pair(t);
        return g.teams.some(x=>x.includes(a)&&x.includes(b))
      });
      if(history.some((g,j)=>!cycle[j].every(t=>same([t],g))))continue;
      if(prior&&same(cycle[0],prior))continue;
      const teams=cycle[i].map(pair);
      const active=teams.flat();
      if(pool.some(p=>p.streak>=3&&active.includes(p.id)))continue;
      // Preserve an uninterrupted rest sequence across cycle boundaries.
      let cost=0;
      if(prior){
        for(const p of pool){
          let run=0;
          for(const g of tail.slice(i,i+3)){if(!g.teams.flat().includes(p.id))break;run++}
          for(const row of cycle){
            const on=row.some(t=>pair(t).includes(p.id));
            if(!on&&!run){cost=Infinity;break}
            run=on?run+1:0;
            if(run>3){cost=Infinity;break}
            if(run===3)cost+=1+2*(load[p.id]||0)
          }
        }
      }
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      cost+=seed/4294967296;
      if(cost<best){best=cost;chosen=teams}
    }
    return chosen
  }
  return {next}
})();
if(typeof module!=='undefined')module.exports=MixedCycle;
