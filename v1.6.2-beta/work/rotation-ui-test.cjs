'use strict';
const chooseMode=require('./choose-mode.cjs');
// Run this against the packaged file or the published site. Synthetic players only.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const out='output/rotation';fs.mkdirSync(out,{recursive:true});
const base='https://mrzhou-s.github.io/badminton-rotation-tool/',published=process.argv.includes('--public');
const source=v=>published?base+'BRT-v'+v+'.html':pathToFileURL(path.resolve('../../v'+v+'/BRT-v'+v+'.html')).href;
const act=(p,k)=>p.locator('[data-act="'+k+'"]:visible').first().click();
const bar=(p,i)=>p.locator('[data-factor="'+i+'"]');
const read=(p,v='1.6.2-beta')=>p.evaluate(v=>JSON.parse(localStorage.getItem('yuqiu.rotate.v'+v)).current,v);
async function visit(b,v,width){
 const isMobile=width<600;
 const c=await b.newContext({isMobile,hasTouch:isMobile,viewport:{width,height:850},locale:'zh-CN',offline:!published});
 const p=await c.newPage();p.setDefaultTimeout(6000);
 p.on('pageerror',e=>{throw e});
 await p.goto(source(v),{waitUntil:'domcontentloaded',timeout:40000});
 return p
}
async function weights(p){
 const a=await p.locator('[data-factor]').evaluateAll(els=>els.map(e=>[+e.value,e.nextElementSibling.textContent,e.getAttribute('aria-valuetext')]));
 assert.equal(a.length,4);
 for(const [v,n,aria] of a){assert.equal(n,v+'%');assert.equal(aria,v+'%')}
 const list=a.map(v=>v[0]);assert.equal(list.reduce((s,x)=>s+x,0),100);
 assert.equal(await p.textContent('#weightTotal'),'100%');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 return list
}
async function old(p,v){
 await act(p,'trial');await act(p,'nav:settings');await p.selectOption('#pref','social');await p.click('#factors summary');
 await bar(p,0).press('Home');for(let i=0;i<5;i++)await bar(p,0).press('PageUp');
 const slider=await bar(p,0).inputValue(),text=await p.locator('.factor output').first().textContent();
 assert.equal(slider,'50');assert.equal(text,'63%');
 console.log('REPRO',v,slider,text);
 await act(p,'saveSettings');await act(p,'nav:settings');
 await p.locator('details').filter({hasText:'活动管理'}).locator('summary').first().click();
 const file=p.waitForEvent('download');await act(p,'backup');
 const buffer=fs.readFileSync(await (await file).path()),saved=await read(p,v);
 await p.goto(source('1.6.2-beta'),{waitUntil:'domcontentloaded',timeout:40000});
 const choose=p.waitForEvent('filechooser');await act(p,'import');
 await (await choose).setFiles({name:'test.json',mimeType:'application/json',buffer});await act(p,'confirmed');
 assert.deepEqual((await read(p)).cfg.weights,[63,37,0,0]);assert.deepEqual(await read(p,v),saved);
 await act(p,'nav:settings');assert.deepEqual(await weights(p),[63,37,0,0]);
 console.log('PASS',v,'custom weights migrate to absolute percentages');
 await p.context().close()
}
async function adjust(p,width){
 await act(p,'trial');await act(p,'nav:settings');await chooseMode(p,'social');await chooseMode(p,'custom');
 assert.deepEqual(await weights(p),[50,50,0,0]);
 const first=bar(p,0);
 await first.scrollIntoViewIfNeeded();
 const rect=await first.boundingBox();
 if(width<600){
  const cdp=await p.context().newCDPSession(p);
  const drag=(type,fraction)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:fraction==null?[]:[{x:rect.x+8+(rect.width-16)*fraction,y:rect.y+rect.height/2}]});
  await drag('touchStart',.7);
  for(const f of [.83,.99,.65,.5]){await drag('touchMove',f);await weights(p)}
  await drag('touchEnd')
 }else{
  await p.mouse.move(rect.x+8+(rect.width-16)*.7,rect.y+rect.height/2);await p.mouse.down();
  await p.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2,{steps:6});await p.mouse.up()
 }
 assert.deepEqual(await weights(p),[50,50,0,0]);
 assert.equal(await p.inputValue('#pref'),'custom');
 await act(p,'restoreFactors');assert.equal(await p.inputValue('#pref'),'custom');assert.deepEqual(await weights(p),[50,50,0,0]);
 await chooseMode(p,'even');await chooseMode(p,'custom');assert.deepEqual(await weights(p),[50,50,0,0]);await act(p,'restoreFactors');
 await first.press('End');assert.deepEqual(await weights(p),[100,0,0,0]);
 await first.press('Home');assert.deepEqual(await weights(p),[0,13,37,50]);
 for(let i=0;i<2;i++)await first.press('PageUp');
 assert.deepEqual(await weights(p),[20,10,30,40]);
 for(let i=0;i<4;i++){
  await bar(p,i).press('ArrowRight');await weights(p);
  await bar(p,i).press('End');assert.equal((await weights(p))[i],100);
  await bar(p,i).press('Home');assert.equal((await weights(p))[i],0)
 }
 await act(p,'restoreFactors');await bar(p,1).press('ArrowRight');
 const save=await weights(p);assert.deepEqual(save,[20,11,30,39]);
 await bar(p,1).blur();
 await p.locator('.matchSelect').screenshot({path:out+'/weights-'+width+'.png',animations:'disabled',style:'#toast,.toast,.bottom,nav{visibility:hidden!important}'});
 await act(p,'saveSettings');await act(p,'confirmed');assert.deepEqual((await read(p)).cfg.weights,save);
 await p.reload();await act(p,'nav:settings');assert.deepEqual(await weights(p),save);
 await p.context().close();
 console.log('PASS',width,'px, native drag, limits, reset, save, reload')
}
async function mixed(p){
 await p.fill('#homeNames','白羽 男\n云杉 女\n竹叶 男\n秋实 女\n星河 男\n青禾 女');
 await act(p,'templates:home');await act(p,'choose:mixed');
 await chooseMode(p,'social',true);assert.equal(await p.textContent('#homeMatching [aria-pressed=true]'),'均匀轮换');await act(p,'fromHome');
 assert.deepEqual((await read(p)).cfg.courts[0].d,['XX']);
 await act(p,'nav:settings');await p.selectOption('#preset0','XX');
 assert.equal(await p.inputValue('#max'),'3');
 await p.locator('#restRules').locator('summary').first().click();
 await p.selectOption('#max','2');assert.match(await p.textContent('#ruleTip'),/两连打上限会固定轮休搭配.*对手.*重复.*3 场/);
 await p.selectOption('#max','3');await act(p,'saveSettings');
 await act(p,'nav:schedule');await p.selectOption('#planN','30');await act(p,'generate');
 await p.locator('[data-act="lock:0"]').first().waitFor();
 const q=await read(p),cnt={};assert.equal(q.plan.length,30);assert.equal(q.cfg.pref,'social');
 const players=Object.fromEntries(q.players.map(x=>[x.id,x.sex]));
 for(const [i,row] of q.plan.entries()){
  for(const t of row.games[0].teams){
   assert.notEqual(players[t[0]],players[t[1]]);
   const k=t.slice().sort().join('-');cnt[k]=(cnt[k]||0)+1
  }
  const values=Object.values(cnt).sort();
  if(i===19)assert.deepEqual(values,[4,4,4,4,4,5,5,5,5]);
  if((i+1)%18===0)assert.deepEqual(values,Array(9).fill((i+1)*2/9));
  if(i===4)assert.equal(values.length,9)
 }
 for(let i=0;i<20;i++){
   await act(p,'nav:live');await act(p,'startAll');await act(p,'endAll');await act(p,'finishScore:0');
   if(i===8)await p.reload();
   if(i===17){
    await p.setViewportSize({width:390,height:1020});
    await act(p,'nav:stats');
    for(const mode of ['pairs','opps']){
      await act(p,'statsTab:'+mode);
      const text=await p.textContent('.matrixSummary');
      if(mode==='opps'){assert.match(text,/同性交手每对 6 次/);assert.match(text,/异性交手每对 4 次/)}
      else {assert.match(text,/搭档每对 4 次/);assert.match(text,/覆盖 9\/9 · 100%　差 0 次/)}
      const rows=await p.locator('.sheet tbody tr').evaluateAll(rows=>rows.map(r=>Array.from(r.cells).slice(1).map(c=>c.innerText)));
      assert.equal(rows.length,6);
      rows.forEach((row,u)=>row.forEach((cell,v)=>assert.equal(cell,u===v?'—':(players[q.players[u].id]!==players[q.players[v].id]?'4':mode==='pairs'?'—':'6'))));
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      for(const width of [320,360,390]){
       await p.setViewportSize({width,height:1020});
       assert(await p.locator('.matrixGrid').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
      }
      await p.evaluate(()=>scrollTo(0,0));
      await p.screenshot({path:out+'/18-'+mode+'.png',fullPage:true,animations:'disabled',style:'#toast,.toast{visibility:hidden!important}'})
    }
   }
 }
 const s=await read(p);assert.deepEqual(s.history.map(g=>g.teams),q.plan.slice(0,20).map(row=>row.games[0].teams));
 assert(s.players.every(x=>x.peak<=3&&[13,14].includes(x.games)));
 await act(p,'nav:stats');await act(p,'statsTab:pairs');
 const counts=await p.locator('.sheet tbody tr').evaluateAll(rows=>rows.flatMap(r=>Array.from(r.cells).slice(1).map(c=>Number(c.innerText))).filter(Number.isFinite));
 assert.deepEqual(counts.sort(),Array(10).fill(4).concat(Array(8).fill(5)));
 await p.setViewportSize({width:480,height:1010});
 await p.screenshot({path:out+'/mixed-stats.png',fullPage:true,style:'#toast,.toast{visibility:hidden!important}'});
 console.log('PASS social, 3+3 XX, 30-round preview, 20 finishes and reload');
 await p.context().close()
}
async function carried(p){
 const b=p.context().browser();
 const prev=await visit(b,'1.5.2',390);
 await prev.fill('#homeNames','白羽 男\n云杉 女\n竹叶 男\n秋实 女\n星河 男\n青禾 女');
 await act(prev,'templates:home');await act(prev,'choose:mixed');await prev.selectOption('#homePref','social');
 await act(prev,'fromHome');await act(prev,'nav:settings');
 await prev.locator('#factors summary').click();
 await bar(prev,0).press('Home');
 for(let i=0;i<5;i++)await bar(prev,0).press('PageUp');
 assert.deepEqual(await weights(prev),[50,50,0,0]);
 await act(prev,'saveSettings');await act(prev,'nav:settings');
 await prev.locator('details').filter({hasText:'活动管理'}).locator('summary').first().click();
 const download=prev.waitForEvent('download');await act(prev,'backup');
 const buffer=fs.readFileSync(await (await download).path());await prev.context().close();
 const choose=p.waitForEvent('filechooser');await act(p,'import');await (await choose).setFiles({name:'old.json',mimeType:'application/json',buffer});await act(p,'confirmed');
 const cfg=(await read(p)).cfg;assert.equal(cfg.pref,'custom');assert.deepEqual(cfg.weights,[50,50,0,0]);
 await act(p,'nav:schedule');await p.selectOption('#planN','18');await act(p,'generate');await p.locator('[data-act="lock:0"]').first().waitFor();
 const s=await read(p),all=s.plan.map(r=>r.games[0].teams);
 for(const a of s.players)for(const b of s.players)if(a.id<b.id){
   const mates=all.filter(g=>g.some(t=>t.includes(a.id)&&t.includes(b.id))).length;
   const rivals=all.filter(g=>g.flat().includes(a.id)&&g.flat().includes(b.id)).length-mates;
   assert.equal(mates,a.sex===b.sex?0:4);assert.equal(rivals,a.sex===b.sex?6:4)
 }
 console.log('PASS 1.5.2 custom 50/50 backup imported and 18 rounds in 1.6.2-beta');
 await p.context().close()
}
async function combined(p){
 await p.fill('#homeNames','白羽 男、云杉 女\n竹叶 男、秋实 女\n星河 男、青禾 男');
 await act(p,'templates:home');await p.locator('#modal [data-act="choose:six"]').click();await chooseMode(p,'social',true);
 assert.match(await p.textContent('#homeHint'),/两位女生/);
 await p.setViewportSize({width:390,height:870});
 await p.screenshot({path:out+'/start.png',fullPage:true,animations:'disabled',style:'#toast,.toast{visibility:hidden!important}'});
 await act(p,'fromHome');await act(p,'nav:schedule');await p.selectOption('#planN','18');await act(p,'generate');
 await p.locator('[data-act="lock:0"]').first().waitFor();
 for(let i=0;i<18;i++){
   await act(p,'nav:live');await act(p,'startAll');await act(p,'endAll');await act(p,'finishScore:0')
 }
 await act(p,'nav:stats');await act(p,'statsTab:opps');
 const text=await p.textContent('.matrixSummary');assert.match(text,/男男交手每对 6 次/);assert.match(text,/男女交手每对 3 次/);assert.match(text,/女女交手每对 12 次/);
 await act(p,'statsTab:pairs');const pair=await p.textContent('.matrixSummary');assert.match(pair,/男男搭档每对 2 次/);assert.match(pair,/男女搭档每对 3 次/);assert.doesNotMatch(pair,/女女搭档/);
 console.log('PASS combined MM + XX, both matrices grouped by eligibility');
 await p.context().close()
}
async function capAndTemplate(p){
 await act(p,'trial');await act(p,'nav:settings');
 await chooseMode(p,'social');await chooseMode(p,'custom');
 assert.deepEqual(await weights(p),[50,50,0,0]);
 const rest=p.locator('#restRules');
 await rest.locator('summary').first().click();await p.selectOption('#max','4');
 assert.deepEqual(await p.locator('#max option').allTextContents(),['1 场','2 场','3 场','4 场']);
 await rest.screenshot({path:out+'/limit.png',animations:'disabled',style:'#toast,.toast,.bottom,nav{visibility:hidden!important}'});
 await p.locator('.ruleMenu>summary').click();await act(p,'saveTpl');await p.fill('#templateName','周六上限四场');await act(p,'commitTpl');
 await act(p,'saveSettings');await act(p,'confirmed');assert.equal((await read(p)).cfg.max,4);
 await p.reload();await act(p,'nav:settings');assert.equal(await p.inputValue('#max'),'4');
 const data=await p.evaluate(()=>JSON.parse(localStorage.getItem('yuqiu.rotate.v1.6.2-beta')));
 assert.equal(data.templates.find(t=>t.label==='周六上限四场').cfg.max,4);
 await p.locator('details').filter({hasText:'活动管理'}).locator('summary').first().click();
 const save=p.waitForEvent('download');await act(p,'backup');
 const buffer=fs.readFileSync(await (await save).path());
 await p.evaluate(()=>localStorage.clear());await p.reload();
 const choose=p.waitForEvent('filechooser');await act(p,'import');
 await (await choose).setFiles({name:'four.json',mimeType:'application/json',buffer});await act(p,'confirmed');
 assert.equal((await read(p)).cfg.max,4);
 console.log('PASS 4 场设置、模板、刷新、导出和导入');
 await p.context().close()
}
(async()=>{
 const b=await chromium.launch({headless:true,channel:'msedge'});
 try{
  const only=process.argv[2];
  if(!only||only==='old')for(const v of ['1.5-beta','1.5.1'])await old(await visit(b,v,390),v);
  if(!only||only==='slider'||published)for(const width of [320,360,390,430,840])await adjust(await visit(b,'1.6.2-beta',width),width);
  if(!only||only==='mixed'||published)await mixed(await visit(b,'1.6.2-beta',390));
  if(!only||only==='cap'||published)await capAndTemplate(await visit(b,'1.6.2-beta',390));
  if(!only||only==='import'||published)await carried(await visit(b,'1.6.2-beta',390));
  if(!only||only==='combined'||published)await combined(await visit(b,'1.6.2-beta',390))
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
