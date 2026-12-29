const $=sel=>document.querySelector(sel), $$=sel=>[...document.querySelectorAll(sel)];
 const {MIN,copy,ids,people,live,occupied,courtIds,byId,key}=R;
 const STORE='yuqiu.rotate.v1.6.2-beta';
 let activityOpen=false;
 let templates=[],home={},preserveOnReload=false;
 let s,archive=[],undoLog=[],page='home',big=false,draft=[],nextGames=[],eligible=null,changed=true,unsafe=false,storageMsg='',toastTimer,salt=0,extra=false,statsTab='members',scheduleView='current',selected='all',forceCourt=null,noInsert=false,manual=false;
 const dlg=$('#modal');
 const icons={
  live:'M3 5h18v14H3z M3 8h18M3 16h18M12 5v14M7 8v8M17 8v8M3 12h4m10 0h4',
  players:'M16 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 11a4 4 0 100-8 4 4 0 000 8ZM17 4a3.5 3.5 0 010 7m4 10v-2a4 4 0 00-3-4',
  schedule:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM3 10h18M7 3v4m10-4v4M7 14h2m3 0h2m3 0h.1M7 17.5h2m3 0h2',
  stats:'M3 21h18M5 17V9h3v8M11 17V4h3v13M17 17v-6h3v6',
  settings:'M3 6h5m4 0h9M3 12h10m4 0h4M3 18h3m4 0h11M12 6a2 2 0 11-4 0 2 2 0 114 0ZM17 12a2 2 0 11-4 0 2 2 0 114 0ZM10 18a2 2 0 11-4 0 2 2 0 114 0Z',
  folder:'M3 6q0-2 2-2h5l2.3 2.5H19q2 0 2 2V18a2 2 0 01-2 2H5a2 2 0 01-2-2ZM3 10h18',
  saved:'M6 18a5 5 0 01-.7-9.9 7 7 0 0113.5 1.6A4.3 4.3 0 0118 18h-1M8 15l3 3 5-6',
  edit:'M4 16L16 4c2-2 6 2 4 4L8 20l-5 1zM14 6l4 4M12 21h9',
  clock:'M21 12a9 9 0 11-18 0 9 9 0 1118 0ZM12 7v5l3 2',
  timer:'M20 14a8 8 0 11-16 0 8 8 0 1116 0ZM12 14l3-3M9 2h6m-3 0v4m6 2l2-2',
  add:'M12 4v16M4 12h16',minus:'M4 12h16',close:'M6 6l12 12M6 18L18 6',
  check:'M4 12l5 5L20 6',down:'M6 9l6 6 6-6',right:'M9 5l7 7-7 7',
  shuffle:'M3 6h2q3 0 5 4l4 5q2 3 5 3h2m-3-3 3 3-3 3M3 18h2q2 0 5-4m4-5q2-3 5-3h2m-3-3 3 3-3 3',
  swap:'M4 7h16l-4-4M20 17H4l4 4',
  undo:'M9 5l-6 6 6 6M4 11h10a6 6 0 016 6v2',
  play:'M6 4.5q0-2 2-.9l12 7.2q2 1.2 0 2.4L8 20.4q-2 1.1-2-.9z',
  end:'M5 5h14v14H5Z',pause:'M7 5v14M17 5v14',more:'M5 12h.1m6.9 0h.1M19 12h.1',
  info:'M21 12a9 9 0 11-18 0 9 9 0 1118 0ZM12 11v5m0-9h.01',
  help:'M21 12a9 9 0 11-18 0 9 9 0 1118 0ZM9.5 9a2.5 2.5 0 115 0c0 2-2.5 2-2.5 4.5m0 3h.01',
  board:'M3 4h18v13H3zM8 21h8m-4-4v4M6 8h12m-12 5h5',
  image:'M4 4h16a1 1 0 011 1v14a1 1 0 01-1 1H4a1 1 0 01-1-1V5a1 1 0 011-1ZM3 17l5-5 4 4 5-6 4 5M10 9a1.5 1.5 0 11-3 0 1.5 1.5 0 113 0Z',
  history:'M3 10a9 9 0 119 11 9 9 0 01-8-5M3 4v6h6M12 7v5l4 2',
  share:'M10 13l9-9M12 4h7v7M8 6H5a2 2 0 00-2 2v11q0 2 2 2h11a2 2 0 002-2v-4',
  save:'M5 3h12l4 4v14H3V3zM7 3v6h9V3M7 21v-8h10v8',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  import:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 018 0v3M12 14v3',
  unlock:'M5 10h14v11H5zM8 10V7a4 4 0 017-2M12 14v3',
  bin:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  cup:'M4 5h13v7a6 6 0 01-6 6h-1a6 6 0 01-6-6zM17 6h2a3 3 0 010 6h-2M3 21h16',
  score:'M3 6h18v14H3zM12 6v14M7 4v4m10-4v4M6 13l2-1v4m7-4h3l-3 4',
  target:'M21 12a9 9 0 11-18 0 9 9 0 1118 0ZM17 12a5 5 0 11-10 0 5 5 0 1110 0ZM12 12h.01',
  user:'M16 8a4 4 0 11-8 0 4 4 0 118 0ZM4 21a8 7 0 0116 0',
  bolt:'M14 2L4 14h7l-1 8 10-13h-7z',
  repeat:'M3 12V9a3 3 0 013-3h14l-4-4m5 10v3a3 3 0 01-3 3H4l4 4',
  star:'M12 3l2.8 5.6 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.5l6.2-.9Z',
  grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  paste:'M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-2M8 3h8v4H8zM8 12h8M8 16h5',
  home:'M3 11l9-8 9 8v10h-6v-7H9v7H3Z',
  flag:'M5 22V4q3-2 7 0t8 0v10q-4 2-8 0t-7 0'
 };
 const ic=k=>!k?'':`<svg aria-hidden="true" viewBox="0 0 24 24" class="ic"><path d="${icons[k]}" ${['play','end'].includes(k)?'fill="currentColor"':k==='more'?'stroke-width="4"':''}/></svg>`;
 const esc=x=>String(x??'').replace(/[&<>"']/g,a=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[a]);
 const btn=(a,t,k='',cl='',attr='')=>`<button type="button" data-act="${a}" class="btn ${cl}" ${attr}>${ic(k)}${t}</button>`;
 const icon=(a,t,k,cl='',attr='')=>`<button type="button" data-act="${a}" title="${esc(t)}" aria-label="${esc(t)}" class="ico ${cl}" ${attr}>${ic(k)}</button>`;
 const link=(a,t,k='',cl='')=>`<button type="button" data-act="${a}" class="link ${cl}">${ic(k)}${t}</button>`;
 const tag=(t,cl='')=>`<span class="tag ${cl}">${t}</span>`;
 const info=(t,cl='')=>`<div class="info ${cl}">${ic('info')}<div class="grow">${t}</div></div>`;
 const avatar=p=>`<span class="avatar av${(p.id-1)%6}">${esc([...p.name][0])}</span>`;
 const opts=(o,v)=>Object.entries(o).map(([k,label])=>`<option value="${esc(k)}" ${String(v)===k?'selected':''}>${esc(label)}</option>`).join('');
 const select=(name,o,v,attr='')=>`<select id="${name}" ${attr}>${opts(o,v)}</select>`;
 const numbers=(n,start=1,suffix='')=>Object.fromEntries(Array.from({length:n},(_,i)=>[i+start,(i+start)+suffix]));
 const check=(id,label,v,attr='')=>`<label class="check"><input id="${id}" type="checkbox" ${v?'checked':''} ${attr}>${label}</label>`;
 const txt=(id,v,len=32,placeholder='')=>`<input type="text" id="${id}" maxlength="${len}" value="${esc(v)}" placeholder="${esc(placeholder)}" autocomplete="off">`;
 const name=(id,st=s)=>byId(st,id)?.name||'已移除';
 const team=(t,st=s)=>t.map(id=>name(id,st)).join(' / ');
 const versus=(g,st=s)=>g.teams.map(t=>team(t,st)).join('  vs  ');
 // Only matches in the same round take a player off that round's bench.
 function benchNames(games){
   const used=new Set(games.flatMap(ids));
   return people(s).filter(p=>!used.has(p.id)).map(p=>p.name)
 }
 const matchType=(g,st=s)=>{
   if(g.insert)return '临时单打';
   const z=g.teams.map(t=>t.map(id=>byId(st,id)));
   if(z.flat().some(p=>!p))return '需调整';
   const x=R.sexCode(z);
   return g.teams[0].length===1?({M:'男单',F:'女单',X:'混单'})[x]||'自由单打':({MM:'男双',FF:'女双',XX:'混双',MF:'男双 / 女双',MX:'男双 / 混双',FX:'女双 / 混双'})[x]||'自由双打'
 };
 const pad=n=>String(n).padStart(2,'0');
 function duration(ms,detail=true){
   const t=Math.max(0,Math.floor(ms/1000)),m=Math.floor(t/60);
   if(!detail)return m>=60?`${Math.floor(m/60)}时${m%60}分`:(m?m+'分':t+'秒');
   return (m>=60?Math.floor(m/60)+':':'')+pad(m%60)+':'+pad(t%60)
 }
 const date=t=>{let d=new Date(t);return `${d.getMonth()+1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`};
 const stamp=t=>`<span data-since="${t}">${duration(Friends.time()-t)}</span>`;
 const left=t=>`<span data-left="${t}">${duration(t-Friends.time())}</span>`;
 const prefs=Match.names;
 const sexNames={U:'未设置',M:'男',F:'女'},playNames={a:'单双打均可',d:'只打双打',s:'只打单打'};
 const modes={sync:'统一轮次',free:'各场独立'};
 const rhythms={sync:'统一轮次 · 按顺序',flex:'统一轮次 · 自由开赛',free:'各场独立'};
 const flowKey=cfg=>cfg.mode==='sync'&&cfg.openStart?'flex':cfg.mode;
 const withFlow=(cfg,key)=>Object.assign(cfg,{mode:key==='flex'?'sync':key,openStart:key==='flex'});
 const rests={queue:'进入候场',clock:'定时休息',skip:'原场歇一局'};
 const fairNames={games:'按场次',time:'按时长'};
 const doubles={MM:'男双 vs 男双',FF:'女双 vs 女双',XX:'混双 vs 混双',MX:'男双 vs 混双',FX:'女双 vs 混双',MF:'男双 vs 女双'};
 const singles={'*':'自由单打',M:'男单',F:'女单',X:'男女混单'};
 const cmodes={d:'双打',s:'单打',a:'自动分配',off:'关闭'};
 const comboNames={'*':'自由双打',MM:'纯男双',FF:'纯女双',XX:'仅混双','MM,XX':'混双＋男双','FF,XX':'混双＋女双',custom:'自定义组合'};
 const dname=d=>comboNames[d.slice().sort().join(',')]||'自定义组合';
 const cname=c=>c.mode==='d'?dname(c.d):c.mode==='s'?singles[c.s]:cmodes[c.mode];
 const tabs=[['live','现场','现场控制台'],['players','球员','球员管理'],['schedule','赛程','赛程'],['stats','统计','统计'],['settings','设置','活动设置']];
 function nav(m){return tabs.filter(([key])=>!s.endedAt||key==='stats'||key==='schedule').map(([a,b,c])=>`<button data-act="nav:${a}" class="navbtn ${page===a?'active':''}" ${page===a?'aria-current="page"':''}>${ic(a)}${m?b:c}</button>`).join('')}
 const logo=`<svg viewBox="0 0 40 40" class="logo" aria-hidden="true"><rect x="1" y="1" width="38" height="38" rx="11" fill="#078459"/><g transform="translate(12 27) rotate(44)"><path d="M-5-2-10-20q3-2 6 0 4-3 8 0 3-2 6 0L5-2Z" fill="#fff"/><path d="m-4-20 2 17m6-17L2-3M-8-12H8M-6-5H6" stroke="#078459" stroke-width="1.15" fill="none"/><path d="M-5 0h10a5 5 0 01-10 0" fill="#f9cc6c"/></g></svg>`;
 function head(){
   if(Rooms.peer()){
     $('#top').innerHTML=`<div class="hd"><button data-act="nav:live" class="brand">${logo}球友共管</button>
       <nav>${nav(false)}</nav><div class="tools"><span id="guestStatus" role="status"></span>
       ${icon('roomRefresh','刷新球局','repeat')}${btn('roomLeave','退出房间','','small')}</div></div>`;
     $('#mobile').innerHTML=nav(true);
     Friends.status();return;
   }
   const homePage=page==='home';
   $('#top').innerHTML=`<div class="hd"><button class="brand" data-act="home" title="回到名单首页">${logo}羽球轮转助手<small class="version">1.6.2-beta</small></button>${homePage?'':`<nav>${nav(false)}</nav>`}<div class="tools">${unsafe||homePage?'':`<span class="saved row">${ic('saved')}已保存</span>`}${icon('help','使用帮助','help')}${btn('library','我的活动','folder','small')}</div></div>`;
   $('#mobile').innerHTML=homePage?'':nav(true);
   $('#banner').innerHTML=unsafe?info(esc(storageMsg)+(hasActivity()?link('backup','导出当前活动','export'):''),'att'):'';
 }
 const art=`<svg viewBox="0 0 690 168" preserveAspectRatio="xMaxYMid meet" aria-hidden="true" class="heroArt">
 <defs>
 <linearGradient id="rFrame" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#32a875"/><stop offset=".3" stop-color="#14855c"/><stop offset="1" stop-color="#034b3d"/></linearGradient>
 <linearGradient id="feather" x1="0" y1="0" x2=".5" y2="1"><stop stop-color="#fff"/><stop offset=".62" stop-color="#f4fffa"/><stop offset="1" stop-color="#abdecd"/></linearGradient>
 <linearGradient id="cork" x1="0" y1=".4" x2="1" y2=".5"><stop stop-color="#cde1cf"/><stop offset=".6" stop-color="#fffef3"/><stop offset="1" stop-color="#a7d3c5"/></linearGradient>
 <pattern id="cord" width="10" height="11" patternUnits="userSpaceOnUse"><path d="M0 0H10V11H0Z" stroke="#fff" stroke-width="1" fill="none"/></pattern>
 <pattern id="dots" width="11" height="11" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#39a37b" opacity=".33"/></pattern>
 </defs>
 <path d="M-22 285Q317 160 608-74H740V285" fill="#4bc88d" opacity=".16"/>
 <path d="M15 240Q434 140 698-45H740V240" fill="#198e64" opacity=".11"/>
 <path d="M565 264L700 45V265" fill="#119864" opacity=".12"/>
 <path d="M54 130C250 162 352 30 476 16M130 143C282 136 299 98 335 87" fill="none" stroke="#fff" stroke-width="1.7" opacity=".77"/>
 <path d="M165 154C230 155 312 113 350 86M352 100C300 145 226 165 203 165" fill="none" stroke="#fff" opacity=".5"/>
 <path d="M179 5h125v48H179zm406 82h115v88H585z" fill="url(#dots)"/>
 <g class="racket" transform="translate(563 76) rotate(38)">
 <path d="M0 83V260" stroke="#0a5444" stroke-width="9"/><path d="M1 84V245" stroke="#63c098" stroke-width="3"/>
 <path d="M0 83V104" stroke="#ff8d46" stroke-width="10"/>
 <ellipse cy="1" rx="77" ry="101" fill="url(#cord)" stroke="#034a3b" stroke-width="10"/>
 <ellipse cy="-1" rx="78" ry="101" fill="#62c595" fill-opacity=".14" stroke="url(#rFrame)" stroke-width="7"/>
 <ellipse cy="-1" rx="72" ry="95" fill="none" stroke="#e3ffe4" stroke-width="1.6"/>
 <path d="M70-45Q86 4 65 53M-73-32Q-81-4-72 31" stroke="#ff8843" stroke-width="5" fill="none"/>
 <path d="M68 49L72 39M-73-31L-75-22" stroke="#fff8d9" stroke-width="5" fill="none"/>
 </g>
 <g class="flight"><g transform="translate(357 107) rotate(55)">
 <path d="M-18-12-44-92Q-36-101-24-94Q-14-105-2-98Q10-107 19-99Q31-106 38-95L18-12Z" fill="#81bfa8" opacity=".36" transform="translate(3 4)"/>
 <path d="M-17-12-43-90Q-41-100-28-94L-9-15Z" fill="#d7f4e6"/>
 <path d="M-12-15-28-95Q-21-106-12-96L-5-14Z" fill="url(#feather)"/>
 <path d="M-6-14-13-95Q-6-107 4-96L2-14Z" fill="#fff"/>
 <path d="M0-14 4-97Q14-110 21-97L9-14Z" fill="url(#feather)"/>
 <path d="M8-14 21-97Q36-106 39-94L16-14Z" fill="#f7fff9"/>
 <path d="M-43-90L-17-12M-28-94L-10-14M-12-96L-4-14M4-96L1-14M21-97L8-14M39-94L16-14" stroke="#8cceb5" stroke-width="1.5" fill="none"/>
 <path d="M-28-46Q0-40 27-46M-23-32Q0-26 23-32" stroke="#6ea891" stroke-width="2" fill="none"/>
 <path d="M-19-17Q0-13 19-17V0a19 19 0 01-38 0Z" fill="url(#cork)"/>
 <path d="M-20-18Q0-15 20-18V-9Q0-6-20-9Z" fill="#104e3e"/>
 <path d="M-20-17Q0-14 20-17" stroke="#ff8641" stroke-width="3" fill="none"/>
 </g>
 </g><g fill="#fff"><path d="m287 51 3 10 10 3-10 3-3 10-3-10-10-3 10-3zm349 54 2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/><circle cx="327" cy="32" r="3"/></g>
 <path d="M407 142l4 13m-8-5 13-4M655 23l-2 11m-4-7 10 2" fill="none" stroke="#f58d47" stroke-width="3" stroke-linecap="round"/>
 </svg>`;
 const lines=`<svg class="lines" viewBox="0 0 400 210" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H178L30 210H0ZM280 0h65L197 210h-65Z" fill="#fff" opacity=".026"/><g fill="none" stroke="#c5f9d9" stroke-width="1.4" opacity=".57"><path d="M12 10H388V200H12Z M12 25H388M12 185H388M34 10V200M366 10V200M140 10V200M260 10V200M12 105H140M260 105H388"/></g><path d="M200 4V206" stroke="#084b39" stroke-width="6" opacity=".74"/><path d="M200 4V206" stroke="white" stroke-width="2"/><g fill="white"><circle cx="200" cy="6" r="3.3"/><circle cx="200" cy="204" r="3.3"/></g></svg>`;
function getStatus(p){
   const busy=live(s).find(g=>ids(g).includes(p.id));
   if(busy)return {type:'busy',label:`${busy.c+1} 号场`,cl:''};
   if(p.status!=='ready')return {type:p.status,label:p.status==='gone'?'已退场':'暂离',cl:'gray'};
   if(extra&&!s.wave&&draft.some(g=>ids(g).includes(p.id)))return {type:'on',label:'待上场',cl:'orange'};
   if(p.hold?.type==='skip')return {type:'rest',label:`等 ${p.hold.c+1} 号场下一局`,cl:'orange'};
   if(p.hold?.type==='clock')return {type:'rest',label:'休息 '+left(p.hold.until),cl:'orange'};
   if(p.streak>=s.cfg.max)return {type:'rest',label:'达上限 '+left(p.finished+s.cfg.mins*MIN),cl:'orange'};
   if(!s.wave&&draft.some(g=>ids(g).includes(p.id)))return {type:'on',label:'待上场',cl:''};
   return {type:'queue',label:'候场',cl:'blue'}
 }
 function nextDraw(){
   nextGames=[];
   if(s.endedAt||R.shortage(s)||(page!=='live'&&page!=='schedule'&&!Rooms.hosting())||s.clock)return;
   const now=Date.now();
   if(s.cfg.mode==='sync'){
     if(s.wave){
       const {t,when}=R.project(s,now);
       nextGames=s.plan[0]?.games||R.draw(t,when);return;
     }
     if(!draft.length)return;
     if(s.plan[1]){nextGames=s.plan[1].games;return}
     const t=copy(s);
     if(R.begin(t,draft,now,extra))return;
     const when=now+s.cfg.duration*MIN;
     draft.forEach(g=>R.finish(t,g.c,when));
     nextGames=R.draw(t,when)
   }else{
     const t=copy(s),timeline=new Map();
     if(draft.length)R.begin(t,draft,now,extra);
     for(const g of live(t)){
       g.score=null;g.projected=true;
       const when=Math.max(now,g.start+s.cfg.duration*MIN);
       if(!timeline.has(when))timeline.set(when,[]);
       timeline.get(when).push(g.c)
     }
     for(const [when,cs] of [...timeline].sort((a,b)=>a[0]-b[0])){
       for(const c of cs)R.finish(t,c,when);
       const suggestion=R.draw(t,when,{only:cs});
       if(suggestion.length&&!R.begin(t,suggestion,when))nextGames.push(...suggestion)
     }
   }
 }
 let planIssue='';
 function refreshDraft(){
   planIssue='';
   eligible=R.eligibility(s);
   if(s.endedAt||s.wave||s.clock||R.shortage(s)||R.missing(s))draft=[];
   else if(s.cfg.mode==='sync'&&s.plan.length){
     planIssue=R.validate(s,s.plan[0].games);
     if(!planIssue&&s.insertPolicy==='off'&&s.plan[0].games.some(g=>g.insert))planIssue='已关闭穿插单打，请调整预排';
     draft=planIssue?[]:copy(s.plan[0].games)
   }
   else if(Fixtures.flexible(s)&&live(s).length)draft=[];
   else draft=R.draw(s,Date.now(),{extra,salt,force:forceCourt,allowInsert:!noInsert});
   manual=false;changed=false;
 }
 function board(c,groups,only,main){
   const playing=s.running[c],sync=s.cfg.mode==='sync',g=playing||draft.find(x=>x.c===c);
   const done=s.wave?.cs.includes(c)&&!playing,projected=nextGames.find(x=>x.c===c);
   const timer=playing?stamp(playing.start):'00:00';
   const names=t=>`<div class="team">${t.map(id=>{
     const p=byId(s,id);
     if(!p)return '';
     const running=playing?1:0;
     return `<button class="athlete" data-act="person:${id}" title="${esc(p.name)} · 查看球员"><b><span class="ell">${esc(p.name)}</span></b><span class="note">${p.games+running} 场 · 连打 ${p.streak+running}</span></button>`
   }).join('')}</div>`;
   const title=g?(playing?.flex?'第 '+playing.rnd+' 轮 · ':'')+matchType(g):cname(s.cfg.courts[c]);
   const next=projected?esc(versus(projected)):(R.shortage(s)?'补齐名单后再排场':s.clock?'短休后重新安排':s.wave&&!playing?'等待其余场地结束':g?'需休息或调整后再排':'等待人员就绪');
   let actions='';
   if(playing)actions=btn('score:'+c,'记比分','score')+(only?main:btn('end:'+c,'结束本场','check','primary'));
   else if(!s.wave&&!s.clock)actions=btn('swap:'+c,g?'手动换人':'手动排场','swap')+
     (only?main:sync?'':btn('start:'+c,'开始本场','play','primary',g?'':'disabled'));
   else if(only&&s.clock)actions=main;
   const reason=s.clock?'集体短休':done?'本场已结束':s.wave?'本轮未开场':'暂时无法排满';
   const description=s.clock?'休息结束后重新匹配':s.wave?'待本轮全部结束后统一换人。':!eligible.counts['c'+c]?'没有符合项目、性别及搭档限制的组合，请检查本场设置。':'可用球员不足，检查休息名单、其他场地或改为单打。';
   const group=groups[c]||[];
   return `<article class="card" data-court="${c}">
    <div class="spread cardtop"><div class="row"><span class="row courtNo">${ic('live')}${c+1} 号场</span>${tag(title,g?.insert?'orange':'')}</div>
     <div class="row tight"><span class="timer row ${playing?'running':''}">${ic('timer')}${timer}</span>${only?'':icon('cmenu:'+c,'场地操作','more')}</div></div>
    ${g?`<div class="field">${lines}${names(g.teams[0])}<span class="net ${g.score?'score':''}">${Form.text(g.score)}</span>${names(g.teams[1])}</div>`:`<div class="emptyCourt">${ic(done?'check':s.clock?'cup':'players')}<h3>${reason}</h3><p>${description}</p></div>`}
    <div class="soon"><b>下场建议</b><span class="ell grow" title="${next}">${next}</span>${projected?icon('preview:'+c,'查看下一场','right'):''}</div>
    ${g&&ids(g).length===2?`<div class="minor muted" style="margin:0 0 11px">${group.length?`本组轮休　${group.map(x=>esc(name(x))).join('、')}`:'本组暂时无替补，可从公共候场区补入'}</div>`:''}
    ${actions?`<div class="cardActions">${actions}</div>`:''}</article>`
 }
 function queue(groups){
   const tags=[['queue','候场','players'],['rest','休息中','cup'],['away','暂离','clock'],['gone','已退场','flag']];
   const eligibleQueue=people(s).filter(p=>getStatus(p).type==='queue').sort((a,b)=>a.idle-b.idle||a.games-b.games);
   const planned=groups||{};
   const wPrev=p=>'上场在 '+(p.last+1)+' 号场';
   const content=tags.map(([k,t,i])=>{
     let list=k==='queue'?eligibleQueue:s.players.filter(p=>!p.hidden&&getStatus(p).type===k);
     if(!list.length)return '';
     return `<div class="qgroup"><div class="qt">${ic(i)}${t} · ${list.length}</div><div class="rows">${list.map(p=>{
       const c=Object.keys(planned).find(j=>planned[j].includes(p.id));
       const next=nextGames.find(g=>ids(g).includes(p.id));
       const plannedRow=s.plan.find(row=>row.games.some(g=>ids(g).includes(p.id)));
       const upcoming=plannedRow?.games.find(g=>ids(g).includes(p.id));
       const hint=upcoming?'第 '+plannedRow.round+' 轮 · '+(upcoming.c+1)+' 号场':c!==undefined?(+c+1)+' 号场轮休':next?'下场建议 '+(next.c+1)+' 号场':p.last>=0?wPrev(p):'公共候场';
       return `<button class="item" data-act="person:${p.id}">${avatar(p)}<div class="grow ell"><b class="ell">${esc(p.name)}</b>${k==='queue'||k==='rest'?`<small class="ell">${hint}${s.started&&k==='queue'?' · '+stamp(p.idle):''}</small>`:''}</div><span class="sm ${k==='rest'?'warn':'muted'}">${k==='rest'?getStatus(p).label:`已打 ${p.games} 场`}</span>${ic('right')}</button>`
     }).join('')}</div></div>`
   }).join('');
   return `<aside class="panel queue"><div class="spread"><h3 class="row">${ic('players')}场边名单</h3>${link('add','加人','add')}</div>${content||'<div class="minor muted mt">本轮全员上场</div>'}
   ${!live(s).length&&people(s).length===4&&!s.clock?`<div class="qgroup below">${link('restAll','集体短休','cup')}</div>`:''}</aside>`
 }
 function notices(){
   const a=[];
   if(s.clock)return info(`集体休息中　${left(s.clock)}　${link('unpause','提前结束休息')}`,'att');
   const issue=R.missing(s);
   if(issue)return info(esc(issue)+link('nav:players','补充评级','edit')+link('nav:settings','调整模式'),'att');
   if(planIssue&&!s.wave){
     const r=s.plan[0];
     return info(`<b>第 ${r.round} 轮暂时不能开场</b>　${esc(planIssue)}。${r.locked?'本轮已锁定，可在赛程页解锁。':r.pause?'建议完整休息 '+s.cfg.mins+' 分钟再开始。':'可以按实际出勤情况重排。'}<div class="actions">${link('restAll','集体短休','cup')}${!r.locked?link('retryPlan','重新排场','shuffle'):''}${link(page==='schedule'?'scheduleView:all':'nav:schedule',page==='schedule'?'全部对阵':'查看赛程','schedule')}</div>`,'att')
   }
   if(eligible.excluded.length)a.push(info(`<b>${eligible.excluded.map(p=>esc(p.name)).join('、')}</b> 目前没有符合规则的对阵。请检查性别、项目意愿或固定搭档。可开放自由单打、跨类型双打或调整场地。${link('nav:settings','检查设置')}`,'att'));
   const constrained=R.constraints(s);
   if(constrained&&!eligible.excluded.length)a.push(info(esc(constrained)+link('nav:settings','调整场地规则'),'att'));
   const inserted=draft.filter(g=>g.insert);
   if(inserted.length){
     const off=benchNames(draft.concat(live(s)));
     a.push(info(`<b>建议插入单打</b>　${inserted.map(g=>g.c+1+' 号场 '+esc(versus(g))).join('，')}。本次休息 ${off.map(esc).join('、')||'无人'}。${s.insertPolicy==='auto'?'已允许自动穿插。':'开场时可确认。'}${!s.plan.length?link('decline','保留双打方案'):''}`,'att'))
   }
   if(extra)a.push(info(`当前预览已放宽自动连打保护，仅对这次开场生效。${link('revertExtra','恢复保护')}`,'att'));
   if(!s.wave){
     const problem=draft.length?R.validate(s,draft,extra):'';
     if(problem)a.push(info(esc(problem)+'。请重新匹配或调整赛程。','att'));
     if(!extra&&courtIds(s).length>draft.length+live(s).length){
       a.push(info(`部分场地空闲，可临时改为单打、少开场或集体短休。<div class="actions">${link('restAll','集体短休','cup')}${!Rooms.peer()&&!s.plan.length&&s.cfg.max<R.MAX_STREAK?link('extra','临时放宽连打限制'):''}${link('nav:settings','改场地')}</div>`,'att'))
     }
   }
   const tip=R.loadAdvice(s);
   if(tip&&!inserted.length&&!live(s).length&&!s.history.length&&!a.length)a.push(info(esc(tip),''));
   return a.join('')
 }
 function hero(){
   return `<div class="liveHeading"><div class="row"><h1 class="ell" title="${esc(s.title)}">${esc(s.title)}</h1>${icon('rename','修改活动名称','edit')}</div>
    ${Rooms.hostButton()}<div class="row liveMeta"><button data-act="nav:players">${people(s).length} 人到场</button><i></i><button data-act="nav:settings">${courtIds(s).length} 片场地</button><i></i><button data-act="mode">${Fixtures.flexible(s)?'自由开赛':modes[s.cfg.mode]}${ic('down')}</button></div>
    </div>${liveSummary()}${Friends.bar()}`
 }
 function rosterPrompt(){
   const n=R.roster(s).length;
   if(Rooms.friends())return `<section class="panel rosterPrompt">
    <h3 class="row">${ic('players')}${n?'已报名 '+n+' 人':'邀请球友'}</h3>
    <p class="wraptext">${n?R.roster(s).map(p=>esc(p.name)).join('、'):'把邀请链接发到群里，大家用自己的手机报名。'}</p>
    <div class="actions">${page==='players'?btn('add','添加球员','add','small'):btn('nav:players','管理名单','players','small')}${btn('batch','批量添加','import','small')}</div>
    ${s.clock?link('unpause','结束集体休息','cup'):''}
   </section>`;
   return `<section class="panel rosterPrompt">
     <div class="row">${ic('players')}<h3>${n?'名单有 '+n+' 人':'名单为空'}，还需 ${4-n} 人</h3></div>
     <p>${hasRunning()?'本场可以正常结束。':''}满 4 人后可继续排场。${s.history.length?'已完成的比赛和比分都保留在「赛程」里。':'可以先补上名单，场地和规则会保留。'}</p>
     <div class="actions">${btn('add','添加球员','add','primary small')}${btn('batch','批量添加','import','small')}</div>
     ${s.clock?link('unpause','结束集体休息','cup'):''}
   </section>`
 }
 function liveView(){
   const active=live(s),count=active.length,sync=s.cfg.mode==='sync';
   const short=R.shortage(s);
   const on=!!count,waiting=draft.length>0;
   const groups=R.buildGroups(s,active.concat(draft));
   const courts=courtIds(s),only=courts.length===1;
   const round=short&&!on?'等待补齐名单':on&&active.some(g=>g.flex)?(new Set(active.map(g=>g.rnd)).size===1?'第 '+active[0].rnd+' 轮':'多轮进行中'):sync?`第 ${s.round} 轮`:only?'第 '+(s.history.filter(g=>g.c===courts[0]).length+1)+' 局':'各场独立';
   const main=s.clock?btn('unpause','结束休息','play','primary'):on?
     btn('endAll',only?'结束本场':'全部结束','check','primary'):
     btn('startAll',draft.some(g=>g.insert)?'确认开场':only?'开始比赛':'全部开始','play','go',waiting?'':'disabled');
   const tools=`<div class="tools">
     ${big?btn('big','退出大字','board'):`${canUndo()?icon('undo','撤销上一步','undo'):''}${!short&&!s.wave&&!s.clock?btn('shuffle','<span class="deskLabel">重排</span>','shuffle','','aria-label="重新匹配"'):''}${icon('liveMore','更多操作','more')}`}
     ${only||short&&!on?'':main}</div>`;
   if(short&&!on&&Rooms.friends())return hero()+`<div class="spread topbar"><h2>报名中</h2>${tools}</div>`+rosterPrompt();
   if(short)return `${hero()}<div class="spread topbar"><h2>${round}</h2>${tools}</div>
     <div class="dashboard"><div class="stack">${rosterPrompt()}
       ${on?`<div class="courts ${only?'one':''}">${active.map(g=>board(g.c,groups,only,main)).join('')}</div>`:''}
     </div>${R.roster(s).length?queue(groups):''}</div>`;
   return `${hero()}<div class="spread topbar"><div class="row title"><h2>${round}</h2>${big?'':link('jumpQueue','场边 '+people(s).filter(p=>['queue','rest'].includes(getStatus(p).type)).length,'down','quickQueue')}${tag(`<span class="dot"></span>${s.clock?'短休中':on?'比赛中':'待开场'}`,on?'':'gray')}</div>${tools}</div>
    <div class="dashboard"><div class="stack">
    ${betaLabel(R.profile(s))}${notices()}
    <div class="courts ${only?'one':''}">${courts.map(c=>board(c,groups,only,main)).join('')}</div>
    ${on&&draft.length?btn('startAll','开启所有空场','play','faint'):''}
    <button data-act="nav:settings" class="ruleline below">${ic('settings')} ${fairNames[s.cfg.fair]} · ${effectiveName(s.cfg)} · 最多连打 ${s.cfg.max} 场 ${ic('right')}</button>
    </div>${queue(groups)}</div>`
 }
