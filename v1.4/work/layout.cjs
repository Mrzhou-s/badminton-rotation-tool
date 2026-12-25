const {chromium}=require('playwright-core');
 const path=require('node:path'),fs=require('node:fs');
 const {pathToFileURL}=require('node:url');
 const widths=[320,350,360,375,390,412,430,480,540,561,640,741,750,768,835,841,864,910,995,1024,1031,1060,1100,1190,1250,1280,1366,1440,1680,1920];
 const url=pathToFileURL(path.resolve('../BRT-v1.4.html')).href;
 const errors=[];let tests=0;
 (async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},offline:true});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);page.setDefaultTimeout(2200);
 const click=a=>page.locator(`[data-act="${a}"]:visible`).first().click();
 const fit=async name=>{
  for(const w of widths){
   await page.setViewportSize({width:w,height:850});
   const result=await page.evaluate(()=>{
     const issue=[],bounds=el=>el.getBoundingClientRect();
     if(document.documentElement.scrollWidth>innerWidth+1)issue.push('page overflow '+(document.documentElement.scrollWidth-innerWidth));
     for(const x of document.querySelectorAll('.welcome,.homeSubmit,.presetTile,.homeForm,.homeFoot,.liveHeading,.tplItem,.genRow,.playerInfo,.field,.cardtop,.cardActions,.topbar,.qgroup .item,.hero .meta,.courtEdit,.panel,.hd,.dialogbody,.dialogfoot,.scoreEntry,.item .tag')){
      if(x.offsetWidth===0)continue;
      if(x.scrollWidth>x.clientWidth+2&&getComputedStyle(x).overflow!=='hidden')issue.push(x.className+' inner+'+(x.scrollWidth-x.clientWidth));
      if(x.classList.contains('field')&&bounds(x).right>bounds(x.parentNode).right)issue.push('field outside');
     }
     return [...new Set(issue)]
   });
   tests++;
   if(result.length)errors.push({name,w,result})
  }
 };
 await fit('首页');await click('templates:home');await fit('模板库');await click('close');
 await click('choose:six');await page.locator('#homeNames').fill('一、二、三、四、五、六');await click('fromHome');await fit('补全性别');await click('close');
 await click('eraseNames');await click('choose:free');await click('new');await fit('新建');await page.locator('#raw').fill('名字相当长的测试球员十一号 男 8\n球友二 女 2\n二号选手 男 7\n三号选手 女 8\n小云 女 5');
 await page.locator('#newFlow').selectOption('free');await click('batchSave:new');
 await fit('独立长名字');
 for(let j=0;j<2;j++){await click('startAll');await click('endAll');await click('finishScore:0')}
 await fit('插单提示');await click('swap:0');await fit('换人表单');await click('close');
 for(const a of ['stats','players','settings','schedule']){await click('nav:'+a);await fit(a)}
 await click('nav:players');await click('edit:1');await fit('中羽');await page.locator('#ptype').selectOption('sd');await page.locator('#pflash').selectOption('L6.5');await fit('闪动');await page.locator('#sdExplain summary').click();await fit('闪动说明');await page.locator('#ptype').selectOption('pro');await fit('运动员');await click('close');
 await click('nav:settings');await click('saveTpl');await fit('新建模板');await click('close');
 await click('nav:live');await click('liveMore');await click('big');await fit('大字');
 console.log({tests,errors:errors.length},JSON.stringify(errors.slice(0,14)));
 if(errors.length)process.exitCode=1;fs.writeFileSync('layout.json',JSON.stringify({tests,widths,errors},null,2))
 }finally{await browser.close()}
 })().catch(e=>{console.error(e);process.exitCode=1})
