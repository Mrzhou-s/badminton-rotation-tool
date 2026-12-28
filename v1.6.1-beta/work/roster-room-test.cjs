'use strict';
// Exercise edge cases in real browser UIs. All names and scores are synthetic.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs'),R=require('./engine');
const {init,tap,txt,visible,absent,closed,count,score,capture,errors,output,url}=require('./collaboration-test.cjs');
const slot='yuqiu.rotate.v1.6.1-beta';
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).current,slot);
const sync=p=>txt(p,'#guestStatus','已连接');
const join=async(h,guests)=>{
  await h.check('[name=signupMode][value=open]');
  await tap(h,'roomCreate');await txt(h,'#hostSignal','房间已连接');
  const fragment=(await h.inputValue('#inviteURL')).split('#')[1];
  for(const p of guests) {
    await p.goto(url+'#'+fragment);
    await sync(p);
  }
};
async function stop(h,a){
  await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await txt(a,'#guestStatus','已结束');
}
async function large(h,a,b){
  const cfg=R.defaults();cfg.courts=Array.from({length:6},()=>R.court('d'));
  let at=Date.now()-16*15*R.MIN;
  cfg.pref='even';const s=R.create('长赛程同步试用',cfg,at);
  for(let i=1;i<=40;i++)R.add(s,{name:'用于校验显示的长昵称球友'+i+'号',skill:2+i%5*.5},at);
  for(let j=0;j<16;j++){
    const games=R.draw(s,at);assert.equal(R.begin(s,games,at),'');at+=15*R.MIN;
    for(const m of games)R.finish(s,m.c,at,[21,j]);
  }
  s.plan=R.forecast(s,30).out;
  assert.equal(s.history.length,96);assert.equal(s.plan.flatMap(r=>r.games).length,180);
  const length=Buffer.byteLength(JSON.stringify(s));assert.ok(length>20480);
  await h.goto(url);await h.evaluate(([slot,current])=>localStorage.setItem(slot,JSON.stringify({current})),[slot,s]);
  await h.reload();await tap(h,'roomHost');
  assert.equal(await h.inputValue('input[name=signupMode]:checked'),'host');
  await join(h,[a,b]);await absent(a,'roomSignup');await txt(a,'.signupBar','已满员');
  await tap(a,'nav:players');await tap(a,'person:40');await tap(a,'roomIdentify:40');
  await a.evaluate(()=>scrollTo(0,0));await capture(a,'friends-full');
  await tap(a,'nav:schedule');await tap(a,'scheduleView:all');
  await count(a,'.fixture.future',174);await count(a,'.playedBox .done',96);
  await tap(b,'nav:schedule');await tap(b,'scheduleView:all');
  await tap(a,'hscore:1');await score(a,18,21);await tap(a,'histSave:1');await closed(a);
  await txt(b,'.playedBox','18 : 21');assert.deepEqual((await read(h)).history[0].score,[18,21]);
  await tap(b,'startAll');await count(a,'.fixture.live',6);
  await tap(a,'score:0');await tap(b,'score:1');await score(a,7,11);await score(b,8,13);
  await Promise.all([tap(a,'saveScore:0'),tap(b,'saveScore:1')]);await Promise.all([closed(a),closed(b)]);
  for(const p of [a,b]){
    await txt(p,'#agendaNow','7 : 11');await txt(p,'#agendaNow','8 : 13');
    await count(p,'.playedBox .done',96);await count(p,'.fixture',276);
  }
  await stop(h,a);
  console.log('PASS 40人6场、30轮预排、96场历史、两端分段同步、跨页补分和不同球场并发记分',length,'bytes');
}
async function registration(h,a,b){
  await h.goto(url);await tap(h,'choose:six');await tap(h,'roomHost');await join(h,[a,b]);
  await tap(a,'roomSignup');await a.fill('#pname','小禾');await tap(a,'roomSignupSave');
  await txt(a,'#formError','性别');await a.selectOption('#psex','F');
  await tap(b,'roomSignup');await b.fill('#pname','小禾');await b.selectOption('#psex','F');
  await Promise.all([tap(a,'roomSignupSave'),tap(b,'roomSignupSave')]);
  await txt(h,'#sharedCount','已报名 1 /');
  // The successful phone closes its own sheet after the host's reply.
  // Wait for both acknowledgements before touching the rejected sheet.
  await Promise.all([sync(a),sync(b)]);
  const rejected=(await a.locator('#modal[open]').count())?a:b;
  await txt(rejected,'#formError','重复');await closed(rejected===a?b:a);
  assert.equal((await read(h)).players.length,1);
  await tap(rejected,'close');
  await tap(h,'close');await tap(h,'batch');await h.fill('#raw',Array.from({length:38},(_,i)=>'小羽'+(i+1)+' 男').join('\n'));
  await tap(h,'batchSave:batch');await closed(h);await txt(a,'.signupBar','已报名 39');
  await txt(b,'.signupBar','已报名 39');
  for(const [i,p] of [a,b].entries()){
    await tap(p,'nav:players');await tap(p,'add');await p.fill('#pname','最后一位'+i);await p.selectOption('#psex','F');
  }
  await Promise.all([tap(a,'saveP:0'),tap(b,'saveP:0')]);
  await txt(h,'.signupBar','已报名 40');await txt(b,'.signupBar','已报名 40');
  await Promise.all([sync(a),sync(b),txt(a,'.signupBar','已报名 40')]);
  assert.equal((await read(h)).players.length,40);
  for(const p of [a,b]){
    if(await p.locator('#modal[open]').count())await tap(p,'close');
    await absent(p,'roomSignup');
  }
  await tap(a,'nav:live');await a.context().setOffline(true);
  await txt(a,'#guestStatus','重连');await tap(a,'roomRefresh');await txt(a,'#toast','请先连接网络');
  assert.ok(await a.locator('[data-act="startAll"]').isDisabled());await txt(a,'#banner','同步已暂停');
  assert.equal(Object.keys((await read(h)).running).length,0);
  await tap(b,'nav:live');await tap(b,'startAll');await visible(h,'score:0');
  await a.context().setOffline(false);await sync(a);await visible(a,'score:0');
  await tap(h,'roomHost');await stop(h,a);
  console.log('PASS 性别必填、多人争同名、并发最后一个名额、断网拒写与重新连接');
}
async function mixed(h){
  await h.goto(url);await tap(h,'choose:six');await h.fill('#homeNames','风、林、山、海、梅、兰');
  await tap(h,'roomHost');assert.equal(await h.inputValue('input[name=signupMode]:checked'),'host');
  await tap(h,'roomCreate');await visible(h,'genderContinue');
  await tap(h,'gender:4:F');await tap(h,'gender:5:F');await tap(h,'genderContinue');
  await txt(h,'#hostSignal','房间已连接');
  assert.equal((await read(h)).players.map(p=>p.sex).join(''),'MMMMFF');
  await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await closed(h);await visible(h,'startAll');
  console.log('PASS 混双昵称建房前补齐性别、保留所选玩法');
}
async function organizer(h,a){
  await h.goto(url);await tap(h,'roomHost');await h.check('[name=signupMode][value=host]');
  await tap(h,'roomCreate');await txt(h,'#hostSignal','房间已连接');
  await a.goto(url+'#'+(await h.inputValue('#inviteURL')).split('#')[1]);
  await txt(a,'.roomBadge','只读观赛');await txt(a,'#guestBoard','等候补人');
  await tap(h,'roomGrant:manage');await txt(a,'.roomBadge','共同管理');
  const invite=await h.inputValue('#inviteURL');
  await absent(h,'roomRefresh');
  await h.context().setOffline(true);await tap(h,'roomRefresh');await txt(h,'#hostSignal','请先连接网络');
  await h.context().setOffline(false);await txt(h,'#hostSignal','房间已连接');
  if(url.startsWith('file:')){
    // Some phones switch networks without firing the matching online event.
    await h.evaluate(()=>{
      Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
      window.dispatchEvent(new Event('offline'));
      delete navigator.onLine;
      document.querySelector('[data-act="roomRefresh"]').click();
    });
    await txt(h,'#hostSignal','房间已连接');
  }
  await absent(h,'roomRefresh');assert.equal(await h.inputValue('#inviteURL'),invite);
  for(const act of ['roomSignup','add','batch','nav:players','roomGrant:manage','roomStop'])await absent(a,act);
  await tap(h,'close');await tap(h,'batch');await h.fill('#raw','阿飞、阿南、夏雨、冬青');await tap(h,'batchSave:batch');
  await visible(a,'roomStart:0');await txt(a,'.roomBadge','共同管理');await txt(a,'#guestBoard','冬青');await absent(a,'roomSignup');
  await tap(h,'roomHost');await tap(h,'roomGrant:view');await txt(a,'.roomBadge','只读观赛');
  await absent(a,'roomStart:0');await stop(h,a);
  console.log('PASS 主办方建空房、全房授权仍由房主统一报名、重连保留邀请与权限、补齐开赛和撤权');
}
// Never send a load test to public relays.
async function crowd(browser){
  const h=await init(browser,390),guests=[];
  h.setDefaultTimeout(25000);
  await h.goto(url);await tap(h,'templates:home');await tap(h,'choose:full40');
  await tap(h,'roomHost');await join(h,[]);
  const invite=url+'#'+(await h.inputValue('#inviteURL')).split('#')[1];
  const names=Array.from({length:40},(_,i)=>'球友'+(i+1));
  for(let i=0;i<40;i+=5){
    await Promise.all(names.slice(i,i+5).map(async name=>{
      const p=await init(browser,360);guests.push(p);p.setDefaultTimeout(25000);
      await p.goto(invite);await sync(p);await tap(p,'roomSignup');await p.fill('#pname',name);
    }));
  }
  await Promise.all(guests.map(p=>tap(p,'roomSignupSave')));
  await txt(h,'#sharedCount','已报名 40');
  const roster=(await read(h)).players;
  assert.deepEqual(roster.map(p=>p.name).sort(),names.sort());
  assert.equal(new Set(roster.map(p=>p.id)).size,40);
  await Promise.all(guests.map(async p=>{
    await closed(p);await txt(p,'.signupBar','已报名 40');await txt(p,'.signupBar button','我的状态');
  }));
  await tap(guests[0],'nav:schedule');await guests[0].selectOption('#planN','30');await tap(guests[0],'generate');
  await count(guests[0],'.fixture.future',174);
  const plan=(await read(h)).plan;
  assert.equal(plan.length,30);
  assert.ok(plan.every(row=>new Set(row.games.flatMap(R.ids)).size===24));
  await tap(guests[39],'nav:schedule');await tap(guests[39],'scheduleView:all');
  await count(guests[39],'.fixture.future',174);await tap(guests[39],'startAll');
  await count(guests[0],'.fixture.live',6);
  await Promise.all(guests.slice(1,39).map(p=>count(p,'.card .timer.running',6)));
  await tap(guests[1],'score:5');await score(guests[1],21,15);await tap(guests[1],'saveScore:5');await closed(guests[1]);
  await txt(guests[39],'#agendaNow','21 : 15');
  assert.deepEqual((await read(h)).running[5].score,[21,15]);
  console.log('PASS 40 个独立终端全部收到六场开赛，球友生成 180 场、跨端开场和录分');
  await stop(h,guests[0]);
  console.log('PASS 本地模拟 40 个独立球友同时报名、无重名丢失、每端确认本人和满员');
}
async function main(){
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try{
    const cases={organizer,registration,large,mixed},only=process.argv.find(arg=>arg.startsWith('--only='))?.slice(7);
    if(only)assert.ok(Object.hasOwn(cases,only),'未知的房间测试');
    if(process.argv.includes('--crowd')){
      assert.ok(!process.argv.includes('--public')&&url.startsWith('file:'),'请仅用本地模拟中继测试并发');
      await crowd(browser);
    }else for(const test of only?[cases[only]]:Object.values(cases)){
      const pages=await Promise.all([390,320,390].slice(0,test.length).map(w=>init(browser,w)));
      try{await test(...pages)}
      catch(e){
        for(const [i,p] of pages.entries()){
          console.log(i,(await p.locator('#formError,#guestStatus,#toast,#hostSignal,.signupBar').allInnerTexts()).join(' | ').slice(-200));
          if(!await p.locator('#inviteURL').count())await p.screenshot({path:output+'/roster-fail'+i+'.png'});
        }
        console.log('Page errors',errors);throw e;
      }finally{for(const p of pages)await p.context().close()}
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}
main().catch(e=>{console.error(String(e.stack||e).replace(/#room=[A-Z2-9-]+/g,'#room=[removed]'));process.exitCode=1});
