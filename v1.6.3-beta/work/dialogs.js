let pending=null;
 function toast(msg){
   clearTimeout(toastTimer);
   if(dlg.open){$('#formError').textContent=msg;return}
   $('#toast').textContent=msg;$('#toast').className='show';
   toastTimer=setTimeout(()=>$('#toast').className='',3400)
 }
 function close(){dlg.close();pending=null;genderFlow=null;dlg.innerHTML=''}
 function modal(title,body,footer='',wide=false){
   dlg.style.width=wide?'min(690px, 97vw)':'';
   dlg.innerHTML=`<div class="dialoghead"><h2 id="modalTitle">${esc(title)}</h2>${icon('close','关闭','close')}</div><div class="dialogbody">${body}</div><div id="formError" role="alert"></div>${footer?`<div class="dialogfoot">${footer}</div>`:''}`;
   if(!dlg.open){
     dlg.dataset.revision=Rooms.peer()?Friends.revision():'';
     if(Rooms.peer())dlg.dataset.settings=JSON.stringify([s.title,s.cfg,s.insertPolicy,s.jumpChoice]);
     dlg.showModal();
   }
   $('.dialogbody').scrollTop=0;
 }
 const cancel=()=>btn('close','取消');
 const footer=(a,t,k='check')=>cancel()+btn(a,t,k,'primary');
 function ask(t,body,ok,fn,danger=false,back="取消"){
   modal(t,body,btn("close",back)+btn('confirmed',ok,danger?'':'check',danger?'bad':'primary'));pending=fn
 }
 const listBtn=(a,iconId,title,sub)=>`<button data-act="${a}" class="listbtn">${ic(iconId)}<span class="grow"><b>${title}</b><small>${sub}</small></span>${ic('right')}</button>`;
 const field=(t,html)=>`<label>${t}${html}</label>`;
 const newName=()=>`${new Date().getMonth()+1}月${new Date().getDate()}日羽球局`;
 function checkPlayers(values,existing=[]){
   if(values.length+existing.length>R.MAX_PLAYERS)throw Error('每个活动最多 '+R.MAX_PLAYERS+' 名球员。请检查是否重复粘贴');
   let all=new Set(existing.map(p=>p.name));
   for(const p of values){
     if(!p.name||p.name.length>16)throw Error('每位球员需填写 1～16 个字符的昵称');
     if(all.has(p.name))throw Error(`“${p.name}”重复，请给同名球友加上区别`);
     all.add(p.name)
   }
 }
 function batchInput(){
   return `<label>粘贴名单<textarea id="raw" rows="4" maxlength="20000" placeholder="陈明 男 3.5&#10;小夏 女 2.5&#10;阿杰&#10;小柯"></textarea></label>${rosterGuide()}`
 }
 function newDialog(kind){
   if(kind==='batch'){modal('批量添加球员',`<div class="stack">${batchInput()}<div id="quickTip" class="minor muted"></div></div>`,footer('batchSave:batch','添加到名单'));return}
   const t=getTpl(home.tid);
   let entered=0;
   try{entered=parseBatch(home.raw).length}catch{}
   const cfg=configFor(t,entered);
   const n=home.custom?.count||t.count,fromHome=page==='home',choose=t.id!=='free'||!!home.custom;
   modal('自定义活动',`<div class="stack">
    ${field('活动名称',txt('newTitle',home.custom?.title||newName()))}
    <div class="two newGroup">${field('人数',select('newCount',numbers(R.MAX_PLAYERS-3,4,' 人'),n))}${field('场地',select('newCourts',numbers(6,1,' 片'),cfg.courts.length))}
    ${field('玩法',select('newMode',{...(choose?{preset:home.custom?'已选玩法':t.label}:{}),d:'自由双打',s:'自由单打',a:'单双自动'},choose?'preset':'d'))}
    ${field('比赛节奏',select('newFlow',rhythms,flowKey(cfg)))}</div>
    <div id="quickGoals"></div>
    ${batchInput()}
    <small>留空将按人数生成球友编号，填写名单时人数自动更新。</small>
    <div id="quickTip"></div>
    ${check('newInsert','默认接受临时单打（可逐人修改）',home.custom?.insert!==false)}
    ${check('advancedNext','创建后先逐场设置规则和偏好',false)}</div>`,
    (fromHome?btn('saveQuick','只保存设置'):cancel())+btn('batchSave:new','创建并预览','play','primary'));
   if(fromHome)$('#raw').value=home.raw;
   quickTip()
 }
 function proposedModes(n,num){
   if(n===4&&num===1)return ['d'];
   if(n===5&&num===1||n===10&&num===2)return Array(num).fill('d');
   const max=Math.floor(n*3/4);
   let best=[],score=-Infinity;
   for(let d=0;d<=num;d++)for(let a=0;a+d<=num;a++){
     const slots=4*d+2*a;
     if(!slots||slots>max||4*d+3*a>n)continue;
     const fit=(d+a)*100+slots*2-((slots*3>n*2)?2:0);
     if(fit>score){score=fit;best=Array(d).fill('d').concat(Array(a).fill('s'))}
   }
   return best.length?best:['s']
 }
 function quickTip(){
   if(!$('#quickTip'))return;
   try{
     const vals=parseBatch($('#raw').value);
     if(!$('#newMode')){$('#quickTip').textContent=`本次识别 ${vals.length} 人`;return}
     const n=vals.length||+$('#newCount').value,k=+$('#newCourts').value,m=$('#newMode').value;
     $('#newCount').disabled=!!vals.length;
     if(vals.length&&n>=4&&n<=R.MAX_PLAYERS)$('#newCount').value=n;
     if(n<4||n>R.MAX_PLAYERS)throw Error('请输入 4～40 人的完整名单');
     const rec=proposedModes(n,k),d=rec.filter(x=>x==='d').length;
     const cfg=readQuickCfg(n,k,m,false),fake=R.create('预览',cfg);
     $('#quickGoals').innerHTML=RulesUI.quick(cfg,configFor(getTpl(home.tid),0).pref,'newPref');
     $('#newInsert').closest('label').classList.toggle('hide',Match.config(cfg).singles);
     (vals.length?vals:numbered(n)).forEach(p=>R.add(fake,p));
     const message=R.loadAdvice(fake);
     $('#quickTip').innerHTML=message?info(esc(message)+check('useRec',`改用 ${d} 片双打、${rec.length-d} 片单打${k>rec.length?'，其余暂关':''}`,false),'att'):`<small>${n} 人 · ${k} 片场　${esc(cfg.courts.map(cname).join(' / '))}</small>`;
   }catch(e){$('#quickTip').textContent=e.message}
 }
 function editPlayer(id,signup=false){
   const p=byId(s,id)||{id:0,name:'',sex:'U',skill:0,play:'a',insert:true};
   const busy=occupied(s).has(p.id);
   const needsGrade=Match.config(s.cfg).required;
   modal(signup?'报名参赛':id?'编辑球员':'添加球员',`<div class="stack">${field('姓名或昵称',txt('pname',p.name,16,'例如 小林'))}
    <div class="two">${field('性别',select('psex',sexNames,p.sex))}${field('参与意愿',select('pplay',playNames,p.play))}</div>
    ${signup?'<small>球友可查看本次报名资料并共同管理。'+(needsGrade?'本局需填写等级。':'等级选填。')+(needsSex(s.cfg)?'该玩法有性别要求。':'')+'</small><details class="guide" '+(needsGrade?'open':'')+'><summary>评级与临时单打意愿</summary>':''}
    ${ratingFields(p)}
    ${check('pinsert','接受临时插入单打',p.insert,p.play==='d'?'disabled':'')}
    ${signup?'</details>':''}
    ${busy?info('修改性别后排名会重新分组，已开赛的对阵保持不变。'):''}
    ${id&&!busy?`<div>${btn('deleteP:'+p.id,'移除球员','bin','small bad')}</div>`:''}</div>`,signup?footer('roomSignupSave','确认报名','check'):footer('saveP:'+p.id,id?'保存修改':'加入活动'));
   showRating();if(!id)$('#pname').focus()
 }
 function person(id){
   const p=byId(s,id),q=getStatus(p),busy=occupied(s).has(id);
   const actions=busy?listBtn('status:'+id+':'+(p.restNext?'stay':'restNext'),'cup',p.restNext?'取消下场休息':'打完休息一局',p.restNext?'已预约本场结束后休息一局':'本场照常打完，下一局不排你'):
   p.status!=='ready'?listBtn('status:'+id+':resume','play',p.status==='away'?'回到候场':'重新加入','按在场球员的进度参与后续轮换'):
   `<div>${q.type==='rest'?listBtn('status:'+id+':clear','play','提前结束休息','确认已恢复体力，解除本次连打保护'):''}
   <div class="spread" style="padding:9px 10px"><label>休息分钟<input type="number" id="personalMin" min="1" max="120" value="${s.cfg.mins}" style="max-width:110px"></label>${btn('status:'+id+':clock',p.hold?'重新计时':'定时休息','cup','faint')}</div>
   ${listBtn('status:'+id+':skip','timer','休息一局',`等 ${courtIds(s).includes(p.last)?p.last+1:courtIds(s)[0]+1} 号场接下来的完整一局结束`)}
   ${listBtn('status:'+id+':queue','players','进入候场','不清零连打次数，到达上限仍需轮休')}
   ${listBtn('status:'+id+':away','pause','暂时离开','暂不参与排场，保留个人记录')}
   ${listBtn('status:'+id+':gone','flag','提前退场','本次不再安排，保留历史比赛')}</div>`;
   modal(p.name,`<div class="stack"><div class="row">${avatar(p)}<div class="grow"><b>${playNames[p.play]}</b><br><small>${sexNames[p.sex]} · ${esc(ratingLabel(p,true))}</small></div>${tag(q.label,q.cl)}</div>
   <div class="two">${metric('已打场次',p.games)}${metric('连续上场',p.streak)}</div>${actions}
   ${Friends.identifyButton(p)}
   ${busy?'':link('deleteP:'+id,Friends.mine(p)?'取消我的报名':'移除球员','bin','subtleDelete')}</div>`,btn('edit:'+id,'编辑信息','edit')+btn('close','完成','','primary'))
   dlg.dataset.attendance=attendance(p);
 }
 function rulesDialog(){
   const list=s.players.filter(p=>p.status!=='gone'&&p.play!=='s');
   modal('搭档限制',`<div class="stack">
   <p>固定搭档只能一起组队，禁止搭档不能组队，优先搭档在公平轮转的基础上优先考虑。只影响双打。</p>
   ${list.length>=2?`<div class="two">${field('球员一',select('ra',pNameList(list),list[0].id))}${field('球员二',select('rb',pNameList(list),list[1].id))}</div>
   ${field('关系',select('rule',rNames,'wish'))}${btn('addRule','添加或更新限制','add','faint')}`:info('至少需要两名愿意打双打的球员。')}
   ${Object.entries(s.rules).map(([k,v])=>`<div class="spread line"><div class="grow wraptext">${esc(k.split('-').map(id=>name(id)).join(' / '))}</div>${tag(rNames[v])}${icon('delRule:'+k,'移除限制','bin')}</div>`).join('')||'<small>当前没有特殊搭档限制</small>'}</div>`,btn('close','完成','check','primary'))
 }
function swapDialog(c,i=-1){
   let games=i<0?draft:s.plan[i].games;
   const game=games.find(x=>x.c===c),co=s.cfg.courts[c];
   if(i<0&&s.plan[0]?.locked)return toast('本轮已锁定，请先在赛程页解锁');
   if(!co||co.mode==='off')throw Error('原场地已关闭，请先恢复场地或调整赛程');
   const single=game?game.teams[0].length===1:co.mode==='s';
   const curr=game?ids(game):[];
   const list=Object.fromEntries(people(s).map(p=>[p.id,p.name+(i<0&&occupied(s).has(p.id)?'（比赛中）':i<0&&R.blocked(s,p,extra)?'（休息中）':games.some(g=>g.c!==c&&ids(g).includes(p.id))?'（其他场）':'')]));
   const pick=(side,j,idx)=>`<label id="f${side}${j}">${side} 队球员 ${j+1}${select('m'+side+j,{'':'选择球员',...list},curr[idx]||'')}</label>`;
   modal((i>=0?'第 '+s.plan[i].round+' 轮 · ':'')+(c+1)+' 号场调整对阵',`<div class="stack">
   ${field('项目',select('manualType',co.mode==='s'?{s:'单打'}:{d:'双打',s:co.mode==='d'?'临时插入单打':'单打'},single?'s':'d'))}
   <div class="two"><div class="stack">${pick('A',0,0)}${pick('A',1,single?8:1)}</div><div class="stack">${pick('B',0,single?1:2)}${pick('B',1,single?9:3)}</div></div>
   <small>可直接调换两人位置。跨场换人时，会把被替换的球员补到对方场地，保存时检查所有对阵。</small>
   ${game&&games.length>1?btn(`omit:${i}:${c}`,'本轮暂时空出该场','minus','small'):''}</div>`,footer(`swapSave:${i}:${c}`,'保存对阵'));
   toggleMatch()
 }
 function toggleMatch(){
   for(const t of ['A','B'])$('#f'+t+'1').classList.toggle('hide',$('#manualType').value==='s')
 }
 function scoreFields(labels,score){
   const part=i=>`<div class="stack center"><div class="bold wraptext"><span class="sideName">${i?"B":"A"}</span> ${esc(labels[i])}</div><input aria-label="${i?'B':'A'} 队得分" id="score${i}" type="number" inputmode="numeric" min="0" max="999" placeholder="—" value="${score?.[i]??''}"><div class="row">${btn('point:'+i+':-1','−')}${btn('point:'+i+':1','＋','','faint')}</div></div>`;
   const win=i=>btn('winner:'+i,(i?'B':'A')+' 队胜','','winnerChoice','aria-pressed="'+(score?.winner===i)+'"');
   return `<div class="two scoreEntry">${part(0)}${part(1)}</div>
    <div class="resultChoice" role="group" aria-label="仅记胜负"><small>仅记胜负</small>${win(0)}${win(1)}</div>`
 }
 function chooseWinner(i=-1){
   for(const button of $$('.winnerChoice')){
     const selected=button.dataset.act==='winner:'+i&&button.getAttribute('aria-pressed')!=='true';
     button.setAttribute('aria-pressed',String(selected))
   }
   if(i>=0){$('#score0').value='';$('#score1').value=''}
 }
 function scoreDialog(g,mode){
   const editing=mode==='hist',ending=mode==='finish';
   modal((g.c+1)+' 号场 · '+(ending?'结束本场':'比赛比分'),`<div class="stack">
   ${scoreFields(g.teams.map(t=>team(t)),g.score)}<p>填比分或只选胜方，全部留空可跳过。完赛后计入统计。</p>
   ${editing?timeField(g):''}${link('resetScore','清除比分','undo')}${!editing&&s.cfg.mode==='free'?info('本场结束后重新排人，其他场地继续比赛。'):''}</div>`,
   cancel()+(!ending&&!editing?btn('finishScore:'+g.c,'保存并结束','check','faint'):'')+btn(editing?'histSave:'+g.serial:ending?'finishScore:'+g.c:'saveScore:'+g.c,ending?'确认结束':'保存比分',ending?'check':'save','primary'))
   dlg.dataset.scoreTarget=JSON.stringify(scoreTarget(g,editing));
 }
 function getScore(){
   const winner=$('.winnerChoice[aria-pressed="true"]');
   if(winner)return {winner:Number(winner.dataset.act.split(':')[1])};
   const sv=[$('#score0'),$('#score1')];
   if(sv.every(e=>!e.value&&!e.validity.badInput))return null;
   if(sv.some(e=>!e.value||!e.checkValidity()||!Number.isInteger(+e.value)))throw Error('两队请都填写 0～999 的整数，或全部留空');
   return sv.map(e=>+e.value)
 }
 function launchDialog(games,go){
   const bench=benchNames(games.concat(live(s)));
   const inserted=games.some(x=>x.insert)&&s.insertPolicy!=='auto';
   const x=R.profile(s);
   const rematch=x.rated&&games.some(g=>Match.banned(x,Match.sig(g.teams),ids(g)));
   if(!extra&&!inserted&&!rematch)return go();
   if(inserted&&!extra&&!rematch)return insertDialog(games,go);
   const notes=[];
   if(rematch)notes.push('上次分差超过 35%。当前对阵受限或已指定，可返回调整后再开场。');
   if(extra)notes.push('只对本次开场放宽自动连打限制，球员主动申请的休息仍然有效。');
   if(inserted)notes.push('下局恢复原场地设置。只有接受临时单打的球员会被安排。');
   ask(rematch?'确认再次对阵':extra?'确认放宽连打上限':'确认本次插入单打',
   `<div class="stack">${info(notes.join(''),'att')}
   ${games.map(g=>matchrow(g)).join('')}<p>本次轮休　${bench.map(esc).join('、')||'无'}</p></div>`,'确认开场',()=>go('once'))
 }
 function courtMenu(c){
   const active=s.running[c],free=!active&&!s.wave&&!s.clock&&!R.shortage(s);
   const g=draft.find(x=>x.c===c);
   modal((c+1)+' 号场 · '+cname(s.cfg.courts[c]),
   `<div>${active?listBtn('score:'+c,'score','记录比分','可按分记录，也可只选胜方')+listBtn('end:'+c,'end','结束本场','结算时长并更新轮休情况'):''}
   ${free?listBtn('swap:'+c,'swap','手动排场','指定两队球员或插入单打'):''}
   ${free&&s.cfg.courts[c].mode==='d'&&!s.plan.length?listBtn('insert:'+c,'user',g?.insert?'改回双打':'临时插入单打','仅影响本次对阵，开场时确认'):''}
   ${!active?listBtn('court:'+c,'settings','场地设置','修改项目、组合或临时关闭场地'):''}
   ${listBtn('preview:'+c,'schedule','预览下一场','按预计结束时间安排，开场前会再次检查')}</div>`)
 }
 function liveMore(){
   const courts=courtIds(s),c=courts[0],only=courts.length===1,free=!live(s).length&&!R.shortage(s);
   const insert=only&&free&&!s.clock&&s.cfg.courts[c].mode==='d'&&!s.plan.length;
   const g=draft.find(x=>x.c===c);
   modal('现场操作',`<div class="toolset">
     ${listBtn('big','board','大字展示','放大球员与场地，适合投屏')}
     ${listBtn('exportMenu','share','导出与分享','对阵图片、赛程表和数据备份')}
     ${free&&!s.clock?listBtn('restAll','cup','集体短休','按分钟休息，到时自动恢复'):''}
     ${insert?listBtn('insert:'+c,'user',g?.insert?'改回双打':'临时插入单打','仅本次更换，开场前确认'):''}
     ${only&&free?listBtn('court:'+c,'live','场地设置','调整项目与允许的组合'):''}
     ${listBtn('saveTpl','star','存为模板','保留这套规则，可选记住球员')}
    ${!hasRunning()?listBtn('home','add','新建活动','返回名单首页，保留当前记录'):''}
    ${!Rooms.peer()&&!hasRunning()?listBtn('reuseActivity','repeat','沿用名单和规则重新开局','保留原活动，重新计分'):''}
    ${Rooms.peer()?'':listBtn('endActivity','end','结束活动','停止排场，保存最终排名和统计')}
    </div>`)
 }
 function library(){
   const current=hasActivity();
   modal('我的活动',`<div class="stack">
   ${current?`<div class="line currentItem"><div class="spread"><b class="wraptext">${esc(s.title)}</b>${tag(s.endedAt?'已结束':'当前活动')}</div>
     <div class="spread"><small>${date(s.created)} · ${R.roster(s).length} 人 · 已打 ${s.history.length} 场</small>${hasRunning()?tag('比赛中'):link('delCurrent','删除当前','bin','subtleDelete')}</div>
     <div class="actions mt">${page==='home'?btn('nav:live',s.endedAt?'查看结算':'继续活动','play','small primary'):''}${btn('backup','备份当前','export','small')}${link('textBackup','文本备份')}${Rooms.shortcut(s)}</div></div>`:''}
   <div class="actions">${!hasRunning()?btn('home','新建活动','add','primary small'):''}${btn('import','导入备份','import','small')}${link('textImport','粘贴备份')}</div>
   <div><div class="spread mb"><h3>历史活动 · ${archive.length}</h3>${archive.length?link('clearArchive','清空历史','bin','subtleDelete'):''}</div>
   ${archive.map((a,i)=>`<div class="spread line archivedItem"><div class="grow"><b class="wraptext">${esc(a.title)}</b><br><small>${date(a.created)} · ${a.endedAt?'已结束 · ':''}${R.roster(a).length} 人 · 已打 ${a.history.length} 场</small>${Rooms.shortcut(a)}</div>${btn('openArchive:'+i,'打开','','small')}${btn('delArchive:'+i,'删除','','small bad','aria-label="删除历史活动 '+esc(a.title)+'"')}</div>`).join('')||'<small>暂无历史活动。新建活动后，上一场会出现在这里。</small>'}</div>
        ${current||archive.length||templates.length?`<details class="guide"><summary>换设备 · 备份全部资料</summary><div><p>${Number(current)+archive.length} 个活动和 ${templates.length} 个自存模板。包括名单、设置和已记录的比分，不含首页未提交的名单。</p>
      <div class="actions mt">${btn('collection','全部备份','export','primary small')}${link('collection:text','文本备份')}</div>
      <small>在新浏览器里点「导入备份」或「粘贴备份」即可恢复。备份含个人信息，请妥善保管。</small></div></details>`:''}
${info('资料仅保存在此浏览器。换设备、浏览器或文件位置前，请先备份。')}</div>`)
 }
 function offlineCopy(){
   if(location.protocol==='file:')return '';
   return `<a class="btn primary" id="offlineCopy" href="${esc(location.pathname)}" download="BRT-v1.6.3-beta.html">${ic('export')}下载离线版</a>`
 }
 function wechatHelp(){
   modal('微信进房与协作',`<div class="stack">
     <h3>收到邀请</h3><p>点微信群里的邀请链接，或在首页选「加入房间」，粘贴房间码。微信若限制打开，可复制完整链接到手机浏览器。</p>
     <h3>球友共管</h3><p>在首页点「创建房间」，可以先不填名单。邀请发到群里，大家进房点「我要报名」。名单已有自己时，点昵称选「这是我」。点「我的状态」可选候场、定时休息，正在比赛时可选「打完休息一局」。满 4 人且组合合规后，任何人都能排赛、开场和记分。</p>
     <h3>主办方管理</h3><p>填好名单再建房，或在「现场 → 共享房间」选择此模式。进房默认只读。房主可点「一键开放协作」，也可只允许记分。点「收回权限」立即恢复只读。</p>
     <p>两种模式都能跨网使用，只有创建者能结束共享。共管时所有持邀请者都能查看本场评级、管理球员和比赛，请只发给信任的人。</p>
     <p>比赛时请把房主页面留在前台。手机锁屏或微信切到后台可能暂停同步，回到页面后会重新连接。</p>
     <a href="${Rooms.site}" class="btn faint">在线完整版</a>
     ${offlineCopy()}
   </div>`,btn('close','知道了','','primary'))
 }
 function help(){
   modal('使用帮助',`<div class="stack">
    ${offlineCopy()}
    ${listBtn('wechat','share','微信里怎么进房？','共享赛程、球友权限和离线版')}
    <h3>快速开始</h3><p>粘贴 4～40 人的名单，选玩法，再点「生成对阵」。可导入 TXT、CSV 名单或旧版 JSON 备份。点左上角标志回到首页。</p>
    <h3>体验智能匹配</h3><p>首页「六人试排」可直接体验九轮轮转。满 4 人后可在首页选匹配方式，更多选项在「设置 → 更多匹配方式」。选「先轮换，再参考战绩」会忽略自评，先随机轮搭。可填比分、仅选胜方或直接结束。完赛赛果只调整尚未锁定的对阵。单场单打默认全循环，无需等级，可以一次排完剩余交手。</p>
   <h3>分组排名和结算</h3><p>「统计 → 实时排名」按性别分组，未设置性别的球友单列。每组先比胜场，再比净胜分，两项都相同，先看总场次，场次多者在前。场次也相同，累计上场时间长者在前。只统计已完赛的比赛，点名字可看胜负详情。</p>
    <p>在「赛程 → 结束活动」或「现场 → 更多 → 结束活动」保存结算。创建者可在结算页恢复活动。结束后房间只读，结束共享需另行操作。</p>
   <h3>匹配权重</h3><p>点「更多匹配方式 → 自定义匹配」里的数字，填入 0～100 的整数，四项合计 100%。手填只改当前项，拖动滑块会在合计满 100% 时自动分配其余三项。</p>
   <p>想让朋友们均匀换搭档、换对手，选「均匀轮换」。想像抽签一样分队，选「公平抽签」，它仍照顾上场和轮休，但可能反复遇到同一对手。单打「每人交手一遍」让符合条件的每两人先交手一次，例如 6 人不限性别共 15 场。</p>
   <h3>赛果影响怎么选</h3><p>只调整本次活动的个人参考水平，不改自评和排名规则。关闭个人调整时仍会避开刚打出大分差的原对阵。25%、50%、75%、100% 分别采用完整调整量的四分之一、一半、四分之三和全部，和上方四项权重分开计算。</p>
   <p>跟随匹配方式时，等级填齐时，两队实力均衡用 50%，同水平优先（按评级分场）用 75%，按战绩调整分组用 100%。「先轮换，再参考战绩」不看自评，跟随本次有效成绩逐渐调整。自定义可在下拉框下方看当前强度。</p>
   <h3>了解结果</h3><p>在「统计 → 匹配分析」查看新旧算法试排及本次表现。仅记胜负也会参考，只有完整比分才评估分差。实力模式下，分差超过胜方得分的 35% 时，有替代方案就换对阵。手动或锁定的对阵会保留。</p>
   <h3>找对阵与完赛</h3><p>「赛程」可切换当前和全部对阵。进行中点「标记完赛」即可结算。忘记开场可补记完赛，不计时长。点「已完赛」可跳到历史补分，点「当前」返回正在打的轮次。</p>
    <h3>下次照着打</h3><p>「设置 → 右上角菜单 → 存为模板」保存场地、轮转规则和偏好。勾选记住名单后，回到首页点「一键复用」即可开新局。</p>
    <h3>轮转和休息</h3><p>统一轮次等全部场地结束后换人，各场独立则结束一场补一场。点人名可申请休息、暂离或退场。正在比赛时，点「打完休息一局」即可跳过原场的下一局。在「设置 → 时长与休息」可选最多连打 1～4 场，默认 3 场。候场保留连打次数，真正轮空或休满时间后清零。临时改单打需开场时确认。</p>
    <h3>朋友局选哪种匹配</h3><p>水平接近用「均匀轮换」，尽量换搭档、换对手，次数也尽量均匀。水平差大用「两队实力均衡」。多片场希望优先和同水平球友打，可选「同水平优先（按评级分场）」。想免评级开局并按赛果调整，用「先轮换，再参考战绩」。</p>
    <h3>匹配和评级</h3><p>先满足资格和休息要求，再优先安排打得少、等得久的球友。中羽支持 1～10 级和一位小数。闪动选 L0.5～L7、L8 或 L9，运动员按称号录入。两队实力均衡和按战绩调整分组可选填。仅同水平优先（按评级分场）及含实力权重的自定义需要补齐等级，混用不同体系时可另填本局参考分。</p>
    ${flashHelp()}
    <h3>整理名单</h3><p>在「球员」点名字或铅笔可移除一人。页面底部可清空名单，已结束的比赛和统计会保留。满 4 人后可继续排场。误删可立即点「撤销移除」。</p>
    <h3>记录与备份</h3><p>在「球员」或「赛程」点「导出与分享」，可保存球员统计表或活动备份。想保留名单和规则、清除全部对阵和成绩，选「赛程 → 清空比赛记录」，也可从「设置 → 活动管理」进入。要删除活动或清空历史，请先在「我的活动」备份全部资料。</p>
    <small>羽毛球多人转排场工具　v1.6.3-beta · 独立存档与房间</small></div>`,btn('close','知道了','check','primary'))
 }
