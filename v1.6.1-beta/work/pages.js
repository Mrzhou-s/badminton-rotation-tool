const pNameList=(p=s.players)=>Object.fromEntries(p.map(x=>[x.id,x.name]));
 const rNames={fix:'固定搭档',ban:'禁止搭档',wish:'优先搭档'};
 const pageHead=(t,d,actions='')=>`<div class="spread pageHead"><div><h1>${t}</h1><p>${d}</p></div><div class="actions">${actions}</div></div>`;
 const selectRow=(items,active,act)=>`<div class="selectrow">${Object.entries(items).map(([k,v])=>`<button data-act="${act}:${k}" class="${k===active?'on':''}">${v}</button>`).join('')}</div>`;
 const metric=(label,value)=>`<div class="metric"><strong>${value}</strong><small>${label}</small></div>`;
 function playersPage(){
   const list=R.roster(s),n=list.length;
   const restore=canRestoreRoster()?link('undo','撤销移除','undo'):'';
   const manage=`<div class="rosterTools">${restore}${n&&!hasRunning()?link('clearRoster','清空名单','bin','subtleDelete'):''}</div>`;
   if(!n)return pageHead('球员管理','当前名单 · 0 人',restore)+Friends.bar()+rosterPrompt();
   const arr=list.filter(p=>selected==='all'||selected==='ready'&&p.status==='ready'||selected==='rest'&&getStatus(p).type==='rest'||selected==='away'&&p.status!=='ready');
   return pageHead('球员管理',`共 ${n} 人 · ${list.filter(p=>p.sex==='M').length} 男 · ${list.filter(p=>p.sex==='F').length} 女 · ${list.filter(p=>p.sex==='U').length} 人未设置性别`,
     (n>1?btn('rules','搭档限制','players'):'')+(n<R.MAX_PLAYERS?btn('batch','批量添加','import')+btn('add','添加球员','add','primary'):tag('已满 '+R.MAX_PLAYERS+' 人')))+
     Friends.bar()+`<div class="stack">${n<4&&!Rooms.friends()?info('还需 '+(4-n)+' 人，补到 4 人后可以继续排场。'):''}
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
 function rotationFields(c,title,active){
   return `    <h3 class="sectionTitle">${ic('settings')}轮转规则</h3>
    <label>活动名称${txt('title',title)}</label>
    <div class="two"><label>比赛节奏${select('flow',rhythms,flowKey(c),active?'disabled':'')}</label><label>公平依据${select('fair',fairNames,c.fair)}</label></div>
    ${matchSettings(c)}
    <details class="advanced"><summary>时长与休息</summary><div class="stack">
    <label>预计每场时长（分钟）<input type="number" min="1" max="180" value="${c.duration}" id="est"></label>
    <h3 class="sectionTitle pt split">${ic('cup')}连打与休息</h3>
    <div class="two"><label>最多连打${select('max',numbers(Match.original(c)?8:R.MAX_STREAK,1,' 场'),c.max)}</label><label>达到上限后${select('rest',rests,c.rest)}</label></div>
    <label>定时休息（分钟）<input id="mins" type="number" min="1" max="120" value="${c.mins}"></label>
    ${info('默认为连打 2 场后优先休息。进入候场不会清零连打次数，须实际轮空或休满设定时间。休一局按原场下一局结束计算。')}
    </div></details>`
 }
 function courtHeading(c,active){
   return `    <div class="spread"><h3 class="sectionTitle">${ic('live')}场地安排</h3><div style="width:42%">${select('numCourts',numbers(6,1,' 片场地'),c.courts.length,active?'disabled aria-label="场地数量"':'aria-label="场地数量"')}</div></div>
    ${active?info('比赛进行中。请先结束本场再修改该场规则，所有场地结束后可切换比赛节奏和场地数量。','att'):''}
`
 }
 function playPolicyFields(s){return `    <details class="advanced"><summary>临时单打与跳打</summary><div class="stack">
      ${field('允许智能穿插单打',select('insertPolicy',{ask:'首次建议时询问',auto:'本次活动允许自动穿插',off:'保持双打安排'},s.insertPolicy||'ask'))}
      <small>仅限同时接受单打和临时插入的球友。主动设置的单打场不受影响。</small>
      ${field('提前开赛后',select('jumpChoice',{ask:'每次询问',keep:'保留全部原对阵',optimize:'优化剩余未锁定对阵'},s.jumpChoice||'ask'))}
      <small>选择「统一轮次 · 自由开赛」后可在赛程中先打任一合法场次。以上选择仅本次活动有效。</small>
    </div></details>
`}
 function settingsPage(){
   const c=s.cfg,active=live(s).length>0;
   return pageHead('活动设置','修改只影响之后的安排，已完成的比赛会保留。',btn('templates:settings','套用模板','grid','small')+btn('saveTpl','存为模板','star','small')+btn('saveSettings','保存设置','save','primary small'))+
    `<div class="subgrid"><section class="panel stack">
    ${rotationFields(c,s.title,active)}${ratingInfo()}
    ${playPolicyFields(s)}
    <div class="actions">${link('rules','搭档限制','players')}</div>
    <details><summary>活动管理</summary><div class="actions">${btn('home','新建活动','add','small')}${btn('backup','导出备份','export','small')}${btn('help','使用说明','help','small')}</div>
    <div class="actions pt split">${Rooms.peer()?'':btn('endActivity','结束活动','end','small')}${btn('library','我的活动','folder','small')}${btn('clear','清空比赛记录','bin','bad small')}</div></details>
    </section>
    <section class="panel stack">
    ${courtHeading(c,active)}
    <div class="spread wrap" id="courtExtras">${link('copyCourt','把 1 号场规则应用到全部','repeat')}${R.shortage(s)?'':link('recommend','推荐场地搭配','bolt')}</div>
    <div class="stack" id="editCourts">${c.courts.map((x,i)=>courtForm(i,x)).join('')}</div>
    ${btn('saveSettings','保存并返回现场','check','primary mobileSave')}</section></div>`
 }
 function readCfg(source=s.cfg,games=live(s)){
   const cfg=copy(source);
   cfg.courts=Array.from({length:+$('#numCourts').value},(_,i)=>readCourt(i));
   if(cfg.courts.every(c=>c.mode==='off'))throw Error('请至少开启一片场地');
   if(!$('#title').value.trim())throw Error('请输入活动名称');
   withFlow(cfg,$('#flow').value);cfg.fair=$('#fair').value;cfg.pref=$('#pref').value;
   cfg.max=+$('#max').value;cfg.balance=+$('#weight').value;cfg.rest=$('#rest').value;readFactors(cfg);
   cfg.mins=+$('#mins').value;cfg.duration=+$('#est').value;
   if(!Number.isInteger(cfg.duration)||cfg.duration<1||cfg.duration>180)throw Error('每场时长请输入 1～180 之间的整数');
   if(!Number.isInteger(cfg.mins)||cfg.mins<1||cfg.mins>120)throw Error('休息时间请输入 1～120 之间的整数');
   validateActiveCourts(cfg,source,games);
   return cfg
 }
 function validateActiveCourts(cfg,source,games){
   if(games.length&&(flowKey(cfg)!==flowKey(source)||cfg.courts.length!==source.courts.length))
     throw Error('所有比赛结束后才能调整节奏或场地数量');
   for(const g of games){
     const old=source.courts[g.c],next=cfg.courts[g.c];
     if(!next||next.mode!==old.mode||next.d.slice().sort().join()!==old.d.slice().sort().join()||next.s!==old.s)
       throw Error(`${g.c+1} 号场还在比赛，请先结束本场`);
   }
 }
 function matchrow(g,op=''){
   return `<div class="matchrow"><div>${tag(g.c+1+' 号 · '+matchType(g),g.insert?'orange':'')}${g.end?`<small style="display:block">${g.unclocked?'未计时':duration(Fixtures.ms(g),false)}</small>`:''}</div><div class="left">${esc(team(g.teams[0]))}</div><div class="mid">${Form.text(g.score)}</div><div>${esc(team(g.teams[1]))}</div><div>${op}</div></div>`
 }
function statData(){
   const rel=R.relations(s),pool=s.players.filter(p=>!p.hidden||p.games),busy=occupied(s);
   const now=s.endedAt||Friends.time();
   const headers=['球员','总场次','双打','单打','上场时间','休息段数','累计等待','最长连打','搭档数','搭档覆盖','对手数','胜 / 负 / 平','整轮轮空','未计时场次','三连打次数','四连打次数','可交手覆盖'];
   const activity={};
   for(const p of pool)activity[p.id]={unknown:0,three:0,four:0,missing:false};
   for(const g of s.history)ids(g).forEach((id,i)=>{
     const a=activity[id];if(!a)return;
     if(g.unclocked)a.unknown++;
     if(!g.run)a.missing=true;
     if(g.run?.[i]===3)a.three++;
     if(g.run?.[i]===4)a.four++
   });
   const eligiblePairs=[...eligible.matches];
   function data(p){
     const others=pool.filter(q=>q.id!==p.id).map(q=>key(q.id,p.id));
     const a=activity[p.id],opponents=others.filter(k=>eligible.opponents.has(k));
     const ratio=opponents.length?Math.round(100*opponents.filter(k=>rel.opps[k]).length/opponents.length)+'%':'—';
     const times=m=>a.missing?m+'（部分）':m;
     const all=others.filter(k=>eligible.matches.has(k));
     const done=all.filter(k=>rel.pairs[k]);
     let wait=p.wait+(s.started&&p.status==='ready'&&!busy.has(p.id)?Math.max(0,now-p.idle):0);
     return [p.name,p.games,p.games-p.singles,p.singles,duration(p.ms),p.rests,duration(wait),p.peak,others.filter(k=>rel.pairs[k]).length,all.length?`${Math.round(100*done.length/all.length)}% (${done.length}/${all.length})`:'—',others.filter(k=>rel.opps[k]).length,rel.wld[p.id].join(' / '),p.skips||0,a.unknown,times(a.three),times(a.four),ratio]
   }
   return {rel,pool,rows:[headers,...pool.map(data)],covered:eligiblePairs.filter(k=>rel.pairs[k]).length,possible:eligiblePairs.length}
 }
 const statName=p=>p.name+(p.hidden?'（已移除）':'');
 function matrixSummary(pairs,rel){
   if(!s.history.length||statsTab==='members'||statsTab==='rank')return '';
   const report=Schedule.breakdown(s,pairs,pairs?rel.pairs:rel.opps,pairs?eligible.matches:eligible.opponents);
   if(!report.total)return '';
   const lines=report.items.map(({label,min,max,gap,used,total})=>
     `<div class="matrixLine"><span>${label}每对 ${min===max?min:min+'～'+max} 次</span><small>覆盖 ${used}/${total} · ${Math.round(100*used/total)}%　差 ${gap} 次</small></div>`);
   return `<div class="matrixSummary">${lines.join('')}</div>`
 }
 function statsPage(final=false){
   const {rel,pool,rows,covered,possible}=statData(),pairs=statsTab==='pairs';
   const matrix=statsTab==='members'||statsTab==='rank'?'':pool.map(p=>`<tr><td>${esc(statName(p))}</td>${pool.map(q=>{
     const k=key(p.id,q.id),n=(pairs?rel.pairs:rel.opps)[k]||0,skip=p===q||pairs&&!eligible.matches.has(k)&&!n;
     return `<td class="${skip?'mutecell':n?'played':'fresh'}" title="${esc(p.name+' / '+q.name)}">${skip?'—':n}</td>`
   }).join('')}</tr>`).join('');
   const summary=`<div class="summary">${metric('完成比赛',s.history.length)}${metric('双打场数',s.history.filter(g=>ids(g).length===4).length)}${metric('单打场数',s.history.filter(g=>ids(g).length===2).length)}${metric('可搭组合覆盖',possible?`${covered} / ${possible}`:'—')}</div>`;
   const table=statsTab==='members'?`<thead><tr>${rows[0].map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map((a,i)=>`<tr>${a.map((v,j)=>`<td>${esc(j?v:statName(pool[i]))}</td>`).join('')}</tr>`).join('')}</tbody>`:`<thead><tr><th>${pairs?'搭档':'对手'}</th>${pool.map(p=>`<th>${esc(statName(p))}</th>`).join('')}</tr></thead><tbody>${matrix}</tbody>`;
   const switcher=selectRow({members:'个人统计',pairs:'搭档矩阵',opps:'对手矩阵',rank:final?'最终排名':'实时排名'},statsTab,'statsTab');
   const header=final?'':pageHead('活动统计','上场时间和胜负按已完成的比赛统计。',btn('exportMenu','导出与分享','share'));
   const top=`<div class="stack">${summary}${Rooms.peer()?'':analysisPanel()}<section class="panel stack statsPanel">${switcher}`;
   if(statsTab==='rank')return header+top+rankings(Results.standings(s),final)+'</section></div>';
   return header+top+
     `
     ${matrixSummary(pairs,rel)}<div class="sheet${statsTab==='members'?'':' matrixGrid'}"><table>${table}</table></div>
     <div class="minor muted">${statsTab==='members'?'左右滑动可查看全部指标。等待包含在场轮休。休息段按连打后实际休息计算，整轮轮空包含首轮未上场，只统计统一轮次。胜负包含仅记胜方。三连和四连按达到该场次计数，旧版缺少逐场记录时标为部分。':`数字为历史${pairs?'搭档':'交手'}次数，橙色 0 表示未${pairs?'搭档':'交手'}。${pairs?'横线表示本人或当前规则不可配对。':''}`}</div></section>
     ${info('搭档覆盖率为已合作的可行搭档数 ÷ 当前规则下可合作的搭档数。统计保留退场前的比赛记录。')}</div>`
 }
