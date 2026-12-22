'use strict';
const {chromium}=require('playwright-core'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const html=fs.readFileSync('../outputs/羽毛球多人轮转助手-1.1.html','utf8');
const file=path.resolve('output/playwright');
const main=html.lastIndexOf('<script>');
const lite=html.slice(0,main),cases=[
  {key:'scripts-filtered',body:html.replace(/<script>[\s\S]*?<\/script>/g,''),failure:false},
  {key:'policy',body:html,headers:{'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'none'"},failure:false},
  {key:'syntax',body:lite+'<script>!bad operator ;</script></body></html>',failure:true,code:'SyntaxError'},
  {key:'runtime',body:lite+'<script>throw new TypeError("diagnostic secret")</script></body></html>',failure:true,code:'TypeError'},
  {key:'timeout',body:lite+'</body></html>',failure:true,code:'启动超时'}
];
(async()=>{
 const b=await chromium.launch({channel:'msedge',headless:true});
 const results=[];
 try{
  const ctx=await b.newContext({isMobile:true,hasTouch:true,viewport:{width:359,height:718},userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/108.0.0.0 MicroMessenger/8.0.55'});
  for(const spec of cases){
   const p=await ctx.newPage();p.setDefaultTimeout(5700);
   await p.route('**/*',r=>r.fulfill({status:200,contentType:'text/html; charset=utf-8',headers:spec.headers||{},body:spec.body}));
   await p.goto('http://127.0.0.1/embedded-test');
   await p.locator('#bootTips').waitFor({state:'visible'});
   assert.equal(await p.locator('#homeNames').count(),0);
   if(spec.failure){
     const diag=await p.locator('#supportCode').innerText();
     assert.ok(diag.includes(spec.code));assert.match(diag,/微信 8.0.55/);assert.doesNotMatch(diag,/diagnostic secret/);
   }
   await p.locator('label[for="tab-single"]').tap();
   await p.locator('.single .q1>input').fill('小王');
   await p.locator('label[for="play-single"]').tap();
   await p.locator('label[for="single-4"]').tap();
   assert.equal(await p.locator('.single .q1>input').inputValue(),'小王');
   assert.equal(await p.locator('#single-4').isChecked(),true);
   assert.equal(await p.locator('#mobile').isVisible(),false);
   if(spec.key==='syntax')await p.screenshot({path:path.join(file,'syntax-diagnostic.png'),fullPage:true,animations:'disabled'});
   results.push({key:spec.key,liteOK:true,code:spec.code});console.log('PASS',spec.key);
   await p.close();
  }
 }finally{await b.close()}
 fs.writeFileSync('recovery.json',JSON.stringify(results,null,2))
})().catch(e=>{console.error(e);process.exitCode=1})
