'use strict';
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url');
const R=require('./engine'),F=R.Fixtures,{event}=require('./schedule-test.cjs');
const store='yuqiu.rotate.v1.6.3-beta';
const url=process.argv.find(x=>x.startsWith('https:'))||pathToFileURL(path.resolve('../BRT-v1.6.3-beta.html')).href;
const dest='output/fixtures';fs.mkdirSync(dest,{recursive:true});
const run=async()=>{
  const browser=await chromium.launch({channel:'msedge',headless:true});
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'});
  const p=await ctx.newPage();p.setDefaultTimeout(4800);
  const errors=[];p.on('pageerror',e=>{errors.push(String(e));console.error(e.message)});
  const act=a=>p.locator('[data-act="'+a+'"]:visible').first();
  const tap=a=>act(a).click(),sel=(k,v)=>p.selectOption('#'+k,''+v),fill=(k,v)=>p.fill('#'+k,''+v);
  const state=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)).current,store);
  const start=async s=>{await p.evaluate(([k,s])=>localStorage.setItem(k,JSON.stringify({current:s,archive:[],templates:[]})),[store,s]);await p.reload();await act('nav:schedule').waitFor()};
  const snap=async name=>{
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow '+name);
    await p.screenshot({path:dest+'/'+name+'.png',animations:'disabled',style:'#toast{visibility:hidden!important}'})
  };
  const gen=async n=>{await tap('nav:schedule');await sel('planN',n);await tap('generate')};
  const make=(n,c=1)=>{
    const s=R.create('每周羽球局');s.seed=34;
    Object.assign(s.cfg,{pref:'social',openStart:true,courts:Array.from({length:c},()=>R.court())});
    for(let i=1;i<=n;i++)R.add(s,{name:'球友'+i,sex:i%2?'F':'M'});
    return s
  };
  try{
    await p.goto(url,{timeout:45000});
    const setup=make(6);setup.cfg.openStart=false;
    await start(setup);
    await tap('nav:settings');await sel('flow','flex');await tap('saveSettings');
    assert.ok((await state()).cfg.openStart);
    await gen(12);const first=await state(),slot=n=>first.plan[n-1].games[0].fid;
    assert.equal(first.plan.length,12);
    for(const width of [320,360,390,430,768,1280]){
      await p.setViewportSize({width,height:844});await snap('plan-'+width)
    }
    await p.setViewportSize({width:390,height:844});
    await tap('fxPlay:'+slot(9));await snap('jump');await tap('confirmed');
    let s=await state();
    assert.equal(s.running[0].rnd,9);assert.ok(s.plan.slice(0,8).every(r=>r.games[0].deferred));assert.equal(s.followPlan,'keep');
    await p.reload();await tap('nav:schedule');await tap('scheduleView:all');await tap('score:0');
    await fill('score0',21);await fill('score1',19);await tap('finishScore:0');
    s=await state();assert.equal(s.history[0].fid,slot(9));assert.deepEqual(s.history[0].score,[21,19]);
    await tap('fxMore:'+slot(1));await tap('fxLog:'+slot(1));await fill('score0',16);await fill('score1',21);await fill('manualMin',15);
    await snap('record');await tap('confirmed');
    s=await state();assert.equal(s.history.length,2);assert.equal(s.history[1].manualMs,900000);assert.equal(s.history[1].rnd,1);
    await tap('hscore:2');await fill('manualMin',11);await tap('histSave:2');
    const edited=await state();assert.equal(edited.history[1].manualMs,660000);
    for(const id of R.ids(edited.history[1]))assert.equal(R.byId(edited,id).ms,R.byId(s,id).ms-240000);
    await tap('undo');assert.equal((await state()).history[1].manualMs,900000);
    await tap('fxFilter:done');assert.equal(await p.locator('.fixture').count(),2);
    await tap('fxFilter:mine');await tap('fxFilter:mine:pick');assert.ok(await p.locator('.fixture').count()>0);
    await tap('fxFilter:all');
    const download=p.waitForEvent('download');await tap('exportMenu');await tap('csv:games');
    const csv=fs.readFileSync(await (await download).path(),'utf8');
    for(const col of ['原定轮次','实际开赛顺序','手动补时','已暂缓'])assert.ok(csv.includes(col),col);
    console.log('PASS single fixture #9 then #1, score, duration, undo, filtering and CSV');
    const multi=make(16,2);F.install(multi,R.forecast(multi,10).out);
    await start(multi);await tap('nav:schedule');await tap('scheduleView:all');
    await tap('fxPlay:'+multi.plan[0].games[0].fid);
    const active=await state(),ok=active.plan.slice(1).find(row=>!R.validate(active,[row.games[1]]));
    assert.ok(ok);
    await tap('fxWave:'+ok.round);await tap('fxPartial:'+ok.round);
    await p.check('input[value=optimize]');await tap('confirmed');
    s=await state();assert.equal(R.live(s).length,2);assert.equal(R.occupied(s).size,8);assert.equal(s.followPlan,'optimize');
    await p.reload();await tap('nav:schedule');await tap('scheduleView:all');await snap('parallel');
    await tap('finishNow:1:2');s=await state();assert.equal(s.history.length,1);assert.equal(s.running[0].serial,1);
    await tap('undoFinish:2');s=await state();assert.equal(s.history.length,0);assert.equal(R.live(s).length,2);
    console.log('PASS parallel games, partial starts, optimize, reload and undo');
    const rest=make(12,2);rest.players[0].last=1;R.hold(rest,rest.players[0],'skip');
    for(const dest of ['0','clock']){
      await start(rest);await tap('nav:settings');await p.check('#byCourt');await sel('cm1','off');await tap('saveSettings');
      assert((await p.innerText('#modal')).includes(rest.players[0].name));
      await sel('restMove',dest);await tap('confirmed');
      const h=(await state()).players[0].hold;assert.equal(h.type,dest==='0'?'skip':'clock');
      if(dest==='0')assert.equal(h.c,0);else assert.ok(h.until>Date.now())
    }
    const mixed=make(6);mixed.cfg.courts[0].d=['XX'];mixed.cfg.max=2;
    await start(mixed);await gen(18);await p.locator('.reviewPanel summary').click();
    assert((await p.textContent('.reviewPanel')).includes('混双 18 场'));await tap('fxCompare');
    assert((await p.innerText('#modal')).includes('对手次数差 3 → 0'));await snap('caps');await tap('close');
    await p.addStyleTag({content:'html{font-size:130%!important} .fxDetails, .fxDetails small, .forecastGrid, .fixtureOps, .fixtureFilters button{font-size:1rem!important}'});
    for(const width of [320,360,390,430,768,1280]){
      await p.setViewportSize({width,height:844});await snap('review-'+width)
    }
    await p.setViewportSize({width:390,height:844});
    console.log('PASS rest reassignment and clock, measured 2 vs 3 comparison, 130% type and plan health');
    let {s:old}=event(1,true,true);await start(old);
    await tap('liveMore');await tap('endActivity');await snap('tail');await tap('fxTail:2');
    assert.equal((await state()).plan.length,2);
    await tap('nav:live');await tap('liveMore');await tap('endActivity');await tap('confirmed');
    await tap('reuseActivity');await tap('confirmed');s=await state();assert.equal(s.history.length,0);assert.notEqual(s.id,old.id);
    console.log('PASS end suggestions, preserved original, restart with same roster');
    assert.deepEqual(errors,[]);
  }catch(e){await p.screenshot({path:dest+'/failure.png'});console.error((await p.locator('body').innerText()).slice(-490));throw e}
  finally{await browser.close()}
};
run().catch(e=>{console.error(e);process.exitCode=1});
