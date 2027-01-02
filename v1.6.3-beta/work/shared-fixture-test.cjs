'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
const {init,tap,txt,visible,absent,closed,count,score,capture,errors,output,url}=require('./collaboration-test.cjs');
const k='yuqiu.rotate.v1.6.3-beta',read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).current,k);
const online=p=>txt(p,'#guestStatus','已连接');
const real=process.argv.includes('--public');
const grant=(h,r)=>tap(h,'roomGrant:'+r);
const link=async h=>{const v=await h.inputValue('#inviteURL');return url+v.slice(v.indexOf('#'))};
async function prepare(h,mode,n=mode==='host'?6:4,courts=1){
  await h.goto(url);await tap(h,'new');await h.selectOption('#newCount',String(n));await h.selectOption('#newCourts',String(courts));await h.selectOption('#newMode','d');
  await h.selectOption('#newFlow','flex');
  await h.fill('#raw',Array.from({length:n},(_,i)=>'队员'+(i+1)+' 男 3').join('\n'));
  await tap(h,'batchSave:new');await tap(h,'roomHost');
  await h.check('[name=signupMode][value='+mode+']');await tap(h,'roomCreate');await txt(h,'#hostSignal','房间已连接');
  return link(h)
}
async function organized(browser){
  const [h,a,b]=await Promise.all([1024,390,320].map(w=>init(browser,w)));
  const original=await prepare(h,'host');
  await Promise.all([a.goto(original),b.goto(original)]);
  await txt(a,'.roomBadge','只读');await txt(b,'.roomBadge','只读');
  await grant(h,'manage');await visible(a,'roomPlan');await tap(a,'roomPlan');await a.selectOption('#roomRounds','12');
  await tap(a,'roomGenerate');await closed(a);await tap(b,'scheduleView:all');
  await count(a,'.fixture.future',12);await count(b,'.fixture.future',12);
  const s=await read(h),first=s.plan[0].games[0].fid,ninth=s.plan[8].games[0].fid;
  await grant(h,'score');await txt(a,'.roomBadge','仅记比分');await absent(a,'roomFxStart:'+first);
  await grant(h,'play');await txt(b,'.roomBadge','比赛管理');
  for(const p of [a,b]){
    await visible(p,'roomFxStart:'+ninth);await absent(p,'roomFxRepair');
    await tap(p,'roomFxStart:'+ninth);await visible(p,'roomFxCommit')
  }
  await Promise.all([tap(a,'roomFxCommit'),tap(b,'roomFxCommit')]);
  await visible(a,'roomScore:1');await visible(b,'roomScore:1');
  const next=await read(h);assert.equal(next.running[0].rnd,9);assert.equal(next.serial,2);
  assert.equal(next.plan.length,11);assert.ok(next.plan.slice(0,8).every(r=>r.games[0].deferred));
  let late=0;
  for(const p of [a,b])if(await p.locator('dialog[open]').count()){
    await txt(p,'#formError','更新');await tap(p,'close');late++
  }
  assert.equal(late,1);
  await tap(a,'roomScore:1');await score(a,21,15);await tap(a,'roomFinishScore');await closed(a);
  await visible(b,'roomPast:1');await tap(b,'roomFxRecord:'+first);await b.fill('#manualMin','11');await score(b,21,19);await tap(b,'roomFxCommit');await closed(b);
  await visible(a,'roomPast:2');assert.deepEqual((await read(h)).history.map(g=>g.rnd),[9,1]);
  await grant(h,'score');await txt(a,'.roomBadge','仅记比分');await tap(a,'roomPast:2');await a.fill('#manualMin','12');await tap(a,'roomSaveScore');await closed(a);
  assert.equal((await read(h)).history[1].manualMs,720000);
  await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await txt(a,'#guestStatus','已失效');await txt(b,'#guestStatus','已失效');
  assert.equal(await a.locator('.fixture').count(),0);assert.equal(await b.locator('.fixture').count(),0);
  console.log('PASS 主办方分级授权，球友预排、两人同时点第 9 轮只有一次开赛、补记第 1 轮和改时长、解散端清理');
  await Promise.all([h,a,b].map(p=>p.context().close()))
}
async function partial(browser){
  const R=require('./engine'),[h,a]=await Promise.all([1100,390].map(w=>init(browser,w)));
  const original=await prepare(h,'host',16,2);
  await a.goto(original);await txt(a,'.roomBadge','只读');await grant(h,'manage');await visible(a,'roomPlan');
  await tap(a,'roomPlan');await a.selectOption('#roomRounds','12');await tap(a,'roomGenerate');await closed(a);
  await count(a,'.fixture.future',24);
  const s=await read(h),fp=s.plan[0].games[0];
  await tap(a,'roomFxStart:'+fp.fid);await tap(a,'roomFxCommit');await closed(a);
  const active=await read(h),row=active.plan.slice(1).find(r=>!R.validate(active,[r.games[1]]));
  assert.ok(row);await tap(a,'roomFxWave:'+row.round);assert.match(await a.innerText('#modal'),/只开始可用场地/);
  await tap(a,'roomFxCommit');await closed(a);
  const next=await read(h);assert.equal(R.live(next).length,2);assert.equal(R.occupied(next).size,8);
  assert.equal(next.running[0].fid,fp.fid);assert.equal(next.running[1].fid,row.games[1].fid);
  assert.equal(next.plan.flatMap(r=>r.games).length,22);
  assert.ok(next.plan.some(r=>r.round===row.round&&r.games.length===1&&r.games[0].fid===row.games[0].fid));
  await tap(a,'roomScore:2');await score(a,21,16);await tap(a,'roomFinishScore');await closed(a);
  assert.equal((await read(h)).running[0].fid,fp.fid);
  await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await closed(h);
  await Promise.all([h,a].map(p=>p.context().close()));
  console.log('PASS 远程跨轮开第二片场地，保留冲突对阵，独立完赛不影响第一片')
}
async function friends(browser){
  let [h,a,b]=await Promise.all([1220,390,360].map(w=>init(browser,w)));
  const original=await prepare(h,'open'),qr=await h.locator('.roomQR').innerHTML();
  await Promise.all([a.goto(original),b.goto(original)]);await online(a);await online(b);
  for(const [p,name] of [[a,'测试甲'],[b,'测试乙']]){
    await tap(p,'roomSignup');await p.fill('#pname',name);await p.selectOption('#psex','M');await tap(p,'roomSignupSave');await closed(p)
  }
  await txt(a,'.signupBar','已报名 6');await txt(b,'.signupBar','已报名 6');
  await tap(a,'roomHost');await tap(a,'roomRecent');await txt(a,'#modal','移除最近加入');await tap(a,'close');
  await tap(a,'nav:players');await tap(a,'exportMenu');await visible(a,'csv:stats');await tap(a,'close');
  await tap(a,'nav:schedule');await absent(a,'clear');await absent(a,'endActivity');
  await a.selectOption('#planN','10');await tap(a,'generate');await count(a,'.fixture',10);
  await absent(a,'clear');await absent(a,'endActivity');await visible(a,'exportMenu');
  const ninth=(await read(h)).plan[8].games[0].fid;
  await tap(a,'fxPlay:'+ninth);await tap(a,'confirmed');await visible(b,'score:0');await tap(b,'score:0');
  await score(b,15,10);await tap(b,'saveScore:0');await closed(b);
  await txt(a,'#main','15 : 10');
  const ctx=h.context();await h.close();
  await b.reload();await txt(b,'#guestStatus','等待房主');
  if(real)await a.waitForFunction(()=>document.querySelector('#banner').textContent.includes('同步已暂停'),null,{timeout:52000});
  else{await a.context().setOffline(true);await txt(a,'#banner','同步已暂停');await a.context().setOffline(false)}
  await txt(a,'#main','15 : 10');await absent(b,'roomSignup');
  h=await ctx.newPage();h.setDefaultTimeout(real?62000:8500);await h.goto(url);
  await txt(h,'#roomLaunchLabel','恢复原房间');await tap(h,'roomHost');await tap(h,'roomResume');await txt(h,'#hostSignal','房间已连接');
  assert.ok(await link(h)===original);assert.ok((await h.locator('.roomQR').innerHTML())===qr);
  await tap(a,'roomRefresh');await tap(b,'roomRefresh');await online(a);await online(b);
  await visible(b,'score:0');await tap(b,'score:0');await score(b,21,16);await tap(b,'finishScore:0');await closed(b);
  await visible(a,'hscore:1');const after=await read(h);
  assert.equal(after.history.length,1);assert.equal(after.history[0].fid,ninth);assert.deepEqual(after.history[0].score,[21,16]);assert.equal(after.players.length,6);
  await tap(a,'roomLeave');await tap(a,'roomJoin');await tap(a,'roomLast');await online(a);await txt(a,'.signupBar','已报名 6');
  await tap(h,'roomMore');await tap(h,'roomReset');await tap(h,'confirmed');await txt(a,'#guestStatus','已失效');await txt(b,'#guestStatus','已失效');
  assert.equal(await a.evaluate(()=>localStorage.getItem('brt.rooms.v1.6.3-beta.recent')),null);
  await txt(h,'#hostSignal','房间已连接');assert.ok(await link(h)!==original);
  await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await closed(h);
  console.log('PASS 电脑与两独立手机视口共管、报名、跳打、关页离线留屏/新进等待、原码原二维码重连、比分和本人身份、最近加入与换码清理');
  await Promise.all([h,a,b].map(p=>p.context().close()))
}
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({channel:'msedge',headless:true});
  try{
    for(const test of [organized,partial,friends])if(!process.argv.includes('--only')||process.argv.includes(test.name))await test(browser);
    assert.deepEqual(errors,[])
  }catch(e){
    console.error('Page errors',errors);
    for(const [i,c] of browser.contexts().entries())for(const p of c.pages())if(!p.isClosed()){
      console.error('page',i,await p.evaluate(()=>[...document.querySelectorAll('#formError,#modalTitle,#guestStatus,#toast,#banner')].map(q=>q.textContent.slice(0,70))).catch(()=>[]))
    }
    throw e
  }finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack||e).replace(/#room=[A-Z0-9-]+/g,'#redacted'));process.exitCode=1})
