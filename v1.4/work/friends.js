// In a friends' room everybody manages the same activity. This module only
// bridges the shared UI to the owner. Local archives and templates never travel.
const Friends=(()=>{
  let room=null, me=null, identityKey='';
  const state=()=>room?.data;
  const ended=()=>room?.status==='ended';
  // Follow elapsed time on the host even if the two phones have different clocks.
  const time=()=>room?(room.pausedAt??room.anchor+performance.now()):Date.now();
  const revision=()=>room?.rev||'';
  const self=()=>me&&R.roster(s).find(p=>p.id===me[0]&&p.joined===me[1]);
  function enter(code){
    identityKey='brt.me.'+code;me=null;
    try{me=JSON.parse(sessionStorage.getItem(identityKey))}catch(_){}
  }
  function identify(ref){
    me=ref;
    try{sessionStorage.setItem(identityKey,JSON.stringify(me))}catch(_){}
    if(page==='live'||page==='players')render();
  }
  function choose(id){
    const p=R.roster(s).find(x=>x.id===id);
    if(id&&!p)throw Error('名单已更新，请重新选择');
    close();identify(p?[p.id,p.joined]:null);
    toast(p?'已在本机标记为我 · '+p.name:'已取消标记，报名记录保留');
  }
  const mine=p=>Rooms.friends()&&self()===p;
  function identifyButton(p){
    if(!Rooms.friends())return '';
    return self()===p?link('roomIdentify:0','取消「这是我」标记','user'):btn('roomIdentify:'+p.id,'这是我','user','small faint');
  }
  const count=()=>R.roster(s).length;
  const summary=()=>`已报名 ${count()} / 20${R.shortage(s)?' · 还差 '+R.shortage(s)+' 人':''}`;
  function invitePanel(){
    return `<div class="shareInfo"><b>球友共管</b><span id="sharedCount">${summary()}</span>
      <small>持链接者都能报名、查看评级、调整名单和管理比赛。请只发给信任的球友。</small>
      <small id="hostActivity" role="status"></small></div>`;
  }
  function bar(){
    if(!Rooms.friends()||big||ended())return '';
    const p=self(),full=count()>=20;
    const action=p?btn('person:'+p.id,`<span class="ell">${esc(p.name)}</span> · 我的状态`,'user','small faint'):
      full?(page==='players'?'':btn('nav:players','查看名单','players','small')):btn('roomSignup','我要报名','add','primary small');
    return `<section class="signupBar"><div class="grow">
      <b>球友共管</b><span>${summary()}</span>
      <small>${p?'我 · '+getStatus(p).label+(p.restNext?' · 打完休息一局':''):full?'已满员。点名单中的昵称可标记「这是我」':count()?'已在名单中？点昵称选择「这是我」':'进房就能报名，一起排场、记分'}</small>
      </div>${action}</section>`;
  }

  // Keep a snapshot below the relay frame limit. Larger activities are read in
  // sections of the same revision, never mixed across two rounds.
  const size=4500;
  function snapshot(host){
    if($('#sharedCount'))$('#sharedCount').textContent=summary();
    const data={activity:s,draft,nextGames,extra,planIssue,manual,
      undo:canUndo(),restore:reversibleFinish(),restoreRoster:canRestoreRoster()};
    const raw=JSON.stringify(data);
    if(raw!==host.raw){
      host.raw=raw;
      host.rev=R.uid();
      host.version=(host.version||0)+1;
    }
    const header={friends:true,rev:host.rev,version:host.version};
    return new TextEncoder().encode(raw).length<19000?{...header,data}:
      {...header,parts:Math.ceil(raw.length/size),first:raw.slice(0,size)};
  }
  function execute(host,op,{rev,values,i}){
    if(host.mode!=='open'||host.activity!==s.id||host.until<=Date.now()||host.status!=='online')throw Error('房间已暂停');
    if(op==='section'){
      if(rev!==host.rev||!Number.isInteger(i)||i<1||i*size>=host.raw.length)throw Error('赛程有变化，正在更新');
      return {ok:true,text:host.raw.slice(i*size,(i+1)*size)};
    }
    if(!values||typeof values!=='object'||Array.isArray(values))throw Error('请核对提交内容');
    // Registration appends a unique name. Scores and attendance carry their
    // own before-values, so independent simultaneous changes can both succeed.
    if(op==='settings'&&values.before!==JSON.stringify([s.title,s.cfg]))
      throw Error('设置已更新，请重新打开设置后再操作');
    if(rev!==host.rev&&!['signup','score','finish','status','settings'].includes(op))
      throw Error('球局已更新，请重新打开后再操作');
    // A player viewing their own card should not block the rest of the group.
    const harmless=op==='signup'||$('#modal [data-act^="status:"]')||$('#modal [data-act="roomSignupSave"]');
    if(!harmless||pending||$('#manualType')||op==='settings')CoPlay.validateEditor(op,values);
    const result=applyOperation(op,values,true);
    snapshot(host);
    return {...result,version:host.version};
  }
  async function unpack(r,packet){
    if(packet.data)return packet.data;
    const {parts,first,rev}=packet;
    if(!Number.isInteger(parts)||parts<2||parts>4800||typeof first!=='string'||first.length!==size)throw Error();
    const pieces=[first];
    for(let i=1;i<parts;i+=3){
      if(r.loadingRev!==rev)throw Error();
      const jobs=[];
      for(let j=i;j<Math.min(i+3,parts);j++)jobs.push(r.pipe.request('section',{rev,i:j}));
      for(const result of await Promise.all(jobs)){
        if(!result.ok||typeof result.text!=='string'||result.text.length>size)throw Error();
        pieces.push(result.text);
      }
    }
    return JSON.parse(pieces.join(''));
  }
  async function receive(r,packet){
    const {rev,version}=packet;
    if(r.status==='ended'||r.loadingRev===rev)return;
    r.anchor=packet.sentAt-performance.now();
    if(r.rev===rev){r.status='online';status();return}
    clearTimeout(r.retry);
    r.loadingRev=rev;
    try{
      const data=await unpack(r,packet);
      if(r.loadingRev!==rev||r.status==='ended')return;
      const activity=validateData(data.activity);
      for(const games of [data.draft,data.nextGames]){
        if(!Array.isArray(games)||games.length>6||!games.every(g=>courtIds(activity).includes(g.c)&&
          CoPlay.validTeams(g.teams,id=>Number.isSafeInteger(id)&&!!byId(activity,id))))throw Error();
      }
      if(!r.friend){
        room=r;r.friend=true;enter(r.code);
        document.body.className='cohost';
        $('#mobile').hidden=false;
        page='live';activityOpen=true;
      }
      Object.assign(r,{data,rev,version,status:'online'});
      s=activity;draft=data.draft;nextGames=data.nextGames;planIssue=String(data.planIssue||'');
      extra=!!data.extra;manual=!!data.manual;eligible=R.eligibility(s);changed=false;
      if($('#sharedCount'))$('#sharedCount').textContent=summary();
      if(page==='settings'&&$('#main').dataset.dirty==='yes')status();
      else render();
      if(r.commit)r.commit();
    }catch(_){
      if(r.loadingRev!==rev||r.status==='ended')return;
      r.retry=setTimeout(()=>r.pipe.refresh(),1500);
      if(r.friend){r.status='offline';status()}
      else $('#guestStatus').textContent='正在重新同步球局…';
    }finally{
      if(r.loadingRev===rev)r.loadingRev=null;
    }
  }
  function status(){
    if(!room)return;
    const {status,busy}=room, online=status==='online',ended=status==='ended';
    room.pausedAt=online?null:time();
    const el=$('#guestStatus');
    if(el){
      el.className='signal '+status;
      el.textContent=online?(busy?'同步中':'已连接'):ended?'已结束':'重连中';
    }
    $('#banner').innerHTML=online?'':info(ended?'本次共享已结束。可查看最后收到的赛程，或退出房间。':'同步已暂停，请确认房主在线。可点右上角刷新重连，恢复后再提交。','att');
    if(ended)$('[data-act="roomRefresh"]').hidden=true;
  }
  function freeze(){
    if(!ended())return;
    const browse=['nav','big','scheduleView','agendaJump','statsTab','filter','exportMenu','jumpQueue','preview'];
    for(const el of $$('#main [data-act],#main input,#main select')){
      if(!browse.includes((el.dataset.act||'').split(':')[0]))el.disabled=true;
    }
  }
  function send(op,values){
    if(room.status!=='online')throw Error(room.status==='ended'?'共享已结束':'请等待房间重新连接');
    if(room.busy)throw Error('上一步正在同步，请稍候');
    const form=$('#modal .dialogbody');
    const rev=(form?dlg:$('#main')).dataset.revision;
    if(op==='settings')values.before=form?dlg.dataset.settings:$('#main').dataset.settings;
    room.busy=true;status();
    if(form)toast('正在同步…');
    room.pipe.request(op,{rev,values}).then(result=>{
      const finish=()=>{
        room.busy=false;room.commit=null;status();
      };
      if(!result.ok){
        finish();
        toast(result.error||'请刷新核对结果');
        room.pipe.refresh();return;
      }
      // The acknowledgement often arrives ahead of the refreshed screen.
      const timer=setTimeout(()=>{
        finish();room.pipe.refresh();toast('操作已提交，正在获取最新球局');
      },11000);
      room.commit=()=>{
        if(room.version<result.version)return;
        clearTimeout(timer);finish();
        if(form&&form!==$('#modal .dialogbody'))return;
        if(form)close();
        afterOperation(op,result);
        if(op==='generate')render();
        toast(result.message);
      };
      room.commit();
    });
  }
  const localOnly=['home','library','import','collection','textImport','loadText','new','replace','clear',
    'saveTpl','commitTpl','importTpl','templateMore','reuse','openArchive','clearArchive','delCurrent','delArchive'];
  function blocked(a){
    if(localOnly.includes(a)){toast('此操作仅在本机活动中可用');return true}
    return false;
  }
  return {state,ended,time,revision,enter,identify,mine,identifyButton,choose,invitePanel,bar,snapshot,execute,receive,status,freeze,send,blocked};
})();
