'use strict';
// Run this against the packaged file or the published site. Synthetic players only.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),path=require('node:path');
const out='output/rotation';fs.mkdirSync(out,{recursive:true});
const base='https://mrzhou-s.github.io/badminton-rotation-tool/',published=process.argv.includes('--public');
const source=v=>published?base+'BRT-v'+v+'.html':pathToFileURL(path.resolve('../../v'+v+'/BRT-v'+v+'.html')).href;
const act=(p,k)=>p.locator('[data-act="'+k+'"]:visible').first().click();
const bar=(p,i)=>p.locator('[data-factor="'+i+'"]');
const read=(p,v='1.5.2')=>p.evaluate(v=>JSON.parse(localStorage.getItem('yuqiu.rotate.v'+v)).current,v);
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
 await p.goto(source('1.5.2'),{waitUntil:'domcontentloaded',timeout:40000});
 const choose=p.waitForEvent('filechooser');await act(p,'import');
 await (await choose).setFiles({name:'test.json',mimeType:'application/json',buffer});await act(p,'confirmed');
 assert.deepEqual((await read(p)).cfg.weights,[63,37,0,0]);assert.deepEqual(await read(p,v),saved);
 await act(p,'nav:settings');assert.deepEqual(await weights(p),[63,37,0,0]);
 console.log('PASS',v,'custom weights migrate to absolute percentages');
 await p.context().close()
}
async function adjust(p,width){
 await act(p,'trial');await act(p,'nav:settings');await p.selectOption('#pref','social');await p.click('#factors summary');
 assert.deepEqual(await weights(p),[70,30,0,0]);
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
 await act(p,'restoreFactors');assert.equal(await p.inputValue('#pref'),'social');assert.deepEqual(await weights(p),[70,30,0,0]);
 await p.selectOption('#pref','even');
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
 await act(p,'saveSettings');assert.deepEqual((await read(p)).cfg.weights,save);
 await p.reload();await act(p,'nav:settings');assert.deepEqual(await weights(p),save);
 await p.context().close();
 console.log('PASS',width,'px, native drag, limits, reset, save, reload')
}
async function mixed(p){
 await p.fill('#homeNames','白羽 男\n云杉 女\n竹叶 男\n秋实 女\n星河 男\n青禾 女');
 await act(p,'templates:home');await act(p,'choose:mixed');
 await p.selectOption('#homePref','social');await act(p,'fromHome');
 assert.deepEqual((await read(p)).cfg.courts[0].d,['XX']);
 await act(p,'nav:settings');await p.selectOption('#preset0','XX');await act(p,'saveSettings');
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
  if((i+1)%9===0)assert.deepEqual(values,Array(9).fill((i+1)*2/9))
 }
 for(let i=0;i<20;i++){
   await act(p,'nav:live');await act(p,'startAll');await act(p,'endAll');await act(p,'finishScore:0');
   if(i===8)await p.reload()
 }
 const s=await read(p);assert.deepEqual(s.history.map(g=>g.teams),q.plan.slice(0,20).map(row=>row.games[0].teams));
 assert(s.players.every(x=>x.peak===2&&[13,14].includes(x.games)));
 await act(p,'nav:stats');await act(p,'statsTab:pairs');
 const counts=await p.locator('.sheet tbody tr').evaluateAll(rows=>rows.flatMap(r=>Array.from(r.cells).slice(1).map(c=>Number(c.innerText))).filter(Number.isFinite));
 assert.deepEqual(counts.sort(),Array(10).fill(4).concat(Array(8).fill(5)));
 await p.setViewportSize({width:480,height:1010});
 await p.screenshot({path:out+'/mixed-stats.png',fullPage:true,style:'#toast,.toast{visibility:hidden!important}'});
 console.log('PASS social, 3+3 XX, 30-round preview, 20 finishes and reload');
 await p.context().close()
}
(async()=>{
 const b=await chromium.launch({headless:true,channel:'msedge'});
 try{
  const only=process.argv[2];
  if(!only||only==='old')for(const v of ['1.5-beta','1.5.1'])await old(await visit(b,v,390),v);
  if(!only||only==='slider'||published)for(const width of [320,360,390,430,840])await adjust(await visit(b,'1.5.2',width),width);
  if(!only||only==='mixed'||published)await mixed(await visit(b,'1.5.2',390))
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
