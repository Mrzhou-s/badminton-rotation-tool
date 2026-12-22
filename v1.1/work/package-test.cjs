'use strict';
const {chromium}=require('playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const release=path.resolve('output/release-check'),html=path.join(release,'羽毛球多人轮转助手-1.1.html');
const inputs=[['free',6,1],['six',6,1],['four',4,1],['men',6,1],['women',6,1],['mixed',6,1],['xf',6,1],['five',5,1],['split',8,2],['ten',10,2],['dozen',12,2],['auto',20,6]];
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 let errors=[],checks=[];
 try{
  for(const js of [true,false]){
   const c=await b.newContext({locale:'zh-CN',offline:true,viewport:{width:406,height:754},isMobile:true,hasTouch:true,javaScriptEnabled:js});
   const p=await c.newPage();p.setDefaultTimeout(3400);p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
   const pick=act=>p.locator('[data-act="'+act+'"]:visible').first().tap();
   const data=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('yuqiu.rotate.v1.1')));
   await p.goto(pathToFileURL(html).href);
   if(!js){
     await p.locator('.mix .q1 input').fill('球友甲');await p.locator('label[for=play-mix]').tap();await p.locator('label[for=mix-6]').tap();
     assert.equal(await p.locator('.mix .q1 input').inputValue(),'球友甲');assert.equal(await p.locator('#mix-6').isChecked(),true);
     console.log('PASS packaged file, scripts disabled');continue
   }
   for(const [key,count,courts] of inputs){
     await pick('templates:home');await p.locator('dialog [data-act="choose:'+key+'"]').tap();await pick('numbered');
     await pick('fromHome');
     if(await p.locator('dialog[open]').count())throw Error(key+' '+await p.locator('dialog').innerText());
     const v=(await data()).current;
     assert.equal(v.players.length,count);assert.equal(v.cfg.courts.length,courts);assert.equal(await p.locator('.field').count(),courts);
     await pick('startAll');
     const games=Object.values((await data()).current.running),ids=games.flatMap(x=>x.teams.flat());
     assert.equal(games.length,courts);assert.equal(ids.length,new Set(ids).size);
     if(key==='six'||key==='xf'||key==='mixed')for(const game of games){
       const types=game.teams.map(team=>new Set(team.map(x=>v.players.find(q=>q.id===x).sex)).size);
       assert.equal(types[0],types[1]);if(key==='mixed')assert.equal(types[0],2);
     }
     await pick('endAll');await pick(courts>1?'confirmed':'finishScore:0');
     assert.equal((await data()).current.history.length,courts);
     checks.push({key,count,courts,playersInGame:ids.length});await pick('home');
   }
   const state=await data();assert.equal(state.archive.length,11);
   await p.reload();assert.equal((await data()).archive.length,11);
   console.log('PASS packaged file, all',checks.length,'built-in templates, no network, first game plus history');
  }
  assert.deepEqual(errors,[]);
  fs.writeFileSync('package-tests.json',JSON.stringify({checks,errors},null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

