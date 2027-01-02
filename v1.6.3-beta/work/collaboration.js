// Only the owner changes the activity. Guests send typed intents and compare
// with the exact match, lineup or settings they saw before opening the form.
const CoPlay = (() => {
  const roles = ['view','score','play','manage'];
  const labels = {view:'只读观赛',score:'仅记比分',play:'比赛管理',manage:'共同管理'};
  const descriptions = {
    view:'查看本次活动的对阵、场边名单和比分。',
    score:'可记录当前比分，也可补录和修改完赛比分。',
    play:'可记分、提前开赛、补记完赛、换人和撤销刚完赛的比赛。',
    manage:'可管理比赛，还能修改活动名称、场地、轮转与休息规则，生成赛程。'
  };
  const required = {score:1,finish:2,start:2,swap:2,restore:2,fixtureStart:2,complete:2,settings:3,generate:3,repair:3,slot:3};
  const can=(role,op)=>Object.prototype.hasOwnProperty.call(required,op)&&roles.indexOf(role)>=required[op];
  const integer=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const str=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n;
  const validScore=R.Form.validScore;
  const validTeams=(a,test)=>Array.isArray(a)&&a.length===2&&a.every(side=>Array.isArray(side)&&
    side.length===a[0].length&&[1,2].includes(side.length)&&side.every(test));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const historySize=24;
  const gameTypes=['自由单打','男单','女单','混单','临时单打','自由双打','男双','女双','混双','男双 / 女双','男双 / 混双','女双 / 混双','需调整'];

  function safeConfig(value){
    if(!value || !Array.isArray(value.courts)||!integer(value.courts.length,1,6))throw Error('请检查场地数量');
    const {mode,openStart=false,fair,pref,balance,rest,mins,max,duration,weights,adapt,formScale}=value;
    const courts=value.courts.map(({mode,s,d})=>({mode,s,d}));
    const cfg={mode,openStart,fair,pref,balance,rest,mins,max,duration,weights,adapt,formScale,courts};
    if(value.keepWeights===true)cfg.keepWeights=true;
    if(!Array.isArray(weights)||weights.length!==4||weights.reduce((a,b)=>a+b,0)!==100)
      throw Error('四项匹配权重合计须为 100%');
    try{validateData(R.create('检查设置',cfg))}catch(_){throw Error('请检查比赛规则、组合及设置范围')}
    return cfg;
  }

  function revision(room,key,value){
    // A change to another court's score must not invalidate an independent edit.
    const data=JSON.stringify(value);
    if(room[key]?.value!==data)room[key]={value:data,id:R.uid()};
    return room[key].id;
  }
  const lineupStamp=room=>revision(room,'lineup',[s.round,s.serial,draft,extra,s.plan,s.clock,s.cfg,s.rules,
    live(s).map(g=>[g.c,g.serial,g.start]),s.players.map(p=>[p.id,p.name,p.status,p.hold,p.hidden])]);
  const rulesStamp=room=>revision(room,'settings',[s.title,s.cfg,s.insertPolicy,s.jumpChoice]);
  const historyStamp=room=>revision(room,'history',[s.history.map(g=>[g.serial,g.score,g.manualMs]),s.players.map(p=>[p.id,p.name])]);

  function resultRow(g){
    return {number:g.c+1,round:g.rnd,sync:!!g.sync,serial:g.serial,mode:matchType(g),start:g.start,end:g.end,unclocked:!!g.unclocked,recorded:!!g.recorded,manualMs:g.manualMs??null,
      teams:g.teams.map(side=>side.map(id=>name(id))),score:g.score||null};
  }
  function description(room){
    const members=new Map(people(s).map(p=>[p.id,p.name]));
    // Compact future games reference one name table instead of repeating up to
    // 720 long nicknames on every heartbeat. Earlier scores are paged by cursor.
    const plan=(s.endedAt?[]:s.plan).map(r=>[r.round,(r.locked?1:0)+(r.pause?2:0),r.games.map(g=>{
      for(const id of ids(g))if(!members.has(id))members.set(id,name(id));
      return [g.c,gameTypes.indexOf(matchType(g)),...ids(g)];
    })]);
    const data={permission:s.endedAt?'view':room.permission,grant:room.grant,stage:lineupStamp(room),ledger:historyStamp(room),
      flexible:!!s.cfg.openStart&&!s.endedAt,insertPolicy:s.insertPolicy||'ask',jumpChoice:s.jumpChoice||'ask',
      count:s.history.length,completed:afterSchedule(),plan,members:Array.from(members),extra:!!extra,blocked:!!planIssue,
      lock:!!s.plan[0]?.locked,wave:!!s.wave,restore:reversibleFinish()};
    if(data.flexible&&!s.endedAt){
      const pending=s.plan.flatMap(r=>r.games);
      data.slots=pending.map(g=>[g.fid,g.rev,g.deferred?1:0,g.locked?1:0,g.manual?1:0,g.insert?1:0]);
      if(can(data.permission,'fixtureStart')){
        const reason=R.shortage(s)?R.needPlayers(s):R.missing(s)||(s.clock?'集体短休中':'');
        const open=courtIds(s);
        data.available=pending.map(g=>{
          const error=reason||(s.running[g.c]?'该场地已有比赛':R.check(s,g));
          if(!error)return null;
          const choices=reason?[]:open.filter(c=>!s.running[c]&&!R.check(s,{...g,c}));
          return [error,choices]
        })
      }
    }
    if(can(data.permission,'settings')){
      data.config=safeConfig(s.cfg);data.configRev=rulesStamp(room);data.resting=Schedule.resting(s);
      data.protectedCount=s.plan.reduce((n,r)=>n+r.games.filter(g=>Fixtures.protectedGame(r,g)).length,0);
    }
    return data;
  }
  function validResult(g){
    return g&&integer(g.number,1,6)&&integer(g.serial,1)&&integer(g.round,1)&&typeof g.sync==='boolean'&&
      integer(g.start)&&integer(g.end,g.start)&&str(g.mode,32)&&validScore(g.score)&&validTeams(g.teams,n=>str(n,16));
  }
  function valid(data){
    if(!roles.includes(data.permission)||!str(data.grant,64)||!str(data.stage,64)||!str(data.ledger,64)||
      !integer(data.count,0,20000)||!integer(data.restore)||!Array.isArray(data.members)||data.members.length>500||
      !data.members.every(m=>Array.isArray(m)&&m.length===2&&integer(m[0],1)&&str(m[1],16))||
      !data.recent.every(validResult)||!Array.isArray(data.plan)||data.plan.length>R.MAX_PAIRS)return false;
    const members=new Map(data.members);
    if(!data.plan.every(r=>Array.isArray(r)&&integer(r[0],1)&&integer(r[1],0,3)&&
      Array.isArray(r[2])&&r[2].length<=6&&r[2].every(a=>Array.isArray(a)&&[4,6].includes(a.length)&&
        integer(a[0],0,5)&&integer(a[1],0,gameTypes.length-1)&&a.slice(2).every(i=>members.has(i)))))return false;
    if(!data.courts.every(c=>integer(c.number,1,6)&&integer(c.serial)&&
       (c.ids===null||validTeams(c.ids,n=>integer(n,1)&&members.has(n)))))return false;
    if(data.flexible&&(!Array.isArray(data.slots)||data.slots.length!==data.plan.reduce((n,r)=>n+r[2].length,0)||
      !data.slots.every(a=>Array.isArray(a)&&a.length===6&&integer(a[0],1)&&integer(a[1],1)&&a.slice(2).every(v=>integer(v,0,1)))))return false;
    if(data.available&&(!Array.isArray(data.available)||data.available.length!==data.slots?.length||
       !data.available.every(v=>v===null||Array.isArray(v)&&str(v[0],256)&&Array.isArray(v[1])&&v[1].every(n=>integer(n,0,5)))))return false;
    if(data.permission==='manage'){
      try{safeConfig(data.config)}catch(_){return false}
      if(!str(data.configRev,64)||!integer(data.protectedCount,0,data.plan.reduce((n,r)=>n+r[2].length,0)))return false;
    }
    return true;
  }
  function checkedScore(payload){
    const g=payload.past?s.history.find(h=>h.serial===payload.serial):s.running[payload.c];
    if(!g||g.serial!==payload.serial||g.start!==payload.start||g.c!==payload.c)
      throw Error('比赛已切换，请重新选择对阵');
    if(!same(g.score||null,payload.before))
      throw Error('比分已被更新，请刷新后按最新比分重新填写');
    if(!validScore(payload.score))throw Error('请填写两队比分、仅选胜方或全部留空');
    return g;
  }
  function validateEditor(action,payload){
    // Do not close or invalidate an organizer's in-progress form/confirmation.
    if(page==='settings'&&$('#main').dataset.dirty==='yes'){
      const prev=action==='undo'&&undoLog[undoLog.length-1]?.state;
      if(action==='settings'||action==='rename'||prev&&(prev.title!==s.title||!same(prev.cfg,s.cfg)))
        throw Error('房主正在编辑设置，请稍后重试');
    }
    if(!dlg.open||$('#hostSignal'))return;
    const scoreForm=$('#score0');
    const sameForm=scoreForm&&($('[data-act="saveScore:'+payload.c+'"]')||$('[data-act="finishScore:'+payload.c+'"]')||
      $('[data-act="histSave:'+payload.serial+'"]'));
    if(sameForm||pending||action!=='score'&&!scoreForm||action==='restore')throw Error('房主正在调整比赛，请稍后重试');
  }
  function execute(room,action,payload){
    if(room.activity!==s.id||room.until<=Date.now()||room.status!=='online')throw Error('房间已暂停');
    if(action==='history'){
      if(payload.ledger!==historyStamp(room)||!integer(payload.end,1,s.history.length))throw Error('历史记录有变化，请刷新后重试');
      return {ok:true,ledger:payload.ledger,end:payload.end,
        rows:s.history.slice(Math.max(0,payload.end-historySize),payload.end).reverse().map(resultRow)};
    }
    if(s.endedAt)throw Error('活动已结束');
    if(!can(room.permission,action)||payload.grant!==room.grant)throw Error('房主已调整权限，请核对后重试');
    if(changed||!eligible){refreshDraft();nextDraw()}
    validateEditor(action,payload);
    // The organizer protocol only exposes explicitly granted operations.
    // Once checked, use the same match validation and mutations as local play.
    if(action==='score'||action==='finish')return applyOperation(action,payload,true);
    if(action==='settings'){
      if(payload.rev!==rulesStamp(room)||s.plan.length&&payload.stage!==lineupStamp(room))throw Error('已有其他人修改设置，请重新打开设置');
      return applyOperation(action,payload,true);
    }
    if(payload.stage!==lineupStamp(room))throw Error('对阵已更新，请核对最新安排');
    if(action==='restore'){
      if(!payload.serial||payload.serial!==reversibleFinish())throw Error('已有后续操作，无法撤销这场比赛');
      return applyOperation('undo',{},true);
    }
    if(['generate','repair','slot'].includes(action))return applyOperation(action,payload,true);
    if(action==='fixtureStart'){
      if(payload.extra||payload.remember&&room.permission!=='manage'||payload.insertPolicy==='auto'&&room.permission!=='manage')throw Error('请由创建者或共同管理者调整规则');
      if(payload.policy==='optimize'&&room.permission!=='manage'&&s.jumpChoice!=='optimize')throw Error('请由共同管理者重排后续赛程');
      return applyOperation(action,payload,true)
    }
    if(action==='complete'){
      if(payload.extra||payload.insertPolicy==='auto')throw Error('本次只允许确认当前场次');
      return applyOperation(action,payload,true)
    }
    if(extra)throw Error('放宽连打限制的方案需要房主本人确认开场');
    if(action==='start'){
      const sync=s.cfg.mode==='sync';
      if(sync?payload.c!==-1:!integer(payload.c,0,5))throw Error('请核对开场方式');
      const games=sync?draft:draft.filter(g=>g.c===payload.c);
      if(games.some(g=>g.insert)&&!payload.confirmed)throw Error('请先确认临时单打');
      return applyOperation('start',{c:sync?null:payload.c},true);
    }
    if(action==='swap'){
      if(payload.ref&&s.cfg.openStart){
        const [item]=Fixtures.read(s,[payload.ref]);
        if(!validTeams(payload.teams,n=>integer(n,1)))throw Error('请核对两队名单');
        return applyOperation('lineup',{index:s.plan.indexOf(item.r),c:item.g.c,teams:payload.teams},true)
      }
      if(s.wave||s.clock||s.plan[0]?.locked)throw Error('本轮已开场、休息中或已锁定');
      if(!integer(payload.c,0,5)||!draft.some(g=>g.c===payload.c)||!validTeams(payload.teams,n=>integer(n,1)))
        throw Error('请核对场地与两队名单');
      return applyOperation('lineup',{index:-1,c:payload.c,teams:payload.teams},true);
    }
    throw Error('房间不支持此操作');
  }
  return {same,roles,labels,descriptions,can,resultRow,description,valid,validResult,execute,gameTypes,safeConfig,checkedScore,validateEditor,validTeams};
})();
