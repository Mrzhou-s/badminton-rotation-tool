'use strict';
// Exercise the delivered HTML with temporary local profiles and synthetic players.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {tap,visible,absent,closed,txt,score}=require('./collaboration-test.cjs');
const url=pathToFileURL('../BRT-v1.6.3-beta.html').href,key='yuqiu.rotate.v1.6.3-beta';
const current=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).current,key);
const out='output/playwright/shortcuts';
const names=n=>Array.from({length:n},(_,i)=>'球友'+(i+1)+(i%2?' 女 3.5':' 男 3')).join('\n');
const capture=(p,file)=>p.screenshot({path:out+'/'+file+'.png',animations:'disabled',style:'#toast{visibility:hidden!important}'});
async function file(p,action){
  const ready=p.waitForEvent('download');await tap(p,action);
  const item=await ready;return fs.readFileSync(await item.path());
}
async function header(p,expected){
  for(const [act,label] of Object.entries(expected)){
    const button=p.locator('.pageHead [data-act="'+act+'"]');
    assert.equal(await button.count(),1,act);assert(await button.isVisible());
    assert.equal(await button.innerText(),label);
  }
  assert(await p.evaluate(()=>{
    const rects=[...document.querySelectorAll('.pageHead :is(button,h1,p)')].map(el=>el.getBoundingClientRect());
    return document.documentElement.scrollWidth<=innerWidth+1&&rects.every((r,i)=>
      r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<innerHeight-65&&
      rects.slice(i+1).every(t=>r.bottom<=t.top||r.top>=t.bottom||r.right<=t.left||r.left>=t.right));
  }),'overflow or overlap at '+p.viewportSize().width);
}
const share={exportMenu:'导出与分享'},manage={...share,endActivity:'结束活动',clear:'清空比赛记录'};
async function exercise(p){
  await p.fill('#homeNames',names(6));await tap(p,'fromHome');
  await tap(p,'nav:players');await tap(p,'rules');await tap(p,'addRule');await tap(p,'close');
  await tap(p,'nav:schedule');
  await header(p,manage);await tap(p,'endActivity');await txt(p,'#toast','还没有完赛记录');
  await tap(p,'startAll');const playing=await current(p);
  await tap(p,'clear');await txt(p,'#toast','请先结束比赛');await absent(p,'confirmed');
  await tap(p,'endActivity');await txt(p,'#modalTitle','还有比赛进行中');await tap(p,'close');
  assert.deepEqual(await current(p),playing);
  await tap(p,'score:0');await score(p,21,19);await tap(p,'finishScore:0');await closed(p);
  await tap(p,'nav:settings');await p.selectOption('#flow','flex');await p.selectOption('#jumpChoice','keep');
  await p.click('#moreRules>summary');await p.selectOption('#insertPolicy','off');await tap(p,'saveSettings');
  await tap(p,'nav:schedule');await p.selectOption('#planN','4');await tap(p,'generate');await tap(p,'lock:2');
  const original=await current(p);
  assert.deepEqual(original.history[0].score,[21,19]);assert(original.plan[2].locked);
  assert.equal(original.insertPolicy,'off');assert.equal(original.jumpChoice,'keep');
  assert.equal(original.rules['1-2'],'wish');
  for(const width of [320,360,390,430,740,768,1024,1366]){
    await p.setViewportSize({width,height:844});
    await tap(p,'nav:players');await header(p,share);
    if(width===390)await capture(p,'players');
    await tap(p,'nav:schedule');
    for(const view of ['all','current']){
      await tap(p,'scheduleView:'+view);await header(p,manage);
      if(width===390)await capture(p,'schedule-'+view);
    }
  }
  await p.setViewportSize({width:390,height:844});
  await tap(p,'nav:players');await tap(p,'exportMenu');await txt(p,'#modalTitle','导出与分享');
  await capture(p,'export');
  const csv=(await file(p,'csv:stats')).toString('utf8');assert.match(csv,/球友1/);assert.match(csv,/球友6/);
  await tap(p,'exportMenu');await tap(p,'picture:stats');
  assert.equal((await file(p,'saveImage')).subarray(1,4).toString(),'PNG');await tap(p,'close');
  await tap(p,'exportMenu');const backup=JSON.parse(await file(p,'backup'));
  assert.equal(backup.format,'羽球轮转助手-1.6.3-beta');assert.deepEqual(backup.activity.history,original.history);
  await tap(p,'nav:schedule');await tap(p,'clear');await txt(p,'#modalTitle','清空比赛记录');
  await p.click('.dialogfoot [data-act=close]');assert.deepEqual(await current(p),original);
  await tap(p,'scheduleView:all');await tap(p,'endActivity');await txt(p,'#modalTitle','结束活动');
  await p.click('.dialogfoot [data-act=close]');assert.deepEqual(await current(p),original);
  await tap(p,'endActivity');await tap(p,'confirmed');await visible(p,'resumeActivity');await tap(p,'nav:schedule');
  await absent(p,'clear');await absent(p,'endActivity');await visible(p,'exportMenu');
  const ended=await current(p);assert(ended.endedAt);assert.deepEqual(ended.history,original.history);
  assert.deepEqual(ended.plan,original.plan);
  await p.reload();await tap(p,'resumeActivity');await tap(p,'confirmed');await tap(p,'nav:schedule');
  await tap(p,'scheduleView:current');await tap(p,'clear');await tap(p,'confirmed');
  const fresh=await current(p);
  const roster=s=>s.players.map(({name,sex,skill,rating,play,insert})=>({name,sex,skill,rating,play,insert}));
  assert.deepEqual(roster(fresh),roster(original));
  for(const k of ['id','title','cfg','insertPolicy','jumpChoice','rules'])assert.deepEqual(fresh[k],original[k],k);
  assert(!fresh.history.length&&!fresh.plan.length&&fresh.players.every(v=>!v.games&&!v.ms&&!v.streak));
  await tap(p,'nav:schedule');await tap(p,'undo');assert.deepEqual((await current(p)).history,original.history);
  await tap(p,'scheduleView:all');await tap(p,'fxFilter:done');await tap(p,'clear');await tap(p,'close');
  assert.equal(await p.getAttribute('[data-act="fxFilter:done"]','aria-pressed'),'true');
  await tap(p,'clear');await tap(p,'confirmed');
  await tap(p,'nav:schedule');await visible(p,'startAll');await p.reload();
  assert.equal((await current(p)).history.length,0);
  await tap(p,'nav:players');await tap(p,'clearRoster');await tap(p,'confirmed');await header(p,share);
  await tap(p,'exportMenu');await visible(p,'backup');await tap(p,'close');await tap(p,'undo');
  assert.equal((await current(p)).players.length,6);
  await tap(p,'nav:settings');await p.selectOption('#flow','free');await tap(p,'saveSettings');
  await tap(p,'nav:schedule');await header(p,manage);await tap(p,'scheduleView:all');await header(p,manage);
  console.log('PASS 8 widths, all rhythms, both views, CSV/PNG/JSON, running guards, cancellation, settlement, restore, clear, undo, reload and empty roster');
}
(async()=>{
  const browser=await chromium.launch({channel:'msedge'}),errors=[];
  const p=await browser.newPage({offline:true,locale:'zh-CN',isMobile:true,hasTouch:true,viewport:{width:390,height:844}});
  p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(e.message));
  p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('external request')});
  try{
    await p.goto(url);await exercise(p);assert.deepEqual(errors,[]);
  }catch(error){
    console.error(errors,await p.locator('h1,#modalTitle,#formError,#toast').allInnerTexts());
    await capture(p,'failed');throw error;
  }finally{await browser.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
