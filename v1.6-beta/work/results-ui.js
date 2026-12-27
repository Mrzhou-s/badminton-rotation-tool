function rankings(rows,ended=false){
  const ranked=rows.filter(r=>r.rank);
  const line=r=>{
    const delta=r.full?(r.net>0?'+':'')+r.net:'—';
    const detail='已打 '+r.games+' 场 · '+r.w+' 胜 '+r.l+' 负 '+r.d+' 平';
    return `<details class="standing" data-place="${r.rank}">
      <summary class="rankLine"><span class="rankNo">${r.rank||'—'}</span>
      <b>${esc(r.name)}${r.only?'<small>比分未全</small>':''}</b>
      <strong>${r.rank?r.w:'—'}</strong><span class="${r.net>0?'positive':''}">${delta}</span></summary>
      <div class="rankDetail">${detail}<br>完整比分 ${r.full} 场 · 仅记胜负 ${r.only} 场 · 未记赛果 ${r.games-r.full-r.only} 场</div></details>`
  };
  const waiting=rows.filter(r=>!r.rank);
  return `<div class="rankings">
    <div class="spread rankTitle"><h3>${ended?'最终排名':'实时排名'}</h3><small>${ranked.length} 人有赛果</small></div>
    ${ranked.length?`<div class="rankLine rankHead"><span>名次</span><span>球员</span><span>胜场</span><span>净胜分</span></div>${ranked.map(line).join('')}`:
       '<div class="rankEmpty">完赛后填入比分或选择胜方，即可查看排名。</div>'}
    ${waiting.length?`<div class="rankDetail">未排名　${waiting.map(r=>esc(r.name)).join('、')}</div>`:''}
    <p class="rankNote">按胜场、净胜分依次排名。点名字看战绩。${ranked.some(r=>r.incomplete)?'同胜场中有人仅记胜负时，暂时并列。净胜分只累计已填比分。':''}</p>
  </div>`
}
function settleActivity(resume){
  if(Rooms.peer()||Rooms.watching())throw Error('仅创建者可结束或恢复活动');
  if(resume!==!!s.endedAt)throw Error('活动状态已更新');
  if(live(s).length)return modal('还有比赛进行中',`<p>还有 ${live(s).length} 片场地在比赛。请先在现场结束比赛，确认成绩后再结束活动。</p>`,btn('nav:live','返回现场','live','primary'));
  if(!s.history.length)throw Error('还没有完赛记录。未开赛的活动可在「我的活动」中管理。');
  const current=s,played=s.history.length,plans=s.plan.reduce((sum,r)=>sum+r.games.length,0);
  const missing=s.history.filter(g=>!g.score).length;
  const title=resume?'恢复活动':'结束活动';
  const detail=resume?'恢复排场与记分，已完成的成绩会保留。暂停期间不计入等待时间。':
    '保存最终排名和统计，停止计时与排场。之后可在「我的活动」中恢复。'+(Rooms.hosting()?' 房间会继续显示结算结果，球友只能查看。':'');
  ask(title,`<div class="stack"><b>${esc(s.title)}</b><p>已完成 ${played} 场 · 未记赛果 ${missing} 场</p>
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
    s=next;undoLog=[];draft=[];nextGames=[];planIssue='';resetChoices();
    if(preview){draft=preview;manual=true}
    statsTab=resume?'members':'rank';scheduleView=resume?'current':'all';
    goPage(resume?'live':'stats');toast(resume?'活动已恢复':'已保存结算，可从「我的活动」查看')
  })
}
function settledView(){
  const host=!Rooms.peer();
  const controls=host?btn('resumeActivity','恢复活动','play','small')+btn('home','新建活动','add','small'):'';
  const tools=(Rooms.hosting()?Rooms.hostButton():'')+btn('exportMenu','导出与分享','share','small');
  const plan=s.plan.reduce((a,b)=>a+b.games.length,0);
  const note=plan?' · 保留 '+plan+' 场未打预排':'';
  return `<div class="stack">
   <section class="finalHeader">
    <div class="spread wrap"><span class="finalMark">${ic('check')} 活动已结束</span><span>${date(s.endedAt)}</span></div>
    <h1>${esc(s.title)}</h1><p>已完赛 ${s.history.length} 场${note}</p>
    <div class="actions">${tools}${controls}</div>
   </section>
   ${page==='schedule'?fixtureBlock('完赛记录',s.history.slice().reverse().map(g=>localDone(g)).join(''),link('nav:stats','查看排名','stats')):
   statsPage(true)}
  </div>`
}
