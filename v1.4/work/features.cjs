'use strict';
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const which=process.argv[2]||'edge',browserLib=require('playwright-core');
const output=path.resolve('output/playwright'),suffix='-'+which,store=process.env.LAN_URL?'yuqiu.rotate.v1.2':'yuqiu.rotate.v1.4';
const fileURL=pathToFileURL(path.resolve('../BRT-v1.4.html')).href;
const httpURL=process.env.LAN_URL,appUrl=httpURL||fileURL;
const failures=[],success=[];let b,p,ctx;
const legacy=pathToFileURL(path.resolve('../../v1.0/BRT-v1.0.html')).href;
const mixedNames='小林、小雨、陈可、周宁、夏禾、阿杰';
const formatted='#接龙\n周末双打 羽毛球馆 19-21点\n1. 小林 男 3.5\n2. 小雨 女 中羽 2.5\n3. 陈可 男 闪动4\n4. 周宁 男 国二@7.5\n5. 夏禾 女 闪动L3@3.3\n6. 阿杰 男 国家一级运动员';
const loc=a=>p.locator('[data-act="'+a+'"]:visible').first();
const click=async a=>await loc(a).click();
const value=async(id,v)=>await p.locator('#'+id).fill(String(v));
const pick=async(id,v)=>await p.locator('#'+id).selectOption(String(v));
const saved=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),store);
const state=async()=>(await saved()).current;
const text=sel=>p.locator(sel).first().innerText();
const modal=async()=>!!(await p.locator('dialog[open]').count());
const snap=async name=>p.screenshot({path:path.join(output,name+suffix+'.png'),animations:'disabled'});
const chooseFile=async(a,name,contents,mime='text/plain')=>{
  const wait=p.waitForEvent('filechooser');await click(a);
  await (await wait).setFiles({name,mimeType:mime,buffer:Buffer.from(contents)});
};
async function download(a){
 const wait=p.waitForEvent('download');await click(a);
 const f=await wait;const buf=fs.readFileSync(await f.path());return buf
}
const mark=msg=>{success.push(msg);console.log('PASS',which,msg)};
async function fresh(options={},init){
 if(ctx)await ctx.close();
 ctx=await b.newContext({viewport:{width:390,height:844},offline:!httpURL,locale:'zh-CN',isMobile:true,hasTouch:true,acceptDownloads:true,...options});
 if(init)await ctx.addInitScript(init);
 p=await ctx.newPage();p.setDefaultTimeout(httpURL?12000:3900);
 if(httpURL)p.setDefaultNavigationTimeout(45000);
 p.on('pageerror',e=>failures.push('runtime '+e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(appUrl).origin)failures.push('external '+r.url())});
 await p.goto(appUrl)
}
async function startEnd(){
 await click('startAll');if(await modal())await click('confirmed');
 await click('endAll');if(await loc('confirmed').count())await click('confirmed');else await click('finishScore:0')
}
async function startup(){
 await fresh();
 assert.equal(await p.locator('#homeNames').inputValue(),'');
 assert.equal(await p.locator('.field').count(),0);
 assert.equal(await p.locator('#boot').count(),0);
 assert.equal(await saved(),null);
 await click('fromHome');assert.match(await text('#homeProblem'),/名单/);
 await click('choose:six');await value('homeNames',mixedNames);
 await p.reload();assert.equal(await p.locator('#homeNames').inputValue(),mixedNames);
 assert.equal(await loc('choose:six').getAttribute('aria-pressed'),'true');
 await click('fromHome');await click('gender:1:F');await click('gender:4:F');await snap('gender');
 await click('genderContinue');let v=await state();
 assert.deepEqual(v.players.map(q=>q.sex),['M','F','M','M','F','M']);
 assert.deepEqual(v.cfg.courts[0].d,['MM','XX']);assert.equal(v.history.length,0);
 await click('nav:schedule');await pick('planN',9);await click('generate');
 assert.equal((await state()).plan.length,9);
 await click('nav:live');for(let i=0;i<9;i++)await startEnd();
 v=await state();assert.ok(v.players.every(q=>q.games===6&&q.peak<=2&&q.skips===3));
 assert.equal(new Set(v.history.flatMap(g=>g.teams.map(t=>t.sort().join('-')))).size,14);
 await p.reload();assert.equal((await state()).round,10);assert.equal(await p.locator('.field').count(),1);
 mark('空白首页、草稿恢复、点选性别、4男2女9轮实打、14对搭档、刷新恢复');
 await click('home');await click('choose:four');await click('numbered');await click('fromHome');
 assert.equal((await state()).players.length,4);assert.equal((await state()).cfg.courts[0].mode,'s');
 for(let i=0;i<6;i++)await startEnd();
 v=await state();assert.ok(v.players.every(q=>q.games===3));
 assert.equal(new Set(v.history.map(g=>g.teams.flat().sort().join('-'))).size,6);
 await click('library');await click('openArchive:0');assert.equal((await state()).history.length,9);
 mark('4人单打6轮、切回上一活动');
}
async function ratings(){
 await fresh();
 await value('homeNames',formatted);assert.equal(await text('#found'),'6 人');await click('choose:six');await click('fromHome');
 let v=await state();
 assert.deepEqual(v.players.map(q=>q.skill),[3.5,2.5,0,7.5,3.3,0]);
 assert.deepEqual(v.players.map(q=>q.rating?.value||null),[null,null,'L4','二级运动员','L3','一级运动员']);
 await click('nav:players');assert.match(await text('#main'),/小雨/);
 await click('edit:2');await value('plevel','2.55');await click('saveP:2');assert.match(await text('#formError'),/一位小数/);
 await value('plevel','10.1');await click('saveP:2');assert.match(await text('#formError'),/1～10/);
 await value('plevel','3.7');await click('saveP:2');assert.equal((await state()).players[1].skill,3.7);
 await click('edit:1');await pick('ptype','sd');assert.equal(await p.locator('#pflash option').count(),17);
 await pick('pflash','L6.5');assert.match(await text('#flashDesc'),/实战/);await snap('flash');
 await pick('pflash','L4.5');await value('prefScore','4.1');await click('saveP:1');
 await click('edit:3');await pick('ptype','pro');await pick('ppro','国际级运动健将');await value('prefScore',9.7);await snap('pro');await click('saveP:3');
 await click('edit:6');await pick('ptype','zy');await value('plevel','');await click('saveP:6');
 await p.reload();v=await state();
 assert.equal(v.players[0].rating.value,'L4.5');assert.equal(v.players[0].skill,4.1);assert.equal(v.players[2].rating.value,'国际级运动健将');assert.equal(v.players[2].skill,9.7);assert.equal(v.players[5].skill,0);assert.equal(v.players[5].rating,null);
 await click('nav:players');await click('batch');await value('raw','小球 女 2.5 双 否\n小叶 男 闪动 2.3');await click('batchSave:batch');assert.match(await text('#formError'),/闪动/);
 await value('raw','小球 女 2.5 双 否\n小叶 男 L7.5');await click('batchSave:batch');assert.match(await text('#formError'),/闪动/);
 await value('raw','小球 女 2.5 双 否\n小叶 男 L0.5');await click('batchSave:batch');
 v=await state();assert.equal(v.players[6].play,'d');assert.equal(v.players[6].insert,false);assert.equal(v.players[7].rating.value,'L0.5');
 await click('nav:stats');await click('exportMenu');
 let sheet;
 if(which==='edge'){
   sheet=(await download('csv:stats')).toString();assert.match(sheet,/国际级运动健将/);assert.match(sheet,/闪动 L4.5/);
 }else await click('close');
 await click('library');await click('textBackup');const data=await p.locator('#backupText').inputValue();
 await click('close');await click('library');await click('textImport');await value('importText',data);await click('loadText');await click('confirmed');
 assert.equal((await state()).players[2].skill,9.7);assert.equal((await state()).players[2].rating.value,'国际级运动健将');
 if(sheet){
   const before=(await state()).players;
   await click('home');await chooseFile('homeFile','统计表.csv',sheet,'text/csv');await p.locator('#found').filter({hasText:'8 人'}).waitFor();await click('fromHome');
   const compare=person=>[person.name,person.sex,person.skill,person.rating,person.play,person.insert];
   assert.deepEqual((await state()).players.map(compare),before.map(compare));
 }
 mark('微信接龙、中羽小数精度、闪动、专业评级、改动及文本备份往返');
}
async function templates(){
 await fresh({viewport:{width:360,height:800}});
 await click('choose:six');await value('homeNames',formatted);await click('fromHome');
 await startEnd();await click('nav:players');await click('rules');await pick('ra',1);await pick('rb',2);await pick('rule','wish');await click('addRule');await click('close');
 await click('nav:settings');await pick('pref','skill');await pick('fair','time');await p.locator('details.advanced summary').first().click();await pick('max','2');await value('mins',7);
 await click('saveTpl');await value('templateName','周二混双夜');await p.locator('#withRoster').check();await snap('save-template');await click('commitTpl');
 let t=(await saved()).templates[0];
 assert.equal(t.cfg.max,2);assert.equal(t.cfg.fair,'time');assert.equal(t.roster[1].skill,2.5);assert.equal(t.ties[0].type,'wish');
 assert.equal((await state()).cfg.max,3);
 await click('saveSettings');await click('home');await p.reload();assert.equal(await loc('reuse:'+t.id).count(),1);
 await click('reuse:'+t.id);let v=await state();
 assert.equal(v.cfg.max,2);assert.equal(v.history.length,0);assert.equal(v.started,0);assert.equal(v.round,1);assert.equal(v.cfg.pref,'skill');assert.equal(v.cfg.mins,7);
 assert.equal(v.players[3].rating.value,'二级运动员');assert.equal(v.rules['1-2'],'wish');
 assert.equal((await saved()).archive[0].history.length,1);
 await click('liveMore');await click('saveTpl');await value('templateName','周二混双夜');await click('commitTpl');assert.match(await text('#formError'),/同名/);
 await value('templateName','仅存规则');await click('commitTpl');const t2=(await saved()).templates[0];assert.equal(t2.roster,undefined);
 await click('home');await value('homeNames','甲 男、乙 男、丙 男、丁 男、戊 女、己 女');await click('templates:home');await click('choose:'+t2.id);await click('fromHome');
 v=await state();assert.equal(v.players[0].name,'甲');assert.equal(v.cfg.pref,'skill');assert.equal(v.cfg.max,2);assert.equal(Object.keys(v.rules).length,0);
 await click('nav:settings');await click('templates:settings');await click('applyTpl:four');assert.equal(await p.locator('#cm0').inputValue(),'s');
 await click('saveSettings');assert.equal((await state()).cfg.courts[0].mode,'s');assert.equal((await state()).players[3].name,'丁');
 await click('home');await click('templates:home');await click('templateMore:'+t.id+':home');await click('retitleTpl:'+t.id+':home');await value('tplLabel','周二常打');await click('renameTpl:'+t.id+':home');
 assert.match(await text('.dialogbody'),/周二常打/);
 if(which==='edge'){
   await click('templateMore:'+t.id+':home');const file=await download('tplDownload:'+t.id);assert.equal(JSON.parse(file).template.roster.length,6);
   await click('templates:home');await chooseFile('importTpl:home','模板.json',file,'application/json');await click('confirmed');
   assert.equal((await saved()).templates.length,3);await click('templates:home');
 }
 await click('templateMore:'+t.id+':home');await click('removeTpl:'+t.id+':home');await click('confirmed');assert.equal((await saved()).templates.some(q=>q.id===t.id),false);
 mark('保存含名单和仅规则模板、重名检查、一键复用、套用、改名、删除、历史隔离');
}

async function files(){
 await fresh();
 const csv='姓名,性别,评级体系,等级,参与意愿,接受临时单打,本局参考分\n甲,男,中羽,3.5,双,否,\n乙,女,运动员等级,国一,单双,是,8.5\n丙,男,闪动,4.0,单双,是,\n丁,女,中羽,2.5,单双,是,';
 await chooseFile('homeFile','名单.csv',csv,'text/csv');
 await p.locator('#found').filter({hasText:'4 人'}).waitFor();
 await click('fromHome');let v=await state();assert.equal(v.players[0].skill,3.5);assert.equal(v.players[1].skill,8.5);assert.equal(v.players[2].rating.value,'L4');assert.equal(v.players[3].skill,2.5);
 await click('home');await chooseFile('homeFile','名单.txt',formatted);await p.locator('#found').filter({hasText:'6 人'}).waitFor();
 await click('fromHome');assert.equal((await state()).players[3].skill,7.5);
 await click('home');await click('choose:six');await value('homeNames','一男 男、二男 男、三男 男、四男 男、五男 男、一女 女');
 await click('fromHome');assert.match(await text('.dialogbody'),/男双对混双/);await click('close');assert.equal((await state()).players[0].name,'小林');
 await value('homeNames','甲,乙,丙,甲');await click('fromHome');assert.match(await text('#homeProblem'),/重复/);
 await value('homeNames','甲,乙,丙');await click('fromHome');assert.match(await text('#homeProblem'),/至少/);
 await value('homeNames','甲 男 10.8\n乙\n丙\n丁');assert.match(await text('#homeProblem'),/中羽等级/);
 const wrong=await state();wrong.players[0].skill=2.57;
 await chooseFile('homeFile','bad.json',JSON.stringify({format:'羽球轮转助手-1.1',activity:wrong}),'application/json');
 await p.locator('#toast').filter({hasText:'无法导入'}).waitFor();assert.equal((await state()).players[0].skill,3.5);
 await value('homeNames','<b>A</b> 男 3.5\n阿里\n小六\n阿奇');await click('choose:free');await click('fromHome');
 assert.equal((await state()).players[0].name,'<b>A</b>');assert.equal(await p.locator('.athlete b b').count(),0);
 mark('CSV和TXT导入、5男1女提示、重名、非法评级及异常备份拒绝、昵称按文本呈现');
}
async function migration(){
 if(httpURL)return;
 await fresh();
 await p.goto(legacy);const old=await p.evaluate(()=>localStorage.getItem('yuqiu.rotate.v1'));
 if(!old)throw Error('1.0 未生成测试数据');
 const v=JSON.parse(old).current;
 await click('startAll');await click('score:0');await value('score0','21');await value('score1','18');await click('finishScore:0');await click('endAll');await click('finishScore:1');
 const current=await p.evaluate(()=>localStorage.getItem('yuqiu.rotate.v1'));
 const oldData=JSON.parse(current).current;
 const json=JSON.stringify({format:'羽球轮转助手-1',activity:oldData,preview:null});
 assert.equal(v.version,1);await p.goto(fileURL);
 await chooseFile('import','旧版.json',json,'application/json');await click('confirmed');
 const newData=await state();
 assert.equal(newData.version,11);assert.equal(newData.players.length,12);assert.equal(newData.history.length,2);
 assert.deepEqual(newData.history[0].score,[21,18]);assert.equal(newData.demo,false);
 await p.reload();assert.equal((await state()).history.length,2);await p.goto(legacy);
 assert.equal(await p.evaluate(()=>localStorage.getItem('yuqiu.rotate.v1')),current);
 mark('真实1.0数据迁移、历史比分保留、1.0本地存档未改写');
}
async function fallback(){
 await fresh({javaScriptEnabled:false});assert.match(await text('#boot'),/简易轮转|简易模式|排场脚本/);assert.equal(await p.locator('#homeNames').count(),0);
 await snap('preview-only');
 await fresh({userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 MicroMessenger/8.0.55'},()=>{
   Object.defineProperty(window.HTMLDialogElement.prototype,'showModal',{value:undefined,configurable:true});
 });
 await click('help');
 if(httpURL&&which==='edge'){
   const d=p.waitForEvent('download');await p.locator('#offlineCopy').click();
   const item=await d;assert.ok(fs.readFileSync(await item.path()).equals(fs.readFileSync(path.resolve('../BRT-v1.4.html'))));
 }else if(!httpURL)assert.equal(await p.locator('#offlineCopy').count(),0);
 await click('wechat');assert.match(await text('.dialogbody'),/微信/);
 await click('close');await click('choose:four');await click('numbered');await click('fromHome');await click('startAll');
 await click('library');await click('backup');assert.equal(await p.locator('#backupText').count(),1);
 const obj=JSON.parse(await p.locator('#backupText').inputValue());assert.equal(obj.activity.running[0].teams[0].length,1);
 await click('close');await click('liveMore');await click('exportMenu');await click('picture:live');
 assert.ok(await p.locator('img.preview').evaluate(x=>x.src.startsWith('data:image/png')));
 mark('禁用脚本提示、模拟微信标识、缺少原生弹窗时回退、文本备份及对阵图片');
}
async function collection(){
 await fresh();await click('choose:six');await value('homeNames',formatted);await click('fromHome');await startEnd();
 await click('liveMore');await click('saveTpl');await value('templateName','六人夜场');await p.locator('#withRoster').check();await click('commitTpl');
 await click('home');await click('choose:four');await click('numbered');await click('fromHome');
 await click('startAll');await click('score:0');await value('score0','15');await value('score1','13');await click('saveScore:0');
 const set=await saved();
 assert.equal(set.archive.length,1);assert.equal(set.templates.length,1);
 await click('library');await p.locator('#modal .guide summary').click();await click('collection:text');
 const txt=await p.locator('#backupText').inputValue(),data=JSON.parse(txt);
 assert.equal(data.templates.length,1);assert.equal(data.current.players.length,4);assert.equal(data.archive[0].players[2].rating.value,'L4');
 if(which==='edge')assert.deepEqual(JSON.parse((await download('downloadBackup')).toString()),data);
 await fresh();await click('library');await click('textImport');await value('importText',txt);await click('loadText');await click('confirmed');await p.reload();
 const restored=await saved();
 assert.notEqual(restored.current.id,set.current.id);assert.notEqual(restored.archive[0].id,set.archive[0].id);
 assert.deepEqual(restored.current.running[0].score,[15,13]);assert.equal(restored.current.running[0].start,set.current.running[0].start);
 assert.equal(restored.templates.length,1);assert.equal(restored.archive[0].history.length,1);
 await click('endAll');await click('finishScore:0');
 await click('library');await click('textImport');await value('importText',txt);await click('loadText');
 assert.match(await text('#modal'),/相同模板跳过 1 个/);await click('close');
 const corrupt=JSON.parse(txt);
 corrupt.current.running[1]=JSON.parse(JSON.stringify(corrupt.current.running[0]));
 corrupt.current.running[1].c=1;corrupt.current.cfg.courts.push(corrupt.current.cfg.courts[0]);
 await click('library');await click('textImport');await value('importText',JSON.stringify(corrupt));await click('loadText');
 assert.match(await text('#formError'),/重复上场/);await click('close');
 assert.equal((await state()).history.length,1);
 data.current=null;data.archive=[];data.templates[0].roster[0].skill=5.7;
 await click('library');await click('textImport');await value('importText',JSON.stringify(data));await click('loadText');
 assert.match(await text('#modal'),/自动改名 1 个/);await click('confirmed');
 assert.equal((await saved()).templates.length,2);assert.equal((await state()).history.length,1);
 await click('home');const id=(await saved()).templates[0].id;
 await click('templates:home');await click('templateMore:'+id+':home');await click('removeTpl:'+id+':home');await click('confirmed');await click('close');
 assert.equal(await loc('reuse:'+id).count(),0);
 mark('跨浏览器资料整包、计时和比分恢复、模板去重与改名、拒绝冲突备份、常用列表同步');
}
async function unusual(){
 await fresh();await click('choose:six');await click('numbered');await click('fromHome');await click('startAll');
 const first=await state(),id=first.wave.bench[0];
 await click('nav:players');await click('edit:'+id);await click('deleteP:'+id);await click('confirmed');
 await p.reload();assert.equal((await state()).players.length,5);assert.equal((await state()).wave.bench.length,1);assert.equal(await p.locator('.field').count(),1);
 await click('endAll');await click('finishScore:0');assert.equal((await state()).history.length,1);
 await fresh();await p.evaluate(key=>localStorage.setItem(key,'{bad'),store);await p.reload();assert.match(await text('#banner'),/无法完整读取/);
 await value('homeNames','甲、乙、丙、丁');assert.equal(await p.evaluate(key=>localStorage.getItem(key),store),'{bad');
 await fresh();const second=await ctx.newPage();await second.goto(appUrl);await value('homeNames','甲、乙、丙、丁');
 await second.locator('#banner').filter({hasText:'另一窗口'}).waitFor();await second.locator('#homeNames').fill('A、B、C、D');
 assert.equal((await saved()).home.raw,'甲、乙、丙、丁');await second.close();
 mark('首局移除候场人员再刷新、损坏存档和多窗口覆盖保护');
}
async function custom(){
 await fresh();await click('new');await pick('newCount','20');await pick('newCourts','6');await pick('newMode','a');await pick('newFlow','free');
 await click('saveQuick');await p.reload();await click('numbered');await click('fromHome');let v=await state();assert.equal(v.cfg.courts.length,6);
 assert.equal(v.cfg.mode,'free');assert.equal(v.players.length,20);await click('startAll');assert.equal(Object.keys((await state()).running).length,6);
 await p.reload();await click('endAll');await click('confirmed');await click('nav:settings');await click('templates:settings');await click('applyTpl:split');
 await click('saveSettings');assert.deepEqual((await state()).cfg.courts.map(c=>c.mode),['d','s']);
 mark('自定义20人6场、单场独立、设置草稿刷新恢复、活动切换为单双并开');
}
(async()=>{
 b=await (which==='edge'?browserLib.chromium.launch({headless:true,channel:'msedge'}):browserLib.webkit.launch({headless:true}));
 const version=b.version();
 try{
   for(const fn of [startup,ratings,templates,files,migration,fallback,custom,collection,unusual]){
     if(process.argv[3]&&process.argv[3]!==fn.name)continue;
     try{await fn()}catch(e){
       failures.push([fn.name,e.stack]);console.error('FAIL',fn.name,e.message);
       try{console.error((await text('body')).slice(-300));await snap('fail-'+fn.name)}catch{}
     }
   }
 }finally{await b.close()}
 const summary={version,which,mode:httpURL?'http':'file',success,failures};
 fs.writeFileSync('features-'+which+(httpURL?'-http':'')+'.json',JSON.stringify(summary,null,2));
 if(failures.length){console.log('Failures',failures.length);process.exitCode=1}
})().catch(e=>{console.error(e);process.exitCode=1})
