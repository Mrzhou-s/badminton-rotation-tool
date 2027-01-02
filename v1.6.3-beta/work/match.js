'use strict';
// Scales are local to a session. No implicit adjustments for gender.
const Match = (()=>{
  const opening=[70,30,0,0]; // Existing learning modes before their first result.
  const presets={
    social:[50,50,0,0],daily:[35,15,20,30],even:[20,10,30,40],
    skill:[5,5,30,60],challenge:[0,0,35,65]
  };
  const names={social:'均匀轮换',daily:'两队实力均衡 · 先轮换再看战绩',even:'两队实力均衡',skill:'同水平优先',challenge:'同水平优先 · 按战绩调整',
    custom:'自定义匹配',cycle:'每人交手一遍',random:'公平抽签',legacy:'1.4 换搭档',legacySkill:'1.4 实力均衡'};
  const original=c=>c.pref==='legacy'||c.pref==='legacySkill';
  // Reserve the exact slider value. Divide the remaining integer points
  // proportionally, rounding the largest remainders first.
  function percentages(base,index=-1,value=0){
    const rest=base.slice();
    if(index>=0)rest[index]=0;
    // A fresh 100% slider has no other ratios. Stay in the same category
    // (rotation or skill) instead of unexpectedly requiring ratings.
    if(!rest.some(Boolean))rest[index<0?0:(index^1)]=1;
    const sum=rest.reduce((a,b)=>a+b,0);
    const shares=rest.map(v=>v*(100-value));
    const result=shares.map(n=>Math.floor(n/sum));
    if(index>=0)result[index]=value;
    const left=100-result.reduce((a,b)=>a+b,0);
    const order=shares.map((_,i)=>i).sort((a,b)=>shares[b]%sum-shares[a]%sum||a-b);
    for(let i=0;i<left;i++)result[order[i]]++;
    return result
  }
  const requiresGrade=pref=>pref==='skill'||pref==='custom';
  function config(c){
    const open=c.courts.filter(x=>x.mode!=='off'),singles=open.length>0&&open.every(x=>x.mode==='s');
    const old=original(c),cycle=!old&&c.pref!=='random'&&singles&&(open.length===1||c.pref==='cycle');
    const weights=c.pref==='custom'?percentages(c.weights):presets[c.pref]||[0,0,0,0];
    const rated=!cycle&&!old&&weights[2]+weights[3]>0;
    const same=c.pref==='custom'?['even','skill','challenge'].find(k=>presets[k].every((v,i)=>v===weights[i])):c.pref;
    const level=({daily:.25,even:.5,skill:.75,challenge:1})[same]??((weights[2]+weights[3])/100);
    const scale=rated?(c.formScale==null?level:c.formScale/100):0;
    const cap=scale<=.25 ? .3 : scale<=.5 ? .5 : scale<=.75 ? .7 : 1;
    const required=rated&&requiresGrade(c.pref);
    const intensity=c.formScale==null?1:c.formScale/100;
    const ordinary=!cycle&&(c.pref==='social'||c.pref==='custom'&&!rated);
    // With XX + MM (or XX + FF) the minority can only play mixed
    // doubles. Compare like relationships in both ranking and statistics.
    const paired=open.length&&['MM','FF'].find(k=>open.every(q=>q.mode==='d'&&q.d.length===2&&q.d.includes('XX')&&q.d.includes(k)));
    const target=cycle?'cycle':ordinary?'rotate':!rated?c.pref:
      same==='skill'||same==='challenge'||!weights[2]||(!same&&weights[3]>=50&&weights[3]>weights[2])?'near':'balance';
    return {target,pref:c.pref,old,cycle,singles,paired,weights,rated,required,scale,intensity,cap,ordinary,fullCycle:cycle&&open.length===1,adapt:rated&&c.adapt!==false,open}
  }
  function extremes(ids,levels){
    const rank=ids.slice().sort((a,b)=>levels[b]-levels[a]);
    const gap=i=>levels[rank[i]]-levels[rank[i+1]]>=2-1e-8;
    const n=ids.length;
    if(n<4)return {};
    const high=gap(0)?rank[0]:null,low=gap(n-2)?rank[n-1]:null;
    const duo=!high&&gap(1)?rank.slice(0,2):null;
    return {high,low,duo}
  }
  const sig=teams=>teams.map(t=>t.slice().sort((a,b)=>a-b).join('-')).sort().join('/');
  const gapScore=g=>g<=.500001?100-g*12:g<=1.000001?94-(g-.5)*28:
    g<=1.500001?80-(g-1)*66:g<2?47-(g-1.5)*84:Math.max(0,5-(g-2)*5);
  function compare(a,b,c,d,sex){
    const raw=Math.max(a,b,c,d)-Math.min(a,b,c,d);
    const mixed=sex!==0;
    let x,y;
    if(mixed){
      x=a-(sex===1?c:d);y=b-(sex===1?d:c);
    }else{
      x=Math.max(a,b)-Math.max(c,d);y=Math.min(a,b)-Math.min(c,d)
    }
    const offset=Math.max(Math.abs(x),Math.abs(y));
    const aligned=mixed&&offset<=1.000001&&raw>1;
    const span=aligned?Math.min(raw,offset+.35):raw;
    // A smaller second mismatch can compensate only part of the larger gap.
    const dominant=Math.abs(Math.abs(x)-Math.abs(y))<1e-8?Math.max(a,b)-Math.max(c,d):Math.abs(x)>Math.abs(y)?x:y;
    const edge=(x+y)*.55+dominant*.45;
    const diff=.55*offset+.30*Math.abs(x+y)/2+.15*Math.min(Math.abs(x),Math.abs(y));
    // Keep resolution even in a very uneven quartet. An advantage on both
    // positions is different from the same two gaps on opposite sides.
    const balance=100/(1+(diff/1.32)**2);
    const dominantBoth=x*y>0&&Math.min(Math.abs(x),Math.abs(y))>=1.5-1e-8;
    const stacked=x*y>0&&offset>=1.5-1e-8&&Math.min(Math.abs(x),Math.abs(y))>=1-1e-8;
    const risk=dominantBoth?2:stacked||Math.abs(edge)>2.000001?1:0;
    return {raw,span,offset,aligned,edge,diff,balance,near:gapScore(span),risk}
  }
  function details(teams,levels,sex){
    const [[a,b],[c,d]]=teams;
    if(b==null){
      const edge=levels[a]-levels[c],raw=Math.abs(edge);
      return {raw,span:raw,edge,diff:raw,offset:raw,balance:gapScore(raw),near:gapScore(raw)}
    }
    const mix=sex[a]!=='U'&&sex[b]!=='U'&&sex[c]!=='U'&&sex[d]!=='U'&&sex[a]!==sex[b]&&sex[c]!==sex[d];
    return compare(levels[a],levels[b],levels[c],levels[d],mix?(sex[a]===sex[c]?1:2):0)
  }
  function describe(x){
    if(x.cycle)return '单打循环 · 优先交手未遇过的对手';
    if(x.old)return '使用 1.4 原有排场策略';
    if(x.random)return '公平轮换后随机组合';
    if(!x.rated)return '优先轮换搭档和对手';
    if(x.learning){
      const {games,only,ready}=x.learning;
      if(!x.intensity)return x.pref==='daily'?'公平轮搭 · 已关闭个人调整':'个人调整已关闭，未评级球友按平均水平试排';
      if(!games)return x.pref==='daily'?'两队实力均衡 · 不看等级，记下赛果后逐步调整':x.learning.anchored?'参考已有等级，未评级球友可直接开打':'无需等级 · 先轮搭，记录赛果后逐步调整';
      const stage=ready?'动态匹配中':'正在了解球友水平';
      const log='已记录 '+games+' 场'+(only?'（含 '+only+' 场仅胜负）':'');
      return stage+' · '+log
    }
    if(x.singles)return '多场单打 · 相近水平优先';
    if(x.adapt&&x.weights[2]&&x.open.length===1&&x.size===7&&x.open[0].mode==='d')
      return '七人轮转 · 先均分上场机会，再选对抗接近的分队，兼顾换搭档和对手';
    if(!x.weights[2])return '优先同场水平接近，按选定比例轮换';
    if(!x.weights[3])return '按两边实力和轮换偏好分队，不限制四人等级跨度';
    if(x.special.high&&x.special.low)return '水平跨度较大 · 先平衡两边对位，再轮换搭档和对手';
    if(x.special.high)return '一人水平突出 · 优先加强对手，兼顾换搭档';
    if(x.special.low)return '一人水平相差较大 · 全员轮搭，适当加强搭档';
    if(x.special.duo)return '两位球友水平突出，优先分在两边';
    if(x.open.some(c=>c.mode!=='d'))return '综合排场 · 兼顾项目意愿与水平';
    if(x.close)return '水平接近 · 优先全员轮搭';
    return x.target==='near'?'同水平优先 · 组内轮换，适时与相邻水平交流':'两队实力均衡 · 先找势均力敌的对阵，再换搭档与对手'
  }
  const novelty=n=>100/(1+n);
  function banned(x,signature,ids){
    return ids.every(id=>x.last[id]?.band>=3&&x.last[id].sig===signature)
  }
  function localWeights(x,kind,ids){
    if(!x.learning)return x.weights;
    const byId=x.learning[kind].playerWeights;
    const w=[0,0,0,0];
    for(const id of ids)for(let i=0;i<4;i++)w[i]+=byId[id][i]/ids.length;
    return w
  }
  function single(x,rel,a,b){
    const key=a<b?a+'-'+b:b+'-'+a;
    const n=rel.opps[key]||0,v=x.single;
    const diff=Math.abs(v[a]-v[b]),boost=x.boost.s;
    const challenge=(Math.abs(v[a]+(boost[a]||0)-v[b])+Math.abs(v[b]+(boost[b]||0)-v[a]))/2;
    const closeness=.25*gapScore(diff)+.75*gapScore(challenge);
    const [p,o,w,z]=localWeights(x,'s',[a,b]);
    const avoid=x.adapt&&diff>=2&&(!x.learning||w+z>=40)?60:0;
    return {quality:((p+o)*novelty(n)+(w+z)*closeness)/100-avoid,
      ban:x.rated&&banned(x,[String(a),String(b)].sort().join('/'),[a,b])}
  }
  function specialQuality(x,teams,m){
    const v=x.double,{high,low,duo}=x.special;
    if(!high&&!low&&!duo)return 0;
    let score=0;
    for(let i=0;i<2;i++){
      const t=teams[i],op=teams[1-i],a=v[op[0]],b=v[op[1]];
      if(t.includes(high)){
        // Avoid even one game against two beginners before maximizing the mean.
        const h=x.runnerUp;
        score+=Math.max(a,b)<h-.51?-340:0;
        score+=Math.min(a,b)*34+Math.max(a,b)*15
      }
      if(t.includes(low)){
        score+=v[t[0]===low?t[1]:t[0]]*25-Math.min(a,b)*40-Math.max(a,b)*20;
        if(x.last[low]?.tough&&x.tough(teams))score-=170
      }
      if(duo&&t.includes(duo[0])){
        if(t.includes(duo[1]))score+=-1700+12*(a+b);
        else if(op.includes(duo[1]))score+=140
      }
    }
    return score+(x.weights[3]? .65*m.balance+.35*m.near : m.balance)
  }
  // Compare the opposing advantages, not the raw spread of the four grades.
  // Small differences are indistinguishable; larger ones become progressively
  // more expensive. The cap keeps a player's turn ahead of the quality bonus.
  function contest(m,band){
    const gap=.65*Math.abs(m.edge)+.35*m.diff;
    const excess=Math.max(0,gap-.5);
    const prior=band===4?70:band===3?45:0;
    return Math.min(180,excess*(35+15*excess)+prior)
  }
  // There are at most three ways to split a quartet. Compare only legal
  // splits; a direct rematch after a blowout goes last. Among comparably
  // competitive options the organizer's weights decide.
  function bestSplit(list){
    const price=game=>game.ban?1e5+game.price:game.price;
    let floor=Infinity,choice;
    for(const game of list)floor=Math.min(floor,price(game));
    for(const game of list)if(price(game)<=floor+17&&(!choice||game.score>choice.score))choice=game;
    return choice
  }
  function doubles(x,rel,teams,keys,vs,quad,split,again){
    const [p,o,w,z]=localWeights(x,'d',x.learning?teams.flat():null),v=x.double;
    const n1=rel.pairs[keys[0]]||0,n2=rel.pairs[keys[1]]||0;
    const partner=x.mixedMean==null?novelty:n=>Math.max(0,Math.min(100,50+40*(x.mixedMean-n)));
    const mate=Math.max(0,(partner(n1)+partner(n2))/2-(again?18:0));
    let rival=novelty(vs/4);
    if(x.rated&&!x.learning){
      const [[a,b],[c,d]]=teams;
      const meet=(u,v)=>novelty(rel.opps[u<v?u+'-'+v:v+'-'+u]||0);
      rival=(meet(a,c)+meet(a,d)+meet(b,c)+meet(b,d))/4
    }
    let quality=(p*mate+o*rival)/100,special=0,ban=false,risk=0,cost=0;
    if(x.rated){
      const m=details(teams,v,x.sex);
      quality+=(w*m.balance+z*m.near)/100;
      const ids=teams.flat(),boost=x.boost.d;
      const {high,low,duo}=x.special;
      const unusual=ids.includes(high)||ids.includes(low)||duo?.some(id=>ids.includes(id));
      // The entire nine-round plan also scores matches without the outlier.
      // On other courts use the regular level and balance preferences.
      if(x.adapt&&w>0&&x.size===6&&x.open.length===1)special=specialQuality(x,teams,m);
      if(!x.learning){
        // Only an explicitly enabled safety check may outrank the four
        // weights. A zero proximity weight never triggers a span penalty.
        if(x.adapt&&w>0)risk=m.risk;
        if(x.adapt&&x.size===4)quality-=Math.min(75,22*(rel.splits[split]||0));
        // On several courts, protect an available same-tier game only when
        // proximity is a stated priority. Never affects zero-proximity draws.
        if(x.adapt&&z&&x.open.length>1){
          if(m.span>=2)quality-=z;
          // Dynamic challenge has no variety weight. Prevent permanent
          // quartets while still preferring nearby levels.
          if(!p&&!o)quality-=Math.min(24,8*(rel.quads[quad]||0))
        }
      }else if(unusual)special=specialQuality(x,teams,m);
      if(x.learning&&unusual){
        quality=quality*.33+mate*.48+rival*.19+Math.max(-25,Math.min(25,special/10))
      }
      if(x.learning&&x.adapt&&!unusual){
        // Reconsider entrenched groups, but never pay for a cross-tier
        // game just to change a successful team. The penalty saturates.
        if(w+z>=40){
          if(m.span>=2)quality-=110;
          else if(m.span>1.500001)quality-=35
        }
        if(x.size===4)quality-=Math.min(50,12*(rel.splits[split]||0));
        if(x.open.length>1&&!x.close){
          quality-=Math.min(28,9*(rel.quads[quad]||0)+6*(rel.splits[split]||0))
        }
      }
      if(w&&ids.some(id=>boost[id])){
        for(const [u,k] of [[0,1],[1,0]])for(const id of teams[u]){
          if(!boost[id])continue;
          const other=(v[teams[k][0]]+v[teams[k][1]])/2;
          quality+=(x.learning?18:18*w/100)*(Math.abs(other-v[id])-Math.abs(other-v[id]-boost[id]))
        }
      }
      if(x.adapt&&w>0&&(!x.learning||x.learning.ready||x.learning.anchored)){
        if(!x.learning||x.size!==6)risk=m.risk;
        cost=contest(m,x.recent[split]);
        quality-=cost
      }
      // Comparable teams may play across grades in the balance strategy.
      // In the proximity strategy, deliberate rotation is decided jointly
      // across courts, never by a single quartet's variety bonus.
      if(x.adapt&&x.open.length>1&&(!x.learning||x.learning.ready||x.learning.anchored)){
        if(z&&(x.target==='near'||x.pref==='even'||x.pref==='daily')){
          // A graduated cost prevents using up the middle of the roster
          // first, leaving only the extremes on the next wave.
          quality-=m.span>1.500001?35:m.span>1.000001?18:m.span>.500001?7:0
        }
      }
      ban=banned(x,split,ids);
      const previous=x.last[ids[0]];
      if(previous?.sig===split&&ids.every(id=>x.last[id]===previous)){
        if(previous.run>=2)quality-=120;
        else if(previous.band===0&&w)quality+=10
      }
    }
    quality-=(p+o)/100*(Math.min(4,rel.quads[quad]||0)*3+Math.min(3,rel.splits[split]||0)*12);
    return {quality,special,ban,risk,cost}
  }
  function rulesKey(c,insert='ask'){
    const options=config(c);
    return JSON.stringify([c.mode,!!c.openStart,c.fair,c.pref,c.max,c.rest,c.mins,c.duration,
      options.rated&&c.adapt,options.rated&&c.formScale,options.old&&c.balance,options.weights,
      c.courts.map(g=>[g.mode,g.d.slice().sort().join(','),g.s]),insert||'ask'])
  }
  return {rulesKey,opening,presets,percentages,requiresGrade,localWeights,single,doubles,bestSplit,banned,names,config,original,extremes,details,compare,gapScore,sig,describe}
})();
if(typeof module!=='undefined')module.exports=Match;
