'use strict';
const weightTitles=['多换搭档','多换对手','两边实力接近','同场球员水平接近'];
const modeNotes={
  social:'多换搭档和对手，尽量让次数一样多。无需评级，记分不影响匹配。',
  daily:'不用填等级。先轮换，再根据本次赛果逐步调整。',
  even:'有等级就参考，没填也能打。对抗质量接近时优先换人。',
  skill:'先排同水平，组内打熟后偶尔与相邻水平交流。',
  challenge:'等级选填，记录赛果后逐步调整同场人选。',
  custom:'按你设置的比例安排，仍然遵守上场公平和连打上限。',
  random:'公平轮休后抽签，不看等级，搭档与对手可能重复。',
  cycle:'每对符合条件的球友先交手一次，再开始下一循环。',
  legacy:'沿用 1.4 的轮换及实力总和算法。',legacySkill:'沿用 1.4 的实力总和算法。'
};
const effectiveName=c=>Match.config(c).cycle?prefs.cycle:prefs[c.pref];
function weightValues(){
  return $$('[data-pct]').map(el=>/^\d{1,3}$/.test(el.value)&&+el.value<=100?+el.value:NaN)
}
function validateFactors(){
  const values=weightValues();
  const at=values.findIndex(n=>!Number.isFinite(n));
  const total=values.reduce((a,b)=>a+b,0);
  const error=at>=0?'请填 0～100 的整数':total===100?'':total<100?'还差 '+(100-total)+'%':'超出 '+(total-100)+'%';
  $('#weightTotal').textContent=at>=0?'—':total+'%';
  $('#weightHint').textContent=error||'可以直接填写，四项合计 100%。拖动时自动调整其余三项。';
  $('#weightHint').classList.toggle('weightError',!!error);
  const panel=$('#factors');
  panel.partial=!!error;
  if(!error)panel.values=values;
  $$('[data-pct]').forEach((el,i)=>el.setAttribute('aria-invalid',String(!Number.isFinite(values[i]))));
  return error
}
function matchSettings(c){
  // Old modes are retained only for an explicitly imported legacy activity.
  const options={...prefs};
  for(const p of ['legacy','legacySkill'])if(c.pref!==p)delete options[p];
  const values=Match.presets[c.pref]||c.weights||[20,10,30,40];
  return `<section class="ruleCard matchSelect">
    <h3>${ic('shuffle')}匹配方式</h3>
    ${select('pref',options,c.pref,'hidden class="hide" aria-label="匹配方式"')}
    <div id="goals" class="goalList" role="group" aria-label="比赛目标"></div>
    <details id="goalMenu" class="ruleFold"><summary>更多匹配方式${ic('down')}</summary><div id="moreGoals"></div></details>
    <div id="ruleSource"></div>
    <small class="modeNote" id="preferenceNote"></small>
    <small id="ruleTip"></small><small id="prefChange"></small>
    <details id="factors" data-saved="${c.keepWeights?c.weights.join(','):''}" class="factors ruleFold"  ${c.pref==='custom'?'open':''}><summary><span id="advancedLabel">高级匹配设置</span>${ic('down')}</summary>
      <div class="ruleBody">
      <div id="originalWeight"><label>1.4 实力均衡 <output id="oldPercent">${c.balance}%</output>
        <input id="weight" type="range" min="0" max="100" value="${c.balance}"></label></div>
      <div id="fours">${values.map((v,i)=>`<div class="factor"><span>${weightTitles[i]}</span>
        <input data-factor="${i}" type="range" min="0" max="100" step="1" aria-label="${weightTitles[i]}" value="${v}"><output hidden>${v}%</output>
        <label class="pctBox"><input type="text" inputmode="numeric" data-pct="${i}" autocomplete="off" aria-label="${weightTitles[i]}百分比" value="${v}"><span>%</span></label></div>`).join('')}
        <div class="spread"><small>合计 <b id="weightTotal">100%</b></small>${link('restoreFactors','恢复预设','undo')}</div>
        <small id="weightHint" aria-live="polite"></small>
      </div>
        <div id="smartControls"><div id="ratingInfoBox"></div>
          ${check('adapt','智能适应球局',c.adapt!==false)}
          <small id="adaptNote"></small>
          <label>赛果对后续排场的影响${select('formScale',{'auto':'跟随匹配方式',0:'不参考',25:'轻微调整',50:'适度调整',75:'积极调整',100:'主要看现场表现'},c.formScale??'auto','aria-describedby="formNote"')}</label>
          <small id="formNote" aria-live="polite"></small>
        </div></div>
    </details></section>`
}
function formNote(pref,modes,weights){
  const scale=$('#formScale').value;
  if(scale==='0')return '不按胜负调整个人水平。上次分差超过胜方得分的 35% 时，有其他安排就避开原对阵。';
  const pct=scale==='auto'?null:+scale;
  const policy=Match.config({pref,weights,formScale:pct,courts:modes.map(v=>R.court(v))});
  const labels={25:'偶尔根据比赛结果微调',50:'兼顾原有水平和现场表现',75:'连续胜负会更快影响对阵',100:'更重视本次活动的表现'};
  if(pct!==null)return labels[pct]+'。采用本次活动个人调整量的 '+pct+'%，不改自评。';
  if(pref==='daily')return '不看自评。先按轮换开局，随有效赛果增多逐步调整，不记分就不推测实力。';
  const learned=policy.required?'':'缺等级时根据已记赛果逐步判断。';
  return (learned?'评级齐全时':'')+'采用个人调整量的 '+Math.round(policy.scale*100)+'%，最多上下调整 '+policy.cap+' 级。'+learned
}
function syncFactors(change='',active=null){
  if(!$('#pref'))return;
  const pref=$('#pref'),fields=$$('[data-factor]'),boxes=$$('[data-pct]'),panel=$('#factors');
  if(!panel.previous&&panel.dataset.saved)panel.custom=panel.dataset.saved.split(',').map(Number);
  const typing=change==='typed';
  const partial=pref.value==='custom'&&panel.partial&&change!=='select'&&change!=='restore';
  if(typing||partial){
    pref.value='custom';panel.moving=null;
    if(typing){
      const i=+active.dataset.pct;
      if(Number.isFinite(weightValues()[i]))fields[i].value=active.value
    }else if(active)boxes[+active.dataset.factor].value=active.value;
    active=null
  }
  if(active){
    // Keep the same ratio throughout a drag, even at 100% and back.
    if(panel.moving!==active)panel.ratios=panel.values;
    panel.moving=active;
    pref.value='custom'
  }else panel.moving=null;
  if(change==='restore'){
    const base=panel.dataset.base||(panel.values[2]+panel.values[3]?'even':'social');
    panel.partial=false;panel.custom=Match.presets[base].slice();
    fields.forEach((el,i)=>el.value=panel.custom[i])
  }
  const modes=RulesUI.modes();
  const chosen=RulesUI.selectGoals(pref,modes);
  RulesUI.update(modes);
  const p=pref.value,old=Match.original({pref:p});
  const limit=old?8:R.MAX_STREAK,cap=$('#max');
  if(cap&&cap.options.length!==limit){
    const value=Math.min(limit,+cap.value);
    cap.innerHTML=Object.entries(numbers(limit,1,' 场')).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
    cap.value=value
  }
  if(change==='select'&&panel.previous){
    panel.strength=panel.strength||{};
    panel.strength[panel.previous]=$('#formScale').value;
    $('#formScale').value=panel.strength[p]||'auto';
    if(p==='custom'&&panel.custom)fields.forEach((f,i)=>f.value=panel.custom[i])
  }
  panel.previous=p;
  if(Match.presets[p]){
    panel.dataset.base=p;
    fields.forEach((el,i)=>el.value=Match.presets[p][i])
  }
  if(change==='select'){
    if(old)$('#weight').value=p==='legacySkill'?85:18;
    if(p==='custom')panel.open=true;
  }
  $('#oldPercent').textContent=$('#weight').value+'%';
  const list=active?Match.percentages(panel.ratios,+active.dataset.factor,+active.value):fields.map(el=>+el.value);
  if(!typing&&!partial)boxes.forEach((el,i)=>el.value=list[i]);
  fields.forEach((el,i)=>{
    el.value=list[i];
    el.setAttribute('aria-valuetext',list[i]+'%');
    el.nextElementSibling.textContent=list[i]+'%'
  });
  const issue=validateFactors();
  if(p==='custom'&&!issue)panel.custom=list.slice();
  const solo=modes.length===1&&modes[0]==='s'&&!old&&p!=='random';
  const rated=!old&&p!=='cycle'&&p!=='random'&&!solo&&list[2]+list[3]>0;
  const note=p==='daily'&&$('#formScale').value==='0'?'不看自评，已关闭个人调整。按轮换安排。':modeNotes[p];
  $('#preferenceNote').textContent=chosen==='cycle'?(solo?'每两人先交手一次，单场单打无需评级。':'各场合并计算交手，先完成一轮循环。'):p==='social'?'':note+(rated&&Match.requiresGrade(p)?' 需要可比较的等级。':'');
  $('#advancedLabel').textContent=p==='custom'?'自定义匹配比例':old?'旧版设置':'实力与赛果设置';
  panel.classList.toggle('hide',solo||!(rated||p==='custom'||old));
  $('#originalWeight').classList.toggle('hide',!old);
  $('#fours').classList.toggle('hide',p!=='custom');
  $('#smartControls').classList.toggle('hide',!rated);
  $('#ratingInfoBox').innerHTML=rated&&!Rooms.watching()?ratingInfo({...s.cfg,pref:p,weights:list,courts:modes.map(v=>R.court(v))}):'';
  if(rated){
    $('#adaptNote').textContent=!$('#adapt').checked?'关闭额外的球局适配，仍会检查明显失衡的分队。':
      !list[2]?'两边实力接近为 0%，不额外保护两队的实力差。':
      modes.every(v=>v==='s')?'先保证上场公平和轮休，优先安排水平相近的对手。':
      '先保证上场公平和轮休，再挑选势均力敌的对局。对抗水平接近时，按权重换搭档、换对手。';
    $('#formNote').textContent=issue?'先将四项权重调到合计 100%。':formNote(p,modes,list)
  }
}
function readFactors(cfg){
  const issue=validateFactors();
  if(issue&&cfg.pref==='custom'&&!Match.config(cfg).cycle){
    $('#factors').open=true;
    const field=$('[data-pct][aria-invalid=true]')||$('#weightHint');
    field.scrollIntoView({block:'center'});
    throw Error('匹配权重'+issue+'，合计须为 100%')
  }
  cfg.adapt=$('#adapt').checked;
  // Only the custom strategy owns editable percentages.
  if(!issue&&cfg.pref==='custom')cfg.weights=weightValues();
  else if($('#factors').custom)cfg.weights=$('#factors').custom.slice();
  if($('#factors').custom)cfg.keepWeights=true;else delete cfg.keepWeights;
  cfg.formScale=$('#formScale').value==='auto'?null:+$('#formScale').value;
  if(cfg.pref==='custom'&&!cfg.weights.some(Boolean))throw Error('请至少保留一项匹配权重');
  if(cfg.pref==='cycle'&&!Match.config(cfg).singles)throw Error('全循环只适用于全部开放场地都是单打的活动');
  if(!Match.original(cfg))cfg.max=Math.min(R.MAX_STREAK,cfg.max)
}
function betaLabel(x){
  if(x.cycle){
    const c=Planner.singles(s),pct=c.total?Math.round(c.done*100/c.total):0;
    return `<div class="cycleBox"><div class="spread"><b>单打循环 · 第 ${c.round} 轮</b><span>已交手 ${c.done} / ${c.total}</span></div>
      <div class="cycleTrack" role="progressbar" aria-label="单打交手进度" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <small>${!c.total?'没有符合条件的对阵':c.done===c.total?'已完成全员交手，下场开始新循环':'还剩 '+(c.total-c.done)+' 场 · 不按胜负分组'}</small></div>`
  }
  if(x.missing.length)return '';
  const shown=live(s).concat(draft);
  const wide=x.rated&&!x.learning&&shown.some(g=>Match.details(g.teams,g.teams[0].length===1?x.single:x.double,x.sex).span>=2);
  const exchange=shown.some(g=>g.exchange);
  const repeat=x.rated&&draft.some(g=>Match.banned(x,Match.sig(g.teams),ids(g)));
  if(x.ordinary&&x.open.length===1&&x.open[0].mode==='d'&&people(s).length===6&&s.cfg.max===2)
    return `<div class="strategy">${ic('info')}<div>最多连打 2 场时，六人连续开场会固定轮休组合，搭档和对手次数难以同时均匀。</div></div>`;
  if(!x.rated&&!x.old)return '';
  return `<div class="strategy${wide||repeat?' caution':''}">${ic('info')}<div>${esc(Match.describe(x))}${exchange?'。本轮安排了相邻水平交流。':''}${wide?'。受轮休、可用人选或指定对阵限制，本轮有跨 2 级对局。':''}${repeat?'。上次分差较大，请检查锁定和搭档限制。':''}</div>${Rooms.peer()?'':link('analysis','分析')}</div>`
}
function gapText(g,x){
  if(!x.rated||x.missing.length)return '—';
  const m=Match.details(g.teams,g.teams[0].length===1?x.single:x.double,x.sex);
  return m.raw.toFixed(2)+(m.aligned?' · 同性对位差 '+m.offset.toFixed(2):m.raw>=2?' · 跨级':'')+
    ' · 均衡 '+Math.round(m.balance)+'/100'
}
function analysisPanel(){
  return `<details class="panel lab" id="analysis"><summary>${ic('stats')}匹配分析 <em>1.6.3-beta</em></summary><div class="stack" id="analysisBody"></div></details>`
}
function comparison(x){
  if(R.roster(s).length>20)return '<small>1.4 最多支持 20 人，本次不显示旧版试排。</small>';
  if(x.missing.length||R.shortage(s)||s.clock)return '<small>请先补齐名单、等级或完成短休。</small>';
  const now=Date.now(),project=live(s).length?R.project(s,now):{t:copy(s),when:now};
  const sample=project.t;sample.plan=[];
  const legacy=copy(sample);
  if(x.old){
    sample.cfg.pref=legacy.cfg.pref==='legacySkill'?'even':'social';
    sample.cfg.max=Math.min(R.MAX_STREAK,sample.cfg.max);
    if(R.missing(sample))sample.cfg.pref='social'
  }else{
    legacy.cfg.pref=x.rated?'legacySkill':'legacy';
    legacy.cfg.balance=x.rated?85:18
  }
  const compareAs=R.profile(sample);
  const before=R.draw(legacy,project.when),current=R.draw(sample,project.when);
  const view=(heading,rows)=>`<div class="comparison"><b>${heading}</b>${rows.map(g=>`<div><small>${g.c+1} 号场${compareAs.rated&&!compareAs.learning?' · 等级差 '+gapText(g,compareAs):''}</small>${esc(versus(g))}</div>`).join('')||'<small>本次需休息或调整规则</small>'}</div>`;
  return `<h3>同一名单试排</h3><small>同一时刻、规则与历史，忽略预排和手动指定。${live(s).length?'按在场比赛打完且不计比分预测。':''}试排不会修改活动。${compareAs.rated&&!compareAs.learning?'均衡分只比较双方对位，不代表预测胜率。':''}</small>
    <div class="compareGrid">${view('1.4 · '+(legacy.cfg.pref==='legacy'?'换搭档':'实力均衡'),before)}${view('1.6.3-beta · '+effectiveName(sample.cfg),current)}</div>`
}
// Summarize only the confirmed prefix and the actual pending plan.
function ninePreview(x){
  const roster=people(s),allowed=eligible.matches;
  if(!s.plan.length||s.cfg.mode!=='sync'||x.open.length!==1||x.open[0].mode!=='d'||
    roster.length!==6||R.roster(s).length!==6||x.missing.length||!allowed.size)return '';
  const from=s.round-(s.round-1)%9;
  const rows=s.history.filter(g=>g.sync&&g.rnd>=from).concat(live(s));
  for(const row of s.plan){
    if(rows.length===9)break;
    if(row.round!==from+rows.length||row.games.length!==1)return '';
    rows.push({...row.games[0],pause:row.pause})
  }
  const counts={},streak={},used=new Set();
  for(const p of roster)counts[p.id]=streak[p.id]=0;
  let longest=0,complete=0;
  for(const [j,g] of rows.entries()){
    if(g.teams[0].length!==2||ids(g).some(id=>counts[id]==null))return '';
    for(const id of Object.keys(counts)){
      if(!ids(g).includes(+id)){streak[id]=0;continue}
      counts[id]++;streak[id]=g.pause?1:streak[id]+1;
      longest=Math.max(longest,streak[id])
    }
    for(const team of g.teams)if(allowed.has(key(...team)))used.add(key(...team));
    if(!complete&&used.size===allowed.size)complete=from+j
  }
  if(rows.length!==9)return '';
  const n=Object.values(counts),lo=Math.min(...n),hi=Math.max(...n);
  const games=lo===hi?'每人上 '+lo+' 场，轮空 '+(9-lo)+' 轮':'每人上场 '+lo+'～'+hi+' 次';
  const h=x.special.high;
  let detail='';
  if(h&&!x.learning){
    const strength=rows.filter(g=>ids(g).includes(h)).map(g=>g.teams.find(q=>!q.includes(h)).filter(i=>x.base[i]>=x.runnerUp).length);
    detail=`<small>${esc(name(h))} 的 ${strength.length} 场中，${strength.filter(Boolean).length} 场对面至少一人达到 ${x.runnerUp} 级，其中 ${strength.filter(v=>v===2).length} 场两人都达到。</small>`
  }
  return `<div class="distribution summaryNine"><b>九轮试排 · 第 ${from}～${from+8} 轮</b>
    <div>${games}，最多连打 ${longest} 场</div>
    <div>搭档覆盖 ${used.size} / ${allowed.size} 对${complete?' · 第 '+complete+' 轮搭遍':''}</div>
    ${detail}<small>按这 9 轮的赛程计算，改分或调人后会更新。</small></div>`
}
function fillAnalysis(){
  const box=$('#analysisBody');
  if(!box||box.children.length)return;
  const x=R.profile(s),players=R.roster(s),rel=R.relations(s),total=x.count.reduce((a,b)=>a+b,0);
  const pct=(n,d)=>d?Math.round(n/d*100)+'%':'—';
  const pairSet=eligible.matches,opps=new Set(),cycle=x.cycle?Planner.singles(s):null;
  if(cycle)for(const [a,b] of cycle.all)opps.add(key(a,b));
  else for(const k of eligible.opponents)opps.add(k);
  const covered=(set,counts)=>pct([...set].filter(k=>counts[k]).length,set.size);
  const measure=(a,b)=>`<div><small>${a}</small><b>${b}</b></div>`;
  const number=(a,id)=>x.rated&&!x.missing.length&&byId(s,id).status==='ready'?a[id].toFixed(2):'—';
  const tally={};
  if(x.learning)for(const g of s.history){
    if(g.practice||!Form.result(g))continue;
    const col=g.teams[0].length===1?1:0;
    for(const id of ids(g))(tally[id]||(tally[id]=[0,0]))[col]++
  }
  const detail=p=>x.learning?`<td>${tally[p.id]?.[0]||0}</td><td>${tally[p.id]?.[1]||0}</td>`:
    `<td>${number(x.base,p.id)}</td><td>${number(x.double,p.id)}</td><td>${number(x.single,p.id)}</td>`;
  const person=players.map(p=>`<tr><td>${esc(p.name)}</td>${detail(p)}<td>${p.games}</td><td>${p.skips||0}</td><td>${p.rests}</td><td>${p.peak}</td></tr>`).join('');
  const extra=x.learning?'':[x.special.high,x.special.low,...(x.special.duo||[])].filter(Boolean).map(id=>{
    const desc=map=>players.filter(p=>p.id!==id).map(p=>esc(p.name)+' × '+(map[key(id,p.id)]||0)).join('　');
    return `<div class="distribution"><b>${esc(name(id))} · 轮搭分布</b><small>搭档　${desc(rel.pairs)}</small><small>对手　${desc(rel.opps)}</small></div>`
  }).join('');
  const history=s.history.slice().reverse().map(g=>{
    const r=Form.result(g),base=g.baseline;
    let spread='—';
    if(base&&!x.learning){
      const v={},sex={};ids(g).forEach((id,i)=>{v[id]=base.levels[i];sex[id]=base.sex[i]});
      const m=Match.details(g.teams,v,sex);
      spread=m.raw.toFixed(1)+(m.aligned?' · 对位差 '+m.offset.toFixed(1):'')
    }
    return `<tr><td>${g.rnd} / ${g.c+1}</td><td>${esc(versus(g))}</td>${x.learning?'':'<td>'+spread+'</td>'}<td>${Form.text(g.score,'—',' ∶ ')}</td><td>${r?.label||'未评估'}</td></tr>`
  }).join('');
  box.innerHTML=`<p>${esc(Match.describe(x))}。${x.missing.length?esc(Form.warning(x)):''}</p>
    ${s.endedAt?'':ninePreview(x)}
    <div class="labMeasures">${measure('已打搭档覆盖',covered(pairSet,rel.pairs))}${measure('已打对手覆盖',covered(opps,cycle?cycle.count:rel.opps))}${measure('胶着 ≤10%',pct(x.count[0],total))}${measure('失衡 >35%',pct(x.count[3]+x.count[4],total))}</div>
    <small>覆盖率按当前合法组合计算。${total} 场可评估分差，仅记胜负、空白和打平不计入比例。</small>
    ${s.endedAt?'':comparison(x)}
    ${x.learning?'<h3>本场赛果记录</h3><small>下表统计每人已记的有效赛果。单双打分开参考，仅胜负的影响较小。空白、平局不计，不生成个人评级。</small>':
    '<h3>本次活动匹配分</h3><small>仅供本机试排参考，单打和双打分开估计，不改原评级。未开启实力匹配、暂离或退场时不显示个人估分。</small>'}
    <div class="sheet"><table><thead><tr><th>球员</th>${x.learning?'<th>双打已记</th><th>单打已记</th>':'<th>初始</th><th>双打</th><th>单打</th>'}<th>上场</th><th>整轮轮空</th><th>休息段</th><th>最多连打</th></tr></thead><tbody>${person}</tbody></table></div>${extra}
    ${history?`<h3>已完赛对抗质量</h3><div class="sheet"><table><thead><tr><th>轮 / 场</th><th>对阵</th>${x.learning?'':'<th>自评跨度</th>'}<th>赛果</th><th>对抗</th></tr></thead><tbody>${history}</tbody></table></div>`:''}`
}
document.addEventListener('toggle',e=>{
  if(e.target.id==='analysis'&&e.target.open)fillAnalysis()
},true);
function openAnalysis(){
  goPage('stats');$('#analysis').open=true;fillAnalysis();$('#analysis').scrollIntoView({block:'start'})
}
function trial(){
  const use=()=>{
    const cfg=R.defaults();cfg.pref='even';
    const v=R.create('六人轮搭体验',cfg);
    [6,3,3,3,2,2].forEach((level,i)=>R.add(v,{name:'ABCDEF'[i],sex:'M',...asRating('L'+level)}));
    Fixtures.install(v,R.forecast(v,9).out);
    activate(v);toast('已试排 9 轮 · 在赛程查看全部对阵')
  };
  if(hasActivity()||home.raw.trim())return ask('打开六人示例','<p>已保存的活动会保留在历史中。首页尚未提交的名单将被替换。</p>','打开示例',use);
  use()
}
