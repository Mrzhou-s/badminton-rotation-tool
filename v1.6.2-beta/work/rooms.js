// Room bindings live outside the portable activity, templates and exports.
const Rooms = (() => {
  const site = '@@SITE@@';
  const {hour,day,week}=RoomStore;
  const sessionKey='brt.return.v1.6.2-beta';
  const modeName=m=>m==='open'?'球友共管':'主办方管理';
  const shortSave='仅本次窗口有效，关闭后可能需要新建房间。';
  const spanField=(hours=12)=>`<label class="shareHours">本次在线共享<select id="roomHours"><option value="12">12 小时</option><option value="24" ${hours===24?'selected':''}>24 小时</option></select></label>`;
  const hours=()=>+$('#roomHours')?.value===24?24:12;
  const bound=()=>!guest&&s&&RoomStore.get(s.id);
  const roomInfo=room=>`<p><b>${esc(s.title)}</b> · ${modeName(room.mode)}${s.endedAt?' · 仅查看结算':''}</p><small>最后保存 ${date(s.updated||s.created)} · 原邀请保留至 ${date(room.keepUntil)}</small>`;
  let host = null;
  let guest = null;
  let publishing = false;
  let creating = false;
  let expires,checked=false;
  const warned=new Set();
  function remindBinding(row){
    if(!row||row.ended||row.keepUntil-Date.now()>day||warned.has(row.activity))return;
    warned.add(row.activity);toast('原邀请将于 '+date(row.keepUntil)+' 到期，比赛记录会保留。')
  }
  const activeSettings=()=>guest?.form?.cfg;
  const access=(op)=>!!guest&&!guest.data?.endedAt&&guest.status==='online'&&CoPlay.can(guest.data?.permission,op);
  function permissionPanel(){
    const level=host.permission;
    const edit=level!=='view';
    const fast=edit?btn('roomGrant:view','收回权限','lock','small'):btn('roomGrant:manage','一键开放协作','unlock','primary small');
    return `<div class="permissionPanel">
      <div class="spread wrap"><b>${CoPlay.labels[level]}</b>${fast}</div>
      <p>${edit?CoPlay.descriptions[level]:'开放后，持链接的所有球友可直接改设置、调对阵、开场和记分。'}</p>
      <div class="permissionOptions">${['score','play','manage'].map(id=>
        `<button type="button" data-act="roomGrant:${id}" aria-pressed="${level===id}">${CoPlay.labels[id]}</button>`).join('')}</div>
      <label class="rememberRole"><input type="checkbox" id="roomRemember" ${host.remember?'checked':''}> 本次共享期内记住授权</label>
      <small>刷新保留当前权限。关闭后重开默认只读，暂停、撤权或到期后重新授权。</small>
      <small id="hostActivity" role="status"></small>
    </div>`;
  }
  function grant(level){
    if(s.endedAt||!host||host.mode==='open'||!CoPlay.roles.includes(level)||!$('#hostSignal'))return;
    if(level!==host.permission){
      host.permission=level;host.grant=R.uid();if(level==='view')host.remember=false;RoomStore.put(host);schedule();
    }
    $('.permissionPanel').outerHTML=permissionPanel();
    wireRole();
    $('#hostActivity').textContent=level==='view'?'已收回球友操作权限':'权限已更新，房间内所有球友生效';
    setHostStatus(host,host.status);
  }
  const hosting = () => !!host;
  const peer = () => !!guest?.friend;
  const friends = () => host?.mode==='open'||peer();
  const watching = () => !!guest&&!peer();
  const groupCode = code => 'B62B-'+code.match(/.{1,4}/g).join(' ');
  const invite = code => site + '#room=B62B-' + code;

  function hostButton() {
    if(guest?.status==='ended')return '';
    return `<button type="button" class="roomLaunch" data-act="roomHost">${ic('share')}<span id="roomLaunchLabel">${hostLabel()}</span></button>`;
  }

  function hostLabel() {
    if (peer()) return '邀请球友';
    if (!host) return bound()?'恢复原房间':'共享房间';
    return host.status === 'online' ? (host.permission==='view'?'邀请球友':'协作已开') : host.status === 'offline' ? '房间重连中' : '正在连接';
  }

  function setHostStatus(room, status) {
    if (room !== host) return;
    room.status = status;
    const launch = $('#roomLaunchLabel');
    if (launch) launch.textContent = hostLabel();
    const node = $('#hostSignal');
    if (node) {
      node.className = 'signal ' + status;
      node.innerHTML = status === 'offline' ? '网络中断，正在重连' + link('roomRefresh','重试连接','repeat')
        : status === 'online' ? '房间已连接' : '正在连接';
    }
  }

  function onlineHelp() {
    modal('需要支持加密的浏览器', `<div class="stack">
      <p>请通过下方 HTTPS 网址进入，或把网址复制到系统浏览器。已有活动可以先在「我的活动」里备份。</p>
      <a class="btn primary" href="${site}">打开在线版</a>
      <input readonly value="${site}" aria-label="在线版地址">
    </div>`);
  }

  function hostDialog() {
    if (host||peer()) return showInvite();
    if (!RoomWire.available()) return onlineHelp();
    if (!RoomStore.stored()&&!checked)return RoomStore.ready().then(()=>{checked=true;hostDialog()});
    if (page==='home'&&hasRunning()) goPage('live');
    if (bound()&&page!=='home')return pausedDialog();
    if (RoomStore.other())return takeover();
    if (s.endedAt&&page!=='home')return toast('原邀请已失效。成绩仍保留，可导出分享。');
    const fresh=page==='home', open=fresh?!home.raw.trim():!R.roster(s).length;
    const mode=(value,title,detail,checked)=>`<label class="roomMode">
      <input type="radio" name="signupMode" value="${value}" ${checked?'checked':''}>
      <span><b>${title}</b><small>${detail}</small></span></label>`;
    modal('创建共享房间', `<div class="stack roomIntro">
      <div class="roomModes" role="radiogroup" aria-label="房间模式">
        ${mode('host','主办方管理','房主统一添加球员。其他人默认只读，由房主开放记分或比赛管理权限。',!open)}
        ${mode('open','球友共管','球友点链接就能报名。所有人可管理本场名单、查看评级、排赛、开场、轮休和记分。',open)}
      </div>
      <p>${fresh?(home.raw.trim()?'带入首页已填名单和玩法。':'可以先建空房，满 4 人后排场。')+(hasActivity()?'原活动会保存在历史中。':''):'共享当前活动「'+esc(s.title)+'」。'}请只邀请信任的球友。</p>
      ${spanField()}
      ${RoomStore.stored()&&!unsafe?'':info(shortSave,'att')}
      <small>请保持主持页在线，防止电脑休眠。各自用流量即可。房间绑定此活动与浏览器，经第三方中继加密同步。换设备或导入备份需另开房。</small>
    </div>`, footer('roomCreate','创建房间','share'));
  }

  function makeQR(url) {
    const qr = qrcode(0,'M');
    qr.addData(url);
    qr.make();
    return qr.createSvgTag({cellSize:5,margin:20,scalable:true});
  }

  function showInvite(room=host||guest){
    if(!room)return;
    const code=room.owner?.code||room.code;
    const paused=!guest&&!host, url=invite(code);
    modal(paused?'恢复原房间':'邀请球友',`<div class="roomShare">
      ${host?'<span id="hostSignal" role="status"></span>':''}
      ${paused?roomInfo(room):s.endedAt?'<b>活动已结束 · 只读结算</b>':friends()?Friends.invitePanel():permissionPanel()}
      ${paused?`<small>${room.until>Date.now()&&!room.paused?'仍在原共享时段，恢复后沿用原截止时间。':'已暂停，可用原邀请续开。'}${room.mode==='host'?room.remember&&room.until>Date.now()?'已记住本时段的授权。':'恢复后默认只读。':''}</small>
        ${room.until>Date.now()&&!room.paused?'':spanField(room.hours)}
        ${btn('roomResume','恢复原房间','play','primary')}`:''}
      ${host?`<small id="roomExpiry">本次共享至 ${date(host.until)} · 需保持主持页在线</small>${host.saved?'':info(shortSave,'att')}`:''}
      <div class="roomQR">${makeQR(url)}</div>
      <b class="roomCode">${groupCode(code)}</b>
      <input aria-label="邀请链接" id="inviteURL" readonly value="${url}">
      <div class="actions">${btn('roomCopy','复制邀请链接','share','primary')}${btn('roomCode','复制房间码','paste')}</div>
      <small>微信扫一扫，或在 1.6.2 Beta 首页加入房间</small>
      ${guest?recentButton():`<div class="actions">${host?link('roomPause','暂停共享','cup'):''}${link('roomMore','更多 · 管理邀请','settings')}</div>`}
    </div>`);
    if(host)setHostStatus(host,host.status);
    wireRole()
  }
  function wireRole(){
    if($('#roomRemember'))$('#roomRemember').onchange=e=>{
      if(host){host.remember=e.target.checked;RoomStore.put(host)}
    }
  }
  function more(){
    const room=host||bound();
    if(!room||guest)return;
    modal('管理邀请',`<div class="stack">
      ${roomInfo(room)}
      <p>房主离线时，球友可打开原链接等待。暂停仅停止同步，恢复后沿用同一条邀请。</p>
      ${host?spanField(room.hours)+btn('roomRenew','从现在续开','repeat','faint'):''}
      ${btn('roomReset','重置邀请','repeat','faint')}
      ${s.endedAt?'':btn('roomMode','切换为'+modeName(room.mode==='open'?'host':'open'),'players','faint')}
      ${btn('roomStop','永久解散','end','bad')}
      <small>重置、切换模式和永久解散都会让原群链接失效。比赛数据会保留。</small>
    </div>`,btn('roomHost','返回原邀请','share','small'))
  }
  function pausedDialog(){
    if(RoomStore.other())return takeover();
    if(!bound())return hostDialog();
    showInvite(bound())
  }
  function takeover(){
    return ask('已有主持页',`<p>请返回原来的主持页操作，也可以在本页接管。接管会先载入最新保存的活动，旧页停止写入。未提交的表单不会带入。</p>`,'接管主持',()=>{
      if(!bound())return toast('请在原主持页暂停共享后再试');
      RoomStore.acquire(s.id,true);
      try{sessionStorage.setItem(sessionKey,JSON.stringify({id:s.id,take:true}))}catch(_){}
      location.reload()
    },false,'返回主持页')
  }
  function recentButton(){
    if(!guest?.entered)return '';
    return link('roomRecent',RoomStore.recent()?.code===guest.code?'移除最近加入':'在本机记住 24 小时','folder')
  }

  async function copyInvite(onlyCode) {
    const code=host?.owner.code||guest?.code||bound()?.owner.code;
    const input = $('#inviteURL');
    if (!input||!code) return;
    input.value = onlyCode ? 'B62B-'+code : invite(code);
    input.focus();
    input.select();
    input.setSelectionRange(0,input.value.length);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(onlyCode?input.value:'「'+(watching()?guest.data.title:s.title)+'」羽球轮转助手 1.6.2 Beta\n'+input.value);
      else if (!document.execCommand('copy')) throw Error();
      if (input !== $('#inviteURL')) return;
      const button = $(onlyCode ? '[data-act="roomCode"]' : '[data-act="roomCopy"]');
      const original = button.innerHTML;
      button.textContent = '已复制';
      setTimeout(() => { button.innerHTML = original; }, 1600);
    } catch (_) {
      if (input === $('#inviteURL')) toast('请长按已选中的内容复制');
    }
  }

  function resetRole(room){
    room.permission='view';room.remember=false;room.grant=R.uid()
  }
  function changedActivity(){
    const room=host||bound();
    if(!room||guest||room.activity!==s.id||room.keepUntil<=Date.now()||RoomStore.other())return;
    if(s.endedAt||room.ended)resetRole(room);
    room.ended=!!s.endedAt;
    room.keepUntil=s.endedAt?s.endedAt+day:Date.now()+week;
    warned.delete(room.activity);
    RoomStore.put(room);if(host)alarm()
  }
  function stop(reason='pause'){
    const old=host;
    host=null;clearTimeout(expires);RoomStore.release();
    if(!old)return Promise.resolve();
    if(reason==='pause'){
      resetRole(old);old.until=0;old.paused=true;
      if(old.keepUntil>Date.now())RoomStore.put(old)
    }
    const label=$('#roomLaunchLabel');
    if(label)label.textContent=hostLabel();
    if($('#hostSignal')||$('#roomExpiry'))close();
    if(s?.endedAt&&page!=='home'||old.mode==='open'&&['live','players'].includes(page))render();
    return old.pipe?.close(reason==='pause'?'pause':reason==='end')||Promise.resolve()
  }
  function remove(list){
    for(const a of list){
      if(host?.activity===a.id)stop('end');
      RoomStore.drop(a.id)
    }
  }
  function start(saved,auto=false){
    if(creating||host||guest)return;
    const mode=(saved?saved.mode:$('[name="signupMode"]:checked')?.value)==='open'?'open':'host';
    const duration=hours();
    let fresh;
    if(!saved&&page==='home'){
      try{
        const {values,cfg}=homeData();
        fresh=setupActivity(values,cfg,home.custom?.title||newName(),{insert:home.custom?.insert})
      }catch(e){return toast(e.message)}
    }
    const open=()=>connectHost(mode,saved,fresh,duration,auto);
    return fresh?confirmGenders(fresh,open,'创建房间'):open()
  }
  function validHost(room=host){
    if(!room||room!==host||room.activity!==s.id)return false;
    if(room.conflict||!RoomStore.owned()){displaced();return false}
    if(room.keepUntil<=Date.now()||room.until<=Date.now()){tickRoom();return false}
    return true
  }
  function displaced(){
    if(guest)return;
    if(host)stop('displaced');
    preserveOnReload=true;unsafe=true;
    storageMsg='另一窗口正在主持。本页已停止写入，返回原主持页或点「共享房间」接管。';
    if(s)head()
  }
  function tickRoom(){
    const now=Date.now(),room=host;
    if(guest){
      if(guest.keepUntil&&guest.keepUntil<=now&&guest.status!=='ended')invalidate(guest);
      const recent=RoomStore.recent();
      if(guest.remembered&&recent?.code!==guest.code){
        guest.remembered=false;RoomStore.leave(guest.code);
        if(peer())Friends.enter(guest.code)
      }
      return
    }
    if(room){
      if(room.keepUntil<=now){
        RoomStore.drop(room.activity);stop('end');toast('邀请已到期，已清理房间身份。比赛数据保留。')
      }else if(room.until<=now){
        stop();toast('本次共享已暂停，可点「恢复原房间」沿用原邀请')
      }else if(room.conflict||!RoomStore.owned())displaced();
      else if(room.keepUntil-now<=day&&!room.warnedBinding){
        room.warnedBinding=true;toast('原邀请将于 '+date(room.keepUntil)+' 到期，比赛记录会保留。')
      }else if(room.until-now<=hour/2&&!room.warned){
        room.warned=true;toast('共享还剩不到 30 分钟，可在邀请的「更多」中续开')
      }
    }
    if(!room&&s)remindBinding(bound());
    const expired=RoomStore.sweep();
    if(expired.length&&s&&expired.includes(s.id)){
      if($('#inviteURL'))close();
      const el=$('#roomLaunchLabel');if(el)el.textContent=hostLabel();
      toast('原邀请已过保留期。活动已保留，请重新开房。')
    }
  }
  function alarm(){
    clearTimeout(expires);
    if(host)expires=setTimeout(tickRoom,Math.max(1,Math.min(host.until,host.keepUntil)-Date.now()))
  }
  async function connectHost(mode,saved,fresh,duration,auto,rotate=false){
    if(creating||host&&!rotate||guest)return;
    if(RoomStore.other())return takeover();
    if(preserveOnReload)return toast('此窗口资料不是最新的，请刷新回到最新进度');
    if(saved&&saved.keepUntil<=Date.now())return tickRoom();
    const trigger=dlg.querySelector('[data-act="roomCreate"],[data-act="roomResume"],[data-act="genderContinue"],[data-act="confirmed"]');
    creating=true;
    if(trigger)trigger.disabled=true;
    const previous=s.id;
    try{
      const owner=saved&&!rotate?saved.owner:await RoomWire.create();
      if(previous!==s.id||!auto&&trigger&&(!dlg.open||!dlg.contains(trigger)))return;
      if(fresh)activate(fresh);
      else if(page==='home')goPage('live');
      const now=Date.now();
      const within=saved&&!rotate&&!saved.paused&&saved.until>now;
      const until=within?saved.until:now+duration*hour;
      const current={activity:s.id,mode,owner,until,hours:within?saved.hours:duration,status:'connecting',
        keepUntil:s.endedAt?s.endedAt+day:auto?saved.keepUntil:now+week,
        ended:!!s.endedAt,paused:false,remember:false,permission:'view',grant:R.uid(),
        receipts:!rotate&&saved?.receipts||[]};
      if(within&&!s.endedAt&&mode==='host'&&(auto||saved.remember)){
        current.permission=saved.permission;current.remember=saved.remember
      }
      if(rotate&&host)await stop('end');
      if(rotate)RoomStore.leave(saved.owner.code,true);
      if(!RoomStore.acquire(s.id))return takeover();
      host=current;
      if(mode==='open')Friends.enter(owner.code);
      await RoomStore.put(current,saved?.owner.code||'');
      if(unsafe)current.saved=false;
      if(host!==current||!validHost(current))return;
      const pipe=await RoomWire.connect({
        code:owner.code,owner,
        onCommand:(action,payload,receipt)=>{
          if(!validHost(current)||!current.pipe)throw Error('房间已暂停');
          if(unsafe&&action!=='history'&&!save())throw Error('房主端暂时不能保存。请先备份活动并检查存储空间');
          if(s.endedAt&&action!=='history')throw Error('活动已结束，只有创建者能恢复活动');
          const reply=mode==='open'?Friends.execute(current,action,payload):CoPlay.execute(current,action,payload);
          // A bounded list of opaque acknowledgments is enough to reconcile a
          // lost reply. It is scoped to the invite and never enters a backup.
          if(reply.ok&&action!=='history'){
            current.receipts=current.receipts.slice(-63).concat(receipt);
            RoomStore.put(current);schedule();return {...reply,receipt}
          }
          return reply
        },
        onStatus:status=>setHostStatus(current,status)
      });
      if(host!==current)return pipe.close(false);
      current.pipe=pipe;alarm();
      if(page==='live'||page==='players'||s.endedAt)render();
      setHostStatus(current,current.status);
      if(!auto)showInvite();
      else if(!current.saved)toast(shortSave);
      schedule()
    }catch(_){
      await stop();toast('房间启动失败，请在原浏览器中重试。活动数据已保留。')
    }finally{
      if(trigger)trigger.disabled=false;
      creating=false
    }
  }
  function renew(){
    if(!validHost())return;
    host.hours=hours();host.until=Date.now()+host.hours*hour;
    host.warned=false;RoomStore.put(host);alarm();showInvite();schedule()
  }
  function rotate(changeMode){
    const old=host||bound();
    if(!old||guest||RoomStore.other())return;
    const mode=changeMode?(old.mode==='open'?'host':'open'):old.mode;
    ask(changeMode?'切换为'+modeName(mode):'重置邀请',
      `<p>原群链接将失效。请重新分享新邀请，名单、赛程和成绩保留。${mode==='open'?'持新邀请的球友均可管理名单和比赛。':'新邀请默认只读。'}</p>`,
      '确认换新邀请',()=>connectHost(mode,old,null,old.hours||12,false,true),true)
  }
  function resume(){
    checked=true;
    let back;
    try{back=JSON.parse(sessionStorage.getItem(sessionKey));sessionStorage.removeItem(sessionKey)}catch(_){}
    if(back&&s.id!==back.id){
      const other=archive.find(a=>a.id===back.id);
      if(other&&!hasRunning())activate(copy(other));
      else return library()
    }
    const saved=bound();
    if(!saved&&RoomStore.wasExpired(s.id))toast('原邀请已过保留期。活动已保留，请重新开房。');
    if(!saved||preserveOnReload||!RoomWire.available()){
      if(!saved&&s.id===RoomStore.marker()&&!guest)toast('无法恢复原主持身份，请先核对浏览器和本机保存的活动。');
      if(!RoomStore.other())RoomStore.release();
      if(back)toast('无法恢复原主持身份。请在原设备、原浏览器中打开原活动。');
      return
    }
    if(back?.take)RoomStore.acquire(s.id,true);
    if(RoomStore.other())return takeover();
    remindBinding(saved);
    if(back&&!back.take)return pausedDialog();
    const reload=performance.getEntriesByType?.('navigation')?.[0]?.type==='reload'||performance.navigation?.type===1;
    if(saved.until>Date.now()&&!saved.paused&&RoomStore.marker()===s.id&&(reload||back?.take))return start(saved,true);
    if(back?.take)return start(saved);
    const label=$('#roomLaunchLabel');if(label)label.textContent=hostLabel();
    if(page==='home')render()
  }
  function shortcut(activity){
    const row=RoomStore.get(activity.id);
    if(!row)return '';
    return link('roomBack:'+esc(activity.id),roomTitle(activity),'share')
  }
  function roomTitle(activity){
    return host?.activity===activity.id?'邀请球友':'恢复原房间'
  }
  function back(id){
    if(id!==s.id){
      const other=archive.find(a=>a.id===id);
      if(!other||hasRunning())throw Error('请先结束当前进行中的比赛');
      activate(copy(other))
    }else if(page==='home')goPage('live');
    return hostDialog()
  }
  window.addEventListener('storage',e=>{
    if(e.key===RoomStore.fence&&host&&RoomStore.other())displaced()
  });
  window.addEventListener('pagehide',()=>{
    if(host){RoomStore.release(false);host.pipe?.close(false)}
  });
  window.addEventListener('pageshow',e=>{if(e.persisted&&host)location.reload()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)tickRoom()});
  setInterval(tickRoom,15000);

  // Only the room's public match data and permissions are shared. Personal
  // ratings, private pairing rules, templates and other activities stay local.
  function snapshotForGuests() {
    const pair = g => g.teams.map(side => side.map(id => name(id)));
    const courts = courtIds(s).map(c => {
      const liveGame = s.running[c];
      const game = liveGame || draft.find(g => g.c === c);
      const next = nextGames.find(g => g.c === c);
      const finished = !!s.wave?.cs.includes(c) && !liveGame;
      return {
        number:c+1, mode:game ? matchType(game) : cname(s.cfg.courts[c]),
        status:liveGame ? '比赛中' : s.clock ? '短休中' : finished ? '已结束' : game ? '待上场' : R.shortage(s) ? '等候补人' : '空场',
        teams:game ? pair(game) : [], start:liveGame?.start || 0,
        score:liveGame?.score || null, next:next ? pair(next) : [],
        serial:liveGame?.serial||0,ids:game?.teams||null,insert:!!game?.insert,
        gameNumber:liveGame?.rnd || s.history.filter(g => g.c === c).length + (finished ? 0 : 1)
      };
    });
    const bench = [];
    for (const player of s.players) {
      if (player.hidden || player.status === 'gone') continue;
      const type = getStatus(player).type;
      if (type === 'busy' || type === 'on') continue;
      const until = player.hold?.until || (player.streak >= s.cfg.max && !player.hold ? player.finished + s.cfg.mins*MIN : 0);
      bench.push({name:player.name,type,until,skip:player.hold?.type==='skip' ? player.hold.c+1 : 0,games:player.games});
    }
    const recent = s.history.slice(-6).reverse().map(CoPlay.resultRow);
    return {
      title:s.title, round:s.cfg.mode==='sync' ? s.round : 0,
      pause:s.endedAt?0:s.clock||0, courts, bench, recent, ...CoPlay.description(host),
      endedAt:s.endedAt||0, standings:Results.standings(s)
    };
  }

  function schedule() {
    if (!host || publishing) return;
    publishing = true;
    // Save and render may run in either order during a single user action.
    Promise.resolve().then(() => {
      publishing = false;
      if (!host?.pipe||preserveOnReload) return;
      if(!validHost())return;
      if (changed || !eligible) {
        refreshDraft();
        nextDraw();
      }
      if (!host.pipe.publish({...host.mode==='open'?Friends.snapshot(host):snapshotForGuests(),keepUntil:host.keepUntil,until:host.until,receipts:host.receipts})) setHostStatus(host,'offline');
    }).catch(() => { if (host) setHostStatus(host,'offline'); });
  }

  function joinDialog() {
    if (host) return showInvite();
    if (!RoomWire.available()) return onlineHelp();
    const last=RoomStore.recent();
    modal('加入房间', `<div class="stack">
      ${last?`<div class="spread"><div class="grow"><small>最近加入</small><b class="wraptext">${esc(last.title)}</b></div>${btn('roomLast','进入','play','small')}${link('roomRemoveLast','移除','bin')}</div>`:''}
      <label>邀请链接或房间码
        <input id="roomInput" type="text" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="512" placeholder="粘贴邀请，或输入 B62B 开头的房间码">
      </label>
      <small>球友共管可直接报名和排场。主办方管理由房主统一录入名单、开放权限。</small>
    </div>`, footer('roomEnter','加入房间','players'));
    $('#roomInput').onkeydown = e => { if (e.key === 'Enter') enter(); };
  }

  function parseCode(value) {
    const fragment = String(value).match(/#room=([A-Za-z0-9-]+)/);
    const text=String(fragment?fragment[1]:value).trim();
    return /^B62B[\s\-‐‑–—]/i.test(text)?RoomWire.normalize(text.slice(4)):'';
  }

  function enter() {
    const value=$('#roomInput').value;
    if(/BRT-v(?!1\.6\.2-beta\.html)[\d.]+(?:-beta)?\.html/i.test(value))return toast('这是其他版本的邀请，请直接打开原邀请链接');
    const code = parseCode(value);
    if (!code) return toast('请粘贴完整的邀请链接或 B62B 开头的房间码');
    close();
    const hash = '#room=B62B-' + code;
    if (location.hash === hash) return location.reload();
    location.hash = hash;
  }

  // Keep the invitation in the fragment, outside HTTP requests and referrers.
  function fromLink() {
    if (!location.hash.startsWith('#room=')) return false;
    const code = parseCode(location.hash);
    const local=code&&RoomStore.byCode(code);
    if(local){
      try{sessionStorage.setItem(sessionKey,JSON.stringify({id:local.activity}))}catch(_){}
      history.replaceState(null,'',location.href.split('#')[0]);location.reload();return true
    }
    const room = {code, status:'connecting', data:null, view:'current', older:[], form:null, busy:false};
    guest = room;
    document.body.className = 'spectator';
    document.title = '共享球局 · 羽毛球多人转排场工具';
    $('#top').innerHTML = `<div class="hd"><div class="brand">${logo}共享球局</div>
      <div class="tools">${icon('roomRefresh','刷新对阵','repeat')}${btn('roomLeave','退出房间','','small')}</div></div>`;
    $('#main').innerHTML = '<div id="guestStatus" role="status"></div><div id="guestBoard"></div>';
    if (!code || !RoomWire.available()) {
      room.status = code ? 'unavailable' : 'invalid';
      guestStatus();
    } else {
      connectGuest(room);
    }
    return true;
  }

  function guestStatus() {
    if(peer())return Friends.status();
    const {status,data} = guest;
    const text = {
      online:'同步中', connecting:data?'正在恢复':'等待房主上线', ended:'本次共享已结束 · 原邀请已失效',
      offline:data ? '同步暂停，正在重连' : '等待房主上线',
      invalid:'房间码不完整', unavailable:'这个窗口无法连接房间'
    };
    const details = {
      connecting:'正在获取本场对阵和比分。可点右上角重试，不需要重复报名。',
      ended:data?.endedAt?'保留最后收到的结算结果。':'请联系房主获取新的邀请链接。',
      offline:data ? (guest.busy||guest.uncertain?'结果待确认。':'')+'下方保留最近一次收到的对阵，计时已暂停。' : '请核对房间码并确认房主在线。将自动重连，也可点右上角刷新重试。',
      invalid:'请使用 1.6.2-beta 的邀请链接或以 B62B 开头的房间码，其他版本请直接打开原邀请。',
      unavailable:'请将完整邀请链接复制到支持 HTTPS 和网页加密的浏览器。'
    };
    const seen = guest.updated ? new Date(guest.updated).toTimeString().slice(0,8) : '';
    $('#guestStatus').innerHTML = `<div class="spread"><span class="signal ${status}">${text[status]}</span>
      ${seen && data ? `<small>${seen} 更新</small>` : ''}</div>${details[status] ? `<p>${details[status]}</p>` : ''}`;
    const refresh = $('[data-act="roomRefresh"]');
    refresh.hidden = ['ended','invalid','unavailable'].includes(status);
    if (status!=='online') {
      if(dlg.open)close();
      guest.form=null;
      $$('#guestBoard button').forEach(el=>{el.disabled=!['roomView','roomRank','roomRecent','agendaJump'].includes(el.dataset.act?.split(':')[0])});
    }
    if (!data) {
      $('#guestBoard').innerHTML = `<div class="guestWaiting">${art}</div>`;
    } else if (status !== 'online') {
      $$('#guestBoard [data-since],#guestBoard [data-left]').forEach(node => {
        node.removeAttribute('data-since');
        node.removeAttribute('data-left');
      });
      guest.last = '';
    }
  }

  function safeSnapshot(data) {
    const text = x => typeof x === 'string' && x.length <= 128;
    const number = x => Number.isSafeInteger(x) && x >= 0 && x < 1e14;
    const teams = sides => Array.isArray(sides) && sides.length === 2 &&
      sides.every(side => Array.isArray(side) && side.length >= 1 && side.length <= 2 && side.every(text));
    const validGame = g => g && number(g.number) && g.number <= 6 &&
      Form.validScore(g.score);
    const validSides = a => Array.isArray(a) && (a.length === 0 || teams(a));
    const legacy=data?.standings?.[0]?.sex==null;
    const rank=r=>r&&text(r.name)&&[r.games,r.w,r.l,r.d,r.only,r.full,r.rank].every(number)&&
      Number.isSafeInteger(r.net)&&typeof r.incomplete==='boolean'&&
      (legacy?r.sex==null&&r.ms==null&&r.singles==null:
        ['M','F','U'].includes(r.sex)&&number(r.ms)&&number(r.singles)&&r.singles<=r.games);
    return data && number(data.endedAt)&&Array.isArray(data.standings)&&data.standings.length<=500&&data.standings.every(rank)&&
      text(data.title) && number(data.round) && number(data.pause) && number(data.sentAt) &&
      Array.isArray(data.courts) && data.courts.length <= 6 &&
      data.courts.every(c => validGame(c) && validSides(c.teams) && validSides(c.next) &&
        text(c.mode) && text(c.status) && number(c.start) && number(c.gameNumber)) &&
      Array.isArray(data.bench) && data.bench.length <= R.MAX_PLAYERS &&
      data.bench.every(p => p && text(p.name) && number(p.games) && number(p.until) && number(p.skip) &&
        ['queue','rest','away'].includes(p.type)) &&
      Array.isArray(data.recent) && data.recent.length <= 6 &&
      data.recent.every(g => validGame(g) && teams(g.teams) && number(g.round)) &&
      (data.permission===undefined || CoPlay.valid(data));
  }

  const sideLabel = side => side.map(esc).join(' / ');
  function guestHeading(data) {
    const role=data.permission||'view';
    const tools=[btn('roomRank','实时排名','stats','small'),recentButton()];
    if(access('settings'))tools.push(btn('roomSettings','活动设置','settings','small'));
    if(access('generate')&&data.round)tools.push(btn('roomPlan','预排赛程','schedule','small'));
    if(access('repair')&&data.plan.length)tools.push(btn('roomFxRepair','调整赛程','repeat','small'));
    return `<div class="roomTools"><span class="roomBadge ${role==='view'?'quiet':''}">${ic(role==='view'?'lock':'players')}${CoPlay.labels[role]}</span>
      <div class="row tight wrap">${tools.join('')}</div></div>`;
  }
  function readyActions(c,data) {
    if(!access('start')||!c?.ids||c.serial||data.extra||data.wave||data.pause)return '';
    const edit=data.lock?'':btn('roomSwap:'+c.number,'调整对阵','swap','small');
    const record=(!data.round||data.courts.filter(q=>q.ids&&!q.serial).length===1)?link('roomFxCurrent:'+c.number,'补记完赛','check'):'';
    return edit+record+(data.round?'':btn('roomStart:'+c.number,'开始本场','play','small primary'));
  }
  function liveActions(c){
    if(!access('score')||!c.serial)return '';
    const points=btn('roomScore:'+c.serial,'记比分','score','small');
    return points+(access('finish')?btn('roomFinish:'+c.serial,'标记完赛','check','small primary'):'');
  }
  function guestCourt(c,offset,data) {
    const title=c.number+' 号场'+(data.round?'':' · 第 '+c.gameNumber+' 局');
    const teamView=side=>`<div class="team">${side.map(n=>
      `<span class="athlete"><b><span>${esc(n)}</span></b></span>`).join('')}</div>`;
    const score=Form.text(c.score);
    const timer=c.start?`<span class="timer row running">${ic('timer')}${stamp(c.start+offset)}</span>`:'';
    const controls=c.serial?liveActions(c):readyActions(c,data);
    const outcome=c.status==='已结束'&&data.recent.find(g=>g.number===c.number&&g.round===data.round);
    if(outcome)return `<article class="card guestCourt guestFinished" data-court="${c.number-1}">${guestDone(outcome,offset,data)}</article>`;
    return `<article class="card guestCourt" data-court="${c.number-1}">
      <div class="spread cardtop"><div class="row"><span class="row courtNo">${ic('live')}${title}</span>${tag(esc(c.mode))}</div>
        ${timer||tag(esc(c.status),'gray')}</div>
      ${c.teams.length?`<div class="field">${lines}${teamView(c.teams[0])}<span class="net ${c.score?'score':''}">${score}</span>${teamView(c.teams[1])}</div>`:''}
      ${controls?`<div class="fixtureOps">${controls}</div>`:''}
    </article>`;
  }
  function guestBench(list,offset,hasMatch){
    const rows=list.map(p=>{
      let detail=p.games+' 场';
      if(p.type==='away')detail='暂离';
      if(p.type==='rest')detail=p.skip?'等 '+p.skip+' 号场下一局':
        p.until?'休息 '+left(p.until+offset):'休息中';
      return `<div class="guestPerson"><b>${esc(p.name)}</b><small>${detail}</small></div>`;
    }).join('');
    return `<section class="panel"><h3 class="row">${ic('cup')}候场与轮休</h3>
      <div class="guestBench">${rows||(hasMatch?'<small>本轮全员上场</small>':'<small>等待房主安排</small>')}</div></section>`;
  }
  function guestDone(g,offset,data){
    const restore=g.serial&&g.serial===data.restore&&access('restore')?link('roomUndo:'+g.serial,'撤销完赛','undo'):'';
    const edit=g.serial&&access('score')?link('roomPast:'+g.serial,g.score?'修改比分':'补录比分','score'):'';
    return fixtureRow({state:'done',c:g.number-1,teams:g.teams,score:g.score,type:g.mode||'',
      caption:'第 '+g.round+((g.sync??!!data.round)?' 轮':' 局'),unclocked:g.unclocked||!g.start,manualMs:g.manualMs,start:(g.start||0)+offset,end:(g.end||0)+offset},restore+edit);
  }
  function futureRounds(data) {
    if(data.flexible&&data.plan.length)return GuestFixtures.rows(data,access);
    const members=new Map(data.members||[]);
    const rows=(data.plan||[]).filter(r=>data.wave||r[0]!==data.round||data.blocked||data.pause);
    if(rows.length)return rows.map(([round,flags,games],i)=>{
      const title=(i===0?tag('下一场','orange'):'')+'第 '+round+' 轮'+(flags&1?tag('已锁定'):'')+(flags&2?tag('先短休','orange'):'');
      const items=games.map(([c,type,...players])=>{
        const names=players.map(id=>members.get(id)),n=names.length/2;
        return fixtureRow({c,type:CoPlay.gameTypes[type],teams:[names.slice(0,n),names.slice(n)],state:'future'});
      }).join('');
      return fixtureBlock(title,items,'','later',i===0?'agendaNext':'');
    }).join('');
    if(data.plan?.length||data.completed)return '';
    const hints=data.courts.filter(c=>c.next.length).map(c=>
      fixtureRow({c:c.number-1,type:'',teams:c.next,state:'hint'})).join('');
    return hints?fixtureBlock('下一场建议',hints,'','later','agendaNext'):'';
  }
  function pastGames(){
    return guest.data.recent.concat(guest.older);
  }
  function guestHistory(data,offset){
    const results=pastGames(),count=data.count??results.length;
    if(!count)return '';
    const oldest=count-results.length;
    const shown=results.filter(g=>!(data.wave&&g.sync&&g.round===data.round&&data.courts.some(c=>c.number===g.number&&c.status==='已结束')));
    if(!shown.length&&!oldest)return '';
    const items=shown.map(g=>guestDone(g,offset,data)).join('');
    const more=oldest>0?btn('roomOlder',guest.loading?'正在加载…':'查看更早的比赛 · '+oldest+' 场','history','small',guest.loading?'disabled':''):'';
    return fixtureBlock('已完赛 · '+(count-results.length+shown.length)+' 场',items,
      link('agendaJump:now','回到当前','live'),'playedBox','agendaPast',more);
  }
  function showBoard(data) {
    const offset=(guest.status==='online'?guest.updated:Date.now())-data.sentAt;
    if(data.endedAt){
      $('#guestBoard').innerHTML=`<div class="guestTitle"><h1>${esc(data.title)}</h1>${tag('活动已结束')}</div>
        <div class="stack agenda"><section id="agendaNow" class="panel">${rankings(data.standings,true)}</section>${guestHistory(data,offset)}</div>`;
      return
    }
    const pause=data.pause?`<div class="roomPause">集体短休　${left(data.pause+offset)}</div>`:'';
    const round=data.completed?'加赛建议':data.round?'第 '+data.round+' 轮':'各场独立';
    const all=guest.view==='all',next=all?futureRounds(data):'';
    const cards=data.courts.filter(c=>!all||!data.flexible||!data.plan.length||c.serial).map(c=>guestCourt(c,offset,data)).join('');
    const history=all?guestHistory(data,offset):'';
    const ready=data.courts.filter(c=>!c.serial&&c.teams.length);
    const start=access('start')&&data.round&&!data.wave&&ready.length&&!data.extra&&!(all&&data.flexible&&data.plan.length)?
      btn('roomStart:0',ready.length>1?'全部开始':'开始比赛','play','small primary'):'';
    const remaining=data.completed?0:data.courts.filter(c=>c.serial).length+
      (data.plan?.length?data.plan.reduce((sum,r)=>sum+r[2].length,0):ready.length);
    const note=data.extra?info('本场涉及放宽连打限制，请由房主确认开场。','att'):
      data.blocked?info('预排对阵暂时无法开场，请联系房主检查轮休和出勤。','att'):'';
    const old=!data.permission?info('房主使用旧版，仅可查看现场和最近完赛。请使用同一版本进房。'):'';
    $('#guestBoard').innerHTML=`<div class="guestTitle"><h1>${esc(data.title)}</h1>${tag(round)}</div>
      <div class="stack agenda">${guestHeading(data)}${old}
      <div class="agendaTop">${agendaSwitch(guest.view)}${start}</div>
      ${agendaHeader(data.count||data.recent.length,remaining,!!next,guest.view,data.courts.filter(c=>c.serial).length)}${pause}${note}${data.completed&&ready.length?completedNotice():''}
      <div id="agendaNow" class="courts ${data.courts.length===1?'one':''}">${cards}</div>
      ${guestBench(data.bench,offset,data.courts.some(c=>c.teams.length))}${next}${history}</div>`;
    if(guest.busy)busyControls(true);
    if(all&&data.ledger&&!guest.loading&&!guest.historyError&&pastGames().length<Math.min(100,data.count))older();
  }

  async function older(){
    const room=guest,data=room.data;
    const end=data.count-pastGames().length;
    if(room.loading||!data.ledger||end<=0)return;
    room.loading=true;
    const more=$('[data-act="roomOlder"]');if(more){more.disabled=true;more.textContent='正在加载…'}
    const result=await room.pipe.request('history',{end,ledger:data.ledger});
    room.loading=false;
    if(room.status!=='online'||!room.data)return;
    if(data.ledger===room.data.ledger){
      if(result.ok&&result.end===end&&result.ledger===data.ledger&&Array.isArray(result.rows)&&
        result.rows.length>0&&result.rows.length<=Math.min(end,24)&&result.rows.every(CoPlay.validResult)){
        room.older=room.older.concat(result.rows);
        room.historyError=false;
      }else{
        room.historyError=true;
        toast(result.error||'暂时无法载入历史，请点击重试');
      }
    }
    showBoard(room.data);
  }
  function busyControls(active){
    $$('#guestBoard [data-act^="room"],#modal [data-act^="room"]').forEach(el=>{
      if(el.dataset.act!=='roomOlder')el.disabled=active;
    });
  }
  // A reply can arrive before the new court list. Keep the form busy until
  // the actual board includes this operation, even on a different relay.
  function waitForBoard(room,receipt){
    if(!receipt||room.data?.receipts?.includes(receipt))return true;
    return new Promise(resolve=>{
      const finish=ok=>{clearTimeout(timer);room.checkBoard=null;resolve(ok)};
      const timer=setTimeout(()=>finish(false),11000);
      room.checkBoard=()=>{if(room.data?.receipts?.includes(receipt))finish(true)};
      room.pipe.refresh()
    })
  }
  async function submit(action,body,notice,source=guest.data){
    const room=guest;
    if(room.busy||!access(action)||source.grant!==room.data.grant){
      toast('权限或网络状态已变化，请刷新后重试');return;
    }
    room.busy=true;busyControls(true);
    const form=$('#modal .dialogbody');
    const progress=$('#formError');
    if(progress)progress.textContent='正在同步…';else toast('正在同步…');
    const result=await room.pipe.request(action,{...body,grant:source.grant,stage:source.stage});
    if(guest!==room||room.status==='ended')return;
    const ready=!result.ok||await waitForBoard(room,result.receipt);
    if(guest!==room||room.status==='ended')return;
    room.busy=false;
    if(result.uncertain){room.uncertain=result.uncertain;room.pipe.refresh()}
    if(room.status!=='online'||!room.data){guestStatus();return}
    busyControls(false);
    if(form&&form!==$('#modal .dialogbody'))return;
    if(!result.ok){
      toast(result.error||'同步失败，请刷新核对');
      room.pipe.refresh();return;
    }
    if(form)close();
    room.form=null;
    if(action==='generate'){room.view='all';showBoard(room.data)}
    toast(ready?notice:'房主已保存，正在获取最新赛程');
    if(!ready)room.pipe.refresh();
  }
  function lookupResult(serial,past){
    return past?pastGames().find(g=>g.serial===serial):guest.data.courts.find(c=>c.serial===serial&&serial>0);
  }
  const scoreBody=(g,past,score)=>({c:g.number-1,serial:g.serial,start:g.start,before:g.score,past,score});
  function openScore(g,past){
    if(!g||!access('score'))throw Error('本场状态已更新');
    guest.form={g,past,source:guest.data};
    const end=!past&&access('finish')?btn('roomFinishScore','保存并完赛','check','faint'):'';
    modal(g.number+' 号场 · '+(past?'完赛比分':'记比分'),`<div class="stack">
      ${scoreFields(g.teams.map(side=>side.join(' / ')),g.score)}${past?timeField(g):''}
      <p>保存后大家可见，清除后不计胜负。</p>${link('resetScore','清除比分','undo')}</div>`,
      cancel()+end+btn('roomSaveScore','保存比分','save','primary'));
  }
  function openSettings(data){
    if(!access('settings'))throw Error('房主未开放共同管理');
    const cfg=data.config,active=data.courts.some(c=>c.serial);
    guest.form={cfg,source:data};
    modal('活动设置',`<div class="stack guestConfig">
      ${RulesUI.body(cfg,data.title,active,data,true)}
      <div id="reviewConfig" aria-live="polite"></div><p>保存后同步给房间内的所有人。</p>
      </div>`,footer('roomSaveSettings','保存设置','save'),true);
    syncFactors();
  }
  function editTeams(c,data){
    if(!c?.ids||c.serial||!access('swap')||data.lock&&!c.ref)throw Error('当前对阵不能调整');
    guest.form={c,source:data};
    const options=Object.fromEntries(data.members);
    const side=(team,k)=>`<section class="stack"><h3>${k?'B':'A'} 队</h3>${team.map((id,i)=>
      field('球员 '+(i+1),select('roomTeam'+k+i,options,id))).join('')}</section>`;
    modal(c.number+' 号场 · 调整对阵',`<div class="stack"><div class="two">${c.ids.map(side).join('')}</div>
      <p>跨场换人会自动补位。房主端会检查休息、项目意愿和搭档限制。</p></div>`,footer('roomSaveTeams','保存对阵'));
  }
  function guestAction(action,b){
    if(!guest.data||guest.status!=='online'||guest.busy)throw Error('请等待同步完成');
    const data=guest.data,form=guest.form,id=+b;
    if(action.startsWith('roomFx'))return GuestFixtures.act(action,id,{guest,submit,access,editTeams});
    switch(action){
      case 'roomOlder':return older();
      case 'roomScore':case 'roomPast':return openScore(lookupResult(id,action==='roomPast'),action==='roomPast');
      case 'roomFinish':{
        const g=lookupResult(id,false);if(!g)throw Error('比赛已切换');
        return submit('finish',scoreBody(g,false,g.score),'本场已完赛');
      }
      case 'roomUndo':return submit('restore',{serial:id},'已撤销完赛');
      case 'roomFinishScore':case 'roomSaveScore':{
        const finish=action==='roomFinishScore';
        return submit(finish?'finish':'score',{...scoreBody(form.g,form.past,getScore()),...readMatchTime(),previousMs:form.g.manualMs??null},finish?'已保存比分并完赛':'比分已同步',form.source);
      }
      case 'roomStart':{
        const games=data.courts.filter(c=>c.ids&&!c.serial&&(!id||c.number===id));
        if(!games.length)throw Error('暂无可开场的比赛');
        const inserted=games.filter(g=>g.insert);
        if(inserted.length){
          guest.form={source:data,c:id-1};
          return modal('确认本次插入单打',inserted.map(g=>`<p>${g.number} 号场　${g.teams.map(sideLabel).join(' vs ')}</p>`).join('')+'<p>下一场恢复原设置。</p>',footer('roomStartConfirm','确认开场'));
        }
        return submit('start',{c:id-1},'已开场');
      }
      case 'roomStartConfirm':return submit('start',{c:form.c,confirmed:true},'已开场',form.source);
      case 'roomSwap':return editTeams(data.courts.find(c=>c.number===id),data);
      case 'roomSaveTeams':{
        const teams=form.c.ids.map((t,k)=>t.map((_,i)=>+$('#roomTeam'+k+i).value));
        return submit('swap',{teams,c:form.c.number-1,ref:form.c.ref},'对阵已更新',form.source);
      }
      case 'roomSettings':return openSettings(data);
      case 'roomSaveSettings':{
        const games=data.courts.filter(c=>c.serial).map(c=>({c:c.number-1}));
        const cfg=readCfg(form.cfg,games),closed=Schedule.displaced(form.source.resting||[],cfg);
        if(closed.length&&!$('#restMove')){
          $('.guestConfig').insertAdjacentHTML('beforeend',restOptions(closed,cfg));$('#restMove').scrollIntoView({block:'nearest'});return
        }
        const options={insertPolicy:$('#insertPolicy').value,jumpChoice:$('#jumpChoice').value};
        if(cfg.mode!=='sync'&&form.source.plan.length)throw Error('请先清除预排再切换各场独立');
        const changes=RulesUI.impact(form.source,cfg,options,true);
        if(changes&&(!$('#reviewConfig').childElementCount||form.confirmed!==JSON.stringify([cfg,options]))){
          form.confirmed=JSON.stringify([cfg,options]);
          $('#reviewConfig').innerHTML=changes;
          $('#reviewConfig').scrollIntoView({block:'center'});
          $('#modal [data-act="roomSaveSettings"]').textContent='确认并保存';
          return
        }
        return submit('settings',{title:$('#title').value.trim(),cfg,restMove:closed.length?readRestMove(closed):undefined,...options,rev:form.source.configRev},'活动设置已同步',form.source);
      }
      case 'roomPlan':{
        guest.form={source:data};
        const options=numbers(30,1,' 轮');
        if(data.plan.length>30)options[data.plan.length]=data.plan.length+' 轮';
        return modal('预排赛程',`<div class="stack">${field('接下来生成',select('roomRounds',options,data.plan.length||6))}
          <p>重新生成后保留锁定轮次。球友可在「全部对阵」查看赛程。</p></div>`,footer('roomGenerate','生成赛程','shuffle'));
      }
      case 'roomGenerate':return submit('generate',{n:+$('#roomRounds').value},'赛程已同步',form.source);
    }
  }

  function invalidate(room){
    if(room!==guest||room.status==='ended')return;
    RoomStore.leave(room.code,true);
    clearTimeout(room.retry);room.pipe?.close();
    if(dlg.open)close();
    if(room.friend){
      Friends.leave();s=R.create();page='live';activityOpen=false;
      draft=[];nextGames=[];eligible=null;undoLog=[];resetChoices();
      $('#mobile').hidden=true;$('#banner').innerHTML='';
      document.body.className='spectator';
      $('#main').innerHTML='<div id="guestStatus" role="status"></div><div id="guestBoard"></div>';
      $('#top').innerHTML=`<div class="hd"><div class="brand">${logo}共享球局</div><div class="tools">${icon('roomRefresh','刷新','repeat')}${btn('roomLeave','退出房间','','small')}</div></div>`
    }
    Object.assign(room,{friend:false,status:'ended',data:null,form:null,last:null,older:[],busy:false,commit:null,uncertain:null,pipe:null});
    guestStatus()
  }
  function received(room,data){
    if(!room.entered){
      room.entered=Date.now();room.remembered=RoomStore.recent()?.code===room.code
    }
    room.updated=Date.now();
    if(room.uncertain){
      const ok=Array.isArray(data.receipts)&&data.receipts.includes(room.uncertain);
      room.uncertain=null;
      if(dlg.open)close();
      toast(ok?'已确认，房主已保存上次操作，无需重复提交':'未找到上次操作的确认记录，请核对最新比赛后再提交')
    }
    if(data.keepUntil>0&&data.sentAt>0)room.keepUntil=room.updated+Math.max(0,data.keepUntil-data.sentAt);
    if(room.remembered&&room.entered+day>room.updated)RoomStore.rememberGuest(room,data.friends?data.data.activity.title:data.title)
  }
  async function connectGuest(room) {
    guestStatus();
    try {
      room.pipe = await RoomWire.connect({
        code:room.code,
        onState:data => {
          if(room!==guest||room.status==='ended')return;
          if(data.friends===true){
            if(!data.data?.activity?.title)return;
            received(room,data);Friends.receive(room,data);return
          }
          if (peer()||!safeSnapshot(data)) {
            room.status = 'invalid';
            guestStatus();
            return;
          }
          if(room.data&&!!room.data.endedAt!==!!data.endedAt){
            room.form=null;
            if(dlg.open)close();
            toast(data.endedAt?'活动已结束，可查看最终排名':'活动已恢复')
          }else if(room.data&&room.data.grant!==data.grant){
            room.form=null;
            if(dlg.open)close();
            toast('房主已调整权限 · '+(CoPlay.labels[data.permission]||'只读观赛'));
          }
          if(room.data?.ledger!==data.ledger){room.older=[];room.historyError=false}
          room.status = 'online';
          received(room,data);
          room.data = data;
          guestStatus();
          const signature = JSON.stringify({...data,sentAt:0});
          if (signature !== room.last){
            showBoard(data);
            if($('#roomRanks'))$('#roomRanks').innerHTML=rankings(data.standings)
          }
          room.last = signature;
          if(room.checkBoard)room.checkBoard();
        },
        onStatus:value => {
          if (value !== 'online') {
            room.status = value;
            guestStatus();
          }
        },
        onEnd:()=>invalidate(room)
      });
    } catch (_) {
      room.status = 'unavailable';
      guestStatus();
    }
  }

  function act(action,b,d) {
    if(watching()&&action==='roomRank'&&guest.data)
      return modal('活动统计',`<div id="roomRanks">${rankings(guest.data.standings,!!guest.data.endedAt)}</div>`);
    if(friends()&&s.endedAt&&['roomSignup','roomSignupSave','roomIdentify'].includes(action))return;
    if(friends()){
      if(action==='roomSignup')return editPlayer(0,true);
      if(action==='roomSignupSave')return savePlayer(0,true);
      if(action==='roomIdentify')return Friends.choose(+b);
    }
    if(guest&&action==='roomRecent'&&guest.data){
      if(RoomStore.recent()?.code===guest.code){
        RoomStore.leave(guest.code,true);guest.remembered=false
      }else{
        guest.remembered=true;guest.entered=Date.now();
        if(!RoomStore.rememberGuest(guest,peer()?s.title:guest.data.title))return toast('浏览器无法保存最近加入记录')
      }
      return peer()?showInvite():showBoard(guest.data)
    }
    if(peer()&&!['roomHost','roomCopy','roomCode','roomRefresh','roomLeave'].includes(action))return;
    if(watching()&&!['roomRefresh','roomLeave','roomView'].includes(action))return guestAction(action,b,d);
    if(!guest&&action==='roomGrant')return grant(b);
    if(guest&&action==='roomView'&&guest.data){
      guest.view=b==='all'?'all':'current';
      showBoard(guest.data);guestStatus();return;
    }
    switch (action) {
      case 'roomHost':return hostDialog();
      case 'roomBack':return back(b);
      case 'roomResume':
        if(!bound())return toast('原邀请已失效，请重新开房');
        if(RoomStore.other())return takeover();
        return start(bound());
      case 'roomRenew':return renew();
      case 'roomMore':return more();
      case 'roomPause':stop();close();render();return toast('共享已暂停，原邀请保留');
      case 'roomReset':return rotate(false);
      case 'roomMode':return rotate(true);
      case 'roomLast':$('#roomInput').value='B62B-'+RoomStore.recent()?.code;return enter();
      case 'roomRemoveLast':RoomStore.leave(RoomStore.recent()?.code,true);return joinDialog();
      case 'roomCreate': return start();
      case 'roomCopy': return copyInvite(false);
      case 'roomCode': return copyInvite(true);
      case 'roomJoin': return joinDialog();
      case 'roomEnter': return enter();
      case 'roomRefresh': {
        const room = host || guest;
        if (navigator.onLine === false) {
          if (host) return $('#hostSignal').firstChild.textContent = '请先连接网络';
          return toast('请先连接网络，再重试');
        }
        if (!room?.pipe) return location.reload();
        room.pipe.refresh(true);
        if (guest) toast(room.status==='online'?'已请求最新对阵':'正在重新连接');
        return;
      }
      case 'roomLeave':
        if(guest)RoomStore.leave(guest.code);
        guest?.pipe?.close();
        return location.replace(location.href.split('#')[0]);
      case 'roomStop':
        return ask('永久解散房间','<p>原群链接将失效。以后再开房会生成新邀请。活动、名单与比赛记录保留。</p>','永久解散',async()=>{
          close();remove([s]);render();toast('已解散房间，原邀请已失效')
        },true);
    }
  }

  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#room=') || guest) location.reload();
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) {
      if(host||!guest)return location.reload();
      tickRoom();
      guest?.pipe?.refresh();
    }
  });
  return {site,act,activeSettings,hostButton,hosting,watching,peer,friends,fromLink,schedule,resume,stop,changedActivity,shortcut,remove,displaced,tickRoom};
})();
