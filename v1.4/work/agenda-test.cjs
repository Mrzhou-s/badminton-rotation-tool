'use strict';
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {init,tap,txt,visible,absent,closed,count,score,errors,output,url}=require('./collaboration-test.cjs');
const R=require('./engine');
const slot=url.startsWith('https:')?'yuqiu.rotate.v1.2':'yuqiu.rotate.v1.4';
const state=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).current,slot);
async function prepare(p,s){
  await p.goto(url);
  await p.evaluate(([key,current])=>localStorage.setItem(key,JSON.stringify({current,templates:[],archive:[]})),[slot,s]);
  await p.reload();await visible(p,'nav:schedule');
}
function fixture(n=6,courts=1,mode='sync',project='d',rounds=0) {
  const cfg=R.defaults();cfg.mode=mode;cfg.courts=Array.from({length:courts},()=>R.court(project));
  const s=R.create('羽毛球日常活动',cfg);
  for(let i=0;i<n;i++)R.add(s,{name:n===20?'很长昵称用于检查赛程布局第'+(i+1)+'名':'球友 '+(i+1),skill:i%9+1});
  if(rounds){const r=R.forecast(s,rounds);assert.equal(r.error,'');s.plan=r.out}
  return s;
}
async function host(h,g){
  await tap(h,'nav:live');await tap(h,'roomHost');await tap(h,'roomCreate');
  await txt(h,'#hostSignal','房间已连接');await tap(h,'roomGrant:manage');
  const fragment=(await h.inputValue('#inviteURL')).split('#')[1];
  await g.goto(url+'#'+fragment);
  await txt(g,'.roomBadge','共同管理');
  await tap(h,'close');
}
async function widths(p,view){
  const original=p.viewportSize();
  for(const w of [320,360,390,430,768,905,1040,1366]){
    await p.setViewportSize({width:w,height:850});
    const issues=await p.evaluate(()=>{
      const errs=[];
      if(document.documentElement.scrollWidth>innerWidth+1)errs.push('page');
      for(const el of document.querySelectorAll('.roundBox,.fixture,.fixtureInfo,.fixtureTeams,.permissionPanel,.guestCourt,.roomTools,.dialogbody,.scoreEntry,.agendaTop,.agendaBar,.advanced,.guestConfig,.roomBadge,.guestTitle,.fixtureOps')){
        if(el.clientWidth>0&&el.scrollWidth>el.clientWidth+2)errs.push(el.className+' +'+(el.scrollWidth-el.clientWidth));
      }
      return Array.from(new Set(errs));
    });
    assert.deepEqual(issues,[],view+' at '+w+' px '+issues);
  }
  await p.setViewportSize(original);
}
async function run(){
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({channel:'msedge',headless:true});
  const h=await init(browser,390),g=await init(browser,320);
  try{
    await prepare(h,fixture(6,1,'sync','d',2));await tap(h,'nav:schedule');await count(h,'.fixture',1);
    await tap(h,'scheduleView:all');await count(h,'.fixture',2);
    await tap(h,'completeDraft:all');await tap(h,'close');assert.equal((await state(h)).history.length,0);
    await tap(h,'completeDraft:all');await tap(h,'confirmed');await txt(h,'#agendaPast','未计时');
    const first=await state(h);assert.equal(first.round,2);assert.equal(first.plan.length,1);
    assert.ok(first.players.every(p=>p.ms===0));assert.equal(first.players.filter(p=>p.games===1).length,4);
    await tap(h,'undoFinish:1');await count(h,'.fixture.future',1);assert.equal((await state(h)).history.length,0);
    await tap(h,'startAll');await tap(h,'score:0');await score(h,21,19);await tap(h,'saveScore:0');
    const bench=(await h.locator('#agendaNext .fixtureBench').innerText()).replace(/^轮休\s*/,'');
    assert.equal(bench.split('、').length,2);
    await tap(h,'exportMenu');
    const download=h.waitForEvent('download');await tap(h,'csv:games');
    const csv=fs.readFileSync(await (await download).path(),'utf8').trim();
    assert.ok(csv.endsWith(',"'+bench+'"'),'比赛中导出的下一轮轮休名单与赛程一致');
    await tap(h,'finishNow:0:1');await txt(h,'.fixture.done','21 : 19');
    await tap(h,'startAll');await tap(h,'finishNow:0:2');await txt(h,'.seriesDone','全部完赛');
    await txt(h,'.agendaBar','未完赛 0');await count(h,'.fixture.done',2);
    await tap(h,'undoFinish:2');await count(h,'.seriesDone',0);await tap(h,'finishNow:0:2');
    await h.reload();await tap(h,'nav:schedule');await tap(h,'scheduleView:all');
    await txt(h,'.seriesDone','全部完赛');await count(h,'.fixture.done',2);
    await tap(h,'agendaJump:past');await tap(h,'agendaJump:now');
    console.log('PASS 补记无计时、取消和撤销、标记完赛保留比分、预排结束与刷新恢复');
    await prepare(h,fixture(12,2,'free','d'));
    await host(h,g);await tap(h,'nav:schedule');await tap(h,'scheduleView:all');await tap(g,'scheduleView:all');
    await absent(g,'roomPlan');
    await tap(g,'roomStart:1');await visible(g,'roomFinish:1');
    await tap(g,'roomStart:2');await visible(g,'roomFinish:2');
    const inGame=await state(h);assert.equal(R.live(inGame).length,2);
    await tap(g,'roomSettings');assert.equal(await g.isDisabled('#flow'),true);
    await g.selectOption('#cm1','s');await tap(g,'roomSaveSettings');await txt(g,'#formError','还在比赛');await tap(g,'close');
    await tap(g,'roomFinish:1');await visible(g,'roomStart:1');await visible(h,'start:0');
    const ongoing=await state(h);assert.deepEqual(ongoing.running[1],inGame.running[1]);
    await tap(h,'start:0');await visible(g,'roomFinish:3');assert.equal(R.occupied(await state(h)).size,8);
    await tap(h,'finishNow:1:2');await tap(h,'finishNow:0:3');
    await count(g,'.playedBox .done',3);
    await tap(g,'roomSettings');await g.selectOption('#numCourts','3');await g.selectOption('#cm2','s');
    await g.selectOption('#flow','sync');await tap(g,'roomSaveSettings');await closed(g);
    await visible(g,'roomPlan');const cfg=(await state(h)).cfg;
    assert.equal(cfg.courts.length,3);assert.equal(cfg.courts[2].mode,'s');assert.equal(cfg.mode,'sync');
    console.log('PASS 各场独立轮换、进行中限制、其余场地保持计时、球友变更场数和单双打');
    await tap(h,'nav:live');await tap(h,'roomHost');await tap(h,'roomStop');await tap(h,'confirmed');await txt(g,'#guestStatus','共享已结束');
    const large=fixture(20,6,'sync','s');
    let at=Date.now()-16*15*R.MIN;
    for(let j=0;j<16;j++){
      const games=R.draw(large,at);
      assert.equal(R.begin(large,games,at),'');at+=15*R.MIN;
      for(const m of games)R.finish(large,m.c,at,[21,j]);
    }
    const plan=R.forecast(large,30);assert.equal(plan.error,'');large.plan=plan.out;
    assert.equal(large.plan.flatMap(i=>i.games).length,180);
    await prepare(h,large);await host(h,g);await tap(h,'nav:schedule');await tap(h,'scheduleView:all');
    await tap(g,'scheduleView:all');
    await count(g,'.fixture.future',174);await count(g,'.playedBox .done',96);await count(h,'.playedBox .done',96);
    assert.equal(await h.locator('.fixture').count(),276);
    await tap(g,'roomPast:1');await score(g,18,21);await tap(g,'roomSaveScore');await closed(g);
    await txt(h,'.playedBox','18 : 21');await count(g,'.playedBox .done',96);
    assert.deepEqual((await state(h)).history[0].score,[18,21]);
    await widths(g,'球友长昵称');await widths(h,'全赛程');
    await tap(g,'roomSettings');await widths(g,'设置弹窗');await tap(g,'close');
    await tap(h,'nav:live');await tap(h,'roomHost');await widths(h,'授权弹窗');
    await tap(h,'roomStop');await tap(h,'confirmed');
    await txt(g,'#guestStatus','共享已结束');
    console.log('PASS 20人6场、180场预排、96场历史自动加载和跨页补分、32项布局检查');
    assert.deepEqual(errors,[]);
  }catch(e){
    for(const [k,p] of [['host',h],['guest',g]]){
      await p.screenshot({path:output+'/agenda-fail-'+k+'.png'});
      console.log(k,(await p.locator('#formError,#toast,#guestStatus,#hostSignal,#banner').allInnerTexts()).join(' / ').slice(-200));
    }
    console.log(errors);throw e;
  }finally{await browser.close()}
}
run().catch(e=>{console.error(String(e.stack||e).replace(/#room=[A-Z2-9]+/g,'#room=[removed]'));process.exitCode=1});
