/* Sign with the host's private key, then encrypt for members who know the room code.
 * Relays forward opaque messages. The room code pins the verification key and
 * determines a separate channel address for each relay. */
const RoomWire = (() => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codeLength = 20;
  const maxState = 20 * 1024;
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
    const pair = await crypto.subtle.generateKey(curve, true, ['sign','verify']);
    const raw = await crypto.subtle.exportKey('raw', pair.publicKey);
    return {
      code:await codeFor(raw),
      publicKey:encode(raw),
      privateKey:await crypto.subtle.exportKey('jwk', pair.privateKey)
    };
  }

  async function connect({code, owner = null, onState = () => {}, onStatus = () => {}, onEnd = () => {}}) {
    const room = normalize(code);
    if (!room) throw new Error('房间码格式有误，请核对后重试。');
    if (!available()) throw new Error('当前浏览器不支持在线房间，请通过 HTTPS 网页使用。');

    const text = new TextEncoder();
    const utf8 = new TextDecoder('utf-8', {fatal:true});
    const aad = text.encode('brt/room/v1');
    const derived = purpose => digest(text.encode('brt/room/v1/' + purpose + '/' + room));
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
      privateKey = await crypto.subtle.importKey('jwk', owner.privateKey, curve, false, ['sign']);
      const publicKey = await crypto.subtle.importKey('raw', raw, curve, false, ['verify']);
      const proof = await crypto.subtle.sign(signing, privateKey, aad);
      if (!await crypto.subtle.verify(signing, publicKey, proof, aad)) throw new Error('房主凭据无效。');
    }

    const isOwner = !!owner;
    const now = () => performance.now();
    const bootstrap = now();
    const epoch = encode(entropy(12));
    let stopped = false, ending = false, status = '', snapshot;
    let currentEpoch = '', seq = 0, lastGood = -Infinity, lastQuery = -Infinity;
    let heartbeat = bootstrap, lastReconnect = bootstrap, lastSend = -Infinity;
    let sendTimer = null, timer, closePromise;
    let outgoing = Promise.resolve();
    let verifyKey, pinnedPublic;
    let receiveCount = 0;
    const requests = new Map();
    const answers = new Set();
    const seen = new Set();
    const oldEpochs = new Set();
    const noncePattern = /^[a-zA-Z0-9_-]{16}$/;

    function announce(next) {
      if (!stopped && next !== status) {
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

    function sendOwner(kind, state, nonces) {
      const body = JSON.stringify([kind,epoch,++seq,nonces,state]);
      return outgoing = outgoing.catch(() => {}).then(async () => {
        if (stopped) return false;
        const signature = await crypto.subtle.sign(signing, privateKey, text.encode(body));
        return send({body, signature:encode(signature), publicKey:owner.publicKey});
      });
    }

    function broadcast() {
      sendTimer = null;
      if (ending || stopped || snapshot === undefined || !peers.some(open)) return;
      lastSend = heartbeat = now();
      const challenges = Array.from(answers);
      answers.clear();
      sendOwner('state', {...snapshot,sentAt:Date.now()}, challenges).catch(() => {});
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
      if (!serialized || text.encode(serialized).length > maxState) return false;
      snapshot = JSON.parse(serialized);
      scheduleState();
      return true;
    }

    function query(force = false) {
      if (stopped || isOwner || !peers.some(open) || (!force && now() - lastQuery < 500)) return;
      const request = encode(entropy(12));
      lastQuery = now();
      requests.set(request, lastQuery);
      while (requests.size > 8) requests.delete(requests.keys().next().value);
      send({request}).catch(() => {});
    }

    async function acceptHost(packet) {
      const {body, signature, publicKey} = packet;
      if (typeof body !== 'string' || typeof publicKey !== 'string' ||
          publicKey.length !== 87 || typeof signature !== 'string' || signature.length !== 86) return;
      const parsed = JSON.parse(body);
      if (!Array.isArray(parsed) || parsed.length !== 5) return;
      const [kind, incoming, incomingSeq, nonces, state] = parsed;
      if (!['state','end'].includes(kind) || typeof incoming !== 'string' || !noncePattern.test(incoming) ||
          !Number.isSafeInteger(incomingSeq) || incomingSeq < 1 || oldEpochs.has(incoming) ||
          !Array.isArray(nonces) || nonces.length > 40 ||
          (kind === 'state' && (!state || typeof state !== 'object' || Array.isArray(state)))) return;
      if (currentEpoch === incoming && incomingSeq <= seq) return;
      let keyToCheck = verifyKey;
      if (publicKey !== pinnedPublic) {
        const raw = decode(publicKey);
        if (raw.length !== 65 || await codeFor(raw) !== room) return;
        keyToCheck = await crypto.subtle.importKey('raw', raw, curve, false, ['verify']);
      }
      if (!await crypto.subtle.verify(signing, keyToCheck, decode(signature), text.encode(body))) return;
      if (stopped || oldEpochs.has(incoming) || (currentEpoch === incoming && incomingSeq <= seq)) return;
      const challenged = nonces.some(nonce => now() - requests.get(nonce) < 23000);
      if (currentEpoch !== incoming || now() - lastGood >= staleAfter) {
        if (!challenged) {
          // A refreshed host may reconnect before our latest query arrives.
          query();
          return;
        }
        if (currentEpoch && currentEpoch !== incoming) oldEpochs.add(currentEpoch);
        requests.clear();
      }
      verifyKey = keyToCheck;
      pinnedPublic = publicKey;
      for (const nonce of nonces) requests.delete(nonce);
      currentEpoch = incoming;
      seq = incomingSeq;
      lastGood = now();
      if (kind === 'end') {
        stop();
        onEnd();
      } else {
        announce('online');
        onState(state);
      }
    }

    async function receive(raw, peer) {
      if (ending || stopped || typeof raw !== 'string' || raw.length > maxFrame + 160 || receiveCount >= 12) return;
      receiveCount++;
      try {
        const wire = peer.wrapped ? JSON.parse(raw).message : raw;
        if (typeof wire !== 'string' || wire.length > maxFrame) return;
        const frame = JSON.parse(wire);
        if (!Array.isArray(frame) || frame.length !== 2 || typeof frame[0] !== 'string' || frame[0].length !== 16) return;
        const [nonce, encoded] = frame;
        if (seen.has(nonce)) return;
        const data = await crypto.subtle.decrypt({name:'AES-GCM', iv:decode(nonce), additionalData:aad}, key, decode(encoded));
        if (stopped || ending || seen.has(nonce)) return;
        seen.add(nonce);
        if (seen.size > 64) seen.delete(seen.values().next().value);
        const packet = JSON.parse(utf8.decode(data));
        if (!packet || typeof packet !== 'object') return;
        if (!isOwner) return await acceptHost(packet);
        const request = packet.request;
        if (typeof request === 'string' && noncePattern.test(request) && answers.size < 40) {
          answers.add(request);
          scheduleState();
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

    function refresh() {
      if (stopped || ending) return;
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
      if (stopped) return;
      stopped = true;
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
      ending = true;
      clearTimeout(sendTimer);
      closePromise = sendOwner('end', null, Array.from(answers))
        .catch(() => false)
        .finally(stop);
      return closePromise;
    }

    timer = setInterval(tick, 1500);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', networkOffline);
    document.addEventListener('visibilitychange', onVisibility);
    checkStatus();
    peers.forEach(dial);
    return {publish, refresh, close};
  }

  return {available, normalize, create, connect};
})();
