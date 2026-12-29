// Schedule controls share operation payloads between the host and co-managers.
let fixtureFilter='all',filterPlayer=0;
function timeField(g){
  const seconds=g?.manualMs==null?'':Math.round(g.manualMs/1000);
  const tip=g&&!g.recorded&&!g.unclocked?'留空使用实际计时 '+duration(g.end-g.start,false):'留空记为未计时，不估算正式用时';
  return `<label>实际比赛时长（选填）<div class="timerFields">
    <input aria-label="分钟" id="manualMin" type="number" inputmode="numeric" min="0" max="1440" placeholder="—" value="${seconds===''?'':Math.floor(seconds/60)}"> 分
    <input aria-label="秒" id="manualSec" type="number" inputmode="numeric" min="0" max="59" placeholder="—" value="${seconds===''?'':seconds%60}"> 秒
    </div></label><small>${tip}</small>`
}
function readMatchTime(){
  const m=$('#manualMin'),d=$('#manualSec');
  if(!m)return {};
  if(!m.checkValidity()||!d.checkValidity())throw Error('请填写整数分钟和 0～59 秒');
  if(m.value===''&&d.value==='')return {manualMs:null};
  const ms=(Number(m.value)*60+Number(d.value))*1000;
  if(ms<1000||ms>86400000)throw Error('时长需在 1 秒至 24 小时之间，不计时可留空');
  return {manualMs:ms}
}
function readyFixtures(limit=3){
  const options=[];
  if(!Fixtures.flexible(s)||s.clock||s.wave)return options;
  for(const r of s.plan)for(const g of r.games){
    if(!R.validate(s,[g]))options.push([r,g]);
    if(options.length===limit)return options
  }
  return options
}
function liveSummary(){
  const waiting=s.plan.reduce((n,r)=>n+r.games.length,0);
  const now=live(s).length;
  const long=people(s).filter(p=>s.started&&!occupied(s).has(p.id)&&!p.hold&&Friends.time()-p.idle>=2*s.cfg.duration*MIN).sort((a,b)=>a.idle-b.idle);
  const me=Friends.self?.(),next=me&&s.plan.find(r=>r.games.some(g=>ids(g).includes(me.id)));
  const playing=me&&live(s).find(g=>ids(g).includes(me.id));
  const ready=me&&draft.find(g=>ids(g).includes(me.id));
  const findNext=player=>{
    const r=s.plan.find(q=>q.games.some(g=>ids(g).includes(player.id)));
    const match=r?.games.find(g=>ids(g).includes(player.id));
    return r?'第 '+r.round+' 轮 · '+(match.c+1)+' 号场':''
  };
  const readyNow=Fixtures.flexible(s)&&s.plan.length&&(now||planIssue||s.plan[0].games.some(g=>g.deferred))?
    readyFixtures().filter(([r,g])=>r!==s.plan[0]||now||g.deferred):[];
  const mine=me?(playing?'我在 '+(playing.c+1)+' 号场比赛':me.status!=='ready'?me.status==='gone'?'我已退场':'我暂时离开':me.hold?.type==='clock'?'我还需休息 '+left(me.hold.until):me.hold?'我在等 '+(me.hold.c+1)+' 号场休完一局':ready?'我在 '+(ready.c+1)+' 号场待上场':next?'我的待赛 · '+findNext(me):'我在候场'):'';
  return `<div class="schedulePulse">${s.history.length||now||waiting?link('fxAll','已完成 '+s.history.length+'　进行中 '+now+(waiting?'　待赛 '+waiting:''),'schedule'):''}
    ${mine?'<b>'+mine+'</b>':''}${long.length?'<small>等候较久　'+long.slice(0,3).map(p=>esc(p.name)+' '+duration(Friends.time()-p.idle)+(findNext(p)?'（'+findNext(p)+'）':'')).join('、')+'</small>':''}
    ${readyNow.length?`<div class="readyShortcut"><small>现在可开</small>${readyNow.map(([r,g])=>link('fxPlay:'+g.fid,'第 '+r.round+' 轮 · '+(g.c+1)+' 号场','play')).join('')}</div>`:''}</div>`
}
function policyFields(){
  return `<div class="choiceBox"><b>后续对阵如何处理</b>
    <label><input type="radio" name="policy" value="keep" checked>保留全部原对阵 · 推荐</label>
    <label><input type="radio" name="policy" value="optimize">按赛果优化后续未锁定对阵</label>
    <small>${Match.config(s.cfg).cycle?'只调整剩余交手顺序':Match.config(s.cfg).rated?'参考本次有效赛果分队':'根据实际上场情况均衡搭档和对手'}，暂缓和手动确认的对阵会保留。</small>
    <label><input type="checkbox" id="rememberJump">本次活动记住选择</label></div>`
}
function insertFields(){
  return `<div class="choiceBox"><b>本场包含临时单打</b><small>只安排同意的球友。之后仍保留原来的双打场设置。</small>
    <label><input type="radio" name="insertPolicy" value="auto" checked>本次活动允许自动穿插</label>
    <label><input type="radio" name="insertPolicy" value="once">仅本场允许</label>${link('fxPolicy:off','保持双打安排')}</div>`
}
function insertDialog(games,go){
  const bench=benchNames(games.concat(live(s)));
  ask('确认本次插入单打',`<div class="stack">${games.map(g=>matchrow(g)).join('')}<p>本次休息　${bench.map(esc).join('、')||'无人'}</p>
    ${mixAdvice()}${insertFields()}</div>`,'确认开场',()=>go($('input[name=insertPolicy]:checked').value))
}
function mixAdvice(){
  if(R.courtIds(s).length!==1||people(s).length>7||live(s).length)return '';
  const n=Math.min(9,s.plan.length||7),t=copy(s);
  t.plan=[];delete t.plannedThrough;t.insertPolicy='auto';
  const yes=R.forecast(t,n).out;t.insertPolicy='off';const no=R.forecast(t,n).out;
  if(yes.length!==n)return '';
  const a=Schedule.inspect(t,yes),b=no.length===n?Schedule.inspect(t,no):null;
  if(!a.singles)return '';
  return info('按现有名单预估 '+n+' 轮可排 '+a.doubles+' 场双打、'+a.singles+' 场单打。'+
    (s.cfg.fair==='games'&&b&&b.gap>a.gap?'预计累计场次差由 '+b.gap+' 缩至 '+a.gap+' 场。':''))
}
function recordDialog(g,payload,c){
  const inserted=g.insert&&s.insertPolicy!=='auto';
  ask('补记完赛',`<div class="stack"><b>${payload?'第 '+Fixtures.locate(s,g.fid).r.round+' 轮 · ':''}${g.c+1} 号场 · ${esc(matchType(g))}</b>
    ${scoreFields(g.teams.map(t=>team(t)),null)}${link('resetScore','不记赛果','undo')}
    ${timeField()}<small>按本次确认顺序记入轮休和统计。留空比分也可以完赛。</small>
    ${payload?.askJump?policyFields():''}${inserted?insertFields():''}</div>`,'确认完赛',()=>{
      const result={score:getScore(),...readMatchTime(),insertPolicy:$('input[name=insertPolicy]:checked')?.value};
      if(payload)return commitFixtures({...payload,record:true,...result});
      perform('complete',{c,...result})
    })
}
function commitFixtures(v){
  const {askJump,...data}=v;
  if(askJump){data.policy=$('input[name=policy]:checked').value;data.remember=$('#rememberJump').checked}
  if($('input[name=insertPolicy]:checked'))data.insertPolicy=$('input[name=insertPolicy]:checked').value;
  return perform('fixtureStart',data)
}
function launchFixtures(games,record=false,whole=false,alt=null,relax=false){
  const refs=games.map(Fixtures.token),items=Fixtures.read(s,refs),r=items[0].r;
  const picked=items.map(x=>({...x.g,c:alt??x.g.c})),jump=r!==s.plan[0];
  const v={refs,whole,extra:relax,c:alt,askJump:jump&&!s.jumpChoice};
  const why=R.validate(s,picked,relax);
  if(why||picked.some(g=>g.insert&&s.insertPolicy==='off')){
    const action=record?'fxLog':'fxPlay';
    const good=picked.filter(g=>!R.validate(s,[g])&&!(g.insert&&s.insertPolicy==='off'));
    const conflicts=picked.filter(g=>!good.includes(g)).map(g=>{
      const hold=ids(g).map(id=>byId(s,id)?.hold).find(h=>h?.type==='clock');
      return `<div>${g.c+1} 号场 · ${esc(R.validate(s,[g])||'已关闭穿插单打')} ${hold?left(hold.until):''}</div>`
    });
    const g=picked[0],others=picked.length===1?Schedule.choices(s,g).filter(a=>a.c!==g.c):[];
    const relaxOK=!Rooms.peer()&&!relax&&s.cfg.max<R.MAX_STREAK&&!R.validate(s,picked,true)&&why;
    const ready=readyFixtures();
    return modal('这场还不能开始',`<div class="stack">${info(conflicts.join('')||esc(why),'att')}
      ${good.length&&whole?btn('fxPartial:'+r.round,'只开始可用场地 · '+good.length+' 片','play','primary'):''}
      ${others.map(a=>btn(action+':'+g.fid+':'+a.c,'改到 '+(a.c+1)+' 号场','repeat')).join('')}
      ${relaxOK?btn((record?'fxRelaxLog':'fxRelax')+':'+g.fid+':'+(whole?'all':'one'),'本次放宽一场连打上限','cup'):''}
      ${ready.length?'<small>其他可立即开始的对阵</small>'+ready.map(([row,x])=>listBtn('fxPlay:'+x.fid,'play','第 '+row.round+' 轮 · '+(x.c+1)+' 号场',esc(versus(x)))).join(''):''}
      ${link('fxRepair','检查并修复赛程','shuffle')}</div>`,btn('close','返回'))
  }
  if(record)return recordDialog(picked[0],v);
  const inserted=picked.some(g=>g.insert)&&s.insertPolicy!=='auto';
  const x=R.profile(s),repeat=x.rated&&picked.some(g=>Match.banned(x,Match.sig(g.teams),ids(g)));
  if(!v.askJump&&!inserted&&!repeat&&!relax&&alt==null)return commitFixtures(v);
  const bench=benchNames(picked.concat(live(s)));
  ask((jump?'提前开始':'开始')+'第 '+r.round+' 轮',`<div class="stack">${picked.map(g=>matchrow(g)).join('')}
    <small>本次场边　${bench.map(esc).join('、')||'无人'}</small>
    ${jump?info('前面还有 '+s.plan.slice(0,s.plan.indexOf(r)).reduce((n,a)=>n+a.games.length,0)+' 场待赛，会标记为暂缓，之后可随时补打。'):''}
    ${relax?info('仅本场放宽一次，主动休息仍受保护。请确认球友体力允许。','att'):''}
    ${repeat?info('上次交手分差超过 35%，可以返回调整。','att'):''}
    ${v.askJump?policyFields():''}${inserted?mixAdvice()+insertFields():''}</div>`,'确认开场',()=>commitFixtures(v))
}
function repairDialog(){
  if(!s.plan.length)throw Error('目前没有待赛对阵');
  const bad=Schedule.impact(s),total=s.plan.reduce((a,r)=>a+r.games.length,0),clock=s.cfg.fair==='time';
  const item=(key,label)=>{
    const a=Schedule.repair(s,key);
    if(a.error)return '<div><b>'+label+'</b><small class="repairError">'+esc(a.error)+'</small></div>';
    const calc=Schedule.inspect(s,a.out);
    return listBtn('fxApply:'+key,'shuffle',label,clock?'预计时长差 '+duration(calc.timeGap):'预计每人 '+calc.min+'～'+calc.max+' 场 · 相差 '+calc.gap+' 场')
  };
  const blocked=Array.from(bad.keys()).slice(0,4).map(id=>{
    const {r,g}=Fixtures.locate(s,id);
    return '<div>第 '+r.round+' 轮 · '+(g.c+1)+' 号场　'+esc(bad.get(id).why)+' '+link('fxMore:'+id,'查看')+'</div>'
  });
  modal('调整剩余赛程',`<div class="stack"><h3>待赛 ${total} 场 · 直接影响 ${bad.size} 场</h3>${blocked.join('')}
    <small>已公布对阵时可只修复受影响的场次。希望重新均衡场次时，可调整所有未锁定对阵。暂缓、锁定和手动确认的比赛受保护。</small>
    ${bad.size?item('affected','仅修复受影响的 '+bad.size+' 场'):''}
    ${item('all','重新均衡全部未锁定赛程')}
    ${listBtn('close','check','保留原表，稍后处理','不能直接开始的对阵会标记为待调整')}</div>`)
}
function fixtureMore(id){
  const {r,g}=Fixtures.locate(s,id),i=s.plan.indexOf(r),flex=Fixtures.flexible(s);
  const players=ids(g).map(k=>byId(s,k));
  const why=Schedule.impact(s).get(id)?.why;
  const status=players.map(p=>`<span>${esc(p.name)} · ${p.games} 场 · 连打 ${p.streak}</span>`).join('');
  const notes=[fairNames[s.cfg.fair],Match.names[s.cfg.pref],g.insert?'临时穿插单打':matchType(g)];
  modal('第 '+r.round+' 轮 · '+(g.c+1)+' 号场',`<div class="stack">${matchrow(g)}${why?info(esc(why),'att'):''}
   ${flex?listBtn('fxLog:'+id,'score','补记完赛','可选填比分、胜方和实际时长'):''}
   ${!g.locked&&!r.locked&&s.cfg.courts[g.c]?.mode!=='off'&&s.cfg.courts[g.c]?listBtn('editPlan:'+i+':'+g.c,'swap','调整本场对阵','保存后保护手动调整'):''}
   ${r.locked?listBtn('lock:'+i,'unlock','解除整轮锁定','先解除整轮保护再单独调整'):
    (flex?listBtn('fxDefer:'+id,'timer',g.deferred?'恢复待赛':'暂缓比赛','保留原对阵，不计入休息'):'')+
    listBtn('fxLock:'+id,g.locked||g.manual?'unlock':'lock',g.locked||g.manual?'解除本场保护':'锁定本场',g.deferred?'解除保护时也会取消暂缓':'不影响实际开赛顺序')}
   <details class="fxDetails"><summary>查看安排原因</summary><div class="stack"><b>${notes.join(' · ')}</b>${status}
     <small>这是当前已打记录，开赛时重新核对上场资格、连打、意愿和搭档限制。${g.manual?'该场由现场人员手动指定。':g.deferred?'原定对阵已暂缓保留。':Match.config(s.cfg).ordinary?'同等上场机会下优先平衡搭档和对手次数。':'结合当前匹配规则安排。'}</small></div></details></div>`,btn('close','返回'))
}
function fixtureAction(a,b,d){
  if(a==='fxAll'){scheduleView='all';fixtureFilter='all';return goPage('schedule')}
  if(a==='fxCompare')return compareCaps();
  if(a==='fxRepair')return repairDialog();
  if(a==='fxApply')return perform('repair',{scope:b});
  if(a==='fxPolicy')return perform('policy',{choice:b});
  if(a==='fxTail')return perform('tail',{n:+b});
  if(a==='fxFilter'){
    if(b==='mine'&&!Friends.self?.()&&!d){
      modal('我的对阵',field('选择球员',select('myPlayer',Object.fromEntries(s.players.filter(p=>!p.hidden||p.games).map(p=>[p.id,p.name])),filterPlayer)),footer('fxFilter:mine:pick','查看'));
      return
    }
    if(b==='mine')filterPlayer=Friends.self?.()?.id||+$('#myPlayer').value;
    if(d)close();fixtureFilter=b;render();return
  }
  if(a==='fxWave'||a==='fxPartial'){
    const r=s.plan.find(x=>x.round===+b);if(!r)throw Error('请核对最新赛程');
    const valid=a==='fxWave'?r.games:r.games.filter(g=>!R.validate(s,[g])&&!(g.insert&&s.insertPolicy==='off'));
    return launchFixtures(valid,false,a==='fxWave')
  }
  const {r,g}=Fixtures.locate(s,+b);
  if(a==='fxMore')return fixtureMore(+b);
  if(a==='fxLock'||a==='fxDefer')return perform('slot',{ref:Fixtures.token(g),action:a==='fxDefer'?'defer':g.locked||g.manual?'release':'lock'});
  if(a==='fxPlay'||a==='fxLog')return launchFixtures([g],a==='fxLog',false,d==null?null:Number(d));
  if(a==='fxRelax'||a==='fxRelaxLog')return launchFixtures(d==='all'?r.games:[g],a==='fxRelaxLog',d==='all',null,true)
}
function planHealth(){
  if(!s.plan.length)return '';
  const x=Schedule.inspect(s),bad=Schedule.impact(s),fmt=m=>m.total?Math.round(100*m.used/m.total)+'%':'—';
  const problem=bad.size?tag('待调整 '+bad.size+' 场','orange'):'';
  const types={},onlyMixed=R.courtIds(s).every(i=>{
    const q=s.cfg.courts[i];return q.mode==='d'&&q.d.length===1&&q.d[0]==='XX'
  });
  for(const r of s.plan)for(const g of r.games){
    const k=matchType({...g,insert:false});types[k]=(types[k]||0)+1
  }
  const required=onlyMixed?['M','F'].filter(sex=>people(s).filter(p=>p.sex===sex&&p.play!=='s').length===2):[];
  const explanation=required.map(sex=>'只有两名'+(sex==='M'?'男':'女')+'生可打混双，参加混双时两人必须互为对手。').join('');
  const rule=R.constraints(s);
  return `<div class="panel reviewPanel"><div class="spread wrap"><details class="fxDetails grow">
   <summary><span>排场体检　${x.min===x.max?x.max:x.min+'～'+x.max} 场 / 人${problem}</span></summary>
   <div class="forecastGrid"><div>累计场次差<b>${x.gap} 场</b></div><div>预计最长连打<b>${x.peak} 场</b></div>
   <div>搭档覆盖<b>${fmt(x.pairs)}</b></div><div>对手覆盖<b>${fmt(x.opponents)}</b></div>
   <div>余下单打<b>${x.singles} 场</b></div><div>余下双打<b>${x.doubles} 场</b></div></div>
   <small>待赛　${Object.entries(types).map(([type,n])=>type+' '+n+' 场').join(' · ')}</small>
   ${x.pairs.total?`<small>搭档次数差 ${x.pairs.gap} · 对手次数差 ${x.opponents.gap}　按同类关系比较</small>`:''}
   ${explanation?info(explanation):''}
   <small>包含已打、进行中和预排，按原顺序估算。${bad.size?'请先处理无法上场的对阵。':''}${s.cfg.fair==='time'?'预计累计时长差 '+duration(x.timeGap)+'。':''}${esc(rule)}</small>
   ${s.cfg.max===2&&!bad.size&&s.plan.length<=30?link('fxCompare','对比最多连打 3 场','stats'):''}
   </details>${link('fxRepair','调整赛程','shuffle')}</div></div>`
}
function compareCaps(){
  const t=copy(s);t.cfg.max=3;
  const alt=Schedule.repair(t,'all');
  if(alt.error)throw Error(alt.error);
  const a=Schedule.inspect(s),b=Schedule.inspect(t,alt.out);
  const line=(title,k)=>'<div class="spread"><span>'+title+'</span><b>'+a[k]+' → '+b[k]+'</b></div>';
  modal('对比连打上限 · 2 场与 3 场',`<div class="stack">${line('累计场次差','gap')}${line('最长连打','peak')}${line('三连打人次','third')}
    <p>搭档次数差 ${a.pairs.gap} → ${b.pairs.gap}，对手次数差 ${a.opponents.gap} → ${b.opponents.gap}。</p>
    <small>同一名单、已赛数据和保护范围。仅试算，不会更改已有设置或对阵。</small></div>`,btn('close','知道了'))
}
function filterStrip(){
  const items=[['all','全部'],['wait','待赛'],['live','进行中'],['done','已完成'],['mine',fixtureFilter==='mine'?'我的 · '+esc(name(filterPlayer)):'我的']];
  return `<div class="fixtureFilters" role="group" aria-label="按比赛状态或球员筛选">${items.map(([id,label])=>`<button data-act="fxFilter:${id}" aria-pressed="${fixtureFilter===id}">${label}</button>`).join('')}</div>`
}
function expandedAgenda(){
  const all=scheduleView==='all',filter=all?fixtureFilter:'all',flex=Fixtures.flexible(s);
  const active=live(s),pendingCount=s.plan.reduce((n,r)=>n+r.games.length,0),bad=Schedule.impact(s);
  const visible=(g,k)=>filter==='all'||filter===k||filter==='mine'&&ids(g).includes(filterPlayer);
  const any=filter==='all';
  let now='',later='',past='',next=false;
  const showDefault=any&&(!flex||!s.plan.length&&!active.some(g=>g.flex));
  if(showDefault){
    const partial=s.wave?s.history.filter(g=>g.sync&&g.rnd===s.round&&g.start===s.wave.start&&s.wave.cs.includes(g.c)):[];
    now=R.shortage(s)&&!active.length?rosterPrompt():localCurrent(s.cfg.mode==='sync',active,partial,s.plan[0],true)
  }else{
    const playing=active.filter(g=>visible(g,'live'));
    if(playing.length)now=fixtureBlock('比赛中 · '+playing.length+' 场',playing.map(g=>localFixture(g,'live',
      btn('score:'+g.c,'记比分','score','small')+btn('finishNow:'+g.c+':'+g.serial,'标记完赛','check','small primary'),
      '原第 '+g.rnd+' 轮 · 实际第 '+g.serial+' 场')).join(''),playing.length>1&&any?btn('endAll','全部结束','check','small'):'','now','agendaNow');
    if(!s.plan.length&&!active.length&&any)now=localCurrent(s.cfg.mode==='sync',[],[],null,all)
  }
  const current=!active.length&&!s.wave?s.plan[0]:null;
  for(const [i,r] of s.plan.entries()){
    if(showDefault&&current===r||!all&&current!==r)continue;
    const included=r.games.filter(g=>visible(g,'wait'));
    if(!included.length)continue;
    const first=current===r;
    const controls=planActions(i)+(flex&&r.games.length>1&&any?btn('fxWave:'+r.round,'整轮开始','play','small primary'):'');
    const title='第 '+r.round+' 轮'+(r.locked?tag('已锁定'):'')+(r.pause?tag('先短休','orange'):'');
    const rows=included.map(g=>{
      const state=bad.has(g.fid)?'hold':g.deferred?'deferred':first?'ready':'future';
      const go=flex?btn('fxPlay:'+g.fid,'开始比赛','play','small primary'):editFixture(i,g);
      const details=[g.manual?'手动':'',g.locked?'已锁定':'',bad.get(g.fid)?.why||''].filter(Boolean).join(' · ');
      return localFixture(g,state,go+icon('fxMore:'+g.fid,'更多操作','more'),details)
    }).join('');
    const anchor=first?'agendaNow':!next?'agendaNext':'';
    if(!first)next=true;
    later+=fixtureBlock(title,rows,controls,first?'now':'later',anchor,fixtureBench(benchNames(r.games),'计划轮休'))
  }
  if(all){
    const completed=s.history.filter(g=>visible(g,'done')&&!(showDefault&&s.wave&&g.sync&&g.rnd===s.round&&g.start===s.wave.start&&s.wave.cs.includes(g.c))).slice().sort((a,b)=>b.serial-a.serial);
    if(completed.length)past=fixtureBlock('已完赛 · '+completed.length+' 场',completed.map(g=>localDone(g)).join(''),link('agendaJump:now','回到当前','live'),'playedBox','agendaPast')
  }
  const empty=!now&&!later&&!past;
  const intro=all&&!flex&&s.plan.length?link('mode','想先打后面的比赛？开启自由开赛','play'):'';
  const tools=agendaControls(),n=afterSchedule()?0:(s.plan.length?pendingCount:draft.length)+active.length;
  return pageHead('赛程',rhythms[flowKey(s.cfg)]+' · 已完成 '+s.history.length+' 场',(canUndo()?icon('undo','撤销上一步','undo'):'')+btn('exportMenu','导出与分享','share','small'))+
    `<div class="stack agenda"><div class="agendaTop">${agendaSwitch(scheduleView)}${tools}</div>
    ${agendaHeader(s.history.length,n,next,scheduleView)}
    ${all?filterStrip()+intro+(any?planHealth():''):''}
    ${afterSchedule()&&!R.shortage(s)?completedNotice():''}
    ${now}${later}${past}${empty?info('当前没有符合条件的比赛'):''}
    ${!all&&flex&&s.plan.length?btn('scheduleView:all','选择其他场次','schedule','faint'):''}
    ${s.clock&&!showDefault?info('集体短休中　'+left(s.clock)+'　'+link('unpause','结束短休')):''}
    </div>`
}
