'use strict';
const {chromium}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const out=path.resolve('../outputs'),snapdir=path.join(out,'界面预览'),html=path.join(out,'羽毛球多人轮转助手-1.1.html');
fs.mkdirSync(snapdir,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 const ua='Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/108.0.0.0 Mobile MicroMessenger/8.0.55';
 try{
   let full,light,logo;
   for(const js of [true,false]){
     const c=await browser.newContext({offline:true,javaScriptEnabled:js,viewport:{width:390,height:844},locale:'zh-CN',deviceScaleFactor:2,isMobile:true,hasTouch:true,userAgent:ua});
     const page=await c.newPage();page.setDefaultTimeout(3600);await page.goto(pathToFileURL(html).href);
     const q=key=>page.locator('[data-act="'+key+'"]:visible').first(),tap=key=>q(key).tap();
     const shot=name=>page.screenshot({path:path.join(snapdir,name+'.png'),animations:'disabled'});
     if(js){
       logo=await page.locator('.brand svg').evaluate(x=>x.outerHTML);
       full=await shot('01 手机首页');
       await tap('choose:six');await page.locator('#homeNames').fill('林一 男 3.5\n夏禾 女 L3.5@3.5\n周宁 男 4.5\n陈可 男 4\n阿杰 男 L4@4.2\n小雨 女 3.5');await tap('fromHome');
       await shot('02 六人轮转');
       await tap('nav:players');await tap('edit:2');await shot('03 闪动评级');await tap('close');await tap('nav:settings');
       await tap('saveTpl');await page.locator('#templateName').fill('周五晚 · 六人转');await page.locator('#withRoster').check();await shot('04 保存常用模板')
     }else{
       light=await shot('05 简易版名单');
       const names=['林一','阿杰','周宁','陈可','夏禾','小雨'];
       for(let i=0;i<6;i++)await page.locator('.mix .q'+(i+1)+' input').fill(names[i]);
       await page.locator('label[for=play-mix]').tap();await page.locator('label[for=mix-3]').tap();await shot('06 简易版轮转');
     }
     await c.close()
   }
   fs.copyFileSync('output/playwright/ready1350.png',path.join(snapdir,'07 电脑现场.png'));
   const page=await browser.newPage({offline:true,viewport:{width:1080,height:1540},locale:'zh-CN'});
   const img=buffer=>'data:image/png;base64,'+buffer.toString('base64');
   await page.setContent(`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>
   *{box-sizing:border-box}body{margin:0;font-family:"Microsoft YaHei","Microsoft YaHei UI",sans-serif;color:#123b2e;background:#edf6f0;font-size:29px}
   header{padding:44px 51px 72px;background:linear-gradient(115deg,#063f33,#08724e);color:white;overflow:hidden;position:relative}
   header>div,header h1{position:relative;z-index:1}header svg{height:50px;width:50px;margin-right:17px;background:white;border:2px solid white;border-radius:15px}
   header div{display:flex;align-items:center;font-weight:700;font-size:30px}header span{color:#9de4c2;font-size:26px;margin-left:19px;letter-spacing:2px}
   header:after,header:before{position:absolute;right:-132px;top:-140px;content:"";width:460px;height:600px;transform:rotate(32deg);border-radius:50%;border:3px solid #ffffff35;background:repeating-linear-gradient(0deg,#e8fff508 0 2px,transparent 2px 25px),repeating-linear-gradient(90deg,#e8fff508 0 2px,transparent 2px 25px)}
   header:after{transform:rotate(32deg) scale(.95);border-color:#ff8b48;background:none}
   h1,h2,p{margin:0}h1{font-size:64px;letter-spacing:1px;line-height:1.42;margin:18px 0 0}h1 i{color:#ff9459;font-style:normal}
   main{margin:-34px 40px 0;position:relative}section{display:grid;grid-template-columns:1fr 1fr;gap:24px}
   article,.guide{padding:25px 28px;background:white;border-radius:28px;box-shadow:0 9px 30px #143d2a09}
   h2{font-size:36px;line-height:1.6}h2 span{color:#087953;background:#e4f5eb;padding:4px 13px 6px;font-size:24px;border-radius:10px;margin-left:13px;vertical-align:3px}
   .pic{border-radius:17px;border:2px solid #dfebe4;overflow:hidden;height:596px;margin:20px 0;background:white}img{width:100%;display:block}
   .pic.full{height:716px}.pic.light{height:716px}
   article p{font-size:28px;color:#38584c;line-height:1.55;margin:15px 0 4px;min-height:90px}
   .guide{margin-top:25px;padding:32px 35px}.guide h2{font-size:36px;margin-bottom:10px}
   .step{display:flex;align-items:flex-start;margin-top:22px;font-size:29px;line-height:1.6;color:#3c5b4e}
   .step b{flex-shrink:0;background:#0a7a50;color:white;font-weight:700;font-size:25px;line-height:43px;width:43px;text-align:center;border-radius:50%;margin-right:17px;margin-top:2px}
   strong{color:#086944;font-weight:700}
   footer{font-size:26px;color:#4e7060;text-align:center;padding:28px 0 37px;line-height:1.6}
   </style><body><header><div>${logo}羽球轮转助手<span>1.1　/　微信使用指南</span></div><h1>微信里怎么开始轮转<i>？</i></h1></header>
   <main><section>
   <article><h2>完整版<span>有名单框</span></h2><div class="pic full"><img src="${img(full)}"></div><p>粘贴名单，选玩法，点<strong>生成对阵</strong>。<br>可计时、记比分和存模板。</p></article>
   <article><h2>简易版<span>有编号格</span></h2><div class="pic light"><img src="${img(light)}"></div><p>选玩法，填昵称，点<strong>查看对阵</strong>。<br>点轮次换人，离开前请截图。</p></article>
   </section>
   <div class="guide"><h2>只看到简易版，想用完整功能？</h2>
    <div class="step"><b>1</b><div><strong>用手机浏览器打开。</strong> 将 HTML 保存到手机，再用支持网页脚本的浏览器打开。若微信右上角有「在浏览器打开」，也可以直接点选。</div></div>
    <div class="step"><b>2</b><div><strong>也可用手机扫码。</strong> 手机与 Windows 电脑连上同一个可信 <span style="white-space:nowrap">Wi-Fi</span>。电脑打开配套工具，点「开启扫码」，用微信扫一扫或在手机浏览器输入显示的地址。</div></div>
   </div>
   <footer>更换浏览器或设备前，请在完整版「我的活动」里备份全部资料。</footer></main></body></html>`)
   await page.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode())));
   const height=await page.evaluate(()=>document.body.getBoundingClientRect().height);
   console.log('Guide dimensions',1080,height);
   await page.screenshot({path:path.join(out,'微信打开指南.png'),clip:{x:0,y:0,width:1080,height:Math.ceil(height)},fullPage:true});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
