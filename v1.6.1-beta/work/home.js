// Presets include the court configuration and optional numbered-seat genders.
// Names supplied by an organizer are never auto-assigned a sex.
const tpl=(id,label,count,short,iconId,courts,note='',pattern='')=>{
  const cfg=R.defaults();cfg.courts=courts;
  return {id,label,count,short,iconId,cfg,note,pattern}
};
const doubleRule=(...d)=>({...R.court(),d});
const presets=[
 tpl('free','自由双打',6,'不限性别','live',[R.court()],'自由分组，每轮优先换搭档。'),
 tpl('six','混双＋男双',6,'6 人转','players',[doubleRule('MM','XX')],'建议 4 男 2 女。只排混双对混双、男双对男双。','MMMMFF'),
 tpl('four','单打',4,'4 人转','user',[R.court('s')],'两人打、两人歇，优先轮换对手。'),
 tpl('men','男双',6,'6 人转','players',[doubleRule('MM')],'只排男双对男双。','MMMMMM'),
 tpl('women','女双',6,'6 人转','players',[doubleRule('FF')],'只排女双对女双。','FFFFFF'),
 tpl('mixed','仅混双',6,'6 人转','players',[doubleRule('XX')],'建议 3 男 3 女，每队一男一女。','MMMFFF'),
 tpl('xf','混双＋女双',6,'6 人转','players',[doubleRule('FF','XX')],'建议 2 男 4 女。只排混双对混双、女双对女双。','MMFFFF'),
 tpl('five','双打插单',5,'5 人转','repeat',[R.court()],'打两轮双打后建议插入一场单打，确认后生效。'),
 tpl('split','单双同时开',8,'8 人转','live',[R.court(),R.court('s')],'一片双打，一片单打，可以跨场轮换。'),
 tpl('ten','双场插单',10,'10 人转','repeat',[R.court(),R.court()],'两片双打，视轮休情况建议临时改一片为单打。'),
 tpl('dozen','双场双打',12,'12 人转','live',[R.court(),R.court()],'同时开两片双打，每轮四人歇。'),
 tpl('full36','六场双打',36,'36 人转','grid',Array.from({length:6},()=>R.court()),'每轮 24 人打、12 人歇。名单稳定时，3 轮每人打 2 场。'),
 tpl('full40','六场双打',40,'40 人转','grid',Array.from({length:6},()=>R.court()),'每轮 24 人打、16 人歇。名单稳定时，5 轮每人打 3 场。'),
 tpl('singles6','自由单打',20,'6 片单打','user',Array.from({length:6},()=>R.court('s')),'六片单打，每轮 12 人上场，场边和公共候场区一起轮换。'),
 tpl('auto','多场自动分配',20,'20 人转','grid',Array.from({length:6},()=>R.court('a')),'六片场根据出勤和体力自动分配单双打。')
];
const getTpl=id=>[...presets,...templates].find(t=>t.id===id)||presets[0];
const isPersonal=t=>templates.some(a=>a.id===t.id);
const freshHome=()=>({tid:'free',raw:'',custom:null,preference:''});
const hasActivity=()=>activityOpen;
const hasRunning=()=>hasActivity()&&live(s).length>0;
const profileOf=p=>({name:p.name,sex:p.sex||'U',play:p.play||'a',insert:p.insert!==false,skill:p.skill||0,rating:p.rating?copy(p.rating):null});
function numbered(n,t){
  const sample=t?.pattern||'';
  return Array.from({length:n},(_,i)=>({
    name:'球友'+pad(i+1),sex:sample.length===n?sample[i]:'U',play:'a',insert:true,rating:null,skill:0
  }))
}
function summaryCfg(cfg){
  return cfg.courts.filter(c=>c.mode!=='off').length+' 片场 · '+rhythms[flowKey(cfg)]+' · '+(cfg.fair==='games'?'按场次':'按时长')
}
function tplName(t){return t.short&&t.short.endsWith('转')?t.short+' · '+t.label:t.label}
function templateDesc(t){return (t.roster?t.roster.length+' 人 · 含名单 · ':'')+summaryCfg(t.cfg)}
function configFor(t,count){
  const cfg=copy(home.custom?.cfg||t.cfg);
  if(home.preference){
    cfg.pref=home.preference;cfg.max=Math.min(cfg.max,R.MAX_STREAK);
    cfg.formScale=null;cfg.adapt=true
  }
  if(!home.custom&&t.id==='free'&&count>0)cfg.courts=Array.from({length:Math.min(6,Math.max(1,Math.floor(count/6)))},()=>R.court());
  return cfg
}
function homeHTML(){
  const comeBack=hasActivity()?`<button class="resume" data-act="nav:live">${ic('history')}<span class="grow ell">${s.endedAt?'查看':'继续'}「${esc(s.title)}」</span>${tag(s.endedAt?'已结束':hasRunning()?'比赛中':'已保存')}${ic('right')}</button>`:'';
  const own=templates.filter(t=>t.roster?.length).slice(0,2);
  return `<div class="welcome">
    <div class="welcomeHead">${art}<div><h1>今天谁来打球<span>？</span></h1><p>4～40 人 · 最多 6 片场，贴上名单就能排场。</p></div></div>
    <div class="roomEntry">${link('roomHost',Rooms.hosting()?'邀请球友':'创建房间','share')}${link('roomJoin','加入房间','players')}</div>
    ${comeBack}
    ${hasRunning()?`<section class="homeForm homeLive">${info('当前比赛正在计时。请先返回现场结束比赛，再创建下一场活动。')}${btn('nav:live','返回现场','live','primary')}</section>`:
     `<section class="homeForm">
       <div class="rosterBox">
         <div class="spread"><label for="homeNames" class="formTitle">球员名单 <span id="found"></span></label>${link('homeFile','导入文件','import')}</div>
         <textarea id="homeNames" maxlength="20000" spellcheck="false" autocorrect="off" autocomplete="off" rows="4" placeholder="粘贴微信接龙，或输入 4～40 个昵称&#10;例如　小林、阿杰、小夏、可可">${esc(home.raw||'')}</textarea>
         <div class="spread minor underlist">${link('rosterHelp','名单格式','info')}${link('numbered','先用编号','user')}</div>
       </div>
       <div class="templateBox">
         <div class="spread"><h2 class="formTitle">轮转玩法</h2>${link('templates:home','全部模板','grid')}</div>
         <div id="homeCards"></div>
         <div id="homeHint" aria-live="polite"></div>
        <div id="homeMatching"></div>
       </div>
       <div class="homeBottom">
         <div id="homeProblem" role="alert"></div>
         <div class="homeSubmit"><button data-act="new" class="quickSettings" aria-label="自定义活动和场地">${ic('settings')}<span id="homeMeta"></span>${ic('right')}</button>${btn('fromHome','生成对阵','play','primary large')}</div>
       </div>
     </section>`}
    ${own.length&&!hasRunning()?`<section class="recent"><div class="spread"><h3>常用球局</h3>${link('templates:home','管理模板')}</div>${own.map(t=>`<button class="reuse" data-act="reuse:${t.id}">${ic('star')}<span class="grow ell">${esc(t.label)}</span><small>${t.roster.length} 人</small><b>一键复用</b>${ic('right')}</button>`).join('')}</section>`:''}
    <div class="homeFoot"><a class="link" href="@@VERSIONS@@" target="_blank" rel="noopener noreferrer">${ic('grid')}选择版本</a><span></span>${link('import','恢复备份')}${hasRunning()?'':link('trial','六人试排','bolt')}</div>
  </div>`
}
function paintPresets(t,count){
  if(!$('#homeCards'))return;
  const large=count>=20;
  const shown=large?[getTpl('free'),getTpl('auto'),getTpl('singles6')]:presets.slice(0,3);
  if(!shown.includes(t))shown[0]=t;
  if(home.custom)shown[0]={id:'custom',label:'自定义',iconId:'settings',short:home.custom.count+' 人',count:home.custom.count};
  $('#homeCards').innerHTML=shown.map(x=>`<button data-act="${x.id==='custom'?'new':'choose:'+x.id}" aria-pressed="${home.custom?x.id==='custom':x===t}" class="presetTile ${(home.custom?x.id==='custom':x===t)?'chosen':''}" title="${esc(tplName(x))}">
   <span>${ic(x.iconId||'star')}${esc(large&&['auto','free','singles6'].includes(x.id)?(x.id==='free'?Math.min(6,Math.floor(count/6)):6)+' 片场':x.short||(x.count+' 人转'))}</span>
   <b class="ell">${esc(large&&x.id==='auto'?'单双自动':x.label)}</b>${(home.custom?x.id==='custom':x===t)?ic('check'):''}</button>`).join('');
}
function homeData(){
  const t=getTpl(home.tid),values=parseBatch(home.raw);
  checkPlayers(values);
  return {values,t,cfg:configFor(t,values.length)}
}
function syncHome(){
  if(!$('#homeNames'))return;
  home.raw=$('#homeNames').value;
  const t=getTpl(home.tid),warn=$('#homeProblem');
  warn.textContent='';$('#found').textContent='';
  let count=0,cfg=configFor(t,0),members=[];
  try{
    const data=homeData();members=data.values;count=members.length;cfg=data.cfg;
    if(count)$('#found').textContent=count+' 人'
  }catch(e){warn.textContent=e.message}
  paintPresets(t,count);
  let label=home.custom?'自定义 · '+cfg.courts.map(cname).join(' / '):t.note||'使用保存的场地和轮换规则，本次可重新填名单。';
  if(['free','full36','full40'].includes(t.id)&&!home.custom&&count>=4)label=R.loadAdvice({cfg,players:members.map(p=>({...p,status:'ready'}))})||'每轮 '+cfg.courts.length*4+' 人上场，'+(count-cfg.courts.length*4)+' 人轮休。';
  if(count>=36&&cfg.courts.length===6&&cfg.courts.every(c=>c.mode==='d'&&c.d.includes('*'))&&cfg.mode==='sync'&&cfg.fair==='games'&&cfg.max>=2){
    label='每轮 24 人上场，'+(count-24)+' 人轮休。'+(count===36?'每 3 轮每人打 2 场。':count===40?'每 5 轮每人打 3 场。':'')
  }
  if(Match.config(cfg).cycle&&count>=4){
    const sample=R.create('循环',cfg);members.forEach(p=>R.add(sample,p));
    label='单打全循环 · 预计 '+Planner.singles(sample).total+' 场，优先与不同球友交手。'
  }
  const pick=$('#homeMatching'),defaultPref=(home.custom?.cfg||t.cfg).pref;
  if(count>=4&&!Match.config(cfg).cycle){
    const choices={};
    if(!owns(Match.presets,defaultPref))choices[defaultPref]=prefs[defaultPref];
    for(const key of Object.keys(Match.presets))choices[key]=prefs[key];
    pick.innerHTML=`<label class="quickMatch">匹配方式${select('homePref',choices,cfg.pref)}</label>`;
    if(cfg.pref==='social'){
      const six=count===6&&cfg.courts.length===1&&cfg.courts[0].mode==='d';
      label+=six&&cfg.max>=3?' 兼顾搭档和对手次数，偶尔连打 3 场。':' 优先轮搭和交手次数较少的组合。'
    }else if(cfg.pref==='daily'){
      label+=' 无需评级，先随机轮搭，再按赛果调整。'
    }else if(Match.config(cfg).rated){
      const example=R.create('检查等级',cfg);members.forEach(p=>R.add(example,p));
      const n=R.profile(example).missing.length;
      label=n?'还需 '+n+' 人补等级，可生成后去球员页填写。':modeNotes[cfg.pref]
    }
    const paired=Match.config(cfg).paired;
    if(paired){
      const minority=paired==='MM'?'F':'M';
      if(members.filter(p=>p.sex===minority).length===2)
        label+=' 两位'+(minority==='F'?'女生':'男生')+'上场时只能互为对手。'
    }
  }else pick.innerHTML='';
  $('#homeHint').textContent=label;
  $('#homeMeta').textContent=cfg.courts.filter(c=>c.mode!=='off').length+' 片场 · '+rhythms[flowKey(cfg)];
  const key=$('[data-act="numbered"],[data-act="eraseNames"]');
  key.innerHTML=ic(home.raw.trim()?'close':'user')+(home.raw.trim()?'清空名单':'用 '+(home.custom?.count||t.count)+' 人编号');
  key.dataset.act=home.raw.trim()?'eraseNames':'numbered';
}
function choosePreset(id){
  const t=getTpl(id);
  if(hasRunning())throw Error('请先结束正在进行的比赛');
  home.tid=t.id;home.custom=null;home.preference='';
  close();syncHome();save()
}
function numberedHome(){
  const t=getTpl(home.tid),n=home.custom?.count||t.count;
  const values=numbered(n,t);
  $('#homeNames').value=values.map(p=>p.name+(p.sex!=='U'?' '+sexNames[p.sex]:'')).join('、');
  syncHome();save()
}
function rosterHelp(){
  modal('名单怎么填',`<div class="stack"><p>可直接粘贴微信接龙，或用空格、逗号、顿号、换行分隔昵称。同名球友请加一个字区分。</p>${rosterGuide().replace('<details','<details open')}${flashHelp()}<p>只想试排时，选好玩法再点“用编号”。混双＋男双默认提供 4 男 2 女的编号，可在球员页修改。</p></div>`,btn('close','知道了','','primary'))
}
function openHome(){
  close();big=false;
  if(page!=='home')home=freshHome();
  page='home';save();render();window.scrollTo(0,0)
}
function setupActivity(values,cfg,title,options={}){
  if(hasRunning())throw Error('请先结束正在进行的比赛');
  checkPlayers(values);
  if(!title?.trim())throw Error('请输入活动名');
  const v=R.create(title.trim(),cfg);
  values.forEach(p=>R.add(v,{...p,insert:options.insert!==false&&p.insert!==false&&p.play!=='d'}));
  for(const r of options.ties||[])v.rules[key(v.players[r.a].id,v.players[r.b].id)]=r.type;
  return v
}
const needsSex=cfg=>cfg.courts.some(c=>c.mode!=='off'&&(c.mode!=='s'&&!c.d.includes('*')||c.mode!=='d'&&c.s!=='*'));
function beginSetup(values,cfg,title,options={}){
  if(values.length<4)throw Error('请至少输入 4 人，或先用编号排场');
  const v=setupActivity(values,cfg,title,options);
  if(options.settings){activate(v);goPage('settings');return}
  return confirmGenders(v,()=>openPrepared(v),'生成对阵')
}
function openPrepared(v){
  const excluded=R.eligibility(v).excluded;
  if(excluded.length){
    const {cfg,players}=v;
    const combo=cfg.courts.length===1&&cfg.courts[0].d.includes('XX')&&cfg.courts[0].d.includes('MM')&&players.filter(p=>p.sex==='F').length===1;
    const hint=combo?'当前仅 1 位女球友。可在设置中允许男双对混双。':'请检查性别、参与意愿或调整对阵组合。';
    return ask('有球友暂时无法上场',`<p>${esc(excluded.map(p=>p.name).join('、'))} 没有符合规则的对阵。${hint}创建后可在设置中修改。</p>`,'创建并调整规则',()=>{activate(v);goPage('settings')})
  }
  activate(v)
}
let genderFlow=null;
function confirmGenders(v,proceed,label){
  if(!needsSex(v.cfg)||!v.players.some(p=>p.sex==='U'))return proceed();
  const t=v.cfg.courts[0],mixed=v.cfg.courts.length===1&&t.mode==='d'&&t.d.includes('XX');
  const allF=t.mode==='s'?t.s==='F':t.d.length===1&&t.d[0]==='FF';
  genderFlow={v,rest:allF?'F':'M',proceed,label};
  modal('补一下球员性别',`<div class="stack"><p>${mixed?'点击女球友的「女」，其余未填的球友可一键设为男。':'当前玩法有性别限制。请选择每位球友的性别，或统一补全未填项。'}</p><div id="genderList"></div><div id="genderSummary" class="minor muted"></div></div>`,
    btn('genderContinue',label,'check','primary'));
  paintGender()
}
function paintGender(){
  const {v,rest,label}=genderFlow;
  const n=k=>v.players.filter(p=>p.sex===k).length;
  $('#genderList').innerHTML=v.players.map((p,i)=>`<div class="spread genRow"><b class="grow ell">${esc(p.name)}</b><div class="row">${['M','F'].map(x=>`<button data-act="gender:${i}:${x}" aria-label="${esc(p.name)}设为${sexNames[x]}" aria-pressed="${x===p.sex}">${sexNames[x]}</button>`).join('')}</div></div>`).join('');
  $('#genderSummary').textContent=n('M')+' 男 · '+n('F')+' 女'+(n('U')?' · '+n('U')+' 人未填':'');
  $('[data-act="genderContinue"]').textContent=n('U')?'剩余 '+n('U')+' 人设为'+sexNames[rest]+'并'+label:label
}
function finishGender(){
  const {v,rest,proceed}=genderFlow;
  for(const p of v.players)if(p.sex==='U')p.sex=rest;
  return proceed()
}
