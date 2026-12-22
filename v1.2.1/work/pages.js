const pNameList=(p=s.players)=>Object.fromEntries(p.map(x=>[x.id,x.name]));
 const rNames={fix:'固定搭档',ban:'禁止搭档',wish:'优先搭档'};
 const pageHead=(t,d,actions='')=>`<div class="spread pageHead"><div><h1>${t}</h1><p>${d}</p></div><div class="actions">${actions}</div></div>`;
 const selectRow=(items,active,act)=>`<div class="selectrow">${Object.entries(items).map(([k,v])=>`<button data-act="${act}:${k}" class="${k===active?'on':''}">${v}</button>`).join('')}</div>`;
 const metric=(label,value)=>`<div class="metric"><strong>${value}</strong><small>${label}</small></div>`;
 function playersPage(){
   const list=R.roster(s),n=list.length;
   const previous=undoLog[undoLog.length-1];
   const restore=previous&&R.roster(previous.state).length>n?link('undo','撤销移除','undo'):'';
   const manage=`<div class="rosterTools">${restore}${n&&!hasRunning()?link('clearRoster','清空名单','bin','subtleDelete'):''}</div>`;
   if(!n)return pageHead('球员管理','当前名单 · 0 人',restore)+rosterPrompt();
   const arr=list.filter(p=>selected==='all'||selected==='ready'&&p.status==='ready'||selected==='rest'&&getStatus(p).type==='rest'||selected==='away'&&p.status!=='ready');
   return pageHead('球员管理',`共 ${n} 人 · ${list.filter(p=>p.sex==='M').length} 男 · ${list.filter(p=>p.sex==='F').length} 女 · ${list.filter(p=>p.sex==='U').length} 人未设置性别`,
     (n>1?btn('rules','搭档限制','players'):'')+btn('batch','批量添加','import')+btn('add','添加球员','add','primary'))+
     `<div class="stack">${n<4?info('还需 '+(4-n)+' 人，补到 4 人后可以继续排场。'):''}
     ${selectRow({all:'全部球员',ready:'在场',rest:'休息中',away:'暂离 / 退场'},selected,'filter')}
     ${Object.keys(s.rules).length?info(Object.entries(s.rules).map(([k,v])=>esc(k.split('-').map(i=>name(i)).join('、'))+' · '+rNames[v]).join('　')):''}
     ${ratingInfo()}
     <div class="roster">${arr.map(p=>{
       const q=getStatus(p);
       return `<section class="panel person"><button class="row playerInfo" data-act="person:${p.id}">${avatar(p)}<div class="grow"><h3 class="ell">${esc(p.name)}</h3><small>${p.sex==='U'?'性别未设':sexNames[p.sex]} · ${esc(ratingLabel(p,true))} · ${playNames[p.play]}</small></div>${tag(q.label,q.cl)}</button>
       <div class="spread minor muted"><span>已打 <b>${p.games}</b> 场</span><span>连打 <b>${p.streak}</b> 场</span>${s.cfg.mode==='sync'?`<span>轮空 <b>${p.skips||0}</b> 次</span>`:''}<span>累计 ${duration(p.ms,false)}</span></div>
       ${icon('edit:'+p.id,'编辑'+p.name,'edit')}</section>`
     }).join('')||'<div class="panel center muted">暂无符合条件的球员</div>'}</div>${manage}</div>`
 }
 function courtForm(i,c){
   const k=c.d.slice().sort().join(',');
   const pre=comboNames[k]?k:'custom';
   return `<div class="courtEdit stack" data-cform="${i}">
    <div class="spread"><h3 class="row">${ic('live')}${i+1} 号场</h3><div style="width:55%">${select('cm'+i,cmodes,c.mode,`data-cmode="${i}" aria-label="${i+1} 号场比赛模式"`)}</div></div>
    <div id="dwrap${i}" class="stack ${c.mode==='s'||c.mode==='off'?'hide':''}">
      <label>双打组合${select('preset'+i,comboNames,pre,`data-preset="${i}"`)}</label>
      <details id="custom${i}" ${pre==='custom'?'open':''}><summary>自定义对阵组合</summary><div class="two" id="dk${i}">${Object.entries(doubles).map(([k,t])=>check('dc'+i+k,t,c.d.includes('*')||c.d.includes(k),`data-dcheck="${i}"`)).join('')}</div>
      <div class="sm muted" style="padding-top:0">自由双打允许性别未填写。勾选自定义组合时，性别需完整。</div></details>
    </div>
    <label id="swrap${i}" class="${c.mode==='off'?'hide':''}"><span id="slabel${i}">${c.mode==='d'?'临时单打限制':'单打组合'}</span>${select('sc'+i,singles,c.s)}</label>
    </div>`
 }
 function readCourt(i){
   const mode=$('#cm'+i).value,preset=$('#preset'+i).value;
   const d=preset==='*'?['*']:Object.keys(doubles).filter(k=>$('#dc'+i+k).checked);
   if((mode==='a'||mode==='d')&&!d.length)throw Error(`${i+1} 号场至少选择一种双打组合`);
   return {mode,d:d.length?d:['*'],s:$('#sc'+i).value}
 }
 function settingsPage(){
   const c=s.cfg,active=live(s).length>0;
   return pageHead('活动设置','修改只影响之后的安排，已完成的比赛会保留。',btn('templates:settings','套用模板','grid','small')+btn('saveTpl','存为模板','star','small')+btn('saveSettings','保存设置','save','primary small'))+
    `<div class="subgrid"><section class="panel stack">
    <h3 class="sectionTitle">${ic('settings')}轮转规则</h3>
    <label>活动名称${txt('title',s.title)}</label>
    <div class="two"><label>比赛节奏${select('flow',modes,c.mode,active?'disabled':'')}</label><label>公平依据${select('fair',fairNames,c.fair)}</label></div>
    <div class="two"><label>匹配偏好${select('pref',prefs,c.pref)}</label><label>预计每场时长（分钟）<input type="number" min="1" max="180" value="${c.duration}" id="est"></label></div>
    <details class="advanced"><summary>调整匹配权重与休息</summary><div class="stack"><label id="weightBox" class="${c.pref==='random'?'hide':''}">匹配权重<input id="weight" type="range" min="0" max="100" value="${c.balance}"><span class="spread"><small id="socialW">多换搭档 ${100-c.balance}%</small><small id="skillW">实力均衡 ${c.balance}%</small></span></label>
    <h3 class="sectionTitle pt split">${ic('cup')}连打与休息</h3>
    <div class="two"><label>最多连打${select('max',numbers(8,1,' 场'),c.max)}</label><label>达到上限后${select('rest',rests,c.rest)}</label></div>
    <label>定时休息（分钟）<input id="mins" type="number" min="1" max="120" value="${c.mins}"></label>
    ${info('默认为连打 2 场后优先休息。进入候场不会清零连打次数，须实际轮空或休满设定时间。休一局按原场下一局结束计算。')}
    </div></details>${ratingInfo()}
    <div class="actions">${link('rules','搭档限制','players')}</div>
    <details><summary>活动管理</summary><div class="actions">${btn('home','新建活动','add','small')}${btn('backup','导出备份','export','small')}${btn('help','使用说明','help','small')}</div>
    <div class="actions pt split">${btn('library','我的活动','folder','small')}${btn('clear','清空比赛记录','bin','bad small')}</div></details>
    </section>
    <section class="panel stack">
    <div class="spread"><h3 class="sectionTitle">${ic('live')}场地安排</h3><div style="width:42%">${select('numCourts',numbers(6,1,' 片场地'),c.courts.length,active?'disabled aria-label="场地数量"':'aria-label="场地数量"')}</div></div>
    ${active?info('比赛进行中。请先结束本场再修改该场规则，所有场地结束后可切换比赛节奏和场地数量。','att'):''}
    <div class="spread wrap" id="courtExtras">${link('copyCourt','把 1 号场规则应用到全部','repeat')}${R.shortage(s)?'':link('recommend','推荐场地搭配','bolt')}</div>
    <div class="stack" id="editCourts">${c.courts.map((x,i)=>courtForm(i,x)).join('')}</div>
    ${btn('saveSettings','保存并返回现场','check','primary mobileSave')}</section></div>`
 }
 function readCfg(){
   const cfg=copy(s.cfg);
   cfg.courts=Array.from({length:+$('#numCourts').value},(_,i)=>readCourt(i));
   if(cfg.courts.every(c=>c.mode==='off'))throw Error('请至少开启一片场地');
   if(!$('#title').value.trim())throw Error('请输入活动名称');
   cfg.mode=$('#flow').value;cfg.fair=$('#fair').value;cfg.pref=$('#pref').value;
   cfg.max=+$('#max').value;cfg.balance=+$('#weight').value;cfg.rest=$('#rest').value;
   cfg.mins=+$('#mins').value;cfg.duration=+$('#est').value;
   if(!Number.isInteger(cfg.duration)||cfg.duration<1||cfg.duration>180)throw Error('每场时长请输入 1～180 之间的整数');
   if(!Number.isInteger(cfg.mins)||cfg.mins<1||cfg.mins>120)throw Error('休息时间请输入 1～120 之间的整数');
   for(const g of live(s)){
     const old=s.cfg.courts[g.c],next=cfg.courts[g.c];
     if(!next||next.mode!==old.mode||next.d.slice().sort().join()!==old.d.slice().sort().join()||next.s!==old.s)
       throw Error(`${g.c+1} 号场还在比赛，请先结束本场`);
   }
   return cfg
 }
 function matchrow(g,op=''){
   return `<div class="matchrow"><div>${tag(g.c+1+' 号 · '+matchType(g),g.insert?'orange':'')}${g.end?`<small style="display:block">${duration(g.end-g.start,false)}</small>`:''}</div><div class="left">${esc(team(g.teams[0]))}</div><div class="mid">${g.score?g.score.join(' : '):'VS'}</div><div>${esc(team(g.teams[1]))}</div><div>${op}</div></div>`
 }
 function schedulePage(){
   const sync=s.cfg.mode==='sync',rows=s.history.slice().reverse();
   const running=live(s);
   const hist=`<section class="panel"><h3 class="mb">已完成 · ${rows.length} 场</h3>${rows.map(g=>`<div class="minor muted pt">${g.sync?'第 '+g.rnd+' 轮':'本场第 '+g.rnd+' 局'}　${date(g.start)}${g.over?' · 临时放宽连打限制':''}</div>${matchrow(g,link('hscore:'+g.serial,g.score?'修改':'补分'))}${g.bench?.length?`<details class="historyRest"><summary>${g.sync?'本轮轮休':'开场时场边'} · ${g.bench.length} 人</summary><div>${g.bench.map(esc).join('、')}</div></details>`:''}`).join('')||'<p class="muted">结束比赛后将在这里记录。</p>'}</section>`;
   const future=R.shortage(s)?rosterPrompt():sync?`<section class="panel stack">
     <div class="wrap spread"><h3>预排赛程</h3><div class="row tight"><div>${select('planN',numbers(30,1,' 轮'),s.plan.length||6,'aria-label="预排轮数"')}</div>${btn('generate',s.plan.length?'重新生成':'生成赛程','shuffle','primary small')}${s.plan.length?icon('dropPlan','清除预排','bin'):''}</div></div>
     ${info('可预排 1～30 轮，按每场 '+s.cfg.duration+' 分钟估算。锁定的轮次会在重新生成时保留。实际开场前再核对休息与出勤情况。')}</section>
     ${s.plan.map((r,i)=>{
       const bench=people(s).filter(p=>!r.games.flatMap(ids).includes(p.id)).map(p=>esc(p.name));
       return `<section class="panel"><div class="spread roundhead"><h3 class="row">第 ${r.round} 轮 ${r.locked?tag('已锁定'):''}${r.pause?tag('先短休','orange'):''}</h3>${btn('lock:'+i,r.locked?'解锁':'锁定',r.locked?'unlock':'lock','small')}</div>
       ${r.games.map(g=>matchrow(g,r.locked?'':icon(`editPlan:${i}:${g.c}`,'调整本场','edit'))).join('')}
       <div class="minor muted split pt">轮休　${bench.join('、')||'无'}</div></section>`
     }).join('')||`<section class="panel"><h3 class="mb">${s.wave?'下轮建议':'本轮建议'}</h3>${(s.wave?nextGames:draft).map(g=>matchrow(g)).join('')||'暂无可用对阵'}</section>`}`:
    `<section class="panel stack">${info('各场独立模式按实际结束时间补位。需要整轮预排时，请切换到统一轮次。')}<h3>空场建议</h3>${draft.map(g=>matchrow(g)).join('')||'暂无空场对阵'}</section>`;
   return pageHead('赛程与记录',`${modes[s.cfg.mode]} · 共完成 ${rows.length} 场`,btn('exportMenu','导出与分享','share'))+
    `<div class="stack">${running.length?`<section class="panel"><h3 class="mb">正在比赛</h3>${running.map(g=>matchrow(g,link('score:'+g.c,'比分'))).join('')}</section>`:''}
    ${selectRow({future:'接下来',history:'比赛历史'},scheduleTab,'scheduleTab')}${scheduleTab==='history'?hist:future}</div>`
 }
function statData(){
   const rel=R.relations(s),pool=s.players.filter(p=>!p.hidden||p.games),busy=occupied(s);
   const now=Date.now();
   const headers=['球员','总场次','双打','单打','上场时间','休息段数','累计等待','最长连打','搭档数','搭档覆盖','对手数','胜 / 负 / 平','整轮轮空'];
   const eligiblePairs=[...eligible.matches];
   function data(p){
     const others=pool.filter(q=>q.id!==p.id).map(q=>key(q.id,p.id));
     const all=others.filter(k=>eligible.matches.has(k));
     const done=all.filter(k=>rel.pairs[k]);
     let wait=p.wait+(s.started&&p.status==='ready'&&!busy.has(p.id)?Math.max(0,now-p.idle):0);
     return [p.name,p.games,p.games-p.singles,p.singles,duration(p.ms),p.rests,duration(wait),p.peak,others.filter(k=>rel.pairs[k]).length,all.length?`${Math.round(100*done.length/all.length)}% (${done.length}/${all.length})`:'—',others.filter(k=>rel.opps[k]).length,rel.wld[p.id].join(' / '),p.skips||0]
   }
   return {rel,pool,rows:[headers,...pool.map(data)],covered:eligiblePairs.filter(k=>rel.pairs[k]).length,possible:eligiblePairs.length}
 }
 const statName=p=>p.name+(p.hidden?'（已移除）':'');
 function statsPage(){
   const {rel,pool,rows,covered,possible}=statData(),pairs=statsTab==='pairs';
   const matrix=pool.map(p=>`<tr><td>${esc(statName(p))}</td>${pool.map(q=>{
     const k=key(p.id,q.id),n=(pairs?rel.pairs:rel.opps)[k]||0,skip=p===q||pairs&&!eligible.matches.has(k)&&!n;
     return `<td class="${skip?'mutecell':n?'played':'fresh'}" title="${esc(p.name+' / '+q.name)}">${skip?'—':n}</td>`
   }).join('')}</tr>`).join('');
   const summary=`<div class="summary">${metric('完成比赛',s.history.length)}${metric('双打场数',s.history.filter(g=>ids(g).length===4).length)}${metric('单打场数',s.history.filter(g=>ids(g).length===2).length)}${metric('可搭组合覆盖',possible?`${covered} / ${possible}`:'—')}</div>`;
   const table=statsTab==='members'?`<thead><tr>${rows[0].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map((a,i)=>`<tr>${a.map((v,j)=>`<td>${esc(j?v:statName(pool[i]))}</td>`).join('')}</tr>`).join('')}</tbody>`:`<thead><tr><th>${pairs?'搭档':'对手'}</th>${pool.map(p=>`<th>${esc(statName(p))}</th>`).join('')}</tr></thead><tbody>${matrix}</tbody>`;
   return pageHead('活动统计','上场时间和胜负按已完成的比赛统计。',btn('exportMenu','导出与分享','share'))+
     `<div class="stack">${summary}<section class="panel stack">${selectRow({members:'个人统计',pairs:'搭档矩阵',opps:'对手矩阵'},statsTab,'statsTab')}
     <div class="sheet"><table>${table}</table></div>
     <div class="minor muted">${statsTab==='members'?'左右滑动可查看全部指标。等待包含在场轮休。休息段按连打后实际休息计算，整轮轮空包含首轮未上场，只统计统一轮次。胜负只计有比分的比赛。':`数字为历史${pairs?'搭档':'交手'}次数，橙色 0 表示未${pairs?'搭档':'交手'}。${pairs?'横线表示本人或当前规则不可配对。':''}`}</div></section>
     ${info('搭档覆盖率为已合作的可行搭档数 ÷ 当前规则下可合作的搭档数。统计保留退场前的比赛记录。')}</div>`
 }
