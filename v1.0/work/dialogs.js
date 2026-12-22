let pending=null;
 function toast(msg){
   clearTimeout(toastTimer);
   if(dlg.open){$('#formError').textContent=msg;return}
   $('#toast').textContent=msg;$('#toast').className='show';
   toastTimer=setTimeout(()=>$('#toast').className='',3400)
 }
 function close(){dlg.close();pending=null;dlg.innerHTML=''}
 function modal(title,body,footer='',wide=false){
   dlg.style.width=wide?'min(690px, 97vw)':'';
   dlg.innerHTML=`<div class="dialoghead"><h2 id="modalTitle">${esc(title)}</h2>${icon('close','关闭','close')}</div><div class="dialogbody">${body}</div><div id="formError" role="alert"></div>${footer?`<div class="dialogfoot">${footer}</div>`:''}`;
   if(!dlg.open)dlg.showModal();
   $('.dialogbody').scrollTop=0;
 }
 const cancel=()=>btn('close','取消');
 const footer=(a,t,k='check')=>cancel()+btn(a,t,k,'primary');
 function ask(t,body,ok,fn,danger=false){
   modal(t,body,cancel()+btn('confirmed',ok,danger?'':'check',danger?'bad':'primary'));pending=fn
 }
 const listBtn=(a,iconId,title,sub)=>`<button data-act="${a}" class="listbtn">${ic(iconId)}<span class="grow"><b>${title}</b><small>${sub}</small></span>${ic('right')}</button>`;
 const field=(t,html)=>`<label>${t}${html}</label>`;
 const newName=()=>`${new Date().getMonth()+1}月${new Date().getDate()}日羽球局`;
 function parseBatch(raw){
   const chunks=raw.split(/[\n,，、;；]+/).map(x=>x.trim().replace(/^\d{1,2}[.、．)]\s*/,'')).filter(Boolean);
   const values=[];
   for(let line of chunks){
     let [name,sex,skill,play,insert]=line.split(/[\s|｜]+/);
     if(sex&&!['男','女','未设','未设置','M','F','U','男生','女生'].includes(sex)){
       for(const label of line.split(/\s+/))values.push({name:label});
       continue
     }
     if(skill&&(!Number.isInteger(+skill)||+skill<0||+skill>10))throw Error('实力请填写 1～10 的整数，不填可用 0');
     values.push({name,sex:({男:'M',女:'F',男生:'M',女生:'F',M:'M',F:'F'})[sex]||'U',skill:+skill||0,play:({单:'s',单打:'s',双:'d',双打:'d'})[play]||'a',insert:insert!=='否'});
   }
   return values
 }
 function checkPlayers(values,existing=[]){
   if(values.length+existing.length>20)throw Error('每个活动最多 20 名球员。请检查是否重复粘贴');
   let all=new Set(existing.map(p=>p.name));
   for(const p of values){
     if(!p.name||p.name.length>16)throw Error('每位球员需填写 1～16 个字符的昵称');
     if(all.has(p.name))throw Error(`“${p.name}”重复，请给同名球友加上区别`);
     all.add(p.name)
   }
 }
 function batchInput(){
   return `<label>粘贴名单<textarea id="raw" rows="5" maxlength="1800" placeholder="陈明 男 6&#10;小夏 女 5&#10;阿杰&#10;小柯"></textarea>
   <small>每行一人，可写“昵称 性别 实力”，也可以用逗号分隔昵称。性别和实力可稍后编辑。</small></label>`
 }
 function newDialog(kind){
   const fresh=kind==='new',replace=kind==='replace';
   if(!fresh&&!replace){modal('批量添加球员',`<div class="stack">${batchInput()}<div id="quickTip" class="minor muted"></div></div>`,footer('batchSave:batch','添加到名单'));return}
   modal(fresh?'新建活动':'换成我的名单',`<div class="stack">
    ${field('活动名称',txt('newTitle',newName()))}
    <div class="two newGroup">${field('人数',select('newCount',numbers(17,4,' 人'),fresh?6:people(s).length))}${field('场地',select('newCourts',numbers(6,1,' 片'),fresh?1:s.cfg.courts.length))}${field('场地模式',select('newMode',{d:'双打',s:'单打',a:'单双打自动'},'d'))}
    ${field('比赛节奏',select('newFlow',modes,s.cfg.mode))}</div>
    ${batchInput()}<small>留空将生成“球友 01”等占位名。粘贴时以实际名单人数为准。</small>
    <div id="quickTip"></div>
    ${check('newInsert','新球员默认接受临时单打（可逐人修改）',true)}
    <small>${s.demo&&!s.history.length?'空白示例会被替换，其他活动不受影响。':'当前活动将自动存入“我的活动”。'}可在设置中逐片调整场地和轮换规则。</small></div>`,footer('batchSave:'+kind,'创建并预览','play'));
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
     if(vals.length&&n>=4&&n<=20)$('#newCount').value=n;
     if(n<4||n>20)throw Error('请输入 4～20 人的完整名单');
     const rec=proposedModes(n,k),d=rec.filter(x=>x==='d').length;
     const fake=R.create();fake.cfg.courts=Array.from({length:k},()=>R.court(m));fake.players=Array.from({length:n},()=>({status:'ready'}));
     const message=R.loadAdvice(fake);
     $('#quickTip').innerHTML=info(`<b>${n} 人 · ${k} 片场</b>　${esc(message||'当前人数可以安排轮休。')}<br>可选搭配　${d} 片双打，${rec.length-d} 片单打${k>rec.length?`，${k-rec.length} 片暂关`:''}。${check('useRec','使用这套推荐搭配',false)}`,message?'att':'');
   }catch(e){$('#quickTip').textContent=e.message}
 }
 function editPlayer(id){
   const p=byId(s,id)||{id:0,name:'',sex:'U',skill:0,play:'a',insert:true};
   const busy=occupied(s).has(p.id);
   modal(id?'编辑球员':'添加球员',`<div class="stack">${field('姓名或昵称',txt('pname',p.name,16,'例如 小林'))}
    <div class="two">${field('性别',select('psex',sexNames,p.sex))}${field('实力',select('plevel',{0:'未设置',...numbers(10,1,' 级')},p.skill))}</div>
    ${field('参与意愿',select('pplay',playNames,p.play))}
    ${check('pinsert','接受临时插入单打',p.insert,p.play==='d'?'disabled':'')}
    <small>实力等级为 1～10，数值越高代表水平越高。未设置时使用在场球友平均水平。</small>
    ${busy?info('修改项目偏好和性别只对之后的排场生效。'):''}
    ${id&&!busy?`<div>${btn('deleteP:'+p.id,'移除球员','bin','small bad')}</div>`:''}</div>`,footer('saveP:'+p.id,id?'保存修改':'加入活动'));
   if(!id)$('#pname').focus()
 }
 function person(id){
   const p=byId(s,id),q=getStatus(p),busy=occupied(s).has(id);
   const actions=busy?info('比赛结束后可安排休息或退场。换错球员可先撤销开场，再调整对阵。'):
   p.status!=='ready'?listBtn('status:'+id+':resume','play',p.status==='away'?'回到候场':'重新加入','按在场球员的进度参与后续轮换'):
   `<div>${q.type==='rest'?listBtn('status:'+id+':clear','play','提前结束休息','由组织者确认已恢复，解除本次连打保护'):''}
   <div class="spread" style="padding:9px 10px"><label>休息分钟<input type="number" id="personalMin" min="1" max="120" value="${s.cfg.mins}" style="max-width:110px"></label>${btn('status:'+id+':clock',p.hold?'重新计时':'定时休息','cup','faint')}</div>
   ${listBtn('status:'+id+':skip','timer','休息一局',`等 ${courtIds(s).includes(p.last)?p.last+1:courtIds(s)[0]+1} 号场接下来的完整一局结束`)}
   ${listBtn('status:'+id+':queue','players','进入候场','不清零连打次数，到达上限仍需轮休')}
   ${listBtn('status:'+id+':away','pause','暂时离开','暂不参与排场，保留个人记录')}
   ${listBtn('status:'+id+':gone','flag','提前退场','本次不再安排，保留历史比赛')}</div>`;
   modal(p.name,`<div class="stack"><div class="row">${avatar(p)}<div class="grow"><b>${playNames[p.play]}</b><br><small>${sexNames[p.sex]} · ${p.skill?'Lv.'+p.skill:'实力未设置'}</small></div>${tag(q.label,q.cl)}</div>
   <div class="two">${metric('已打场次',p.games)}${metric('连续上场',p.streak)}</div>${actions}</div>`,btn('edit:'+id,'编辑信息','edit')+btn('close','完成','','primary'))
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
 function scoreDialog(g,mode){
   const editing=mode==='hist',ending=mode==='finish';
   const part=i=>`<div class="stack center"><div class="bold wraptext">${esc(team(g.teams[i]))}</div><input aria-label="${i?'B':'A'} 队得分" id="score${i}" type="number" inputmode="numeric" min="0" max="999" placeholder="—" value="${g.score?.[i]??''}"><div class="row">${btn('point:'+i+':-1','−')}${btn('point:'+i+':1','＋','','faint')}</div></div>`;
   modal((g.c+1)+' 号场 · '+(ending?'结束本场':'比赛比分'),`<div class="stack">
   <div class="two scoreEntry">${part(0)}${part(1)}</div><p>双方都留空即可跳过比分。只有已结束且填写比分的比赛计入胜负。</p>
   ${link('resetScore','清除比分','undo')}${!editing&&s.cfg.mode==='free'?info('本场结束后重新排人，其他场地继续比赛。'):''}</div>`,
   cancel()+(!ending&&!editing?btn('finishScore:'+g.c,'保存并结束','check','faint'):'')+btn(editing?'histSave:'+g.serial:ending?'finishScore:'+g.c:'saveScore:'+g.c,ending?'确认结束':'保存比分',ending?'check':'save','primary'))
 }
 function getScore(){
   const sv=[$('#score0'),$('#score1')];
   if(sv.every(e=>!e.value&&!e.validity.badInput))return null;
   if(sv.some(e=>!e.value||!e.checkValidity()||!Number.isInteger(+e.value)))throw Error('两队请都填写 0～999 的整数，或全部留空');
   return sv.map(e=>+e.value)
 }
 function launchDialog(games,go){
   const bench=people(s).filter(p=>!games.concat(live(s)).flatMap(ids).includes(p.id));
   const inserted=games.some(x=>x.insert);
   if(!extra&&!inserted)return go();
   ask(extra?'确认放宽连打上限':'确认本次插入单打',
   `<div class="stack">${info(extra?'只对本次开场放宽自动连打限制，球员主动申请的休息仍然有效。':'下局恢复原场地设置。只有接受临时单打的球员会被安排。','att')}
   ${games.map(g=>matchrow(g)).join('')}<p>本次轮休　${bench.map(p=>esc(p.name)).join('、')||'无'}</p></div>`,'确认开场',go)
 }
 function courtMenu(c){
   const active=s.running[c],free=!active&&!s.wave&&!s.clock;
   const g=draft.find(x=>x.c===c);
   modal((c+1)+' 号场 · '+cname(s.cfg.courts[c]),
   `<div>${active?listBtn('score:'+c,'score','记录比分','支持输入分数或逐分累加')+listBtn('end:'+c,'end','结束本场','结算时长并更新轮休情况'):''}
   ${free?listBtn('swap:'+c,'swap','手动排场','指定两队球员或插入单打'):''}
   ${free&&s.cfg.courts[c].mode==='d'&&!s.plan.length?listBtn('insert:'+c,'user',g?.insert?'改回双打':'临时插入单打','仅影响本次对阵，开场时确认'):''}
   ${!active?listBtn('court:'+c,'settings','场地设置','修改项目、组合或临时关闭场地'):''}
   ${listBtn('preview:'+c,'schedule','预览下一场','按预计结束时间安排，开场前会再次检查')}</div>`)
 }
 function library(){
   modal('我的活动',`<div class="stack"><div class="actions">${btn('new','新建活动','add','primary small')}${btn('backup','备份当前','export','small')}${btn('import','导入备份','import','small')}</div>
   ${info('活动保存在当前浏览器。更换设备或移动文件前请先导出备份。')}
   <div class="line"><div class="spread"><b class="wraptext">${esc(s.title)}</b>${tag('当前活动')}</div><small>${date(s.created)} · ${people(s).length} 人 · 已打 ${s.history.length} 场</small></div>
   ${archive.map((a,i)=>`<div class="spread line"><div class="grow"><b class="wraptext">${esc(a.title)}</b><br><small>${date(a.created)} · ${a.players.filter(p=>!p.hidden).length} 人 · 已打 ${a.history.length} 场</small></div>${btn('openArchive:'+i,'打开','','small')}${icon('delArchive:'+i,'删除历史活动','bin')}</div>`).join('')||'<small>新建活动后，上一场正式活动会出现在这里。</small>'}</div>`,btn('close','完成','','primary'))
 }
 function help(){
   modal('羽毛球多人轮转助手',`<div class="stack">
    <h3>第一次使用</h3><p>点“新建活动”，粘贴 4～20 人名单，选择 1～6 片场地。只想快速试用时，直接用示例名单开场。</p>
    <h3>现场换人</h3><p>统一轮次等所有比赛结束再一起换人。各场独立时，点某片场的“结束本场”，只有空场重新排人。下场建议会根据实际结束时间调整。</p>
    <h3>球员与轮休</h3><p>点人名可主动休息、暂离或退场。休息一局要等原场下一局结束。定时休息按分钟计算。候场保留连打次数，真正休息后才清零。建议临时插入单打时，请在开场前确认。</p>
    <h3>自动匹配</h3><p>先检查出勤、项目、性别和搭档限制，再优先安排打得少、等得久的球员。可按场次或时间计算。换搭档模式优先新组合，实力模式缩小两队等级和的差距。</p>
    <h3>记录与备份</h3><p>比分可跳过，赛程页可以补录。上方的“我的活动”可切换活动、导入或导出备份。离线数据只存在本机，建议每次活动后导出备份。</p>
    ${info('大字模式适合投屏。按 Esc 或点“退出大字”即可返回。请使用同一设备、同一个页面操作活动。')}
    <small>羽球轮转助手　v1.0 · 单文件离线版</small></div>`,btn('close','知道了','check','primary'))
 }
