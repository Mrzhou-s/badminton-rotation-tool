'use strict';
// Ordinary doubles rotation. The score-based profiles keep their own
// 1.5.2 evaluator, including the no-result opening rounds.
const Rotation=(()=>{
  // One value per eligible relationship. A convex cost penalises a very
  // common opponent even when the other three meetings are relatively rare.
  // Rebase on the least-used relationship to keep long sessions responsive.
  function scoring(pool,pairs,rel,x,key,reach){
    const separate=x.open.every(c=>c.mode==='s'||!c.d.includes('*'));
    const partner={},opponent={},groups={};
    // Compare like with like. In mixed doubles each player meets one
    // opponent of each sex but can only partner the opposite sex.
    function add(table,kind,k,total,a,b){
      const type=!separate?'':a.sex===b.sex?a.sex:'X';
      const group=groups[kind+type]||(groups[kind+type]={rows:[],peers:{}});
      const n=total||0;
      for(const id of [a.id,b.id]){
        const person=group.peers[id]||(group.peers[id]={count:0,sum:0});
        person.sum+=n;person.count++
      }
      group.rows.push({table,k,n,a:a.id,b:b.id})
    }
    for(const p of pairs){
      if(reach&&!reach.matches.has(p.k)){partner[p.k]=0;continue}
      add(partner,'p',p.k,rel.pairs[p.k],p.a,p.d)
    }
    for(let i=0;i<pool.length;i++)for(let j=i+1;j<pool.length;j++){
      const a=pool[i],b=pool[j],k=key(a.id,b.id);
      if(a.play==='s'||b.play==='s'||reach&&!reach.opponents.has(k))continue;
      add(opponent,'o',k,rel.opps[k],a,b)
    }
    for(const {rows,peers} of Object.values(groups)){
      const ns=rows.map(row=>row.n),low=Math.min(...ns),scale=Math.max(2,Math.max(...ns)-low);
      for(const {table,k,n,a,b} of rows){
        const d=(n-low)/scale;
        const deficit=(peers[a].sum/peers[a].count+peers[b].sum/peers[b].count)/2-n;
        const need=Math.min(100,Math.max(0,60+36*deficit));
        const raw=.75*(100-60*d-40*d*d)+.25*need;
        table[k]=(raw+(!n?20:0))/1.2
      }
    }
    const [p,o]=x.weights;
    const meet=(a,b)=>opponent[key(a,b)]||0;
    return (teams,k1,k2,quad,split,again)=>{
      const [[a,b],[c,d]]=teams;
      const mate=Math.max(0,(partner[k1]+partner[k2])/2-(again?12:0));
      const rival=(meet(a,c)+meet(a,d)+meet(b,c)+meet(b,d))/4;
      const repeats=Math.min(4,rel.quads[quad]||0)+Math.min(3,rel.splits[split]||0)*4;
      const weaker=.24*Math.min(p,o)*Math.abs(mate-rival);
      return (p*mate+o*rival-weaker)/100-.3*repeats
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
  // Repartition the SAME players across two courts. The main search decides
  // attendance and rest. This completes its bounded shortlist by comparing
  // every legal split of the selected six or eight players, including singles.
  function twoCourts(games,pool,rel,x,key,legal,ideal){
    if(games.length!==2||!x.ordinary)return games;
    const ids=games.flatMap(g=>g.teams.flat());
    if(ids.length<6)return games;
    const types=games.map(g=>g.teams[0].length);
    // In a mixed layout only two partnerships are available. Give these
    // slightly more weight, and prefer the less frequent singles players.
    const joint=types[0]===2&&types[1]===2;
    const actual=ids.map(id=>pool.find(p=>p.id===id));
    const [p,o]=x.weights.map(v=>v/100),n=ids.length;
    const mates=[],foes=[],bits=[];
    for(let i=0;i<n;i++){
      bits[i]=1<<i;
      for(let j=0;j<i;j++){
        const k=key(ids[i],ids[j]),b=bits[i]|bits[j];
        const a=rel.pairs[k]||0,v=rel.opps[k]||0;
        const again=actual[i].prev===ids[j]||actual[j].prev===ids[i]||actual[i].after===ids[j]||actual[j].after===ids[i];
        mates[b]=p*((joint?2:2.4)*a+(joint ? .5 : .55)*a*a+(again?1:0)-(a===0?1.6:0));
        foes[b]=o*(v+(joint ? .25 : .2)*v*v-(v===0?1:0));
        // Marginal cost outside the integer band around the attainable
        // mean. Do not trade a missing partner for a mean opponent count.
        if(ideal){
          const drift=(n,m)=>n<Math.floor(m)?-1:n>=Math.ceil(m)?1:0;
          mates[b]+=p*(6*drift(a,ideal.p)+(a===0?-8:0));
          foes[b]+=o*4*drift(v,ideal.o)
        }
      }
    }
    const mask=(1<<n)-1,pairs=[];
    for(let i=0;i<n;i++)for(let j=0;j<i;j++)pairs.push([i,j,bits[i]|bits[j]]);
    const costs=[new Map(),new Map()];
    for(const [index,slot] of games.entries()){
      const rows=costs[index];
      const add=(used,a,b,cost)=>{
        if(rows.has(used)&&rows.get(used).cost<=cost)return;
        const game={c:slot.c,insert:!!slot.insert,teams:[a,b]};
        if(legal(game))rows.set(used,{game,cost})
      };
      for(let i=0;i<pairs.length;i++){
        const [a,b,u]=pairs[i];
        if(types[index]===1){
          add(u,[ids[a]],[ids[b]],foes[u]+1.35*(actual[a].singles+actual[b].singles)+(ideal?.repeat||1)*(rel.singles?.[key(ids[a],ids[b])]||0));continue
        }
        for(let j=0;j<i;j++){
          const [c,d,v]=pairs[j];if(u&v)continue;
          const same=rel.splits[[key(ids[a],ids[b]),key(ids[c],ids[d])].sort().join('/')]||0;
          const sameFour=rel.quads[[ids[a],ids[b],ids[c],ids[d]].sort((l,r)=>l-r).join(',')]||0;
          const cost=mates[u]+mates[v]+foes[bits[a]|bits[c]]+foes[bits[a]|bits[d]]+
            foes[bits[b]|bits[c]]+foes[bits[b]|bits[d]]+(joint?2:1.1)*same+.18*sameFour;
          add(u|v,[ids[a],ids[b]],[ids[c],ids[d]],cost)
        }
      }
    }
    let best=Infinity,result=games;
    for(const [used,a] of costs[0]){
      const b=costs[1].get(mask^used);
      if(b&&a.cost+b.cost<best){best=a.cost+b.cost;result=[a.game,b.game]}
    }
    return result
  }
  // Keep every court and every selected player. Up to 6 equal singles courts
  // have at most 12 players. Pair the first free player once per subproblem.
  function singles(games,rel,key){
    const ids=games.flatMap(g=>g.teams.flat()),n=ids.length;
    const edges=ids.map((a,i)=>ids.map((b,j)=>{
      const k=key(a,b),v=rel.singles[k]||0;
      return v*(v+1)+(v?3:0)+.12*(rel.opps[k]||0)
    }));
    const memo=new Map([[0,{cost:0}]]);
    function solve(mask){
      if(memo.has(mask))return memo.get(mask);
      const i=31-Math.clz32(mask&-mask),left=mask^(1<<i);
      let best={cost:Infinity};
      for(let m=left;m;m&=m-1){
        const j=31-Math.clz32(m&-m),next=solve(left^(1<<j));
        const cost=edges[i][j]+next.cost;
        if(cost<best.cost)best={i,j,cost,next};
        if(!cost)break
      }
      memo.set(mask,best);return best
    }
    let row=solve((1<<n)-1);
    return games.map(g=>{
      const {i,j}=row;row=row.next;
      return {...g,teams:[[ids[i]],[ids[j]]]}
    })
  }
  // Compare complete plans, not just the most recently changed court. The
  // nearest integer bands are the fairest attainable targets for coverage.
  function planLoss(pool,rel,x){
    const [p,o]=x.weights,opportunities=pool.length*(pool.length-1)/2;
    const totals=table=>Object.values(table).reduce((a,b)=>a+b,0);
    const coverage=table=>{
      const list=Object.values(table),holes=opportunities-list.length;
      const mean=totals(table)/opportunities;
      const delta=Math.max(0,...list)-(holes?0:Math.min(...list));
      const missed=mean>=1?holes:totals(table)-list.length;
      const spread=list.reduce((v,k)=>v+(k-mean)**2,holes*mean*mean);
      return missed*18+spread+delta**2
    };
    const a=coverage(rel.pairs)*p/100,b=coverage(rel.opps)*o/100;
    const repeats=totals(rel.singles)+totals(rel.splits)-Object.keys(rel.singles).length-Object.keys(rel.splits).length;
    return a+b+.4*Math.max(a,b)+1.5*repeats
  }
  // The same people play in precisely the same time slots. Repartitioning
  // can improve both the six-player and the eight-player waves together.
  function refine(s,rows,x,key,relations){
    if(rows.length<3||x.open.length!==2||!x.ordinary||Object.keys(s.rules).length||
       !x.open.every(c=>c.d.includes('*')&&c.s==='*')||
       s.players.some(p=>p.status==='ready'&&(p.play!=='a'||!p.insert)))return;
    const mixed=r=>r.games.length===2&&r.games[0].teams[0].length!==r.games[1].teams[0].length;
    if(!rows.some(mixed))return;
    const pool=s.players.map(p=>({id:p.id,prev:p.prev,singles:p.singles,after:0}));
    const seat=new Map(pool.map(p=>[p.id,p]));
    const base=s.history.concat(Object.values(s.running));
    const total=base.concat(rows.flatMap(r=>r.games));
    const count=pool.length*(pool.length-1)/2;
    const doubles=total.filter(g=>g.teams[0].length===2).length;
    const ideal=pool.length===s.players.filter(p=>p.status==='ready').length&&count<=2*doubles?
      {p:2*doubles/count,o:(3*doubles+total.length)/count}:null;
    let best,loss=Infinity;
    function consider(){
      if(!ideal)return;
      const measure=planLoss(pool,relations({players:pool,history:base.concat(rows.flatMap(r=>r.games))}),x);
      if(measure<loss){best=rows.map(r=>r.games);loss=measure}
    }
    consider();
    for(let pass=0;pass<(ideal?6:2);pass++){
      if(ideal)ideal.repeat=pass>=4?6:1;
      for(let i=rows.length-1;i>=0;i--){
        const row=rows[i];
        if(!(mixed(row)||ideal&&pass>=3&&row.games.length===2&&row.games.every(g=>g.teams[0].length===2))||row.locked||row.games.some(g=>g.manual||g.locked||g.deferred||g.preserve))continue;
        const others=rows.flatMap((r,j)=>j===i?[]:r.games);
        const rel=relations({players:pool,history:base.concat(others)});
        for(const [j,p] of pool.entries()){p.singles=s.players[j].singles;p.prev=s.players[j].prev;p.after=0}
        for(const [j,r] of rows.entries())if(i!==j)for(const g of r.games)for(const side of g.teams)for(const id of side){
          const p=seat.get(id),mate=side.find(k=>k!==id);
          if(!mate)p.singles++;
          if(j<i)p.prev=mate;
          else if(p.after===0)p.after=mate
        }
        row.games=twoCourts(row.games,pool,rel,x,key,()=>true,pass?ideal:null)
      }
      consider()
    }
    if(best)rows.forEach((r,i)=>{r.games=best[i]});
  }
  return {scoring,six,twoCourts,singles,refine}
})();
if(typeof module!=='undefined')module.exports=Rotation;
