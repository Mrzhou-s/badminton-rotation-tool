'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright-core');

const script = fs.readFileSync(require.resolve('./room-wire'), 'utf8');
// Serve the test fixture in the browser context without opening a local port.
const fixture = '<!doctype html><title>RoomWire smoke test</title><script>' + script + '</script>';

async function waitState(page, n) {
  await page.waitForFunction(count => window.view.states.some(state => state.sequence === count), n);
}

async function viewer(page, code) {
  await page.evaluate(async value => {
    window.view = { states:[], statuses:[], ended:false };
    window.view.wire = await RoomWire.connect({
      code:value,
      onState:state => view.states.push(state),
      onStatus:status => view.statuses.push(status),
      onEnd:() => view.ended = true
    });
  }, code);
}

async function scenario(browser, url, relay) {
  const hostContext = await browser.newContext();
  const viewerContext = await browser.newContext();
  try {
    for (const context of [hostContext,viewerContext]) {
      await context.route(url, route => route.fulfill({body:fixture, contentType:'text/html; charset=utf-8'}));
    }
    if (relay) {
      for (const context of [hostContext,viewerContext]) {
        const block = relay === 'itty' ? 'router.metapage.io' : 'itty.ws';
        await context.routeWebSocket(address => address.hostname === block, ws => ws.close());
      }
    }
    const host = await hostContext.newPage(), guest = await viewerContext.newPage();
    const other = await viewerContext.newPage();
    await Promise.all([host.goto(url),guest.goto(url),other.goto(url)]);
    const code = await host.evaluate(async () => {
      if (!RoomWire.available()) throw new Error('RoomWire unavailable');
      const owner = await RoomWire.create();
      window.owner = owner;
      const changed = owner.code[0] === 'A' ? 'B' : 'A';
      try {
        await RoomWire.connect({code:changed + owner.code.slice(1),owner});
        throw new Error('Wrong owner credential accepted');
      } catch (err) {
        if (!err.message.includes('凭据与房间码不符')) throw err;
      }
      window.host = await RoomWire.connect({code:owner.code,owner});
      if (!host.publish({sequence:1, title:'球馆测试', details:'示例'.repeat(2500)})) {
        throw new Error('Valid state rejected');
      }
      if (host.publish({sequence:1, details:'球'.repeat(2100000)})) throw new Error('Oversized state accepted');
      return owner.code;
    });
    assert.match(code,/^[A-HJ-NP-Z2-9]{20}$/);
    await Promise.all([viewer(guest,code.toLowerCase().match(/.{4}/g).join('-')), viewer(other, code)]);
    await Promise.all([waitState(guest,1),waitState(other,1)]);
    assert.equal(await guest.evaluate(() => view.states[0].details.length),5000);
    assert.equal(await guest.evaluate(() => view.wire.publish({sequence:100, score:[0,0]})),false);

    await host.evaluate(() => host.publish({sequence:2, score:[10,12]}));
    await Promise.all([waitState(guest,2),waitState(other,2)]);
    assert.deepEqual(await guest.evaluate(() => view.states.at(-1).score),[10,12]);

    const detail='羽球大厅'.repeat(7500);
    await host.evaluate(detail=>host.publish({sequence:22,detail}),detail);
    await Promise.all([waitState(guest,22),waitState(other,22)]);
    assert.equal(await guest.evaluate(d=>view.states.at(-1).detail===d,detail),true);
    await viewerContext.setOffline(true);
    await guest.waitForFunction(() => view.statuses.at(-1) === 'offline');
    await host.evaluate(() => host.publish({sequence:3, score:[20,20]}));
    await viewerContext.setOffline(false);
    await Promise.all([waitState(guest,3),waitState(other,3)]);
    assert.equal(await guest.evaluate(() => view.statuses.at(-1)),'online');

    // A host page refresh reuses the stored owner credential.
    const saved = await host.evaluate(() => owner);
    await host.evaluate(() => host.close());
    await host.reload();
    await host.evaluate(async owner => {
      window.host = await RoomWire.connect({code:owner.code,owner});
      host.publish({sequence:4, score:[21,20]});
    }, saved);
    await guest.evaluate(() => view.wire.refresh());
    await other.evaluate(() => view.wire.refresh());
    await Promise.all([waitState(guest,4),waitState(other,4)]);
    assert.equal(await host.evaluate(() => host.close(true)),true);
    await Promise.all([guest.waitForFunction(() => view.ended),other.waitForFunction(() => view.ended)]);
    console.log((relay || 'both') + ' passed');
  } finally {
    await Promise.all([hostContext.close(),viewerContext.close()]);
  }
}

(async () => {
  const browser = await chromium.launch({channel:'msedge'});
  try {
    for (const relay of process.argv.slice(2).length ? process.argv.slice(2) : [null,'metapage','itty']) {
      await scenario(browser, 'https://brt.test/', relay);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
