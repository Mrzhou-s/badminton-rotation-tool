 function save(overrides={}){
   Rooms.schedule();
   if(preserveOnReload)return false;
   if(hasActivity()&&page!=='home')s.updated=Date.now();
   try{
     const preview=manual&&!extra?draft:null;
     const content=JSON.stringify({current:hasActivity()?s:null,archive,preview,templates,home:page==='home'?home:null,...overrides});
     localStorage.setItem(STORE,content);
     unsafe=false;storageMsg='';return true
   }catch{
     unsafe=true;storageMsg='浏览器未能保存活动。请立即导出备份，避免关闭页面后丢失数据。';return false
   }
 }
 function resetChoices(){
   salt=0;extra=false;manual=false;forceCourt=null;noInsert=false;
   changed=true
 }
 function snapshot(){
   undoLog.push({state:copy(s),draft:copy(draft),manual,extra,salt,forceCourt,noInsert});
   if(undoLog.length>24)undoLog.shift()
 }
 function reschedule(){
   if(!s.plan.length)return '';
   if(R.shortage(s)){
     if(s.plan.some(r=>r.locked))throw Error('请先到「赛程」解锁预排轮次');
     s.plan=[];return '名单不足 4 人，已清除未开始的预排。'
   }
   if(s.cfg.mode!=='sync'){
     s.plan=[];return '已切换为各场独立模式，预排已清除。'
   }
   const result=R.forecast(s,s.plan.length,Date.now(),s.plan,0);
   if(!result.error){s.plan=result.out;return ''}
   if(s.plan.some(x=>x.locked)){
     // Do not commit a stale unlocked match if another round could not be replanned.
     if(s.plan.some(r=>r.games.some(g=>ids(g).some(id=>{const p=byId(s,id);return !p||p.hidden}))))
       throw Error('无法在保留锁定轮次的同时更新对阵。请先到「赛程」解锁后再移除。');
     return result.error
   }
   s.plan=[];return '当前不能完整预排，已改为实时排场。'
 }
 function change(fn,msg='',options={}){
   const prev=copy(s);
   snapshot();
   let notice='';
   try{
     fn();
     if(options.replan){
       notice=reschedule();
       if(options.remote&&notice&&s.plan.some(r=>r.locked))throw Error(notice);
     }
   }catch(e){s=prev;undoLog.pop();throw e}
   if(!options.keep)resetChoices();
   if(options.remote){
     save();
     if(page==='settings'&&options.keepForm&&$('#main').dataset.dirty==='yes'||page==='home'){head();if(changed)refreshDraft();nextDraw()}
     else render();
     if(!dlg.open)toast(msg);
     else if($('#hostActivity'))$('#hostActivity').textContent=msg;
     return
   }
   save();close();if(options.keepForm&&page==='settings')head();else render();
   if(msg||notice)toast(notice||msg)
 }
 function edit(fn,msg){change(fn,msg,{replan:true})}
 function goPage(a){
   if(!tabs.some(t=>t[0]===a))return;
   const fromHome=page==='home';close();big=false;page=a;if(fromHome)save();render();window.scrollTo(0,0)
 }
 function undo(remote=false){
   const before=undoLog.pop();if(!before)return;
   s=before.state;extra=before.extra;manual=before.manual;salt=before.salt;forceCourt=before.forceCourt;noInsert=before.noInsert;
   changed=R.tick(s);draft=before.draft;eligible=R.eligibility(s);
   save();
   if(remote){
     if(page==='home'||page==='settings'&&$('#main').dataset.dirty==='yes'){head();nextDraw()}else render();
     if(!dlg.open)toast('球友已撤销刚才的完赛标记');
     else if($('#hostActivity'))$('#hostActivity').textContent='球友已撤销刚才的完赛标记';
     return
   }
   close();render();toast('已撤销上一步')
 }
 function activate(v,storeOld=true){
   if(Rooms.hosting())Rooms.stop();
   if(storeOld&&hasActivity()&&v.id!==s.id)archive.unshift(copy(s));
   archive=archive.filter(a=>a.id!==v.id);
   s=v;activityOpen=true;home=freshHome();resetChoices();undoLog=[];selected='all';statsTab='members';scheduleView='current';
   page='live';save();goPage('live')
 }
 function readQuickCfg(n,k,m,useRec){
   const start=configFor(getTpl(home.tid),0);
   const cfg=copy(start),rec=proposedModes(n,k);
   cfg.mode=$('#newFlow').value;
   cfg.courts=Array.from({length:k},(_,i)=>useRec?R.court(rec[i]||'off'):m==='preset'?copy(start.courts[i]||start.courts.find(c=>c.mode!=='off')||R.court()):R.court(m));
   if(!cfg.courts.some(c=>c.mode!=='off'))throw Error('请增加场地数或选择新的玩法');
   return cfg
 }
 function batchSave(kind){
   let values=parseBatch($('#raw').value);
   if(kind==='batch'){
     if(!values.length)throw Error('请粘贴球员名单');
     checkPlayers(values,s.players.filter(p=>!p.hidden));
     edit(()=>{s.demo=false;selected='all';values.forEach(p=>R.add(s,p))},`已添加 ${values.length} 人`);return
   }
   if(hasRunning())throw Error('请先结束比赛，再新建活动');
   const count=values.length||+$('#newCount').value,k=+$('#newCourts').value,m=$('#newMode').value;
   const title=$('#newTitle').value.trim(),insert=$('#newInsert').checked;
   if(!title)throw Error('请输入活动名称');
   const cfg=readQuickCfg(count,k,m,$('#useRec')?.checked);
   if(kind==='save'){
     if(count<4||count>20)throw Error('请输入 4～20 人');
     home.custom={cfg,count,title,insert};home.raw=$('#raw').value;
     if(m!=='preset'||$('#useRec')?.checked)home.tid=m==='s'?'four':'free';
     close();save();render();return
   }
   if(!values.length)values=numbered(count,m==='preset'?getTpl(home.tid):null);
   beginSetup(values,cfg,title,{insert,settings:$('#advancedNext').checked})
 }
 function savePlayer(id){
   const p={name:$('#pname').value.trim(),sex:$('#psex').value,...formRating(),play:$('#pplay').value,insert:$('#pinsert').checked&&$('#pplay').value!=='d'};
   checkPlayers([p],s.players.filter(q=>q.id!==id&&!q.hidden));
   if(p.play==='s'&&R.fixed(s)[id])throw Error('这位球员有固定搭档，请先解除再改为只打单打');
   edit(()=>{s.demo=false;if(id)Object.assign(byId(s,id),p);else{selected='all';R.add(s,p)}},id?'已更新球员':'已加入活动')
 }
 function saveRule(){
   const a=+$('#ra').value,b=+$('#rb').value,t=$('#rule').value;
   if(a===b)throw Error('请选择两名不同的球员');
   const f=R.fixed(s);
   if(t==='fix'&&(f[a]&&f[a]!==b||f[b]&&f[b]!==a))throw Error('其中有人已有固定搭档，请先移除原限制');
   change(()=>s.rules[key(a,b)]=t,'',{replan:true,keepForm:true});rulesDialog()
 }
 function removePlayers(id=null){
   const list=R.roster(s),all=id===null;
   const leaving=list.filter(p=>all||p.id===id);
   if(!leaving.length)throw Error('名单中没有可移除的球员');
   const drop=new Set(leaving.map(p=>p.id)),busy=occupied(s);
   if(leaving.some(p=>busy.has(p.id)))throw Error(all?'请先结束正在进行的比赛':'请先结束该球员的比赛');
   const remaining=list.length-leaving.length;
   const lock=s.plan.find(r=>r.locked&&(remaining<4||r.games.flatMap(ids).some(i=>drop.has(i))));
   if(lock)throw Error(`第 ${lock.round} 轮已锁定，请先到「赛程」解锁，再调整名单`);
   const what=all?`清空「${esc(s.title)}」的 ${list.length} 人名单`:`移除「${esc(leaving[0].name)}」`;
   const next=remaining<4?`名单剩 ${remaining} 人，补到 4 人后可以继续排场。`:'';
   const plan=s.plan.length?(remaining<4?'未开始的预排会清除。':'未锁定的预排将重新计算。'):'';
   ask(all?'清空球员名单':'移除球员',`<div class="stack"><p>确定${what}？相关搭档限制会一并移除。</p>
     <p>已完成的比赛、比分和个人统计会保留。${plan}${next}</p></div>`,all?'清空名单':'移除',()=>edit(()=>{
     // Never reuse a historical player ID. The live roster and the score sheet
     // have different lifetimes, including partly finished multi-court rounds.
     const recorded=new Set(s.history.flatMap(ids));
     s.players=s.players.filter(p=>{
       if(!drop.has(p.id))return true;
       if(!p.games&&!recorded.has(p.id)&&!s.wave?.ids.includes(p.id))return false;
       if(p.status==='ready')R.hold(s,p,'gone');
       p.status='gone';p.hold=null;p.hidden=true;return true
     });
     if(s.wave?.bench)s.wave.bench=s.wave.bench.filter(i=>!drop.has(i));
     for(const k of Object.keys(s.rules))if(k.split('-').some(i=>drop.has(+i)))delete s.rules[k];
     if(!remaining)s.clock=null;
     selected='all'
   },all?'名单已清空，比赛记录已保留':'已移除球员'),true)
 }
 function cleanLibrary(kind,i){
   const current=kind==='delCurrent',all=kind==='clearArchive';
   const target=current?s:archive[i];
   if(current&&hasRunning())throw Error('请先结束比赛，再删除当前活动');
   if((current&&!hasActivity())||(all&&!archive.length)||(!all&&!target))throw Error('没有可删除的活动');
   const title=current?'删除当前活动':all?'清空历史活动':'删除历史活动';
   const detail=all?`全部 ${archive.length} 个历史活动`:`「${esc(target.title)}」（${date(target.created)}，已打 ${target.history.length} 场）`;
   const kept=current?'历史活动和模板会保留。'+(Rooms.hosting()?'当前共享房间也将关闭。':''):'当前活动和模板会保留。';
   const members=all?[]:R.roster(target);
   ask(title,`<div class="stack"><p>确定删除${detail}？名单、比分和统计会一起删除。</p>
     ${members.length?`<small class="wraptext">名单　${members.slice(0,5).map(p=>esc(p.name)).join('、')}${members.length>5?' 等 '+members.length+' 人':''}</small>`:''}
     <p>${kept}</p><small>删除后无法撤销。需要留存时，请先取消并在「我的活动」中备份全部资料。</small></div>`,all?'清空历史':'永久删除',()=>{
     // Commit the smaller library first. A failed write must never look like a deletion.
     const next=current?archive:all?[]:archive.filter(a=>a!==target);
     const landing=page==='home'?home:freshHome();
     if(!save(current?{current:null,preview:null,home:landing}:{archive:next})){
       head();throw Error('未删除。'+storageMsg)
     }
     archive=next;copyPayload=null;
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
   if(occupied(s).has(id))throw Error('球员正在比赛');
   const mins=+$('#personalMin')?.value||s.cfg.mins;
   if(how==='clock'&&(!Number.isInteger(mins)||mins<1||mins>120))throw Error('请输入 1～120 分钟');
   const go=()=>edit(()=>{
     if(!R.hold(s,p,how,Date.now(),mins))throw Error('请先开启一片场地')
     R.tick(s)
   },'球员状态已更新');
   if(how==='clear')return ask('确认提前恢复',`<p>确认 ${esc(p.name)} 已休息好，可以清除本次连打记录并重新上场？</p>`,'恢复候场',go);
   go()
 }
 function ensureCourts(cfg){
   validateActiveCourts(cfg,s.cfg,live(s));
   const locked=s.plan.some(x=>x.locked);
   if(cfg.mode!=='sync'&&locked)throw Error('预排中存在锁定轮次，请先解锁再切换比赛节奏');
   const closed=s.players.filter(p=>p.hold?.type==='skip'&&(!cfg.courts[p.hold.c]||cfg.courts[p.hold.c].mode==='off'));
   if(closed.length)throw Error(`${closed.map(p=>p.name).join('、')} 正按原场休一局，请先改成定时休息再关闭该场地`);
 }
 function setCourts(cfg,title){
   ensureCourts(cfg);
   page='live';window.scrollTo(0,0);
   edit(()=>{s.cfg=cfg;if(s.title!==title)s.demo=false;s.title=title},'设置已保存')
 }
 function updateCards(n,cfg=s.cfg){
   const old=$$('#editCourts [data-cform]');
   if(n<old.length)old.slice(n).forEach(el=>el.remove());
   for(let i=old.length;i<n;i++)$('#editCourts').insertAdjacentHTML('beforeend',courtForm(i,cfg.courts[i]||R.court()))
 }
 function recommend(){
   if(live(s).length)throw Error('比赛进行中，请稍后再调整场地');
   const n=+$('#numCourts').value,recs=proposedModes(people(s).length,n);
   const modes=Array.from({length:n},(_,i)=>recs[i]||'off');
   ask('推荐场地搭配',`<p>${people(s).length} 人，按可轮休的人数估算。建议采用以下搭配，保存设置后生效。</p><div class="stack mt">${modes.map((t,i)=>`<div class="spread line">${i+1} 号场${tag(cmodes[t])}</div>`).join('')}</div>`,'应用到表单',()=>{
     close();
     $('#main').dataset.dirty='yes';for(let i=0;i<n;i++){$('#cm'+i).value=modes[i];courtVisibility(i)}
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
   if(s.plan.slice(n).some(x=>x.locked))throw Error('缩短赛程会移除锁定轮次，请先解锁');
   const r=R.forecast(s,n,Date.now(),s.plan,++salt);
   if(r.error)throw Error(r.error);
   scheduleView='all';
   change(()=>s.plan=r.out,`已生成 ${n} 轮赛程`)
 }
 function editDraft(games,i){
   if(i<0&&s.plan.length)i=0;
   if(i>=0){
     if(s.plan[i]?.locked)throw Error('请先解锁轮次');
     const plan=copy(s.plan);
     plan[i].games=games;
     const r=R.forecast(s,plan.length,Date.now(),plan.map((x,j)=>({...x,locked:j<=i||x.locked})),0);
     if(r.error)throw Error(r.error);
     r.out.forEach((x,j)=>x.locked=plan[j].locked);
     change(()=>s.plan=r.out,'已调整赛程，后续未锁定轮次已重新计算');return
   }
   const why=R.validate(s,games,extra);if(why)throw Error(why);
   snapshot();draft=games;manual=true;changed=false;save();close();render();toast('本轮对阵已更新')
 }
 function manualSave(i,c){
   const single=$('#manualType').value==='s';
   const teams=['A','B'].map(x=>Array.from({length:single?1:2},(_,j)=>+$('#m'+x+j).value));
   editDraft(replaceLineup(i<0?draft:s.plan[i].games,c,teams),i)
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
   if(c!=null&&s.cfg.mode==='sync')throw Error('统一轮次请使用全部开始');
   const why=R.validate(s,games,extra);if(why)throw Error(why);
   launchDialog(games,()=>change(()=>{
     const error=R.begin(s,games,Date.now(),extra);if(error)throw Error(error)
   },`已开场 · ${games.length} 片场地`))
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
   snapshot();salt++;forceCourt=null;noInsert=false;extra=false;
   const prior=draft.map(g=>g.teams.map(t=>t.join()).join('|')).join('/');
   for(let i=0;i<4;i++){
     changed=true;refreshDraft();
     if(draft.map(g=>g.teams.map(t=>t.join()).join('|')).join('/')!==prior)break;
     salt++
   }
   for(const g of draft)if((salt+g.c)%2)g.teams.reverse();
   manual=true;save();render();toast('已按当前规则重新匹配')
 }
function act(a,b,d){
   if(a.startsWith('room'))return Rooms.act(a,b,d);
   if(a==='scheduleView'||a==='agendaJump')return agendaAction(a,b);
   if(Rooms.watching()&&!['close','point','resetScore'].includes(a))return;
   if(['finishNow','undoFinish','completeDraft'].includes(a))return agendaAction(a,b,d);
   const i=+b,c=+d;
   if(['shuffle','swap','swapSave','omit','insert','extra','editPlan','generate','retryPlan','lock','recommend'].includes(a)&&R.shortage(s))throw Error(R.needPlayers(s));
   if(a==='close'){close();return}
   if(a==='confirmed'){const fn=pending;return fn?.()}
   if(a==='nav')return hasActivity()?goPage(b):openHome();
   if(a==='help')return help();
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
   if(a==='addRule')return saveRule();
   if(a==='delRule'){change(()=>delete s.rules[b],'',{replan:true,keepForm:true});rulesDialog();return}
   if(a==='rename')return modal('修改活动名称',field('活动名称',txt('title2',s.title)),footer('saveTitle','保存'));
   if(a==='saveTitle'){
     const title=$('#title2').value.trim();if(!title)throw Error('活动名称不能为空');
     return change(()=>{s.demo=false;s.title=title},'活动名称已更新',{keep:true})
   }
   if(a==='mode'){
     if(live(s).length)throw Error('结束当前比赛后可以切换轮次模式');
     return modal('比赛节奏',`<div class="stack">${field('选择轮换方式',select('quickFlow',modes,s.cfg.mode))}
      <p>统一轮次可以整轮预排。各场独立按结束先后补位，切换后清除尚未开始的预排。</p>
      ${s.plan.some(x=>x.locked)?info('存在锁定轮次，切换前请先解锁。','att'):''}</div>`,footer('setFlow','确定'))
   }
   if(a==='setFlow')return setCourts({...s.cfg,mode:$('#quickFlow').value},s.title);
   if(a==='saveSettings')return setCourts(readCfg(),$('#title').value.trim());
   if(a==='copyCourt'){
     const first=readCourt(0);if(first.mode==='off')throw Error('请先开启 1 号场');
     if(live(s).length)throw Error('请等所有比赛结束后应用');
     $$('#editCourts .courtEdit').slice(1).forEach((el,k)=>el.outerHTML=courtForm(k+1,first));
     $('#main').dataset.dirty='yes';return toast('已复制 1 号场规则，请保存设置')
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
   if(a==='omit')return editDraft((i<0?draft:s.plan[i].games).filter(g=>g.c!==c),i);
   if(a==='decline'||a==='insert'||a==='extra'||a==='revertExtra'){
     if(s.wave)throw Error('统一轮次需先完成当前比赛');
     if(s.plan.length)throw Error('请在赛程页调整或清除预排后再使用实时排场');
     const update=()=>{
       const insert=a==='insert'&&!draft.find(g=>g.c===i)?.insert;
       if(insert&&!R.draw(s,Date.now(),{force:i}).some(g=>g.c===i&&g.insert))throw Error('没有两名愿意并能参加临时单打的球员，请调整项目或手动指定球员');
       snapshot();resetChoices();extra=a==='extra';forceCourt=insert?i:null;noInsert=a==='decline'||a==='insert'&&!insert;
       close();render();save()
     };
     if(a==='extra')return ask('预览放宽连打限制的方案','<p>本次可以调用达到上限的球员。请先确认球员体力允许。手动休息和项目限制仍然有效。</p>','查看方案',update);
     return update()
   }
   if(a==='shuffle'){close();return tryShuffle()}
   if(a==='startAll'||a==='start')return goStart(a==='startAll'?null:i);
   if(a==='score'||a==='end')return scoreDialog(s.running[i],a==='end'?'finish':'score');
   if(a==='hscore')return scoreDialog(s.history.find(x=>x.serial===i),'hist');
   if(a==='point'){
     const el=$('#score'+i);el.value=Math.min(999,Math.max(0,(+el.value||0)+c));
     const other=$('#score'+(1-i));if(!other.value)other.value=0;return
   }
   if(a==='resetScore'){$('#score0').value='';$('#score1').value='';return}
   if(['finishScore','saveScore','histSave'].includes(a)){
     const score=getScore();
     if(a==='finishScore')return change(()=>R.finish(s,i,Date.now(),score),'本场已结束');
     return change(()=>{(a==='histSave'?s.history.find(g=>g.serial===i):s.running[i]).score=score},'比分已更新',{keep:true})
   }
   if(a==='endAll'){
     const games=live(s);
     if(games.length===1)return scoreDialog(games[0],'finish');
     return ask('结束全部比赛',`<div class="stack">${games.map(g=>matchrow(g)).join('')}<p>保留已填比分，未填的比赛可在赛程页补录。</p></div>`,'结束并排下一场',()=>change(()=>{
       const now=Date.now();for(const g of games)R.finish(s,g.c,now)
     },'已结束，下一场建议已更新'))
   }
   if(a==='restAll')return startRest();
   if(a==='pauseAll'){
     const n=+$('#allMinutes').value;
     if(n<1||n>120||!Number.isInteger(n))throw Error('请输入 1～120 分钟的整数');
     return change(()=>{s.clock=Date.now()+n*MIN},'集体休息已开始')
   }
   if(a==='unpause')return change(()=>{s.clock=null;R.tick(s)},'已结束短休，未满足休息时长的球员保留连打次数');
   if(a==='big'){close();big=!big;render();scrollTo(0,0);return}
   if(a==='undo')return undo();
   if(a==='filter'||a==='statsTab'){
     if(a==='filter')selected=b;if(a==='statsTab')statsTab=b;
     render();return
   }
   if(a==='retryPlan')return generate(s.plan.length);
   if(a==='generate')return generate(+$('#planN').value);
   if(a==='lock')return change(()=>s.plan[i].locked=!s.plan[i].locked);
   if(a==='editPlan')return swapDialog(c,i);
   if(a==='dropPlan')return ask('清除预排赛程','<p>清除所有尚未开始的预排和锁定，恢复实时排场。比赛记录会保留。</p>','清除预排',()=>change(()=>s.plan=[]),true);
   if(a==='clear'){
     if(live(s).length)throw Error('请先结束比赛');
     return ask('清空比赛记录','<p>清除当前活动的全部对阵、比分和统计，保留球员与比赛设置。建议先导出备份。</p>','清空记录',()=>{
       const t=R.create(s.title,s.cfg);t.demo=s.demo;
       const remap={};
       s.players.filter(p=>!p.hidden).forEach(p=>{remap[p.id]=R.add(t,p).id});
       Object.entries(s.rules).forEach(([k,v])=>{let [x,y]=k.split('-');if(remap[x]&&remap[y])t.rules[key(remap[x],remap[y])]=v});
       if(Rooms.hosting())Rooms.stop();
       t.id=s.id;change(()=>s=t,'活动记录已清空');goPage('live')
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
   if(a==='picture')return picture(b);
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
