// Only the current browser tab keeps the signing key. No credentials enter a
// player backup, the invite, the room snapshot or the spectator's storage.
const Rooms = (() => {
  const site = '@@SITE@@';
  const sessionKey = location.protocol==='file:'?'brt.host.v1.2.1':'brt.host.v1.2';
  const lifetime = 12 * 60 * 60 * 1000;
  let host = null;
  let guest = null;
  let publishing = false;
  let creating = false;
  let expires;
  const hosting = () => !!host;
  const watching = () => !!guest;
  const groupCode = code => code.match(/.{1,4}/g).join(' ');
  const invite = code => site + '#room=' + code;

  function hostButton() {
    return `<button type="button" class="roomLaunch" data-act="roomHost">${ic('share')}<span id="roomLaunchLabel">${hostLabel()}</span></button>`;
  }

  function hostLabel() {
    if (!host) return '开房观赛';
    return host.status === 'online' ? '邀请球友' : host.status === 'offline' ? '房间重连中' : '正在连接';
  }

  function setHostStatus(room, status) {
    if (room !== host) return;
    room.status = status;
    const launch = $('#roomLaunchLabel');
    if (launch) launch.textContent = hostLabel();
    const node = $('#hostSignal');
    if (node) {
      node.className = 'signal ' + status;
      node.textContent = {online:'房间已连接',connecting:'正在连接',offline:'网络中断，正在重连'}[status];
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
    if (host) return showInvite();
    if (!RoomWire.available()) return onlineHelp();
    modal('开房观赛', `<div class="stack roomIntro">
      <div class="inviteDemo">${ic('players')}<div><b>一人排场，大家同步看</b><p>球友点链接或扫码进房，各自使用手机流量即可。</p></div></div>
      <p>持有邀请的球友可以看到本次活动名称、昵称、轮休、对阵和比分。只有你能操作比赛。</p>
      <small>信息通过第三方中继加密传送。请将本页留在前台，锁屏或关闭可能暂停同步。房间最长开放 12 小时。</small>
    </div>`, footer('roomCreate','创建房间','share'));
  }

  function makeQR(url) {
    const qr = qrcode(0,'M');
    qr.addData(url);
    qr.make();
    return qr.createSvgTag({cellSize:5,margin:20,scalable:true});
  }

  function showInvite() {
    const code = host.owner.code;
    const url = invite(code);
    modal('邀请球友', `<div class="roomShare">
      <span id="hostSignal" role="status"></span>
      <div class="roomQR">${makeQR(url)}</div>
      <b class="roomCode">${groupCode(code)}</b>
      <small>微信扫一扫，或在首页「加入房间」里粘贴房间码</small>
      <input aria-label="观赛链接" id="inviteURL" readonly value="${url}">
      <div class="actions">${btn('roomCopy','复制邀请链接','share','primary')}${btn('roomCode','复制房间码','paste')}</div>
      <small>请保持此页面打开。${host.saved ? '' : '当前窗口无法保存房主身份，刷新需重新开房。'}房间于 ${date(host.until)} 到期。</small>
      ${link('roomStop','结束共享','end','roomEnd')}
    </div>`);
    setHostStatus(host,host.status);
  }

  async function copyInvite(onlyCode) {
    if (!host) return;
    const input = $('#inviteURL');
    input.value = onlyCode ? host.owner.code : invite(host.owner.code);
    input.focus();
    input.select();
    input.setSelectionRange(0,input.value.length);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(input.value);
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

  function remember(room) {
    try {
      const {owner,activity,until} = room;
      sessionStorage.setItem(sessionKey, JSON.stringify({owner,activity,until}));
      room.saved = true;
    } catch (_) { room.saved = false; }
  }

  function forget() {
    try { sessionStorage.removeItem(sessionKey); } catch (_) {}
  }

  async function stop() {
    const old = host;
    host = null;
    clearTimeout(expires);
    forget();
    if (!old) return;
    const label = $('#roomLaunchLabel');
    if (label) label.textContent = hostLabel();
    if ($('#hostSignal')) close();
    if (old.pipe) await old.pipe.close(true);
  }

  async function start(saved) {
    if (creating || host || !hasActivity()) return;
    creating = true;
    const activity = s.id;
    const trigger = $('[data-act="roomCreate"]');
    if (trigger) trigger.disabled = true;
    try {
      const owner = saved ? saved.owner : await RoomWire.create();
      if (activity !== s.id || (!saved && (!dlg.open || trigger !== $('[data-act="roomCreate"]')))) return;
      const until = saved ? saved.until : Date.now() + lifetime;
      const current = {activity,owner,until,status:'connecting'};
      host = current;
      const pipe = await RoomWire.connect({
        code:owner.code, owner,
        onStatus:status => setHostStatus(current,status)
      });
      if (host !== current) return pipe.close(false);
      current.pipe = pipe;
      remember(current);
      expires = setTimeout(() => {
        stop();
        toast('观赛房间已到期，可重新开房');
      }, Math.max(1,until-Date.now()));
      setHostStatus(current,current.status);
      if (!saved && trigger === $('[data-act="roomCreate"]')) showInvite();
      schedule();
    } catch (_) {
      await stop();
      toast('房间启动失败，请从在线版重新开房。');
    } finally {
      if (trigger) trigger.disabled = false;
      creating = false;
    }
  }

  function resume() {
    let saved;
    try { saved = JSON.parse(sessionStorage.getItem(sessionKey)); } catch (_) {}
    if (!saved) return;
    if (saved.activity !== s.id || !saved.owner || !(saved.until > Date.now()) ||
        saved.until > Date.now()+lifetime || preserveOnReload || !RoomWire.available()) return forget();
    start(saved);
  }

  // An explicit allowlist keeps ratings, rules, past activities and profile data local.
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
    const recent = s.history.slice(-6).reverse().map(g => ({
      number:g.c+1, round:g.rnd, teams:pair(g), score:g.score
    }));
    return {
      title:s.title, round:s.cfg.mode==='sync' ? s.round : 0,
      pause:s.clock || 0, courts, bench, recent
    };
  }

  function schedule() {
    if (!host || publishing) return;
    publishing = true;
    // Save and render may run in either order during a single user action.
    Promise.resolve().then(() => {
      publishing = false;
      if (!host?.pipe) return;
      if (host.activity !== s.id || host.until <= Date.now()) return stop();
      if (changed || !eligible) {
        refreshDraft();
        nextDraw();
      }
      if (!host.pipe.publish(snapshotForGuests())) setHostStatus(host,'offline');
    }).catch(() => { if (host) setHostStatus(host,'offline'); });
  }

  function joinDialog() {
    if (host) return showInvite();
    if (!RoomWire.available()) return onlineHelp();
    modal('加入房间', `<div class="stack">
      <label>观赛链接或房间码
        <input id="roomInput" type="text" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="512" placeholder="粘贴邀请，或输入 20 位房间码">
      </label>
      <small>进入后即可查看比赛。排场和记分由房主操作。</small>
    </div>`, footer('roomEnter','进房观赛','players'));
    $('#roomInput').onkeydown = e => { if (e.key === 'Enter') enter(); };
  }

  function parseCode(value) {
    const fragment = String(value).match(/#room=([A-Za-z0-9-]+)/);
    return RoomWire.normalize(fragment ? fragment[1] : value);
  }

  function enter() {
    const code = parseCode($('#roomInput').value);
    if (!code) return toast('请粘贴完整的邀请链接或 20 位房间码');
    close();
    const hash = '#room=' + code;
    if (location.hash === hash) return location.reload();
    location.hash = hash;
  }

  // Keep the invitation in the fragment, outside HTTP requests and referrers.
  function fromLink() {
    if (!location.hash.startsWith('#room=')) return false;
    const code = parseCode(location.hash);
    const room = {code, status:'connecting', data:null};
    guest = room;
    document.body.className = 'spectator';
    document.title = '球局观赛 · 羽毛球多人转排场工具';
    $('#top').innerHTML = `<div class="hd"><div class="brand">${logo}球局观赛</div>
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
    const {status,data} = guest;
    const text = {
      online:'同步中', connecting:'正在连接房主…', ended:'本次共享已结束',
      offline:data ? '同步暂停，正在重连' : '暂时联系不上房主',
      invalid:'房间码不完整', unavailable:'这个窗口无法连接房间'
    };
    const details = {
      connecting:'正在获取本场对阵和比分。',
      ended:'请联系房主获取新的邀请链接。',
      offline:data ? '下方保留最近一次收到的对阵，计时已暂停。' : '请核对房间码，并确认房主已打开页面。连接将自动重试。',
      invalid:'请重新复制完整邀请链接，或退出后粘贴房间码。',
      unavailable:'请将完整邀请链接复制到支持 HTTPS 和网页加密的浏览器。'
    };
    const seen = guest.updated ? new Date(guest.updated).toTimeString().slice(0,8) : '';
    $('#guestStatus').innerHTML = `<div class="spread"><span class="signal ${status}">${text[status]}</span>
      ${seen && data ? `<small>${seen} 更新</small>` : ''}</div>${details[status] ? `<p>${details[status]}</p>` : ''}`;
    const refresh = $('[data-act="roomRefresh"]');
    refresh.hidden = ['ended','invalid','unavailable'].includes(status);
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
      (g.score === null || (Array.isArray(g.score) && g.score.length === 2 && g.score.every(n => number(n) && n<=999)));
    const validSides = a => Array.isArray(a) && (a.length === 0 || teams(a));
    return data && text(data.title) && number(data.round) && number(data.pause) && number(data.sentAt) &&
      Array.isArray(data.courts) && data.courts.length <= 6 &&
      data.courts.every(c => validGame(c) && validSides(c.teams) && validSides(c.next) &&
        text(c.mode) && text(c.status) && number(c.start) && number(c.gameNumber)) &&
      Array.isArray(data.bench) && data.bench.length <= 20 &&
      data.bench.every(p => p && text(p.name) && number(p.games) && number(p.until) && number(p.skip) &&
        ['queue','rest','away'].includes(p.type)) &&
      Array.isArray(data.recent) && data.recent.length <= 6 &&
      data.recent.every(g => validGame(g) && teams(g.teams) && number(g.round));
  }

  const sideLabel = side => side.map(esc).join(' / ');
  function guestCourt(c, offset, sync) {
    const title = c.number + ' 号场' + (sync ? '' : ' · 第 ' + c.gameNumber + ' 局');
    const teamView = side => `<div class="team">${side.map(n =>
      `<span class="athlete"><b><span>${esc(n)}</span></b></span>`).join('')}</div>`;
    const score = c.score ? c.score.join(' : ') : 'VS';
    const timer = c.start ? `<span class="timer row running">${ic('timer')}${stamp(c.start+offset)}</span>` : '';
    return `<article class="card guestCourt">
      <div class="spread cardtop"><div class="row"><span class="row courtNo">${ic('live')}${title}</span>${tag(esc(c.mode))}</div>
        ${timer || tag(esc(c.status),'gray')}</div>
      ${c.teams.length ? `<div class="field">${lines}${teamView(c.teams[0])}<span class="net ${c.score ? 'score' : ''}">${score}</span>${teamView(c.teams[1])}</div>` : ''}
      ${c.next.length ? `<div class="soon"><b>下场建议</b><span>${c.next.map(sideLabel).join('　vs　')}</span></div>` : ''}
    </article>`;
  }

  function guestBench(list, offset, hasMatch) {
    const rows = list.map(p => {
      let detail = p.games + ' 场';
      if (p.type === 'away') detail = '暂离';
      if (p.type === 'rest') detail = p.skip ? '等 ' + p.skip + ' 号场下一局' :
        p.until ? '休息 ' + left(p.until+offset) : '休息中';
      return `<div class="guestPerson"><b>${esc(p.name)}</b><small>${detail}</small></div>`;
    }).join('');
    return `<section class="panel"><h3 class="row">${ic('cup')}候场与轮休</h3>
      <div class="guestBench">${rows || (hasMatch ? '<small>本轮全员上场</small>' : '<small>等待房主安排</small>')}</div></section>`;
  }

  function guestHistory(data) {
    if (!data.recent.length) return '';
    const rows = data.recent.map(g => `<div class="guestResult">
      <small>${g.number} 号场 · 第 ${g.round} ${data.round ? '轮' : '局'}</small>
      <span>${sideLabel(g.teams[0])}</span><b>${g.score ? g.score.join(' : ') : '结束'}</b><span>${sideLabel(g.teams[1])}</span></div>`).join('');
    return `<section class="panel"><h3 class="row">${ic('history')}最近完赛</h3>${rows}</section>`;
  }

  function showBoard(data) {
    const offset = Date.now() - data.sentAt;
    const pause = data.pause ? `<div class="roomPause">集体短休　${left(data.pause+offset)}</div>` : '';
    const round = data.round ? '第 ' + data.round + ' 轮' : '各场独立';
    const cards = data.courts.map(c => guestCourt(c,offset,data.round)).join('');
    $('#guestBoard').innerHTML = `<div class="guestTitle"><h1>${esc(data.title)}</h1>${tag(round)}</div>
      ${pause}<div class="courts ${data.courts.length === 1 ? 'one' : ''}">${cards}</div>
      <div class="guestLists">${guestBench(data.bench,offset,data.courts.some(c=>c.teams.length))}${guestHistory(data)}</div>`;
  }

  async function connectGuest(room) {
    guestStatus();
    try {
      room.pipe = await RoomWire.connect({
        code:room.code,
        onState:data => {
          if (!safeSnapshot(data)) {
            room.status = 'invalid';
            guestStatus();
            return;
          }
          room.status = 'online';
          room.updated = Date.now();
          room.data = data;
          guestStatus();
          const signature = JSON.stringify({...data,sentAt:0});
          if (signature !== room.last) showBoard(data);
          room.last = signature;
        },
        onStatus:value => {
          if (value !== 'online') {
            room.status = value;
            guestStatus();
          }
        },
        onEnd:() => {
          room.status = 'ended';
          room.data = null;
          guestStatus();
        }
      });
    } catch (_) {
      room.status = 'unavailable';
      guestStatus();
    }
  }

  function act(action) {
    switch (action) {
      case 'roomHost': return hostDialog();
      case 'roomCreate': return start();
      case 'roomCopy': return copyInvite(false);
      case 'roomCode': return copyInvite(true);
      case 'roomJoin': return joinDialog();
      case 'roomEnter': return enter();
      case 'roomRefresh':
        if (!guest?.pipe) return location.reload();
        guest.pipe.refresh();
        return toast('已请求最新对阵');
      case 'roomLeave':
        guest?.pipe?.close();
        return location.replace(location.href.split('#')[0]);
      case 'roomStop':
        return ask('结束共享', '<p>球友将停止接收对阵和比分。你的活动与比赛记录会保留。</p>', '结束共享', async () => {
          close();
          await stop();
          toast('已结束共享');
        }, true);
    }
  }

  window.addEventListener('hashchange', () => {
    if (location.hash.startsWith('#room=') || guest) location.reload();
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) {
      if (host?.until <= Date.now()) stop();
      host?.pipe?.refresh();
      guest?.pipe?.refresh();
    }
  });
  return {site,act,hostButton,hosting,watching,fromLink,schedule,resume,stop};
})();
