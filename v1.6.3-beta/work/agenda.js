// The two views are projections of the actual round, without a separate checklist.
function agendaSwitch(view) {
  return `<div class="selectrow agendaSwitch" role="group" aria-label="赛程视图">${
    [['current','当前对阵','live'],['all','全部对阵','schedule']].map(([key,title,ico])=>
      `<button type="button" data-act="scheduleView:${key}" class="${key===view?'on':''}" aria-pressed="${key===view}">${ic(ico)}${title}</button>`).join('')
  }</div>`;
}

function afterSchedule() {
  const last=s.history[s.history.length-1];
  return !!(s.cfg.mode==='sync'&&!s.wave&&!s.plan.length&&!live(s).length&&last?.finalPlan);
}
function completedNotice() {
  return '<div class="seriesDone">'+ic('check')+'<div><b>预排赛程已全部完赛</b><small>下方为加赛建议，开场后才计入本次活动。</small></div></div>';
}

function reversibleFinish() {
  if(Rooms.peer())return Friends.state().restore;
  const last=s.history[s.history.length-1], prev=undoLog[undoLog.length-1]?.state;
  if(!last || !prev || prev.id!==s.id || prev.history.length+1!==s.history.length) return 0;
  return prev.running[last.c]?.serial===last.serial || last.recorded&&prev.serial===last.serial ? last.serial : 0;
}

function agendaAction(a,b,d) {
  if(a==='agendaJump'){
    const target=b==='past'?'#agendaPast':b==='next'?'#agendaNext':'#agendaNow';
    const el=$(target)||$('#agendaNow');
    if(el)el.scrollIntoView({behavior:'smooth',block:'start'});
    return;
  }
  if(a==='scheduleView'){
    if(Rooms.watching())return Rooms.act('roomView',b);
    scheduleView=b==='all'?'all':'current';render();return;
  }
  if(a==='undoFinish'){
    if(!reversibleFinish() || reversibleFinish()!==+b)throw Error('已有后续操作，请核对最新赛程');
    return perform('undo');
  }
  if(a==='finishNow'){
    const g=s.running[+b];
    if(!g||g.serial!==+d)throw Error('本场状态已更新，请核对对阵');
    return perform('finish',{...scoreTarget(g),score:g.score||null});
  }
  if(a==='completeDraft'){
    const games=copy(b==='all'?draft:draft.filter(g=>g.c===+b));
    const reason=R.validate(s,games,extra);if(reason)throw Error(reason);
    if(games.length===1)return recordDialog(games[0],null,b==='all'?null:+b);
    ask('补记已打完的比赛',`<div class="stack">${games.map(g=>matchrow(g)).join('')}
      <p>确认以上对阵都已打完？将记录场次和轮休。没有开场计时，这次不计时长，可在全部对阵里补录比分。</p>
      ${games.some(g=>g.insert)?info('包含临时单打，仅本轮生效。','att'):''}
      ${extra?info('本轮临时放宽连打限制。','att'):''}</div>`,'确认完赛',()=>perform('complete',{c:b==='all'?null:+b}));
  }
}

function agendaControls() {
  if (s.cfg.mode!=='sync'||R.shortage(s)||scheduleView==='current'&&s.plan.length) return '';
  const choices=numbers(30,1,' 轮'),mode=Match.config(s.cfg);
  let suggested=people(s).length===6&&mode.open.length===1&&mode.open[0].mode==='d'?9:6;
  if(mode.fullCycle){
    const cycle=Planner.singles(s.wave?R.project(s).t:s);
    if(cycle.total){
      suggested=cycle.remaining.length;
      choices[suggested]=(suggested===cycle.total?'全循环 ':'余下 ')+suggested+' 场'
    }
  }
  if(s.plan.length&&!choices[s.plan.length])choices[s.plan.length]=s.plan.length+' 轮';
  return `<div class="planTools"><div class="row tight">
    ${select('planN',choices,s.plan.length||suggested,'aria-label="预排轮数"')}
    ${btn('generate',s.plan.length?'重新生成':'生成赛程','shuffle','small')}
    ${s.plan.length?icon('dropPlan','清除预排','bin'):''}
    </div></div>`;
}

function agendaHeader(count,leftCount,hasNext,view,running=live(s).length) {
  if(view!=='all')return '';
  const pct=count+leftCount?Math.round(count*100/(count+leftCount)):0;
  return `<div class="agendaMeter"><div class="agendaBar"><div class="row tight wrap">
    <button class="progressCount" data-act="agendaJump:past" ${count?'':'disabled'}>${ic('check')}已完赛 ${count}</button>
    ${running?`<span>进行中 ${running}</span>`:''}<span>待赛 ${Math.max(0,leftCount-running)}</span></div><div class="row tight">
    ${link('agendaJump:now','当前','live')}${hasNext?link('agendaJump:next','下一场','down'):''}</div></div>
    <div class="agendaProgress" role="progressbar" aria-label="赛程进度" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div></div>`;
}

function fixtureRow(m,ops='',local=false) {
  const status={deferred:'已暂缓',live:'进行中',done:'已完赛',ready:'待开场',future:'待开场',hint:'预计',hold:'待调整'}[m.state];
  const timing=m.state==='live'?stamp(m.start):m.state==='done'?(local?date(m.start)+' · ':'')+
    (m.unclocked?'未计时':Fixtures.ms(m)<1000?'不足 1 秒':duration(Fixtures.ms(m),false)):'';
  const left=m.teams[0].map(esc).join('<wbr> / '),right=m.teams[1].map(esc).join('<wbr> / ');
  return `<article class="fixture ${m.state}" data-court="${m.c}" data-status="${m.state}">
    <div class="fixtureInfo"><b>${m.c+1} 号场</b><span>${esc(m.type)}</span>
      ${m.caption?`<span>${esc(m.caption)}</span>`:''}
      <span class="matchState">${m.state==='done'?ic('check'):''}${status}</span>
      ${timing?`<small>${timing}</small>`:''}</div>
    <div class="fixtureTeams"><span>${left}</span><b class="${m.score?'scored':''}">${Form.text(m.score)}</b><span>${right}</span></div>
    ${ops?`<div class="fixtureOps">${ops}</div>`:''}
  </article>`;
}

function localFixture(g,state,ops='',caption=''){
  return fixtureRow({...g,state,type:matchType(g),teams:g.teams.map(t=>t.map(id=>name(id))),caption},ops,true);
}
function fixtureBlock(title,items,extra='',cl='',id='',foot=''){
  return `<section class="panel roundBox ${cl}" ${id?'id="'+id+'"':''}>
    <div class="spread roundhead"><h3 class="row wrap">${title}</h3><div class="row tight wrap">${extra}</div></div>
    ${items}${foot}</section>`;
}
function fixtureBench(bench,label='轮休'){
  return bench?.length?`<div class="fixtureBench"><b>${label}</b> ${bench.map(esc).join('、')}</div>`:'';
}
function planActions(i) {
  const r=s.plan[i];
  return btn('lock:'+i,r.locked?'解锁':'锁定',r.locked?'unlock':'lock','small');
}
function editFixture(i,g){
  return s.plan[i].locked||g.locked?'':icon('editPlan:'+i+':'+g.c,'调整本场','edit');
}
function localDone(g,partial=false){
  const restore=reversibleFinish()===g.serial?link('undoFinish:'+g.serial,'撤销完赛','undo'):'';
  const ops=s.endedAt?'':restore+link('hscore:'+g.serial,g.score?'修改比分':'补录比分','score');
  const label=(g.sync?'第 '+g.rnd+' 轮':'第 '+g.rnd+' 局')+(g.over?' · 放宽连打':'')+(g.flex?' · 实际第 '+g.serial+' 场':'')+(g.orig!=null&&g.orig!==g.c?' · 原 '+(g.orig+1)+' 号场':'')+(g.manualMs?' · 手动补时':'');
  const rest=g.bench?.length?`<details class="historyRest"><summary>${g.sync?'本轮轮休':'开场时场边'} · ${g.bench.length} 人</summary><div>${g.bench.map(esc).join('、')}</div></details>`:'';
  return localFixture(g,'done',ops,partial?'':label)+(partial?'':rest);
}
function localCurrent(sync,active,partial,plan,all){
  const enabled=draft.length>0&&!s.clock&&!planIssue;
  const wait=sync&&!s.wave&&plan?plan.games:draft;
  const running=active.map(g=>[g.c,localFixture(g,'live',
    btn('score:'+g.c,'记比分','score','small')+btn('finishNow:'+g.c+':'+g.serial,'标记完赛','check','small primary'),
    sync?'':'第 '+g.rnd+' 局')]);
  const waiting=wait.map(g=>{
    const count=sync?'':'第 '+(s.history.filter(h=>h.c===g.c).length+1)+' 局';
    const edit=plan&&all?editFixture(0,g)+icon('fxMore:'+g.fid,'更多操作','more'):!plan&&enabled?icon('swap:'+g.c,'调整本场','edit'):'';
    const start=!sync&&enabled?link('completeDraft:'+g.c,'补记完赛')+btn('start:'+g.c,'开始本场','play','small primary'):'';
    return [g.c,localFixture(g,enabled?'ready':'hold',edit+start,count)];
  });
  const title=afterSchedule()?'加赛建议':sync?'第 '+s.round+' 轮':'各场独立';
  let actions=sync&&active.length>1?btn('endAll','全部结束','check','small'):'';
  if(sync&&!s.wave&&plan&&all)actions+=planActions(0);
  if(sync&&enabled)actions+=btn('startAll',draft.length>1?'全部开始':'开始比赛','play','small primary');
  const finished=partial.map(g=>[g.c,localDone(g,true)]);
  const rows=running.concat(waiting,finished).sort((a,b)=>a[0]-b[0]).map(row=>row[1]).join('');
  const bench=benchNames([...active,...partial,...wait]);
  let footer=fixtureBench(bench,sync?'本轮场边':'场边');
  if(sync&&enabled)footer+=`<div class="fixtureNote">${link('completeDraft:all',draft.length>1?'忘了开场？补记本轮完赛':'忘了开场？补记完赛')}</div>`;
  if(!sync)footer+='<div class="fixtureNote">各场按结束时间补位，下场名单以实际开场为准。</div>';
  if(s.wave&&partial.length)footer+='<div class="fixtureNote">其余场地结束后，一起进入下一轮。</div>';
  if(s.clock)footer+=info(`集体休息中　${left(s.clock)}　${link('unpause','结束休息')}`,'att');
  else if(planIssue)footer+=notices();
  else if(!rows&&!R.shortage(s))footer+=info('暂时没有可上场的组合。 '+link('nav:live','查看原因')+' '+link('restAll','集体短休'),'att');
  return fixtureBlock(title,rows,actions,'now','agendaNow',footer);
}
function localNext(plan){
  const start=plan&&!s.wave?1:0;
  const pending=s.plan.slice(start);
  if(pending.length)return pending.map((r,j)=>{
    const i=j+start;
    const title=(j===0?tag('下一场','orange'):'')+'第 '+r.round+' 轮'+(r.locked?tag('已锁定'):'')+(r.pause?tag('先短休','orange'):'');
    const bench=benchNames(r.games);
    return fixtureBlock(title,r.games.map(g=>localFixture(g,'future',editFixture(i,g))).join(''),planActions(i),'later',j===0?'agendaNext':'',fixtureBench(bench));
  }).join('');
  if(plan||!nextGames.length||s.clock||afterSchedule())return '';
  return fixtureBlock('下一场建议',nextGames.map(g=>localFixture(g,'hint')).join(''),'','later','agendaNext',
    '<div class="fixtureNote">按预计时长推算，实际对阵会随出勤和休息调整。</div>');
}

function scheduleHead(summary){
  const undo=canUndo()?icon('undo',reversibleFinish()?'撤销完赛':'撤销上一步','undo'):'';
  const controls=Rooms.peer()||Rooms.watching()||s.endedAt?'':(
    btn('endActivity','结束活动','end','small')+btn('clear','清空比赛记录','bin','bad small'));
  return pageHead('赛程',summary,undo+exportButton('small'),controls);
}

function schedulePage(){
  if(scheduleView==='all'||Fixtures.flexible(s)&&(s.plan.length||live(s).some(g=>g.flex)))return expandedAgenda();
  const all=scheduleView==='all',sync=s.cfg.mode==='sync',active=live(s),plan=s.plan[0];
  const partial=s.wave?s.history.filter(g=>g.sync&&g.rnd===s.round&&g.start===s.wave.start&&s.wave.cs.includes(g.c)):[];
  const history=all?s.history.filter(g=>!partial.includes(g)).reverse():[];
  const current=R.shortage(s)&&!active.length?rosterPrompt():localCurrent(sync,active,partial,plan,all);
  const next=all?localNext(plan):'';
  const past=history.length?fixtureBlock('已完赛 · '+history.length+' 场',history.map(g=>localDone(g)).join(''),
    link('agendaJump:now','回到当前','live'),'playedBox','agendaPast'):'';
  const remaining=afterSchedule()?0:active.length+(plan?s.plan.reduce((n,r)=>n+r.games.length,0):draft.length);
  const tools=agendaControls();
  const subtitle=all&&plan?'预排至第 '+s.plan[s.plan.length-1].round+' 轮':'已完赛 '+s.history.length+' 场';
  return scheduleHead(modes[s.cfg.mode]+' · '+subtitle)+
    `<div class="stack agenda"><div class="agendaTop">${agendaSwitch(scheduleView)}${tools}</div>
    ${agendaHeader(s.history.length,remaining,!!next,scheduleView)}
    ${afterSchedule()&&!R.shortage(s)?completedNotice():''}${current}${next}${past}
    ${all&&sync&&tools?'<div class="fixtureNote">'+(Match.config(s.cfg).fullCycle?'可选 1～30 轮，或一次排完本次循环。':'可预排 1～30 轮。')+'重新生成会保留锁定轮次，开场前再核对人员。</div>':''}
    </div>`;
}
