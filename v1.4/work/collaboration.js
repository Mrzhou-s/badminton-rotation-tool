// Only the owner changes the activity. Guests send typed intents and compare
// with the exact match, lineup or settings they saw before opening the form.
const CoPlay = (() => {
  const roles = ['view','score','play','manage'];
  const labels = {view:'只读观赛',score:'仅记比分',play:'比赛管理',manage:'共同管理'};
  const descriptions = {
    view:'查看本次活动的对阵、场边名单和比分。',
    score:'可记录当前比分，也可补录和修改完赛比分。',
    play:'可记分、开场、标记完赛和调整待上场的对阵。',
    manage:'可管理比赛，还能修改活动名称、场地、轮转与休息规则，生成赛程。'
  };
  const required = {signup:0,withdraw:0,score:1,finish:2,start:2,swap:2,restore:2,settings:3,generate:3};
  const can=(role,op)=>Object.prototype.hasOwnProperty.call(required,op)&&roles.indexOf(role)>=required[op];
  const integer=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
  const str=(v,n)=>typeof v==='string'&&v.length>0&&v.length<=n;
  const validScore=v=>v===null||Array.isArray(v)&&v.length===2&&v.every(n=>integer(n,0,999));
  const validTeams=(a,test)=>Array.isArray(a)&&a.length===2&&a.every(side=>Array.isArray(side)&&
    side.length===a[0].length&&[1,2].includes(side.length)&&side.every(test));
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const historySize=24;
  const gameTypes=['自由单打','男单','女单','混单','临时单打','自由双打','男双','女双','混双','男双 / 女双','男双 / 混双','女双 / 混双','需调整'];

  function safeConfig(value){
    if(!value || !Array.isArray(value.courts)||!integer(value.courts.length,1,6))throw Error('请检查场地数量');
    const {mode,fair,pref,balance,rest,mins,max,duration}=value;
    const courts=value.courts.map(({mode,s,d})=>({mode,s,d}));
    const cfg={mode,fair,pref,balance,rest,mins,max,duration,courts};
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
  const rulesStamp=room=>revision(room,'settings',[s.title,s.cfg]);
  const historyStamp=room=>revision(room,'history',[s.history.map(g=>[g.serial,g.score]),s.players.map(p=>[p.id,p.name])]);

  function resultRow(g){
    return {number:g.c+1,round:g.rnd,sync:!!g.sync,serial:g.serial,mode:matchType(g),start:g.start,end:g.end,unclocked:!!g.unclocked,
      teams:g.teams.map(side=>side.map(id=>name(id))),score:g.score||null};
  }
  function description(room){
    const members=new Map(people(s).map(p=>[p.id,p.name]));
    // Compact future games reference one name table instead of repeating up to
    // 720 long nicknames on every heartbeat. Earlier scores are paged by cursor.
    const plan=s.plan.map(r=>[r.round,(r.locked?1:0)+(r.pause?2:0),r.games.map(g=>{
      for(const id of ids(g))if(!members.has(id))members.set(id,name(id));
      return [g.c,gameTypes.indexOf(matchType(g)),...ids(g)];
    })]);
    const data={permission:room.permission,grant:room.grant,signupMode:room.signupMode||'host',roster:s.players.filter(p=>!p.hidden&&p.status!=='gone').map(p=>({name:p.name,sex:p.sex,rating:p.rating})),stage:lineupStamp(room),ledger:historyStamp(room),
      count:s.history.length,completed:afterSchedule(),plan,members:Array.from(members),extra:!!extra,blocked:!!planIssue,
      lock:!!s.plan[0]?.locked,wave:!!s.wave,restore:reversibleFinish()};
    if(can(room.permission,'settings')){
      data.config=safeConfig(s.cfg);data.configRev=rulesStamp(room);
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
      !data.recent.every(validResult)||!Array.isArray(data.plan)||data.plan.length>30)return false;
    const members=new Map(data.members);
    if(!data.plan.every(r=>Array.isArray(r)&&integer(r[0],1)&&integer(r[1],0,3)&&
      Array.isArray(r[2])&&r[2].length<=6&&r[2].every(a=>Array.isArray(a)&&[4,6].includes(a.length)&&
        integer(a[0],0,5)&&integer(a[1],0,gameTypes.length-1)&&a.slice(2).every(i=>members.has(i)))))return false;
    if(!data.courts.every(c=>integer(c.number,1,6)&&integer(c.serial)&&
       (c.ids===null||validTeams(c.ids,n=>integer(n,1)&&members.has(n)))))return false;
    if(data.permission==='manage'){
      try{safeConfig(data.config)}catch(_){return false}
      if(!str(data.configRev,64))return false;
    }
    return true;
  }
  function checkedScore(payload){
    const g=payload.past?s.history.find(h=>h.serial===payload.serial):s.running[payload.c];
    if(!g||g.serial!==payload.serial||g.start!==payload.start||g.c!==payload.c)
      throw Error('比赛已切换，请重新选择对阵');
    if(!same(g.score||null,payload.before))
      throw Error('比分已被更新，请刷新后按最新比分重新填写');
    if(!validScore(payload.score))throw Error('两队比分必须是 0～999 的整数，或同时留空');
    return g;
  }
  function validateEditor(action,payload){
    // Do not close or invalidate an organizer's in-progress form/confirmation.
    if(page==='settings'&&action==='settings'&&$('#title')?.closest('section')&&$('#main').dataset.dirty==='yes')
      throw Error('房主正在编辑设置，请稍后保存');
    if(!dlg.open||$('#hostSignal'))return;
    const scoreForm=$('#score0');
    const sameForm=scoreForm&&($('[data-act="saveScore:'+payload.c+'"]')||$('[data-act="finishScore:'+payload.c+'"]')||
      $('[data-act="histSave:'+payload.serial+'"]'));
    if(sameForm||pending||action!=='score'&&!scoreForm||action==='restore')throw Error('房主正在调整比赛，请稍后重试');
  }
  function execute(room,action,payload){
    if(room.activity!==s.id||room.until<=Date.now()||room.status!=='online')throw Error('房间已暂停');
    if(action==='signup'){
      if(room.signupMode!=='open')throw Error('本房间由房主统一导入名单');
      if(!str(payload.name,24)||!['M','F','U'].includes(payload.sex))throw Error('请填写昵称和性别');
      if(s.players.some(p=>!p.hidden&&p.name===payload.name.trim()))throw Error('这个昵称已经报名');
      R.add(s,{name:payload.name.trim(),sex:payload.sex,rating:null});
      return {ok:true};
    }
    if(action==='withdraw'){
      const p=s.players.find(p=>!p.hidden&&p.name===payload.name);
      if(!p)throw Error('未找到报名信息');
      if(occupied(s).has(p.id)||p.games)throw Error('已上场的球员不能自行退出');
      p.hidden=true;p.status='gone';return {ok:true};
    }
    if(action==='history'){
      if(payload.ledger!==historyStamp(room)||!integer(payload.end,1,s.history.length))throw Error('历史记录有变化，请刷新后重试');
      return {ok:true,ledger:payload.ledger,end:payload.end,
        rows:s.history.slice(Math.max(0,payload.end-historySize),payload.end).reverse().map(resultRow)};
    }
    if(!can(room.permission,action)||payload.grant!==room.grant)throw Error('房主已调整权限，请核对后重试');
    if(changed||!eligible){refreshDraft();nextDraw()}
    validateEditor(action,payload);
    const commit=(fn,msg,options={})=>{
      change(fn,'球友已'+msg,{remote:true,keepForm:true,...options});
      return {ok:true};
    };
    if(action==='score'||action==='finish'){
      const g=checkedScore(payload);
      if(action==='finish'){
        if(payload.past)throw Error('本场已完赛');
        return commit(()=>{if(!R.finish(s,g.c,Date.now(),payload.score))throw Error('本场已完赛')},
          '标记 '+(g.c+1)+' 号场完赛');
      }
      return commit(()=>{g.score=payload.score},'更新 '+(g.c+1)+' 号场比分',{keep:true});
    }
    if(action==='settings'){
      if(payload.rev!==rulesStamp(room))throw Error('已有其他人修改设置，请重新打开设置');
      const cfg=safeConfig(payload.cfg);
      if(!str(payload.title,32)||!payload.title.trim())throw Error('活动名称需填写 1～32 个字');
      ensureCourts(cfg);
      return commit(()=>{s.cfg=cfg;s.title=payload.title.trim();s.demo=false},'更新活动设置',{replan:true,keepForm:false});
    }
    if(payload.stage!==lineupStamp(room))throw Error('对阵已更新，请核对最新安排');
    if(action==='restore'){
      if(!payload.serial||payload.serial!==reversibleFinish())throw Error('已有后续操作，无法撤销这场比赛');
      undo(true);
      return {ok:true};
    }
    if(action==='generate'){
      if(s.cfg.mode!=='sync'||!integer(payload.n,1,30))throw Error('统一轮次可生成 1～30 轮');
      if(s.plan.slice(payload.n).some(r=>r.locked))throw Error('缩短赛程会影响锁定轮次，请先联系房主解锁');
      const r=R.forecast(s,payload.n,Date.now(),s.plan,salt+1);
      if(r.error)throw Error(r.error);
      return commit(()=>{s.plan=r.out;salt++},'生成 '+payload.n+' 轮赛程');
    }
    if(extra)throw Error('放宽连打限制的方案需要房主本人确认开场');
    if(action==='start'){
      const sync=s.cfg.mode==='sync';
      if(sync?payload.c!==-1:!integer(payload.c,0,5))throw Error('请核对开场方式');
      const games=sync?draft:draft.filter(g=>g.c===payload.c);
      if(games.some(g=>g.insert)&&!payload.confirmed)throw Error('请先确认临时单打');
      return commit(()=>{const why=R.begin(s,games);if(why)throw Error(why)},'开始比赛');
    }
    if(action==='swap'){
      if(s.wave||s.clock||s.plan[0]?.locked)throw Error('本轮已开场、休息中或已锁定');
      if(!integer(payload.c,0,5)||!draft.some(g=>g.c===payload.c)||!validTeams(payload.teams,n=>integer(n,1)))
        throw Error('请核对场地与两队名单');
      const games=replaceLineup(draft,payload.c,payload.teams);
      const why=R.validate(s,games);if(why)throw Error(why);
      if(s.plan.length){
        const r=R.forecast(s,s.plan.length,Date.now(),[{...s.plan[0],games,locked:true},...s.plan.slice(1)]);
        if(r.error)throw Error(r.error);
        r.out[0].locked=false;
        return commit(()=>s.plan=r.out,'调整本轮对阵和后续预排');
      }
      return commit(()=>{draft=games;manual=true;changed=false},'调整待上场对阵',{keep:true});
    }
    throw Error('房间不支持此操作');
  }
  return {roles,labels,descriptions,can,resultRow,description,valid,validResult,execute,gameTypes};
})();
