
let templateBuffer=null;
function templateDialog(source='home'){
  const own=source==='home',action=own?'choose':'applyTpl';
  const group=t=>`<div class="tplItem"><button class="tplLine" data-act="${action}:${t.id}">
    <span class="tplPic">${ic(t.iconId||'star')}</span><span class="grow"><b class="wraptext">${esc(tplName(t))}</b><small>${esc(templateDesc(t))}</small></span>${ic('right')}</button>
    ${isPersonal(t)?`<div class="row">${own&&t.roster?.length?btn('reuse:'+t.id,'一键复用','','small faint'):''}${icon('templateMore:'+t.id+':'+source,'管理「'+t.label+'」','more')}</div>`:''}
    </div>`;
  modal('轮转模板',`<div class="stack"><p>${own?'选择模板会保留刚输入的名单。「一键复用」则直接用保存的名单开新局。':'将所选模板的轮转规则和场地填入设置，保留当前名单。点保存设置后生效。'}</p>
     ${templates.length?`<div><h3>我的模板</h3>${templates.map(group).join('')}</div>`:''}
     <div><h3>常用玩法</h3>${presets.map(group).join('')}</div>
     ${Rooms.peer()?'':'<small>自定义好规则后，去「设置」点「存为模板」，下次可在这里找到。</small>'}</div>`,
     btn('importTpl:'+source,'导入模板','import','small')+(own?btn('new','自定义活动','settings','primary small'):btn('close','返回设置','','primary small')))
}
function templateMore(t,source){
  const names=t.roster?t.roster.map(p=>p.name).join('、'):'只保存规则，不含名单';
  modal(t.label,`<div class="stack"><small>${esc(templateDesc(t))}</small><p>${esc(names)}</p>
    <div>${listBtn('retitleTpl:'+t.id+':'+source,'edit','重命名','更改模板名称')}
     ${listBtn('tplDownload:'+t.id,'export','导出模板备份','单独导出这个模板，可在其他设备导入')}
     ${listBtn('removeTpl:'+t.id+':'+source,'bin','删除模板','已创建的活动和比分不会受影响')}</div></div>`,
    btn('templates:'+source,'返回模板列表','','primary'))
}
function tiesFor(p){
  const idx=new Map(p.map((q,i)=>[q.id,i])),ties=[];
  for(const [k,type] of Object.entries(s.rules)){
    const [i,j]=k.split('-').map(Number);
    if(idx.has(i)&&idx.has(j))ties.push({a:idx.get(i),b:idx.get(j),type})
  }
  return ties
}
function saveTemplateDialog(){
  if(templates.length>=50)throw Error('最多保存 50 个模板。请先导出并删除不用的模板');
  const cfg=page==='settings'?readCfg():copy(s.cfg);
  const players=R.roster(s),short=R.shortage(s);
  templateBuffer={id:R.uid(),cfg,count:Math.max(4,players.length)};
  const base=cfg.courts.filter(c=>c.mode!=='off').map(cname);
  const name=(short?'轮转规则':players.length+' 人')+(base.length===1?' · '+base[0]:' · '+base.length+' 片场');
  modal('存为模板',`<div class="stack">
   ${field('模板名称',txt('templateName',name,30))}
   <div class="saveSummary">${esc(summaryCfg(cfg))}<br>${esc(base.join(' / '))}<br>${esc(effectiveName(cfg))} · 最多连打 ${cfg.max} 场 · ${rests[cfg.rest]}</div>
   ${short?info('当前名单不足 4 人。这次只保存规则，模板默认 4 人，不会自动补人。'):check('withRoster','同时记住这 '+players.length+' 人和搭档限制',false)}
   <small>${short?'':'勾选后可一键复用昵称、性别、评级、意愿和搭档关系，包含暂离和已退场人员。新活动会清零上场次数、休息和比分。'}模板只存在此浏览器。${page==='settings'?'本次表单更改仍需点保存设置。':''}</small>
  </div>`,footer('commitTpl','保存模板','star'));
  $('#templateName').select()
}
function ensureTemplateName(label,id){
  if(!label||label.length>30)throw Error('请填写 1～30 个字的模板名称');
  if(templates.some(t=>t.label===label&&t.id!==id))throw Error('同名模板已存在，请换个名称')
}
function commitTemplate(){
  const o=templateBuffer,t={...o,label:$('#templateName').value.trim()};
  ensureTemplateName(t.label);
  if($('#withRoster')?.checked&&!R.shortage(s)){
    const list=s.players.filter(p=>!p.hidden);
    t.roster=list.map(profileOf);t.ties=tiesFor(list)
  }
  templates.unshift(validateTemplate(t));
  templateBuffer=null;save();close();head();
  toast(unsafe?'浏览器未能保存，请在模板管理中导出备份':'已保存模板「'+t.label+'」')
}
function validateTemplate(t){
  const fail=()=>{throw Error('模板内容不完整，请使用本应用导出的模板备份')};
  if(!t||typeof t.label!=='string'||!t.label.trim()||t.label.length>30||!Number.isInteger(t.count)||t.count<4||t.count>R.MAX_PLAYERS||
    typeof t.id!=='string'||!/^[a-z0-9]{5,40}$/.test(t.id)||presets.some(p=>p.id===t.id)||!t.cfg)fail();
  const temp=R.create('校验',t.cfg);
  const safe={id:t.id,label:t.label.trim(),count:t.count,cfg:temp.cfg};
  if(t.roster){
    if(!Array.isArray(t.roster)||t.roster.length!==t.count||!Array.isArray(t.ties)||t.ties.length>t.count*(t.count-1)/2)fail();
    for(const x of t.roster){
      if(!x||typeof x.name!=='string'||!x.name.trim()||!owns(sexNames,x.sex)||!owns(playNames,x.play)||!R.validRating(x,true)||typeof x.insert!=='boolean')fail();
      R.add(temp,x)
    }
    checkPlayers(temp.players);safe.roster=temp.players.map(profileOf);
    const used=new Set(),fixedPlayers=new Set();
    safe.ties=t.ties.map(r=>{
      if(!r||![r.a,r.b].every(i=>Number.isInteger(i)&&i>=0&&i<t.count)||r.a===r.b||!owns(rNames,r.type)||used.has(key(r.a,r.b)))fail();
      used.add(key(r.a,r.b));
      if(r.type==='fix'){
        if(fixedPlayers.has(r.a)||fixedPlayers.has(r.b))fail();
        fixedPlayers.add(r.a);fixedPlayers.add(r.b)
      }
      return {a:r.a,b:r.b,type:r.type}
    })
  }else numbered(4).forEach(q=>R.add(temp,q));
  validateData(temp);
  return safe
}
function refreshTemplates(source){
  save();
  if(page==='home')render();else head();
  templateDialog(source)
}
function reuseRoster(t){
  if(!t.roster?.length)throw Error('这个模板只含规则，请先输入名单');
  const run=()=>beginSetup(t.roster.map(profileOf),copy(t.cfg),newName(),{ties:t.ties});
  if(home.raw.trim())return ask('使用模板里的名单',`<p>将用「${esc(t.label)}」保存的 ${t.roster.length} 人创建新活动，替换首页尚未提交的名单。原活动会存入历史。</p>`,'使用模板名单',run);
  run()
}
function fillTemplate(t){
  if(hasRunning())throw Error('请先结束正在进行的比赛，再切换轮转模板');
  const v=copy(t.cfg);
  if(v.mode!=='sync'&&s.plan.some(r=>r.locked))throw Error('请先解锁预排，再切换到各场独立');
  const fill=(id,value)=>{$('#'+id).value=String(value)};
  if(Match.original(v)&&!$('#pref option[value="'+v.pref+'"]')){
     $('#pref').add(new Option(prefs[v.pref],v.pref))
   }
   if(v.max>$('#max').options.length)$('#max').innerHTML=Object.entries(numbers(8,1,' 场')).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
  fill('flow',flowKey(v));fill('fair',v.fair);fill('pref',v.pref);fill('max',v.max);fill('rest',v.rest);
  fill('est',v.duration);fill('mins',v.mins);fill('weight',v.balance);
  $('#adapt').checked=v.adapt!==false;fill('formScale',v.formScale??'auto');
  $$('[data-factor]').forEach((e,i)=>e.value=v.weights[i]);
  fill('numCourts',v.courts.length);
  $('#insertLimits').innerHTML='';
  const split=v.courts.some(c=>JSON.stringify(c)!==JSON.stringify(v.courts[0]));
  $('#byCourt').checked=split;
  $('#editCourts').innerHTML=(split?v.courts:v.courts.slice(0,1)).map((x,i)=>courtForm(i,x)).join('');
  RulesUI.updateCourts(true);$('#main').dataset.dirty='yes';
  const panel=$('#factors');panel.values=v.weights;panel.partial=false;panel.strength={};panel.custom=v.keepWeights||v.pref==='custom'?v.weights.slice():null;
  $('#goals').even='even';$('#goals').skill='skill';
  syncFactors();close();toast('已填入「'+t.label+'」，确认后请保存设置')
}
function templateAction(a,b,d){
  const t=getTpl(b);
  if(a==='templates')return templateDialog(b);
  if(a==='saveTpl')return saveTemplateDialog();
  if(a==='commitTpl')return commitTemplate();
  if(a==='templateMore')return templateMore(t,d);
  if(a==='choose')return choosePreset(b);
  if(a==='reuse')return reuseRoster(t);
  if(a==='applyTpl')return fillTemplate(t);
  if(a==='tplDownload')return downloadTpl(t);
  if(a==='retitleTpl')return modal('重命名模板',field('模板名称',txt('tplLabel',t.label,30)),footer('renameTpl:'+b+':'+d,'保存'));
  if(a==='renameTpl'){
    const label=$('#tplLabel').value.trim();ensureTemplateName(label,t.id);
    t.label=label;return refreshTemplates(d)
  }
  if(a==='removeTpl'){
    return ask('删除模板',`<p>删除「${esc(t.label)}」后无法撤销。已创建的活动会保留。</p>`,'删除模板',()=>{
      templates=templates.filter(x=>x!==t);
      if(home.tid===t.id){home.tid='free';home.custom=null}
      refreshTemplates(d)
    },true)
  }
  if(a==='homeFile'||a==='importTpl')return fileDialog(a==='homeFile'?'home':'tpl',b);
  if(a==='rosterHelp')return rosterHelp();
  if(a==='numbered')return numberedHome();
  if(a==='eraseNames'){
    $('#homeNames').value='';syncHome();save();$('#homeNames').focus();return
  }
  if(a==='gender'){
    const p=genderFlow.v.players[+b];p.sex=p.sex===d?'U':d;paintGender();return
  }
  if(a==='genderContinue')return finishGender();
  if(a==='fromHome'){
    try{
      const {values,t,cfg}=homeData();
      if(!values.length){$('#homeNames').focus();throw Error('请先粘贴球员名单，或点「用 '+(home.custom?.count||t.count)+' 人编号」试排。')}
      return beginSetup(values,cfg,home.custom?.title||newName(),{insert:home.custom?.insert})
    }catch(e){$('#homeProblem').textContent=e.message}
  }
}
