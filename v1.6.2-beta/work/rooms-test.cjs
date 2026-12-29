'use strict';
// Run locally with a file URL or pass the deployed BRT-v1.6.2-beta.html URL.
// Uses isolated browser profiles and synthetic participants only.
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const base = process.argv[2] || pathToFileURL(path.resolve('../BRT-v1.6.2-beta.html')).href;
const width = 390;
const options = {viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};
const errors = [];
const target = 'output/rooms/';
const control = (p,act) => p.locator('[data-act="'+act+'"]:visible').first();
const tap = (p,act) => control(p,act).click({timeout:6000});
// Allow one reconnect interval on the live relays (38 s after a stalled socket).
const waitForText = (p,selector,text) => p.waitForFunction(
  ([s,t]) => document.querySelector(s)?.innerText.includes(t),[selector,text],{timeout:65000});
const shots = async (p,file) => {
  await p.screenshot({path:target+file+'.png', animations:'disabled',fullPage:true});
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1),file);
};
async function main() {
  fs.mkdirSync(target,{recursive:true});
  const browser = await chromium.launch({channel:'msedge',headless:true});
  const profiles = await Promise.all([options,options,{...options,viewport:{width:320,height:730}}].map(o=>browser.newContext(o)));
  const [h,a,b] = await Promise.all(profiles.map(p=>p.newPage()));
  const connections = new Map();
  for (const p of [h,a,b]) {
    const stats={dial:0,seen:0,closed:0,errors:0};
    connections.set(p,stats);
    p.on('websocket',ws=>{
      stats.dial++;
      ws.once('framereceived',()=>stats.seen++);
      ws.on('socketerror',()=>stats.errors++);
      ws.once('close',()=>stats.closed++);
    });
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(10000);
    if(base.startsWith('https://'))p.setDefaultNavigationTimeout(45000);
  }
  try {
    await h.goto(base);
    await shots(h,'home');
    await tap(h,'choose:six');
    await h.fill('#homeNames','林一 男 3.5\n小雨 女 3\n周宁 男 4\n阿杰 男 2.5\n夏禾 女 3\n陈可 男 4');
    await tap(h,'fromHome');
    await shots(h,'host');
    await tap(h,'roomHost');
    await tap(h,'roomCreate');
    await waitForText(h,'#hostSignal','房间已连接');
    const url = await h.inputValue('#inviteURL');
    assert.ok(/^https:\/\/mrzhou-s\.github\.io\/badminton-rotation-tool\/BRT-v1\.6\.2-beta\.html#room=B62B-[A-Z2-9]{20}$/.test(url));
    assert.equal(await h.locator('.roomQR svg').count(),1);
    const code = await h.innerText('.roomCode');
    await h.locator('.roomQR').screenshot({path:target+'qr.png'});
    await tap(h,'close');
    const previous=base.startsWith('https://mrzhou-s.github.io/')?base.replace('BRT-v1.6.2-beta.html','BRT-v1.2.html'):base;
    await Promise.all([a.goto(previous+'#'+url.split('#')[1]),b.goto(base)]);
    await tap(b,'roomJoin');
    await b.fill('#roomInput','oops');
    await tap(b,'roomEnter');
    assert.match(await b.innerText('#formError'),/房间码/);
    await b.fill('#roomInput',code.toLowerCase());
    await tap(b,'roomEnter');
    for(const g of [a,b]){
      await waitForText(g,'.guestTitle','第 1 轮');
      assert.equal(await g.locator('.athlete').count(),4);
      assert.equal(await g.locator('.guestPerson').count(),2);
      assert.equal(await g.locator('[data-act="startAll"]').count(),0);
      assert.ok(await g.evaluate(()=>!localStorage.getItem('yuqiu.rotate.v1.6.2-beta')&&!localStorage.getItem('yuqiu.rotate.v1.2')));
      assert.ok(await g.evaluate(()=>!sessionStorage.getItem('brt.host.v1.6.2-beta')&&!sessionStorage.getItem('brt.host.v1.2')));
    }
    console.log('PASS 创建、两种方式加入、只读隔离');
    await tap(h,'startAll');
    await tap(h,'score:0');
    await h.fill('#score0','17');
    await h.fill('#score1','15');
    await tap(h,'saveScore:0');
    await waitForText(a,'.net','17 : 15');
    await waitForText(b,'.net','17 : 15');
    await shots(a,'guest');
    await shots(b,'narrow');
    await h.reload();
    await waitForText(h,'#roomLaunchLabel','邀请球友');
    await tap(h,'roomHost');
    assert.equal(await h.inputValue('#inviteURL'),url);
    await tap(h,'close');
    await profiles[2].setOffline(true);
    await waitForText(b,'#guestStatus','同步暂停');
    await tap(h,'endAll');
    await h.fill('#score0','21');
    await h.fill('#score1','18');
    await tap(h,'finishScore:0');
    await waitForText(a,'.guestTitle','第 2 轮');
    await tap(a,'scheduleView:all');
    assert.match(await a.innerText('.playedBox'),/21 : 18/);
    await profiles[2].setOffline(false);
    await waitForText(b,'.guestTitle','第 2 轮');
    await tap(b,'scheduleView:all');
    await shots(a,'finished');
    await shots(b,'narrow-finished');
    console.log('PASS 计分、刷新恢复、换轮、完赛记录与掉线重连');
    await tap(h,'nav:players');await tap(h,'clearRoster');await tap(h,'confirmed');
    for(const g of [a,b]){
      await waitForText(g,'.guestCourt','等候补人');
      assert.equal(await g.locator('.athlete,.guestPerson,.guestCourt .soon').count(),0);
      assert.match(await g.innerText('.guestBench'),/等待房主安排/);
      assert.match(await g.innerText('.playedBox'),/21 : 18/);
    }
    await tap(h,'undo');await tap(h,'nav:live');
    for(const g of [a,b])await g.locator('.athlete').nth(3).waitFor({timeout:20000});
    console.log('PASS 观众看到补人提示、历史比分与撤销后的新对阵');
    await tap(b,'roomLeave');
    await b.locator('#homeNames').waitFor();
    await tap(h,'roomHost');
    await tap(h,'roomMore');await tap(h,'roomStop');
    await tap(h,'confirmed');
    await waitForText(a,'#guestStatus','本次共享已结束');
    assert.ok(await h.evaluate(()=>!sessionStorage.getItem('brt.host.v1.6.2-beta')&&!sessionStorage.getItem('brt.host.v1.2')));
    assert.equal(await a.locator('.guestCourt').count(),0);
    await tap(h,'home');
    await tap(h,'templates:home');
    await tap(h,'choose:split');
    await tap(h,'numbered');
    await tap(h,'fromHome');
    await tap(h,'roomHost');
    await tap(h,'roomCreate');
    await waitForText(h,'#hostSignal','房间已连接');
    const url2 = await h.inputValue('#inviteURL');
    assert.notEqual(url2,url);
    await tap(h,'close');
    await b.goto(base+'#'+url2.split('#')[1]);
    await waitForText(b,'.guestTitle','第 1 轮');
    assert.equal(await b.locator('.guestCourt').count(),2);
    await tap(h,'startAll');
    await b.locator('.guestCourt .running').last().waitFor();
    await shots(b,'split');
    await tap(h,'roomHost');
    await tap(h,'roomMore');await tap(h,'roomStop');
    await tap(h,'confirmed');
    await waitForText(b,'#guestStatus','本次共享已结束');
    await tap(h,'endAll');await tap(h,'confirmed');
    await tap(h,'roomHost');await tap(h,'roomCreate');
    await waitForText(h,'#hostSignal','房间已连接');
    const third=await h.inputValue('#inviteURL');
    await tap(h,'close');await b.goto(base+'#'+third.split('#')[1]);
    await waitForText(b,'.guestTitle','第 2 轮');
    await tap(h,'library');await tap(h,'delCurrent');await tap(h,'confirmed');
    await waitForText(b,'#guestStatus','本次共享已结束');
    await h.reload();await h.locator('#homeNames').waitFor();
    assert.equal(await h.locator('.resume').count(),0);
    console.log('PASS 删除当前活动同时结束共享，不再恢复旧房间');
    assert.deepEqual(errors,[]);
    console.log('PASS 结束共享、退出、独立新房、单双多场、移动宽度');
  } catch(e) {
    for (const p of [h,a,b]) console.log(new URL(p.url()).pathname.split('/').pop(),connections.get(p),await p.locator('#guestStatus,#hostSignal').allTextContents());
    console.log('Page errors',errors.length);
    throw e;
  } finally {
    await browser.close();
  }
}
main().catch(e=>{console.error(String(e.stack||e).replace(/[A-Z2-9]{4}(?:\s?[A-Z2-9]{4}){4}/g,'[code]'));process.exitCode=1});
