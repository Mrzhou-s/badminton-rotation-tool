'use strict';
const chooseMode=require('./choose-mode.cjs');
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const out='output/views';fs.mkdirSync(out,{recursive:true});
const url=pathToFileURL(path.resolve('../BRT-v1.6.3-beta.html')).href;
const old=pathToFileURL(path.resolve('../../v1.4/BRT-v1.4.html')).href;
const store='yuqiu.rotate.v1.6.3-beta',original='yuqiu.rotate.v1.4';
let browser,ctx,p;
const errors=[],requests=[];
const action=(a,target=p)=>target.locator('[data-act="'+a+'"]:visible').first();
const click=(a,target=p)=>action(a,target).click();
const sel=(id,val)=>['pref','homePref'].includes(id)?chooseMode(p,val,id==='homePref'):p.locator('#'+id).selectOption(String(val));
const fill=(id,val)=>p.locator('#'+id).fill(String(val));
const read=(key=store,tab=p)=>tab.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const state=async()=>(await read()).current;
const snap=async name=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled',
 style:'#toast,.toast{visibility:hidden!important}'});
const visible=async str=>assert.ok((await p.locator('body').innerText()).includes(str),str);
const doc=async()=>p.locator('body').innerText();
const overflow=async name=>{
 const width=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
 assert.ok(width[0]<=width[1]+1,name+' overflow '+width.join(' / '))
};
async function open(width=390,source=url){
 if(ctx)await ctx.close();
 ctx=await browser.newContext({viewport:{width,height:width<700?844:900},isMobile:width<700,hasTouch:width<700,offline:true,locale:'zh-CN'});
 p=await ctx.newPage();p.setDefaultTimeout(3500);
 p.on('pageerror',e=>{errors.push(e.stack);console.error('page error',e.message)});
 p.on('request',r=>{if(/^https?:|^wss?:/.test(r.url()))requests.push(r.url())});
 await p.goto(source);
 await p.locator('#homeNames').waitFor()
}
const mark=msg=>console.log('PASS',msg);
const finish=async(a,b,c=0)=>{
 await click('score:'+c);await fill('score0',a);await fill('score1',b);await click('finishScore:'+c)
};
async function play(){
 await open();await snap('home');await click('trial');await snap('trial');
 await click('analysis');await visible('每人上 6 场，轮空 3 轮，最多连打 2 场');
 await visible('搭档覆盖 15 / 15 对 · 第 8 轮搭遍');await visible('其中 2 场两人都达到');await snap('nine');
 const start=await state();assert.equal(start.plan.length,9);assert.equal(start.cfg.pref,'even');
 await click('nav:schedule');await click('scheduleView:all');await click('lock:5');await snap('agenda');
 const locked=(await state()).plan[5];
 assert.ok(locked.locked);await click('nav:live');await click('startAll');
 await click('score:0');await fill('score0',21);await fill('score1',8);await click('saveScore:0');await p.reload();
 assert.deepEqual((await state()).running[0].score,[21,8]);await click('endAll');await click('finishScore:0');
 const saved=await state();assert.equal(saved.history.length,1);assert.deepEqual(saved.plan[4].games,locked.games);
 await click('undo');assert.equal((await state()).history.length,0);
 await finish(21,8);await click('nav:schedule');await click('scheduleView:all');await click('hscore:1');
 await fill('score0',19);await fill('score1',21);await click('histSave:1');
 assert.deepEqual((await state()).history[0].score,[19,21]);
 await click('nav:live');const before=await state();await click('analysis');await visible('同一名单试排');
 await visible('特别胶着');await snap('analysis');
 const after=await state();assert.deepEqual(after.plan,before.plan);assert.deepEqual(after.history,before.history);
 await p.reload();await click('nav:settings');await snap('settings');await sel('pref','custom');
 const factor=p.locator('[data-factor="1"]');await factor.focus();await factor.press('ArrowRight');await sel('formScale',25);
 await click('saveSettings');await click('confirmed');const cfg=(await state()).cfg;
 assert.equal(cfg.pref,'custom');assert.deepEqual(cfg.weights,[20,11,30,39]);assert.equal(cfg.formScale,25);
 await click('nav:settings');await p.locator('.ruleMenu>summary').click();await click('saveTpl');await p.locator('#withRoster').check();await click('commitTpl');
 assert.equal((await read()).templates.length,1);
 await p.reload();await click('home');await click('reuse:'+(await read()).templates[0].id);
 assert.deepEqual((await state()).cfg.weights,cfg.weights);assert.equal((await state()).history.length,0);
 mark('九轮样例、锁定、记分、撤销、补分、对照预览、四维权重和模板')
}
async function singles(){
 await open();await fill('homeNames','甲、乙、丙、丁、戊、己');await click('choose:four');await visible('预计 15 场');
 await click('fromHome');await visible('已交手 0 / 15');await snap('singles');
 await click('nav:schedule');await sel('planN',15);await click('generate');
 const plan=(await state()).plan;assert.equal(plan.length,15);
 assert.equal(new Set(plan.map(r=>r.games[0].teams.flat().sort().join())).size,15);
 await click('nav:live');await click('startAll');await finish(21,8);await visible('已交手 1 / 15');
 await click('nav:settings');assert.equal(await p.locator('#goals [data-choice=challenge]').count(),0);await sel('pref','cycle');await click('saveSettings');
 assert.equal((await state()).cfg.pref,'social');await visible('已交手 1 / 15');
 mark('单打自动循环、进度、预排、免填评级')
}
async function multi(){
 await open(1280);
 const values=['甲','乙','丙','丁','戊','己','庚','辛'].map((n,i)=>n+' 男 '+(2+2*Math.floor(i/4)+i%4*.1));
 await fill('homeNames',values.join('\n'));await click('fromHome');await click('nav:settings');
 await sel('numCourts',2);await sel('pref','challenge');await click('saveSettings');
 assert.equal((await state()).cfg.pref,'challenge');
 await snap('two');await click('startAll');
 const v=await state();assert.equal(Object.keys(v.running).length,2);
 for(const g of Object.values(v.running)){
   const a=g.teams.flat().map(id=>v.players.find(p=>p.id===id).skill);
   assert.ok(Math.max(...a)-Math.min(...a)<.31)
 }
 await finish(21,16,0);await finish(21,19,1);
 await click('nav:stats');await p.locator('#analysis summary').click();await p.locator('#analysisBody .comparison').first().waitFor();await visible('同一名单试排');await snap('stats');
 mark('双场按水平分场、分别完赛和对抗分析')
}
async function isolation(){
 await open();const stable=await ctx.newPage();stable.setDefaultTimeout(4500);await stable.goto(old);
 await stable.locator('#homeNames').fill('初一、初二、初三、初四、初五、初六');await click('fromHome',stable);
 await click('startAll',stable);await click('endAll',stable);await click('finishScore:0',stable);
 const stored=await read(original,stable);
 await p.reload();assert.equal(await p.locator('#homeNames').inputValue(),'');assert.equal(await read(),null);
 const b=stable.waitForEvent('download');await click('nav:settings',stable);
 await stable.locator('details').filter({hasText:'活动管理'}).locator('summary').first().click();
 await click('backup',stable);const backup=fs.readFileSync(await (await b).path());
 const choose=p.waitForEvent('filechooser');await click('import');await (await choose).setFiles({name:'legacy.json',mimeType:'application/json',buffer:backup});
 await click('confirmed');const v=await state();
 assert.equal(v.cfg.pref,'legacy');assert.equal(v.history.length,1);assert.notEqual(v.id,stored.current.id);
 await click('nav:settings');await sel('pref','skill');await click('saveSettings');await visible('请先补齐自评');
 await sel('pref','social');await click('saveSettings');await click('nav:players');await click('edit:1');await fill('pname','新昵称');await click('saveP:1');
 assert.equal((await state()).players[0].name,'新昵称');
 assert.deepEqual(await read(original,stable),stored);await stable.reload();
 assert.equal((await read(original,stable)).current.players[0].name,'初一');
 assert.equal((await read(original)).current.id,stored.current.id);
 await stable.close();
 mark('与 1.4 同浏览器同源存档隔离、真实备份导入副本、缺少评级提醒')
}
async function quick(){
 await open(360);
 const raw='小林 男 3.4\n阿杰 男 3.5\n阿禾 男 3.5\n陈可 男 3.7\n心悦 女 3.1\n小夏 女 3.2';
 await fill('homeNames',raw);await sel('homePref','daily');await p.reload();
 assert.equal(await p.locator('#homePref').inputValue(),'daily');
 await snap('roster');await click('fromHome');assert.equal((await state()).cfg.pref,'daily');
 await click('startAll');await finish(21,8);
 await click('nav:settings');await p.locator('details').filter({hasText:'活动管理'}).locator('summary').first().click();
 const file=p.waitForEvent('download');await click('backup');
 const item=await file,buffer=fs.readFileSync(await item.path()),data=JSON.parse(buffer);
 assert.ok(item.suggestedFilename().includes('BRT-v1.6.3-beta'));
 assert.ok(data.format.endsWith('1.6.3-beta'));
 const game=(await state()).history[0];
 assert.deepEqual(data.activity.history[0].baseline,game.baseline);
 await open();const chooser=p.waitForEvent('filechooser');await click('import');
 await (await chooser).setFiles({name:'copy.json',mimeType:'application/json',buffer});
 await click('confirmed');await p.reload();
 const saved=await state();
 assert.notEqual(data.activity.id,saved.id);assert.deepEqual(saved.history[0],game);assert.equal(saved.cfg.pref,'daily');
 await click('analysis');await visible('实力悬殊');
 await click('nav:settings');assert.equal(await p.locator('#pref option[value^="legacy"]').count(),0);
 await sel('pref','even');await click('saveSettings');await click('analysis');
 await visible('1.6.3-beta · 两队实力均衡');await visible('1.4 · 实力均衡');
 mark('首页匹配选择、刷新、1.6.3-beta 备份副本、分析回放、原版对照')
}
async function daily(){
 await open(390);
 await fill('homeNames','小林、阿杰、小夏、可可、阿禾、欣悦');
 assert.equal(await p.textContent('#homeMatching [aria-pressed=true]'),'均匀轮换');await sel('homePref','daily');assert.equal(await p.inputValue('#homePref'),'daily');await snap('dailyHome');
 await click('fromHome');await visible('不看等级');await snap('dailyStart');
 assert((await state()).players.every(p=>!p.rating&&!p.skill));
 await click('nav:schedule');await sel('planN',9);await click('generate');await click('lock:6');
 const locked=(await state()).plan[6];await click('nav:live');
 await click('startAll');await click('score:0');await click('winner:0');
 assert.equal(await action('winner:0').getAttribute('aria-pressed'),'true');
 await click('winner:0');assert.equal(await action('winner:0').getAttribute('aria-pressed'),'false');
 await click('winner:1');await click('point:0:1');
 assert.equal(await action('winner:1').getAttribute('aria-pressed'),'false');
 await click('winner:0');assert.equal(await p.inputValue('#score0'),'');
 await snap('dailyWinner');await click('finishScore:0');await p.reload();
 let s=await state();assert.deepEqual(s.history[0].score,{winner:0});assert.deepEqual(s.plan[5],locked);
 await visible('含 1 场仅胜负');await click('nav:schedule');await click('scheduleView:all');
 await visible('A 胜');await click('exportMenu');const csv=p.waitForEvent('download');await click('csv:games');
 const row=fs.readFileSync(await (await csv).path(),'utf8').trim().split(/\r?\n/)[1].split('","');
 assert.equal(row[6],'');assert.equal(row[7],'');assert.ok(row[11].includes('A 胜'));assert.ok(row.length>=21);
 await click('hscore:1');await fill('score0',21);await fill('score1',9);
 assert.equal(await action('winner:0').getAttribute('aria-pressed'),'false');
 await click('histSave:1');assert.deepEqual((await state()).history[0].score,[21,9]);
 await click('nav:live');await click('undo');assert.deepEqual((await state()).history[0].score,{winner:0});
 await click('nav:schedule');await click('scheduleView:all');await click('hscore:1');
 await click('resetScore');await click('histSave:1');assert.equal((await state()).history[0].score,null);
 await click('nav:live');await visible('不看等级');await click('undo');
 for(let i=1;i<=5;i++){
   await click('startAll');await finish(21,10+i*2)
 }
 await visible('动态匹配中');await snap('dailyLive');
 await click('analysis');await visible('本场赛果记录');await visible('5 场可评估分差');
 await visible('双打已记');assert(!/本次活动匹配分|跨 2 级/.test(await doc()));
 await overflow('免评级分析');await snap('dailyStats');
 await click('nav:settings');await p.locator('#factors summary').click();await visible('先按轮换开局');
 await p.locator('#goals').scrollIntoViewIfNeeded();await snap('dailyRules');
 await p.locator('details').filter({hasText:'活动管理'}).locator('summary').first().click();
 const file=p.waitForEvent('download');await click('backup');
 const buffer=fs.readFileSync(await (await file).path());
 await open(320);const chooser=p.waitForEvent('filechooser');await click('import');
 await (await chooser).setFiles({name:'win.json',mimeType:'application/json',buffer});
 await click('confirmed');await p.reload();assert.deepEqual((await state()).history[0].score,{winner:0});
 await click('nav:schedule');await click('scheduleView:all');await click('hscore:1');
 assert.equal(await action('winner:0').getAttribute('aria-pressed'),'true');
 for(const width of [320,360,375,390,430,768]){
   await p.setViewportSize({width,height:740});
   for(const scale of [100,130]){
     await p.evaluate(px=>document.body.style.webkitTextSizeAdjust=px+'%',scale);
     await overflow('仅记胜负'+width);
     const metrics=await p.locator('.winnerChoice').evaluateAll(a=>a.map(n=>({w:n.clientWidth,sw:n.scrollWidth,h:n.clientHeight})));
     assert.equal(metrics.length,2);assert(metrics.every(m=>m.h>=42&&m.w>=60&&m.sw<=m.w+1));
     assert(await p.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   }
 }
 mark('昵称开局、仅记胜负、改分撤销、赛程锁定、分析、导出、备份恢复和 12 组记分框尺寸')
}
async function unchanged(){
 await open(375);await click('numbered');await click('fromHome');
 await click('nav:schedule');await sel('planN',9);await click('generate');
 const start=(await state()).plan;
 await click('nav:live');await click('startAll');await click('endAll');await click('finishScore:0');
 assert.deepEqual((await state()).plan,start.slice(1));
 await click('startAll');await finish(14,14);
 assert.deepEqual((await state()).plan,start.slice(2));
 await click('startAll');await click('score:0');await click('winner:1');await click('saveScore:0');
 assert.deepEqual((await state()).plan,start.slice(3));
 await click('endAll');await click('finishScore:0');
 assert.deepEqual((await state()).history[2].score,{winner:1});
 mark('无比分、平比分、未完赛的记分均保留原赛程，完赛时胜方有效')
}
async function betaImport(){
 const prior=pathToFileURL(path.resolve('../../v1.5-beta/BRT-v1.5-beta.html')).href;
 await open(375,prior);
 await fill('homeNames','欣欣、李雷、青松、阿禾、小林、阿杰');
 await click('fromHome');await click('startAll');await finish(21,17);
 const slot='yuqiu.rotate.v1.5-beta';
 const file=p.waitForEvent('download');await click('nav:settings');
 await p.locator('details').filter({hasText:'活动管理'}).locator('summary').first().click();
 await click('backup');const buffer=fs.readFileSync(await (await file).path()),before=await read(slot);
 await p.goto(url);assert.equal(await read(),null);
 const choose=p.waitForEvent('filechooser');await click('import');
 await (await choose).setFiles({name:'beta.json',mimeType:'application/json',buffer});
 await click('confirmed');await p.reload();
 const data=await state();assert.equal(data.cfg.pref,'social');assert.deepEqual(data.history[0].score,[21,17]);
 assert.notEqual(data.id,before.current.id);assert.deepEqual(await read(slot),before);
 mark('从真实 1.5 Beta 导入活动和赛果副本，原存档保持完整')
}
async function feedback(){
 await open();
 await fill('homeNames','甲 男 2\n乙 男 3\n丙 男 3.5\n丁 男 4.5');
 await sel('homePref','challenge');await click('fromHome');
 await click('nav:settings');await p.locator('#factors summary').click();await p.uncheck('#adapt');await click('saveSettings');
 await click('nav:schedule');await sel('planN',3);await click('generate');
 await action('lock:2').waitFor();await click('lock:2');
 const init=await state();
 await click('nav:live');await click('startAll');await finish(21,19);
 const close=await state();assert.equal(close.plan.length,2);
 const sig=g=>g.teams.map(a=>a.slice().sort().join()).sort().join('/');
 assert.equal(sig(close.plan[0].games[0]),sig(close.history[0]));
 await click('nav:schedule');await click('scheduleView:all');await click('hscore:1');await fill('score1',8);await click('histSave:1');
 const after=await state();
 assert.notEqual(sig(after.plan[0].games[0]),sig(close.history[0]));
 assert.deepEqual(after.plan[1].games,init.plan[2].games);
 await click('nav:live');await click('undo');
 assert.deepEqual((await state()).plan,close.plan);
 assert.deepEqual((await state()).history[0].score,[21,19]);
 await click('nav:schedule');await click('editPlan:0:0');
 await click('swapSave:0:0');assert.ok((await state()).plan[0].locked);
 await click('hscore:1');await fill('score1',8);await click('histSave:1');
 assert.deepEqual((await state()).plan[0].games,close.plan[0].games);
 await click('nav:live');await click('startAll');await visible('确认再次对阵');assert.deepEqual((await state()).running,{});
 await click('confirmed');assert.equal(sig((await state()).running[0]),sig(close.history[0]));
 mark('21 比 19 允许重赛，改为 21 比 8 后重排、保留锁定、撤销恢复、手排重赛开场确认')
}
async function manual(){
 await open();
 await fill('homeNames','甲、乙、丙、丁、戊、己、庚、辛、壬、癸、十一、十二');
 await click('fromHome');await click('nav:settings');await sel('flow','free');await click('saveSettings');
 await click('swap:1');const a=await p.inputValue('#mA0'),b=await p.inputValue('#mB0');
 await sel('mA0',b);await sel('mB0',a);await click('swapSave:-1:1');
 const keep=(await read()).preview.find(row=>row.c===1);
 assert.equal(keep.teams[0][0],+b);await click('start:0');await finish(21,8,0);
 assert.deepEqual((await read()).preview.find(row=>row.c===1),keep);
 await p.reload();await click('start:1');
 assert.deepEqual((await state()).running[1].teams,keep.teams);
 mark('独立场地手动换人，另一场开赛与完赛、刷新后仍保留已确认的对阵')
}
async function large(){
 await open(390);
 const raw=Array.from({length:20},(_,i)=>'球友'+(i+1)+' 男 '+(2+i%5*.5)).join('\n');
 await fill('homeNames',raw);await click('choose:auto');await sel('homePref','even');
 await click('fromHome');assert.equal((await state()).players.length,20);
 await click('nav:schedule');await sel('planN',30);p.setDefaultTimeout(24000);
 const begin=Date.now();await click('generate');await action('lock:0').waitFor();
 const elapsed=Date.now()-begin,plan=(await state()).plan;
 assert.equal(plan.length,30);assert.equal(plan.flatMap(r=>r.games).length,180);
 for(const row of plan){
   const ids=row.games.flatMap(g=>g.teams.flat());
   assert.equal(ids.length,new Set(ids).size)
 }
 await overflow('20 人长赛程');await click('nav:live');await click('startAll');
 assert.equal(Object.keys((await state()).running).length,6);
 await p.reload();await click('nav:stats');await p.locator('#analysis summary').click();await p.locator('#analysisBody table').first().waitFor();
 await overflow('20 人分析');
 mark('20 人 6 场自动、30 轮 180 场、进行中刷新及分析，生成及显示赛程 '+elapsed+' 毫秒')
}
async function forty(){
 await open(360);
 const names=Array.from({length:40},(_,i)=>'羽友'+(i+1)+' 男 '+(2+i%4*.5)).join('\n');
 await fill('homeNames',names.split('\n').slice(0,20).join('\n'));
 await click('choose:singles6');await visible('每轮 12 人上场');await click('choose:free');
 await fill('homeNames',names+'\n多一名');await visible('最多 40 名球员');
 await fill('homeNames',names);await visible('每轮 24 人上场，16 人轮休');await snap('forty');
 await click('new');assert.equal(await p.inputValue('#newCount'),'40');assert.equal(await p.inputValue('#newCourts'),'6');await click('saveQuick');
 await sel('homePref','even');await click('fromHome');
 const s=await state();assert.equal(s.players.length,40);assert.equal(s.cfg.courts.length,6);
 assert.equal(s.cfg.pref,'even');
 await overflow('40 人现场');await snap('fortyLive');
 await click('nav:players');await visible('已满 40 人');await overflow('40 人名单');
 await click('nav:settings');await p.locator('.ruleMenu>summary').click();await click('saveTpl');await p.check('#withRoster');await click('commitTpl');await p.reload();
 assert.equal((await read()).templates[0].roster.length,40);
 await click('nav:schedule');await sel('planN',30);p.setDefaultTimeout(16000);
 const start=Date.now();await click('generate');await action('lock:29').waitFor();const elapsed=Date.now()-start;
 const plan=(await state()).plan;assert.equal(plan.length,30);
 const loads=Array(41).fill(0),runs=loads.slice();
 for(const row of plan){
   const ids=new Set(row.games.flatMap(g=>g.teams.flat()));
   assert.equal(ids.size,24);assert.equal(row.games.length,6);
   for(let i=1;i<=40;i++){loads[i]+=ids.has(i);runs[i]=ids.has(i)?runs[i]+1:0;assert(runs[i]<=2)}
   if(row.round%5===0)assert(loads.slice(1).every(x=>x===row.round*3/5))
 }
 await overflow('40 人预排');await snap('fortyPlan');
 await click('nav:live');await click('startAll');await p.reload();
 assert.equal((await state()).wave.bench.length,16);assert.equal(Object.keys((await state()).running).length,6);
 await finish(21,17,5);await click('nav:stats');await click('statsTab:pairs');await overflow('40 人关系矩阵');
 await click('exportMenu');const save=p.waitForEvent('download');await click('backup');
 const copy=fs.readFileSync(await (await save).path());
 await open(390);const pick=p.waitForEvent('filechooser');await click('import');
 await (await pick).setFiles({name:'40.json',mimeType:'application/json',buffer:copy});await click('confirmed');
 await p.reload();const restored=await state();assert.equal(restored.players.length,40);
 assert.equal(restored.plan.length,29);assert.equal(restored.history.length,1);assert.equal(Object.keys(restored.running).length,5);
 await open(320);await click('templates:home');await click('choose:full36');await click('numbered');
 await visible('每 3 轮每人打 2 场');await click('fromHome');assert.equal((await state()).players.length,36);
 await open(390);await click('templates:home');await click('choose:full40');await click('numbered');await click('fromHome');
 assert.equal((await state()).players.length,40);
 mark('36/40 人模板、超限、六片双打、40 人备份、统计矩阵及存档通过，生成并显示 180 场 '+elapsed+' 毫秒')
}
async function fullCycle(){
 for(const n of [20,40]){
  const count=n*(n-1)/2;
  await open(320);p.setDefaultTimeout(24000);await click('choose:four');
  await fill('homeNames',Array.from({length:n},(_,i)=>'球友'+(i+1)).join('、'));
  await visible('预计 '+count+' 场');await click('fromHome');await click('nav:schedule');
  assert.equal(await p.inputValue('#planN'),String(count));
  await overflow('全循环 '+count+' 场');await click('generate');await action('lock:'+(count-1)).waitFor();
  const plan=(await state()).plan;assert.equal(plan.length,count);
  assert.equal(new Set(plan.map(q=>q.games[0].teams.flat().sort().join())).size,count);
  await overflow(count+' 场长赛程');await p.reload();
  assert.equal((await state()).plan.length,count);
  await click('startAll');await finish(21,19);await click('nav:schedule');await click('scheduleView:all');
  assert.equal(await p.inputValue('#planN'),String(count-1));
  await click('exportMenu');const save=p.waitForEvent('download');await click('csv:games');
  const content=fs.readFileSync(await (await save).path(),'utf8').trim();
  assert.equal(content.split(/\r?\n/).length,count+1);
  mark(n+' 人单场单打一次预排 '+count+' 场，全部唯一，完赛、刷新、剩余进度与完整导出')
 }
}
async function portable(){
 const dir=fs.mkdtempSync(path.resolve('output','portable-'));
 const target=path.join(dir,'BRT-v1.6.3-beta.html');
 fs.copyFileSync('../BRT-v1.6.3-beta.html',target);
 try{
   await open(375,pathToFileURL(target).href);
   assert.equal(fs.readdirSync(dir).length,1);
   const outside=[];
   p.on('request',r=>{if(r.url().startsWith('file:')&&r.url()!==pathToFileURL(target).href)outside.push(r.url())});
   await click('trial');
   for(let j=0;j<9;j++){
     await click('startAll');
     if(j===3||j===7)await p.reload();
     const game=(await state()).running[0];
     assert.ok(game);assert.equal(game.rnd,j+1);
     const points=game.teams[0].includes(1)?[21,8]:game.teams[1].includes(1)?[8,21]:[19,21];
     await finish(...points);
     assert.equal((await state()).history.length,j+1)
   }
   await p.reload();
   const s=await state(),partners=new Set(),rivals=new Set(),top=[];
   for(const g of s.history){
     for(const q of g.teams)partners.add(q.slice().sort().join('-'));
     for(const i of g.teams[0])for(const j of g.teams[1])rivals.add([i,j].sort().join('-'));
     if(g.teams.flat().includes(1))top.push(g.teams.find(q=>!q.includes(1)).filter(id=>[2,3,4].includes(id)).length)
   }
   assert.equal(partners.size,15);assert.equal(rivals.size,15);
   assert.equal(top.length,6);assert.ok(top.every(n=>n>=1));assert.ok(top.filter(n=>n===2).length>=2);
   assert.ok(s.players.every(q=>q.games===6&&q.skips===3&&q.peak===2));
   await click('nav:schedule');await click('scheduleView:all');
   await visible('全部完赛');assert.equal(await p.locator('.fixture.done').count(),9);
   await click('nav:stats');await p.locator('#analysis summary').click();
   await p.locator('#analysisBody .comparison').first().waitFor();
   assert.deepEqual(await p.locator('.labMeasures b').allTextContents(),['100%','100%','33%','67%']);
   await snap('played');assert.deepEqual(outside,[]);
   mark('单文件从空目录运行，真实点击 9 轮、记分与刷新，6 上 3 休，15 对搭档和 15 对对手，赛后分析一致')
 }finally{
   await ctx.close();ctx=null;
   fs.unlinkSync(target);fs.rmdirSync(dir)
 }
}
async function checkFactorTitle(){
 await sel('pref','even');const head=p.locator('#factors>summary');
 for(const expanded of [false,true]){
   if(expanded)await sel('pref','custom');
   const box=await head.evaluate(el=>{
     const row=el.getBoundingClientRect(),range=document.createRange();
     range.selectNodeContents(el);
     const text=range.getBoundingClientRect();
     return {open:el.parentElement.open,height:row.height,left:text.left-row.left,
       right:parseFloat(getComputedStyle(el).paddingRight),top:text.top-row.top,bottom:row.bottom-text.bottom}
   });
   assert.equal(box.open,expanded);
   assert(box.height>=44&&box.left>=12&&box.right>=12&&Math.min(box.top,box.bottom)>=6
     &&Math.abs(box.top-box.bottom)<=3,'高级匹配设置标题间距 '+JSON.stringify(box))
 }
}
async function layouts(){
 let tests=0;
 for(const width of [320,360,390,430,768,1024,1440]){
   await open(width);await overflow('home');tests++;
   await click('trial');await overflow('trial');tests++;
   for(const page of ['players','schedule','settings','stats']){
     await click('nav:'+page);
     if(page==='schedule')await click('scheduleView:all');
     if(page==='settings'){await checkFactorTitle();await p.reload();await click('nav:settings')}
     if(page==='stats'){await p.locator('#analysis summary').click();await p.locator('#analysisBody .comparison').first().waitFor();await visible('试排不会修改活动')}
     await overflow(page);tests++;
     if(width===360&&page==='settings')await snap('advanced')
   }
 }
 mark(tests+' 个页面宽度检查')
}
(async()=>{
 browser=await chromium.launch({headless:true,channel:'msedge'});console.log(browser.version());
 try{
  for(const fn of [daily,unchanged,betaImport,play,singles,multi,isolation,quick,feedback,manual,large,forty,fullCycle,portable,layouts]){
   if(process.argv[2]&&fn.name!==process.argv[2])continue;
   try{await fn()}catch(e){
    console.error(fn.name,e.stack);errors.push(fn.name+e.message);if(p){console.error((await doc()).slice(-400));await snap('failed-'+fn.name)}
   }
  }
 }finally{await browser.close()}
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);mark('离线运行，无页面异常或外部请求')
})().catch(e=>{console.error(e);process.exitCode=1})
