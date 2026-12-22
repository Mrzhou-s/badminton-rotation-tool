function download(blob,filename){
   const a=document.createElement('a');
   a.href=URL.createObjectURL(blob);a.download=filename.replace(/[\\/:*?"<>|]/g,'_');
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 function backup(){
   const data={format:'羽球轮转助手-1',saved:Date.now(),activity:s,preview:manual&&!extra?draft:null};
   download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),s.title+'-活动备份.json');
   if(dlg.open)close();
   toast('已生成活动备份，请保留下载的 JSON 文件')
 }
 function validateData(a){
   const valid=(x,msg='备份内容不完整或格式不兼容')=>{if(!x)throw Error(msg)};
   const int=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
   const one=(v,o)=>typeof v==='string'&&Object.hasOwn(o,v);
   const str=(v,n)=>typeof v==='string'&&v.trim().length&&v.length<=n;
   const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
   valid(obj(a)&&a.version===1&&str(a.title,32)&&str(a.id,100)&&int(a.created)&&int(a.updated)&&int(a.started)&&int(a.round,1)&&int(a.serial,1)&&int(a.next,1)&&int(a.seed)&&typeof a.demo==='boolean');
   valid(Array.isArray(a.players)&&a.players.length>=4&&a.players.length<=500&&a.players.filter(p=>!p.hidden).length<=20&&a.players.filter(p=>!p.hidden).length>=4);
   valid(Array.isArray(a.history)&&a.history.length<=20000&&obj(a.running)&&obj(a.rules)&&Array.isArray(a.plan)&&a.plan.length<=30&&obj(a.cfg));
   const cfg=a.cfg;
   valid(Array.isArray(cfg.courts)&&cfg.courts.length>=1&&cfg.courts.length<=6&&one(cfg.pref,prefs)&&one(cfg.fair,fairNames)&&one(cfg.mode,modes)&&one(cfg.rest,rests)&&int(cfg.max,1,8)&&int(cfg.mins,1,120)&&int(cfg.balance,0,100)&&int(cfg.duration,1,180));
   cfg.courts.forEach(c=>valid(one(c.mode,cmodes)&&one(c.s,singles)&&Array.isArray(c.d)&&c.d.length&&c.d.length<=6&&c.d.every(d=>d==='*'||one(d,doubles))));
   valid(courtIds(a).length>0);
   const known=new Set();
   for(const p of a.players){
     valid(obj(p)&&str(p.name,16)&&int(p.id,1)&&!known.has(p.id)&&p.id<a.next);
     valid(one(p.sex,sexNames)&&one(p.play,playNames)&&int(p.skill,0,10)&&typeof p.insert==='boolean'&&['ready','away','gone'].includes(p.status)&&(!p.hidden||p.status==='gone'));
     for(const k of ['joined','finished','idle','wait','rests','games','singles','ms','streak','peak','prev'])valid(int(p[k]));
     valid(p.skips==null||int(p.skips));
     valid(int(p.last,-1,5)&&Number.isFinite(p.credit)&&Number.isFinite(p.timeCredit));
     if(p.hold)valid(p.hold.type==='clock'?int(p.hold.until):p.hold.type==='skip'&&int(p.hold.c,0,5)&&int(p.hold.after));
     known.add(p.id)
   }
   for(const [k,r] of Object.entries(a.rules))valid(one(r,rNames)&&/^\d+-\d+$/.test(k)&&k.split('-').every(id=>known.has(+id)));
   const game=(g,kind)=>{
     valid(obj(g)&&int(g.c,0,5)&&Array.isArray(g.teams)&&g.teams.length===2&&g.teams.every(t=>Array.isArray(t)&&[1,2].includes(t.length))&&g.teams[0].length===g.teams[1].length);
     valid(ids(g).every(id=>known.has(id))&&new Set(ids(g)).size===ids(g).length);
     if(g.bench!=null)valid(Array.isArray(g.bench)&&g.bench.length<=20&&g.bench.every(x=>str(x,16)));
     if(g.score!=null)valid(Array.isArray(g.score)&&g.score.length===2&&g.score.every(x=>int(x,0,999)));
     if(kind!=='future')valid(int(g.serial,1)&&int(g.start)&&int(g.rnd,1));
     if(kind==='past')valid(int(g.end,g.start))
   };
   a.history.forEach(g=>game(g,'past'));
   for(const [c,g] of Object.entries(a.running)){
     game(g,'live');valid(c===String(g.c)&&courtIds(a).includes(g.c))
   }
   valid(live(a).flatMap(ids).length===occupied(a).size);
   if(a.wave)valid(obj(a.wave)&&Array.isArray(a.wave.ids)&&a.wave.ids.every(id=>known.has(id))&&Array.isArray(a.wave.cs)&&a.wave.cs.every(i=>int(i,0,5))&&int(a.wave.start));
   if(a.wave?.bench!=null)valid(Array.isArray(a.wave.bench)&&a.wave.bench.length<=20&&a.wave.bench.every(x=>int(x,1)));
   valid(!!a.wave===(a.cfg.mode==='sync'&&live(a).length>0));
   valid(a.clock==null||int(a.clock));
   for(const r of a.plan){
     valid(obj(r)&&int(r.round,1)&&Array.isArray(r.games)&&r.games.length<=6);
     r.games.forEach(g=>game(g,'future'))
   }
   return a
 }
 function importData(){
   const el=document.createElement('input');el.type='file';el.accept='.json,application/json';
   el.onchange=async()=>{
     try{
       const file=el.files[0];if(!file)return;
       if(file.size>20*1024*1024)throw Error('文件过大，请选择本应用导出的活动备份');
       const backup=JSON.parse(await file.text());
       if(backup.format!=='羽球轮转助手-1')throw Error('请选择本应用导出的 JSON 活动备份');
       const loaded=validateData(backup.activity);
       if(live(s).length)throw Error('请先结束正在进行的比赛');
       ask('导入备份',`<p>即将打开“${esc(loaded.title)}”，含 ${loaded.players.filter(p=>!p.hidden).length} 名球员和 ${loaded.history.length} 场比赛。作为独立活动导入，当前正式活动将存入历史。</p>`,'确认导入',()=>{
         loaded.id=R.uid();loaded.demo=false;R.tick(loaded);activate(loaded);
         if(Array.isArray(backup.preview)&&backup.preview.length&&!loaded.wave){
           try{
             validateData({...loaded,plan:[{round:loaded.round,games:backup.preview}]});
             if(!R.validate(loaded,backup.preview)){draft=backup.preview;manual=true;changed=false;save();render()}
           }catch{}
         }
         toast('已导入活动备份')
       })
     }catch(e){toast('无法导入。'+e.message)}
   };
   el.click()
 }
 const protect=v=>{
   let text=String(v??'');
   if(/^[\t\r\n ]*[=+\-@]/.test(text))text="'"+text;
   return '"'+text.replace(/"/g,'""')+'"'
 };
 function exportTable(kind){
   let data;
   if(kind==='stats')data=statData().rows;
   else{
     data=[['状态','轮次','场地','项目','A 队','B 队','A 分','B 分','开场','用时','轮休球员']];
     function push(g,rnd,phase,rest=g.bench?.join('、')||''){
       data.push([phase,rnd,g.c+1,matchType(g),...g.teams.map(t=>team(t)),g.score?.[0]??'',g.score?.[1]??'',g.start?new Date(g.start).toLocaleString('zh-CN'):'',g.end?duration(g.end-g.start):'',rest])
     }
     s.history.forEach(g=>push(g,g.rnd,'已完成'));
     live(s).forEach(g=>push(g,g.rnd,'比赛中'));
     const rounds=s.plan.length?s.plan:[{round:s.round,games:draft}];
     for(const r of rounds){
       const off=people(s).filter(p=>!r.games.concat(live(s)).flatMap(ids).includes(p.id)).map(p=>p.name).join('、');
       r.games.forEach(g=>push(g,r.round,r.locked?'预排已锁定':'待开场',off))
     }
   }
   download(new Blob(['\uFEFF'+data.map(row=>row.map(protect).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),s.title+(kind==='stats'?'-球员统计':'-活动赛程')+'.csv');
   close();toast('表格已生成')
 }
 function exportDialog(){
   modal('导出与分享',listBtn('picture:live','image','现场对阵图','保存球场与候场名单，方便发到微信群')+
     listBtn('picture:future','schedule','预排赛程图','包含预排比赛及轮休名单')+
     listBtn('picture:stats','stats','活动统计图','个人场次、时长、搭档与胜负')+
     listBtn('csv:games','export','完整赛程表 · CSV','含历史、场上、预排对阵与比分')+
     listBtn('csv:stats','export','球员统计表 · CSV','可用电子表格打开')+
     listBtn('backup','folder','活动备份 · JSON','可在另一台设备导入后继续'))
 }
let shareBlob=null,imageTitle='';
 function picture(type,index=0){
   const stats=type==='stats',future=type==='future';
   const caption=stats?'个人统计':future?'预排赛程':'现场对阵';
   const data=[];
   if(stats){
     data.push({line:'姓名',cols:['已打','单打','双打','上场时间','搭档','胜 / 负 / 平'],title:true});
     for(const r of statData().rows.slice(1))data.push({line:r[0],cols:[r[1],r[3],r[2],r[4],r[8],r[11]]})
   }else{
     const batch=future&&s.plan.length?s.plan:[{round:s.round,games:live(s).concat(draft)}];
     for(const r of batch){
       const label=s.cfg.mode==='sync'?`第 ${r.round} 轮`:'各场独立';
       data.push({line:label+(r.pause?'   ·   先集体休息':''),title:true});
       for(const g of r.games.slice().sort((a,b)=>a.c-b.c))data.push({game:g});
       const off=people(s).filter(p=>!r.games.flatMap(ids).includes(p.id)).map(p=>p.name);
       let line='轮休   ';
       for(const entry of off){
         if((line+entry).length>28){data.push({line});line=''}
         line+=(line&&!line.endsWith(' ')?'、':'')+entry
       }
       if(line)data.push({line:off.length?line:'本轮全员上场'})
     }
   }
   const pages=[];
   for(const row of data){
     const size=row.game?130:78;
     if(!pages.length||pages.at(-1).height+size>3200)pages.push({rows:[],height:0});
     const p=pages.at(-1);p.height+=size;p.rows.push(row)
   }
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
   print(`${caption}　·　${date(Date.now())}　·　${people(s).length} 人`,55,148,27,'#cbf4df');
   let y=224;
   for(const r of cur.rows){
     if(r.game){
       const g=r.game;
       rect(36,y,1028,118,'#fff');rect(36,y,8,118,'#0c9360');
       print(`${g.c+1} 号场`,73,y+40,29,'#0c7050',155,true);
       print(matchType(g),73,y+84,23,'#628078',160);
       print(team(g.teams[0]),435,y+60,31,'#14382c',336,true,'center');
       print(g.score?g.score.join(':'):'VS',655,y+60,27,'#e8662a',94,true,'center');
       print(team(g.teams[1]),868,y+60,31,'#14382c',335,true,'center');
       y+=130
     }else{
       rect(36,y,1028,74,r.title?'#d5f2e5':'#fff');
       print(r.line,66,y+39,r.title?29:26,r.title?'#08613f':'#27483d',r.cols?167:950,!!r.title);
       if(r.cols)r.cols.forEach((v,i)=>print(v,[285,400,515,669,817,960][i],y+39,25,'#14382c',[98,98,98,148,90,162][i],!!r.title,'center'));
       y+=78
     }
   }
   print('羽球轮转助手     /     '+(index+1)+' · '+pages.length,55,y+42,23,'#638073');
   imageTitle=s.title+'-'+caption+(pages.length>1?'-'+(index+1):'')+'.png';shareBlob=null;
   const buttonPrev=index>0?btn(`picture:${type}:${index-1}`,'上一张','','small'):'';
   const buttonNext=index<pages.length-1?btn(`picture:${type}:${index+1}`,'下一张','','small'):'';
   const dataUrl=canvas.toDataURL('image/png');
   modal(caption,`<div class="stack"><small>可长按图片保存或点下方按钮下载。${pages.length>1?'共 '+pages.length+' 张，请逐张保存。':''}</small><img class="preview" alt="${caption}" src="${dataUrl}"></div>`,
     buttonPrev+buttonNext+(navigator.share?btn('shareImage','系统分享','share','small'):'')+btn('saveImage','保存图片','export','primary small'));
   canvas.toBlob(b=>{if($('.preview')?.src===dataUrl)shareBlob=b},'image/png')
 }
 function downloadImage(){
   if(!shareBlob)throw Error('图片处理中，请稍后再试');
   download(shareBlob,imageTitle)
 }
 async function shareImage(){
   try{
     if(!shareBlob)throw Error();
     const file=new File([shareBlob],imageTitle,{type:'image/png'});
     if(!navigator.canShare?.({files:[file]}))throw Error();
     await navigator.share({title:imageTitle,files:[file]})
   }catch(e){if(e.name!=='AbortError')toast('当前浏览器不支持直接分享，请保存图片后发送。')}
 }
