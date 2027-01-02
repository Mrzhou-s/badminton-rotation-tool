'use strict';
const Fixtures=require('./fixtures');
const MixPlan=require('./mixplan');
const Rolling=require('./rolling');
const Horizon=require('./horizon');
const Strategies=require('./strategies');
const Match=require('./match');
const Form=require('./form');
const Planner=require('./planner');
const Rotation=require('./rotation');
const League=require('./league');
const R = (()=>{
  const MIN=60000,MAX_STREAK=4,MAX_PLAYERS=40,MAX_PAIRS=MAX_PLAYERS*(MAX_PLAYERS-1)/2;
  const copy=o=>JSON.parse(JSON.stringify(o));
  const ids=g=>g.teams.flat();
  const key=(a,b)=>a<b?a+'-'+b:b+'-'+a;
  const byId=(s,id)=>s.players.find(p=>p.id===+id);
  const live=s=>Object.values(s.running);
  const occupied=s=>new Set(live(s).flatMap(ids));
  const people=s=>s.players.filter(p=>p.status==='ready');
  // Registration is independent of temporary availability and old match records.
  const roster=s=>s.players.filter(p=>!p.hidden);
  const shortage=s=>Math.max(0,4-roster(s).length);
  const needPlayers=s=>`还需 ${shortage(s)} 人，名单满 4 人后可以排场`;
  const courtIds=s=>s.cfg.courts.map((c,i)=>c.mode==='off'?-1:i).filter(i=>i>=0);
  const court=(mode='d')=>({mode,d:['*'],s:'*'});
  const defaults=()=>({mode:'sync',openStart:false,fair:'games',pref:'social',balance:18,weights:[20,10,30,40],adapt:true,formScale:null,rest:'queue',mins:5,max:3,duration:15,courts:[court()]});
  const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  function create(title='我的羽球局',cfg=defaults(),now=Date.now()){
    return {version:13,nextMatch:1,id:uid(),title,created:now,updated:now,demo:false,started:0,cfg:copy(cfg),players:[],next:1,rules:{},history:[],running:{},round:1,wave:null,plan:[],seed:Math.floor(Math.random()*1e9),clock:null,serial:1};
  }
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:0;
  function credit(s,p) {
    const others=people(s).filter(x=>x!==p);
    if(!others.length)return;
    const inGame=live(s);
    p.credit=mean(others.map(x=>x.games+x.credit+(inGame.some(g=>ids(g).includes(x.id))?1:0)))-p.games;
    p.timeCredit=mean(others.map(x=>x.ms+(x.estimatedMs||0)+x.timeCredit+(inGame.find(g=>ids(g).includes(x.id))?s.cfg.duration*MIN:0)))-p.ms-(p.estimatedMs||0);
  }
  function add(s,v,now=Date.now()){
    const p={id:s.next++,name:String(v.name).trim(),sex:v.sex||'U',skill:+v.skill||0,rating:v.rating?copy(v.rating):null,play:v.play||'a',insert:v.insert!==false,
      status:'ready',joined:now,hold:null,last:-1,finished:0,idle:now,wait:0,rests:0,skips:0,games:0,singles:0,ms:0,peak:0,streak:0,estimatedMs:0,credit:0,timeCredit:0,prev:0};
    if(s.started){credit(s,p);s.mixOrigin=s.history.length}
    s.players.push(p);return p;
  }
  function reset(p){
    p.hold=null;
    if(p.streak>0){p.streak=0;p.rests++}
  }
  function hold(s,p,mode,now=Date.now(),mins=s.cfg.mins){
    if(['away','gone','resume'].includes(mode))s.mixOrigin=s.history.length;
    if(mode==='skip'){
      const c=p.last>=0&&courtIds(s).includes(p.last)?p.last:courtIds(s)[0];
      if(c==null)return false;
      p.hold={type:'skip',c,after:s.serial-1};
    } else if (mode==='clock') p.hold={type:'clock',until:now+mins*MIN};
    else if(mode==='away'||mode==='gone'){
      if(s.started)p.wait+=Math.max(0,now-p.idle);
      p.status=mode;p.hold=null;p.idle=now;
    } else if(mode==='resume'){
      if(p.status!=='ready'){credit(s,p);p.status='ready';p.idle=now}
      p.hold=null;
    } else if(mode==='clear')reset(p);
    else p.hold=null;
    return true;
  }
  function tick(s,now=Date.now()){
    if(s.endedAt)return false;
    let change=false;
    if(s.clock&&s.clock<=now){
      s.clock=null;change=true;
      // A full group break substitutes for automatic skips only.
      for(const p of people(s))if(!p.hold||p.hold.auto)reset(p);
    }
    const busy=occupied(s);
    for(const p of people(s)){
      if(busy.has(p.id))continue;
      if(p.hold?.type==='clock'&&p.hold.until<=now||
         !p.hold&&p.streak&&p.finished&&now-p.finished>=s.cfg.mins*MIN){
        reset(p);change=true;
      }
    }
    return change;
  }
  const blocked=(s,p,extra=false)=>p.status!=='ready'||!!p.hold&&!(extra&&p.hold.auto)||!extra&&p.streak>=s.cfg.max;
  // Never infer an equivalence between different rating systems. Numeric
  // club scores (including Zhongyu) share a scale chosen by the organizer.
  const proGrades=['三级运动员','二级运动员','一级运动员','运动健将','国际级运动健将'];
  // Supplied Flash (闪动) scale. L7 is followed by L8 and L9.
  const flashGrades=[
    ['L0.5','零基础','刚接触羽毛球，还在熟悉规范击球。'],
    ['L1','入门水平','了解规则，开始练习握拍、发球和击球。'],
    ['L1.5','初学水平','初步掌握基础动作，能打简单回合。'],
    ['L2','进阶初学','动作逐渐定型，开始有回位意识。'],
    ['L2.5','基础成型','能用常见技术完成基础单打和双打对抗。'],
    ['L3','中下水平','后场和网前都有基础，可以持续对抗。'],
    ['L3.5','中等水平','技术较全面，懂基本线路和双打配合。'],
    ['L4','中上水平','移动、衔接顺畅，能主动组织攻防。'],
    ['L4.5','中高水平','主要技术稳定，有较成熟的实战能力。'],
    ['L5','业余进阶','没有明显的技术短板，攻防转换顺畅。'],
    ['L5.5','业余高手','有突出的得分手段，能控制比赛节奏。'],
    ['L6','业余精英','业余俱乐部高水平，技术、战术和体能均衡。'],
    ['L6.5','业余准顶尖','业余精英中的高阶选手，实战接近顶尖。'],
    ['L7','业余顶尖','省赛高排位水平，有鲜明的技术特长。'],
    ['L8','省队退役','技术体系完整，稳定性和比赛经验突出。'],
    ['L9','国手级','国退级及以上水平，技术、意识和手感顶尖。']
  ];
  const flashGrade=v=>{
    const t=String(v||'').trim().replace(/^(?:闪动(?:评级)?[：:]?)?\s*/,'');
    const m=/^(?:lv\.?|l)?(\d{1,2}(?:\.\d+)?)级?$/i.exec(t);
    return flashGrades.find(g=>m?g[0]==='L'+Number(m[1]):g[1]===t)||null
  };
  const validSkill=x=>typeof x==='number'&&(x===0||x>=1&&x<=10&&Number.isInteger(x*10));
  // Allow restricted legacy labels only on reading early 1.1 records. They
  // are never rounded, force-mapped or used as standard Flash scores.
  const legacyFlash=v=>/^[\u4e00-\u9fffA-Za-z0-9.+\-分级★]{1,16}$/.test(v)&&
    (!/^[+-]?[\d.]+$/.test(v)||/^\d+(\.\d+)?$/.test(v)&&+v>0);
  const validRating=(p,legacy=false)=>validSkill(p.skill)&&(p.rating==null||
    typeof p.rating==='object'&&!Array.isArray(p.rating)&&typeof p.rating.value==='string'&&
    (p.rating.type==='pro'?proGrades.includes(p.rating.value):p.rating.type==='sd'&&p.rating.value.length<=16&&
      (!!flashGrade(p.rating.value)||legacy&&legacyFlash(p.rating.value))));
  const flashNumber=val=>{
    const g=flashGrade(val);return g?Number(g[0].slice(1)):0
  };
  function assessed(s){
    const pool=people(s),scores={},unknown=[],uncalibrated=[];
    const schemes=new Set(pool.map(p=>p.rating?.type||(p.skill?'zy':'')).filter(Boolean));
    const mode=schemes.size===1&&!pool.some(p=>p.rating&&p.skill)?[...schemes][0]:'club';
    for(const p of pool){
      let level=p.skill||0;
      if(p.rating){
        if(mode==='pro')level=proGrades.indexOf(p.rating.value)+1;
        if(mode==='sd')level=flashNumber(p.rating.value);
        if(!level)uncalibrated.push(p.id)
      }
      if(level)scores[p.id]=level;else unknown.push(p.id)
    }
    const avg=mean(Object.values(scores))||5;
    for(const id of unknown)scores[id]=avg;
    return {mode,scores,avg,uncalibrated}
  }
  const profile=s=>Form.make(s,assessed(s));
  const missing=s=>Match.config(s.cfg).required?Form.warning(profile(s)):'';
  function teamSex(team){
    if(team.some(p=>p.sex==='U'))return 'U';
    return team[0].sex===team[1].sex?team[0].sex:'X'
  }
  function sexCode(t){
    if(t[0].length===1)return teamSex(t.flat());
    let a=teamSex(t[0]),b=teamSex(t[1]);
    return 'MFXU'.indexOf(a)<='MFXU'.indexOf(b)?a+b:b+a;
  }
  function fixed(s){
    const out={};
    for(const [k,v] of Object.entries(s.rules))if(v==='fix'){
      const [a,b]=k.split('-').map(Number);out[a]=b;out[b]=a;
    }
    return out
  }
  function legalPair(s,f,a,b){
    return s.rules[key(a.id,b.id)]!=='ban'&&(!f[a.id]||f[a.id]===b.id)&&(!f[b.id]||f[b.id]===a.id);
  }
  function check(s,g,used=new Set(),extra=false) {
    const c=s.cfg.courts[g.c],single=g.teams[0].length===1;
    if(!c||c.mode==='off')return '该场地已关闭';
    if(g.insert&&s.insertPolicy==='off')return '当前已关闭穿插单打，请先调整设置';
    if(g.teams.length!==2||g.teams.some(t=>t.length!==(single?1:2)))return '请填写完整的两队';
    if(g.insert&&(!single||c.mode!=='d')||single&&c.mode==='d'&&!g.insert||!single&&c.mode==='s')return '比赛项目与场地设置不符';
    const f=fixed(s),seen=new Set(used),busy=occupied(s);
    const ts=g.teams.map(t=>t.map(id=>byId(s,id)));
    for(const p of ts.flat()){
      if(!p)return '名单中有已删除的球员';
      if(seen.has(p.id))return p.name+' 重复上场，请更换球员';
      seen.add(p.id);
      if(busy.has(p.id))return p.name+' 正在 '+(live(s).find(m=>ids(m).includes(p.id)).c+1)+' 号场比赛';
      if(p.status!=='ready')return p.name+' 暂离或已退场';
      if(p.hold&&(!extra||!p.hold.auto))return p.name+(p.hold.type==='skip'?' 正在等 '+(p.hold.c+1)+' 号场打完一局':' 正在定时休息');
      if(p.streak>=(extra?Math.min(MAX_STREAK,s.cfg.max+1):s.cfg.max))return p.name+' 已达到连打上限';
      if(single&&p.play==='d'||!single&&p.play==='s')return p.name+' 的项目意愿不符';
      if(g.insert&&!p.insert)return p.name+' 不接受临时单打';
    }
    if(!single)for(const [a,b] of ts){
      if(!legalPair(s,f,a,b))return '请检查 '+a.name+' 和 '+b.name+' 的固定或禁止搭档限制';
    }
    let code=sexCode(ts);
    if(single?c.s!=='*'&&c.s!==code:!c.d.includes('*')&&!c.d.includes(code))return '性别组合不符合场地规则，请检查未设置性别的球员';
    return '';
  }
  function validate(s,games,extra=false){
    if(shortage(s))return needPlayers(s);
    const required=missing(s);if(required)return required;
    const used=new Set(),courts=new Set();
    if(!games.length)return '没有可开始的对阵';
    if(s.clock)return '集体休息中，请先结束休息';
    if(s.cfg.mode==='sync'&&s.wave)return '请先结束当前轮次';
    for(const g of games){
      if(s.running[g.c]||courts.has(g.c))return '该场地已有比赛';
      courts.add(g.c);
      const err=check(s,g,used,extra);if(err)return err;
      ids(g).forEach(id=>used.add(id))
    }
    return ''
  }
  function begin(s,games,now=Date.now(),extra=false) {
    if(s.endedAt)return '活动已结束';
    tick(s,now);
    const why=validate(s,games,extra);if(why)return why;
    const sync=s.cfg.mode==='sync';
    if(!s.started){s.started=now;for(const p of people(s))p.idle=now}
    const form=Match.config(s.cfg).rated?profile(s):null;
    const flex=sync&&Fixtures.flexible(s)&&s.plan.length>0;
    let number=s.round;
    if(flex){
      if(!games.every(g=>g.fid))return '请选择预排中的场次';
      number=Fixtures.consume(s,games)
    }
    const finalPlan=sync&&(flex?!s.plan.length:s.plan.length===1&&s.plan[0].round===s.round);
    const assigned=new Set([...occupied(s),...games.flatMap(ids)]);
    const bench=people(s).filter(p=>!assigned.has(p.id));
    if(sync&&!flex){
      s.wave={ids:games.flatMap(ids),cs:games.map(g=>g.c),start:now,bench:bench.map(p=>p.id)};
      if(s.plan[0]?.round===s.round)s.plan.shift();
    }
    for(const game of games){
      const g={c:game.c,teams:copy(game.teams),insert:!!game.insert,over:!!extra,
        start:now,bench:bench.map(p=>p.name),rnd:sync?number:s.history.filter(x=>x.c===game.c).length+1,sync,serial:s.serial++,score:null};
      if(game.exchange)g.exchange=true;
      if(game.fid){g.fid=game.fid;g.rev=game.rev;g.orig=game.orig}
      Fixtures.identify(s,g);
      if(flex)g.flex=true;
      if(!form)g.practice=true;
      else if(!form.learning)g.baseline=Form.baseline(form,g);
      if(finalPlan)g.finalPlan=true;
      s.running[g.c]=g;
      for(const id of ids(g)){
        const p=byId(s,id);
        p.wait+=Math.max(0,now-p.idle);p.hold=null;
      }
    }
    return ''
  }
  function finish(s,c,now=Date.now(),score=undefined){
    const g=s.running[c];if(!g)return false;
    delete s.running[c];g.end=Math.max(g.start,now);
    if(score!==undefined)g.score=score;
    g.run=ids(g).map(id=>byId(s,id).streak+1);
    if(g.unclocked){g.recorded=true;g.estimatedMs=s.cfg.duration*MIN}
    s.history.push(g);
    const played=ids(g),busy=occupied(s);
    for(const p of people(s)){
      if(busy.has(p.id))continue;
      if(played.includes(p.id)){
        p.games++;p.streak++;p.peak=Math.max(p.peak,p.streak);
        if(played.length===2)p.singles++;
        p.ms+=Fixtures.ms(g);
        if(g.unclocked)p.estimatedMs=(p.estimatedMs||0)+g.estimatedMs;
        p.finished=g.end;p.idle=g.end;p.last=g.c;
        p.prev=g.teams.find(t=>t.includes(p.id)).find(x=>x!==p.id)||0;
        if(p.restNext){
          delete p.restNext;
          hold(s,p,'skip',g.end);
        }else if(p.streak>=s.cfg.max&&s.cfg.rest!=='queue'){
          hold(s,p,s.cfg.rest,g.end);
          if(p.hold){p.hold.auto=true;p.hold.after=g.serial}
        }
      }else if(p.hold?.type==='skip'&&p.hold.c===g.c&&g.serial>p.hold.after){
        reset(p)
      }else if(!p.hold&&p.last===g.c&&p.finished<=g.start&&p.streak)reset(p);
    }
    if(g.flex&&!live(s).some(a=>a.flex&&a.rnd===g.rnd)&&!s.plan.some(r=>r.round===g.rnd)){
      const used=new Set(s.history.filter(a=>a.flex&&a.rnd===g.rnd).flatMap(ids));
      for(const p of people(s))if(!used.has(p.id)&&!busy.has(p.id)&&p.joined<=g.start)p.skips=(p.skips||0)+1
    }
    if(s.wave&&live(s).length===0){
      for(const id of s.wave.bench||[]){
        const p=byId(s,id);if(p?.status==='ready')p.skips=(p.skips||0)+1
      }
      for(const p of people(s))if(!p.hold&&!s.wave.ids.includes(p.id)&&p.finished<=s.wave.start&&p.streak)reset(p);
      s.round=s.plan[0]?.round??Math.max(s.round+1,(s.plannedThrough||0)+1);s.wave=null;
    }
    if(!live(s).length&&!s.plan.length&&s.plannedThrough&&g.sync){
      g.finalPlan=true;delete s.plannedThrough;delete s.followPlan
    }
    tick(s,now);
    return true
  }
  function relations(s){
    const pairs={},opps={},quads={},splits={},singles={},wld={};
    const inc=(o,k)=>o[k]=(o[k]||0)+1;
    for(const p of s.players)wld[p.id]=[0,0,0];
    for(const g of s.history){
      const [a,b]=g.teams;
      if(a.length===2){
        inc(pairs,key(...a));inc(pairs,key(...b));
        inc(quads,ids(g).sort((x,y)=>x-y).join(','));
        inc(splits,[key(...a),key(...b)].sort().join('/'));
      }else inc(singles,key(a[0],b[0]));
      for(const x of a)for(const y of b)inc(opps,key(x,y));
      if(g.score)for(let i=0;i<2;i++)for(const x of g.teams[i]){
        const d=Form.winOnly(g.score)?(g.score.winner===i?1:-1):g.score[i]-g.score[1-i];
        if(wld[x])wld[x][d===0?2:d>0?0:1]++;
      }
    }
    return {pairs,opps,quads,splits,singles,wld};
  }
  // Keep only the best team split for each player set. Masks are local to
  // this pool, so IDs from players who left do not consume any mask bits.
  function catalog(s,pool,now,seed,rel=relations(s),info=false,x=null){
    const f=fixed(s),assessment=assessed(s),cf=s.cfg;
    const rank=[],single=[],doubles=[],pairs=[];
    const social=cf.pref!=='random',b=cf.balance/100;
    const beta=!!x&&!x.old&&!x.random&&!x.cycle;
    const cycle=x?.cycle?Planner.singles(s):null;
    const n=pool.length,full=people(s).length,wide=n>20;
    // Among equal loads, avoid locking the same quartets together by idle time.
    const flexible=x?.ordinary&&n>=7&&cf.fair==='games'&&x.open.every(c=>c.mode==='d');
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
    const stats=pool.map(p=>cf.fair==='games'?p.games+p.credit:(p.ms+(p.estimatedMs||0)+p.timeCredit)/(cf.duration*MIN));
    const mid=mean(stats);
    const five=full===5&&courtIds(s).length===1&&cf.max>=3&&s.history.slice(-2).some(g=>g.insert);
    const lowSingle=Math.min(...pool.map(p=>p.singles));
    // In a five-person doubles/singles rotation the first two people
    // benched become the next singles pair. Reserve the first of those
    // places for someone who has played fewer singles.
    const shareSingles=beta&&five&&pool.every(p=>p.play==='a'&&p.insert);
    for(let i=0;i<n;i++){
      const p=pool[i];
      let waiting=s.started?Math.max(0,(now-p.idle)/MIN/cf.duration):0;
      // When the five-player group played a singles tie two games ago,
      // rotate that extra load without letting anyone reach a fourth game.
      const fatigue=p.streak>=2?(five?0:x?.rated&&!x.learning?45*(p.streak-1):310*p.streak):0;
      let rotation=0;
      if(five){
        rotation=Math.min(shareSingles?1:3,p.singles-lowSingle)*(shareSingles?900:190);
        if(s.history[s.history.length-1]?.insert&&p.streak)rotation+=shareSingles?720:210
      }
      rank[i]=info?0:(mid-stats[i])*1800+Math.min(waiting,12)*(flexible?5:35)-fatigue+rotation;
    }
    const skill=p=>assessment.scores[p.id]||assessment.avg,opp=(x,y)=>rel.opps[key(x.id,y.id)]||0;
    // Four-player singles: two matches form one equal-play pair of rounds.
    // A bounded bonus breaks ties in favor of the least-used pairing.
    const singlesCycle=full===4&&n===4&&cf.fair==='games'&&cf.pref==='legacy'&&cf.balance<50&&
      courtIds(s).length===1&&cf.courts[courtIds(s)[0]].mode==='s'&&cf.courts[courtIds(s)[0]].s==='*'&&pool.every(p=>p.play!=='d');
    const least=singlesCycle?Math.min(...pool.flatMap((p,i)=>pool.slice(i+1).map(q=>opp(p,q)))):-1;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      const a=pool[i],d=pool[j],mask=wide?0:(1<<i)|(1<<j),fair=rank[i]+rank[j];
      const sum=skill(a)+skill(d);
      if(a.play!=='d'&&d.play!=='d'){
        const penalty=social?(1-b)*opp(a,d)*46+b*Math.abs(skill(a)-skill(d))*50:0;
        const card={i,j,mask,code:teamSex([a,d]),accept:a.insert&&d.insert,teams:[[a.id],[d.id]]};
        if(beta){
          const {quality,ban}=Match.single(x,rel,a.id,d.id);
          card.score=fair+quality*3+random()-(ban?1e5:0);card.quality=quality;card.ban=ban
        }else if(cycle){
          const used=cycle.count[key(a.id,d.id)]||0;
          if(used>cycle.min)continue;
          card.score=fair+random()
        }else card.score=fair-penalty+(singlesCycle&&opp(a,d)===least?1000:0)+random()*4;
        single.push(card);
      }
      if(a.play!=='s'&&d.play!=='s'&&legalPair(s,f,a,d)){
        const k=key(a.id,d.id);
        const fee=(rel.pairs[k]||0)*66+(a.prev===d.id||d.prev===a.id?24:0);
        pairs.push({i,j,mask,a,d,k,fair,sum,fee,wish:s.rules[k]==='wish'?38:0,sex:teamSex([a,d])})
      }
    }
    // Keep the difference between (say) 5 and 6 partnerships meaningful
    // even in a long social session. Only compare teams from the same pool.
    let ordinary=null;
    if(beta&&!info&&x.ordinary&&!x.singles){
      const restricted=Object.keys(s.rules).length||!x.open.some(c=>c.mode!=='s'&&c.d.includes('*'));
      const reach=restricted?League.coverage(s,pool,{pairs,single:[]},key):null;
      ordinary=Rotation.scoring(pool,pairs,rel,x,key,reach)
    }
    if(!ordinary&&beta&&!x.rated&&x.open.every(c=>c.mode==='d'&&c.d.length===1&&c.d[0]==='XX')){
      const mixed=pairs.filter(t=>t.sex==='X');
      if(mixed.length)x={...x,mixedMean:mean(mixed.map(t=>rel.pairs[t.k]||0))}
    }
    function split(a,d){
      const code='MFXU'.indexOf(a.sex)<='MFXU'.indexOf(d.sex)?a.sex+d.sex:d.sex+a.sex;
      const teams=[[a.a.id,a.d.id],[d.a.id,d.d.id]];
      let score=0,quality=0,special=0,ban=false,risk=0,cost=0;
      if(!info){
        const quad=[a.a.id,a.d.id,d.a.id,d.d.id].sort((x,y)=>x-y).join(',');
        const sp=[a.k,d.k].sort().join('/');
        const vs=ordinary?0:opp(a.a,d.a)+opp(a.a,d.d)+opp(a.d,d.a)+opp(a.d,d.d);
        if(beta){
          const again=a.a.prev===a.d.id||d.a.prev===d.d.id;
          if(ordinary)quality=ordinary(teams,a.k,d.k,quad,sp,again);
          else ({quality,special,ban,risk,cost}=Match.doubles(x,rel,teams,[a.k,d.k],vs,quad,sp,again));
          quality+=a.wish+d.wish;
          score=a.fair+d.fair+quality*3-risk*400+random()-(ban?1e5:0)
        }else{
          const rotate=a.fee+d.fee+vs*5+Math.min(4,rel.quads[quad]||0)*(full===6?8:78)+(rel.splits[sp]||0)*(full===6?360:42);
          score=a.fair+d.fair+a.wish+d.wish-(social?(1-b)*rotate+b*Math.abs(a.sum-d.sum)*56:0)+random()*4;
        }
      }
      // Nine games at most per planning window, with a capped cost of 180
      // each. Even one severe risk outweighs all lower tiers combined.
      // With exactly four players there is no way to change the quartet.
      // Keep the risk tiers and continuous penalty, but allow rotation
      // between safe splits rather than fixing one team for the whole night.
      const price=(risk===2?10:risk)*2000+(full===4?0:cost);
      return {mask:a.mask|d.mask,code,teams,score,quality,special,ban,risk,cost,price};
    }
    // Above 20 available players, keep the legal teams, never all 274,170 games.
    const uniform=flexible&&x.open.length>1&&n>=6*x.open.length&&!Object.keys(s.rules).length&&
      x.open.every(c=>c.d.length===1&&c.d[0]===x.open[0].d[0]);
    if(wide||uniform)return {single,pairs,rank,split,random,flexible};
    if(cf.courts.some(c=>['a','d'].includes(c.mode))){
      for(const a of pairs)for(const d of pairs){
        if(d.i<=a.i||a.mask&d.mask)continue;
        doubles.push(split(a,d))
      }
    }
    return {single,doubles}
  }
  function fits(c,card,single,insert){
    return single?(!insert||card.accept)&&(c.s==='*'||card.code===c.s):c.d.includes('*')||c.d.includes(card.code)
  }
  function eligibility(s){
    const pool=s.players.filter(p=>p.status!=='gone');
    const cards=catalog(s,pool,0,1,relations(s),true);
    if(cards.pairs)return League.coverage(s,pool,cards,key);
    const {single,doubles}=cards;
    const sets={},can=new Set(),matches=new Set(),opponents=new Set();
    for(const i of courtIds(s)){
      const c=s.cfg.courts[i];let count=0;
      for(const list of [single,doubles]){
        const one=list===single;
        if(one&&c.mode==='d'||!one&&c.mode==='s')continue;
        const ident=one?'s'+c.s:'d'+c.d.join();
        if(sets[ident]!=null){count+=sets[ident];continue}
        let num=0;
        for(const item of list)if(fits(c,item,one,false)){
          num++;
          for(const i of item.teams[0])for(const j of item.teams[1])opponents.add(key(i,j));
          for(const t of item.teams){t.forEach(id=>can.add(id));if(!one)matches.add(key(...t))}
        }
        sets[ident]=num;count+=num;
      }
      sets['c'+i]=count;
    }
    return {matches,opponents,can,counts:sets,excluded:pool.filter(p=>p.status==='ready'&&!can.has(p.id))}
  }
  function buildGroups(s,games){
    const seen=new Set([...occupied(s),...games.flatMap(ids)]);
    const waiting=people(s).filter(p=>!seen.has(p.id));
    const singles=games.filter(g=>g.teams[0].length===1);
    const groups={};
    for(const g of singles)groups[g.c]=[];
    // Give each singles court a third member before a fourth is assigned.
    for(let pass=0;pass<2;pass++)for(const g of [...singles].sort((a,b)=>Number(s.cfg.courts[a.c].s==='*')-Number(s.cfg.courts[b.c].s==='*'))){
      const rule=s.cfg.courts[g.c].s;
      const p=waiting.filter(x=>!seen.has(x.id)&&x.play!=='d'&&(!g.insert||x.insert)&&
        (rule==='*'||x.sex!=='U'&&(rule==='X'||rule===x.sex)))
        .sort((a,b)=>Number(blocked(s,a))-Number(blocked(s,b))||a.idle-b.idle||a.games-b.games)[0];
      if(p){seen.add(p.id);groups[g.c].push(p.id)}
    }
    return groups
  }
  function draw(s,now=Date.now(),opts={}){
    const x=Match.config(s.cfg),limit=Rolling.span(s,x,opts);
    if(limit){
      const selected=Rolling.obtain(s,x,opts,limit,n=>forecast(s,n,now,[],opts.salt||0),games=>!validate(s,games));
      if(selected)return selected
    }
    return chooseRound(s,now,opts)
  }
  function chooseRound(s,now,opts){
    const x=profile(s);
    const result=selectRound(s,now,opts,x);
    if(!x.rated||!result.length||opts.extra)return result;
    return Strategies.improve(s,result,x,relations(s),g=>!check(s,g))
  }
  function selectRound(s,now,opts,profileNow){
    if(s.endedAt)return [];
    if(shortage(s))return [];
    const busy=occupied(s),extra=!!opts.extra;
    for(const id of opts.reserved||[])busy.add(id);
    const open=opts.only||courtIds(s).filter(i=>!s.running[i]);
    const all=people(s).filter(p=>!busy.has(p.id));
    const pool=all.filter(p=>!blocked(s,p,extra));
    if(s.clock||!open.length||s.wave)return [];
    let seed=(s.seed+Math.imul(99991,s.serial)+17*(opts.salt||0))>>>0;
    const c=open[0];
    // Preserve the 1.5.2 cold start for all score-based modes.
    const x=profileNow.learning&&!profileNow.learning.anchored&&!profileNow.learning.games
      ?{...profileNow,rated:false,learning:null,weights:Match.opening}:profileNow;
    if(x.missing.length)return [];
    if(x.ordinary&&x.open.length===open.length&&x.singles&&x.open.every(rule=>rule.s==='*')&&
       (!opts.salt||opts.remaining)&&!extra&&!opts.only){
      const block=Planner.parallel(s,pool,open);
      if(block&&!validate(s,block))return block
    }
    if(x.cycle&&x.open.length===open.length){
      const ordered=Planner.cyclic(s,pool,open,opts.salt||0,opts.booked);
      if(ordered)return ordered
    }
    const rel=relations(s);
    const singleCourt=!x.old&&!x.random&&!extra&&opts.force==null&&x.open.length===1&&s.cfg.courts[c].mode==='d';
    const allowSingle=opts.allowInsert!==false&&s.insertPolicy!=='off';
    const oneOpen=x.open.length===1&&!extra&&opts.force==null&&opts.only==null&&!x.old&&!x.cycle&&open.length;
    // Limited singles eligibility or a changing roster can leave a permanent
    // gap even while a doubles game is currently possible.
    if(oneOpen&&allowSingle&&all.length>=5&&all.length<=7&&x.open[0].mode!=='s'&&all.every(p=>(!p.hold||p.hold.auto)&&!p.restNext)){
      const needMix=all.length===5&&(x.open[0].mode==='a'||all.some(p=>!p.insert||p.play!=='a')||
        x.open[0].d.length>1||s.players.some(p=>p.status!=='ready')||s.cfg.fair==='time'||s.cfg.max<3||
        s.history.length>0&&Math.max(...all.map(p=>p.games))-Math.min(...all.map(p=>p.games))>1)||all.some(p=>p.play==='s')||
        all.length===7&&x.open[0].mode==='a'&&s.history.length&&Math.max(...all.map(p=>p.games))-Math.min(...all.map(p=>p.games))>1;
      if(needMix){
        const mix=MixPlan.choose(s,all,catalog(s,all,now,seed,rel,false,x),c,now,opts.remaining,fits,Match.bestSplit,rel,x.ordinary);
        if(mix&&!check(s,mix[0]))return mix
      }
    }
    if(singleCourt&&x.ordinary&&x.weights[0]===50&&(all.length===7||all.length===8)){
      const cycle=(all.length===7?Planner.seven:Planner.eight)(s,all,c,rel,opts.salt||0);
      if(cycle&&!validate(s,cycle))return cycle
    }
    const standard=singleCourt&&all.length===6&&all.every(p=>!p.hold||p.hold.auto);
    const competitive=singleCourt&&x.adapt&&x.weights[2]>0;
    const planSmall=all.length===7||competitive&&(all.length===8||standard&&Planner.splitSix(all,x));
    const balanced=singleCourt&&planSmall&&(x.rated&&!x.learning||all.length===7&&x.ordinary)&&s.cfg.max>=2&&
      s.cfg.fair==='games'&&!Object.keys(s.rules).length&&all.every(p=>(!p.hold||p.hold.auto&&p.streak>=s.cfg.max)&&!p.restNext&&p.play!=='s'&&!p.credit);
    const cards=catalog(s,standard||balanced?all:pool,now,seed,rel,false,x);
    if(standard||balanced){
      const plan=(balanced?Planner.competitive:Planner.six)(s,all,c,cards.doubles.filter(g=>fits(s.cfg.courts[c],g,false,false)),x,seed,rel);
      if(plan&&!check(s,plan[0]))return plan
    }
    const {single,doubles}=(standard||balanced)&&pool.length<all.length?catalog(s,pool,now,seed,rel,false,x):cards;
    const horizon=Horizon.depth(all.length,opts.remaining);
    const league=cards.pairs?League.prepare(s,pool,cards,x,horizon):null;
    const options=new Map();
    const menu=(i,one,insert)=>{
      if(league)return league.menu(i,one,insert);
      const c=s.cfg.courts[i],cache=(one?'s'+c.s+insert:'d'+c.d.join());
      if(!options.has(cache)){
        const seen=new Map();
        for(const card of one?single:doubles)if(fits(c,card,one,insert)){
          if(!seen.has(card.mask))seen.set(card.mask,[]);
          seen.get(card.mask).push(card)
        }
        const best=Array.from(seen.values(),list=>list.length===1?list[0]:Match.bestSplit(list));
        options.set(cache,best.sort((a,b)=>b.score-a.score))
      }
      return options.get(cache)
    };
    const cs=s.cfg.courts;
    const cfg=open.map(i=>({c:i,one:cs[i].mode==='s',insert:false}));
    const slots=()=>cfg.reduce((sum,z)=>sum+(z.one?2:4),0);
    const total=all.length,n=pool.length;
    const ideal=Math.min(n,Math.floor(total*s.cfg.max/(s.cfg.max+1)));
    const auto=cfg.filter(z=>cs[z.c].mode==='a');
    for(const z of auto.slice().reverse()){
      if(slots()>ideal&&!(cfg.length===1&&total===4&&n===4)||!menu(z.c,false,false).length)
        z.one=!!menu(z.c,true,false).length;
      if(z.one&&!menu(z.c,true,false).length)z.one=false;
    }
    const startSlots=slots(),bench=Math.max(0,total-startSlots);
    const tired=all.filter(p=>p.streak>=Math.min(2,s.cfg.max-1||1)).length;
    const afterInsert=s.history.slice(-2*Math.max(1,cfg.length)).some(g=>g.insert);
    // Forecast consecutive-play pressure one round before the hard cap.
    const squeeze=total>4&&total>=startSlots&&tired>bench&&
      (startSlots>ideal||n<startSlots)&&!afterInsert&&tired>0;
    const insertable=cfg.filter(z=>cs[z.c].mode==='d'&&menu(z.c,true,true).length)
      .sort((a,b)=>menu(b.c,false,false).length-menu(a.c,false,false).length||b.c-a.c);
    let need=0;
    if(!extra&&allowSingle){
      if(squeeze)need=Math.max(1,Math.ceil((startSlots-ideal)/2));
      if(startSlots>n&&total>=startSlots&&total>4)need=Math.max(need,Math.ceil((startSlots-n)/2));
      if(total<startSlots&&n>=2&&n%4>=2&&cfg.every(z=>!z.one))need=1;
      if(total===4&&startSlots===4&&n<4&&n>=2)need=1;
    }
    if(!extra&&allowSingle&&!x.old&&opts.force==null&&!opts.only&&!busy.size&&insertable.length===cfg.length&&
      cfg.length>1&&all.every(p=>p.play==='a'&&p.insert&&(!p.hold||p.hold.auto)&&!p.restNext)&&
      cfg.every(z=>cs[z.c].d.includes('*')||cs[z.c].d.includes('MM')&&all.every(p=>p.sex==='M')||cs[z.c].d.includes('FF')&&all.every(p=>p.sex==='F'))){
      const singles=Horizon.capacity(s,all,cfg,opts.remaining);
      // With exactly four per court a rated opening can give every tier
      // its own doubles game. The next projection redistributes the rests.
      const gradedOpening=x.rated&&x.adapt&&x.weights[3]>0&&!x.learning&&
        all.length===cfg.length*4&&s.cfg.max>=3&&all.every(p=>!p.games&&!p.streak);
      if(singles!=null&&!gradedOpening)need=singles
    }
    if(oneOpen&&total===5&&s.cfg.max===3&&allowSingle&&insertable.length&&n>=4&&
        all.every(p=>p.play==='a'&&p.insert)&&!x.random){
      need=(s.history.length-(s.mixOrigin||0))%3===2?1:0
    }
    if(opts.force!=null)need=0;
    for(const z of cfg){
      if(insertable.indexOf(z)>=0&&insertable.indexOf(z)<need||opts.force===z.c){
        z.one=true;z.insert=cs[z.c].mode==='d';
      }
    }
    function solve(layout){
      if(league)return league.solve(layout);
      const lists=layout.map(z=>({...z,list:menu(z.c,z.one,z.insert)}));
      // Prioritize the least flexible courts. Keep several disjoint partial
      // assignments to avoid sacrificing a mixed court to a free court.
      lists.sort((a,b)=>a.list.length-b.list.length||a.c-b.c);
      const anticipate=!x.old&&!x.random&&!x.cycle&&s.cfg.mode==='sync'&&pool.length>=4;
      let beam=[{mask:0,games:[],score:0,count:0}];
      for(const z of lists){
        const next=new Map();
        const put=(mask,x)=>{if(!next.has(mask)||next.get(mask).score<x.score)next.set(mask,x)};
        for(const prev of beam){
          let tried=0;
          for(const v of z.list){
            if(v.mask&prev.mask)continue;
            const mask=v.mask|prev.mask;
            const item={c:z.c,teams:v.teams,insert:z.insert};
            const size=z.one?2:4;
            let penalty=0;
            if(z.one&&z.insert&&total>5){
              for(const t of v.teams)penalty+=Math.min(4,byId(s,t[0]).singles)*110
            }
            put(mask,{mask,games:prev.games.concat([item]),score:prev.score+1e8+size*1e6+v.score-penalty,count:prev.count+size});
            if(++tried>=(lists.length===1?(anticipate?8:1):16))break;
          }
          put(prev.mask,prev);
        }
        beam=[...next.values()].sort((a,b)=>b.score-a.score).slice(0,24)
      }
      return anticipate?Planner.lookahead(beam,lists,pool,s.cfg,horizon,x.ordinary):beam[0];
    }
    let result=solve(cfg);
    if(result.games.length<cfg.length){
      for(const z of cfg){
        if(cs[z.c].mode!=='a'&&!z.insert)continue;
        const alt=cfg.map(x=>x===z?{...x,one:!x.one,insert:false}:x);
        const b=solve(alt);if(b.games.length>result.games.length||b.games.length===result.games.length&&b.count>result.count)result=b;
      }
    }
    const ordered=result.games.sort((a,b)=>a.c-b.c);
    if(x.ordinary&&ordered.length>1&&ordered.every(g=>cs[g.c].mode==='s'&&cs[g.c].s==='*')){
      return Rotation.singles(ordered,rel,key)
    }
    if(x.ordinary&&ordered.length===2&&!Object.keys(s.rules).length){
      return Rotation.twoCourts(ordered,pool,rel,x,key,g=>!check(s,g,new Set(),extra))
    }
    return ordered
  }
  function constraints(s){
    const list=people(s);
    const minMale={MM:4,FF:0,XX:2,MX:3,FX:1,MF:2};
    const sexErrors=[];
    for(const sex of ['M','F']){
      let need=0;
      for(const i of courtIds(s)){
        const c=s.cfg.courts[i];
        const d=c.d.includes('*')?0:Math.min(...c.d.map(code=>sex==='M'?minMale[code]:4-minMale[code]));
        const one=c.s==='*'?0:c.s==='X'?1:c.s===sex?2:0;
        need+=c.mode==='d'?d:c.mode==='s'?one:Math.min(d,one);
      }
      const n=list.filter(p=>p.sex===sex).length;
      const ideal=Math.ceil(need*(s.cfg.max+1)/s.cfg.max);
      const label=sex==='M'?'男':'女';
      if(need>n)sexErrors.push('每轮至少需要 '+need+' 名'+label+'球员，目前只有 '+n+' 名');
      else if(need&&ideal>n)sexErrors.push('每轮至少要 '+need+' 名'+label+'球员，连打不超过 '+s.cfg.max+' 场并持续开满至少需 '+ideal+' 名，当前有 '+n+' 名');
    }
    return sexErrors.length?sexErrors.join('。')+'。建议放宽场地组合、减少用场或安排短休。':''
  }
  function listInsert(s){
    return people(s).filter(p=>p.play!=='d'&&p.insert).length>=2
  }
  function loadAdvice(s){
    if(shortage(s))return needPlayers(s);
    const n=people(s).length,c=courtIds(s);
    const d=c.filter(i=>s.cfg.courts[i].mode==='d').length,one=c.filter(i=>s.cfg.courts[i].mode==='s').length;
    const required=4*d+2*(c.length-d),cap=Math.floor(n*s.cfg.max/(s.cfg.max+1)),maxD=Math.floor(n/4);
    const safe=Math.floor(cap/4);
    if(!c.length)return '没有开放的场地，请至少开启一片。';
    if(required>n)return `${n} 人无法同时填满 ${c.length} 片场，至少需要 ${required} 人。${d===c.length?`最多同时开 ${maxD} 片双打，${safe?'连续轮换建议开 '+safe+' 片':'请安排集体短休或改为单打'}${safe&&n>=safe*4+3?'，余下人员可搭配单打':''}。`:'请减少场地或改用单打。'}`;
    if(n===4&&d===1)return '4 人双打无替补，连打至上限后需集体短休。';
    if(s.cfg.max===3&&n>=5&&n===d*5&&d===c.length&&listInsert(s))return `建议打两轮双打后，临时插入${d>2?'部分':'一场'}单打，让更多球友休息。`;
    if(one*3+d*4>n)return '单打每场建议至少 3 人，当前替补不足，可减少场地或轮流短休。';
    if(required>cap)return `每轮至少上场 ${required} 人，连打上限 ${s.cfg.max} 场时建议每轮不超过 ${cap} 人。可改单打或分批休息。`;
    return ''
  }
  function project(s,now=Date.now()){
    const t=copy(s);
    let when=now;
    for(const g of live(t).sort((a,b)=>a.start-b.start)){
      const end=Math.max(now,g.start+t.cfg.duration*MIN);
      g.projected=true;finish(t,g.c,end,null);when=Math.max(when,end)
    }
    tick(t,when);return {t,when}
  }
  function forecast(s,num,now=Date.now(),keep=[],salt=0,preserveSlots=false,interactive=false){
    if(s.endedAt)return {out:[],error:'活动已结束'};
    if(shortage(s))return {out:[],error:needPlayers(s)};
    const problem=missing(s);if(problem)return {out:[],error:problem};
    const {t,when}=project(s,now);
    t.plan=[];delete t.plannedThrough;let at=when;const out=[];
    // Snapshots may carry only a sparse set of protected rounds. An
    // existing free-start table, in contrast, may have intentional gaps.
    if(keep.length&&keep.length!==s.plan.length&&!keep.some(r=>r.games.some(g=>g.fid))){
      const sparse=keep;keep=Array.from({length:num},(_,i)=>sparse.find(r=>r.round===t.round+i)||{round:t.round+i,games:[]})
    }
    const startRound=t.round,limit=Math.max(startRound-1,s.plannedThrough||0,...keep.map(x=>x.round));
    const taken=[...s.history,...live(s)].filter(g=>g.flex);
    // Count protected singles as reserved meetings, then transfer one meeting
    // from the reservation to simulated history when its original slot arrives.
    const booked=Match.config(s.cfg).fullCycle&&keep.length?{}:null;
    const book=(g,delta)=>{
      if(!booked||g.teams[0].length!==1)return;
      const k=key(...ids(g));booked[k]=(booked[k]||0)+delta
    };
    if(booked)for(const row of keep.slice(0,num))for(const g of row.games){
      if(Fixtures.protectedGame(row,g)||g.preserve)book(g,1)
    }
    // Synchronous for the engine, cooperatively time-sliced for the local
    // editor. The snapshot, seed, reservations and final refinement stay
    // identical to a single call, and no partial table is ever installed.
    let i=0;
    function step(){
      const deadline=interactive?Date.now()+16:0;
      for(;i<num;i++){
        if(interactive&&Date.now()>=deadline)return {out,resume:step};
        tick(t,at);
        const k=keep[i];
        t.round=k?k.round:limit+1+i-keep.length;
        const pinned=k?k.games.filter(g=>Fixtures.protectedGame(k,g)||g.preserve):[];
        const played=k?taken.filter(g=>g.rnd===k.round):[];
        const reserved=pinned.concat(played).flatMap(ids);
        const locked=!!pinned.length;
        for(const g of pinned)book(g,-1);
        function select(){
          if(!locked&&!played.length&&(!preserveSlots||k.games.length===courtIds(t).length)){
            const picked=chooseRound(t,at,{salt,remaining:num-i,booked});
            if(!preserveSlots||picked.length===k.games.length)return picked
          }
          const fixed=copy(pinned);
          for(const g of fixed)delete g.preserve;
          const only=k.games.filter(g=>!pinned.includes(g)).map(g=>g.c);
          if(!only.length)return fixed;
          const selected=chooseRound(t,at,{only,reserved,salt,remaining:num-i});
          if(selected.length!==only.length)return [];
          return fixed.concat(selected).sort((a,b)=>a.c-b.c)
        }
        let games=select(),pause=false;
        let why=validate(t,games);
        if(t.clock||why&&(!games.length||locked)){
          pause=true;t.clock=Math.max(at+t.cfg.mins*MIN,t.clock||0);at=t.clock;tick(t,at);
          games=select();why=validate(t,games);
        }
        if(why)return {out,error:`第 ${t.round} 轮${locked?'已锁定，':''}${why}。请调整名单、休息或解锁。`};
        out.push({round:t.round,games,locked:!!k?.locked,pause});
        begin(t,games,at);at+=t.cfg.duration*MIN;
        for(const g of games)finish(t,g.c,at);
      }
      if(!preserveSlots&&!live(s).length)Rotation.refine(s,out,Match.config(s.cfg),key,relations);
      return {out,error:''}
    }
    return step()
  }
  return {Fixtures,MAX_STREAK,MAX_PLAYERS,MAX_PAIRS,profile,missing,Match,Form,Planner,create,defaults,court,add,byId,key,people,roster,shortage,needPlayers,ids,live,occupied,copy,MIN,uid,hold,tick,blocked,courtIds,validSkill,validRating,proGrades,flashGrade,flashGrades,assessed,sexCode,fixed,check,validate,begin,finish,relations,eligibility,buildGroups,draw,loadAdvice,constraints,project,forecast};

})();
if (typeof module!=='undefined')module.exports=R;
