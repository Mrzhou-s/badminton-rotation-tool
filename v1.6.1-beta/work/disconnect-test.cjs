'use strict';
// Deliberately lose a request or its return path in a private, local transport.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const {init,tap,txt,visible,closed,score,errors,url}=require('./collaboration-test.cjs');
const key='yuqiu.rotate.v1.6.1-beta';
const state=h=>h.evaluate(k=>JSON.parse(localStorage.getItem(k)).current,key);
async function caseOf(browser,mode,arrived){
  const link={skipped:0};
  const [h,a,b]=await Promise.all([init(browser,1100),init(browser,360,link),init(browser,390)]);
  const shared=mode==='open';
  const action=(c)=>shared?'score:'+c:'roomScore:'+(c+1);
  try{
    await h.goto(url);await tap(h,'new');await h.selectOption('#newCount','12');
    await h.selectOption('#newCourts','2');await h.selectOption('#newMode','d');
    await h.fill('#raw',Array.from({length:12},(_,i)=>'选手'+(i+1)+' 男 3').join('\n'));
    await tap(h,'batchSave:new');await tap(h,'startAll');await tap(h,'roomHost');
    await h.check('[name=signupMode][value='+mode+']');await tap(h,'roomCreate');await txt(h,'#hostSignal','房间已连接');
    if(!shared)await tap(h,'roomGrant:manage');
    const u=await h.inputValue('#inviteURL'),to=url+u.slice(u.indexOf('#'));
    await Promise.all([a.goto(to),b.goto(to)]);
    await visible(a,action(0));await visible(b,action(1));
    await tap(a,action(0));await score(a,21,17);
    link.blockReceive=true;link.blockSend=!arrived;
    await tap(a,shared?'finishScore:0':'roomFinishScore');
    if(arrived)await h.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).current.history.length===1,key);
    else{
      for(let i=0;i<20&&!link.skipped;i++)await a.waitForTimeout(40);
      assert(link.skipped>0)
    }
    await a.context().setOffline(true);
    await txt(a,shared?'#banner':'#guestStatus','结果待确认');
    await tap(b,action(1));await score(b,12,15);await tap(b,shared?'saveScore:1':'roomSaveScore');await closed(b);
    assert.deepEqual((await state(h)).running[1].score,[12,15]);
    link.blockReceive=link.blockSend=false;
    await a.context().setOffline(false);
    await txt(a,'#toast',arrived?'房主已保存上次操作':'未找到上次操作');
    const saved=await state(h);
    assert.equal(saved.history.length,Number(arrived));
    if(!arrived){
      await tap(a,action(0));await score(a,21,17);await tap(a,shared?'finishScore:0':'roomFinishScore');await closed(a)
    }
    await a.waitForTimeout(500);
    const last=await state(h);assert.equal(last.history.length,1);assert.deepEqual(last.history[0].score,[21,17]);
    assert.equal(last.history[0].serial,1);assert.deepEqual(last.running[1].score,[12,15]);
    assert(!JSON.stringify(last).includes('receipts'));
    await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await closed(h);
    console.log('PASS',mode,arrived?'lost reply':'lost request','one result, concurrent score preserved')
  }finally{for(const p of [h,a,b])await p.context().close()}
}
(async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try{
    for(const mode of ['host','open'])for(const sent of [true,false])await caseOf(browser,mode,sent);
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack).replace(/#room=[A-Za-z0-9-]+/g,'#redacted'));process.exitCode=1});
