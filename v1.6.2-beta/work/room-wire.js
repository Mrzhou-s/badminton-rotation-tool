/* Sign with the host's private key, then encrypt for members who know the room code.
 * Relays forward opaque messages. The room code pins the verification key and
 * determines a separate channel address for each relay. */
const RoomWire = (() => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codeLength = 20;
  const maxState = 20 * 1024, maxCommand = 12 * 1024;
  // One signed broadcast for the room, split only for large draws. A
  // complete version is installed atomically after every part is verified.
  const chunkBytes=12*1024,maxChunks=512;
  const maxFrame = 64 * 1024;
  const staleAfter = 35000;
  const curve = {name:'ECDSA', namedCurve:'P-256'};
  const signing = {name:'ECDSA', hash:'SHA-256'};
  const relays = [
    {url:'wss://router.metapage.io/', tag:'metapage'},
    {url:'wss://itty.ws/c/', tag:'itty', wrapped:true}
  ];

  function available() {
    return typeof crypto !== 'undefined' && !!crypto.subtle &&
      typeof crypto.getRandomValues === 'function' && typeof WebSocket === 'function' &&
      typeof TextEncoder === 'function' && typeof TextDecoder === 'function';
  }

  function normalize(input) {
    const code = typeof input === 'string' ? input.toUpperCase().replace(/[\s\-‐‑–—]/g, '') : '';
    return code.length === codeLength && /^[A-HJ-NP-Z2-9]+$/.test(code) ? code : '';
  }

  function encode(bytes) {
    let binary = '';
    for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }

  function decode(text) {
    if (typeof text !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(text)) throw new Error('Invalid room packet');
    const binary = atob(text.replace(/-/g,'+').replace(/_/g,'/'));
    return Uint8Array.from(binary, x => x.charCodeAt(0));
  }

  function entropy(length) {
    return crypto.getRandomValues(new Uint8Array(length));
  }

  function digest(value) {
    return crypto.subtle.digest('SHA-256', value);
  }

  async function codeFor(publicBytes) {
    const hash = new Uint8Array(await digest(publicBytes));
    let result = '';
    for (let group = 0; group < codeLength; group++) {
      const bit = group * 5, i = Math.floor(bit / 8);
      const word = hash[i] * 256 + hash[i + 1];
      result += alphabet[(word >>> (11 - bit % 8)) & 31];
    }
    return result;
  }

  async function create() {
    if (!available()) throw new Error('当前浏览器不支持在线房间，请通过 HTTPS 网页使用。');
    const pair = await crypto.subtle.generateKey(curve, false, ['sign','verify']);
    const raw = await crypto.subtle.exportKey('raw', pair.publicKey);
    return {
      code:await codeFor(raw),
      publicKey:encode(raw),
      privateKey:pair.privateKey
    };
  }

  async function connect({code, owner = null, onState = () => {}, onStatus = () => {}, onEnd = () => {}, onCommand = () => ({ok:false})}) {
    const room = normalize(code);
    if (!room) throw new Error('房间码格式有误，请核对后重试。');
    if (!available()) throw new Error('当前浏览器不支持在线房间，请通过 HTTPS 网页使用。');

    const text = new TextEncoder();
    const utf8 = new TextDecoder('utf-8', {fatal:true});
    const aad = text.encode('brt/room/v1.6.2-beta');
    const derived = purpose => digest(text.encode('brt/room/v1.6.2-beta/' + purpose + '/' + room));
    const key = await crypto.subtle.importKey('raw', await derived('encryption'), 'AES-GCM', false, ['encrypt','decrypt']);
    const peers = await Promise.all(relays.map(async relay => ({
      ...relay, address:relay.url + 'brt-' + encode(await derived('relay/' + relay.tag)),
      socket:null, retry:null, deadline:null, attempts:0
    })));

    let privateKey;
    if (owner) {
      const raw = decode(owner.publicKey);
      if (owner.code !== room || raw.length !== 65 || await codeFor(raw) !== room) {
        throw new Error('房主凭据与房间码不符。');
      }
      privateKey = owner.privateKey;
      const publicKey = await crypto.subtle.importKey('raw', raw, curve, false, ['verify']);
      const proof = await crypto.subtle.sign(signing, privateKey, aad);
      if (!await crypto.subtle.verify(signing, publicKey, proof, aad)) throw new Error('房主凭据无效。');
    }

    const isOwner = !!owner;
    const now = () => performance.now();
    let bootstrap = now();
    const epoch = encode(entropy(12));
    let stopped = false, ending = false, status = '', snapshot;
    let currentEpoch = '', seq = 0, lastGood = -Infinity, lastQuery = -Infinity;
    let heartbeat = bootstrap, lastReconnect = bootstrap, lastSend = -Infinity;
    let sendTimer = null, timer, closePromise;
    let outgoing = Promise.resolve();
    let lastRaw='', bundle=null, sending=false, waiting=false, completed='', received=null;
    let partial=null, recover=null;
    let verifyKey, pinnedPublic;
    let receiveCount = 0;
    const requests = new Map();
    const answers = new Set();
    const seen = new Set();
    const oldEpochs = new Set();
    const noncePattern = /^[a-zA-Z0-9_-]{16}$/;

    function announce(next) {
      if (!stopped && next !== status) {
        if(next==='offline')failPending('连接中断，请重连后核对结果');
        status = next;
        onStatus(next);
      }
    }

    function open(peer) {
      return peer.socket && peer.socket.readyState === WebSocket.OPEN;
    }

    function checkStatus() {
      if (stopped || ending) return;
      if (navigator.onLine === false) return announce('offline');
      if (peers.some(open) && (isOwner || now() - lastGood < staleAfter)) return announce('online');
      announce(now() - bootstrap < 12000 ? 'connecting' : 'offline');
    }

    async function send(packet) {
      if (stopped || !peers.some(open)) return false;
      const iv = entropy(12);
      const data = text.encode(JSON.stringify(packet));
      const encrypted = await crypto.subtle.encrypt({name:'AES-GCM', iv, additionalData:aad}, key, data);
      const wire = JSON.stringify([encode(iv),encode(encrypted)]);
      if (stopped || wire.length > maxFrame) return false;
      let delivered = false;
      for (const peer of peers) {
        if (!open(peer) || peer.socket.bufferedAmount > maxFrame * 2) continue;
        try {
          peer.socket.send(peer.wrapped ? JSON.stringify(wire) : wire);
          delivered = true;
        } catch (_) { /* A different relay may still accept the packet. */ }
      }
      return delivered;
    }

    function sendOwner(kind, state, nonces, serial=++seq) {
      const body = JSON.stringify([kind,epoch,serial,nonces,state]);
      return outgoing = outgoing.catch(() => {}).then(async () => {
        if (stopped||ending&&kind!=='end') return false;
        const signature = await crypto.subtle.sign(signing, privateKey, text.encode(body));
        return send({body, signature:encode(signature), publicKey:owner.publicKey});
      });
    }

    async function broadcast() {
      sendTimer = null;
      if (ending || stopped || snapshot === undefined || !peers.some(open)) return;
      if(sending){waiting=true;return}
      lastSend = heartbeat = now();
      const challenges = Array.from(answers);
      answers.clear();
      const serial=++seq,sentAt=Date.now(),current=bundle;
      published.set(serial,now());
      for(const [id,at] of published)if(now()-at>staleAfter)published.delete(id);
      sending=true;
      try{
        if(!current)await sendOwner('state',{...snapshot,sentAt},challenges,serial);
        else if(completed===current.id&&!challenges.length){
          await sendOwner('state',{sentAt,ref:current.id},challenges,serial)
        }else{
          for(let i=0;i<current.parts.length;i++){
            if(stopped||ending||bundle!==current){
              for(const k of challenges)if(answers.size<40)answers.add(k);
              return
            }
            const part={sentAt,batch:current.id,i,total:current.parts.length,block:current.parts[i]};
            if(!await sendOwner('state',part,challenges,serial)){waiting=true;return}
            if(i+1<current.parts.length)await new Promise(done=>setTimeout(done,25))
          }
          completed=current.id
        }
      }catch(_){waiting=true}
      finally{sending=false;if(waiting){waiting=false;scheduleState()}}
    }

    function scheduleState(delay = 85) {
      if (sendTimer !== null || ending || stopped) return;
      sendTimer = setTimeout(broadcast, Math.max(delay, 500 - (now() - lastSend)));
    }

    function publish(data) {
      if (!isOwner || ending || stopped || !data || typeof data !== 'object' || Array.isArray(data)) return false;
      let serialized;
      try {serialized = JSON.stringify(data);}
      catch (_) {return false;}
      if (!serialized) return false;
      if(lastRaw===serialized)return true;
      const bytes=text.encode(serialized);
      if(bytes.length>maxChunks*chunkBytes)return false;
      bundle=null;
      if(bytes.length>maxState){
        const parts=[];
        for(let i=0;i<bytes.length;i+=chunkBytes)parts.push(encode(bytes.subarray(i,i+chunkBytes)));
        bundle={id:encode(entropy(12)),parts}
      }
      lastRaw=serialized;snapshot = JSON.parse(serialized);
      scheduleState();
      return true;
    }

    // Edits are scoped to one recently observed, signed room session. A reply
    // confirms only this command, never advances the public snapshot cursor.
    const pending = new Map(), handled = new Map(), published = new Map();
    function settle(id, value) {
      const task=pending.get(id);
      if(!task)return;
      pending.delete(id);
      clearTimeout(task.deadline);
      clearTimeout(task.retry);
      task.resolve(value);
    }
    function failPending(reason) {
      for(const id of Array.from(pending.keys()))settle(id,{ok:false,uncertain:id,error:reason});
    }
    function request(action, payload) {
      if(isOwner||stopped||ending||!currentEpoch||!peers.some(open)||status!=='online'||now()-lastGood>=staleAfter)
        return Promise.resolve({ok:false,error:'连接已暂停，请等待同步后重试'});
      if(pending.size>=4)return Promise.resolve({ok:false,error:'有操作正在同步，请稍候'});
      const id=encode(entropy(12)),packet={command:id,epoch:currentEpoch,base:seq,action,payload};
      if(text.encode(JSON.stringify(packet)).length>maxCommand)return Promise.resolve({ok:false,error:'提交内容过长'});
      return new Promise(resolve=>{
        const task={resolve};
        pending.set(id,task);
        const attempt=()=>send(packet).catch(()=>false).then(sent=>{
          if(!sent)settle(id,{ok:false,uncertain:id,error:'发送失败，请检查连接并核对最新赛程'});
        });
        task.retry=setTimeout(()=>{if(pending.has(id))attempt()},3400);
        task.deadline=setTimeout(()=>{
          settle(id,{ok:false,uncertain:id,error:'未收到回复，请刷新核对比赛结果后再试'});query(true);
        },10500);
        attempt();
      });
    }
    function acceptCommand(packet) {
      const {command:id,epoch:target,base,action,payload}=packet;
      if(!isOwner||target!==epoch||typeof id!=='string'||!noncePattern.test(id)||
         typeof action!=='string'||!/^[a-zA-Z]{1,24}$/.test(action)||
         !payload||typeof payload!=='object'||Array.isArray(payload)||
         text.encode(JSON.stringify(packet)).length>maxCommand)return;
      const time=now();
      for(const [i,entry] of handled)if(time-entry.at>50000)handled.delete(i);
      let record=handled.get(id);
      if(!record){
        if(handled.size>=500)return;
        let result;
        if(!published.has(base)||time-published.get(base)>staleAfter){
          result={ok:false,error:'房间信息已过期，请刷新后重试'};
        }else{
          try{ result=onCommand(action,payload,id); }
          catch(err){ result={ok:false,error:String(err.message||'操作失败，请刷新').slice(0,140)}; }
        }
        if(!result||typeof result.ok!=='boolean'||text.encode(JSON.stringify(result)).length>maxState)
          result={ok:false,error:'数据未能同步，请刷新核对'};
        record={at:time,result};
        handled.set(id,record);
      }
      sendOwner('reply',{id,result:record.result},[]).catch(()=>{});
    }


    function query(force = false) {
      if (stopped || isOwner || !peers.some(open) || (!force && now() - lastQuery < 500)) return;
      const request = encode(entropy(12));
      lastQuery = now();
      requests.set(request, lastQuery);
      while (requests.size > 8) requests.delete(requests.keys().next().value);
      send({request}).catch(() => {});
    }

    function assemble(incoming,serial,state){
      if(state.ref){
        if(received?.id!==state.ref||received.epoch!==incoming){query();return}
        return {...received.data,sentAt:state.sentAt}
      }
      if(!state.batch)return state;
      const {batch,i,total,block}=state;
      if(!noncePattern.test(batch)||typeof block!=='string'||block.length>chunkBytes*4/3||
          !Number.isInteger(total)||total<2||total>maxChunks||!Number.isInteger(i)||i<0||i>=total)return;
      if(received?.id===batch&&received.epoch===incoming)return {...received.data,sentAt:state.sentAt};
      if(partial?.epoch===incoming&&serial<partial.serial)return;
      if(partial?.id!==batch||partial.epoch!==incoming){
        partial={id:batch,epoch:incoming,serial,blocks:new Array(total),left:total};
      }
      if(partial.blocks.length!==total)return;
      partial.serial=serial;
      if(!partial.blocks[i]){partial.blocks[i]=new Uint8Array(decode(block));partial.left--}
      clearTimeout(recover);
      if(partial.left){
        recover=setTimeout(()=>{if(!stopped&&partial)query(true)},3000);
        return
      }
      const bytes=new Uint8Array((total-1)*chunkBytes+partial.blocks[total-1].length);
      partial.blocks.forEach((block,j)=>bytes.set(block,j*chunkBytes));
      partial=null;
      const data=JSON.parse(utf8.decode(bytes));
      if(!data||typeof data!=='object'||Array.isArray(data))return;
      received={id:batch,epoch:incoming,data};
      return {...data,sentAt:state.sentAt}
    }

    async function acceptHost(packet) {
      const {body, signature, publicKey} = packet;
      if (typeof body !== 'string' || typeof publicKey !== 'string' ||
          publicKey.length !== 87 || typeof signature !== 'string' || signature.length !== 86) return;
      const parsed = JSON.parse(body);
      if (!Array.isArray(parsed) || parsed.length !== 5) return;
      const [kind, incoming, incomingSeq, nonces] = parsed;
      let state=parsed[4];
      if (!['state','end','reply'].includes(kind) || typeof incoming !== 'string' || !noncePattern.test(incoming) ||
          !Number.isSafeInteger(incomingSeq) || incomingSeq < 1 || oldEpochs.has(incoming) ||
          !Array.isArray(nonces) || nonces.length > 40 ||
          (kind === 'state' && (!state || typeof state !== 'object' || Array.isArray(state)))) return;
      const reply=kind==='reply';
      if(reply){
        if(currentEpoch!==incoming||!state||!pending.has(state.id)||typeof state.result?.ok!=='boolean')return;
      }else if(currentEpoch===incoming && incomingSeq<=seq)return;
      let keyToCheck = verifyKey;
      if (publicKey !== pinnedPublic) {
        const raw = decode(publicKey);
        if (raw.length !== 65 || await codeFor(raw) !== room) return;
        keyToCheck = await crypto.subtle.importKey('raw', raw, curve, false, ['verify']);
      }
      if (!await crypto.subtle.verify(signing, keyToCheck, decode(signature), text.encode(body))) return;
      if(reply){
        if(!stopped&&incoming===currentEpoch)settle(state.id,state.result);
        return;
      }
      if (stopped || oldEpochs.has(incoming) || (currentEpoch === incoming && incomingSeq <= seq)) return;
      const challenged = nonces.some(nonce => now() - requests.get(nonce) < 23000);
      if (currentEpoch !== incoming || now() - lastGood >= staleAfter) {
        if (!challenged) {
          // A refreshed host may reconnect before our latest query arrives.
          query();
          return;
        }
        if (currentEpoch && currentEpoch !== incoming) {
          oldEpochs.add(currentEpoch);
          failPending('房主已重新连接，请核对最新状态');
        }
      }
      if(kind==='state'){
        state=assemble(incoming,incomingSeq,state);
        if(!state)return;
        if(partial&&partial.serial<=incomingSeq){partial=null;clearTimeout(recover)}
        if(!received||received.epoch!==incoming)received=null
      }
      if(currentEpoch!==incoming||now()-lastGood>=staleAfter)requests.clear();
      verifyKey = keyToCheck;
      pinnedPublic = publicKey;
      for (const nonce of nonces) requests.delete(nonce);
      currentEpoch = incoming;
      seq = incomingSeq;
      lastGood = now();
      if (kind === 'end') {
        if(state?.pause){
          oldEpochs.add(incoming);lastGood=-Infinity;
          announce('offline');query(true);return
        }
        stop();onEnd();
      } else {
        announce('online');
        onState(state);
      }
    }

    async function receive(raw, peer) {
      if (stopped || ending==='pause' || typeof raw !== 'string' || raw.length > maxFrame + 160 || receiveCount >= 96) return;
      receiveCount++;
      try {
        const wire = peer.wrapped ? JSON.parse(raw).message : raw;
        if (typeof wire !== 'string' || wire.length > maxFrame) return;
        const frame = JSON.parse(wire);
        if (!Array.isArray(frame) || frame.length !== 2 || typeof frame[0] !== 'string' || frame[0].length !== 16) return;
        const [nonce, encoded] = frame;
        if (seen.has(nonce)) return;
        const data = await crypto.subtle.decrypt({name:'AES-GCM', iv:decode(nonce), additionalData:aad}, key, decode(encoded));
        if (stopped || ending==='pause' || seen.has(nonce)) return;
        seen.add(nonce);
        if (seen.size > 256) seen.delete(seen.values().next().value);
        const packet = JSON.parse(utf8.decode(data));
        if (!packet || typeof packet !== 'object') return;
        if (!isOwner) return await acceptHost(packet);
        if(packet.command)return ending ? undefined : acceptCommand(packet);
        const request = packet.request;
        if (typeof request === 'string' && noncePattern.test(request) && answers.size < 40) {
          answers.add(request);
          if(!ending)scheduleState();
        }
      } catch (_) { /* The channel is shared. Ignore malformed or unrelated traffic. */ }
      finally {receiveCount--;}
    }

    function disconnect(peer) {
      clearTimeout(peer.retry);
      clearTimeout(peer.deadline);
      peer.retry = peer.deadline = null;
      const socket = peer.socket;
      peer.socket = null;
      if (socket) {
        socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
        try {socket.close();} catch (_) { /* The socket may already be closed. */ }
      }
    }

    function retry(peer) {
      disconnect(peer);
      checkStatus();
      if (stopped || ending || navigator.onLine === false) return;
      const wait = Math.min(12000, 600 * Math.pow(2, Math.min(peer.attempts++,5)));
      peer.retry = setTimeout(() => dial(peer), wait + Math.random() * 380);
    }

    function dial(peer) {
      if (stopped || ending || peer.socket || navigator.onLine === false) return;
      clearTimeout(peer.retry);
      peer.retry = null;
      let socket;
      try {socket = new WebSocket(peer.address);}
      catch (_) {retry(peer);return;}
      peer.socket = socket;
      peer.deadline = setTimeout(() => {if (peer.socket === socket) retry(peer);}, 9500);
      socket.onopen = () => {
        if (peer.socket !== socket) return;
        clearTimeout(peer.deadline);
        peer.attempts = 0;
        checkStatus();
        if (isOwner) scheduleState();
        else query(true);
      };
      socket.onmessage = event => { if (peer.socket === socket) receive(event.data, peer); };
      socket.onclose = socket.onerror = () => { if (peer.socket === socket) retry(peer); };
    }

    function refresh(restart = false) {
      if (stopped || ending) return;
      // A manual retry can replace stalled sockets without replacing the room.
      if (restart === true && status !== 'online') {
        peers.forEach(disconnect);
        lastReconnect = bootstrap = now();
      }
      peers.forEach(dial);
      checkStatus();
      if (isOwner) scheduleState();
      else query(true);
    }

    function tick() {
      checkStatus();
      if (isOwner) {
        if (now() - heartbeat >= 12000) scheduleState();
      } else if (now() - lastGood > 14000 && now() - lastQuery > 6500) {
        if (now() - lastGood >= staleAfter && now() - lastReconnect > 38000 && peers.some(open)) {
          peers.forEach(disconnect);
          lastReconnect = now();
          refresh();
        } else query();
      }
    }

    function networkOffline() {
      peers.forEach(disconnect);
      checkStatus();
    }

    function onVisibility() {
      if (!document.hidden) refresh();
    }

    function stop() {
      clearTimeout(recover);partial=null;received=null;
      if (stopped) return;
      stopped = true;
      failPending('共享已结束');
      clearTimeout(sendTimer);
      clearInterval(timer);
      peers.forEach(disconnect);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', networkOffline);
      document.removeEventListener('visibilitychange', onVisibility);
    }

    function close(end = false) {
      if (closePromise) return closePromise;
      if (stopped || !isOwner || !end) {
        stop();
        return Promise.resolve(false);
      }
      ending = end;
      clearTimeout(sendTimer);
      const pause = end==='pause';
      // A host can reload then immediately disband. Clients still on the
      // previous session must be able to challenge the final signed notice.
      // Keep only the terminal responder briefly. No state or edits are sent.
      const notify = () => {
        if(stopped)return false;
        const nonces=Array.from(answers);
        answers.clear();
        return sendOwner('end',pause?{pause:true}:null,nonces).catch(()=>false);
      };
      closePromise = Promise.resolve(notify());
      if(pause)closePromise=closePromise.then(sent=>{stop();return sent});
      else {
        snapshot=undefined;bundle=null;lastRaw='';handled.clear();published.clear();
        for(const delay of [850,2200,3900])setTimeout(notify,delay);
        setTimeout(stop,4500);
      }
      return closePromise;
    }

    timer = setInterval(tick, 1500);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', networkOffline);
    document.addEventListener('visibilitychange', onVisibility);
    checkStatus();
    peers.forEach(dial);
    return {publish, refresh, request, close};
  }

  return {available, normalize, create, connect};
})();
