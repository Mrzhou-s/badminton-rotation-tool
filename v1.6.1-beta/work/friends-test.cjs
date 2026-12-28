'use strict';
// End-to-end UI in separate profiles. Use --public <url> for real device relays.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),R=require('./engine');
const {init,tap,txt,visible,absent,closed,count,score,capture,errors,output,url}=require('./collaboration-test.cjs');
const slot='yuqiu.rotate.v1.6.1-beta';
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).current,slot);
const sync=p=>txt(p,'#guestStatus','已连接');
// Acknowledgement on one phone can precede delivery of the roster to another.
async function sameRoster(a,b){
  const rev=await a.locator('#main').getAttribute('data-revision');
  assert(rev);
  await b.waitForFunction(r=>document.querySelector('#main').dataset.revision===r,rev)
}
const openMe=p=>p.locator('.signupBar button').click();
const submit=async(p,a)=>{await tap(p,a);await closed(p);await sync(p)};
const signup=async(p,n)=>{
  await tap(p,'roomSignup');
  await p.fill('#pname',n);
  await p.selectOption('#psex','F');
};
const home=async p=>{
  await p.goto(url);
  await visible(p,'roomHost');
};
const join=async(h,guests)=>{
  await tap(h,'roomCreate');await txt(h,'#hostSignal','房间已连接');
  const fragment=(await h.inputValue('#inviteURL')).split('#')[1];
  await Promise.all(guests.map(async p=>{await p.goto(url+'#'+fragment);await sync(p)}));
};
const finish=async(h,a)=>{
  await tap(h,'roomHost');await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await txt(a,'#guestStatus','已结束');
};
async function run(){
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({channel:'msedge',headless:true});
  const [h,a,b]=await Promise.all([390,390,320].map(w=>init(browser,w)));
  const both=(q,t)=>Promise.all([a,b].map(p=>txt(p,q,t)));
  try{
    await b.addInitScript(()=>{
      const now=Date.now.bind(Date);
      window.skew=17*60000;
      Date.now=()=>now()+window.skew;
    });
    await home(h);
    await home(a);await a.fill('#homeNames','这是一份本机草稿');
    const local=await a.evaluate(k=>localStorage.getItem(k),slot);
    await tap(h,'roomHost');
    assert.equal(await h.locator('input[name=signupMode]:checked').inputValue(),'open');
    await capture(h,'modes');await join(h,[a,b]);await both('.signupBar','还差 4 人');
    await absent(h,'roomGrant:manage');await absent(a,'library');await absent(b,'roomStop');
    await absent(b,'startAll');await capture(b,'friends-empty');
    await tap(a,'roomHost');await absent(a,'roomStop');
    assert.equal(await a.inputValue('#inviteURL'),await h.inputValue('#inviteURL'));await tap(a,'close');
    await signup(a,'小雨');await a.locator('details.guide summary').first().click();
    await a.fill('#plevel','3.5');await capture(a,'friends-form');
    await signup(b,'夏禾');await b.locator('details.guide summary').first().click();
    await b.selectOption('#ptype','sd');await b.selectOption('#pflash','L3.5');
    await Promise.all([submit(a,'roomSignupSave'),submit(b,'roomSignupSave')]);
    await both('.signupBar','已报名 2');await txt(h,'#sharedCount','已报名 2');
    const current=await read(h),y=current.players.find(x=>x.name==='小雨'),x=current.players.find(x=>x.name==='夏禾');
    assert.equal(y.skill,3.5);assert.equal(x.rating.value,'L3.5');
    await txt(a,'.signupBar button','小雨');await txt(b,'.signupBar button','夏禾');
    await a.reload();await txt(a,'.signupBar button','小雨');
    await tap(h,'close');await signup(h,'小雨');await tap(h,'roomSignupSave');await txt(h,'#formError','重复');
    await h.fill('#pname','周宁');await tap(h,'roomSignupSave');await closed(h);await both('.signupBar','已报名 3');
    await tap(h,'nav:settings');await h.locator('.advanced summary').filter({hasText:'时长与休息'}).click();await h.fill('#est','25');
    const title=await h.inputValue('#title');
    await tap(b,'nav:players');await tap(b,'batch');await b.fill('#raw','林一、莫凡、陈可');
    await submit(b,'batchSave:batch');await txt(a,'.signupBar','已报名 6');
    assert.equal(await h.inputValue('#est'),'25');
    await tap(a,'rename');await a.fill('#title2','同时改名');await tap(a,'saveTitle');
    await txt(a,'#formError','房主正在编辑设置');await tap(a,'close');
    await tap(h,'saveSettings');await txt(h,'.signupBar','已报名 6');
    assert.equal((await read(h)).title,title);assert.equal((await read(h)).cfg.duration,25);
    console.log('PASS 编辑设置时保留填写内容，接受球友补录，拦截会被旧表单覆盖的改名');
    assert.equal((await read(h)).players.length,6);await capture(b,'friends-players',true);
    console.log('PASS 空房、并发报名、两类评级、刷新自认、重复拒绝、球友批量补人、满 4 人自动排场');
    await tap(b,'nav:live');await openMe(a);await a.fill('#personalMin','6');await submit(a,'status:'+y.id+':clock');
    await txt(a,'.signupBar','休息');await txt(h,'.queue','小雨');
    await openMe(a);await submit(a,'status:'+y.id+':queue');
    await openMe(a);await submit(a,'status:'+y.id+':away');await txt(a,'.signupBar','暂离');
    await openMe(a);await submit(a,'status:'+y.id+':resume');
    await openMe(a);await submit(a,'status:'+y.id+':skip');await txt(a,'.signupBar','下一局');
    await openMe(a);await tap(a,'status:'+y.id+':clear');await submit(a,'confirmed');
    await openMe(a);await submit(a,'status:'+y.id+':gone');await txt(a,'.signupBar','已退场');
    await openMe(a);await submit(a,'status:'+y.id+':resume');
    await tap(b,'nav:players');await sameRoster(a,b);await tap(b,'person:6');await tap(b,'roomIdentify:6');await txt(b,'.signupBar','陈可');
    await openMe(b);await tap(b,'deleteP:6');await submit(b,'confirmed');await visible(b,'roomSignup');
    await txt(a,'.signupBar','已报名 5');await visible(a,'undo');
    await tap(a,'nav:players');await txt(a,'.rosterTools','撤销移除');await tap(a,'undo');
    await txt(b,'.signupBar button','陈可');await txt(a,'.signupBar','已报名 6');await absent(a,'undo');await sync(a);await sameRoster(a,b);
    await openMe(b);await tap(b,'deleteP:6');await submit(b,'confirmed');await visible(b,'roomSignup');
    await txt(a,'.signupBar','已报名 5');await signup(b,'阿杰');await submit(b,'roomSignupSave');await both('.signupBar','已报名 6');
    console.log('PASS 选择本人、定时休息、候场、暂离、休息一局、提前恢复、退场、移除与重新报名');
    await tap(a,'nav:settings');await tap(b,'nav:settings');
    await absent(a,'saveTpl');await absent(b,'clear');
    await b.fill('#title','旧表单');
    await a.fill('#title','周五夜场 · 双打轮转');await a.selectOption('#pref','skill');
    await tap(a,'saveSettings');await txt(a,'#toast','补齐');
    await a.selectOption('#pref','social');await a.locator('details.advanced').filter({has:a.locator('#max')}).locator('summary').first().click();await a.selectOption('#max','4');
    await a.locator('#factors summary').click();
    await a.locator('[data-factor="0"]').press('ArrowRight');
    await tap(a,'saveSettings');await txt(a,'.liveHeading','周五夜场');await txt(h,'.liveHeading','周五夜场');
    await tap(b,'saveSettings');await txt(b,'#toast','已更新');
    const updated=(await read(h)).cfg;assert.equal(updated.max,4);assert.equal(updated.pref,'custom');assert.deepEqual(updated.weights,[51,49,0,0]);
    // The second guest is still editing a stale form. Leave it before
    // checking the freshly broadcast settings and the next revision.
    await tap(b,'nav:live');await sameRoster(a,b);await tap(b,'nav:settings');
    assert.equal(await b.inputValue('#max'),'4');
    assert.deepEqual(await b.locator('[data-factor]').evaluateAll(fields=>fields.map(el=>+el.value)),updated.weights);
    await tap(b,'nav:live');
    await tap(a,'nav:settings');await a.selectOption('#pref','daily');await tap(a,'saveSettings');
    await txt(a,'.liveHeading','周五夜场');await sync(a);await sameRoster(a,b);assert.equal((await read(h)).cfg.pref,'daily');assert.equal((await read(h)).cfg.max,4);
    console.log('PASS 共管端调节并保存最多连打 4 场、51% 搭档、49% 对手，房主收到相同比例');
    await tap(b,'nav:schedule');await tap(a,'nav:schedule');
    await a.selectOption('#planN','5');await tap(a,'generate');await count(a,'.fixture.future',4);
    await tap(b,'scheduleView:all');await count(b,'.fixture.future',4);await tap(b,'scheduleView:current');await count(b,'.fixture',1);
    await tap(a,'lock:0');await sync(a);await txt(a,'#agendaNow','解锁');
    const locked=(await read(h)).plan[0],out=R.ids(locked.games[0])[0];
    await tap(b,'nav:players');await tap(b,'person:'+out);await submit(b,'status:'+out+':away');
    await txt(h,'#main','暂时不能开场');await txt(a,'#main','暂时不能开场');
    assert.deepEqual((await read(h)).plan[0],locked);
    assert.ok(await h.locator('[data-act="startAll"]').first().isDisabled());
    await tap(a,'undo');await sync(a);
    await h.waitForFunction(()=>!document.querySelector('#main').innerText.includes('暂时不能开场'));
    assert.equal((await read(h)).players.find(p=>p.id===out).status,'ready');
    assert.ok(await h.locator('[data-act="startAll"]').first().isEnabled());
    await tap(b,'nav:schedule');
    console.log('PASS 撤销移除恢复本人标记、锁定轮次允许请假且阻止开场、跨端撤销后恢复');
    await tap(a,'lock:0');await sync(a);await visible(a,'editPlan:0:0');
    await tap(a,'editPlan:0:0');const v=await a.inputValue('#mA0'),w=await a.inputValue('#mB0');
    await a.selectOption('#mA0',w);await tap(a,'swapSave:0:0');await txt(a,'#formError','重复');
    await a.selectOption('#mB0',v);await submit(a,'swapSave:0:0');
    await tap(a,'startAll');await count(a,'.fixture.live',1);await count(b,'.fixture.live',1);
    const running=(await read(h)).running[0],id=running.teams[0][0];
    await tap(b,'nav:live');await tap(b,'person:'+id);await tap(b,'roomIdentify:'+id);
    await openMe(b);await submit(b,'status:'+id+':restNext');await txt(b,'.signupBar','打完休息');
    await capture(b,'friends-narrow');await tap(a,'nav:live');
    await tap(a,'score:0');await tap(a,'winner:1');await submit(a,'saveScore:0');await txt(b,'.net','B 胜');
    assert.deepEqual((await read(h)).running[0].score,{winner:1});
    await tap(a,'score:0');await tap(b,'score:0');await score(a,21,17);await score(b,19,18);
    await submit(a,'saveScore:0');await txt(b,'.net','21 : 17');
    await tap(b,'saveScore:0');await txt(b,'#formError','比分已被更新');await tap(b,'close');
    await tap(a,'nav:schedule');await capture(a,'friends-schedule');
    await tap(a,'finishNow:0:1');await visible(a,'undoFinish:1');await txt(b,'.signupBar','下一局');
    const after=await read(h);assert.deepEqual(after.history[0].score,[21,17]);
    assert.equal(after.players.find(p=>p.id===id).hold.type,'skip');
    if(after.plan.length)assert.ok(!after.plan[0].games.flatMap(R.ids).includes(id));
    await tap(a,'undoFinish:1');await visible(a,'finishNow:0:1');await txt(b,'.signupBar','打完休息');
    await tap(a,'finishNow:0:1');await visible(a,'undoFinish:1');await txt(b,'.signupBar','下一局');
    await tap(a,'completeDraft:all');await submit(a,'confirmed');await txt(a,'.agendaBar','已完赛 2');
    const done=await read(h);assert.equal(done.players.find(p=>p.id===id).hold,null);
    assert.ok(!R.ids(done.history[1]).includes(id));
    await tap(b,'nav:stats');await txt(b,'#main','搭档');await tap(b,'nav:live');
    console.log('PASS 共管设置、旧设置拒绝、预排、双视图、锁定、手动换人、开赛、比分冲突、完赛与撤销、打完歇一局生效');
    await h.reload();await txt(h,'#roomLaunchLabel','邀请球友');
    await tap(a,'roomRefresh');await tap(b,'roomRefresh');
    await tap(h,'rename');await h.fill('#title2','周末约球');await tap(h,'saveTitle');await txt(b,'.liveHeading','周末约球');
    await tap(a,'nav:live');await txt(a,'.liveHeading','周末约球');
    await a.locator('#toast.show').waitFor({state:'hidden'});await capture(a,'friends-live');
    assert.equal(await a.evaluate(k=>localStorage.getItem(k),slot),local);
    assert.equal(await b.evaluate(()=>localStorage.length),0);
    await tap(h,'startAll');await visible(b,'score:0');
    const timer=()=>b.locator('.timer.running').first().innerText();
    assert.match(await timer(),/^00:\d\d$/,'球友设备快 17 分钟，计时仍以房主为准');
    await tap(h,'roomHost');await tap(h,'roomPause');await txt(a,'#banner','同步已暂停');await txt(b,'#banner','同步已暂停');
    const frozen=await timer();await b.evaluate(()=>window.skew+=600000);
    await tap(b,'nav:schedule');await tap(b,'scheduleView:all');await count(b,'.playedBox .done',2);
    assert.ok(await b.locator('[data-act="hscore:1"]').isDisabled());
    await tap(b,'nav:stats');await txt(b,'#main','搭档');await tap(b,'nav:live');
    assert.equal(await timer(),frozen,'结束共享后计时冻结');
    await tap(h,'roomHost');await tap(h,'roomResume');await txt(h,'#hostSignal','房间已连接');await tap(h,'close');
    await tap(b,'roomRefresh');await tap(a,'roomRefresh');await txt(a,'#guestStatus','已连接');await txt(b,'#guestStatus','已连接');
    await finish(h,b);await txt(a,'#guestStatus','已结束');await count(b,'.playedBox',0);await absent(b,'roomHost');
    console.log('PASS 设备时差、暂停只读切页和计时冻结、重新连接和解散清理');
    await tap(a,'roomLeave');await visible(a,'roomHost');
    assert.equal(await a.inputValue('#homeNames'),'这是一份本机草稿');
    console.log('PASS 房主刷新保持共管、退出与结束共享、访客本机活动和草稿保持独立');
    assert.deepEqual(errors,[]);
  }catch(e){
    for(const [i,p] of [h,a,b].entries()){
      await p.screenshot({path:output+'/friends-fail'+i+'.png'});
      console.log(i,(await p.locator('#formError,#guestStatus,#toast,#hostSignal,.signupBar').allInnerTexts()).join(' | ').slice(-250));
    }
    console.log('Page errors:',errors);throw e;
  }finally{await browser.close()}
}
run().catch(e=>{console.error(String(e.stack||e).replace(/#room=[A-Z2-9-]+/g,'#room=[removed]'));process.exitCode=1});
