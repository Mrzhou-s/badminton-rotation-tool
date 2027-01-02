function rankings(rows,ended=false){
  const ranked=rows.filter(r=>r.rank),groups=Results.grouped(rows);
  const line=r=>{
    const delta=r.full?(r.net>0?'+':'')+r.net:'—';
    const detail='已打 '+r.games+' 场 · '+r.w+' 胜 '+r.l+' 负 '+r.d+' 平';
    const note=r.only?'比分未全':r.unknown?'时间未全':!r.rank?'未排名':'';
    const meta=r.ms==null?'':`<span class="rankMeta">
      <span>单打 ${r.singles}</span><span>双打 ${r.games-r.singles}</span><span>共 ${r.games} 场</span>
      <span>上场 ${duration(r.ms)}</span></span>`;
    return `<details class="standing" data-place="${r.rank}">
      <summary class="rankLine"><span class="rankNo">${r.rank||'—'}</span>
      <b>${esc(r.name)}${note?'<small>'+note+'</small>':''}</b>
      <strong>${r.rank?r.w:'—'}</strong><span class="${r.net>0?'positive':''}">${delta}</span>${meta}</summary>
      <div class="rankDetail">${detail}<br>完整比分 ${r.full} 场 · 仅记胜负 ${r.only} 场 · 未记赛果 ${r.games-r.full-r.only} 场</div></details>`
  };
  const group=({sex,label,rows})=>{
    const idle=rows.filter(r=>!r.games);
    return `<section class="rankGroup" data-sex="${sex}">
      <div class="rankLine rankHead"><span>名次</span><b>${label} <span>${rows.length} 人</span></b><span>胜场</span><span>净胜分</span></div>
      ${rows.filter(r=>r.games).map(line).join('')}
      ${idle.length?`<div class="rankDetail">未上场　${idle.map(r=>esc(r.name)).join('、')}</div>`:''}
    </section>`
  };
  const note=groups[0]?.sex==='legacy'?'房主使用了旧版，房主更新页面后可查看分组和用时。':
    '组内先比胜场，再比净胜分。同分时先比总场次，场次多的在前。场次也相同，上场时间长的在前。四项相同则并列。'+
    (ranked.some(r=>r.incomplete)?'本组同胜场中有人仅记胜负时，暂时并列。':'')+
    (ranked.some(r=>r.unknown)?'未计时场次不估算时长，前三项相同且时间不全时暂并列。':'')+
    (!ended&&groups.some(g=>g.sex==='U')?'补填性别后自动归组，战绩保留。':'');
  return `<div class="rankings">
    <div class="spread rankTitle"><h3>${ended?'最终排名':'实时排名'}</h3><small>${ranked.length} 人有赛果${rows.some(r=>r.games)?' · 点名字看详情':''}</small></div>
    ${!ranked.length?`<div class="rankEmpty">${ended?'没有已记赛果。恢复活动后可以补分。':'完赛后填入比分或选择胜方，即可查看排名。'}</div>`:''}
    <div class="rankGroups">${groups.map(group).join('')}</div>
    <p class="rankNote">${note}</p>
  </div>`
}
function settleActivity(resume){
  if(Rooms.peer()||Rooms.watching())throw Error('仅创建者可结束或恢复活动');
  if(resume!==!!s.endedAt)throw Error('活动状态已更新');
  if(live(s).length)return modal('还有比赛进行中',`<p>还有 ${live(s).length} 片场地在比赛。请先在现场结束比赛，确认成绩后再结束活动。</p>`,btn('nav:live','返回现场','live','primary'));
  if(!s.history.length)throw Error('还没有完赛记录。未开赛的活动可在「我的活动」中管理。');
  const current=s,played=s.history.length,plans=s.plan.reduce((sum,r)=>sum+r.games.length,0);
  const missing=s.history.filter(g=>!g.score).length;
  const tips=resume?[]:Schedule.summary(s,Date.now(),manual||s.cfg.mode==='free'?draft:[]).choices;
  const advice=tip=>{
    const {stats:x,rows,count,fixed}=tip;
    const balance=s.cfg.fair==='time'?'预计时长差 '+duration(x.timeGap):'预计每人 '+(x.min===x.max?x.min:x.min+'～'+x.max)+' 场';
    const next=fixed?btn('fxAll','返回赛程查看','schedule','faint'):btn('fxTail:'+rows.length,'安排这几场','schedule','faint');
    return `<div class="choiceBox"><b>收尾建议 · 可选</b><span>${fixed?'按原表再打':'再打'} ${count} 场，${balance}，约 ${rows.length*s.cfg.duration} 分钟。</span>
      ${rows.flatMap(r=>r.games).map(g=>matchrow(g)).join('')}${next}</div>`
  };
  const title=resume?'恢复活动':'结束活动';
  const detail=resume?'恢复排场与记分，已完成的成绩会保留。暂停期间不计入等待时间。':
    '保存最终排名和统计，停止计时与排场。之后可在「我的活动」中恢复。'+(Rooms.hosting()?' 房间会继续显示结算结果，球友只能查看。':'');
  ask(title,`<div class="stack"><b>${esc(s.title)}</b><p>已完成 ${played} 场 · 未记赛果 ${missing} 场</p>
    ${tips.length?advice(tips[tips.length-1]):''}
    ${tips.length>1?`<details class="fxDetails"><summary>时间不够？查看更短的方案</summary>${tips.slice(0,-1).map(advice).join('')}</details>`:''}
    ${plans?`<small>保留 ${plans} 场未打的预排，未打的场次不算成绩。</small>`:''}<p>${detail}</p></div>`,resume?'恢复活动':'确认结束',()=>{
    if(s!==current||s.history.length!==played||!!s.endedAt!==resume)throw Error('活动已变更，请重新确认');
    const next=copy(s);
    (resume?Results.resume:Results.end)(next,Date.now());
    // A manual on-deck fixture has no place in the automatic plan.
    // Remember it with the activity, including across exports and archives.
    if(!resume&&manual&&!extra&&!next.plan.length&&draft.length&&!R.validate(next,draft))
      next.heldDraft=copy(draft);
    const preview=resume&&next.heldDraft&&!R.validate(next,next.heldDraft)?next.heldDraft:null;
    if(resume)delete next.heldDraft;
    next.updated=Date.now();
    // Commit to storage before changing the active view or notifying peers.
    if(!save({current:next,preview})){
      head();throw Error('未能保存，活动状态没有改变。请先导出备份。')
    }
    s=next;Rooms.changedActivity();undoLog=[];draft=[];nextGames=[];planIssue='';resetChoices();
    if(preview){draft=preview;manual=true}
    statsTab=resume?'members':'rank';scheduleView=resume?'current':'all';
    goPage(resume?'live':'stats');toast(resume?'活动已恢复':'已保存结算，可从「我的活动」查看')
  })
}
function settledView(){
  const host=!Rooms.peer();
  const controls=host?btn('resumeActivity','恢复活动','play','small')+btn('reuseActivity','沿用名单和规则','repeat','small')+btn('home','新建活动','add','small'):'';
  const tools=(host&&(Rooms.hosting()||RoomStore.get(s.id))?Rooms.hostButton():'')+btn('exportMenu','导出与分享','share','small');
  const plan=s.plan.reduce((a,b)=>a+b.games.length,0);
  const note=plan?' · 保留 '+plan+' 场未打预排':'';
  return `<div class="stack">
   <section class="finalHeader">
    <div class="spread wrap"><span class="finalMark">${ic('check')} 活动已结束</span><span>${date(s.endedAt)}</span></div>
    <h1>${esc(s.title)}</h1><p>已完赛 ${s.history.length} 场${note}</p>
    <div class="actions">${tools}${controls}</div>
   </section>
   ${page==='schedule'?fixtureBlock('完赛记录',s.history.slice().reverse().map(g=>localDone(g)).join(''),link('nav:stats','查看排名','stats'))+
    (plan?fixtureBlock('保留的未打对阵',s.plan.map(r=>r.games.map(g=>localFixture(g,'hold','','第 '+r.round+' 轮 · 未进行')).join('')).join('')):''):
   statsPage(true)}
  </div>`
}
