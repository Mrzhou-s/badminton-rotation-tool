'use strict';
// One form for the host, friends and invited organizers. Keep the editable
// controls local until Save, including when a whole section is collapsed.
const RulesUI=(()=>{
  const main={
    social:['均匀轮换','多换搭档和对手，尽量让次数一样多'],
    even:['两队实力均衡','让两边打得有来有回，等级可以不填'],
    skill:['同水平优先','相近水平一起打，适合多人分场']
  };
  const singles={
    cycle:['每人交手一遍','先打没遇过的对手，再开始下一循环'],
    skill:['相近水平交手','按评级或本次战绩寻找合适的对手']
  };
  const sources={
    even:{even:'参考已有水平',daily:'先轮换，再参考战绩'},
    skill:{skill:'按评级分场',challenge:'根据本次战绩调整分组'}
  };
  const goalOf=k=>k==='daily'?'even':k==='challenge'?'skill':k;
  const step=(d,icon,label)=>`<button type="button" class="ruleStep" aria-label="${label}" data-step="${d}">${ic(icon)}</button>`;
  const same=cs=>cs.every(v=>v.mode===cs[0].mode&&v.s===cs[0].s&&v.d.slice().sort().join()===cs[0].d.slice().sort().join());
  function courtList(cfg,active,split){
    const n=cfg.courts.length;
    return `<section class="ruleCard ruleCourts">
      <div class="ruleHead"><h3>${ic('live')}场地与玩法</h3>
        <div class="ruleCount">${step(-1,'minus','减少场地')}${select('numCourts',numbers(6,1,' 片'),n,(active?'disabled ':'')+'aria-label="场地数量"')}${step(1,'add','增加场地')}</div></div>
      <div class="ruleTools" id="courtExtras">${check('byCourt','分别设置场地',split)}
        ${active?'':link('copyCourt','沿用 1 号场','repeat')}${active||Rooms.watching()||R.shortage(s)?'':link('recommend','推荐搭配','bolt')}</div>
      <div id="editCourts" data-running="${active?'1':'0'}">${(split?cfg.courts:cfg.courts.slice(0,1)).map((c,i)=>courtForm(i,c)).join('')}</div>
      ${active?info('比赛中暂时不能调整场数、节奏和正在使用的场地。','att'):''}
    </section>`
  }
  const policy=(label,control)=>`<label class="ruleLine"><span>${label}</span>${control}</label>`;
  function body(c,title,active,session,guest=false){
    const split=c.courts.length>1&&(!same(c.courts)||active);
    return `<div class="ruleForm">
      <div class="ruleTitle">
        <label><span class="ruleName">活动名称</span>${txt('title',title)}${ic('edit')}</label>
        ${guest||Rooms.peer()?'':`<details class="ruleMenu"><summary aria-label="模板与帮助">${ic('more')}</summary>
        <div>${link('templates:settings','套用模板','grid')}${link('saveTpl','存为模板','star')}${link('help','使用说明','help')}</div></details>`}
      </div>
      <div class="ruleGrid">
        <div class="ruleColumn">
          ${courtList(c,active,split)}
          ${matchSettings(c)}
        </div>
        <div class="ruleColumn">
          <section class="ruleCard">
            <details id="restRules" class="ruleFold">
              <summary><b>轮休规则</b><span id="restSummary"></span>${ic('down')}</summary>
              <div class="ruleBody">
                ${policy('最多连打',select('max',numbers(Match.original(c)?8:R.MAX_STREAK,1,' 场'),c.max))}
                ${policy('达到上限后',select('rest',rests,c.rest))}
                <label class="ruleLine" id="minsRow"><span>定时休息（分钟）</span><input id="mins" type="number" min="1" max="120" value="${c.mins}"></label>
                <small id="restHelp"></small>
              </div>
            </details>
            ${policy('比赛节奏',select('flow',rhythms,flowKey(c),active?'disabled':''))}
            <div id="jumpRow">${policy('提前开赛后',select('jumpChoice',{ask:'每次询问',keep:'保留全部原对阵',optimize:'优化未锁定的对阵'},session.jumpChoice||'ask'))}</div>
          </section>
          <details class="ruleCard ruleFold" id="moreRules">
            <summary><b>更多规则</b><span id="fairSummary"></span>${ic('down')}</summary>
            <div class="ruleBody">
              ${policy('公平依据',select('fair',fairNames,c.fair))}
              <label class="ruleLine"><span>预计每场（分钟）</span><input type="number" min="1" max="180" value="${c.duration}" id="est"></label>
              <div id="insertRow">${policy('临时单打',select('insertPolicy',{ask:'首次建议时询问',auto:'本次允许自动穿插',off:'保持双打安排'},session.insertPolicy||'ask'))}
              <small>仅安排同意临时单打的球友，独立单打场不受影响。</small>
              <div id="insertLimits"></div></div>
              ${guest?'':`<div id="ruleTies">${link('rules','搭档限制','players')}</div>`}
            </div>
          </details>
          ${guest||Rooms.peer()?'':`<details class="ruleCard ruleFold">
            <summary><b>活动管理</b><span>备份与结束</span>${ic('down')}</summary>
            <div class="actions ruleBody">${btn('backup','导出备份','export','small')}${btn('library','我的活动','folder','small')}${btn('endActivity','结束活动','end','small')}${btn('home','新建活动','add','small')}${btn('clear','清空比赛记录','bin','bad small')}</div>
          </details>`}
        </div>
      </div>
    </div>`
  }
  function impact(source,cfg,options,guest=false){
    const plan=source.plan;
    if(!plan.length||Match.rulesKey(source.cfg||source.config,source.insertPolicy)===Match.rulesKey(cfg,options.insertPolicy||source.insertPolicy))return '';
    const total=plan.reduce((n,r)=>n+(guest?r[2]:r.games).length,0);
    const protectedCount=guest?source.protectedCount:plan.reduce((n,r)=>n+r.games.filter(g=>Fixtures.protectedGame(r,g)).length,0);
    const affected=guest?null:Schedule.impact({...source,cfg,...options});
    const warning=affected?.size?`有 ${affected.size} 场不符合新条件，保存后请核对并修复。`:
      guest?'保存后请核对场地、球员及轮休是否仍符合新规则。':'新规则用于后续排场。要改变原对阵，请在赛程页重新均衡。';
    return `<div class="stack ruleImpact"><p>保留 ${plan.length} 轮、${total} 场待赛对阵${protectedCount?'（其中 '+protectedCount+' 场受保护）':''}。不改进行中和已完赛的记录。</p>${info(warning,affected?.size?'att':'')}</div>`
  }
  function page(){
    return `<div class="rulePage"><div class="ruleHeading"><h1>活动设置</h1>${link('ruleBack','返回现场','right')}</div>
      ${body(s.cfg,s.title,!!live(s).length,s)}
      <div class="ruleSave">${btn('saveSettings','保存设置','check','primary large')}</div>
    </div>`
  }
  function updateCourts(replaceAll=false){
    const area=$('#editCourts'),n=+$('#numCourts').value;
    if(replaceAll)area.keep=[];
    // Return temporary singles selectors to their court before detaching.
    for(const el of $$('#insertLimits [data-limit]'))$('#dwrap'+el.dataset.limit).parentNode.appendChild(el);
    const cache=area.keep||(area.keep=[]);
    const size=$('#byCourt').checked?n:1;
    const cards=$$('#editCourts [data-cform]');
    for(let i=size;i<cards.length;i++){
      cache[i]=cards[i];cards[i].remove()
    }
    for(let i=cards.length;i<size;i++){
      if(cache[i])area.appendChild(cache[i]);
      else area.insertAdjacentHTML('beforeend',courtForm(i,readCourt(0)))
    }
    for(let i=0;i<size;i++)courtVisibility(i);
  }
  const modes=()=>{
    const all=$$('[data-cmode]').map(el=>el.value);
    if($('#numCourts')&&all.length===1)while(all.length<+$('#numCourts').value)all.push(all[0]);
    return all.filter(v=>v!=='off')
  };
  // The landing page and the quick-start dialog share these choices with
  // the full editor. Only show a secondary selector when it is meaningful.
  function quick(cfg,base,id){
    const {singles:only,open,cycle}=Match.config(cfg),solo=only&&open.length===1;
    const k=cfg.pref;
    const items=solo?{cycle:singles.cycle}:only?{...singles,random:['公平抽签']}:main;
    // Imported multi-singles activities can still be on ordinary rotation.
    // Do not advertise a complete cycle unless the scheduler actually enforces it.
    if(only&&!solo&&k==='social')items.social=['均匀轮换','照顾上场机会与换对手，不要求完整循环'];
    const active=cycle?'cycle':only&&goalOf(k)==='even'?'skill':goalOf(k);
    const values=Object.fromEntries(Object.keys(items).map(v=>[v,items[v][0]]));
    if(!solo&&base!=='cycle'&&!owns(Match.presets,base))values[base]=prefs[base];
    if(!owns(values,active))values[active]=prefs[active];
    let sub=sources[active];
    if(only&&sub)sub={skill:'参考已有水平',challenge:'按本次战绩调整',...(!['skill','challenge'].includes(k)?{[k]:k==='daily'?'先轮换，再参考战绩':'参考已有水平（选填）'}:{})};
    const buttons=Object.entries(values).map(([v,name])=>`<button type="button" data-quick="${v}" aria-pressed="${v===active}">${name}</button>`).join('');
    return `<div class="quickGoals" data-quickform="${id}"><b>匹配方式</b>
      <div class="quickOptions">${buttons}</div>
      ${sub?policy('参考方式',select(id,sub,k)) : ''}
      <small>${solo&&active==='cycle'?'单打循环，不看等级。':(items[active]?.[1]||modeNotes[k])}</small></div>`
  }
  function changeQuick(el,k){
    const id=el.closest('[data-quickform]').dataset.quickform;
    if(id==='homePref'){
      const base=(home.custom?.cfg||getTpl(home.tid).cfg).pref;
      home.preference=k===base?'':k;syncHome();save()
    }else{
      $('#quickGoals').selection=k;quickTip()
    }
  }
  function selectGoals(pref,modes){
    const only=modes.length>0&&modes.every(m=>m==='s'),solo=only&&modes.length===1;
    const panel=$('#goals');
    // Preserve the doubles choice while previewing a temporary singles layout.
    if(!only&&pref.value==='cycle'){
      pref.value=panel.doubles||'social';
      $('#prefChange').textContent='双打场已开启，单打循环不再适用。保存后采用'+prefs[pref.value]+'。'
    }else $('#prefChange').textContent='';
    if(!only)panel.doubles=pref.value;
    const p=pref.value,old=Match.original({pref:p});
    const key=only&&!old&&p!=='random'&&(solo||p==='cycle')?'cycle':goalOf(p);
    const choices=only?solo?{cycle:singles.cycle}:{...singles}:main;
    if(only&&!solo&&p==='social')choices.social=['均匀轮换','照顾上场机会与换对手，不要求完整循环'];
    const active=only&&key==='even'?'skill':key;
    const contents=Object.entries(choices).map(([k,[name,txt]])=>`<button type="button" class="ruleOption" data-choice="${k}" aria-pressed="${active===k}">
      <span class="pickDot"></span><span><b>${name}</b><small>${txt}</small></span></button>`).join('');
    const extras=['random',...(!only||!solo&&p==='custom'?['custom']:[]),...(old?[p]:[])];
    const more=extras.map(k=>`<button type="button" data-choice="${k}" aria-pressed="${active===k}">${prefs[k]}</button>`).join('');
    if(panel.rendered!==contents){panel.innerHTML=contents;panel.rendered=contents}
    const extra=$('#moreGoals');
    if(extra.rendered!==more){extra.innerHTML=more;extra.rendered=more}
    const advanced=extras.includes(active);
    if(advanced&&panel.lastGoal!==active)$('#goalMenu').open=true;
    panel.lastGoal=active;
    $('#goalMenu>summary').firstChild.textContent=advanced?'更多匹配方式 · '+prefs[active]:'更多匹配方式';
    const sub=$('#ruleSource'),options=sources[key];
    if(options){
      panel[key]=p;
      const opt=only&&key==='skill'?{skill:'参考已有水平',challenge:'按本次战绩调整'}:only?{even:'已有水平（选填）',daily:'先轮换，再参考战绩'}:options;
      if(sub.dataset.key!==key+only){sub.innerHTML=policy('参考方式',select('ratingSource',opt,p));sub.dataset.key=key+only}
      $('#ratingSource').value=p
    }
    sub.classList.toggle('hide',!options);
    return key
  }
  function update(modes){
    if(!$('#restRules'))return;
    const n=+$('#numCourts').value,split=$('#byCourt').checked&&n>1;
    const d=modes.some(v=>v==='d'),dual=modes.some(v=>v==='d'||v==='a');
    const visible=(el,on)=>{if(el)el.classList.toggle('hide',!on)};
    visible($('#courtExtras'),n>1);
    visible($('#courtExtras [data-act="copyCourt"]'),split);
    visible($('#jumpRow'),$('#flow').value==='flex');
    visible($('#insertRow'),d);visible($('#ruleTies'),dual);
    visible($('#insertLimits'),$('#insertPolicy').value!=='off');
    for(const b of $$('[data-step]'))b.disabled=$('#numCourts').disabled||(+b.dataset.step>0?n>=6:n<=1);
    for(const el of $$('#editCourts [data-cmode]')){
      const i=el.dataset.cmode;
      const preset=$('#preset'+i),owner=$('#dwrap'+i);
      if(preset.value==='custom')owner.custom=$$('[data-dcheck="'+i+'"]').map(v=>v.checked);
      $('#courtName'+i).textContent=split?(+i+1)+' 号场':n>1?'全部场地':'比赛项目';
      const box=$('#swrap'+i);
      if(el.value==='d'){
        $('#slabel'+i).textContent=split?(+i+1)+' 号场单打限制':'临时单打限制';
        if(box.parentNode!==$('#insertLimits'))$('#insertLimits').appendChild(box)
      }else if(box.parentNode!==el.closest('.courtEdit'))el.closest('.courtEdit').appendChild(box);
      visible(box,el.value!=='off');
      visible($('#custom'+i),$('#preset'+i).value==='custom')
    }
    const max=+$('#max').value,rest=$('#rest').value;
    visible($('#minsRow'),rest==='clock');
    $('#restSummary').textContent=max===1?'打一休一':max===2?'最多连打 2 场':'打二休一 · 最多连打 '+max+' 场';
    $('#restHelp').textContent=(rest==='skip'?'原场下一局打完后恢复。':rest==='clock'?'计时结束后恢复资格。':'进入候场不会清零连打次数，实际轮空或休满间隔才重置。')+
      (max>2?'通常打二休一，必要时最多连打 '+max+' 场。':'');
    $('#fairSummary').textContent=fairNames[$('#fair').value];
    const tip=$('#ruleTip');
    tip.textContent='';
    if(!Rooms.watching()&&dual&&$('#pref').value==='social'){
      const list=people(s),v=list.map(p=>p.skill).filter(Boolean);
      if(max===2&&list.length===6&&modes.length===1)tip.textContent='六人连续打双打时，两连打上限会固定轮休搭配，部分对手可能经常重复。想多换人可选最多 3 场。';
      else if(v.length>=4&&Math.max(...v)-Math.min(...v)>=2)tip.textContent='水平差距较大，可以试试「两队实力均衡」。'
    }
  }
  function change(e){
    const el=e.target;if(!el.closest('.ruleForm'))return;
    if(el.dataset.preset!==undefined&&el.value==='custom'){
      const i=el.dataset.preset,list=$('#dwrap'+i).custom;
      if(list)$$('[data-dcheck="'+i+'"]').forEach((v,j)=>v.checked=list[j])
    }
    if(el.id==='ratingSource'){$('#goals')[goalOf(el.value)]=el.value;choose(el.value);return}
    if(el.id==='byCourt'||el.id==='numCourts')updateCourts();
    if(el.id==='pref')syncFactors('select');
    else if(!el.matches('[data-factor],[data-pct]'))syncFactors()
  }
  function choose(k){
    const pref=$('#pref'),panel=$('#goals');
    if(k==='even'||k==='skill')k=panel[k]||k;
    if(pref.value!==k){
      if($('#main').contains(pref))$('#main').dataset.dirty='yes';
      pref.value=k;syncFactors('select')
    }
    if(!['random','custom'].includes(k))$('#goalMenu').open=false
  }
  function resetReview(){
    const review=$('#reviewConfig');
    if(review?.childElementCount){
      review.textContent='';
      $('#modal [data-act="roomSaveSettings"]').textContent='保存设置'
    }
  }
  document.addEventListener('input',e=>{if(e.target.closest('.guestConfig'))resetReview()});
  document.addEventListener('click',e=>{
    const quickButton=e.target.closest('[data-quick]');
    if(quickButton){
      if(quickButton.getAttribute('aria-pressed')!=='true')changeQuick(quickButton,quickButton.dataset.quick);
      return
    }
    const el=e.target.closest('[data-choice],[data-step],.ruleMenu');
    const menu=$('.ruleMenu[open]');
    if(menu&&!menu.contains(e.target))menu.open=false;
    if(!el||el.disabled)return;
    if(el.dataset.choice||el.dataset.step)resetReview();
    if(el.dataset.choice&&el.getAttribute('aria-pressed')!=='true')choose(el.dataset.choice);
    if(el.dataset.step){
      const count=$('#numCourts');
      count.value=+count.value+Number(el.dataset.step);
      count.dispatchEvent(new Event('change',{bubbles:true}))
    }
  });
  return {page,body,impact,quick,changeQuick,modes,selectGoals,update,updateCourts,change}
})();
