'use strict';
const Match=require('./match');
const Rotation=require('./rotation');
const Planner=(()=>{
  const pair=(a,b)=>a<b?a+'-'+b:b+'-'+a;
  const shuffle=(a,seed)=>{
    for(let j=a.length-1;j>0;j--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const i=seed%(j+1);[a[j],a[i]]=[a[i],a[j]]
    }
    return a
  };
  // For an odd roster, alternate edges of each Hamiltonian cycle.
  // Every n matches everyone plays twice, with at most one game of skew.
  function circle(ids){
    const a=ids.slice(),out=[];
    if(a.length%2){
      const fixed=a.pop(),n=a.length;
      for(let i=0;i<n/2;i++){
        const path=[fixed,a[i]];
        for(let j=1;j<n/2;j++)path.push(a[(i-j+n)%n],a[(i+j)%n]);
        path.push(a[i+n/2]);
        for(let k=0;k<=n;k++){
          const j=k*2%(n+1);
          out.push([path[j],path[(j+1)%(n+1)]])
        }
      }
      return out
    }
    for(let k=0;k<a.length-1;k++){
      for(let j=0;j<a.length/2;j++){
        const x=a[j],y=a[a.length-1-j];
        if(x!=null&&y!=null)out.push([x,y])
      }
      a.splice(1,0,a.pop())
    }
    return out
  }
  function singles(s){
    const roster=s.players.filter(p=>p.status!=='gone'&&p.play!=='d');
    const rules=s.cfg.courts.filter(c=>c.mode==='s').map(c=>c.s);
    const accepts=(x,y)=>rules.some(r=>r==='*'||x!=='U'&&y!=='U'&&(x===y?x===r:r==='X'));
    const sex={},count={};
    for(const p of roster)sex[p.id]=p.sex;
    for(const g of s.history)if(g.teams[0].length===1){
      const k=pair(g.teams[0][0],g.teams[1][0]);
      count[k]=(count[k]||0)+1
    }
    const eligible=roster.filter(p=>roster.some(q=>q!==p&&accepts(p.sex,q.sex)));
    const ids=shuffle(eligible.map(p=>p.id),s.seed);
    const all=circle(ids).filter(([a,b])=>accepts(sex[a],sex[b]));
    const min=all.length?Math.min(...all.map(([a,b])=>count[pair(a,b)]||0)):0;
    const complete=all.length>0&&min>0&&all.every(([a,b])=>count[pair(a,b)]===min);
    const rounds=complete?min-1:min;
    const remaining=all.filter(([a,b])=>(count[pair(a,b)]||0)===min);
    return {all,remaining,count,min,total:all.length,done:complete?all.length:all.length-remaining.length,round:rounds+1}
  }
  // An even round uses disjoint pairs. Odd rounds use two such blocks
  // separated by the one edge that joins the two halves of the cycle.
  // Shuffle only inside a block. Arbitrary tie-breaking can create a
  // two-game lead even when no opponent is repeated.
  function cyclic(s,pool,open,salt){
    const data=singles(s),ready=new Map(pool.map(p=>[p.id,p]));
    const members=new Set(data.all.flat()),n=members.size;
    const same=open.every(i=>s.cfg.courts[i].s===s.cfg.courts[open[0]].s);
    const stable=same&&data.total===n*(n-1)/2&&n>=2&&s.cfg.fair==='games'&&[...members].every(i=>ready.has(i));
    let choices=data.remaining.filter(([a,b])=>ready.has(a)&&ready.has(b));
    if(stable){
      const half=Math.floor(n/2),step=(data.total-data.remaining.length)%(n%2?n:half);
      const length=step<half?half-step:step===half?1:n-step;
      if(salt&&length>1){
        const block=shuffle(choices.slice(0,length),s.seed+salt+data.done);
        choices=block.concat(choices.slice(length))
      }
      const used=new Set(),games=[];
      for(const [a,b] of choices){
        if(used.has(a)||used.has(b))break;
        games.push({c:open[games.length],teams:[[a],[b]],insert:false});
        used.add(a);used.add(b);
        if(games.length===open.length)break
      }
      return games
    }
    if(open.length>1)return; // The general solver coordinates different restrictions.
    if(!choices.length&&s.players.some(p=>p.status==='away'||p.hold&&!p.hold.auto)){
      // Keep a temporarily absent player's unfinished meetings in the cycle.
      // If *only* those remain, let the players present continue.
      const available=data.all.filter(([a,b])=>ready.has(a)&&ready.has(b));
      const min=Math.min(...available.map(u=>data.count[pair(...u)]||0));
      choices=available.filter(u=>(data.count[pair(...u)]||0)===min)
    }
    if(!choices.length)return [];
    const score=id=>{
      const p=ready.get(id);
      return s.cfg.fair==='games'?p.games+p.credit:(p.ms+p.timeCredit)/(60000*s.cfg.duration)
    };
    const cost=([a,b])=>score(a)+score(b);
    const time=([a,b])=>ready.get(a).idle+ready.get(b).idle;
    if(salt)shuffle(choices,s.seed+salt);
    choices.sort((u,v)=>cost(u)-cost(v)||time(u)-time(v));
    const [a,b]=choices[0];
    return [{c:open[0],teams:[[a],[b]],insert:false}]
  }
  // Explore all ways to divide six into three rotating bench pairs.
  // Each bench pair leaves one quartet with up to three legal team splits.
  const partitions=[];
  function divide(left,groups){
    if(!left.length){partitions.push(groups);return}
    for(const i of left.slice(1)){
      divide(left.filter(x=>x!==left[0]&&x!==i),groups.concat([(1<<left[0])|(1<<i)]))
    }
  }
  divide([0,1,2,3,4,5],[]);
  const orders=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
  function sequences(list,prefix,allowReuse){
    if(!list?.length)return [];
    const out=[];
    for(const a of list)for(const b of list)for(const c of list){
      if(!allowReuse&&list.length>1&&(a===b||b===c||list.length===3&&a===c))continue;
      const seq=[a,b,c];
      if(prefix.every((v,i)=>v===seq[i]))out.push(seq)
    }
    return out
  }
  // In mixed doubles, two players who rest together meet twice as often.
  // Alternating the two possible splits of each quartet locks in this bias.
  // Adding one use of a pair used n times increases n*(n-1)/2 by n.
  // Minimise that cost for the whole cycle, then for its prefixes so that
  // finishing early is fair too. Already played games are counted only once.
  function mixedCost(counts,seq,done,last,repeat,shared){
    const used=counts.slice(),runs=shared.map(i=>repeat[i]);
    const immediate=(seq[done].bits&last)?1:0;
    let total=0,prefix=0,backToBack=0;
    for(let i=done;i<seq.length;i++){
      const r=seq[i],same=r.bits&last;
      total+=used[r.a]+used[r.b];
      used[r.a]++;used[r.b]++;
      prefix+=total;
      if(same){
        backToBack++;
        runs[i%3]++
      }
      last=r.bits
    }
    // A pair that stays on court across the cycle boundary can repeat
    // there. Count that risk before sharing rematches among the three pairs.
    const boundary=(last>>shared[0])&1;
    return [total,prefix,backToBack+boundary,Math.max(...runs)-Math.min(...runs),backToBack,immediate]
  }
  function six(s,pool,c,cards,profile,seed,rel){
    if(pool.length!==6||s.cfg.max<2||pool.some(p=>p.play==='s'||p.hold&&!p.hold.auto||p.restNext))return;
    const idx={},byMask={},bySig={},pairBits={};let next=1;
    const rookie=profile.special.low,duo=profile.special.duo;
    pool.forEach((p,i)=>{idx[p.id]=i});
    for(const card of cards){
      const teams=card.teams;
      const keys=teams.map(([a,b])=>pair(a,b));
      for(const k of keys)if(!pairBits[k]){pairBits[k]=next;next<<=1}
      const row={teams,mask:card.mask,rookie:rookie&&teams.some(t=>t.includes(rookie)),tough:profile.tough(teams),
        paired:duo&&keys.includes(pair(...duo)),
        bits:pairBits[keys[0]]|pairBits[keys[1]],
        sig:Match.sig(teams),value:card.quality||0,special:card.special||0,ban:card.ban,risk:card.risk};
      (byMask[row.mask]||(byMask[row.mask]=[])).push(row);
      bySig[row.sig]=row
    }
    // Preserve the 1.5.2 mixed cold start of the score-based profiles.
    // Ordinary mode instead evaluates both relationship matrices below.
    const mixed=Object.keys(pairBits).length===9&&cards.every(g=>g.code==='XX')&&!Object.keys(s.rules).length;
    const balance=mixed&&!profile.ordinary&&!profile.rated&&profile.weights[0]>=profile.weights[1];
    let counts,repeated,last=0;
    if(balance){
      counts=[];
      for(const k of Object.keys(pairBits))counts[31-Math.clz32(pairBits[k])]=rel.pairs[k]||0;
      repeated=counts.map(()=>0);
      for(const row of Object.values(bySig)){
        row.a=31-Math.clz32(row.bits&-row.bits);
        row.b=31-Math.clz32(row.bits)
      }
      for(const g of s.history){
        const mask=g.teams[0].length===2?g.teams.reduce((bits,t)=>bits|pairBits[pair(...t)],0):0;
        for(let same=last&mask;same;same&=same-1)repeated[31-Math.clz32(same&-same)]++;
        last=mask
      }
    }
    // Retain the already played prefix. A roster change or manual intervention
    // may make a full cycle infeasible. The general solver then takes over.
    const tail=[];
    for(let j=s.history.length-1;j>=0;j--){
      const g=s.history[j];
      if(g.c!==c||g.teams[0].length!==2||g.teams.flat().some(x=>idx[x]===undefined))break;
      tail.push(g)
    }
    const done=tail.length%9;
    const past=tail.slice(0,done).reverse().map(g=>bySig[Match.sig(g.teams)]);
    if(past.some(g=>!g))return;
    const before=pool.map((p,i)=>p.games+p.credit-past.filter(g=>g.mask&(1<<i)).length);
    if(Math.max(...before)-Math.min(...before)>.01)return;
    if(s.cfg.fair==='time'&&Math.max(...pool.map(p=>p.ms+p.timeCredit))-Math.min(...pool.map(p=>p.ms+p.timeCredit))>s.cfg.duration*90000)return;
    if(profile.ordinary){
      if(Object.values(s.rules).includes('wish'))return; // General solver includes explicit preferences.
      const previous=tail.length?bySig[Match.sig(tail[0].teams)]:null;
      const best=Rotation.six(s,pool,byMask,past,previous,profile,rel,seed,mixed);
      if(best)return [{c,teams:best.teams,insert:false}];
      return
    }
    const cache={},prev=pool.map(p=>p.streak);
    let best=-Infinity,choice,bestCost;
    const bits=n=>{let k=0;for(;n;n&=n-1)k++;return k};
    for(const split of partitions){
      const groups=split.map(m=>63^m);
      if(groups.some(m=>!byMask[m])||past.some((g,i)=>g.mask!==past[i%3].mask||!groups.includes(g.mask)))continue;
      for(const ord of orders){
        const [u,v,w]=ord.map(i=>groups[i]);
        if(done&&past[0].mask!==u||done>=2&&past[1].mask!==v||done>=3&&past[2].mask!==w)continue;
        const masks=[u,v,w];
        let ok=true;
        for(let i=0;i<6;i++){
          if(masks[done%3]&(1<<i)&&prev[i]+(masks[(done+1)%3]&(1<<i)?2:1)>2){ok=false;break}
        }
        if(!ok)continue;
        // Each adjacent pair of quartets shares one man and one woman.
        const shared=balance&&masks.map((m,i)=>{
          const both=m&masks[(i+2)%3];
          const [a,b]=pool.filter((p,j)=>both&(1<<j));
          return 31-Math.clz32(pairBits[pair(a.id,b.id)])
        });
        const choices=masks.map(m=>cache[m]||(cache[m]=sequences(byMask[m],past.filter(g=>g.mask===m),mixed)));
        for(const a of choices[0])for(const b of choices[1])for(const d of choices[2]){
          const seq=[a[0],b[0],d[0],a[1],b[1],d[1],a[2],b[2],d[2]];
          const first=seq[done];
          if(balance){
            const cost=mixedCost(counts,seq,done,last,repeated,shared);
            const delta=bestCost?cost.findIndex((v,i)=>v!==bestCost[i]):-1;
            if(delta>=0){
              if(cost[delta]>bestCost[delta])continue;
              best=-Infinity
            }
            bestCost=cost
          }
          let seen=0,score=0,previous=0,hard=false,paired=0;
          for(let i=0;i<9;i++){
            const r=seq[i];seen|=r.bits;if(r.paired&&++paired>1)score-=50000;
            score+=bits(seen)*14;
            if(i>=done){
              score+=r.special+r.value*(i===done?1:.25)-r.risk*500;
              if(previous&r.bits)score-=50;
              if(hard&&r.tough)score-=240
            }
            if(r.rookie)hard=r.tough;
            previous=r.bits
          }
          // First maximize distinct legal partners, then improve weak games.
          score+=bits(seen)*1e5-(first.ban?1e7:0);
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          score+=seed/4294967296;
          if(score>best){best=score;choice=first}
        }
      }
    }
    if(choice&&!choice.ban)return [{c,teams:choice.teams,insert:false}]
  }
  // Seven players, four seats. Keep a small set of different, fair
  // continuations. Counts are projected only inside this search, never saved.
  function seven(s,pool,c,cards,x,seed,rel){
    const loads=pool.map(p=>p.games),total=loads.reduce((a,b)=>a+b,0);
    if(total%4||Math.max(...loads)-Math.min(...loads)>1)return;
    const count=7-total/4%7,limit=s.cfg.max;
    const [wp,wo,wb,wn]=x.weights;
    const lookup={},counts=[],burden=[];
    for(let i=0;i<7;i++){
      const id=pool[i].id;
      let run=0,extra=0;
      for(let j=s.history.length-1;j>=Math.max(0,s.history.length-21);j--){
        const g=s.history[j];run=g.teams.some(t=>t.includes(id))?run+1:0;
        if(run>=3)extra++
      }
      burden.push(extra);
      for(let j=0;j<i;j++){
        const k=pair(id,pool[j].id);
        lookup[k]=counts.length;
        counts.push(rel.pairs[k]||0,rel.opps[k]||0)
      }
    }
    const p=(a,b)=>lookup[pair(a,b)],o=(a,b)=>p(a,b)+1;
    const groups=new Map();
    for(const g of cards){
      const [[a,b],[u,v]]=g.teams,mask=g.mask;
      const m=Match.details(g.teams,x.double,x.sex);
      const row={teams:g.teams,mask,links:[p(a,b),p(u,v),o(a,u),o(a,v),o(b,u),o(b,v)],
        level:(wb*m.balance+wn*m.near)/100,risk:g.risk,ban:g.ban,sig:Match.sig(g.teams)};
      if(!groups.has(mask))groups.set(mask,[]);
      groups.get(mask).push(row)
    }
    // A first meeting matters; within the same cycle also penalise the
    // most frequent tie, not just the average of four opponent counts.
    const value=n=>100/(1+n*.75);
    let beam=[{loads,runs:pool.map(p=>p.streak),counts,burden,score:0,risk:0}];
    const cmp=(a,b)=>a.risk-b.risk||b.score-a.score;
    for(let depth=0;depth<count;depth++){
      const mean=(total+4*(depth+1))/7,options=[];
      for(const prev of beam){
        let must=0,out=0;
        for(let i=0;i<7;i++){
          if(prev.loads[i]<Math.floor(mean))must|=1<<i;
          if(prev.loads[i]>=Math.ceil(mean)||prev.runs[i]>=limit)out|=1<<i
        }
        for(const [mask,rows] of groups){
          if((mask&must)!==must||mask&out)continue;
          let fatigue=0,stamp=0;
          for(let i=0;i<7;i++){
            const on=mask>>i&1;
            if(on&&prev.runs[i]>=2)fatigue+=(prev.runs[i]===2?4:12)*(1+.3*prev.burden[i]);
            if(!on&&!prev.runs[i]&&prev.loads[i])fatigue+=2;
            stamp=stamp*10+(prev.loads[i]+on-Math.floor(mean))*5+(on?prev.runs[i]+1:0)
          }
          const n=prev.counts;
          for(const row of rows){
            if(!depth&&row.ban)continue;
            const [a,b,u,v,h,k]=row.links;
            const repeat=prev.row?prev.row.links.includes(a)||prev.row.links.includes(b):
              pool.some(t=>t.prev&&row.links.includes(p(t.id,t.prev)));
            const mate=Math.max(0,(value(n[a])+value(n[b]))/2-(repeat?18:0));
            const foe=(value(n[u])+value(n[v])+value(n[h])+value(n[k]))/4;
            let used=rel.splits[row.sig]||0;
            for(let q=prev;q.row;q=q.prev)if(q.row===row)used++;
            const variety=(wp*mate+wo*foe-(wp+wo)*Math.min(3,used)*8)/100;
            seed=(Math.imul(seed,1664525)+1013904223)>>>0;
            // Only two simultaneous large advantages take priority over
            // variety. A one-sided gap still competes at the selected weight.
            const concern=row.risk===1?Math.min(14,wb/2):0;
            const score=prev.score+row.level+variety-fatigue-concern+seed/4294967296*.05;
            const risk=prev.risk+(row.risk===2?1:0);
            options.push({prev,row,score,risk,stamp,first:prev.first||row})
          }
        }
      }
      if(!options.length)return;
      options.sort(cmp);
      if(depth+1===count)return [{c,teams:options[0].first.teams,insert:false}];
      const seen=new Map();
      beam=[];
      for(const q of options){
        const n=seen.get(q.stamp)||0;
        if(n>=3)continue;
        seen.set(q.stamp,n+1);
        const prev=q.prev;
        q.counts=prev.counts.slice();q.burden=prev.burden.slice();
        q.loads=prev.loads.slice();q.runs=prev.runs.slice();
        for(const k of q.row.links)q.counts[k]++;
        for(let i=0;i<7;i++){
          const on=q.row.mask>>i&1;
          q.loads[i]+=on;q.runs[i]=on?prev.runs[i]+1:0;
          if(q.runs[i]>2)q.burden[i]++
        }
        beam.push(q);if(beam.length===40)break
      }
    }
  }
  // Bounded two-round rollout. Reuse the legal candidate lists, update
  // attendance and loads in memory and never invent results for future games.
  function lookahead(options,lists,pool,cfg){
    if(options.length<2||!pool.length)return options[0];
    const top=options[0],n=pool.length,max=cfg.max;
    const initial=pool.map(p=>cfg.fair==='games'?p.games+p.credit:(p.ms+p.timeCredit)/(cfg.duration*60000));
    const potential=option=>{
      let value=0,previous=option.mask;
      const loads=initial.slice(),runs=pool.map(p=>p.streak);
      const apply=mask=>{
        for(let j=0;j<n;j++){
          if(mask&(1<<j)){loads[j]++;runs[j]++}
          else runs[j]=0
        }
      };
      apply(previous);
      for(let depth=0;depth<2;depth++){
        let occupied=0,quality=0,filled=0;
        const min=Math.min(...loads);
        const scores=loads.map((v,i)=>(min-v)*400-(runs[i]>=2?110:0));
        let unavailable=0;
        for(let j=0;j<n;j++)if(runs[j]>=max)unavailable|=1<<j;
        for(const item of lists){
          let best=-Infinity,choice=null;
          for(const card of item.list){
            if(card.mask&(occupied|unavailable))continue;
            let score=card.quality||0;
            for(let bits=card.mask;bits;bits&=bits-1)score+=scores[31-Math.clz32(bits&-bits)];
            if((card.mask&previous)===card.mask)score-=6;
            if(score>best){best=score;choice=card}
          }
          if(choice){occupied|=choice.mask;quality+=choice.quality||0;filled++}
        }
        apply(occupied);
        const gap=Math.max(...loads)-Math.min(...loads);
        value+=(depth?.18:.34)*(quality-400*(lists.length-filled)-90*Math.max(0,gap-1));
        previous=occupied
      }
      return value
    };
    let best=top,high=-Infinity;
    for(const row of options.slice(0,n>15?4:8)){
      if(row.count!==top.count||row.games.length!==top.games.length||top.score-row.score>350)break;
      const score=row.score+potential(row);
      if(score>high){high=score;best=row}
    }
    return best
  }
  return {circle,singles,cyclic,six,seven,lookahead}
})();
if(typeof module!=='undefined')module.exports=Planner;
