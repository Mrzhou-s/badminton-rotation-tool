'use strict';
const chooseMode=require('./choose-mode.cjs');
// Real browsers and synthetic participants. The default transport stays inside
// the test runner. Pass --public to exercise the app's public relays as well.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const url=process.argv.find(s=>s.startsWith('https://'))||pathToFileURL(path.resolve('../BRT-v1.6.3-beta.html')).href;
const real=process.argv.includes('--public');
const output='output/playwright/'+(real?'public':'relay');
const errors=[],peers=new Map();
const device=(width=390)=>({viewport:{width,height:844},locale:'zh-CN',isMobile:true,hasTouch:true,deviceScaleFactor:1.5});
const by=(p,a)=>p.locator('[data-act="'+a+'"]:visible').first();
const tap=(p,a)=>by(p,a).click();
const txt=(p,css,value)=>p.waitForFunction(([q,v])=>[...document.querySelectorAll(q)].some(el=>el.innerText.includes(v)),[css,value]);
const visible=(p,a)=>by(p,a).waitFor();
const absent=async(p,a)=>assert.equal(await by(p,a).count(),0,a);
const closed=p=>p.locator('dialog[open]').waitFor({state:'detached'});
const count=(p,q,n)=>p.waitForFunction(([q,n])=>document.querySelectorAll(q).length===n,[q,n]);
const score=async(p,a,b)=>{await p.fill('#score0',String(a));await p.fill('#score1',String(b))};
const capture=async(p,file,fullPage=false)=>{
  await p.screenshot({path:output+'/'+file+'.png',fullPage,animations:'disabled'});
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),file+' width');
};
const links=new WeakMap();
function wire(ws,link={}){
  links.set(ws,link);
  const id=ws.url();
  if(!peers.has(id))peers.set(id,new Set());
  const group=peers.get(id);group.add(ws);
  ws.onClose(()=>group.delete(ws));
  ws.onMessage(m=>{
    if(link.blockSend){link.skipped++;return}
    if(id.includes('itty.ws'))m=JSON.stringify({message:JSON.parse(m)});
    for(const peer of group)if(peer!==ws&&!links.get(peer).blockReceive)peer.send(m);
  });
}
const init=async(browser,width,link)=>{
  const c=await browser.newContext(device(width));
  if(!real)await c.routeWebSocket(/^wss:/,ws=>wire(ws,link));
  const p=await c.newPage();
  p.setDefaultTimeout(real?65000:6500);
  p.setDefaultNavigationTimeout(50000);
  p.on('pageerror',e=>errors.push(e.message));
  return p;
};
async function main(){
  fs.mkdirSync(output,{recursive:true});
  const browser=await chromium.launch({channel:'msedge',headless:true});
  const [h,a,b]=await Promise.all([390,390,320].map(width=>init(browser,width)));
  const state=()=>h.evaluate(()=>JSON.parse(localStorage.getItem('yuqiu.rotate.v1.6.3-beta')).current);
  const checkBoth=(q,value)=>Promise.all([a,b].map(p=>txt(p,q,value)));
  try{
    await h.goto(url);
    await tap(h,'new');
    await h.fill('#newTitle','周五夜场 · 双打轮转');
    await h.selectOption('#newCount','12');
    await h.selectOption('#newCourts','2');
    await h.selectOption('#newMode','d');
    await h.fill('#raw','阿林、小雨、周宁、夏禾、晓风、阿杰、莫凡、小鱼、林溪、阿远、杨帆、陈可'.split('、').map((n,i)=>n+' 男 '+(2+i%4*.5)).join('\n'));
    await tap(h,'batchSave:new');
    await tap(h,'nav:schedule');
    await count(h,'#agendaNow .ready',2);
    await h.selectOption('#planN','5');await tap(h,'generate');
    await count(h,'.fixture.future',8);
    await tap(h,'lock:2');
    const locked=JSON.stringify((await state()).plan[2].games);
    assert.equal((await state()).plan[2].locked,true);
    assert.equal(await h.locator('#agendaNext').count(),1);
    await tap(h,'scheduleView:current');await count(h,'.fixture',2);
    await tap(h,'scheduleView:all');await count(h,'.fixture',10);
    await tap(h,'nav:live');await tap(h,'roomHost');await tap(h,'roomCreate');
    await txt(h,'#hostSignal','房间已连接');
    const invite=await h.inputValue('#inviteURL'),fragment=invite.slice(invite.indexOf('#'));
    await Promise.all([a.goto(url+fragment),b.goto(url+fragment)]);
    await checkBoth('.roomBadge','只读观赛');
    for(const p of [a,b]){
      await absent(p,'roomSettings');await absent(p,'roomStart:0');
      await tap(p,'scheduleView:all');await count(p,'.fixture.future',8);
      assert.equal(await p.locator('#agendaNext').count(),1);
    }
    console.log('PASS 只读默认权限、房主和球友两种视图、预排不重复');
    await h.locator('.permissionPanel').screenshot({path:output+'/permission-before.png'});
    await tap(h,'roomGrant:manage');
    await checkBoth('.roomBadge','共同管理');
    await h.locator('.permissionPanel').screenshot({path:output+'/permission.png'});
    await tap(a,'roomSettings');await tap(b,'roomSettings');
    await capture(a,'settings');
    await a.fill('#title','周五夜场 · 友谊赛');
    await a.locator('#moreRules>summary').click();await a.selectOption('#fair','time');await chooseMode(a,'skill');
    await chooseMode(a,'custom');
    await a.locator('[data-factor="0"]').press('ArrowRight');
    assert.equal(await a.locator('.factor output').first().textContent(),'6%');
    await a.locator('#restRules>summary').click();await a.fill('#est','12');
    await a.selectOption('#rest','clock');await a.fill('#mins','6');
    await tap(a,'roomSaveSettings');await txt(a,'.ruleImpact','5 轮、10 场');
    await txt(a,'.ruleImpact','2 场受保护');
    assert.equal((await state()).cfg.fair,'games');
    await tap(a,'roomSaveSettings');await closed(a);await txt(b,'.guestTitle','友谊赛');
    const saved=await state();
    assert.equal(saved.cfg.fair,'time');assert.equal(saved.cfg.pref,'custom');assert.deepEqual(saved.cfg.weights,[6,5,30,59]);assert.equal(saved.cfg.duration,12);
    assert.equal(saved.cfg.mins,6);assert.equal(saved.cfg.rest,'clock');
    await b.fill('#title','旧表单');await tap(b,'roomSaveSettings');await txt(b,'#formError','其他人修改');
    await tap(b,'close');
    assert.equal((await state()).title,'周五夜场 · 友谊赛');
    await tap(a,'roomPlan');await a.selectOption('#roomRounds','4');await tap(a,'roomGenerate');await closed(a);
    await count(a,'.fixture.future',6);await count(b,'.fixture.future',6);
    assert.equal(JSON.stringify((await state()).plan[2].games),locked);
    console.log('PASS 共同管理者看到锁定的两场，保存规则和重新预排之后原对阵不变');
    await tap(a,'roomSwap:1');
    const x=await a.inputValue('#roomTeam00'),y=await a.inputValue('#roomTeam10');
    await a.selectOption('#roomTeam00',y);await tap(a,'roomSaveTeams');await txt(a,'#formError','重复');
    await a.selectOption('#roomTeam10',x);await tap(a,'roomSaveTeams');await closed(a);
    assert.equal((await state()).plan[0].games[0].teams[0][0],+y);
    await txt(b,'.guestCourt .athlete',(await state()).players.find(p=>p.id===+y).name);
    await a.waitForFunction(n=>document.querySelector('.guestCourt .athlete').textContent===n,(await state()).players.find(p=>p.id===+y).name);
    console.log('PASS 一键授权、调整设置、拒绝过期表单、共同预排、调换球员及重复拦截');
    await tap(a,'roomStart:0');
    await checkBoth('.guestCourt .running',':');
    await tap(h,'roomGrant:score');await checkBoth('.roomBadge','仅记比分');
    for(const p of [a,b]){
      await absent(p,'roomFinish:1');await absent(p,'roomSettings');await absent(p,'roomPlan');
      await tap(p,'roomScore:1')
    }
    await tap(a,'winner:0');await tap(a,'roomSaveScore');await closed(a);await txt(b,'.net','A 胜');
    assert.deepEqual((await state()).running[0].score,{winner:0});
    await tap(a,'roomScore:1');await score(a,12,10);await score(b,11,10);
    await tap(a,'roomSaveScore');await closed(a);await txt(b,'.net','12 : 10');
    await tap(b,'roomSaveScore');await txt(b,'#formError','比分已被更新');await tap(b,'close');
    assert.deepEqual((await state()).running[0].score,[12,10]);
    await tap(a,'roomScore:1');await tap(b,'roomScore:2');await score(a,21,16);await score(b,18,19);
    await Promise.all([tap(a,'roomSaveScore'),tap(b,'roomSaveScore')]);await Promise.all([closed(a),closed(b)]);
    await checkBoth('.net','21 : 16');await checkBoth('.net','18 : 19');
    await capture(b,'score-only');
    console.log('PASS 仅记分权限、同场冲突拒绝覆盖、不同球场并发记分');
    await tap(h,'roomGrant:play');await checkBoth('.roomBadge','比赛管理');
    await absent(a,'roomSettings');
    await tap(a,'roomFinish:1');await visible(b,'roomUndo:1');
    assert.equal((await state()).round,1);assert.equal((await state()).history.length,1);
    await tap(b,'roomUndo:1');await visible(a,'roomFinish:1');
    assert.equal((await state()).history.length,0);
    await tap(a,'roomFinish:1');await visible(b,'roomUndo:1');
    await tap(b,'roomScore:2');await score(b,19,21);await tap(b,'roomFinishScore');
    await closed(b);await checkBoth('.guestTitle','第 2 轮');
    assert.equal((await state()).round,2);assert.equal((await state()).history.length,2);
    await tap(a,'roomPast:1');await tap(a,'winner:1');await tap(a,'roomSaveScore');await closed(a);
    // The write receipt and each browser's refreshed scoreboard arrive
    // separately. Wait until the editor also sees the latest score.
    await checkBoth('.playedBox','B 胜');
    assert.deepEqual((await state()).history[0].score,{winner:1});
    await tap(a,'roomPast:1');await score(a,21,17);await tap(a,'roomSaveScore');await closed(a);
    await txt(b,'.playedBox','21 : 17');
    await tap(h,'roomGrant:manage');await checkBoth('.roomBadge','共同管理');
    await tap(h,'close');await tap(h,'nav:schedule');await tap(h,'scheduleView:all');
    await count(h,'.fixture',8);await tap(h,'startAll');await checkBoth('.guestCourt .running',':');
    await tap(h,'score:0');await score(h,8,6);await tap(h,'saveScore:0');await checkBoth('.net','8 : 6');
    await tap(h,'finishNow:0:3');await count(h,'#agendaNow .done',1);await count(h,'#agendaNow .live',1);
    await checkBoth('.fixture.done','8 : 6');
    await h.locator('#toast.show').waitFor({state:'hidden'});
    await capture(h,'all');await capture(h,'full-schedule',true);
    await tap(h,'scheduleView:current');await count(h,'.fixture',2);await capture(h,'current');
    await tap(a,'scheduleView:current');await capture(a,'guest-current');
    await tap(b,'scheduleView:all');await capture(b,'guest-narrow');
    await tap(a,'roomScore:4');await score(a,15,12);await capture(a,'score-dialog');
    await tap(h,'nav:live');await tap(h,'roomHost');await tap(h,'roomGrant:view');
    await closed(a);await checkBoth('.roomBadge','只读观赛');await absent(a,'roomScore:4');
    assert.equal((await state()).running[1].score,null);
    console.log('PASS 同轮逐场完赛、撤销、历史改分、跨轮同步、打开的表单在收权时关闭');
    await tap(h,'roomGrant:manage');await visible(a,'roomSettings');await tap(h,'close');
    await h.reload();await txt(h,'#roomLaunchLabel','协作已开');
    await tap(a,'roomRefresh');await tap(b,'roomRefresh');
    await checkBoth('.roomBadge','共同管理');
    assert.deepEqual((await state()).history[2].score,[8,6]);
    assert.equal(await a.evaluate(()=>localStorage.length),0);
    assert.equal(await b.evaluate(()=>localStorage.length),0);
    await tap(h,'roomHost');await tap(h,'roomGrant:manage');await checkBoth('.roomBadge','共同管理');
    await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await checkBoth('#guestStatus','共享已结束');
    assert.deepEqual(errors,[]);
    console.log('PASS 刷新保留比赛、房间和有效授权、无球友本地写入、结束共享');
  }catch(e){
    for(const [i,p] of [h,a,b].entries()){
      await p.screenshot({path:output+'/fail'+i+'.png'});
      console.log(i,(await p.locator('#formError,#guestStatus,#toast,#hostSignal').allInnerTexts()).join(' | ').slice(-250));
    }
    console.log('Page errors:',errors);
    throw e;
  }finally{await browser.close()}
}
module.exports={wire,init,by,tap,txt,visible,absent,closed,count,score,capture,errors,output,url};
if(require.main===module)main().catch(e=>{console.error(String(e.stack||e).replace(/#room=[A-Z2-9-]+/g,'#room=[removed]'));process.exitCode=1});
