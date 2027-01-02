'use strict';
const Match=require('./match');
// Large rosters use pool indices, never a 32-bit player mask. Candidate
// generation is separate from scoring so the small and large draws share
// the same gender, partner, result and preference rules.
const Horizon=require('./horizon');
const League=(()=>{
  const separate=(a,b)=>a.i!==b.i&&a.i!==b.j&&a.j!==b.i&&a.j!==b.j;
  const code=(a,b)=>'MFXU'.indexOf(a)<='MFXU'.indexOf(b)?a+b:b+a;
  const allowed=(c,g,insert)=> (!insert||g.accept)&&(c.s==='*'||c.s===g.code);
  function coverage(s,pool,{pairs,single},key){
    const n=pool.length,can=new Set(),matches=new Set(),opponents=new Set(),counts={};
    const allowedD=new Set(),dCounts={},rivals=new Uint8Array(n*n);
    for(const c of s.cfg.courts)if(c.mode==='d'||c.mode==='a')for(const k of c.d)allowedD.add(k);
    const unrestricted=allowedD.has('*');
    // Collect the exact eligibility matrix with no per-match allocations.
    if(allowedD.size){
      const types='MFXU',groups=types.split('').map(k=>pairs.filter(p=>p.sex===k));
      for(let i=0;i<4;i++)for(let j=i;j<4;j++){
        const k=types[i]+types[j];
        if(!unrestricted&&!allowedD.has(k))continue;
        const a=groups[i],b=groups[j];let count=0;
        for(let u=0;u<a.length;u++)for(let v=i===j?u+1:0;v<b.length;v++){
          const p=a[u],q=b[v];if(!separate(p,q))continue;
          p.used=q.used=true;count++;
          rivals[p.i*n+q.i]=rivals[p.j*n+q.i]=rivals[p.i*n+q.j]=rivals[p.j*n+q.j]=1
        }
        dCounts[k]=count
      }
      for(const p of pairs)if(p.used){
        matches.add(p.k);can.add(p.a.id);can.add(p.d.id)
      }
      for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(rivals[i*n+j]||rivals[j*n+i])opponents.add(key(pool[i].id,pool[j].id))
    }
    s.cfg.courts.forEach((c,i)=>{
      if(c.mode==='off')return;
      let count=0;
      if(c.mode!=='s')for(const k of unrestricted&&c.d.includes('*')?Object.keys(dCounts):c.d)count+=dCounts[k]||0;
      if(c.mode!=='d')for(const g of single)if(allowed(c,g,false)){
        const a=pool[g.i].id,b=pool[g.j].id;
        count++;can.add(a);can.add(b);opponents.add(key(a,b))
      }
      counts['c'+i]=count
    });
    return {can,matches,opponents,counts,excluded:pool.filter(p=>p.status==='ready'&&!can.has(p.id))}
  }

  function prepare(s,pool,{pairs,single,rank,split,random,flexible},x,horizon=2){
    const n=pool.length,cs=s.cfg.courts;
    const available=(p,busy)=>!busy[p.i]&&!busy[p.j];
    const matrix=list=>{
      const out=Array.from({length:n},()=>[]);
      for(const p of list)out[p.i][p.j]=out[p.j][p.i]=p;
      return out
    };
    const partners=matrix(pairs),rivals=matrix(single);
    // Balance the load first. Within a tie, choose a random order of
    // similarly rated quartets, so a whole tier isn't stranded at the end.
    const lottery=pool.map(()=>random()),level=i=>x.double[pool[i].id];
    const byStrength=x.rated&&x.weights[3]>0&&(!x.learning||x.learning.anchored||x.learning.ready);
    const priority=rank.map((r,i)=>r+(pool[i].streak||flexible?0:32));
    const order=pool.map((_,i)=>i).sort((a,b)=>priority[b]-priority[a]||
      (byStrength?level(a)-level(b):0)||lottery[a]-lottery[b]);
    const seats=[];
    for(let i=0;i<order.length;){
      const start=i;
      while(i<order.length&&i-start<4&&priority[order[i]]===priority[order[start]])i++;
      const tie=random();
      for(let j=start;j<i;j++)seats[order[j]]=priority[order[j]]+tie+lottery[order[j]]*.0001
    }
    for(const p of pairs)p.priority=seats[p.i]+seats[p.j]+(p.wish?2:0);
    pairs.sort((a,b)=>b.priority-a.priority);
    const types={'*':pairs};
    for(const k of 'MFXU')types[k]=pairs.filter(p=>p.sex===k);
    const menus=new Map();
    function menu(c,one,insert){
      const rule=cs[c],key=one?'S'+rule.s+insert:'D'+rule.d.join();
      if(menus.has(key))return menus.get(key);
      let list;
      if(one)list=single.filter(g=>allowed(rule,g,insert)).sort((a,b)=>b.score-a.score);
      else{
        const bins=[];let length=0;
        for(const k of rule.d){
          const a=types[k[0]],b=types[k[1]||'*'];
          if(!a.length||!b.length||!a.some(p=>b.some(q=>separate(p,q))))continue;
          bins.push([a,b]);length+=a===b?a.length*(a.length-1)/2:a.length*b.length
        }
        list={bins,length}
      }
      menus.set(key,list);return list
    }

    // Seat the most restricted courts first. Each branch keeps the actual
    // occupied indices. Two players 32 places apart remain distinct.
    function seat(layout){
      const rows=layout.map(z=>({...z,list:menu(z.c,z.one,z.insert)})).sort((a,b)=>
        a.list.length**(a.one ? .5 : .25)-b.list.length**(b.one ? .5 : .25)||a.c-b.c);
      const uniform=rows.every(r=>r.list===rows[0].list);
      const width=uniform&&!Object.keys(s.rules).length?1:10;
      let states=[{points:0,used:new Uint8Array(n),rows:[],count:0}];
      for(const row of rows){
        const next=[];
        for(const state of states){
          const add=(ids,bonus=0)=>{
            const used=state.used.slice();let score=0;
            for(const i of ids){used[i]=1;score+=seats[i]}
            next.push({used,rows:state.rows.concat([{row,ids}]),count:state.count+ids.length,
              points:state.points+score+bonus})
          };
          if(row.one){
            let seen=0;
            for(const g of row.list)if(available(g,state.used)){
              add([g.i,g.j],g.score-rank[g.i]-rank[g.j]);
              if(++seen===width)break
            }
          }else for(const [a,b] of row.list.bins){
            let tried=0;
            for(const p of a){
              if(!available(p,state.used))continue;
              let alternatives=0;
              for(const q of b){
                if(!available(q,state.used)||!separate(p,q))continue;
                add([p.i,p.j,q.i,q.j],p.wish+q.wish);
                if(++alternatives>=(width===1?1:3))break
              }
              if(alternatives&&++tried>=(width===1?1:4))break
            }
          }
          next.push(state)
        }
        next.sort((a,b)=>b.rows.length-a.rows.length||b.count-a.count||b.points-a.points);
        const keys=new Set();states=[];
        for(const item of next){
          if(width>1){
            const k=item.used.join('');if(keys.has(k))continue;keys.add(k)
          }
          states.push(item);if(states.length===width)break
        }
      }
      return states[0]
    }

    // Only evaluate the selected quartets and legal exchanges. Reuse
    // Match.doubles via split(), including the previous-score safeguard.
    const cards=new Map();
    function best(row,ids){
      const rule=cs[row.c];
      if(row.one){
        const g=rivals[ids[0]][ids[1]];
        return g&&allowed(rule,g,row.insert)?g:null
      }
      const [a,b,c,d]=ids.slice().sort((u,v)=>u-v);
      const cacheKey=((((row.c*n+a)*n+b)*n+c)*n+d);
      if(cards.has(cacheKey))return cards.get(cacheKey);
      const splits=[];
      function trySides(p,q){
        if(!p||!q||!rule.d.includes('*')&&!rule.d.includes(code(p.sex,q.sex)))return;
        splits.push(split(p,q))
      }
      trySides(partners[a][b],partners[c][d]);
      trySides(partners[a][c],partners[b][d]);
      trySides(partners[a][d],partners[b][c]);
      const result=Match.bestSplit(splits);
      cards.set(cacheKey,result);
      return result
    }
    function solve(layout){
      const {rows,used,count}=seat(layout);
      const free=rows.filter(({row})=>!row.one&&cs[row.c].d.includes('*'));
      if(byStrength&&!Object.keys(s.rules).length&&free.length>1){
        const byLevel=free.flatMap(o=>o.ids).sort((a,b)=>level(a)-level(b));
        for(const o of free)o.ids=byLevel.splice(0,4)
      }
      for(const o of rows)o.card=best(o.row,o.ids);
      // Compare complete rounds, not six independent lineups. One swap can
      // only replace two valid games with two other valid games.
      const passes=flexible?3:x.rated?2:1;
      if(!x.random&&!x.cycle)for(let pass=0;pass<passes;pass++){
        let improved=false;
        for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
          const a=rows[i],b=rows[j];
          let gain=1,choice=null;
          function consider(left,right){
            const l=best(a.row,left);if(!l)return;
            const r=best(b.row,right);if(!r)return;
            const delta=l.score+r.score-a.card.score-b.card.score;
            if(delta>gain){gain=delta;choice={l,r,left,right}}
          }
          for(let u=0;u<a.ids.length;u++)for(let v=0;v<b.ids.length;v++){
            const left=a.ids.slice(),right=b.ids.slice();
            left[u]=b.ids[v];right[v]=a.ids[u];
            consider(left,right)
          }
          // Two identical doubles courts have 35 possible partitions:
          // the current one, 16 single swaps and 18 distinct double swaps.
          if(flexible&&n<=24&&!a.row.one&&a.row.list===b.row.list){
            for(let u=1;u<4;u++)for(let v=0;v<3;v++)for(let w=v+1;w<4;w++){
              const left=a.ids.slice(),right=b.ids.slice();
              left[0]=b.ids[v];left[u]=b.ids[w];
              right[v]=a.ids[0];right[w]=a.ids[u];
              consider(left,right)
            }
          }
          if(choice){
            a.card=choice.l;a.ids=choice.left;b.card=choice.r;b.ids=choice.right;improved=true
          }
        }
        if(!improved)break
      }
      const future=()=>Horizon.evaluate(s,pool,used,horizon);
      let projection=!x.random&&!x.cycle?future():0;
      if(!x.random&&!x.cycle)for(let pass=0;pass<(flexible?3:1);pass++){
        let better=false;
        // A reserve may improve a match only if the substitution is legal
        // and preserves attendance priority. In ordinary mode the margin
        // permits one estimated game of waiting, never an extra match.
        for(const o of rows){
          let chosen=null;
          for(let u=0;u<o.ids.length;u++)for(let i=0;i<n;i++){
            if(used[i]||priority[i]+(flexible?6:0)<priority[o.ids[u]]&&!o.card.ban)continue;
            const ids=o.ids.slice();ids[u]=i;
            const g=best(o.row,ids);
            if(!g||g.score+projection<=o.card.score+1)continue;
            used[o.ids[u]]=0;used[i]=1;
            const cost=future();
            used[i]=0;used[o.ids[u]]=1;
            if(g.score-cost>(chosen?chosen.card.score-chosen.cost:o.card.score-projection+1))chosen={ids,card:g,u,i,cost}
          }
          if(chosen){
            better=true;
            used[o.ids[chosen.u]]=0;used[chosen.i]=1;
            projection=chosen.cost;o.ids=chosen.ids;o.card=chosen.card
          }
        }
        if(!better)break
      }
      return {count,games:rows.map(({row,card})=>({c:row.c,teams:card.teams,insert:row.insert}))}
    }
    return {menu,solve}
  }
  return {prepare,coverage}
})();
if(typeof module!=='undefined')module.exports=League;
