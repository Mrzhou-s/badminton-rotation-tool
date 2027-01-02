function download(blob,filename){
   const a=document.createElement('a');
   a.href=URL.createObjectURL(blob);a.download=filename.replace(/[\\/:*?"<>|]/g,'_');
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 const activityFormat='羽球轮转助手-1.6.3-beta',templateFormat='羽球轮转模板-1.6.3-beta';
 function backupObject(){
   return {format:activityFormat,saved:Date.now(),activity:s,preview:manual&&!extra?draft:null}
 }
 const weixin=()=>/MicroMessenger/i.test(navigator.userAgent);
 function jsonDownload(data,title){
   download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),title+'-BRT-v1.6.3-beta.json')
 }
 function backup(force=false){
   if(!hasActivity())throw Error('请先创建活动');
   if(weixin()&&!force)return textBackup();
   jsonDownload(backupObject(),s.title+'-活动备份');
   close();toast('已生成活动备份，若下载受限可改用文本备份')
 }
 function downloadTpl(t){
   const data={format:templateFormat,template:t};
   if(weixin())return textBackup(data);
   jsonDownload(data,t.label+'-轮转模板');close();toast('已生成模板备份')
 }
 const collectionFormat='羽球轮转资料-1.6.3-beta';
 function collectionBackup(asText=false){
   if(!hasActivity()&&!templates.length&&!archive.length)throw Error('还没有可备份的活动或模板');
   const data={format:collectionFormat,saved:Date.now(),current:hasActivity()?s:null,preview:manual&&!extra?draft:null,archive,templates};
   if(asText||weixin())return textBackup(data);
   jsonDownload(data,'羽球轮转助手-全部资料');close();toast('已生成全部资料备份')
 }
 function validatePreview(games){
   if(!Array.isArray(games)||games.length>6||games.some(g=>!Number.isInteger(g.c)||!CoPlay.validTeams(g.teams,Number.isSafeInteger)))throw Error('手动对阵格式有误')
 }
 function restorePreview(value){
   if(!Array.isArray(value)||!value.length||s.wave||s.endedAt)return;
   try{
     validatePreview(value);
     if(!R.validate(s,value)){draft=value;manual=true;changed=false;save();render()}
   }catch{}
 }
 function restoreCollection(data){
   if(hasRunning()&&data.current)throw Error('请先结束当前比赛，再恢复这份资料');
   if(!Array.isArray(data.templates)||data.templates.length>50||!Array.isArray(data.archive))throw Error('这份资料缺少活动列表或模板列表');
   const current=data.current?validateData(data.current):null;
   const past=data.archive.map(a=>validateData(a));
   if(past.some(a=>live(a).length))throw Error('历史活动中不应有正在进行的比赛，请检查备份');
   if(!current&&!past.length&&!data.templates.length)throw Error('这份备份中没有活动或模板');
   const seen=new Set(templates.map(t=>t.label)),extraTemplates=[];
   let identical=0,renamed=0;
   for(const item of data.templates){
     const t=validateTemplate(item);
     if(templates.concat(extraTemplates).some(a=>a.label===t.label&&JSON.stringify({...a,id:''})===JSON.stringify({...t,id:''}))){identical++;continue}
     const base=t.label;let suffix=2;
     while(seen.has(t.label))t.label=base.slice(0,25)+' ('+(suffix++)+')';
     if(t.label!==base)renamed++;
     t.id=R.uid();seen.add(t.label);extraTemplates.push(t)
   }
   if(templates.length+extraTemplates.length>50)throw Error('合并后超过 50 个模板。请先备份并清理不用的模板');
   const count=Number(!!current)+past.length;
   const summary=(count?'导入 '+count+' 个活动副本。':'')+'添加 '+extraTemplates.length+' 个模板。'+(identical?'相同模板跳过 '+identical+' 个。':'')+(renamed?'重名模板自动改名 '+renamed+' 个。':'');
   ask('恢复全部资料',`<div class="stack"><p>${summary}</p>${current?`<p>将打开「${esc(current.title)}」。${hasActivity()?'原活动会保留在历史中。':''}${page==='home'&&home.raw.trim()?'首页未提交的名单会被替换。':''}</p>`:''}<small>本机的历史和已有模板都会保留。再次导入同一份资料会生成新的活动副本。</small></div>`,'确认恢复',()=>{
     for(const a of past)a.id=R.uid();
     archive=past.concat(archive);templates=extraTemplates.concat(templates);
     if(current){
       current.id=R.uid();R.tick(current);activate(current);restorePreview(data.preview)
     }else{close();save();render()}
     toast(unsafe?'资料已载入，但浏览器未能保存。请保留原备份。':'资料已恢复')
   })
 }
 function validateData(a){
   const valid=(x,msg='备份内容不完整或格式不兼容')=>{if(!x)throw Error(msg)};
   const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
   const one=(v,o)=>typeof v==='string'&&owns(o,v);
   const str=(v,n)=>typeof v==='string'&&v.trim().length&&v.length<=n;
   const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
   valid(obj(a)&&[1,11,12,13].includes(a.version)&&str(a.title,32)&&str(a.id,100)&&int(a.created)&&int(a.updated)&&int(a.started)&&int(a.round,1)&&int(a.serial,1)&&int(a.next,1)&&int(a.seed)&&typeof a.demo==='boolean');
   valid(Array.isArray(a.players)&&a.players.length<=500&&a.players.every(obj)&&R.roster(a).length<=R.MAX_PLAYERS);
   valid(Array.isArray(a.history)&&a.history.length<=20000&&obj(a.running)&&obj(a.rules)&&Array.isArray(a.plan)&&a.plan.length<=R.MAX_PAIRS&&obj(a.cfg));
   const cfg=a.cfg;
   if(cfg.openStart==null)cfg.openStart=false;
   valid(typeof cfg.openStart==='boolean'&&(!cfg.openStart||cfg.mode==='sync'));
   valid(a.mixOrigin==null||int(a.mixOrigin));
   valid(a.nextMatch==null||int(a.nextMatch,1,1e9));
   valid(a.plannedThrough==null||int(a.plannedThrough,1));
   valid(a.insertPolicy==null||['auto','off'].includes(a.insertPolicy));
   for(const opt of [a.followPlan,a.jumpChoice])valid(opt==null||['keep','optimize'].includes(opt));
   if(cfg.weights===undefined){
     if(cfg.pref==='skill')cfg.pref='legacySkill';
     if(cfg.pref==='social')cfg.pref='legacy';
     Object.assign(cfg,{weights:[20,10,30,40],adapt:true,formScale:null})
   }
   valid(Array.isArray(cfg.weights)&&cfg.weights.length===4&&cfg.weights.every(w=>int(w,0,100))&&cfg.weights.some(Boolean));
   cfg.weights=Match.percentages(cfg.weights);
   if(cfg.keepWeights!==true)delete cfg.keepWeights;
   valid(typeof cfg.adapt==='boolean'&&[null,0,25,50,75,100].includes(cfg.formScale));
   valid(Array.isArray(cfg.courts)&&cfg.courts.length>=1&&cfg.courts.length<=6&&one(cfg.pref,prefs)&&one(cfg.fair,fairNames)&&one(cfg.mode,modes)&&one(cfg.rest,rests)&&int(cfg.max,1,8)&&int(cfg.mins,1,120)&&int(cfg.balance,0,100)&&int(cfg.duration,1,180));
   cfg.courts.forEach(c=>valid(one(c.mode,cmodes)&&one(c.s,singles)&&Array.isArray(c.d)&&c.d.length&&c.d.length<=6&&c.d.every(d=>d==='*'||one(d,doubles))));
   valid(courtIds(a).length>0&&cfg.courts.every(c=>new Set(c.d).size===c.d.length&&(!c.d.includes('*')||c.d.length===1)));
   valid(Match.original(cfg)||cfg.max<=R.MAX_STREAK||cfg.pref==='random');
   valid(cfg.pref!=='cycle'||Match.config(cfg).singles,'单打循环需要所有开放场地设为单打');
   valid(!a.plan.length||cfg.mode==='sync','各场独立不能包含统一预排');
   const known=new Set();
   for(const p of a.players){
     valid(obj(p)&&str(p.name,16)&&int(p.id,1)&&!known.has(p.id)&&p.id<a.next);
     valid(one(p.sex,sexNames)&&one(p.play,playNames)&&R.validRating(p,true)&&typeof p.insert==='boolean'&&['ready','away','gone'].includes(p.status)&&(!p.hidden||p.status==='gone'));
     for(const k of ['joined','finished','idle','wait','rests','games','singles','ms','streak','peak','prev'])valid(int(p[k]));
     valid(p.estimatedMs==null||int(p.estimatedMs));
     valid(p.skips==null||int(p.skips));
     valid(p.restNext==null||typeof p.restNext==='boolean');
     valid(int(p.last,-1,5)&&Number.isFinite(p.credit)&&Number.isFinite(p.timeCredit));
     if(p.hold)valid(p.hold.type==='clock'?int(p.hold.until):p.hold.type==='skip'&&int(p.hold.c,0,5)&&int(p.hold.after));
     if(p.rating===undefined)p.rating=null;
     known.add(p.id)
   }
   for(const [k,r] of Object.entries(a.rules))valid(one(r,rNames)&&/^\d+-\d+$/.test(k)&&k.split('-').every(id=>known.has(+id)));
   const fixedPairs=new Set();
   for(const [k,r] of Object.entries(a.rules)){
     const [u,v]=k.split('-').map(Number);
     valid(u<v&&k===key(u,v));
     if(r==='fix'){
       valid(!fixedPairs.has(u)&&!fixedPairs.has(v));
       fixedPairs.add(u);fixedPairs.add(v)
     }
   }
   const unique=xs=>new Set(xs).size===xs.length;
   const game=(g,kind)=>{
     valid(obj(g)&&int(g.c,0,5)&&Array.isArray(g.teams)&&g.teams.length===2&&g.teams.every(t=>Array.isArray(t)&&[1,2].includes(t.length))&&g.teams[0].length===g.teams[1].length);
     valid(ids(g).every(id=>known.has(id))&&new Set(ids(g)).size===ids(g).length);
     if(g.bench!=null)valid(Array.isArray(g.bench)&&g.bench.length<=R.MAX_PLAYERS&&g.bench.every(x=>str(x,16)));
     if(g.score!=null)valid(Form.validScore(g.score));
     if(g.baseline){
       const b=g.baseline;
       valid(obj(b)&&['zy','sd','pro','club'].includes(b.scheme)&&Array.isArray(b.levels)&&Array.isArray(b.sex)&&
         b.levels.length===ids(g).length&&b.levels.every(v=>Number.isFinite(v)&&v>=.5&&v<=10)&&
         b.sex.length===ids(g).length&&b.sex.every(v=>one(v,sexNames))&&
         (b.duo==null||Array.isArray(b.duo)&&b.duo.length===2&&b.duo.every(v=>int(v,1)))&&
         [b.high,b.low].every(v=>v==null||int(v,1)))
     }
     if(kind!=='future')valid(int(g.serial,1)&&int(g.start)&&int(g.rnd,1));
     if(kind==='past')valid(int(g.end,g.start));
     for(const k of ['manual','deferred','locked','flex','recorded','unclocked'])valid(g[k]==null||typeof g[k]==='boolean');
     valid(g.orig==null||int(g.orig,0,5));
     valid(g.rev==null||int(g.rev,1));
     valid(g.manualMs==null||kind==='past'&&int(g.manualMs,1000,86400000)&&!g.unclocked);
     valid(g.estimatedMs==null||int(g.estimatedMs,0,86400000));
     valid(!g.run||Array.isArray(g.run)&&g.run.length===ids(g).length&&g.run.every(v=>int(v,1,100)));
     if(kind==='past'&&g.unclocked&&!g.recorded){g.recorded=true;g.estimatedMs=a.cfg.duration*MIN}
   };
   a.history.forEach(g=>game(g,'past'));
   for(const [c,g] of Object.entries(a.running)){
     game(g,'live');valid(c===String(g.c)&&courtIds(a).includes(g.c))
   }
   const activeIds=live(a).flatMap(ids);
   valid(unique(activeIds)&&activeIds.every(i=>R.byId(a,i).status==='ready'),'同时进行的比赛中有人重复上场或已离场');
   if(a.wave)valid(obj(a.wave)&&Array.isArray(a.wave.ids)&&a.wave.ids.every(id=>known.has(id))&&Array.isArray(a.wave.cs)&&a.wave.cs.every(i=>int(i,0,5))&&int(a.wave.start));
   if(a.wave)valid(unique(a.wave.ids)&&unique(a.wave.cs)&&activeIds.every(i=>a.wave.ids.includes(i))&&live(a).every(g=>a.wave.cs.includes(g.c)));
   if(a.wave?.bench!=null){
     valid(Array.isArray(a.wave.bench)&&a.wave.bench.length<=R.MAX_PLAYERS&&a.wave.bench.every(x=>int(x,1)));
     a.wave.bench=a.wave.bench.filter(x=>known.has(x))
   }
   valid(!!a.wave===(a.cfg.mode==='sync'&&live(a).some(g=>!g.flex)));
   valid(live(a).every(g=>!g.flex||Fixtures.flexible(a)&&!a.wave));
   valid(a.clock==null||int(a.clock));
   let lastRound=0;
   for(const r of a.plan){
     valid(obj(r)&&int(r.round,lastRound+1)&&Array.isArray(r.games)&&r.games.length>=1&&r.games.length<=6);lastRound=r.round;
     r.games.forEach(g=>game(g,'future'));
     valid(unique(r.games.flatMap(ids))&&unique(r.games.map(g=>g.c)),'预排中发现重复占场或重复上场的球员')
   }
   valid(a.endedAt==null||int(a.endedAt,1)&&!activeIds.length&&a.history.length>0,'结束时间或比赛状态有误');
   if(a.heldDraft!=null){
     valid(a.endedAt&&!a.plan.length&&Array.isArray(a.heldDraft)&&a.heldDraft.length>0&&a.heldDraft.length<=6);
     a.heldDraft.forEach(g=>game(g,'future'));
     valid(!R.validate(a,a.heldDraft),'暂存对阵与本次活动规则不符')
   }
   if(a.version!==13){
     for(const p of a.players)p.estimatedMs=0;
     for(const g of a.history)if(g.unclocked)for(const id of ids(g))R.byId(a,id).estimatedMs+=g.estimatedMs;
   }
   if(a.plan.length&&!a.plannedThrough)a.plannedThrough=lastRound;
   a.demo=false;return Fixtures.normalize(a)
 }
 let copyPayload=null;
 function textBackup(data=backupObject()){
   copyPayload=data;
   const tpl=data.format===templateFormat;
   modal(data.format===collectionFormat?'全部资料文本备份':tpl?'模板文本备份':'活动文本备份',`<div class="stack"><p>复制下方完整文本，保存在可信位置。在新浏览器的「我的活动 → 粘贴备份」中恢复。</p>
     <textarea rows="6" readonly aria-label="备份内容" spellcheck="false" id="backupText">${esc(JSON.stringify(data))}</textarea>
     <small>备份可能包含球员信息，请留意分享对象。内容较长时请使用文件备份。</small></div>`,
     btn('downloadBackup','下载文件','export')+btn('copyText','复制文本','paste','primary'))
 }
 async function copyText(){
   const area=$('#backupText');area.focus();area.select();area.setSelectionRange(0,area.value.length);
   try{
     if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(area.value);
     else if(!document.execCommand('copy'))throw Error();
     if($('#backupText')===area)$('[data-act="copyText"]').textContent='已复制'
   }catch{toast('已选中文本，请长按选择复制，或按 Ctrl + C')}
 }
 function textImport(){
   modal('粘贴备份',`<label>粘贴从本助手复制的活动或模板备份<textarea id="importText" rows="7" placeholder="粘贴完整的 JSON 文本" spellcheck="false" maxlength="20971520"></textarea></label>`,footer('loadText','读取备份','import'))
 }
 function loadText(){
   try{readBackup(JSON.parse($('#importText').value.trim()))}
   catch(e){toast(e instanceof SyntaxError?'请粘贴完整的 JSON 备份文本':e.message)}
 }
 function readBackup(data,origin='home',onlyTpl=false){
   if(!onlyTpl&&[collectionFormat,'羽球轮转资料-1.6.2-beta','羽球轮转资料-1.6.1-beta','羽球轮转资料-1.6-beta','羽球轮转资料-1.5.3','羽球轮转资料-1.5.2','羽球轮转资料-1.5.1','羽球轮转资料-1.5-beta','羽球轮转资料-1.1'].includes(data?.format))return restoreCollection(data);
   if([templateFormat,'羽球轮转模板-1.6.2-beta','羽球轮转模板-1.6.1-beta','羽球轮转模板-1.6-beta','羽球轮转模板-1.5.3','羽球轮转模板-1.5.2','羽球轮转模板-1.5.1','羽球轮转模板-1.5-beta','羽球轮转模板-1.1'].includes(data?.format)){
     const t=validateTemplate(data.template);
     if(templates.length>=50)throw Error('模板已满，请先清理不用的模板');
     let base=t.label,n=2;
     while(templates.some(q=>q.label===t.label))t.label=base.slice(0,25)+' ('+(n++)+')';
     return ask('导入模板',`<p>保存「${esc(t.label)}」到我的模板？${esc(templateDesc(t))}。不会替换当前活动。</p>`,'确认导入',()=>{
       t.id=R.uid();templates.unshift(t);save();close();
       if(page==='home')render();else head();
       if(origin==='settings'&&page==='settings')templateDialog('settings');
       else toast('已保存到我的模板')
     })
   }
   if(onlyTpl||![activityFormat,'羽球轮转助手-1.6.2-beta','羽球轮转助手-1.6.1-beta','羽球轮转助手-1.6-beta','羽球轮转助手-1.5.3','羽球轮转助手-1.5.2','羽球轮转助手-1.5.1','羽球轮转助手-1.5-beta','羽球轮转助手-1','羽球轮转助手-1.1'].includes(data?.format))throw Error('请使用本助手导出的'+(onlyTpl?'模板':'活动或模板')+'备份');
   const loaded=validateData(data.activity);
   if(hasRunning())throw Error('请先结束正在进行的比赛');
   ask('导入备份',`<p>即将打开「${esc(loaded.title)}」，含 ${loaded.players.filter(p=>!p.hidden).length} 名球员和 ${loaded.history.length} 场比赛。将作为独立活动导入，当前活动会存入历史。</p>`,'确认导入',()=>{
     loaded.id=R.uid();R.tick(loaded);activate(loaded);
     restorePreview(data.preview);
     toast('已导入活动备份')
   })
 }
 function fileDialog(mode,source='home'){
   const el=document.createElement('input');el.type='file';
   el.accept=(mode==='home'?'.txt,.csv,.tsv,text/plain,text/csv,':'')+'.json,application/json';
   el.onchange=async()=>{
     try{
       const file=el.files[0];if(!file)return;
       if(file.size>20*1024*1024)throw Error('文件过大，请选择本助手的备份或名单');
       const raw=(await new Promise((resolve,reject)=>{
         const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('请确认文件已保存到本机'));r.readAsText(file,'utf-8')
       })).replace(/^\uFEFF/,'');
       if(mode==='home'&&!/\.json$/i.test(file.name)&&!raw.trim().startsWith('{')){
         if(page!=='home'||!$('#homeNames'))return;
         if(raw.includes('\uFFFD'))throw Error('请另存为 UTF-8 后重新选择');
         const roster=parseBatch(raw);checkPlayers(roster);
         if(!roster.length)throw Error('没有找到球员，请检查文件');
         const paste=()=>{close();$('#homeNames').value=raw;syncHome();save();toast('已读取 '+roster.length+' 位球友')};
         if(home.raw.trim())return ask('替换输入的名单',`<p>使用文件中的 ${roster.length} 位球友替换首页名单？已保存的活动不会改变。</p>`,'替换名单',paste);
         return paste()
       }
       readBackup(JSON.parse(raw),source,mode==='tpl')
     }catch(e){toast('无法导入。'+(e instanceof SyntaxError?'请检查 JSON 备份是否完整。':e.message))}
   };
   el.click()
 }
 const protect=v=>{
   let text=String(v??'');
   if(typeof v!=='number'&&/^[\t\r\n ]*[=+\-@]/.test(text))text="'"+text;
   return '"'+text.replace(/"/g,'""')+'"'
 };
 function exportTable(kind){
   let data;
   if(kind==='stats'){
     const stat=statData(),ranking=new Map(Results.standings(s).map(r=>[r.id,r]));
     data=stat.rows.map((row,i)=>{
       if(!i)return [...row,'性别','原始评级','本局参考分','参与意愿','接受临时单打','名单状态','排名组别','组内名次','胜场','净胜分','完整比分场次','仅胜负场次','排名说明'];
       const p=stat.pool[i-1],r=ranking.get(p.id);
       return [...row,sexNames[p.sex],ratingLabel(p),p.rating&&p.skill||'',playNames[p.play],p.insert?'是':'否',p.hidden?'已移除':'在名单',Results.labels[r.sex],r.rank||'',r.rank?r.w:'',r.full?r.net:'',r.full,r.only,r.incomplete?'本组同胜场比分未全，暂并列':r.timeTie?'时间不全，无法用时长决胜':r.rank?'':'未排名']
     });
   }
   else{
     data=[['状态','轮次','场地','项目','A 队','B 队','A 分','B 分','开场','用时','轮休球员','赛果','比赛编号','原定轮次','原定场地','实际开赛顺序','实际场地','计时来源','临时单打','锁定或手动','暂缓']];
     const affected=Schedule.impact(s);
     function push(g,rnd,phase,rest=g.bench?.join('、')||''){
       data.push([phase,rnd,g.c+1,matchType(g),...g.teams.map(t=>team(t)),g.score?.[0]??'',g.score?.[1]??'',g.start&&!g.recorded?new Date(g.start).toLocaleString('zh-CN'):'',g.end?(g.unclocked?'未计时':duration(Fixtures.ms(g))):'',rest,g.end&&g.score?Form.text(g.score,'',':'):'',
       g.fid||'',rnd,(g.orig??g.c)+1,g.serial||'',g.serial?g.c+1:'',g.serial?Fixtures.timeLabel(g):'',g.insert?'是':'否',g.locked||g.manual||phase==='预排已锁定'?'是':'否',g.deferred?'是':'否'])
     }
     s.history.slice().sort((a,b)=>a.serial-b.serial).forEach(g=>push(g,g.rnd,'已完成'));
     live(s).forEach(g=>push(g,g.rnd,'比赛中'));
     const rounds=s.plan.length?s.plan:[{round:s.round,games:draft}];
     for(const r of rounds){
       const off=benchNames(s.plan.length?r.games:r.games.concat(live(s))).join('、');
       r.games.forEach(g=>push(g,r.round,s.endedAt?'未进行':affected.has(g.fid)?'待调整':g.deferred?'已暂缓':r.locked||g.locked||g.manual?'预排已锁定':'待开场',off))
     }
   }
   download(new Blob(['\uFEFF'+data.map(row=>row.map(protect).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),s.title+(kind==='stats'?'-球员统计':'-活动赛程')+'.csv');
   close();toast('表格已生成')
 }
 function exportDialog(){
   modal('导出与分享',(s.endedAt?'':listBtn('picture:live','image','现场对阵图','保存球场与候场名单，方便发到微信群'))+
     (s.endedAt&&!s.plan.length?'':listBtn('picture:future','schedule','预排赛程图','包含预排比赛及轮休名单'))+
     (s.history.some(g=>g.score)?listBtn('picture:rank','stats',s.endedAt?'最终排名图':'实时排名图','按性别分组，含单双打场次和上场时间'):'')+
     listBtn('picture:stats','stats','活动统计图','个人场次、时长、搭档与胜负')+
     listBtn('csv:games','export','完整赛程表 · CSV','含历史、场上、预排对阵与比分')+
     listBtn('csv:stats','export','球员统计表 · CSV','包含组内名次、胜场、净胜分和出场统计')+
     listBtn('backup','folder','活动备份 · JSON','可在另一台设备导入后继续')+listBtn('textBackup','paste','文本备份','文件下载受限时，复制完整的活动数据'))
 }
 function picture(type,index=0){
   const rank=type==='rank',stats=type==='stats'||rank,future=type==='future';
   const caption=rank?(s.endedAt?'最终排名':'实时排名'):stats?'个人统计':future?'预排赛程':'现场对阵';
   const data=[];
   let countLabel=`在场 ${people(s).length} 人`;
   if(rank){
     const rows=Results.standings(s);
     countLabel=rows.filter(r=>r.rank).length+' 人有赛果';
     for(const group of Results.grouped(rows)){
       data.push({line:group.label,cols:['名次','胜场','净胜分','单打','双打','总场次','上场时间','胜 / 负 / 平'],title:true});
       for(const r of group.rows){
         const net=r.full?(r.net>0?'+':'')+r.net:'—';
         const note=r.unknown?'未计时 '+r.unknown+' 场':r.only?'仅记胜负 '+r.only+' 场':r.incomplete?'暂并列':!r.rank?'未排名':r.full<r.games?'部分未记':'';
         data.push({line:r.name,note,cols:[r.rank||'—',r.rank?r.w:'—',net,r.singles,r.games-r.singles,r.games,duration(r.ms),r.w+' / '+r.l+' / '+r.d]})
       }
     }
   }else if(stats){
     data.push({line:'姓名',cols:['已打','单打','双打','上场时间','搭档','胜 / 负 / 平'],title:true});
     const stat=statData();
     countLabel=`共 ${stat.pool.length} 人`+(stat.pool.some(p=>p.hidden)?'（含已移除）':'');
     stat.rows.slice(1).forEach((r,i)=>data.push({line:statName(stat.pool[i]),cols:[r[1],r[3],r[2],r[4],r[8],r[11]]}))
   }else{
     const batch=future&&s.plan.length?s.plan:[{round:s.round,games:live(s).concat(draft)}];
     for(const r of batch){
       const label=s.cfg.mode==='sync'?`第 ${r.round} 轮`:'各场独立';
       data.push({line:label+(r.pause?'   ·   先集体休息':''),title:true});
       if(!r.games.length){
         data.push({line:R.shortage(s)?R.needPlayers(s):'暂无对阵，等待安排'});
         continue
       }
       for(const g of r.games.slice().sort((a,b)=>a.c-b.c))data.push({game:g});
       const off=benchNames(r.games);
       let line='轮休   ';
       for(const entry of off){
         if((line+entry).length>28){data.push({line});line=''}
         line+=(line&&!line.endsWith(' ')?'、':'')+entry
       }
       if(line)data.push({line:off.length?line:'本轮全员上场'})
     }
   }
   // Keep each fixture block together. Tables repeat their current group
   // heading on a new page, never leaving a heading alone at the bottom.
   const blocks=[],pages=[];
   for(const row of data){
     if(row.title||stats)blocks.push([]);
     blocks[blocks.length-1].push(row)
   }
   const limit=rank?22*78:3200;
   let heading;
   for(const block of blocks){
     const size=block.reduce((n,row)=>n+(row.game?130:78),0);
     const title=stats&&block[0].title;
     if(title)heading=block[0];
     let p=pages[pages.length-1];
     if(!p||p.height+size+(title?78:0)>limit){
       const repeat=stats&&!title;
       p={rows:repeat?[heading]:[],height:repeat?78:0};
       pages.push(p)
     }
     p.height+=size;p.rows.push(...block)
   }
   index=Math.min(index,pages.length-1);
   const cur=pages[index],canvas=document.createElement('canvas');
   canvas.width=1100;canvas.height=cur.height+310;
   const ctx=canvas.getContext('2d');
   const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
   const print=(v,x,y,size,color='#14382c',width=940,bold=false,align='left')=>{
     ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';
     ctx.font=`${bold?700:500} ${size}px "Microsoft YaHei","PingFang SC",sans-serif`;
     ctx.fillText(String(v),x,y,width)
   };
   rect(0,0,1100,canvas.height,'#f3f8f5');rect(0,0,1100,205,'#075b43');
   ctx.strokeStyle='#ffffff30';ctx.lineWidth=3;
   for(let i=0;i<4;i++){ctx.beginPath();ctx.arc(1020,-28,128+i*44,0,Math.PI*2);ctx.stroke()}
   rect(55,51,11,44,'#ff8a46');print(s.title,88,74,47,'white',915,true);
   print(`${caption}　·　${date(s.endedAt||Date.now())}　·　${countLabel}`,55,148,27,'#cbf4df');
   const colX=rank?[270,348,439,530,604,693,819,977]:[285,400,515,669,817,960];
   const colWidth=rank?[68,68,94,66,66,88,144,144]:[98,98,98,148,90,162];
   let y=224;
   for(const r of cur.rows){
     if(r.game){
       const g=r.game;
       rect(36,y,1028,118,'#fff');rect(36,y,8,118,'#0c9360');
       print(`${g.c+1} 号场`,73,y+40,29,'#0c7050',155,true);
       print(matchType(g),73,y+84,23,'#628078',160);
       print(team(g.teams[0]),435,y+60,31,'#14382c',336,true,'center');
       print(Form.text(g.score,'VS',':'),655,y+60,27,'#e8662a',94,true,'center');
       print(team(g.teams[1]),868,y+60,31,'#14382c',335,true,'center');
       y+=130
     }else{
       rect(36,y,1028,74,r.title?'#d5f2e5':'#fff');
       print(r.line,66,y+(r.note?24:39),r.title?29:26,r.title?'#08613f':'#27483d',r.cols?167:950,!!r.title);
       if(r.note)print(r.note,66,y+55,19,'#914808',167);
       if(r.cols)r.cols.forEach((v,i)=>print(v,colX[i],y+39,25,'#14382c',colWidth[i],!!r.title,'center'));
       y+=78
     }
   }
   print('羽球轮转助手'+(rank?'　·　各组依次比胜场、净胜分、总场次、总上场时间，均从高到低。':'')+(pages.length>1?'　·　第 '+(index+1)+' / '+pages.length+' 张':''),55,y+42,23,'#638073');
   const filename=s.title+'-'+caption+(pages.length>1?'-'+(index+1):'')+'.png';
   const buttonPrev=index>0?btn(`picture:${type}:${index-1}`,'上一张','','small'):'';
   const buttonNext=index<pages.length-1?btn(`picture:${type}:${index+1}`,'下一张','','small'):'';
   const dataUrl=canvas.toDataURL('image/png');
   modal(caption,`<div class="stack"><small>可长按图片保存或点下方按钮下载。${pages.length>1?'共 '+pages.length+' 张，请逐张保存。':''}</small><img class="preview" alt="${caption}" data-file="${esc(filename)}" src="${dataUrl}"></div>`,
     buttonPrev+buttonNext+(navigator.share?btn('shareImage','系统分享','share','small'):'')+btn('saveImage','保存图片','export','primary small'));
 }
 // Download and share the visible PNG, including the selected page.
 function previewFile(){
   const img=$('#modal img.preview');
   if(!img?.src.startsWith('data:image/png;base64,'))throw Error('图片生成失败，请重新打开预览');
   const bytes=Uint8Array.from(atob(img.src.split(',')[1]),c=>c.charCodeAt(0));
   return {name:img.dataset.file,blob:new Blob([bytes],{type:'image/png'})}
 }
 function downloadImage(){
   const {blob,name}=previewFile();
   download(blob,name)
 }
 async function shareImage(){
   try{
     const {blob,name}=previewFile();
     const file=new File([blob],name,{type:blob.type});
     if(!navigator.canShare?.({files:[file]}))throw Error();
     await navigator.share({title:name,files:[file]})
   }catch(e){if(e.name!=='AbortError')toast('当前浏览器不支持直接分享，请保存图片后发送。')}
 }
