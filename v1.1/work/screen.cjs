const {chromium}=require('playwright-core');
 const path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs');
 const out=path.resolve('output/playwright');fs.mkdirSync(out,{recursive:true});
 const url=pathToFileURL(path.resolve('../outputs/羽毛球多人轮转助手-1.1.html')).href;
 (async()=>{
   const browser=await chromium.launch({channel:'msedge',headless:true});
   try{
     const ctx=await browser.newContext({offline:true,locale:'zh-CN'});
     const page=await ctx.newPage();
     page.on('pageerror',e=>console.log('Error',e.message));
     page.on('console',e=>{if(e.type()==='error')console.log(e.text())});
     await page.goto(url);
     const click=async act=>page.locator(`[data-act="${act}"]:visible`).first().click({timeout:2000});
     const size=async w=>page.setViewportSize({width:w,height:w<600?850:910});
     const snap=async(name,fullPage=false)=>{
       await page.screenshot({path:path.join(out,name+'.png'),fullPage});
       const bad=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,document.querySelector('dialog[open] .dialogbody')?.scrollWidth,document.querySelector('dialog[open] .dialogbody')?.clientWidth]);
       if(bad[0]>bad[1]||bad[2]>bad[3]+1)console.log('overflow',name,bad)
     };
     console.log(await page.title());
     for(const w of [320,360,390,480,765,860,1080,1350]){await size(w);await snap('home'+w)}
     await size(390);await click('new');await snap('new');await click('close');
     await click('choose:six');await page.locator('#homeNames').fill('林一 男 3.5\n夏禾 女 3\n周宁 男 4.5\n陈可 男 4\n阿杰 男 4.2\n小雨 女 3.5');await snap('filled390');
     await click('fromHome');await snap('ready390');await size(1350);await snap('ready1350');await size(390);await click('startAll');await snap('play390');await click('score:0');await snap('score390');await click('close');
     for(const a of ['players','schedule','stats','settings']){await click('nav:'+a);await snap(a+'390',true);await size(1350);await snap(a+'1350');await size(390)}
     await click('nav:live');await click('liveMore');await click('exportMenu');await click('picture:live');await snap('share390');await click('close');
     await click('liveMore');await click('big');await snap('board390');await size(1350);await snap('board1350');
     console.log('Done')
   }finally{await browser.close()}
 })().catch(err=>{console.error(err);process.exitCode=1})
