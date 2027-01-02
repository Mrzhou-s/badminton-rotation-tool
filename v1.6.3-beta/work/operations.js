// Both local and shared play use these operations. Only the host commits them.
// Never accept a replacement activity, a clock value or a storage command from a peer.
function perform(op, values={}) {
  if(Rooms.peer())return Friends.send(op,values);
  const result=applyOperation(op,values);
  afterOperation(op,result,values);
}
function afterOperation(op,result,values={}){
  if(op==='signup')Friends.identify(result.player);
  if(op==='generate'||op==='tail'){scheduleView='all';fixtureFilter='all'}
  if(op==='tail')return goPage('schedule');
  if(op==='repair')return;
  if(!dlg.open&&s.plan.length&&(op==='status'&&values.how==='gone'||['remove','players','settings','rules'].includes(op))&&Schedule.impact(s).size)return repairDialog();
  if(op==='rules')rulesDialog();
  if(op==='settings')goPage('live');
}
function removal(id){
   const list=R.roster(s),all=id===null;
   const leaving=list.filter(p=>all||p.id===id);
   if(!leaving.length)throw Error('名单中没有可移除的球员');
   const drop=new Set(leaving.map(p=>p.id)),busy=occupied(s);
   if(leaving.some(p=>busy.has(p.id)))throw Error(all?'请先结束正在进行的比赛':'请先结束该球员的比赛');
   const remaining=list.length-leaving.length;
   return {list,all,leaving,remaining,drop};
}
function checkPlanSize(n){
  const limit=Match.config(s.cfg).fullCycle?R.MAX_PAIRS:30;
  if(s.cfg.mode!=='sync'||!Number.isInteger(n)||n<1||n>limit)throw Error('统一轮次可生成 1～'+limit+' 轮');
  if(s.plan.slice(n).some(r=>r.games.some(g=>Fixtures.protectedGame(r,g))))throw Error('缩短赛程会移除锁定轮次，请先解锁');
}
function applyOperation(op,v,remote=false,prepared=null){
  if(remote&&(v.extra||op==='preview'&&v.type==='extra'||extra&&['start','complete','fixtureStart'].includes(op)))throw Error('临时放宽连打只能由创建者确认');
  if(s.endedAt)throw Error('活动已结束，请联系创建者恢复活动');
  const commit=(fn,message,options={})=>{
    const notice=change(fn,message,{remote,keepForm:remote,...options});
    return {ok:true,message:notice||message};
  };
  const revise=(fn,message)=>commit(fn,message,{replan:true,keepLocked:op==='status'||op==='players'&&!v.id});
  const member=id=>{
    const p=Number.isSafeInteger(id)&&byId(s,id);
    if(!p||p.hidden)throw Error('球员已移除，请核对名单');
    return p;
  };
  switch(op){
    case 'signup':
    case 'players':{
      if(op==='signup'&&!Rooms.friends())throw Error('本房间由房主统一报名');
      if(!Array.isArray(v.values)||!v.values.length||v.values.length>R.MAX_PLAYERS)throw Error('请检查报名人数');
      const editing=v.id?member(v.id):null;
      if((editing||op==='signup')&&v.values.length!==1||op==='signup'&&editing)throw Error('请一次报名一人');
      const players=v.values.map(input=>{
        const {name,sex,play,insert,skill,rating}=input;
        if(typeof name!=='string'||typeof sex!=='string'||!owns(sexNames,sex)||typeof play!=='string'||!owns(playNames,play)||typeof insert!=='boolean'||
           !R.validRating(input,!!editing&&editing.rating?.value===rating?.value))throw Error('请核对球员信息');
        return {name:name.trim(),sex,play,insert:play!=='d'&&insert,skill,rating:rating?{type:rating.type,value:rating.value}:null};
      });
      checkPlayers(players,R.roster(s).filter(p=>p!==editing));
      if(s.players.length+(editing?0:players.length)>500)throw Error('本活动历史名单已满，请另开活动');
      if(editing&&players[0].play==='s'&&R.fixed(s)[editing.id])throw Error('请先解除固定搭档，再改为只打单打');
      if(op==='signup'&&needsSex(s.cfg)&&players[0].sex==='U')throw Error('本场有性别限制，请先选择性别');
      let added;
      const result=revise(()=>{
        s.demo=false;
        if(editing)Object.assign(editing,players[0]);
        else {
          selected='all';
          for(const profile of players)added=R.add(s,profile);
        }
      },editing?'已更新球员':op==='signup'?'报名成功':players.length===1?'已加入活动':'已添加 '+players.length+' 人');
      if(op==='signup')result.player=[added.id,added.joined];
      return result;
    }
    case 'remove':{
      const {drop,remaining}=removal(v.id);
      return revise(()=>{
        // Keep identities referenced by scores or a partly finished round.
        const recorded=new Set(s.history.flatMap(ids).concat(s.plan.flatMap(r=>r.games.flatMap(ids))));
        s.players=s.players.filter(p=>{
          if(!drop.has(p.id))return true;
          if(!p.games&&!recorded.has(p.id)&&!s.wave?.ids.includes(p.id))return false;
          if(p.status==='ready')R.hold(s,p,'gone');
          p.status='gone';p.hold=null;p.hidden=true;return true;
        });
        if(s.wave?.bench)s.wave.bench=s.wave.bench.filter(i=>!drop.has(i));
        for(const k of Object.keys(s.rules))if(k.split('-').some(i=>drop.has(+i)))delete s.rules[k];
        if(!remaining)s.clock=null;
        selected='all';
      },v.id===null?'名单已清空，比赛记录已保留':'已移除球员');
    }
    case 'status':{
      const p=member(v.id),{how,mins}=v;
      if(v.before!==attendance(p))throw Error('球员状态已变化，请重新选择');
      if(occupied(s).has(p.id)){
        if(!['restNext','stay'].includes(how))throw Error('球员正在比赛，请选择打完后休息');
        return revise(()=>{p.restNext=how==='restNext'},how==='restNext'?'本场结束后休息一局':'已取消下场休息');
      }
      if(!['queue','clock','skip','away','gone','resume','clear'].includes(how))throw Error('请检查球员状态');
      if(!Number.isInteger(mins)||mins<1||mins>120)throw Error('请输入 1～120 分钟');
      return revise(()=>{
        if(!R.hold(s,p,how,Date.now(),mins))throw Error('请先开启一片场地');
        R.tick(s);
      },'球员状态已更新');
    }
    case 'rules':{
      const {a,b,type}=v;
      if(a===b)throw Error('请选择两名不同的球员');
      if(type!==null){
        if(typeof type!=='string'||!owns(rNames,type)||[member(a),member(b)].some(p=>p.play==='s'||p.status==='gone'))throw Error('请检查双打球员和搭档关系');
        const f=R.fixed(s);
        if(type==='fix'&&(f[a]&&f[a]!==b||f[b]&&f[b]!==a))throw Error('其中有人已有固定搭档，请先移除原限制');
      }else if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b))throw Error('请检查搭档关系');
      return commit(()=>{if(type===null)delete s.rules[key(a,b)];else s.rules[key(a,b)]=type},'已更新搭档关系',{replan:true,keepForm:true});
    }
    case 'rename':
    case 'settings':{
      const title=typeof v.title==='string'&&v.title.trim();
      if(!title||title.length>32)throw Error('请输入 1～32 个字的活动名称');
      if(op==='rename')return commit(()=>{s.demo=false;s.title=title},'活动名称已更新',{keep:true});
      const cfg=CoPlay.safeConfig(v.cfg);
      const issue=R.missing({...s,cfg});
      if(issue)throw Error(issue+'。请先在球员页补齐等级');
      ensureCourts(cfg);
      const changedRules=Match.rulesKey(cfg,v.insertPolicy||s.insertPolicy)!==Match.rulesKey(s.cfg,s.insertPolicy);
      return commit(()=>{
        Schedule.moveRest(s,cfg,v.restMove);
        if(v.insertPolicy==='ask')delete s.insertPolicy;
        else if(['auto','off'].includes(v.insertPolicy))s.insertPolicy=v.insertPolicy;
        if(v.jumpChoice==='ask')delete s.jumpChoice;
        else if(['keep','optimize'].includes(v.jumpChoice))s.jumpChoice=v.jumpChoice;
        if(!cfg.openStart)delete s.followPlan;
        s.cfg=cfg;s.demo=false;s.title=title
      },'设置已保存',{replan:changedRules,keep:!changedRules,keepForm:false});
    }
    case 'fixtureStart':{
      if(!v||v.insertPolicy!=null&&!['auto','once'].includes(v.insertPolicy))throw Error('请核对临时单打设置');
      return commit(()=>{
        const selected=Schedule.select(s,v);
        if(selected.games.some(g=>g.insert)&&s.insertPolicy!=='auto'&&!v.insertPolicy)throw Error('请先确认穿插单打');
        if(v.insertPolicy==='auto')s.insertPolicy='auto';
        Schedule.start(s,v);
      },v.record?'已补记完赛':'已开始所选比赛',{start:!v.record,results:!!v.record})
    }
    case 'slot':{
      const [{g,r}]=Fixtures.read(s,[v.ref]);
      if(r.locked)throw Error('请先解除本轮锁定');
      if(!['lock','defer','release'].includes(v.action))throw Error('请选择对阵操作');
      return commit(()=>{
        if(v.action==='lock')g.locked=!g.locked;
        if(v.action==='defer')g.deferred=!g.deferred;
        if(v.action==='release'){delete g.manual;delete g.locked;delete g.deferred}
        g.rev++
      },'对阵状态已更新')
    }
    case 'repair':{
      const repaired=Schedule.repair(s,v.scope);
      if(repaired.error)throw Error(repaired.error);
      return commit(()=>{Fixtures.install(s,repaired.out);delete s.review},'已调整待赛对阵，现有成绩保留')
    }
    case 'policy':{
      if(!['ask','auto','off'].includes(v.choice))throw Error('请核对穿插单打设置');
      return commit(()=>{
        if(v.choice==='ask')delete s.insertPolicy;else s.insertPolicy=v.choice;
        if(v.choice==='off'&&s.plan.some(r=>r.games.some(g=>g.insert))){
          const res=Schedule.repair(s,'all');
          if(!res.error)Fixtures.install(s,res.out);else s.review=true
        }
      },v.choice==='off'?'已保留双打优先，受保护的单打需手动调整':'穿插单打设置已更新')
    }
    case 'tail':{
      if(live(s).length||s.plan.length||s.cfg.mode!=='sync')throw Error('请先处理现有比赛和预排');
      const tip=Schedule.summary(s).choices.find(x=>!x.fixed&&x.rows.length===v.n);
      if(!tip)throw Error('收尾建议已变化，请重新查看');
      return commit(()=>Fixtures.install(s,tip.rows),'已安排收尾赛程')
    }
    case 'start':
    case 'complete':{
      if(v.c!==null&&(!Number.isInteger(v.c)||s.cfg.mode==='sync'))throw Error('统一轮次请使用全部开始');
      const games=v.c===null?draft:draft.filter(g=>g.c===v.c);
      return commit(()=>{
        if(games.some(g=>g.insert)&&v.insertPolicy==='auto')s.insertPolicy='auto';
        if(s.insertPolicy==='off'&&games.some(g=>g.insert)&&!v.insertPolicy&&!manual)throw Error('当前已关闭穿插单打');
        const now=Date.now(),why=R.begin(s,games,now,extra);
        if(why)throw Error(why);
        if(op==='complete'){
          if(v.score!=null&&(!Form.validScore(v.score)||games.length!==1))throw Error('请逐场核对比分');
          for(const g of games)Schedule.record(s,g.c,now,v.score||null,v.manualMs)
        }
      },op==='complete'?'已补记完赛':'已开场 · '+games.length+' 片场地',{start:op==='start'});
    }
    case 'score':
    case 'finish':{
      const g=CoPlay.checkedScore(v);
      if(op==='score')return commit(()=>{
        g.score=v.score;
        if(v.past&&v.manualMs!==undefined){
          if((g.manualMs??null)!==v.previousMs)throw Error('时长已有更新，请重新核对');
          Fixtures.setTime(s,g,v.manualMs)
        }
      },'比分已更新',{keep:!v.past||manual,results:v.past});
      if(v.past)throw Error('本场已结束');
      return commit(()=>R.finish(s,g.c,Date.now(),v.score),'本场已结束',{results:true});
    }
    case 'endAll':return commit(()=>{
      if(!live(s).length)throw Error('没有正在进行的比赛');
      const now=Date.now();for(const g of live(s))R.finish(s,g.c,now);
    },'已结束，下一场建议已更新',{results:true});
    case 'pause':
      if(live(s).length)throw Error('请先结束比赛，再安排集体短休');
      if(!Number.isInteger(v.mins)||v.mins<1||v.mins>120)throw Error('请输入 1～120 分钟的整数');
      return commit(()=>{s.clock=Date.now()+v.mins*MIN},'集体休息已开始');
    case 'unpause':return commit(()=>{s.clock=null;R.tick(s)},'已结束短休，未满足休息时长的球员保留连打次数');
    case 'lock':
      if(!Number.isInteger(v.index)||!s.plan[v.index])throw Error('轮次已更新');
      return commit(()=>{const r=s.plan[v.index];r.locked=!r.locked;for(const g of r.games)g.rev++},'已更新轮次锁定');
    case 'dropPlan':return commit(()=>{if(s.plannedThrough&&Fixtures.flexible(s))s.round=Math.max(s.round,...s.history.concat(live(s)).filter(g=>g.sync).map(g=>g.rnd+1));Fixtures.install(s,[]);delete s.review},'已清除预排');
    case 'generate':{
      const n=v.n;
      checkPlanSize(n);
      const r=prepared&&!remote?prepared:R.forecast(s,n,Date.now(),s.plan,salt+1);
      if(r.error)throw Error(r.error);
      if(!remote){scheduleView='all';fixtureFilter='all'}
      return commit(()=>{Fixtures.install(s,r.out);delete s.review;salt++},'已生成 '+n+' 轮赛程');
    }
    case 'lineup':{
      let {index,c,teams}=v;
      if(!Number.isInteger(index)||index< -1||index>=s.plan.length||!courtIds(s).includes(c))throw Error('请核对轮次和场地');
      if(index<0&&s.plan.length)index=0;
      if(index>=0&&s.plan[index].locked)throw Error('请先解锁轮次');
      if(index<0&&(s.wave||s.clock||s.running[c]))throw Error('比赛中或集体休息时无法调整本场');
      if(teams!==null&&!CoPlay.validTeams(teams,Number.isSafeInteger))throw Error('请选满两队');
      const base=index<0?draft:s.plan[index].games;
      const games=teams===null?base.filter(g=>g.c!==c):replaceLineup(base,c,teams);
      if(index<0){
        const why=R.validate(s,games,extra);if(why)throw Error(why);
        return commit(()=>{draft=games;manual=true;changed=false},'本轮对阵已更新',{keep:true});
      }
      const row=s.plan[index];
      if(!games.length)throw Error('本轮至少保留一场比赛');
      for(const old of base){
        const next=games.find(g=>g.c===old.c);
        if((old.locked||old.manual&&old.c!==c||old.deferred&&old.c!==c)&&(!next||!Fixtures.same(old,next)))throw Error('请先解除相关场次的保护')
      }
      const sample={...s,running:{},players:s.players.map(p=>({...p,streak:0,hold:null}))};
      const seen=new Set();
      for(const g of games){
        const orig=base.find(o=>o.c===g.c);
        if(!orig||!Fixtures.same(orig,g)||g.c===c){
          const why=R.check(sample,g,seen);if(why)throw Error(why);
          if(!orig||!Fixtures.same(orig,g)||Fixtures.flexible(s)){g.manual=true;g.rev=(g.rev||0)+1}
        }
        for(const id of ids(g)){if(seen.has(id))throw Error('同一轮不能安排同一人两次');seen.add(id)}
      }
      const taken=s.history.concat(live(s)).filter(g=>g.flex&&g.rnd===row.round).flatMap(ids);
      if(taken.some(id=>seen.has(id)))throw Error('有人已参加本轮其他比赛，请换人');
      return commit(()=>{
        row.games=games;games.forEach(g=>Fixtures.identify(s,g));
        if(!Fixtures.flexible(s))row.locked=true
      },'已保护手动调整的对阵，其余赛程保留');
    }
    case 'preview':{
      if(s.wave||s.plan.length||R.shortage(s))throw Error('请先完成当前轮次，或在赛程页调整预排');
      if(!['extra','insert','decline','revertExtra','shuffle'].includes(v.type))throw Error('请核对排场方式');
      const insert=v.type==='insert'&&!draft.find(g=>g.c===v.c)?.insert;
      if(insert&&(!courtIds(s).includes(v.c)||!R.draw(s,Date.now(),{force:v.c}).some(g=>g.c===v.c&&g.insert)))throw Error('没有两名愿意并能参加临时单打的球员，请调整项目或手动指定球员');
      return commit(()=>{
        if(v.type==='shuffle')return shuffleDraft();
        resetChoices();extra=v.type==='extra';forceCourt=insert?v.c:null;noInsert=v.type==='decline'||v.type==='insert'&&!insert;
      },'已按当前规则重新匹配',{keep:true});
    }
    case 'undo':
      if(!undoLog.length)throw Error('没有可撤销的操作');
      undo(remote);return {ok:true,message:'已撤销上一步'};
    default:throw Error('房间不支持此操作');
  }
}
const attendance=p=>JSON.stringify([p.id,p.joined,p.status,p.hold,p.games,p.streak,!!p.restNext,occupied(s).has(p.id)]);
const scoreTarget=(g,past=false)=>({c:g.c,past,start:g.start,serial:g.serial,before:g.score||null,previousMs:g.manualMs??null});
