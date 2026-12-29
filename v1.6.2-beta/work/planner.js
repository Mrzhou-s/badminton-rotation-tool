'use strict';
const Match=require('./match');
const MixedCycle=require('./mixed-cycle');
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
  function singles(s,booked){
    const roster=s.players.filter(p=>p.status!=='gone'&&p.play!=='d');
    const rules=s.cfg.courts.filter(c=>c.mode==='s').map(c=>c.s);
    const accepts=(x,y)=>rules.some(r=>r==='*'||x!=='U'&&y!=='U'&&(x===y?x===r:r==='X'));
    const sex={},count={...booked};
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
  // In the even circle a returning player moves at most one pairing
  // position per turn. A window of n/2 - 1 games has no repeated player.
  // Only follow that window while the completed games still form its prefix.
  function parallel(s,pool,open){
    const n=pool.length,k=open.length,limit=Math.min(2,s.cfg.max);
    if(n%2||k<2||limit*(n/2-1)<k*(limit+1)||s.cfg.fair!=='games'||s.cfg.mode!=='sync'||
       n!==s.players.length||pool.some(p=>p.play==='d'||p.credit||p.restNext))return;
    const {all,remaining,min,total}=singles(s),cursor=total-remaining.length;
    if(total!==n*(n-1)/2||s.history.length!==min*total+cursor||remaining[0]!==all[cursor])return;
    return open.map((c,i)=>{
      const [a,b]=all[(cursor+i)%total];
      return {c,teams:[[a],[b]],insert:false}
    })
  }
  // An even round uses disjoint pairs. Odd rounds use two such blocks
  // separated by the one edge that joins the two halves of the cycle.
  // Shuffle only inside a block. Arbitrary tie-breaking can create a
  // two-game lead even when no opponent is repeated.
  function cyclic(s,pool,open,salt,booked){
    const data=singles(s,booked),ready=new Map(pool.map(p=>[p.id,p]));
    const members=new Set(data.all.flat()),n=members.size;
    const same=open.every(i=>s.cfg.courts[i].s===s.cfg.courts[open[0]].s);
    const stable=same&&data.total===n*(n-1)/2&&n>=2&&s.cfg.fair==='games'&&[...members].every(i=>ready.has(i));
    let choices=data.remaining.filter(([a,b])=>ready.has(a)&&ready.has(b));
    if(stable){
      const pos=data.all.indexOf(choices[0]),half=Math.floor(n/2),step=pos%(n%2?n:half);
      let length=step<half?half-step:step===half?1:n-step;
      // Salted draws and locked matches both leave holes in a block.
      // Never pull an edge from the next block into those holes.
      if(salt&&length>1)length=choices.slice(0,length).filter(g=>data.all.indexOf(g)<pos+length).length;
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
      return s.cfg.fair==='games'?p.games+p.credit:(p.ms+(p.estimatedMs||0)+p.timeCredit)/(60000*s.cfg.duration)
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
        sig:Match.sig(teams),value:(card.quality||0)+(card.cost||0),special:card.special||0,ban:card.ban,risk:card.risk};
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
    if(s.cfg.fair==='time'&&Math.max(...pool.map(p=>p.ms+(p.estimatedMs||0)+p.timeCredit))-Math.min(...pool.map(p=>p.ms+(p.estimatedMs||0)+p.timeCredit))>s.cfg.duration*90000)return;
    if(profile.ordinary){
      if(Object.values(s.rules).includes('wish'))return; // General solver includes explicit preferences.
      if(mixed&&s.cfg.max>=3&&profile.weights[0]===50&&s.cfg.fair==='games'){
        const teams=MixedCycle.next(pool,tail,rel,seed);
        if(teams)return [{c,teams,insert:false}]
      }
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
  // Keep the nine-round partnership cover for close groups and a lone
  // outlier with no peer. With multiple tiers, forcing every partnership
  // also forces the two strongest players to team up against beginners.
  function splitSix(pool,x){
    const onlyMixed=x.open[0].d.length===1&&x.open[0].d[0]==='XX';
    const {high,low}=x.special;
    const rest=pool.filter(p=>p.id!==high&&p.id!==low);
    const wide=list=>{
      const levels=list.map(p=>x.base[p.id]);
      return Math.max(...levels)-Math.min(...levels)>1.000001
    };
    if(onlyMixed)return ['M','F'].some(k=>wide(pool.filter(p=>p.sex===k)));
    return !!(high&&low)||wide(rest)
  }
  // Each player is either at the minimum count or one game ahead. A state
  // needs just that mask and the sets on 1+, 2+, ... consecutive games.
  // Cache the best possible finish so a great first game cannot hide a
  // forced mismatch at the end of a short cycle.
  function continuations(pool,loads,groups,limit,count){
    const base=1<<pool.length,full=base-1;
    const memo=Array.from({length:count},()=>new Map());
    const end={best:0};
    function visit(depth,ahead,runs){
      if(depth===count)return end;
      const key=runs.reduce((n,bits)=>n*base+bits,ahead);
      const cached=memo[depth].get(key);
      if(cached)return cached;
      const state={best:Infinity,rows:[],runs};
      memo[depth].set(key,state);
      for(const [mask,rows] of groups){
        if(mask&runs[limit-1])continue;
        // Either no leading player goes on, or everyone behind goes on.
        if((mask&ahead)&&(mask|ahead)!==full)continue;
        const nextAhead=(mask|ahead)===full?mask&ahead:mask|ahead;
        const nextRuns=runs.map((_,i)=>i?mask&runs[i-1]:mask);
        const next=visit(depth+1,nextAhead,nextRuns);
        if(!Number.isFinite(next.best))continue;
        for(const row of rows){
          if(!depth&&row.ban)continue;
          state.rows.push({row,next});
          state.best=Math.min(state.best,row.price+next.best)
        }
      }
      return state
    }
    const bits=check=>pool.reduce((m,p,i)=>check(p,i)?m|(1<<i):m,0);
    const low=Math.min(...loads);
    return visit(0,bits((p,i)=>loads[i]>low),Array.from({length:limit},(_,i)=>bits(p=>p.streak>i)))
  }
  // Complete cycles require equal eligibility. Never use a construction
  // after a partial roster, a custom restriction or an unrelated history.
  function regular(s,pool,c){
    if(s.cfg.max<2||s.cfg.fair!=='games'||Object.keys(s.rules).length||
       pool.some(p=>p.play==='s'||(p.hold&&!p.hold.auto)||p.restNext||p.credit))return false;
    const rule=s.cfg.courts[c];
    return rule.d.includes('*')||['M','F'].some(g=>rule.d.includes(g+g)&&pool.every(p=>p.sex===g))
  }
  // Eight seats, seven pairing rounds of two complementary quartets each.
  // A direction d joins seats i and i XOR d. Both h(d) and d XOR h(d)
  // permute 1..7, so each pairing occurs once and each meeting twice.
  function eightBlock(){
    const remaining=Array.from({length:7},(_,i)=>{
      const d=i+1,h=((d<<1)&7)^(d&4?3:0);
      return {d,h,k:d^h}
    });
    const seen=new Set(),rows=[];
    const newMeetings=({h,k})=>Number(!seen.has(h))+Number(!seen.has(k));
    while(remaining.length){
      remaining.sort((a,b)=>newMeetings(b)-newMeetings(a)||a.d-b.d);
      const {d,h,k}=remaining.shift();
      const split=x=>[[x,x^d],[x^h,x^k]];
      const first=split(0);
      let other=1;while(first.flat().includes(other))other++;
      rows.push(first,split(other));
      seen.add(h);seen.add(k)
    }
    return rows
  }
  const eightPattern=eightBlock();
  function eight(s,pool,c,rel,salt){
    if(pool.length!==8||!regular(s,pool,c))return;
    const count=s.history.length,pos=count%14,start=count-pos;
    if(pool.reduce((n,p)=>n+p.games,0)!==4*count||
       s.history.slice(start).some(g=>g.c!==c||g.teams[0].length!==2))return;
    // Fit the draw to the actual prefix. If the user changed a pairing,
    // let the general rolling solver work from what was really played.
    let result,low=Infinity;
    for(let j=0;j<(start?8:1);j++){
      const order=shuffle(pool.map(p=>p.id),s.seed+start*433+991*salt+1877*j);
      const teams=i=>eightPattern[i].map(a=>a.map(x=>order[x]));
      let fit=true;
      for(let i=0;i<pos;i++)if(Match.sig(teams(i))!==Match.sig(s.history[start+i].teams)){fit=false;break}
      if(!fit)continue;
      const t=teams(pos);
      const repeats=t.filter(([a,b])=>pool.some(p=>p.id===a&&p.prev===b)).length;
      const cost=100*repeats+(rel.splits[Match.sig(t)]||0);
      if(cost<low){low=cost;result=[{c,teams:t,insert:false}]}
    }
    return result
  }
  // A seven-position circle visits every pair at offsets 1, 2 and 3.
  // Multiplication by four permutes these distances between blocks. Across
  // three blocks every pair partners twice and meets four times. We only use
  // it if all 105 legal splits are available and the actual prefix agrees.
  function seven(s,pool,c,rel,salt){
    if(pool.length!==7||!regular(s,pool,c))return;
    const total=pool.reduce((n,p)=>n+p.games,0);
    if(total%4)return;
    const count=total/4,done=count%21,block=Math.floor(count/21);
    if(s.history.length!==count||s.history.slice(count-done).some(g=>g.teams[0].length!==2||g.c!==c))return;
    const seats=shuffle(pool.map(p=>p.id),s.seed+Math.imul(3253,block)+991*salt);
    const game=(at,shift)=>{
      const step=Math.pow(4,Math.floor(at/7))%7;
      const seat=k=>seats[((at+k)*step+shift)%7];
      return [[seat(0),seat(6)],[seat(2),seat(4)]]
    };
    let answer,cost=Infinity;
    for(let shift=0;shift<7;shift++){
      let ok=true;
      for(let i=0;i<done;i++)if(Match.sig(s.history[count-done+i].teams)!==Match.sig(game(i,shift))){ok=false;break}
      if(!ok)continue;
      const teams=game(done,shift),active=teams.flat();
      const next=game((done+1)%21,shift).flat();
      if(pool.some(p=>active.includes(p.id)&&p.streak+(next.includes(p.id)?2:1)>2))continue;
      const score=teams.filter(([a,b])=>pool.some(p=>p.id===a&&p.prev===b)).length*100+
        (rel.splits[Match.sig(teams)]||0);
      if(score<cost){answer=[{c,teams,insert:false}];cost=score}
    }
    return answer
  }
  function competitive(s,pool,c,cards,x,seed,rel){
    const loads=pool.map(p=>p.games),total=loads.reduce((a,b)=>a+b,0);
    if(total%4||Math.max(...loads)-Math.min(...loads)>1)return;
    const size=pool.length,period=size===6?9:size===7?7:2;
    const count=period-total/4%period,limit=s.cfg.max;
    const [wp,wo,wb,wn]=x.weights;
    const lookup={},counts=[],burden=[];
    for(let i=0;i<size;i++){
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
      const m=x.ordinary?{balance:0,near:0}:Match.details(g.teams,x.double,x.sex);
      // The direct-rematch exclusion applies only to the first choice.
      const row={teams:g.teams,mask,price:g.price,links:[p(a,b),p(u,v),o(a,u),o(a,v),o(b,u),o(b,v)],
        level:(wb*m.balance+wn*m.near)/100-.35*g.cost,ban:g.ban,sig:Match.sig(g.teams)};
      if(!groups.has(mask))groups.set(mask,[]);
      groups.get(mask).push(row)
    }
    // A first meeting matters; within the same cycle also penalise the
    // most frequent tie, not just the average of four opponent counts.
    const value=x.ordinary?n=>100-34*n-2*n*n:n=>100/(1+n*.75);
    let root=continuations(pool,loads,groups,limit,count);
    if(!Number.isFinite(root.best))return;
    if(size===6&&limit>2){
      const rested=continuations(pool,loads,groups,2,count);
      if(rested.best<=root.best+.001)root=rested
    }
    const slack=10+7*count;
    let beam=[{state:root,counts,burden,score:0,cost:0}];
    for(let depth=0;depth<count;depth++){
      const options=[];
      for(const prev of beam){
        const {rows,runs}=prev.state;
        for(const {row,next} of rows){
          const cost=prev.cost+row.price;
          if(cost+next.best>root.best+slack)continue;
          let fatigue=0;
          for(let i=0;i<size;i++){
            const on=row.mask>>i&1;
            if(on&&(runs[1]>>i&1))fatigue+=(runs[2]>>i&1?12:size===6?10:4)*(1+.3*prev.burden[i]);
            if(!on&&!(runs[0]>>i&1)&&(depth||loads[i]))fatigue+=2
          }
          const n=prev.counts,[a,b,u,v,h,k]=row.links;
          const repeat=prev.row?prev.row.links.slice(0,2).includes(a)||prev.row.links.slice(0,2).includes(b):
            pool.some(t=>t.prev&&row.links.includes(p(t.id,t.prev)));
          const mate=Math.max(x.ordinary?-Infinity:0,(value(n[a])+value(n[b]))/2-(repeat?18:0));
          const foe=(value(n[u])+value(n[v])+value(n[h])+value(n[k]))/4;
          let used=rel.splits[row.sig]||0;
          for(let q=prev;q.row;q=q.prev)if(q.row===row)used++;
          const variety=(wp*mate+wo*foe-(wp+wo)*Math.min(3,used)*8)/100;
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          const tie=wp+wo?0:Math.min(3,used)*.1;
          const score=prev.score+row.level+variety-fatigue-tie+seed/4294967296*.05;
          options.push({prev,row,score,cost,state:next,first:prev.first||row})
        }
      }
      options.sort((a,b)=>b.score-a.score);
      if(!options.length)return;
      if(depth+1===count)return [{c,teams:options[0].first.teams,insert:false}];
      const seen=new Map();
      beam=[];
      for(const q of options){
        const n=seen.get(q.state)||0;
        if(n>=3)continue;
        seen.set(q.state,n+1);
        const prev=q.prev;
        q.counts=prev.counts.slice();q.burden=prev.burden.slice();
        for(const k of q.row.links)q.counts[k]++;
        for(let i=0;i<size;i++)if(q.state.runs[2]>>i&1)q.burden[i]++;
        beam.push(q);if(beam.length===(x.ordinary?18:40))break
      }
    }
  }
  // Bounded two-round rollout. Reuse the legal candidate lists, update
  // attendance and loads in memory and never invent results for future games.
  function lookahead(options,lists,pool,cfg,depthLimit=3,ordinary=false){
    if(options.length<2||!pool.length)return options[0];
    const top=options[0],n=pool.length,max=cfg.max;
    const initial=pool.map(p=>cfg.fair==='games'?p.games+p.credit:(p.ms+(p.estimatedMs||0)+p.timeCredit)/(cfg.duration*60000));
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
      for(let depth=0;depth<depthLimit-1;depth++){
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
        const fatigue=runs.reduce((sum,r)=>sum+(r===3?6:r>=4?40:0),0);
        value+=.34/(depth+1)*((ordinary?0:quality)-400*(lists.length-filled)-150*Math.max(0,gap-1)-fatigue);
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
  return {circle,singles,parallel,cyclic,six,splitSix,seven,eight,competitive,lookahead}
})();
if(typeof module!=='undefined')module.exports=Planner;
