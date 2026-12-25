'use strict';
// Isolated browser profiles with synthetic data only. Optional URL for Pages smoke tests.
const {chromium}=require('playwright-core'), assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs');
const R=require('./engine');
const file=x=>pathToFileURL(path.resolve(x)).href;
const url=process.argv[2]||file('../BRT-v1.4.html'),offline=url.startsWith('file:');
const old='yuqiu.rotate.v1.2',key=offline?'yuqiu.rotate.v1.4':old;
const out='output/library';
fs.mkdirSync(out,{recursive:true});
let b,p,ctx,tests=0;
const errors=[];
const mark=label=>{tests++;console.log('PASS',label)};
const act=a=>p.locator('#modal[open] [data-act="'+a+'"]:visible,body:not(:has(#modal[open])) [data-act="'+a+'"]:visible').first();
const tap=a=>act(a).click();
const absent=async a=>assert.equal(await act(a).count(),0,a);
const stored=async (k=key)=>p.evaluate(n=>JSON.parse(localStorage.getItem(n)),k);
const current=async()=>(await stored()).current;
const n=async x=>assert.equal(R.roster(await current()).length,x);
const edit=async id=>{await tap('edit:'+id);await tap('deleteP:'+id)};
const drop=async id=>{await edit(id);await tap('confirmed')};
const fill=(s,v)=>p.fill('#'+s,v);
const snap=async name=>p.screenshot({path:out+'/'+name+'.png',animations:'disabled',fullPage:false});
const reload=async()=>{await p.reload();assert.equal(await p.locator('#banner').innerText(),'')};
const addBatch=async text=>{await tap('batch');await fill('raw',text);await tap('batchSave:batch')};
const restore=async value=>{await tap('library');await tap('textImport');await fill('importText',value);await tap('loadText');await tap('confirmed')};
async function fresh(width=390,address=url){
  if(ctx)await ctx.close();
  ctx=await b.newContext({viewport:{width,height:820},locale:'zh-CN',isMobile:true,hasTouch:true,offline});
  p=await ctx.newPage();p.setDefaultTimeout(offline?5000:12000);
  p.setDefaultNavigationTimeout(offline?5000:45000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(address);
}
async function create(text='阿林、小雨、小周、阿杰',single=false){
  if(single)await tap('choose:four');
  await fill('homeNames',text);await tap('fromHome');
  await p.locator('.liveHeading').waitFor();
}
async function widthCheck(label){
  const original=p.viewportSize();
  for(const w of [320,360,390,430,768,1280]){
    await p.setViewportSize({width:w,height:820});
    const issues=await p.evaluate(()=>{
      const el=document.querySelectorAll('.dialogbody,.dialogfoot,.pageHead,.rosterPrompt,.archivedItem,.currentItem,.topbar,.hd,.person');
      return [document.documentElement,...el].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth])
    });
    assert.deepEqual(issues,[],label+' '+w+' '+JSON.stringify(issues))
  }
  await p.setViewportSize(original)
}
async function removal(){
  await fresh();await create('阿林、小雨、小周、阿杰、小夏',true);
  const source=await current();
  await tap('nav:players');await drop(5);await n(4);
  await edit(4);await tap('close');await n(4);
  await tap('person:4');await tap('deleteP:4');await tap('confirmed');await n(3);
  await tap('undo');await n(4);
  for(const id of [4,3,2,1]){
    await drop(id);await n(id-1);
    await widthCheck('名单'+(id-1));
    await reload();await n(id-1);
    assert.equal((await current()).id,source.id);
    assert.match(await p.innerText('#main'),new RegExp('还需 '+(5-id)+' 人'));
    for(const a of ['startAll','shuffle','swap:0'])await absent(a);
    if(id===4){await widthCheck('等待补人');await snap('waiting')}
    await tap('nav:schedule');await absent('generate');await tap('nav:players')
  }
  await snap('empty');await tap('nav:live');await tap('liveMore');await tap('exportMenu');await tap('picture:live');
  await p.locator('img.preview').screenshot({path:out+'/empty-share.png'});await tap('close');
  await tap('nav:settings');await tap('saveTpl');assert.equal(await p.locator('#withRoster').count(),0);
  await tap('commitTpl');assert.equal((await stored()).templates[0].count,4);
  await tap('library');await tap('textBackup');const empty=await p.inputValue('#backupText');
  await fresh();await restore(empty);await n(0);await reload();await n(0);
  await tap('add');await fill('pname','悠悠');await tap('saveP:0');await n(1);
  await addBatch('夏木、南风、春雨');await n(4);await tap('startAll');
  assert.equal(Object.keys((await current()).running).length,1);
  mark('5 → 4 → 0，取消与撤销、逐人刷新、空名单备份、规则模板、补人重开')
}
async function scores(){
  await fresh();await create();await tap('startAll');
  await tap('nav:players');await absent('clearRoster');await tap('edit:1');await absent('deleteP:1');await tap('close');
  await tap('library');await absent('delCurrent');await tap('close');await tap('nav:live');
  await tap('endAll');await fill('score0','21');await fill('score1','18');await tap('finishScore:0');
  await tap('nav:players');await tap('rules');await tap('addRule');await tap('close');
  await tap('person:1');await tap('status:1:away');await tap('person:2');await tap('status:2:gone');
  const before=await current();
  await drop(1);await n(3);assert.deepEqual((await current()).rules,{});
  await tap('undo');assert.deepEqual((await current()).rules,before.rules);
  await tap('clearRoster');await tap('close');await n(4);
  await tap('clearRoster');await tap('confirmed');await n(0);await tap('undo');await n(4);
  await tap('clearRoster');await tap('confirmed');await reload();await n(0);
  assert.deepEqual((await current()).history,before.history);
  await tap('nav:stats');assert.equal(await p.locator('tbody tr').count(),4);
  assert.equal(await p.locator('tbody tr').filter({hasText:'已移除'}).count(),4);
  await tap('exportMenu');await tap('picture:stats');await p.locator('img.preview').screenshot({path:out+'/stats-share.png'});await tap('close');
  await tap('nav:schedule');await tap('scheduleView:all');assert.match(await p.innerText('#main'),/21\s*:\s*18/);
  await tap('nav:players');await addBatch('阿林、陈宁、杨悦、夏禾');await tap('nav:live');await tap('startAll');
  assert.ok(R.ids((await current()).running[0]).every(id=>id>4));
  await tap('endAll');await tap('finishScore:0');await reload();
  assert.equal((await current()).history.length,2);assert.equal((await current()).players.length,8);
  await tap('nav:stats');const keys=await p.locator('tbody tr td:first-child').allTextContents();
  assert.ok(keys.includes('阿林')&&keys.includes('阿林（已移除）'));
  mark('正赛保护、暂离与退场、清空名单、搭档限制与撤销、保留比分统计、同名新球员独立计数')
}
async function locks(){
  await fresh();await create(undefined,true);await tap('nav:schedule');await tap('generate');await tap('lock:0');
  await tap('nav:players');await edit(1);assert.match(await p.innerText('#formError'),/锁定/);await tap('close');await n(4);
  await tap('nav:schedule');await tap('lock:0');await tap('nav:players');await drop(1);assert.deepEqual((await current()).plan,[]);
  await tap('undo');assert.equal((await current()).plan.length,6);
  await tap('nav:live');await tap('startAll');
  const play=await current(),bench=play.wave.bench;await tap('nav:players');await drop(bench[0]);await drop(bench[1]);
  await reload();await n(2);await absent('startAll');await tap('endAll');await tap('finishScore:0');
  await reload();await n(2);assert.equal((await current()).history.length,1);
  mark('锁定轮次有提示、无效预排清理、进行中单打可移除候场者并正常结算')
}
async function library(){
  await fresh();await create();await tap('liveMore');await tap('saveTpl');await p.check('#withRoster');await tap('commitTpl');
  await tap('nav:players');await tap('clearRoster');await tap('confirmed');
  for(const label of ['晨练','周末小组活动','双打练习']){
    await tap('home');await create();await tap('rename');await fill('title2',label);await tap('saveTitle')
  }
  await tap('library');await widthCheck('我的活动');await snap('history');
  assert.equal((await stored()).archive.length,3);
  await tap('delArchive:1');await tap('close');assert.equal((await stored()).archive.length,3);
  await tap('library');await tap('delArchive:1');await tap('confirmed');assert.deepEqual((await stored()).archive.map(a=>R.roster(a).length),[4,0]);
  await tap('clearArchive');await widthCheck('清空确认');await snap('confirm');await tap('close');
  await reload();const prev=await stored();assert.equal(prev.archive.length,2);
  await tap('library');await p.locator('#modal .guide summary').click();await tap('collection:text');const backup=await p.inputValue('#backupText');await tap('close');
  await tap('library');await tap('clearArchive');await tap('confirmed');await absent('clearArchive');
  await tap('close');await reload();let data=await stored();assert.equal(data.archive.length,0);
  assert.equal(data.current.id,prev.current.id);assert.deepEqual(data.templates,prev.templates);
  await tap('library');await tap('delCurrent');await tap('close');await n(4);
  await tap('home');await fill('homeNames','未提交名册');await tap('library');await tap('delCurrent');await tap('confirmed');await reload();
  data=await stored();assert.equal(data.current,null);assert.equal(data.archive.length,0);
  assert.equal(await p.inputValue('#homeNames'),'未提交名册');assert.deepEqual(data.templates,prev.templates);
  await restore(backup);await reload();data=await stored();assert.equal(data.archive.length,2);assert.equal(data.templates.length,1);
  await tap('library');await tap('openArchive:1');await n(0);await reload();await n(0);
  await tap('library');await tap('delCurrent');await tap('confirmed');await reload();assert.equal((await stored()).archive.length,2);
  await tap('library');await tap('clearArchive');await tap('confirmed');await tap('close');await reload();
  assert.equal((await stored()).archive.length,0);assert.equal((await stored()).templates.length,1);
  mark('单条历史、全部历史、仅当前、取消、空活动恢复、首页草稿、整包恢复与模板保留')
}
async function failSafe(){
  await fresh();await create();await tap('home');await create();
  const original=await stored();
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw Error('simulated storage failure')}});
  for(const a of ['delArchive:0','clearArchive','delCurrent']){
    await tap('library');await tap(a);await tap('confirmed');
    assert.match(await p.innerText('#formError'),/未删除/);await tap('close');
    assert.deepEqual(await stored(),original)
  }
  await reload();await n(4);assert.equal((await stored()).archive.length,1);
  mark('模拟保存失败，三种删除操作均保留资料并给出提示')
}
async function legacy(){
  if(!offline)return;
  await fresh(360,file('../../v1.2/BRT-v1.2.html'));await create(undefined,true);await tap('nav:players');
  await edit(1);assert.match(await p.innerText('#formError'),/至少保留 4 人/);await tap('close');
  await tap('home');await create();await tap('library');assert.equal(await act('delArchive:0').count(),1);
  const previous=await stored(old);await p.goto(url);
  if(!(await stored(old))){await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[old,previous]);await reload()}
  assert.equal((await current()).id,previous.current.id);assert.equal((await stored()).archive.length,1);
  await tap('library');await tap('clearArchive');await tap('confirmed');await tap('close');
  await tap('nav:players');await drop(4);await reload();await n(3);assert.equal((await stored()).archive.length,0);
  assert.deepEqual(await stored(old),previous);
  mark('实际 1.2 限制复现、可读取的旧存档一次性迁移、旧文件存档未改写、清理后不会重复导入')
}
function engine(){
  for(const mode of ['sync','free'])for(const type of ['d','s','a'])for(let count=0;count<4;count++){
    const s=R.create();s.cfg.mode=mode;s.cfg.courts=[R.court(type)];
    for(let i=0;i<count;i++)R.add(s,{name:'测试'+i});
    assert.deepEqual(R.draw(s),[]);assert.deepEqual(R.draw(s,Date.now(),{extra:true,force:0}),[]);
    const games=[{c:0,teams:[[1],[2]],insert:type==='d'}];
    assert.match(R.validate(s,games),/还需/);assert.match(R.begin(s,games,Date.now(),true),/还需/);
    assert.ok(R.forecast(s,3).error);assert.equal(R.live(s).length,0)
  }
  mark('0～3 人 × 双打、单打、自动 × 两种节奏，自动、手排、临时单打与预排均不能越过开场门槛')
}
(async()=>{
  engine();b=await chromium.launch({channel:'msedge',headless:true});
  try{
    for(const suite of [removal,scores,locks,library,failSafe,legacy])await suite();
    assert.deepEqual(errors,[]);console.log('OK',tests,'groups, page errors',errors.length)
  }catch(err){
    if(p)try{await snap('error');console.error((await p.innerText('body')).slice(-260))}catch(_){}
    throw err
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
