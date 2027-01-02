'use strict';
// Use actual archived applications in isolated browser storage. Only the
// published run reads Pages. No participant data or room traffic leaves.
const {chromium}=require('playwright-core');
const {versions,file,stage,source}=require('./build.cjs');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const base='https://mrzhou-s.github.io/badminton-rotation-tool/';
const publicSite=process.argv.includes('--public'),out=path.resolve(stage,'../views');
const all=['1.6.3-beta','1.6.2-beta','1.6.1-beta','1.6-beta','1.5.3','1.5.2','1.5.1','1.4','1.5-beta',...versions.map(v=>v[0])];
const storage={'1.6.3-beta':'yuqiu.rotate.v1.6.3-beta','1.6.2-beta':'yuqiu.rotate.v1.6.2-beta','1.6.1-beta':'yuqiu.rotate.v1.6.1-beta','1.6-beta':'yuqiu.rotate.v1.6-beta','1.5.3':'yuqiu.rotate.v1.5.3','1.5.2':'yuqiu.rotate.v1.5.2','1.0':'yuqiu.rotate.v1','1.1':'yuqiu.rotate.v1.1','1.4':'yuqiu.rotate.v1.2','1.5-beta':'yuqiu.rotate.v1.5-beta','1.5.1':'yuqiu.rotate.v1.5.1'};
const relative=v=>(versions.some(([id])=>id===v)?'versions/':'')+file(v);
const key=v=>storage[v]||'brt.archive.'+v+'.activity';
const act=(p,k)=>p.locator('[data-act="'+k+'"]:visible').first().click();
const widths=[320,360,375,390,430,768,841,931,1031,1280];
async function checkHeader(p,v){
  const button=p.locator('#top .brt-product').getByRole('link',{name:'切换版本',exact:true});
  await button.waitFor();
  assert.equal(await button.evaluate(a=>a.href),base,v+' 选择页地址');
  assert.equal(await p.locator('#top .brand small').innerText(),v.replace('-beta',' Beta'));
  const size=p.viewportSize();
  for(const width of widths){
    await p.setViewportSize({width,height:844});
    assert(await p.evaluate(()=>{
      const hd=document.querySelector('#top .hd');
      const targets=[...hd.querySelectorAll('a,button')].filter(el=>el.offsetWidth);
      return hd.scrollWidth<=hd.clientWidth+1&&targets.every(el=>{
        const r=el.getBoundingClientRect();
        return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight&&
          el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
      });
    }),v+' 顶栏超宽或无法点击 '+width);
  }
  await p.setViewportSize(size);
}
async function switchVersion(p){
  await p.getByRole('link',{name:'切换版本',exact:true}).click();
  await p.waitForURL(base);
  await p.getByRole('heading',{name:'选择版本',exact:true}).waitFor();
  assert.equal(p.context().pages().length,1,'普通用户在原窗口选择版本');
}
async function checkHost(init,v){
  // Keep the relay in the test process. No real room or external invite.
  const {wire}=require('../v1.6.3-beta/work/collaboration-test.cjs');
  const host=await init(true,wire),viewer=await init(true,wire);
  await goto(host,base+relative(v)+'?test=host#local');
  await host.fill('#homeNames','测试一、测试二、测试三、测试四、测试五、测试六');
  await act(host,'fromHome');await act(host,'roomHost');await act(host,'roomCreate');
  await host.locator('#hostSignal').filter({hasText:'房间已连接'}).waitFor();
  const invite=await host.inputValue('#inviteURL');
  assert(invite.startsWith(base+relative(v)+'#room='));
  await goto(viewer,invite);
  await viewer.locator('#guestBoard').filter({hasText:'测试一'}).waitFor();
  await act(host,'close');
  const opened=host.context().waitForEvent('page',{timeout:6000});
  await host.locator('#top .brt-switch').click();
  const selector=await opened;
  await selector.waitForURL(base);await selector.locator('[data-version="1.4"]').waitFor();
  assert(await selector.evaluate(()=>!window.opener&&!document.referrer));
  await act(host,'startAll');await viewer.locator('.timer [data-since]').first().waitFor();
  await act(host,'score:0');await host.fill('#score0','17');await host.fill('#score1','15');await act(host,'saveScore:0');
  await viewer.locator('.net').filter({hasText:'17 : 15'}).waitFor();
  await viewer.context().close();await host.context().close()
}
const goto=async(p,url)=>{
  for(let i=0;i<3;i++){
    try{
      const r=await p.goto(url,{waitUntil:'domcontentloaded',timeout:26000});
      if(!r||r.ok())return;
      if(i===2)throw Error('HTTP '+r.status());
    }catch(e){if(i===2)throw e}
  }
};
async function run(){
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({channel:'msedge',headless:true});
  const errors=[];
  async function init(script=true,relay=null){
    const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',
      javaScriptEnabled:script,userAgent:'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 MicroMessenger/8.0'});
    await ctx.routeWebSocket(/^wss:/,ws=>relay?relay(ws):ws.close());
    if(!publicSite)await ctx.route(base+'**',route=>{
      const name=new URL(route.request().url()).pathname.replace('/badminton-rotation-tool/','')||'index.html';
      const target=path.resolve(stage,name);
      if(!target.startsWith(stage+path.sep)||!fs.existsSync(target))return route.abort();
      return route.fulfill({path:target,contentType:'text/html; charset=utf-8'})
    });
    const p=await ctx.newPage();p.setDefaultTimeout(publicSite?21000:4800);
    p.on('pageerror',e=>errors.push([new URL(p.url()).pathname,e.message]));
    return p
  }
  try{
    const p=await init(),check=async()=>{
      await p.locator('[data-version="1.4"]').waitFor();
      assert.equal(await p.locator('[data-version]').count(),all.length);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    await goto(p,base);await check();
    for(const width of [320,360,390,430,768,1280]){
      await p.setViewportSize({width,height:width>500?940:844});await check();
      if([320,390,1280].includes(width))await p.screenshot({path:path.join(out,'selector'+width+'.png'),fullPage:true})
    }
    await p.setViewportSize({width:390,height:844});
    console.log('PASS '+all.length+' 个版本入口与 6 种页面宽度');
    const saved={};
    for(const v of all){
      await p.locator('[data-version="'+v+'"]').click();
      await p.waitForURL(base+relative(v));assert((await p.title()).endsWith(v.replace('-beta',' Beta')),await p.title());
      await checkHeader(p,v);
      if(v!=='1.0'){
        await p.fill('#homeNames','版本甲、版本乙、版本丙、版本丁、版本戊、版本己');
        await act(p,'fromHome')
      }
      await p.locator('.athlete:visible').first().waitFor();
      if(v==='1.0'&&!await p.evaluate(k=>!!localStorage.getItem(k),key(v)))await act(p,'startAll');
      const stores=await p.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])));
      assert(stores[key(v)],'Version '+v+' did not save');
      for(const k of Object.keys(saved))assert.equal(stores[k]===saved[k],true,'A different version changed '+k);
      saved[key(v)]=stores[key(v)];
      await p.reload();await p.locator('.athlete:visible').first().waitFor();
      await act(p,'nav:schedule');await checkHeader(p,v);
      await switchVersion(p);
      console.log('PASS '+v+' 点击进入、排场、存档隔离、刷新和赛程切换版本')
    }
    console.log('PASS 各版顶栏 '+widths.length+' 种宽度下可见且可点击');
    const offline=all.filter(v=>v!=='1.0'&&v!=='1.1');
    for(const v of offline){
      await goto(p,pathToFileURL(source(v)).href);
      await act(p,'help');await act(p,'wechat');
      const anchor=p.locator('a:visible').filter({hasText:'在线完整版'}).first();
      assert.equal(await anchor.getAttribute('href'),base+file(v));
      await anchor.click();
      if(relative(v)!==file(v)){
        await check();
        assert.equal(await p.locator('.from').getAttribute('href'),relative(v));
        if(v==='1.2')await p.screenshot({path:path.join(out,'from12.png'),fullPage:true});
        await p.locator('.from').click()
      }
      await p.waitForURL(base+relative(v));
      await p.locator('.athlete:visible').first().waitFor();
      await switchVersion(p);await check();
      assert.equal(await p.evaluate(k=>localStorage.getItem(k),key(v))===saved[key(v)],true,'切换时改写存档 '+v)
    }
    console.log('PASS '+offline.length+' 个原始离线文件进入各自在线版，返回选择页，原活动保留');
    if(!publicSite){
      for(const v of ['1.0','1.1']){
        await goto(p,pathToFileURL(path.join(stage,relative(v))).href);
        await p.locator('#top .brt-product').waitFor();await switchVersion(p)
      }
      console.log('PASS 1.0 与 1.1 补充副本从本地文件直达版本选择页');
      await checkHost(init,'1.4');await checkHost(init,'1.6.2-beta');
      console.log('PASS 本地模拟房主打开版本列表，原房间保持开赛和比分同步')
    }
    const guest=await init();
    const prefixes={'1.5-beta':'B5-','1.5.1':'B51-','1.5.2':'B52-','1.5.3':'B53-',
      '1.6-beta':'B6B-','1.6.1-beta':'B61B-','1.6.2-beta':'B62B-','1.6.3-beta':'B63B-'};
    const routes=[['','1.4'],['1.2','1.2'],['1.2.1','1.2.1'],['1.3','1.3'],
      ...Object.keys(prefixes).flatMap(v=>[['',v],['1.2',v]])];
    for(const [entry,dest] of routes){
      const tail='?test=route#room='+(prefixes[dest]||'')+'TEST';
      await goto(guest,base+(entry?file(entry):'')+tail);
      await guest.waitForURL(base+relative(dest)+tail);
      await guest.locator('#guestStatus').waitFor({state:'attached'});
      assert.equal(await guest.locator('[data-version],#top .brt-switch').count(),0)
    }
    console.log('PASS '+routes.length+' 条邀请路径直达、保留参数与片段，不把房间码放入地址查询');
    const noscript=await init(false);await goto(noscript,base+file('1.2'));
    assert.equal(await noscript.locator('a[data-version]').count(),all.length);
    for(const v of ['1.5-beta','1.3','1.0']){
      await noscript.locator('a[data-version="'+v+'"]').click();
      await noscript.waitForURL(base+relative(v));await switchVersion(noscript)
    }
    assert.deepEqual(errors,[]);
    console.log('PASS 禁用脚本仍可选版本，浏览器无页面异常')
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e.stack.replace(/#room=[A-Z2-9-]+/g,'#room=[removed]'));process.exitCode=1})
