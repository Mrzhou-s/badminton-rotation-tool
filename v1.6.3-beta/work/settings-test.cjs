'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),choose=require('./choose-mode.cjs');
const version='1.6.3-beta',previous='1.6.2-beta';
const online=process.argv.includes('--public'),root='https://mrzhou-s.github.io/badminton-rotation-tool/';
const source=v=>online?root+'BRT-v'+v+'.html':pathToFileURL(path.resolve('../../v'+v+'/BRT-v'+v+'.html')).href;
const out='output/rules';fs.mkdirSync(out,{recursive:true});
const errors=[],metrics=[];
const read=(p,v=version)=>p.evaluate(v=>JSON.parse(localStorage.getItem('yuqiu.rotate.v'+v)),v);
const state=async p=>(await read(p)).current;
const tap=(p,a)=>p.locator('[data-act="'+a+'"]:visible').first().click();
const names=n=>Array.from({length:n},(_,i)=>'球友'+(i+1)+' '+(i%2?'女':'男')+' '+(3+(i%3)*.25).toFixed(1)).join('\n');
const capture=(p,name)=>p.screenshot({path:out+'/'+name+'.png',animations:'disabled',style:'#toast{visibility:hidden!important}'});
const fits=async p=>assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow');
async function open(b,width=390,v=version){
  const p=await b.newPage({isMobile:width<600,hasTouch:width<600,viewport:{width,height:844},locale:'zh-CN',offline:!online});
  p.setDefaultTimeout(7000);
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(source(v),{timeout:40000});await p.locator('#homeNames').waitFor();
  return p
}
async function mobile(b){
  for(const width of [320,360,390,430,768,1024,1366]){
    const p=await open(b,width);
    await p.fill('#homeNames',names(6));
    assert.equal(await p.locator('#homeMatching [data-quick][aria-pressed=true]').textContent(),'均匀轮换');
    await fits(p);if(width===390)await capture(p,'home');
    await tap(p,'fromHome');await tap(p,'nav:settings');
    for(const n of [1,6]){
      if(n===6)await p.selectOption('#numCourts','6');
      assert.equal(await p.locator('#editCourts [data-cform]').count(),1);
      assert.equal(await p.isVisible('#byCourt'),n>1);
      assert.equal(await p.locator('#goals button:visible').count(),3);
      assert.equal(await p.locator('#factors:visible,[data-factor]:visible,#mins:visible,#jumpRow:visible').count(),0);
      const m=await p.evaluate(()=>{
        const $=q=>document.querySelector(q),r=q=>$(q).getBoundingClientRect();
        const controls=[...document.querySelectorAll('#main :is(input,button,select,summary)')].filter(e=>e.checkVisibility()&&e.getClientRects().length&&e.getBoundingClientRect().height>0);
        return {height:document.documentElement.scrollHeight,controls:controls.length,
          rest:Math.ceil(r('#restRules>summary').bottom),save:Math.round(r('.ruleSave').top),
          shared:document.querySelectorAll('#main [data-act="saveSettings"]').length}
      });
      metrics.push({width,n,...m});
      assert.equal(m.shared,1);assert(m.controls<23,JSON.stringify({width,n,...m}));
      if(width===390){assert(m.rest<=m.save);assert(m.height<1200);await capture(p,'default-'+n)}
      await fits(p)
    }
    await choose(p,'even');assert(await p.isVisible('#ratingSource'));assert(!await p.isVisible('#fours'));
    await choose(p,'challenge');assert.equal(await p.inputValue('#pref'),'challenge');
    await choose(p,'custom');assert(await p.isVisible('[data-pct="0"]'));
    await fits(p);
    if(width===390){await p.locator('#factors').evaluate(el=>el.scrollIntoView({block:'center'}));await capture(p,'weights')}
    await p.check('#byCourt');assert.equal(await p.locator('#editCourts [data-cform]').count(),6);
    await p.selectOption('#cm1','s');await p.selectOption('#sc1','M');await p.selectOption('#cm4','off');
    await p.selectOption('#preset2','XX');
    await p.uncheck('#byCourt');assert.equal(await p.locator('#cm1').count(),0);
    await p.check('#byCourt');
    await p.selectOption('#numCourts','1');await p.selectOption('#numCourts','6');
    assert.equal(await p.inputValue('#sc1'),'M');assert.equal(await p.inputValue('#preset2'),'XX');assert.equal(await p.inputValue('#cm4'),'off');
    await fits(p);
    await tap(p,'ruleBack');assert.match(await p.innerText('dialog'),/放弃/);await tap(p,'close');
    assert.equal(await p.inputValue('#numCourts'),'6');
    await tap(p,'ruleBack');await tap(p,'confirmed');const a=await state(p);
    assert.equal(a.cfg.courts.length,1);assert.equal(a.cfg.pref,'social');
    await p.context().close()
  }
  fs.writeFileSync(out+'/sizes.json',JSON.stringify(metrics,null,2));console.log('PASS mobile, tablet, desktop, single and shared courts, reversing splits, dirty cancellation',metrics.filter(x=>x.width===390))
}
async function edits(b){
  const p=await open(b);
  await p.fill('#homeNames',names(6));await tap(p,'new');
  await p.click('#quickGoals [data-quick=even]');await p.selectOption('#newPref','daily');
  await p.selectOption('#newMode','s');assert(!await p.isVisible('#newInsert'));assert.match(await p.innerText('#quickGoals'),/每人交手一遍/);
  await p.selectOption('#newMode','d');assert.equal(await p.inputValue('#newPref'),'daily');
  await tap(p,'batchSave:new');assert.equal((await state(p)).cfg.pref,'daily');
  await tap(p,'nav:settings');
  await p.click('#factors>summary');await p.selectOption('#formScale','75');
  await choose(p,'even');assert.equal(await p.inputValue('#formScale'),'auto');
  await choose(p,'daily');assert.equal(await p.inputValue('#formScale'),'75');
  await p.click('#restRules>summary');await p.selectOption('#rest','clock');await p.fill('#mins','9');
  await p.selectOption('#rest','queue');assert(!await p.isVisible('#mins'));
  await choose(p,'social');await p.selectOption('#max','2');assert.match(await p.innerText('#ruleTip'),/固定轮休/);
  await p.selectOption('#max','4');assert.match(await p.innerText('#restSummary'),/4 场/);
  await p.selectOption('#max','3');await choose(p,'daily');
  await p.selectOption('#rest','clock');assert.equal(await p.inputValue('#mins'),'9');
  await p.selectOption('#flow','flex');await p.selectOption('#jumpChoice','keep');
  await p.selectOption('#flow','sync');assert(!await p.isVisible('#jumpChoice'));await p.selectOption('#flow','flex');
  assert.equal(await p.inputValue('#jumpChoice'),'keep');
  await p.click('#moreRules>summary');await p.selectOption('#insertPolicy','off');
  await p.selectOption('#cm0','s');assert(!await p.isVisible('#insertRow'));assert(!await p.isVisible('#ruleTies'));
  await p.selectOption('#cm0','d');assert.equal(await p.inputValue('#insertPolicy'),'off');
  await choose(p,'custom');
  const nums=[23,27,50,0];
  for(let i=0;i<4;i++)await p.fill('[data-pct="'+i+'"]',String(nums[i]));
  await choose(p,'social');await tap(p,'saveSettings');await p.reload();await tap(p,'nav:settings');await choose(p,'custom');
  assert.deepEqual(await p.locator('[data-pct]').evaluateAll(list=>list.map(el=>+el.value)),nums);
  await tap(p,'saveSettings');await tap(p,'nav:schedule');await p.selectOption('#planN','7');await tap(p,'generate');await tap(p,'lock:3');
  const orig=await state(p);assert(orig.plan[3].locked);
  await tap(p,'nav:settings');await choose(p,'social');await tap(p,'saveSettings');
  assert.match(await p.innerText('.ruleImpact'),/7 轮、7 场.*1 场受保护/);await capture(p,'impact');
  await tap(p,'close');assert.deepEqual((await state(p)).cfg,orig.cfg);
  await tap(p,'saveSettings');await tap(p,'confirmed');assert.deepEqual((await state(p)).plan,orig.plan);
  await p.context().close();
  console.log('PASS source, rest minutes, future starts, custom inputs, saved hidden settings, preview, cancel, lock')
}
async function migrate(b){
  const p=await open(b,390,previous);
  await tap(p,'trial');await tap(p,'nav:settings');
  await p.locator('details').filter({hasText:'活动管理'}).locator('summary').first().click();
  const dl=p.waitForEvent('download');await tap(p,'backup');
  const raw=fs.readFileSync(await (await dl).path());
  await choose(p,'challenge');
  if(!await p.isVisible('#formScale'))await p.click('#factors>summary');
  await p.selectOption('#formScale','75');
  await p.click('.ruleMenu>summary');await tap(p,'saveTpl');await p.fill('#templateName','原版兼容');await tap(p,'commitTpl');
  const old=await read(p,previous),tpl=old.templates[0];
  if(!await p.isVisible('[data-act="templates:settings"]'))await p.click('.ruleMenu>summary');
  await tap(p,'templates:settings');await tap(p,'templateMore:'+tpl.id+':settings');
  const saved=p.waitForEvent('download');await tap(p,'tplDownload:'+tpl.id);
  const data=fs.readFileSync(await (await saved).path());
  await p.goto(source(version),{timeout:40000});assert.equal(await read(p),null);
  const pick=async buffer=>{
    const chooser=p.waitForEvent('filechooser');await tap(p,'import');
    await (await chooser).setFiles({name:'sample.json',mimeType:'application/json',buffer});await tap(p,'confirmed')
  };
  await pick(raw);
  assert.deepEqual((await state(p)).cfg,old.current.cfg);assert.deepEqual((await state(p)).plan,old.current.plan);
  assert.notEqual((await state(p)).id,old.current.id);assert.deepEqual(await read(p,previous),old);
  await tap(p,'nav:settings');await tap(p,'ruleBack');await tap(p,'home');
  await pick(data);
  const item=(await read(p)).templates.find(t=>t.label===tpl.label);assert.deepEqual(item.cfg,tpl.cfg);
  await tap(p,'templates:home');await tap(p,'choose:'+item.id);await tap(p,'numbered');
  assert.equal(await p.inputValue('#homePref'),'challenge');await tap(p,'fromHome');await tap(p,'nav:settings');
  assert.equal(await p.inputValue('#ratingSource'),'challenge');assert.equal(await p.inputValue('#formScale'),'75');
  await tap(p,'ruleBack');await tap(p,'library');await tap(p,'openArchive:0');
  assert.deepEqual((await state(p)).cfg,old.current.cfg);
  await p.context().close();console.log('PASS',previous,'actual activity backup, template and history, no implicit migration')
}
async function jobs(b){
  const p=await open(b);
  await p.fill('#homeNames',names(40));await tap(p,'fromHome');await tap(p,'nav:schedule');
  await p.selectOption('#planN','30');await p.evaluate(()=>{
    window.samples=[];
    const monitor=new MutationObserver(()=>{
      const bar=document.querySelector('#planProgress');
      if(bar){window.samples.push(bar.value);if(window.cancelFirst){window.cancelFirst=false;document.querySelector('dialog [data-act=close]').click()}}
    });
    window.cancelFirst=true;
    monitor.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['value']})
  });
  await tap(p,'generate');await p.waitForFunction(()=>window.samples.length>0&&!document.querySelector('#planProgress'));
  assert.equal((await state(p)).plan.length,0);
  await tap(p,'generate');await p.locator('[data-act="lock:29"]').first().waitFor({timeout:30000});
  const samples=await p.evaluate(()=>window.samples);assert(new Set(samples).size>2);
  const a=await state(p);assert.equal(a.plan.length,30);assert.equal(a.plan.flatMap(r=>r.games).length,180);
  await p.context().close();console.log('PASS large preview: cancel without committing, then generate 180 games, progress updates',new Set(samples).size)
}
(async()=>{
 const b=await chromium.launch({channel:'msedge'});
 try{
   for(const f of [mobile,edits,migrate,jobs])if(!process.argv.includes('--only')||process.argv.includes(f.name))await f(b);
   assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);process.exitCode=1});
