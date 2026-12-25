const {chromium}=require('playwright-core');
const path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs');
const assert=require('node:assert/strict');
const out=path.resolve('output/playwright');fs.mkdirSync(out,{recursive:true});
const url=pathToFileURL(path.resolve('../BRT-v1.4.html')).href;
const errors=[],success=[];
const log=txt=>{console.log('PASS',txt);success.push(txt)};
let browser,p;
const sel=a=>p.locator(`[data-act="${a}"]:visible`).first();
const click=async a=>{
 if(['court:0','big','restAll'].includes(a)&&!(await sel(a).count()))await sel('liveMore').click();
 if(a==='clear')await p.locator('summary').filter({hasText:'活动管理'}).click();
 await sel(a).click({timeout:3000})
};
const fill=(a,v)=>p.locator('#'+a).fill(String(v));
const pick=(a,v)=>p.locator('#'+a).selectOption(String(v));
const txt=async q=>await p.locator(q).first().innerText();
const state=async()=>await p.evaluate(()=>JSON.parse(localStorage.getItem('yuqiu.rotate.v1.4')).current);
const snap=async n=>await p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
const modalOpen=async()=>await p.locator('dialog[open]').count()>0;
const fresh=async(w=390,h=844,block=false)=>{
 const ctx=await browser.newContext({viewport:{width:w,height:h},offline:true,locale:'zh-CN',acceptDownloads:true,hasTouch:w<600,isMobile:w<600});
 if(block)await ctx.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw Error('disabled')}})});
 p=await ctx.newPage();p.setDefaultTimeout(3500);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Network leak '+r.url())});
 await p.goto(url);return ctx
};
async function stepEnd(){
 await click('endAll');
 if(await sel('confirmed').count())await click('confirmed');
 else await click('finishScore:0')
}
async function create(n=6,k=1,m='d',flow='sync',names=''){
 if(!(await sel('new').count()))await click('home');
 await click('new');await fill('newTitle','测试 '+n+' 人');await pick('newCount',n);await pick('newCourts',k);await pick('newMode',m);await pick('newFlow',flow);
 if(names)await fill('raw',names);
 await click('batchSave:new');
 assert.equal(await modalOpen(),false,await txt('#main h1'));
 assert.equal((await state()).players.length,n)
}
async function downloaded(act,filename){
 const waiting=p.waitForEvent('download');
 await click(act);const file=await waiting;
 await file.saveAs(path.join(out,filename));
 return fs.readFileSync(path.join(out,filename))
}
async function firstSuite(){
 const ctx=await fresh();
 assert.equal(await p.locator('#homeNames').count(),1);assert.equal(await p.locator('.field').count(),0);
 await create(5,1,'d','sync','阿林 男 7\n萌萌 女 5\n杨一 男 7\n阿乐 女 4\n肖羽 男 6');
 await snap('five');
 await click('startAll');await click('score:0');
 await fill('score0',21);await fill('score1',16);await click('saveScore:0');
 await p.reload();assert.deepEqual((await state()).running[0].score,[21,16]);assert.equal(await txt('.net'),'21 : 16');
 await stepEnd();await click('startAll');await stepEnd();
 assert.ok((await txt('#main')).includes('建议插入单打'));await snap('insert5');
 await click('startAll');assert.equal(await modalOpen(),true);await click('confirmed');
 assert.equal((await state()).running[0].insert,true);
 await stepEnd();
 const st=await state();
 assert.equal(st.round,4);assert.ok(st.players.every(x=>x.games===2));assert.equal(await p.locator('.athlete').count(),4);
 log('5人双双单 · 拒绝前不执行 · 刷新保留计时和比分');
 await click('undo');assert.ok((await state()).running[0]);await stepEnd();
 await click('nav:schedule');await click('scheduleView:all');await click('hscore:2');await click('point:0:1');await click('histSave:2');
 assert.deepEqual((await state()).history[1].score,[1,0]);
 await click('nav:stats');await click('statsTab:pairs');assert.equal(await p.locator('.sheet tbody tr').count(),5);
 await click('statsTab:opps');assert.ok(await p.locator('.played').count()>0);
 await click('exportMenu');let csv=(await downloaded('csv:games','games.csv')).toString();assert.match(csv,/21.*16/);
 await click('exportMenu');csv=(await downloaded('csv:stats','stats.csv')).toString();assert.match(csv,/阿林/);
 await click('exportMenu');await click('picture:stats');const preview=await p.locator('img.preview').getAttribute('src');
 const img=await downloaded('saveImage','stats.png');assert.ok(img.length>2000);
 assert.equal(img.toString('base64'),preview.split(',')[1],'保存图片应与当前预览一致');
 await click('close');await click('library');const data=await downloaded('backup','test.json');assert.equal(JSON.parse(data).activity.history.length,3);
 log('撤销 · 历史补分 · 双矩阵 · CSV/PNG/JSON 下载');
 await click('nav:live');await create(6);await click('library');
 const chooser=p.waitForEvent('filechooser');await click('import');await (await chooser).setFiles(path.join(out,'test.json'));
 await click('confirmed');
 assert.equal((await state()).history.length,3);await click('library');await click('openArchive:0');
 assert.equal((await state()).players.length,6);await p.reload();
 await click('nav:schedule');await pick('planN',9);await click('generate');await click('lock:2');
 const before=await state();assert.equal(before.plan.length,9);assert.equal(before.plan[2].locked,true);
 await click('generate');assert.deepEqual((await state()).plan[2].games,before.plan[2].games);
 await click('lock:2');await click('editPlan:0:0');
 const a=await p.locator('#mA0').inputValue(),b=await p.locator('#mB0').inputValue();
 await pick('mB0',a);await click('swapSave:0:0');assert.ok((await txt('#formError')).includes('重复'));await pick('mA0',b);await click('swapSave:0:0');assert.equal(await modalOpen(),false);
 await click('nav:live');await click('startAll');await stepEnd();assert.equal((await state()).plan.length,8);
 await click('nav:schedule');await click('dropPlan');await click('confirmed');
 log('备份导入 · 活动切换 · 预排锁定重排 · 手动换人重复检测');
 await click('nav:players');await click('add');await fill('pname','晚到');await pick('psex','F');await fill('plevel',8);await click('saveP:0');
 assert.equal((await state()).players.length,7);assert.ok((await state()).players[6].credit>0);
 await click('person:7');await click('status:7:away');assert.equal((await state()).players[6].status,'away');
 await click('person:7');await click('status:7:resume');await click('edit:7');await fill('pname','小宁');await click('saveP:7');
 await click('rules');await pick('ra',1);await pick('rb',2);await pick('rule','fix');await click('addRule');
 assert.equal((await state()).rules['1-2'],'fix');await click('delRule:1-2');await click('close');
 await click('person:7');await click('status:7:gone');await click('edit:7');await click('deleteP:7');await click('confirmed');assert.equal((await state()).players.length,6);
 log('迟到入场 · 修改 · 暂离回场 · 固定搭档 · 退场移除');
 await ctx.close()
}
async function secondSuite(){
 const ctx=await fresh(1280,900);
 await create(12,2,'d','sync',Array.from({length:12},(_,i)=>'球友'+i+' '+(i%2?'女':'男')).join('\n'));
 await click('nav:settings');await pick('flow','free');await pick('fair','time');await pick('pref','skill');await p.locator('.advanced>summary').click();await pick('max',2);await pick('rest','skip');await pick('cm1','s');await pick('sc1','X');await pick('preset0','MM,XX');await click('saveSettings');
 let st=await state();assert.equal(st.cfg.mode,'free');assert.equal(st.cfg.courts[1].mode,'s');assert.deepEqual(st.cfg.courts[0].d,['MM','XX']);
 await click('start:0');assert.ok((await state()).running[0]);await click('start:1');st=await state();
 const busy=Object.values(st.running).flatMap(g=>g.teams.flat());assert.equal(new Set(busy).size,6);
 await click('end:1');await click('finishScore:1');assert.equal(Object.keys((await state()).running).length,1);
 await click('swap:1');await pick('mA0',busy[0]);await click('swapSave:-1:1');assert.match(await txt('#formError'),/另一场|比赛中/);await click('close');
 await click('start:1');await click('endAll');await click('confirmed');
 assert.equal((await state()).history.length,3);
 await snap('hybrid');
 log('独立开场和补位 · 强制混单 · 同人跨场拦截 · 其余场继续计时');
 await click('mode');await pick('quickFlow','sync');await click('setFlow');
 await click('nav:settings');await p.locator('.advanced>summary').click();await pick('rest','clock');await pick('max',3);await pick('fair','games');await pick('pref','random');await click('saveSettings');
 await click('nav:players');await click('person:12');await click('status:12:clock');assert.equal((await state()).players[11].hold.type,'clock');
 await click('person:12');await click('status:12:clear');await click('confirmed');
 await click('person:12');await click('status:12:skip');assert.equal((await state()).players[11].hold.type,'skip');
 await click('person:12');await click('status:12:queue');assert.equal((await state()).players[11].hold,null);
 await click('nav:live');await click('restAll');await click('pauseAll');assert.ok((await state()).clock);
 await click('unpause');await click('big');assert.ok(await p.locator('body.big').count());await p.keyboard.press('Escape');assert.equal(await p.locator('body.big').count(),0);
 log('切换节奏、实力、时长、三种休息 · 集体短休 · 大字显示');
 await create(20,6,'a');assert.equal(await p.locator('.card').count(),6);await click('startAll');assert.equal(Object.keys((await state()).running).length,6);
 await p.reload();assert.equal((await state()).players.length,20);await snap('max');await stepEnd();await click('nav:schedule');await pick('planN',10);await click('generate');assert.equal((await state()).plan.length,10);
 await click('exportMenu');await click('picture:future');
 const total=Number((await txt('.dialogbody small')).match(/共 (\d+) 张/)[1]);
 assert.ok(total>1);
 const imageName=()=>p.locator('img.preview').getAttribute('data-file');
 for(let i=0;i<total;i++){
   if(i)await click('picture:future:'+i);
   assert.ok((await imageName()).endsWith('-'+(i+1)+'.png'));
   const preview=await p.locator('img.preview').getAttribute('src');
   const saved=await downloaded('saveImage','round-'+(i+1)+'.png');
   assert.equal(saved.toString('base64'),preview.split(',')[1],'下载所选赛程页');
 }
 for(let i=total-2;i>=0;i--){
   await click('picture:future:'+i);assert.ok((await imageName()).endsWith('-'+(i+1)+'.png'));
 }
 await click('close');
 await click('nav:settings');await click('clear');await click('confirmed');assert.equal((await state()).history.length,0);
 log('20人6片自动分配 · 刷新 · 10轮预排 · 赛程图 · 清空确认');
 await ctx.close()
}
async function thirdSuite(){
 const ctx=await fresh(360,740,true);
 assert.match(await txt('#banner'),/存档|保存/);await click('numbered');await click('fromHome');await click('startAll');assert.match(await txt('#banner'),/导出/);
 const data=await downloaded('backup','unsaved.json');assert.ok(JSON.parse(data).activity.running[0]);
 log('存储权限关闭后提示和备份');
 await ctx.close()
}
async function edgeSuite(){
 const ctx=await fresh(390,844);
 await create(6,1,'d','sync','一男 男 9\n二男 男 7\n三男 男 6\n四男 男 3\n五男 男 2\n一女 女 4');
 await click('court:0');await pick('preset0','MM,XX');await click('courtSave:0');
 assert.match(await txt('#main'),/一女.*没有符合规则/);
 await click('court:0');await p.locator('#custom0 summary').click();await p.locator('#dc0MX').check();await click('courtSave:0');
 assert.doesNotMatch(await txt('#main'),/一女.*没有符合规则/);
 await click('court:0');await pick('preset0','*');await click('courtSave:0');
 await click('nav:schedule');await pick('planN',9);await click('generate');await click('lock:0');
 const first=(await state()).plan[0].games[0].teams[0][0];
 await click('nav:players');await click('person:'+first);await click('status:'+first+':away');
 await click('nav:live');assert.match(await txt('#main'),/暂时不能开场/);assert.ok(await sel('startAll').isDisabled());
 await snap('locked');await click('nav:players');await click('person:'+first);await click('status:'+first+':resume');await click('nav:live');assert.equal(await sel('startAll').isDisabled(),false);
 await click('startAll');await stepEnd();
 log('混搭组合自定义 · 预排锁定球员临时离场与恢复');
 await create(4,1,'d','sync');
 await click('nav:settings');await p.locator('.advanced>summary').click();await pick('max',1);await pick('rest','skip');await click('saveSettings');
 await click('nav:schedule');await pick('planN',4);await click('generate');await click('nav:live');await click('startAll');await stepEnd();
 assert.match(await txt('#main'),/暂时不能开场/);await click('restAll');await fill('allMinutes',1);await click('pauseAll');
 const clock=(await state()).clock;assert.ok(clock);
 await p.clock.setFixedTime(new Date(clock+1000));await p.reload();assert.ok(!await sel('startAll').isDisabled());
 await click('startAll');await stepEnd();
 log('4人全部需要原场轮休 · 集体短休到时恢复 · 预排继续执行');
 await create(10,2);
 await click('startAll');await stepEnd();await click('startAll');await stepEnd();
 await click('decline');assert.equal(await p.locator('.athlete').count(),8);
 await click('shuffle');await click('startAll');assert.ok(await modalOpen());await click('close');assert.equal(Object.keys((await state()).running).length,0);await click('startAll');await click('confirmed');await stepEnd();
 await click('startAll');await stepEnd();assert.ok((await state()).players.every(p=>p.games===3&&p.skips===1));
 log('10 人 2 场 · 拒绝临时单打和重新匹配 · 第4轮每人上3休1');
 await ctx.close()
}
(async()=>{
 browser=await chromium.launch({channel:'msedge',headless:true});
 try{
   for(const suite of [firstSuite,secondSuite,thirdSuite,edgeSuite]){
     if(process.argv[2]&&suite.name!==process.argv[2])continue;
     try{await suite()}
     catch(e){
       console.log('FAILED',suite.name,e.stack);
       errors.push(e.stack);
       if(!p.isClosed()){console.log((await p.locator('body').innerText()).slice(-460));await snap('error'+suite.name)}
     }
   }
   console.log({success:success.length,errors:errors.length});
   if(errors.length){console.log(errors);process.exitCode=1}
   fs.writeFileSync('browser-results.json',JSON.stringify({success,errors},null,2))
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
