 function save(overrides={}){
   if(Rooms.peer())return false;
   if(preserveOnReload||RoomStore.other())return false;
   if(hasActivity()&&page!=='home')s.updated=Date.now();
   try{
     const preview=manual&&!extra?draft:null;
     const content=JSON.stringify({current:hasActivity()?s:null,archive,preview,templates,home:page==='home'?home:null,...overrides});
     localStorage.setItem(STORE,content);
     unsafe=false;storageMsg='';Rooms.schedule();return true
   }catch{
     unsafe=true;storageMsg='浏览器未能保存活动。请立即导出备份，避免关闭页面后丢失数据。';return false
   }
 }
 function resetChoices(){
   salt=0;extra=false;manual=false;forceCourt=null;noInsert=false;
   changed=true
 }
 function canUndo(){return Rooms.peer()?Friends.state().undo:!!undoLog.length}
 function canRestoreRoster(){
   if(Rooms.peer())return Friends.state().restoreRoster;
   const previous=undoLog[undoLog.length-1];
   return !!previous&&R.roster(previous.state).length>R.roster(s).length
 }
 function reschedule(){
   if(!s.plan.length)return '';
   if(s.cfg.mode!=='sync')throw Error('切换各场独立前，请在赛程页确认清除未开始的预排');
   const changed=Schedule.impact(s);
   s.review=true;
   return changed.size?'有 '+changed.size+' 场需要核对，原对阵保留。':'原赛程已保留，可在赛程页重新均衡'
 }
 // Retain any still legal, explicitly confirmed games. In independent
 // play another court may start or finish without disturbing these players.
 function preserveChoices(){
   if(!manual||extra||s.plan.length||s.clock||s.wave||R.missing(s)||R.shortage(s))return false;
   const keep=draft.filter(g=>!s.running[g.c]&&!R.check(s,g));
   if(!keep.length)return false;
   const only=courtIds(s).filter(c=>!s.running[c]&&!keep.some(g=>g.c===c));
   const more=only.length?R.draw(s,Date.now(),{only,reserved:keep.flatMap(ids)}):[];
   draft=keep.concat(more).sort((a,b)=>a.c-b.c);
   eligible=R.eligibility(s);changed=false;planIssue='';
   return true
 }
 function change(fn,msg='',options={}){
   if(preserveOnReload||RoomStore.other())throw Error('本页已停止写入，请在主持页面操作或刷新到最新进度');
   const before={state:copy(s),draft:copy(draft),planIssue,manual,extra,salt,forceCourt,noInsert};
   let notice='';
   try{
     fn();
     if(options.replan)notice=reschedule(options.keepLocked);
     // Passing on a score should not shuffle the schedule people just read.
     // During a shared round, defer all result changes until the last court ends.
     const reviseNow=options.results&&s.plan.length&&s.followPlan==='optimize'&&before.state.history.length!==s.history.length;
     const revisit=reviseNow||options.results&&s.plan.length&&s.followPlan!=='keep'&&Match.config(s.cfg).rated&&
       (before.state.wave?.revisit||s.history.some((g,i)=>{
         const prev=before.state.history[i];
         return !CoPlay.same(prev?.score,g.score)&&!!(Form.result(g)||(prev&&Form.result(prev)))
       }));
     if(revisit&&s.wave)s.wave.revisit=true;
     if(revisit&&!s.wave){
       const next=Schedule.repair(s,'all');
       if(next.error)notice='已保存比分，原预排保留。'+next.error;
       else if(!CoPlay.same(next.out,s.plan)){
         Fixtures.install(s,next.out);notice='已按完赛结果更新未锁定赛程'
       }
     }
   }catch(e){s=before.state;throw e}
   undoLog.push(before);
   const oldest=undoLog.length>24?undoLog.shift():null;
   const retain=before.manual&&(options.replan||options.results||options.start);
   if(!options.keep&&!(retain&&preserveChoices()))resetChoices();
   const stored=save();
   if(!stored&&(options.remote||Rooms.hosting())){
     undoLog.pop();if(oldest)undoLog.unshift(oldest);
     s=before.state;draft=before.draft;manual=before.manual;extra=before.extra;
     salt=before.salt;forceCourt=before.forceCourt;noInsert=before.noInsert;planIssue=before.planIssue;changed=true;
     head();throw Error('房主未能保存更改，请先备份活动并检查存储空间')
   }
   if(stored)Rooms.changedActivity();
   if(options.remote){
     if(page==='settings'&&options.keepForm&&$('#main').dataset.dirty==='yes'||page==='home'){head();if(changed)refreshDraft();nextDraw()}
     else render();
     if(!dlg.open)toast('球友操作 · '+msg);
     else if($('#hostActivity'))$('#hostActivity').textContent=msg;
     return notice
   }
   close();if(options.keepForm&&page==='settings')head();else render();
   if(!stored)toast(storageMsg);else if(msg||notice)toast(notice||msg)
 }
 function goPage(a){
   if(!tabs.some(t=>t[0]===a))return;
   const fromHome=page==='home';close();big=false;page=a;if(fromHome)save();render();window.scrollTo(0,0)
 }
 function undo(remote=false){
   const before=undoLog.pop();if(!before)return;
   const current={s,extra,manual,salt,forceCourt,noInsert,changed,draft,planIssue,eligible};
   s=before.state;extra=before.extra;manual=before.manual;salt=before.salt;forceCourt=before.forceCourt;noInsert=before.noInsert;
   changed=R.tick(s);draft=before.draft;planIssue=before.planIssue;eligible=R.eligibility(s);
   if(save())Rooms.changedActivity();
   else if(remote||Rooms.hosting()){
     ({s,extra,manual,salt,forceCourt,noInsert,changed,draft,planIssue,eligible}=current);
     undoLog.push(before);throw Error('未能保存撤销，请检查房主的存储空间')
   }
   if(remote){
     if(page==='home'||page==='settings'&&$('#main').dataset.dirty==='yes'){head();nextDraw()}else render();
     if(!dlg.open)toast('球友已撤销上一步');
     else if($('#hostActivity'))$('#hostActivity').textContent='球友已撤销上一步';
     return
   }
   close();render();toast('已撤销上一步')
 }
 function activate(v,storeOld=true){
   if(Rooms.hosting())Rooms.stop();
   if(storeOld&&hasActivity()&&v.id!==s.id)archive.unshift(copy(s));
   archive=archive.filter(a=>a.id!==v.id);
   s=v;activityOpen=true;home=freshHome();resetChoices();undoLog=[];selected='all';statsTab=v.endedAt?'rank':'members';scheduleView=v.endedAt?'all':'current';
   fixtureFilter='all';filterPlayer=0;page='live';save();goPage('live')
 }
 function readQuickCfg(n,k,m,useRec){
   const start=configFor(getTpl(home.tid),0);
   const cfg=copy(start),rec=proposedModes(n,k);
   withFlow(cfg,$('#newFlow').value);
   cfg.courts=Array.from({length:k},(_,i)=>useRec?R.court(rec[i]||'off'):m==='preset'?copy(start.courts[i]||start.courts.find(c=>c.mode!=='off')||R.court()):R.court(m));
   if(!cfg.courts.some(c=>c.mode!=='off'))throw Error('请增加场地数或选择新的玩法');
   const goal=$('#quickGoals')?.selection;
   const only=Match.config(cfg).singles;
   if(goal&&(only||goal!=='cycle')&&goal!==start.pref){
     cfg.pref=goal;cfg.formScale=null;cfg.adapt=true;cfg.max=Math.min(cfg.max,R.MAX_STREAK)
   }
   if(cfg.pref==='cycle'&&!only)cfg.pref='social';
   if(only&&cfg.pref==='social'&&m!=='preset')cfg.pref='cycle';
   return cfg
 }
 function batchSave(kind){
   let values=parseBatch($('#raw').value);
   if(kind==='batch'){
     if(!values.length)throw Error('请粘贴球员名单');
     return perform('players',{values});
   }
   if(hasRunning())throw Error('请先结束比赛，再新建活动');
   const count=values.length||+$('#newCount').value,k=+$('#newCourts').value,m=$('#newMode').value;
   const title=$('#newTitle').value.trim(),insert=$('#newInsert').checked;
   if(!title)throw Error('请输入活动名称');
   const cfg=readQuickCfg(count,k,m,$('#useRec')?.checked);
   if(kind==='save'){
     if(count<4||count>R.MAX_PLAYERS)throw Error('请输入 4～40 人');
     home.custom={cfg,count,title,insert};home.raw=$('#raw').value;home.preference='';
     if(m!=='preset'||$('#useRec')?.checked)home.tid=m==='s'?'four':'free';
     close();save();render();return
   }
   if(!values.length)values=numbered(count,m==='preset'?getTpl(home.tid):null);
   beginSetup(values,cfg,title,{insert,settings:$('#advancedNext').checked})
 }
 function savePlayer(id,signup=false){
   const profile={name:$('#pname').value.trim(),sex:$('#psex').value,...formRating(),play:$('#pplay').value,insert:$('#pinsert').checked&&$('#pplay').value!=='d'};
   return perform(signup?'signup':'players',{id,values:[profile]})
 }
 function removePlayers(id=null){
   const {list,all,leaving,remaining}=removal(id);
   const what=all?`清空「${esc(s.title)}」的 ${list.length} 人名单`:`移除「${esc(leaving[0].name)}」`;
   const next=remaining<4?`名单剩 ${remaining} 人，补到 4 人后可以继续排场。`:'';
   const plan=s.plan.length?'待赛对阵保留，涉及该球员的比赛可单独修复。':'';
   ask(all?'清空球员名单':'移除球员',`<div class="stack"><p>确定${what}？相关搭档限制会一并移除。</p>
     <p>已完成的比赛、比分和个人统计会保留。${plan}${next}</p></div>`,all?'清空名单':'移除',()=>perform('remove',{id}),true)
 }
 function cleanLibrary(kind,i){
   const current=kind==='delCurrent',all=kind==='clearArchive';
   const target=current?s:archive[i];
   if(current&&hasRunning())throw Error('请先结束比赛，再删除当前活动');
   if((current&&!hasActivity())||(all&&!archive.length)||(!all&&!target))throw Error('没有可删除的活动');
   const title=current?'删除当前活动':all?'清空历史活动':'删除历史活动';
   const detail=all?`全部 ${archive.length} 个历史活动`:`「${esc(target.title)}」（${date(target.created)}，已打 ${target.history.length} 场）`;
   const kept=current?'历史活动和模板会保留。'+(Rooms.hosting()?'当前共享房间也将关闭。':''):'当前活动和模板会保留。';
   const members=all?[]:R.roster(target),deleting=all?archive.slice():[target];
   const rooms=deleting.filter(a=>RoomStore.get(a.id)).map(a=>esc(a.title)+'（'+date(a.created)+'）').join('、');
   ask(title,`<div class="stack"><p>确定删除${detail}？名单、比分和统计会一起删除。</p>
     ${members.length?`<small class="wraptext">名单　${members.slice(0,5).map(p=>esc(p.name)).join('、')}${members.length>5?' 等 '+members.length+' 人':''}</small>`:''}
     <p>${kept}</p>${rooms?info('以下房间的邀请也将失效　'+rooms,'att'):''}<small>删除后无法撤销。需要留存时，请先取消并在「我的活动」中备份全部资料。</small></div>`,all?'清空历史':'永久删除',()=>{
     // Commit the smaller library first. A failed write must never look like a deletion.
     const next=current?archive:all?[]:archive.filter(a=>a!==target);
     const landing=page==='home'?home:freshHome();
     if(!save(current?{current:null,preview:null,home:landing}:{archive:next})){
       head();throw Error('未删除。'+storageMsg)
     }
     archive=next;copyPayload=null;Rooms.remove(deleting);
     if(current){
       if(Rooms.hosting())Rooms.stop();
       activityOpen=false;s=R.create();home=landing;undoLog=[];eligible=null;draft=[];nextGames=[];
       resetChoices();page='home';big=false;close();render();window.scrollTo(0,0);toast('已删除当前活动')
     }else{head();library()}
   },true)
 }
 function statusChange(id,how){
   const p=byId(s,id);
   if(!p||p.hidden)throw Error('该球员已移除');
   const mins=$('#personalMin')&&how==='clock'?+$('#personalMin').value:s.cfg.mins;
   const before=dlg.dataset.attendance||attendance(p);
   const go=()=>perform('status',{id,how,mins,before});
   const partner=how==='gone'&&R.fixed(s)[id];
   if(partner)return ask('退场后保留固定搭档',`<p>${esc(p.name)} 与 ${esc(name(partner))} 是固定搭档。退场后，另一位将不能继续参加双打。可在设置中调整搭档限制。</p>`,'确认退场',go);
   if(how==='clear')return ask('确认提前恢复',`<p>确认 ${esc(p.name)} 已休息好，可以清除本次连打记录并重新上场？</p>`,'恢复候场',go);
   go()
 }
 function ensureCourts(cfg){
   validateActiveCourts(cfg,s.cfg,live(s));
   const issue=R.missing({...s,cfg});
   if(issue)throw Error(issue+'。请在球员页编辑后再选此模式');
   const locked=s.plan.some(x=>x.locked);
   if(cfg.mode!=='sync'&&s.plan.length)throw Error(locked?'预排中存在锁定轮次，请先处理预排再切换比赛节奏':'请在赛程页确认清除预排后再切换各场独立');
 }
 function restOptions(list,cfg){
   const options={clock:'改为定时休息 '+cfg.mins+' 分钟'};
   for(const c of courtIds({cfg}))options[c]='等 '+(c+1)+' 号场再打完一局';
   return `<div class="stack"><p>${list.map(v=>esc(v[1])).join('、')} 正在等原场打完一局。关闭场地后，请指定新的休息方式，连打记录会保留到休息结束。</p>${field('休息安排',select('restMove',options,'clock'))}</div>`
 }
 function readRestMove(before){
   const to=$('#restMove').value;
   return {before,to:to==='clock'?to:+to}
 }
 function setCourts(cfg,title){
   const options=$('#insertPolicy')&&page==='settings'?{insertPolicy:$('#insertPolicy').value,jumpChoice:$('#jumpChoice').value}:{};
   ensureCourts(cfg);
   const closed=Schedule.displaced(Schedule.resting(s),cfg);
   const submit=()=>perform('settings',{cfg,title,...options,restMove:closed.length?readRestMove(closed):undefined});
   const changes=RulesUI.impact(s,cfg,options);
   if(changes||closed.length){
     ask(closed.length?'关场后如何休息':'保存规则前核对赛程',changes+(closed.length?restOptions(closed,cfg):''),'确认并保存',submit,false,'返回修改');
     // The form may predate the dialog. Keep the editor's original version
     // so an intervening configuration change can never be overwritten.
     if(Rooms.peer()&&page==='settings')dlg.dataset.settings=$('#main').dataset.settings;
     return
   }
   return submit()
 }
 function recommend(){
   if(live(s).length)throw Error('比赛进行中，请稍后再调整场地');
   const n=+$('#numCourts').value,recs=proposedModes(people(s).length,n);
   const modes=Array.from({length:n},(_,i)=>recs[i]||'off');
   ask('推荐场地搭配',`<p>${people(s).length} 人，按可轮休的人数估算。建议采用以下搭配，保存设置后生效。</p><div class="stack mt">${modes.map((t,i)=>`<div class="spread line">${i+1} 号场${tag(cmodes[t])}</div>`).join('')}</div>`,'应用到表单',()=>{
     close();
     $('#main').dataset.dirty='yes';$('#byCourt').checked=true;RulesUI.updateCourts();for(let i=0;i<n;i++){$('#cm'+i).value=modes[i];courtVisibility(i)}syncFactors()
   })
 }
 function courtVisibility(i){
   const mode=$('#cm'+i).value;
   $('#dwrap'+i).classList.toggle('hide',mode==='s'||mode==='off');$('#swrap'+i).classList.toggle('hide',mode==='off');
   $('#slabel'+i).textContent=mode==='d'?'临时单打限制':'单打组合'
 }
 function saveCourt(c){
   const cfg=copy(s.cfg);
   if(s.running[c])throw Error('请先结束本场');
   cfg.courts[c]=readCourt(c);
   if(!cfg.courts.some(c=>c.mode!=='off'))throw Error('请保留至少一片开放场地');
   setCourts(cfg,s.title)
 }
 function generate(n){
   if(Rooms.peer()||n<12||n<40&&n*courtIds(s).length<24&&people(s).length<9)return perform('generate',{n});
   checkPlanSize(n);
   const before=JSON.stringify(s),seed=salt+1;
   modal('正在安排赛程',`<div class="stack"><progress id="planProgress" max="${n}" value="0"></progress><p id="planStep" aria-live="polite">准备 ${n} 轮比赛，可随时取消。</p></div>`,cancel());
   const progress=$('#planProgress');
   let run=()=>R.forecast(s,n,Date.now(),s.plan,seed,false,true);
   const next=()=>{
     if(!dlg.open||$('#planProgress')!==progress)return;
     try{
       const part=run();
       if(part.resume){
         progress.value=part.out.length;
         $('#planStep').textContent='已预排 '+part.out.length+' / '+n+' 轮，完成后自动保存。';
         run=part.resume;setTimeout(next,0);return
       }
       if(Rooms.peer()||RoomStore.other()||JSON.stringify(s)!==before||seed!==salt+1)throw Error('球局已更新，请重新安排赛程');
       close();
       afterOperation('generate',applyOperation('generate',{n},false,part),{n})
     }catch(err){close();toast(err.message)}
   };
   setTimeout(next,0)
 }
 function manualSave(i,c){
   const single=$('#manualType').value==='s';
   const teams=['A','B'].map(x=>Array.from({length:single?1:2},(_,j)=>+$('#m'+x+j).value));
   perform('lineup',{index:i,c,teams})
 }
 function replaceLineup(source,c,teams){
   const single=teams[0].length===1;
   const newIds=teams.flat();
   if(newIds.some(x=>!x)||new Set(newIds).size!==newIds.length)throw Error('请选满两队，且不能重复选择同一人');
   const games=copy(source);
   const old=games.find(g=>g.c===c),gone=old?ids(old).filter(x=>!newIds.includes(x)):[];
   for(const g of games)if(g.c!==c)for(const t of g.teams)for(let j=0;j<t.length;j++)if(newIds.includes(t[j])){
     if(!gone.length)throw Error(`${name(t[j])} 已分配给 ${g.c+1} 号场，无法自动补位`);
     t[j]=gone.shift()
   }
   const g={c,teams,insert:single&&s.cfg.courts[c].mode==='d'};
   if(old)Object.assign(old,g);else games.push(g);
   return games
 }
 function goStart(c=null){
   const games=c==null?draft:draft.filter(g=>g.c===c);
   if(Fixtures.flexible(s)&&s.plan.length&&games.length)return launchFixtures(games);
   if(c!=null&&s.cfg.mode==='sync')throw Error('统一轮次请使用全部开始');
   const why=R.validate(s,games,extra);if(why)throw Error(why);
   launchDialog(games,insertPolicy=>perform('start',{c,insertPolicy}))
 }
 function startRest(){
   if(live(s).length)throw Error('请先结束正在进行的比赛，再安排集体休息');
   modal('集体短休',`<div class="stack">${field('休息时长（分钟）',`<input id="allMinutes" min="1" max="120" type="number" value="${s.cfg.mins}">`)}<p>到时自动恢复候场并重新匹配。完整短休可以替代系统安排的原场轮休。球员单独申请的休息仍然保留。</p></div>`,footer('pauseAll','开始休息','cup'))
 }
 function tryShuffle(){
   if(s.plan.length){
     if(s.plan[0].locked)throw Error('本轮已锁定，请到赛程页解锁');
     return generate(s.plan.length)
   }
   return perform('preview',{type:'shuffle'})
 }
 function shuffleDraft(){
   salt++;forceCourt=null;noInsert=false;extra=false;
   const prior=draft.map(g=>g.teams.map(t=>t.join()).join('|')).join('/');
   for(let i=0;i<4;i++){
     changed=true;refreshDraft();
     if(draft.map(g=>g.teams.map(t=>t.join()).join('|')).join('/')!==prior)break;
     salt++
   }
   for(const g of draft)if((salt+g.c)%2)g.teams.reverse();
   manual=true
 }
function act(a,b,d){
   if(a.startsWith('room'))return Rooms.act(a,b,d);
   if(a==='endActivity'||a==='resumeActivity')return settleActivity(a==='resumeActivity');
   if(Rooms.peer()&&Friends.blocked(a))return;
   if(a==='scheduleView'||a==='agendaJump')return agendaAction(a,b);
   if(Rooms.watching()&&!['close','point','winner','resetScore','restoreFactors','copyCourt'].includes(a))return;
   if(a.startsWith('fx'))return fixtureAction(a,b,d);
   if(['finishNow','undoFinish','completeDraft'].includes(a))return agendaAction(a,b,d);
   const i=+b,c=+d;
   if(['shuffle','swap','swapSave','omit','insert','extra','editPlan','generate','retryPlan','lock','recommend'].includes(a)&&R.shortage(s))throw Error(R.needPlayers(s));
   if(a==='close'){close();return}
   if(a==='confirmed'){const fn=pending;return fn?.()}
   if(a==='ruleBack'||a==='nav'||a==='home'){
     const target=a==='ruleBack'?'live':a==='home'?'home':b;
     const move=()=>target==='home'||!hasActivity()?openHome():goPage(target);
     if(page==='settings'&&$('#main').dataset.dirty==='yes'){
       if(target===page)return;
       return ask('放弃尚未保存的修改？','<p>原有规则和赛程都会保留。</p>','放弃修改',move,true,'继续编辑')
     }
     return move()
   }
   if(a==='help')return help();
   if(a==='reuseActivity'){
     if(Rooms.peer()||Rooms.watching()||hasRunning())throw Error('请由创建者在场上比赛结束后重新开局');
     return ask('沿用名单和规则重新开局',`<p>复制 ${R.roster(s).length} 名球员和当前规则。原活动保留，新活动将从零开始，房间、轮休、赛果和个人表现不继承。</p>`,'重新开局',()=>{
       const next=R.create(newName(),s.cfg),map=new Map();
       for(const p of R.roster(s))map.set(p.id,R.add(next,p).id);
       for(const [k,v] of Object.entries(s.rules)){
         const [a,b]=k.split('-').map(i=>map.get(+i));if(a&&b)next.rules[key(a,b)]=v
       }
       activate(next)
     })
   }
   if(a==='analysis')return openAnalysis();
   if(a==='trial')return trial();
   if(a==='restoreFactors')return syncFactors('restore');
   if(a==='jumpQueue')return $('.queue').scrollIntoView({behavior:'smooth',block:'center'});
   if(a==='new'||a==='replace'||a==='batch'){
     if(a!=='batch'&&live(s).length)throw Error('正在比赛，请结束后再新建活动');
     if(a==='replace'&&s.demo&&s.history.length)return ask('更换示例名单','<p>示例活动已有比赛，替换名单会重置示例记录。可先在“我的活动”中导出备份。</p>','继续',()=>newDialog(a));
     return newDialog(a)
   }
   if(a==='saveQuick')return batchSave('save');
   if(a==='batchSave')return batchSave(b);
   if(a==='add'||a==='edit')return editPlayer(i||0);
   if(a==='saveP')return savePlayer(i);
   if(a==='deleteP')return removePlayers(i);
   if(a==='clearRoster')return removePlayers();
   if(a==='person')return person(i);
   if(a==='status')return statusChange(i,d);
   if(a==='rules')return rulesDialog();
   if(a==='addRule')return perform('rules',{a:+$('#ra').value,b:+$('#rb').value,type:$('#rule').value});
   if(a==='delRule'){const [x,y]=b.split('-').map(Number);return perform('rules',{a:x,b:y,type:null})}
   if(a==='rename')return modal('修改活动名称',field('活动名称',txt('title2',s.title)),footer('saveTitle','保存'));
   if(a==='saveTitle'){
     const title=$('#title2').value.trim();if(!title)throw Error('活动名称不能为空');
     return perform('rename',{title})
   }
   if(a==='mode'){
     if(live(s).length)throw Error('结束当前比赛后可以切换轮次模式');
     return modal('比赛节奏',`<div class="stack">${field('选择轮换方式',select('quickFlow',rhythms,flowKey(s.cfg)))}
      <p>自由开赛可在全部对阵中先打任意一场，原表仍保留。各场独立按结束先后补位，需先处理已有预排。</p>
      ${s.plan.some(x=>x.locked)?info('存在锁定轮次，切换前请先解锁。','att'):''}</div>`,footer('setFlow','确定'))
   }
   if(a==='setFlow')return setCourts(withFlow({...s.cfg},$('#quickFlow').value),s.title);
   if(a==='saveSettings')return setCourts(readCfg(),$('#title').value.trim());
   if(a==='copyCourt'){
     const first=readCourt(0);if(first.mode==='off')throw Error('请先开启 1 号场');
     if($('#editCourts').dataset.running==='1')throw Error('请等所有比赛结束后应用');
     $('#insertLimits').innerHTML='';
     $('#editCourts').innerHTML=courtForm(0,first);$('#byCourt').checked=false;
     RulesUI.updateCourts(true);
     if(!Rooms.watching())$('#main').dataset.dirty='yes';
     syncFactors();return toast('已复制 1 号场规则，请保存设置')
   }
   if(a==='recommend')return recommend();
   if(a==='court')return modal(`${i+1} 号场设置`,courtForm(i,s.cfg.courts[i]),footer('courtSave:'+i,'保存'));
   if(a==='courtSave')return saveCourt(i);
   if(a==='cmenu')return courtMenu(i);
   if(a==='preview'){
     const g=nextGames.find(x=>x.c===i);
     return modal(`${i+1} 号场 · 下一场建议`,g?`<div class="stack">${matchrow(g)}${info('这是按预计时长推算的建议，其他场地、临时离开或休息状态改变后可能调整。')}</div>`:'<p>暂时没有可用对阵。可以安排短休或检查场地规则。</p>',btn('close','知道了','','primary'))
   }
   if(a==='swap')return swapDialog(i);
   if(a==='swapSave')return manualSave(i,c);
   if(a==='omit')return perform('lineup',{index:i,c,teams:null});
   if(a==='decline'||a==='insert'||a==='extra'||a==='revertExtra'){
     if(s.wave)throw Error('统一轮次需先完成当前比赛');
     if(s.plan.length)throw Error('请在赛程页调整或清除预排后再使用实时排场');
     const update=()=>perform('preview',{type:a,c:i});
     if(a==='extra')return ask('预览放宽连打限制的方案','<p>本次可以调用达到上限的球员。请先确认球员体力允许。手动休息和项目限制仍然有效。</p>','查看方案',update);
     return update()
   }
   if(a==='shuffle'){close();return tryShuffle()}
   if(a==='startAll'||a==='start')return goStart(a==='startAll'?null:i);
   if(a==='score'||a==='end')return scoreDialog(s.running[i],a==='end'?'finish':'score');
   if(a==='hscore')return scoreDialog(s.history.find(x=>x.serial===i),'hist');
   if(a==='winner')return chooseWinner(i);
   if(a==='point'){
     chooseWinner();
     const el=$('#score'+i);el.value=Math.min(999,Math.max(0,(+el.value||0)+c));
     const other=$('#score'+(1-i));if(!other.value)other.value=0;return
   }
   if(a==='resetScore'){chooseWinner();$('#score0').value='';$('#score1').value='';return}
   if(['finishScore','saveScore','histSave'].includes(a)){
     return perform(a==='finishScore'?'finish':'score',{...JSON.parse(dlg.dataset.scoreTarget),score:getScore(),...readMatchTime()})
   }
   if(a==='endAll'){
     const games=live(s);
     if(games.length===1)return scoreDialog(games[0],'finish');
     return ask('结束全部比赛',`<div class="stack">${games.map(g=>matchrow(g)).join('')}<p>保留已填比分，未填的比赛可在赛程页补录。</p></div>`,'结束并排下一场',()=>perform('endAll'))
   }
   if(a==='restAll')return startRest();
   if(a==='pauseAll')return perform('pause',{mins:+$('#allMinutes').value});
   if(a==='unpause')return perform('unpause');
   if(a==='big'){close();big=!big;render();scrollTo(0,0);return}
   if(a==='undo')return perform('undo');
   if(a==='filter'||a==='statsTab'){
     if(a==='filter')selected=b;if(a==='statsTab')statsTab=b;
     render();return
   }
   if(a==='retryPlan')return generate(s.plan.length);
   if(a==='generate')return generate(+$('#planN').value);
   if(a==='lock')return perform('lock',{index:i});
   if(a==='editPlan')return swapDialog(c,i);
   if(a==='dropPlan')return ask('清除预排赛程','<p>清除所有尚未开始的预排和锁定，恢复实时排场。比赛记录会保留。</p>','清除预排',()=>perform('dropPlan'),true);
   if(a==='clear'){
     if(live(s).length)throw Error('请先结束比赛');
     return ask('清空比赛记录','<p>清除当前活动的全部对阵、比分和统计，保留球员与比赛设置。建议先导出备份。</p>','清空记录',()=>{
       const t=R.create(s.title,s.cfg);t.demo=s.demo;
       // Both settings belong to the activity but live outside cfg.
       if(s.insertPolicy)t.insertPolicy=s.insertPolicy;
       if(s.jumpChoice)t.jumpChoice=s.jumpChoice;
       const remap={};
       s.players.filter(p=>!p.hidden).forEach(p=>{remap[p.id]=R.add(t,p).id});
       Object.entries(s.rules).forEach(([k,v])=>{let [x,y]=k.split('-');if(remap[x]&&remap[y])t.rules[key(remap[x],remap[y])]=v});
       t.id=s.id;change(()=>s=t,'活动记录已清空');
       // A completed-only filter or an old player ID would hide the new draw.
       fixtureFilter='all';filterPlayer=0;
       goPage('live')
     },true)
   }
   if(a==='library')return library();
   if(['delArchive','clearArchive','delCurrent'].includes(a))return cleanLibrary(a,i);
   if(a==='openArchive'){
     if(live(s).length)throw Error('请先结束当前比赛');
     return activate(copy(archive[i]))
   }
   if(a==='backup')return backup();
   if(a==='collection')return collectionBackup(b==='text');
   if(a==='import')return fileDialog('backup');
   if(a==='exportMenu')return exportDialog();
   if(a==='csv')return exportTable(b);
   if(a==='picture')return picture(b,c||0);
   if(a==='saveImage')return downloadImage();
   if(a==='shareImage')return shareImage();
   if(a==='liveMore')return liveMore();
   if(a==='wechat')return wechatHelp();
   if(a==='textBackup')return textBackup();
   if(a==='textImport')return textImport();
   if(a==='loadText')return loadText();
   if(a==='copyText')return copyText();
   if(a==='downloadBackup'){if(copyPayload?.format===collectionFormat){jsonDownload(copyPayload,'羽球轮转助手-全部资料');return close()}if(copyPayload?.template){jsonDownload(copyPayload,copyPayload.template.label+'-轮转模板');return close()}return backup(true)}
   return templateAction(a,b,d)
 }
