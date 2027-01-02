'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const {wire,init,tap,txt,visible,absent,closed,count,score,errors,url}=require('./collaboration-test.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const key='yuqiu.rotate.v1.6.3-beta',db='brt.rooms.v1.6.3-beta',hour=3600000,day=24*hour;
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).current,key);
const state=p=>p.evaluate(n=>new Promise(resolve=>{
  const req=indexedDB.open(n);
  req.onsuccess=()=>{
    const db=req.result,all=db.transaction('host').objectStore('host').getAll();
    all.onsuccess=()=>{db.close();resolve(all.result.map(r=>({
      activity:r.activity,stored:!r.owner.privateKey.extractable&&r.owner.privateKey.type==='private',
      mode:r.mode,until:r.until,keepUntil:r.keepUntil,permission:r.permission,paused:r.paused,remember:r.remember
    })))}
  }
}),db);
const tick=async(p,at)=>{
  await p.evaluate(t=>{window.nowTime=t;Date.now=()=>window.nowTime;document.dispatchEvent(new Event('visibilitychange'))},at)
};
const invite=p=>p.inputValue('#inviteURL');
const fragment=u=>u.slice(u.indexOf('#'));
const sameInvite=async(p,original)=>assert.ok(await invite(p)===original,'invitation changed');
const stop=async h=>{await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await closed(h)};
const sync=p=>txt(p,'#guestStatus','已连接');
const active=async p=>{await txt(p,'#hostSignal','房间已连接');assert.ok(!(await p.innerText('#modal')).includes('仅本次窗口'))};
const open=async(h,mode='host',n=6)=>{
  await h.goto(url);
  if(n){await h.fill('#homeNames',Array.from({length:n},(_,i)=>'选手'+(i+1)+' 男').join('\n'));await tap(h,'fromHome')}
  await tap(h,'roomHost');await h.check('input[name=signupMode][value='+mode+']');await tap(h,'roomCreate');await active(h)
};
const reopen=async(h,original)=>{
  await tap(h,'roomHost');await visible(h,'roomResume');await sameInvite(h,original);
  await tap(h,'roomResume');await active(h);await sameInvite(h,original)
};
async function another(h,base=url){
  const p=await h.context().newPage();
  p.setDefaultTimeout(9000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(base);return p
}
async function lifetime(browser){
  let h=await init(browser,390);
  await open(h);
  const first=await invite(h),id=(await read(h)).id;
  let [r]=await state(h);
  assert.ok(r.stored);assert.equal(r.activity,id);assert.ok(Math.abs(r.keepUntil-r.until-156*hour)<1000);
  assert.ok(await h.evaluate(([k,code])=>![localStorage.getItem(k),JSON.stringify(sessionStorage)].some(t=>t.includes(code)||t.includes('privateKey')),[key,fragment(first).slice(11)]));
  await tap(h,'roomGrant:play');await active(h);
  await tap(h,'close');await h.reload();await txt(h,'#roomLaunchLabel','协作已开');await tap(h,'roomHost');await active(h);
  await sameInvite(h,first);assert.equal((await state(h))[0].keepUntil,r.keepUntil);
  let replacement=await h.context().newPage();replacement.setDefaultTimeout(8000);
  await h.close();h=replacement;await h.goto(url);await reopen(h,first);
  assert.equal((await state(h))[0].permission,'view');
  await tap(h,'roomGrant:manage');await h.check('#roomRemember');assert.equal((await state(h))[0].remember,true);
  replacement=await h.context().newPage();await h.close();h=replacement;h.setDefaultTimeout(8000);
  await h.goto(url+fragment(first));await visible(h,'roomResume');await tap(h,'roomResume');await active(h);await sameInvite(h,first);
  assert.equal((await state(h))[0].permission,'manage');
  await tap(h,'roomPause');await h.reload();await txt(h,'#roomLaunchLabel','恢复原房间');
  await tap(h,'library');await tap(h,'roomBack:'+id);await h.selectOption('#roomHours','24');await tap(h,'roomResume');await active(h);
  [r]=await state(h);assert.equal(r.permission,'view');assert.ok(Math.abs(r.until-Date.now()-day)<5000);
  console.log('PASS 关页、原群链接回到主持页、短刷新保留授权、重开默认只读、记住授权、主动暂停清权、24 小时续开');
  await tick(h,r.until-29*60000);await txt(h,'#formError','30 分钟');
  await tick(h,r.until);await txt(h,'#roomLaunchLabel','恢复原房间');
  const paused=(await state(h))[0];assert.ok(paused.paused);assert.equal(paused.keepUntil,r.keepUntil);
  await tick(h,r.keepUntil-day);await txt(h,'#toast','原邀请将于');
  await tick(h,r.keepUntil-1);assert.equal((await state(h)).length,1);
  await tick(h,r.keepUntil);assert.equal((await state(h)).length,0);
  assert.equal((await read(h)).id,id);
  await tap(h,'roomHost');await visible(h,'roomCreate');await tap(h,'roomCreate');await active(h);
  assert.ok(await invite(h)!==first);await stop(h);assert.equal((await state(h)).length,0);
  console.log('PASS 即将到期提醒、共享到期仅暂停、7 天边界清理绑定不删活动、重新建房更换邀请');
  await h.context().close()
}
async function leader(browser){
  const h=await init(browser,1024);await open(h,'open');
  const first=await invite(h);await tap(h,'close');
  const b=await another(h);await txt(b,'#modal','接管主持');await tap(b,'confirmed');await txt(b,'#roomLaunchLabel','邀请球友');
  await txt(h,'#banner','停止写入');await tap(b,'roomHost');await active(b);await sameInvite(b,first);
  await tap(b,'close');await tap(b,'rename');await b.fill('#title2','接管后的进度');await tap(b,'saveTitle');
  await tap(h,'startAll');assert.equal(Object.keys((await read(b)).running).length,0);
  await tap(b,'roomHost');await tap(b,'roomMore');await tap(b,'roomReset');await txt(b,'#modal','原群链接将失效');
  await tap(b,'confirmed');await active(b);
  await b.waitForFunction(v=>document.querySelector('#inviteURL')?.value!==v,first);
  const second=await invite(b);assert.ok(second!==first);
  await tap(b,'roomMore');await tap(b,'roomMode');await tap(b,'confirmed');await active(b);
  assert.ok(await invite(b)!==second);assert.equal((await state(b))[0].mode,'host');
  assert.equal((await read(b)).title,'接管后的进度');
  await stop(b);assert.equal((await state(b)).length,0);
  console.log('PASS 两主持页接管、旧页停写、重置与换模式换码、活动数据不变、永久解散');
  await b.context().close()
}
async function archive(browser){
  const h=await init(browser,390);await open(h);
  const first=await invite(h),firstId=(await read(h)).id;
  await tap(h,'close');await tap(h,'startAll');await tap(h,'endAll');await tap(h,'finishScore:0');
  await tap(h,'liveMore');await tap(h,'endActivity');await tap(h,'confirmed');
  await visible(h,'resumeActivity');const ended=(await read(h)).endedAt;
  assert.equal((await state(h))[0].keepUntil,ended+day);
  await tap(h,'roomHost');await tap(h,'roomPause');await reopen(h,first);assert.equal((await state(h))[0].keepUntil,ended+day);
  await tap(h,'close');await tap(h,'resumeActivity');await tap(h,'confirmed');await visible(h,'startAll');
  assert.ok((await state(h))[0].keepUntil>ended+6*day);
  await tap(h,'liveMore');await tap(h,'endActivity');await tap(h,'confirmed');await tap(h,'reuseActivity');await tap(h,'confirmed');
  assert.notEqual((await read(h)).id,firstId);assert.equal((await read(h)).history.length,0);
  await tap(h,'roomHost');await tap(h,'roomCreate');await active(h);assert.ok(first!==await invite(h));assert.equal((await state(h)).length,2);
  await tap(h,'close');await tap(h,'library');await tap(h,'delArchive:0');await txt(h,'#modal','邀请也将失效');await tap(h,'confirmed');await txt(h,'#modal','历史活动 · 0');
  assert.equal((await state(h)).length,1);assert.equal((await state(h))[0].activity,(await read(h)).id);
  await tap(h,'delCurrent');await tap(h,'confirmed');await visible(h,'fromHome');assert.equal((await state(h)).length,0);
  console.log('PASS 结束后只读保留 24 小时，恢复按 7 天，沿用名单新房隔离，删除只影响选中活动');
  await h.context().close()
}
async function expiry(browser){
  const h=await init(browser,1024),a=await init(browser,390);
  await open(h,'open');
  const first=await invite(h);
  await a.goto(url+fragment(first));await sync(a);
  await tap(a,'person:1');await tap(a,'roomIdentify:1');await closed(a);
  await tap(a,'roomHost');await tap(a,'roomRecent');await tap(a,'close');
  const recent=async()=>a.evaluate(k=>JSON.parse(localStorage.getItem(k+'.recent')),db);
  const associated=async()=>a.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('brt.me.')));
  const until=(await recent()).until;assert(await associated());
  await tick(a,until-1);assert(await recent());await tick(a,until);
  assert.equal(await recent(),null);assert.equal(await associated(),false);
  await a.context().close();
  await tap(h,'close');await tap(h,'startAll');await tap(h,'endAll');await tap(h,'finishScore:0');
  await tap(h,'liveMore');await tap(h,'endActivity');await tap(h,'confirmed');
  const end=(await read(h)).endedAt;assert.equal((await state(h))[0].keepUntil,end+day);
  await tick(h,end+day-1);assert.equal((await state(h)).length,1);
  await tick(h,end+day);assert.equal((await state(h)).length,0);assert.equal((await read(h)).history.length,1);
  assert.equal((await read(h)).endedAt,end);await h.context().close();
  console.log('PASS 最近加入和本人关联 24 小时清理，结算满 24 小时只移除邀请')
}
async function fallback(browser){
  const h=await init(browser,360);
  await h.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw Error('disabled')}}));
  await h.goto(url);await tap(h,'roomHost');await txt(h,'#modal','仅本次窗口');await tap(h,'roomCreate');await txt(h,'#hostSignal','房间已连接');
  await txt(h,'#modal','仅本次窗口');await stop(h);await h.context().close();
  console.log('PASS 不支持持久存储时明示限制，当前窗口仍可开房')
}
async function copies(browser){
  const h=await init(browser,1100);
  await open(h,'open');
  const original=await invite(h),first=await read(h);
  await tap(h,'close');await tap(h,'nav:stats');await tap(h,'exportMenu');
  const pending=h.waitForEvent('download');await tap(h,'backup');
  const file=fs.readFileSync(await (await pending).path());
  assert(!file.toString().includes(fragment(original).split('-').slice(1).join('-')));
  assert(!/privateKey|inviteURL|keepUntil|remembered|#room=|receipts|B63B-/.test(file.toString()));
  const load=async page=>{
    const picker=page.waitForEvent('filechooser');await tap(page,'import');
    await (await picker).setFiles({name:'test.json',mimeType:'application/json',buffer:file});
    await tap(page,'confirmed');await visible(page,'startAll')
  };
  const other=await init(browser,360);await other.goto(url);await load(other);
  assert.notEqual((await read(other)).id,first.id);
  await tap(other,'roomHost');await visible(other,'roomCreate');await absent(other,'roomResume');
  assert.equal((await state(other)).length,0);await other.context().close();
  await tap(h,'home');await load(h);
  const second=await read(h);assert.equal(first.title,second.title);assert.notEqual(first.id,second.id);
  await tap(h,'roomHost');await tap(h,'roomCreate');await active(h);
  const fresh=await invite(h);assert(fresh!==original);assert.equal((await state(h)).length,2);
  assert((await state(h)).find(q=>q.activity===first.id).paused);
  await tap(h,'close');await tap(h,'library');await tap(h,'roomBack:'+first.id);
  await tap(h,'roomResume');await active(h);await sameInvite(h,original);
  assert.equal((await read(h)).id,first.id);
  const saved=await state(h);assert(saved.find(q=>q.activity===second.id).paused);
  await stop(h);await h.context().close();
  console.log('PASS 同名活动切换暂停并各自保留原码，换设备导入只有活动副本，备份不含邀请或主持身份')
}
async function fullDisk(browser){
  const h=await init(browser,1100),a=await init(browser,390);
  await open(h);
  const original=await invite(h);
  await a.goto(url+fragment(original));await txt(a,'.roomBadge','只读');await tap(h,'roomGrant:play');await txt(a,'.roomBadge','比赛管理');
  await tap(h,'close');await tap(h,'startAll');await visible(a,'roomScore:1');
  const before=(await read(h)).running[0].score;
  await h.evaluate(k=>{
    const store=Storage.prototype.setItem;
    window.enableStore=()=>Storage.prototype.setItem=store;
    Storage.prototype.setItem=function(name,v){
      if(name===k)throw new DOMException('full','QuotaExceededError');
      return store.call(this,name,v)
    }
  },key);
  await tap(a,'roomScore:1');await score(a,18,13);await tap(a,'roomSaveScore');await txt(a,'#formError','保存');
  assert.deepEqual((await read(h)).running[0].score,before);await tap(a,'close');
  await tap(h,'score:0');await score(h,21,16);await tap(h,'finishScore:0');await txt(h,'#formError','保存');
  assert.equal((await read(h)).history.length,0);await tap(h,'close');
  await h.evaluate(()=>window.enableStore());await tap(a,'roomScore:1');
  assert.equal(await a.inputValue('#score0'),'');
  await score(a,21,18);await tap(a,'roomFinishScore');await closed(a);
  await visible(h,'startAll');const after=await read(h);
  assert.equal(after.history.length,1);assert.deepEqual(after.history[0].score,[21,18]);
  await tap(h,'roomHost');await sameInvite(h,original);await stop(h);
  await Promise.all([h,a].map(p=>p.context().close()));
  console.log('PASS 房主保存失败回滚，拒绝手机及主持页提交，恢复存储后只结算一次')
}
async function restart(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'brt-life-'));
  const boot=async at=>{
    const c=await chromium.launchPersistentContext(dir,{channel:'msedge',headless:true});
    await c.routeWebSocket(/^wss:/,wire);
    const h=c.pages()[0];h.setDefaultTimeout(8000);
    if(at)await h.addInitScript(t=>{Date.now=()=>t},at);
    await h.goto(url);return h
  };
  let h=await boot();
  try{
    await tap(h,'roomHost');await tap(h,'roomCreate');await active(h);
    const first=await invite(h);const [r]=await state(h);
    await h.close();await h.context().close();h=await boot();await reopen(h,first);
    const until=(await state(h))[0].keepUntil;
    await h.close();await h.context().close();h=await boot(until+10);
    await visible(h,'roomHost');assert.equal((await state(h)).length,0);assert.equal((await read(h)).id,r.activity);
    console.log('PASS 完整关闭浏览器、重启恢复和关机期间过期的启动清理')
  }finally{
    await h.context().close();
    if(path.dirname(dir)===os.tmpdir()&&path.basename(dir).startsWith('brt-life-'))fs.rmSync(dir,{recursive:true,force:true,maxRetries:4})
  }
}
async function main(){
  const browser=await chromium.launch({channel:'msedge',headless:true});
  let failures=0;
  try{
    for(const f of [lifetime,leader,archive,expiry,fallback,copies,fullDisk,restart]){
      if(process.argv[2]&&process.argv[2]!==f.name)continue;
      try{await f(browser)}catch(e){failures++;console.error(f.name,String(e.stack||e).replace(/#room=[A-Z0-9-]+/g,'#redacted'))}
    }
    assert.deepEqual(errors,[]);assert.equal(failures,0)
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
