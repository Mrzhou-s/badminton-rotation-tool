// Isolated renderer check for the local app. Only serves this project's HTML and test harness.
const {execFile}=require('node:child_process'), path=require('node:path'),fs=require('node:fs'),http=require('node:http');
const root=path.resolve('tools/legacy/ct/chrome-win32/chrome.exe');
const out=path.resolve('output/playwright');
const finish=async(target,test)=>{
 const buf=fs.readFileSync(target,'utf8');
 const prefix=`<script>
  window.issues=[];
  window.addEventListener('error',function(e){issues.push(e.message+'@'+e.lineno)});
  if(location.search.includes('limited')){
    Array.prototype.flat=Array.prototype.flatMap=Object.fromEntries=Object.entries=Object.values=undefined;
    HTMLDialogElement.prototype.showModal=undefined;
    Object.defineProperty(window,'localStorage',{get:function(){throw Error('disabled')}});
  }
 </script>`;
 const action=`<script>
 function click(a){var el=document.querySelector('[data-act="'+a+'"]');if(!el)throw Error('missing '+a);el.click()}
 function check(v,msg){if(!v)throw Error(msg)}
 var detail={};
 try{
   var entry=document.getElementById('homeNames');
   detail.home=!!entry;detail.legacyCourtCount=document.querySelectorAll('.field').length;
   if(entry){
     click('choose:six');
     entry.value='甲 男 3.5、乙 男 4、丙 男、丁 男、戊 女 闪动4、己 女 国二@8';
     entry.dispatchEvent(new Event('input',{bubbles:true}));
     click('fromHome');check(document.querySelectorAll('.athlete').length===4,'draft');
     click('startAll');click('endAll');click('finishScore:0');
     click('nav:players');click('edit:1');check(document.getElementById('plevel').value==='3.5','rating');click('close');
     click('nav:schedule');click('generate');check(!!document.querySelector('[data-act="lock:1"]'),'forecast');
     click('nav:settings');click('saveTpl');document.getElementById('withRoster').checked=true;click('commitTpl');
     click('home');check(!!document.querySelector('[data-act^="reuse:"]'),'templates');
     detail.passed=true;
   }
 }catch(e){issues.push(e.message)}
 detail.issues=issues;detail.main=document.getElementById('main').innerText.slice(0,70);detail.overflow=document.documentElement.scrollWidth-innerWidth;
 document.body.textContent='TEST_JSON='+JSON.stringify(detail);
 </script>`;
 const content=buf.replace('<body>','<body>'+prefix).replace('</body>',action+'</body>');
 const server=http.createServer((req,res)=>{res.setHeader('Content-type','text/html; charset=utf-8');res.end(req.url==='/original'?buf:content)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let url='http://127.0.0.1:'+server.address().port+'/?'+test;
 try{
   const lib=require('./tools/legacy/node_modules/puppeteer-core');
   const b=await lib.launch({executablePath:root,headless:true,timeout:12000,args:['--disable-background-networking','--disable-component-update','--disable-sync','--disable-default-apps','--disable-gpu','--no-first-run','--no-default-browser-check']});
   let data;
   try{
     const page=await b.newPage();
     const tap=async sel=>{const box=await page.evaluate(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}},sel);await page.touchscreen.tap(box.x,box.y)};
     page.on('pageerror',e=>console.log('script error',e.message.slice(0,120)));
     page.on('error',e=>console.log('page error',e.message));
     await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
     await page.setUserAgent('Mozilla/5.0 (Linux; Android 9; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/69.0.3494.0 Mobile Safari/537.36 MicroMessenger/8.0');
     await page.goto(new URL('/original',url).href,{timeout:9500,waitUntil:'domcontentloaded'});
     await page.screenshot({path:path.join(out,'chrome69-'+test+'.png')});
     if(test==='1.1'){
       await tap('[data-act="choose:six"]');await tap('[data-act="numbered"]');
       await tap('[data-act="fromHome"]');
       await page.screenshot({path:path.join(out,'chrome69-live.png')});
       await tap('[data-act="liveMore"]');
       await page.screenshot({path:path.join(out,'chrome69-menu.png')});
       await page.evaluate(()=>localStorage.clear());
     }
     await page.goto(url,{timeout:9500,waitUntil:'domcontentloaded'});
     const txt=await page.evaluate(()=>document.body.innerText);
     data=JSON.parse(txt.split('TEST_JSON=')[1]);
     data.version=await b.version();
   }finally{await b.close()}
   return data;
 }finally{server.close()}
};
(async()=>{
 const previous=path.resolve(__dirname,'../../v1.0/BRT-v1.0.html'),current='../outputs/羽毛球多人轮转助手-1.1.html';
 const checks={};
 for(const [tag,p] of [['1.0',previous],['1.1',current],['limited',current]]){
   const result=await finish(p,tag);console.log(tag,result);checks[tag]=result
 }
 fs.writeFileSync('legacy.json',JSON.stringify(checks,null,2));
 if(!checks['1.1'].passed||!checks.limited.passed||checks.limited.issues.length||checks['1.1'].issues.length)process.exitCode=1
})().catch(e=>{console.error(e);process.exitCode=1})
