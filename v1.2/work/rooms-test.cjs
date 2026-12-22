'use strict';
// Run locally with a file URL or pass the deployed BRT-v1.2.html URL.
// Uses isolated browser profiles and synthetic participants only.
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const base = process.argv[2] || pathToFileURL(path.resolve('../BRT-v1.2.html')).href;
const width = 390;
const options = {viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2};
const errors = [];
const target = 'output/rooms/';
const control = (p,act) => p.locator('[data-act="'+act+'"]:visible').first();
const tap = (p,act) => control(p,act).click({timeout:6000});
const waitForText = (p,selector,text) => p.waitForFunction(
  ([s,t]) => document.querySelector(s)?.innerText.includes(t),[selector,text],{timeout:25000});
const shots = async (p,file) => {
  await p.screenshot({path:target+file+'.png', animations:'disabled',fullPage:true});
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth<=innerWidth+1),file);
};
async function main() {
  fs.mkdirSync(target,{recursive:true});
  const browser = await chromium.launch({channel:'msedge',headless:true});
  const profiles = await Promise.all([options,options,{...options,viewport:{width:320,height:730}}].map(o=>browser.newContext(o)));
  const [h,a,b] = await Promise.all(profiles.map(p=>p.newPage()));
  for (const p of [h,a,b]) {
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(10000);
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
    assert.match(url,/^https:\/\/mrzhou-s\.github\.io\/badminton-rotation-tool\/BRT-v1\.2\.html#room=[A-Z2-9]{20}$/);
    assert.equal(await h.locator('.roomQR svg').count(),1);
    const code = await h.innerText('.roomCode');
    await h.locator('.roomQR').screenshot({path:target+'qr.png'});
    await tap(h,'close');
    await Promise.all([a.goto(base+'#'+url.split('#')[1]),b.goto(base)]);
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
      assert.equal(await g.evaluate(()=>localStorage.getItem('yuqiu.rotate.v1.2')),null);
      assert.equal(await g.evaluate(()=>sessionStorage.getItem('brt.host.v1.2')),null);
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
    assert.match(await a.innerText('.guestResult'),/21 : 18/);
    await profiles[2].setOffline(false);
    await waitForText(b,'.guestTitle','第 2 轮');
    await shots(a,'finished');
    await shots(b,'narrow-finished');
    console.log('PASS 计分、刷新恢复、换轮、完赛记录与掉线重连');
    await tap(b,'roomLeave');
    await b.locator('#homeNames').waitFor();
    await tap(h,'roomHost');
    await tap(h,'roomStop');
    await tap(h,'confirmed');
    await waitForText(a,'#guestStatus','本次共享已结束');
    assert.equal(await h.evaluate(()=>sessionStorage.getItem('brt.host.v1.2')),null);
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
    await tap(h,'roomStop');
    await tap(h,'confirmed');
    await waitForText(b,'#guestStatus','本次共享已结束');
    assert.deepEqual(errors,[]);
    console.log('PASS 结束共享、退出、独立新房、单双多场、移动宽度');
  } catch(e) {
    for (const p of [h,a,b]) console.log(p.url().split('#')[0],(await p.innerText('body')).replace(/[A-Z2-9]{4}(?:\s[A-Z2-9]{4}){4}/g,'[code]').slice(-160));
    console.log(errors);
    throw e;
  } finally {
    await browser.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});

