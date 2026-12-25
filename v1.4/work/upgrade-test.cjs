'use strict';
// First visit the archived HTML under the original origin, then follow the old QR URL.
// All storage is confined to a fresh browser context. No server on the user's PC.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const path=require('node:path');
const site='https://mrzhou-s.github.io/badminton-rotation-tool/';
const current=site+'BRT-v1.4.html';
const staged=process.argv[2];
async function run(version){
  const legacy=site+'BRT-v'+version+'.html';
  const b=await chromium.launch({channel:'msedge',headless:true});
  try{
    const ctx=await b.newContext({viewport:{width:375,height:812},isMobile:true,locale:'zh-CN'});
    await ctx.routeWebSocket(/^wss:/,socket=>socket.onMessage(()=>{}));
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);p.setDefaultNavigationTimeout(45000);
    let old=true;
    await p.route('**/*',async r=>{
      const u=r.request().url();
      if(!u.startsWith(site))return r.abort();
      if(old&&u===legacy)return r.fulfill({path:'../../v'+version+'/BRT-v'+version+'.html',contentType:'text/html; charset=utf-8'});
      if(!staged)return r.continue();
      const pathname=new URL(u).pathname;
      const file=pathname.endsWith('/')?'index.html':path.basename(pathname);
      if(!['index.html','BRT-v1.2.html','BRT-v1.2.1.html','BRT-v1.3.html','BRT-v1.4.html'].includes(file))return r.abort();
      return r.fulfill({path:path.join(staged,file),contentType:'text/html; charset=utf-8'})
    });
    const tap=a=>p.locator('[data-act="'+a+'"]:visible').first().click();
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('yuqiu.rotate.v1.2')));
    await p.goto(legacy);assert.equal(await p.innerText('.version'),version);
    await tap('numbered');await tap('fromHome');await tap('liveMore');await tap('saveTpl');await p.check('#withRoster');await tap('commitTpl');
    await tap('home');await tap('choose:four');await tap('numbered');await tap('fromHome');
    await tap('startAll');await tap('score:0');await p.fill('#score0','16');await p.fill('#score1','14');await tap('saveScore:0');
    const prev=await saved();assert.equal(prev.archive.length,1);assert.equal(prev.templates.length,1);
    let link;
    if(version==='1.3'){
      await tap('roomHost');await tap('roomCreate');await tap('roomGrant:manage');
      link=(await p.inputValue('#inviteURL')).split('#')[1];
      await tap('close');
    }
    old=false;
    await p.goto(legacy,{waitUntil:'commit'});await p.waitForURL(current);
    await p.locator('.timer.running').waitFor();
    assert.equal(await p.title(),'羽毛球多人转排场工具 · 1.4');
    if(link){
      await p.locator('#roomLaunchLabel',{hasText:'邀请球友'}).waitFor();
      await tap('roomHost');await p.locator('.permissionPanel',{hasText:'只读观赛'}).waitFor();
      assert.ok((await p.inputValue('#inviteURL')).endsWith('#'+link));
      await tap('roomStop');await tap('confirmed');
    }
    const next=await saved();
    assert.equal(next.current.id,prev.current.id);
    assert.deepEqual(next.current.running,prev.current.running);
    assert.deepEqual(next.archive,prev.archive);assert.deepEqual(next.templates,prev.templates);
    await tap('endAll');await tap('finishScore:0');await tap('nav:players');await tap('clearRoster');await tap('confirmed');
    await tap('library');await tap('clearArchive');await tap('confirmed');await tap('close');
    await p.goto(site,{waitUntil:'commit'});await p.waitForURL(current);await p.locator('.rosterPrompt').waitFor();
    const final=await saved();
    assert.equal(final.current.players.filter(x=>!x.hidden).length,0);
    assert.deepEqual(final.current.history[0].score,[16,14]);assert.equal(final.archive.length,0);assert.deepEqual(final.templates,prev.templates);
    await p.goto(legacy+'?test=qr#room=bad',{waitUntil:'commit'});await p.waitForURL(current+'?test=qr#room=bad');
    await p.locator('#guestStatus').waitFor();assert.deepEqual(await saved(),final);assert.deepEqual(errors,[]);
    await p.goto(site+'BRT-v1.2.1.html?old=121#room=bad',{waitUntil:'commit'});
    await p.waitForURL(current+'?old=121#room=bad');
    await p.locator('#guestStatus').waitFor();
    assert.deepEqual(await saved(),final);assert.deepEqual(errors,[]);
    console.log('PASS',staged?'staging':'public',version+' 计时、比分、历史、模板、旧二维码、空名单、清空历史和邀请片段')
  }finally{await b.close()}
}
run('1.2').then(()=>run('1.3')).catch(e=>{console.error(e);process.exitCode=1});
