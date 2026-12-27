'use strict';
// Ordinary doubles rotation. The score-based profiles keep their own
// 1.5.2 evaluator, including the no-result opening rounds.
const Rotation=(()=>{
  // One value per eligible relationship. A convex cost penalises a very
  // common opponent even when the other three meetings are relatively rare.
  // Rebase on the least-used relationship to keep long sessions responsive.
  function scoring(pool,pairs,rel,x,key){
    const onlyMixed=x.open.every(c=>c.mode==='d'&&c.d.length===1&&c.d[0]==='XX');
    const partner={},opponent={},groups={};
    function add(table,group,k,n){
      (groups[group]||(groups[group]=[])).push({table,k,n:n||0})
    }
    for(const p of pairs){
      if((onlyMixed||x.paired)&&p.sex!=='X'&&p.sex!==x.paired?.[0]){partner[p.k]=0;continue}
      add(partner,x.paired?'p'+p.sex:'p',p.k,rel.pairs[p.k])
    }
    for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
      const a=pool[i],b=pool[j];
      if(a.play==='s'||b.play==='s')continue;
      const k=key(a.id,b.id);
      add(opponent,(onlyMixed||x.paired)&&a.sex===b.sex?a.sex:'o',k,rel.opps[k])
    }
    let scale=2;
    for(const group of Object.values(groups)){
      const ns=group.map(row=>row.n);
      group.low=Math.min(...ns);
      scale=Math.max(scale,Math.max(...ns)-group.low)
    }
    for(const group of Object.values(groups))for(const {table,k,n} of group){
      const d=(n-group.low)/scale;
      const raw=100-60*d-40*d*d;
      // Reserve one sixth of a multi-court rating for a first meeting.
      table[k]=x.open.length>1?(raw+(!n?20:0))/1.2:raw
    }
    const [p,o]=x.weights;
    const meet=(a,b)=>opponent[key(a,b)];
    return (teams,k1,k2,quad,split,again)=>{
      const [[a,b],[c,d]]=teams;
      const mate=Math.max(0,(partner[k1]+partner[k2])/2-(again?12:0));
      const rival=(meet(a,c)+meet(a,d)+meet(b,c)+meet(b,d))/4;
      const repeats=Math.min(4,rel.quads[quad]||0)+Math.min(3,rel.splits[split]||0)*4;
      return (p*mate+o*rival)/100-.3*repeats
    }
  }
  // Optimise nine rounds while retaining completed games.
  // Two bits identify a pair of pool positions, never player IDs.
  function six(s,pool,byMask,past,previous,profile,rel,seed,mixed){
    // A regular six-person doubles cycle never needs a fourth game,
    // including the transition from the previous nine-round cycle.
    const done=past.length,max=Math.min(3,s.cfg.max),all=63;
    const [wp,wo]=profile.weights;
    // Two partnerships and four opponents per match. In pure mixed doubles
    // two of those opponents are compulsory once the four players are chosen.
    const p=2*wp,o=mixed?2*wo:wo;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    const ids={},mates=new Int32Array(64),foes=new Int32Array(64),together=new Int32Array(64);
    pool.forEach((player,i)=>{ids[player.id]=1<<i});
    for(let i=0;i<6;i++)for(let j=i+1;j<6;j++){
      const a=pool[i].id,b=pool[j].id,k=a<b?a+'-'+b:b+'-'+a,t=(1<<i)|(1<<j);
      mates[t]=rel.pairs[k]||0;foes[t]=rel.opps[k]||0;together[t]=mates[t]+foes[t]
    }
    const benches=[];
    for(const rows of Object.values(byMask)){
      benches.push(all^rows[0].mask);
      for(const row of rows){
        const [[a,b],[c,d]]=row.teams.map(t=>t.map(id=>ids[id]));
        row.p=[a|b,c|d];row.o=[a|c,a|d,b|c,b|d];
        row.used=rel.splits[row.sig]||0
      }
    }
    // Every three rounds everyone rests once. Each pair therefore shares
    // one game, plus one more if they sit out together. Vary the bench
    // pairs before choosing sides. This avoids the old 8 / 2 / 2 trap.
    for(const row of past)for(const k of row.p.concat(row.o))together[k]--;
    const blocks=[];
    for(const a of benches)for(const b of benches){
      const c=all^a^b;
      if(!(a&b)&&byMask[all^c])blocks.push([a,b,c])
    }
    for(const a of blocks){
      // Rest positions may only move by one: no two consecutive rests or
      // run of four. With a two-game cap the rest positions cannot move.
      a.next=max===2?[a]:blocks.filter(b=>!(a[0]&b[2])&&!(a[2]&b[0]))
    }
    const limit=Math.min(3,9-done),must=[0,0,0];
    for(let i=0;i<6;i++){
      const k=Math.max(0,max-pool[i].streak);
      if(k<limit)must[k]|=1<<i
    }
    // Break ties by spreading any third consecutive games across players.
    const load=pool.map(p=>{
      let run=0,count=0;
      for(const g of s.history){
        run=g.teams.some(t=>t.includes(p.id))?run+1:0;
        if(run===3)count++
      }
      return count
    });
    function burden(bench){
      let score=0;
      for(let j=0;j<6;j++){
        let run=pool[j].streak,n=load[j];
        for(const b of bench){
          run=b&(1<<j)?0:run+1;
          if(run===3)score+=1+2*n++
        }
      }
      return score
    }
    const order=[],plans=[];
    let min=Infinity;
    function schedule(depth,options,cost,seen=0){
      for(const block of options){
        let valid=true,rested=seen;
        for(let j=0;j<3;j++){
          const i=depth+j,k=i-done,b=block[j];
          order[i]=b;
          if(k<0){if(b!==(all^past[i].mask))valid=false}
          else if(k<limit){
            if(k===0&&previous&&(b&(all^previous.mask)))valid=false;
            rested|=b;
            if(must[k]&~rested)valid=false
          }
        }
        if(!valid)continue;
        const [a,b,c]=block;
        const next=cost + together[a]++ + together[b]++ + together[c]++;
        if(next<=min){
          if(depth<6)schedule(depth+3,block.next,next,rested);
          else{
            if(next<min){min=next;plans.length=0}
            plans.push({bench:order.slice(done),tie:random()})
          }
        }
        together[a]--;together[b]--;together[c]--
      }
    }
    schedule(0,blocks,0);
    if(!plans.length)return;
    // Bound the number of split evaluations on mobile. A new unrestricted
    // game has many equivalent permutations, with 3^9 splits for each.
    const budget=Math.ceil(82000/Math.pow(mixed?2:3,9-done));
    if(plans.length>budget)plans.sort((a,b)=>a.tie-b.tie);
    let best=Infinity,early=Infinity,bias=Infinity,pick,choice,fatigue;
    // Score incomplete prefixes as well. The first rounds have little
    // history, so repeating the same player there matters more.
    const importance=Array.from({length:9},(_,i)=>Math.round(81/((i+1)*(i+1))));
    function solve(plan,k,prev,total,prefix,duplicates,adjacent){
      for(const r of byMask[all^plan[k]]){
        if(k===0)pick=r;
        const [a,b]=r.p,[c,d,e,f]=r.o;
        // Adding a use to a relationship seen n times costs n. Summing
        // these increments minimises squared deviations at fixed totals.
        const sum=total+p*(mates[a]+mates[b])+o*(foes[c]+foes[d]+foes[e]+foes[f]);
        if(sum>best)continue;
        const dupe=duplicates+r.used;
        const same=adjacent+(prev&r.bits?1:0);
        const step=prefix+sum*importance[done+k];
        if(k+1===plan.length){
          const tie=step+Math.min(p,o)*dupe*24+p*same*2;
          const lottery=fatigue+random();
          if(sum<best||sum===best&&(tie<early||tie===early&&lottery<bias)){
            best=sum;early=tie;bias=lottery;choice=pick
          }
        }else{
          mates[a]++;mates[b]++;foes[c]++;foes[d]++;foes[e]++;foes[f]++;r.used++;
          solve(plan,k+1,r.bits,sum,step,dupe,same);
          mates[a]--;mates[b]--;foes[c]--;foes[d]--;foes[e]--;foes[f]--;r.used--
        }
      }
    }
    for(const plan of plans.slice(0,budget)){
      fatigue=burden(plan.bench);
      solve(plan.bench,0,previous?.bits||0,0,0,0,0)
    }
    return choice
  }
  return {scoring,six}
})();
if(typeof module!=='undefined')module.exports=Rotation;
