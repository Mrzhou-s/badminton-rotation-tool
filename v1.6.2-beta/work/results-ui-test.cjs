'use strict';
const chooseMode=require('./choose-mode.cjs');
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {init,by,tap,txt,visible,absent,closed,count,score,errors,output,url}=require('./collaboration-test.cjs');
const R=require('./engine');
const storage='yuqiu.rotate.v1.6.2-beta',weights=[25,25,50,0];
const data=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),storage);
const state=async p=>(await data(p)).current;
const values=p=>p.locator('[data-pct]').evaluateAll(els=>els.map(el=>+el.value));
const set=(p,i,v)=>p.fill('[data-pct="'+i+'"]',String(v));
const snap=async(p,file,q)=>{
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),file);
  const dest={path:output+'/'+file+'.png',animations:'disabled'};
  if(q)await p.locator(q).first().screenshot({...dest,style:'#mobile,#toast{visibility:hidden!important}'});else await p.screenshot(dest)
};
const download=async(p,act)=>{
  const file=p.waitForEvent('download');await tap(p,act);return fs.readFileSync(await (await file).path())
};
const load=async(p,buffer)=>{
  const picker=p.waitForEvent('filechooser');await tap(p,'import');
  await (await picker).setFiles({name:'backup.json',mimeType:'application/json',buffer});await tap(p,'confirmed')
};
async function setWeights(p,check){
  await tap(p,'nav:settings');await chooseMode(p,'custom');
  if(check){
    for(const bad of ['-1','1.5','101','','a']){
      await set(p,0,bad);await txt(p,'#weightHint','整数');
      assert.equal(await p.getAttribute('[data-pct="0"]','aria-invalid'),'true')
    }
    await set(p,0,'0');await txt(p,'#weightHint','还差');
    await tap(p,'saveSettings');await visible(p,'saveSettings');
    await set(p,0,'100');await txt(p,'#weightHint','超出');
    await tap(p,'restoreFactors');await txt(p,'#weightTotal','100%');
    await set(p,0,12);await p.locator('[data-factor="1"]').press('ArrowRight');
    assert.equal((await values(p))[0],12)
  }
  for(let i=0;i<4;i++){
    await set(p,i,weights[i]);assert.deepEqual((await values(p)).slice(0,i+1),weights.slice(0,i+1));
    assert.equal(+(await p.inputValue('[data-factor="'+i+'"]')),weights[i])
  }
  await txt(p,'#weightTotal','100%');
  if(check){
    await snap(p,'keyboard','#factors');
    await p.addStyleTag({content:'html{font-size:125%!important}'});
    await snap(p,'keyboard-large','#factors');
    assert.ok(await p.locator('.factor').evaluateAll(rows=>rows.every(row=>row.scrollWidth<=row.clientWidth+1)));
    await p.locator('[data-factor="0"]').press('ArrowRight');
    const adjusted=await values(p);assert.equal(adjusted[0],26);assert.equal(adjusted.reduce((a,b)=>a+b),100);
    for(let i=0;i<4;i++)await set(p,i,weights[i])
  }
  await tap(p,'saveSettings');if(await p.locator('.ruleImpact').count())await tap(p,'confirmed');await visible(p,'startAll')
}
async function play(p,a=21,b=15,finishAt){
  await tap(p,'startAll');
  if(finishAt)await p.clock.setFixedTime(finishAt);
  await tap(p,'endAll');
  if(a==='win')await tap(p,'winner:1');else if(a!==null)await score(p,a,b);
  await tap(p,'finishScore:0');await closed(p)
}
async function end(p){
  await tap(p,'liveMore');await tap(p,'endActivity');await tap(p,'confirmed');await p.waitForSelector('.finalHeader')
}
async function local(b){
  const p=await init(b,320);await p.goto(url);await tap(p,'trial');
  await setWeights(p,true);assert.deepEqual((await state(p)).cfg.weights,weights);
  await p.reload();await tap(p,'nav:settings');assert.deepEqual(await values(p),weights);
  await p.locator('.ruleMenu>summary').click();await tap(p,'saveTpl');await p.locator('#withRoster').check();await tap(p,'commitTpl');
  assert.deepEqual((await data(p)).templates[0].cfg.weights,weights);
  await tap(p,'nav:schedule');await tap(p,'scheduleView:all');
  if((await state(p)).plan.length<6){await p.selectOption('#planN','9');await tap(p,'generate')}
  await tap(p,'lock:5');const locked=(await state(p)).plan[5];assert.ok(locked.locked);
  await tap(p,'nav:live');await tap(p,'startAll');await tap(p,'liveMore');await tap(p,'endActivity');
  await txt(p,'dialog','还有比赛进行中');await tap(p,'close');
  await tap(p,'endAll');await score(p,21,15);await tap(p,'finishScore:0');
  await tap(p,'nav:stats');await tap(p,'statsTab:rank');await count(p,'.standing',4);
  assert.deepEqual(await p.locator('.standing').evaluateAll(rows=>rows.map(r=>r.dataset.place)),['1','1','3','3']);
  await txt(p,'.rankings','+6');await txt(p,'.rankings','-6');
  await p.locator('.standing summary').first().click();await snap(p,'ranks','.statsPanel');
  await tap(p,'nav:schedule');await tap(p,'scheduleView:all');await tap(p,'hscore:1');await score(p,17,21);await tap(p,'histSave:1');
  await tap(p,'nav:stats');await tap(p,'statsTab:rank');await txt(p,'.rankings','+4');
  await tap(p,'nav:live');await tap(p,'undo');
  assert.deepEqual((await state(p)).history[0].score,[21,15]);
  await play(p,'win');await play(p,null);await tap(p,'nav:stats');await tap(p,'statsTab:rank');
  await txt(p,'.rankings','暂时并列');await tap(p,'nav:live');
  await tap(p,'liveMore');await tap(p,'endActivity');await tap(p,'close');
  assert.ok(!(await state(p)).endedAt);
  await end(p);await absent(p,'startAll');await txt(p,'.rankings','最终排名');
  const done=await state(p);assert.ok(done.endedAt);assert.equal(done.history.length,3);
  assert.deepEqual(done.plan.find(r=>r.locked).games,locked.games);
  await p.locator('#analysis summary').click();await txt(p,'#analysisBody','已完赛对抗质量');
  assert.ok(!(await p.locator('#analysisBody').innerText()).includes('同一名单试排'));
  await p.locator('#analysis summary').click();
  await p.reload();await visible(p,'resumeActivity');await snap(p,'final');await p.reload();await visible(p,'resumeActivity');
  await tap(p,'nav:schedule');await absent(p,'hscore:1');await tap(p,'nav:stats');
  await tap(p,'exportMenu');await tap(p,'picture:rank');
  const pic=await download(p,'saveImage');assert.equal(pic.subarray(1,4).toString(),'PNG');
  fs.writeFileSync(output+'/ranking-export.png',pic);await tap(p,'close');
  await tap(p,'exportMenu');const csv=(await download(p,'csv:stats')).toString('utf8');
  assert.ok(csv.includes('"排名组别","组内名次","胜场","净胜分"')&&csv.includes('"-6"')&&csv.includes('"6"'));
  if(!await by(p,'backup').count())await tap(p,'exportMenu');
  const backup=await download(p,'backup');
  const q=await init(b);await q.goto(url);await load(q,backup);await visible(q,'resumeActivity');
  const copy=await state(q);assert.equal(copy.endedAt,done.endedAt);assert.deepEqual(copy.cfg.weights,weights);
  await tap(q,'resumeActivity');await tap(q,'confirmed');await visible(q,'startAll');
  const resumed=await state(q);assert.ok(!resumed.endedAt);
  assert.deepEqual(resumed.history,done.history);assert.deepEqual(resumed.plan.find(r=>r.locked).games,locked.games);
  await play(q);assert.equal((await state(q)).history.length,4);
  assert.equal((await state(p)).history.length,3);
  await q.context().close();await p.context().close();
  console.log('PASS keyboard, slider, template, edit/undo, partial scores, ranks, settlement, CSV, reload, import, locked schedule, resume')
}
async function manualResume(b){
  const p=await init(b,390);await p.goto(url);
  await p.fill('#homeNames','A、B、C、D、E、F、G、H、I、J、K、L');await tap(p,'fromHome');
  await tap(p,'startAll');await tap(p,'score:0');await score(p,21,9);await tap(p,'saveScore:0');
  await tap(p,'score:1');await score(p,20,22);await tap(p,'saveScore:1');
  await tap(p,'endAll');await tap(p,'confirmed');await tap(p,'nav:stats');await tap(p,'statsTab:rank');
  await count(p,'.standing',8);await txt(p,'.rankings','+12');await txt(p,'.rankings','-2');
  await tap(p,'nav:live');await tap(p,'swap:1');const a=await p.inputValue('#mA0'),v=await p.inputValue('#mB0');
  await p.selectOption('#mA0',v);await p.selectOption('#mB0',a);await tap(p,'swapSave:-1:1');
  const preview=(await data(p)).preview;assert.equal(preview.find(w=>w.c===1).teams[0][0],+v);
  await tap(p,'liveMore');await tap(p,'endActivity');
  await p.evaluate(()=>{const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,value){
      if(k==='yuqiu.rotate.v1.6.2-beta'){Storage.prototype.setItem=write;throw new Error('storage unavailable')}
      return write.call(this,k,value)
    }
  });
  await tap(p,'confirmed');await txt(p,'#formError','未能保存');assert.ok(!(await state(p)).endedAt);
  await tap(p,'close');await end(p);await p.reload();await visible(p,'resumeActivity');
  assert.deepEqual((await state(p)).heldDraft,preview);
  await tap(p,'resumeActivity');await tap(p,'confirmed');await visible(p,'startAll');
  assert.deepEqual((await data(p)).preview,preview);
  await tap(p,'startAll');assert.deepEqual((await state(p)).running[1].teams,preview.find(q=>q.c===1).teams);
  await p.context().close();console.log('PASS two courts scoring, failed save, manual fixture retained after ending and reloading')
}
async function migration(b){
  const p=await init(b);await p.goto(pathToFileURL(path.resolve('../../v1.5.3/BRT-v1.5.3.html')).href);
  await tap(p,'trial');await play(p);await tap(p,'nav:stats');await tap(p,'exportMenu');
  const file=await download(p,'backup'),before=await p.evaluate(()=>localStorage.getItem('yuqiu.rotate.v1.5.3'));
  assert.ok(before);await p.goto(url);await load(p,file);await visible(p,'startAll');
  const current=await state(p);assert.deepEqual(current.history[0].score,[21,15]);assert.equal(current.plan.length,8);
  assert.equal(before,await p.evaluate(()=>localStorage.getItem('yuqiu.rotate.v1.5.3')));
  await tap(p,'nav:stats');await tap(p,'statsTab:rank');await txt(p,'.rankings','+6');await p.context().close();
  console.log('PASS import isolated 1.5.3 copy')
}
async function room(b,mode){
  const h=await init(b),a=await init(b,360),open=mode==='open';
  const fixture=JSON.parse(fs.readFileSync('../../v1.6-beta/outputs/BRT-v1.6-beta-七人试排.json'));
  fixture.activity.cfg.pref='even';
  await h.goto(url);await load(h,Buffer.from(JSON.stringify(fixture)));await visible(h,'startAll');
  // Longer than the recent-games window of the compact spectator view.
  for(let i=1;i<=6;i++)await play(h,21,10+i);
  await tap(h,'roomHost');await h.check('input[name=signupMode][value='+mode+']');
  await tap(h,'roomCreate');await txt(h,'#hostSignal','房间已连接');
  const hash=(await h.inputValue('#inviteURL')).split('#')[1];
  assert.ok(hash.startsWith('room=B62B-'));await tap(h,'close');await a.goto(url+'#'+hash);
  if(open){
    await txt(a,'#guestStatus','已连接');
    await setWeights(a,false);
    await h.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).current.cfg.pref==='custom',storage);
    assert.deepEqual((await state(h)).cfg.weights,weights);
    await tap(a,'liveMore');await absent(a,'endActivity');await tap(a,'close');
    await tap(a,'nav:stats');await tap(a,'statsTab:rank')
  }else{await visible(a,'roomRank');await tap(a,'roomRank')}
  const totals=async (p,expected)=>p.waitForFunction(n=>[...document.querySelectorAll('.standing strong')].reduce((sum,q)=>sum+Number(q.textContent),0)===n,expected);
  await totals(a,12);await groupedSeven(a);await play(h,21,17);await totals(a,14);
  await end(h);await txt(a,'.rankings','最终排名');await absent(a,'resumeActivity');await absent(a,'startAll');
  const read=p=>p.locator('.standing').allTextContents();
  await groupedSeven(a);await groupedSeven(h);
  assert.deepEqual(await read(a),await read(h));
  await snap(a,mode+'-final','.rankings');
  await h.reload();await visible(h,'resumeActivity');
  await tap(h,'resumeActivity');await tap(h,'confirmed');await visible(h,'startAll');
  if(open){await visible(a,'startAll');await txt(a,'#guestStatus','已连接')}
  else{await visible(a,'roomRank');await absent(a,'roomStart:1')}
  await end(h);await txt(a,'.rankings','最终排名');
  await tap(h,'roomHost');await tap(h,'roomMore');await tap(h,'roomStop');await tap(h,'confirmed');await txt(a,'#guestStatus','已结束');
  await absent(h,'roomHost');await count(a,'.rankings',0);
  await h.context().close();await a.context().close();console.log('PASS',mode,'entire standings and live update, read-only results, refresh, resume, stop')
}
async function groupedSeven(p){
  for(const [sex,n] of [['M',5],['F',2]]){
    const q='.rankGroup[data-sex="'+sex+'"] ';
    await count(p,q+'.standing',n);await count(p,q+'.rankMeta',n);
    assert.equal(await p.locator(q+'.standing').first().getAttribute('data-place'),'1')
  }
}
const widths=[320,360,390,430,601,768,840,1024,1280];
async function matchLayout(p){
  const choices=()=>p.locator('[data-choice]').evaluateAll(els=>els.map(o=>o.querySelector('b')?.textContent||o.textContent));
  const mode=(n,v)=>p.selectOption('#cm'+n,v);
  assert(!(await choices()).includes('每人交手一遍'));
  await txt(p,'#formNote','50%');
  for(const [value,note] of [[0,'不按胜负'],[25,'偶尔'],[50,'兼顾'],[75,'连续'],[100,'更重视']]){
    await p.selectOption('#formScale',String(value));await txt(p,'#formNote',note)
  }
  await p.selectOption('#formScale','auto');
  await p.uncheck('#adapt');await txt(p,'#adaptNote','关闭额外');
  await p.check('#adapt');await txt(p,'#adaptNote','势均力敌');
  for(const width of widths){
    await p.setViewportSize({width,height:872});
    const check=await p.evaluate(()=>{
      const rect=e=>e.getBoundingClientRect(),y=e=>rect(e).top+rect(e).height/2;
      const bars=[...document.querySelectorAll('.factor')];
      const first=rect(bars[0].querySelector('input[type=range]'));
      return bars.every(bar=>{
        const [name,slider,,field]=bar.children,input=field.querySelector('input'),unit=field.querySelector('span');
        const range=document.createRange();range.selectNodeContents(name);
        const label=range.getBoundingClientRect();
        return Math.abs(label.right-rect(name).right)<1.5&&Math.abs(y(name)-y(input))<1&&
          Math.abs(y(input)-y(unit))<1&&rect(slider).left===first.left&&rect(slider).right===first.right&&
          (innerWidth<=600?rect(slider).top>=rect(name).bottom:Math.abs(y(slider)-y(name))<1)&&
          bar.scrollWidth<=bar.clientWidth+1
      })
    });
    assert.ok(check,'factor alignment '+width);
    if(width===1280||width===320)await snap(p,'match-'+width,'#factors')
  }
  await p.setViewportSize({width:390,height:844});
  await mode(0,'s');assert.deepEqual((await choices()).sort(),['每人交手一遍','公平抽签'].sort());
  await chooseMode(p,'random');await txt(p,'#preferenceNote','抽签');
  await chooseMode(p,'cycle');await txt(p,'#preferenceNote','每两人');
  await p.selectOption('#numCourts','2');assert.equal(await p.locator('#cm1').count(),0);await p.check('#byCourt');await mode(1,'s');
  assert.ok((await choices()).includes('每人交手一遍'));
  await chooseMode(p,'cycle');await txt(p,'#preferenceNote','合并计算');
  await mode(0,'d');assert.equal(await p.inputValue('#pref'),'custom');
  assert(!(await choices()).includes('每人交手一遍'));
  for(const [key,note] of [['even','50%'],['skill','75%'],['challenge','100%'],['daily','不看自评']]){
    await chooseMode(p,key);if(!await p.locator('#factors[open]').count())await p.click('#factors>summary');await txt(p,'#formNote',note)
  }
  // Deliberately leave the temporary edits unsaved.
  await p.reload();await visible(p,'nav:live');
  await p.addStyleTag({content:'#toast{visibility:hidden!important}'})
}
async function rankLayout(p){
  const start=p.viewportSize();
  for(const width of widths){
    await p.setViewportSize({width,height:884});
    const offender=await p.evaluate(()=>{
      const rect=e=>e.getBoundingClientRect();
      const middle=e=>{const r=document.createRange();r.selectNodeContents(e);
        const b=r.getBoundingClientRect();return b.left+b.width/2};
      for(const group of document.querySelectorAll('.rankGroup')){
        const [head,...rows]=group.querySelectorAll('.rankLine');
        let fields=null;
        for(const row of rows){
          for(const i of [0,2,3])if(Math.abs(middle(head.children[i])-middle(row.children[i]))>1)return 'column '+i;
          if(rect(head.children[1]).left!==rect(row.children[1]).left)return 'name';
          if(!row.querySelector('.rankMeta'))continue;
          const parts=[...row.querySelectorAll('.rankMeta>span')];
          if(!fields)fields=parts.map(p=>rect(p).left);
          for(const [i,p] of parts.entries())if(Math.abs(fields[i]-rect(p).left)>1||p.scrollWidth>p.clientWidth+1)return 'details '+i;
          if(row.scrollWidth>row.clientWidth+1)return 'row overflow'
        }
      }
      return ''
    });
    assert.equal(offender,'',width+'px alignment '+offender);
    if(width===1024||width===320)await snap(p,'ranks-'+width,'.rankings')
  }
  await p.setViewportSize(start)
}
async function sample(b){
  const p=await init(b,390);await p.goto(url);
  let stamp=Date.now();
  await p.clock.setFixedTime(stamp);
  const file=fs.readFileSync('../../v1.6-beta/outputs/BRT-v1.6-beta-七人试排.json');
  await load(p,file);await visible(p,'startAll');
  const first=await state(p);assert.equal(first.plan.length,18);
  assert.deepEqual(first.cfg.weights,weights);assert.deepEqual(first.cfg.courts[0].d,['MM','XX']);
  await p.addStyleTag({content:'#toast{visibility:hidden!important}'});
  await tap(p,'nav:settings');await snap(p,'seven-settings','#factors');
  await matchLayout(p);
  await tap(p,'nav:live');
  for(let j=0;j<18;j++){
    const points=[[21,19],[16,21],[21,14],[21,11],[18,21]][j%5];
    stamp+=(9*60+(j*89)%320)*1000;
    await play(p,...points,stamp);
    const s=await state(p);assert.equal(s.history.length,j+1);
    const n=s.players.map(q=>q.games);assert.ok(Math.max(...n)-Math.min(...n)<=1);
    assert.ok(s.players.every(q=>q.peak<=3));
    if(j===6)assert.ok(n.every(q=>q===4));
    if(j===12){
      await tap(p,'nav:stats');await tap(p,'statsTab:rank');await groupedSeven(p);await snap(p,'seven-ranks','.statsPanel');
      await tap(p,'nav:live')
    }
  }
  await end(p);await snap(p,'seven-final');const s=await state(p);
  assert.deepEqual(s.players.map(q=>q.games).sort((a,b)=>a-b),[10,10,10,10,10,11,11]);
  await count(p,'.standing',7);await groupedSeven(p);await rankLayout(p);
  const meta=await p.locator('.standing').evaluateAll(els=>els.map(el=>[el.querySelector('b').textContent,el.querySelector('.rankMeta').innerText]));
  for(const [name,str] of meta){
    const r=s.players.find(x=>x.name===name);
    const hhmmss=new Date(r.ms).toISOString().slice(11,19).replace(/^0/,'');
    assert.ok(str.includes('单打 0')&&str.includes('双打 '+r.games)&&str.includes('上场 '+hhmmss),str)
  }
  assert.equal(s.players.reduce((n,r)=>n+r.ms,0),s.history.reduce((n,g)=>n+4*(g.end-g.start),0));
  const report=await p.locator('.standing').evaluateAll(r=>r.map(el=>[...el.querySelectorAll('summary>*')].map(v=>v.textContent)));
  assert.equal(report.reduce((n,row)=>n+Number(row[3]),0),0);
  assert.equal(report.reduce((n,row)=>n+Number(row[2]),0),36);
  await tap(p,'exportMenu');await tap(p,'picture:rank');const pic=await download(p,'saveImage');
  fs.writeFileSync(output+'/seven-ranking.png',pic);await tap(p,'close');
  await tap(p,'exportMenu');const csv=(await download(p,'csv:stats')).toString('utf8');
  assert.equal(csv.match(/"男子组"/g).length,5);assert.equal(csv.match(/"女子组"/g).length,2);
  await tap(p,'home');await tap(p,'trial');await tap(p,'confirmed');
  await tap(p,'library');await tap(p,'openArchive:0');await visible(p,'resumeActivity');
  assert.equal((await state(p)).endedAt,s.endedAt);await tap(p,'resumeActivity');await tap(p,'confirmed');
  assert.equal((await state(p)).history.length,18);
  await p.context().close();console.log('PASS seven-person example, 18 games, nine widths, column alignment, form scales, singles options, export, archive and resume')
}
// Use actual start/finish events in a local backup to check mixed disciplines,
// a late gender edit, and the table heading used by a long export.
async function groupsAndPages(b){
  const p=await init(b,320);
  const cfg=R.defaults();cfg.pref='social';cfg.courts=[R.court(),R.court('s')];
  let at=Date.now()-5*3600000;
  const s=R.create('分组排名测试',cfg,at);
  for(let i=1;i<=40;i++)R.add(s,{name:'球友'+i,sex:i===1?'U':i<=10?'M':'F'},at);
  const finish=(c,teams,ms,score)=>{
    assert.equal(R.begin(s,[{c,teams}],at),'');
    at+=ms;R.finish(s,c,at,score);at+=60000
  };
  for(let i=1;i<=40;i+=4)finish(0,[[i,i+1],[i+2,i+3]],600000,[21,15]);
  finish(1,[[1],[11]],375000,[21,18]);
  finish(1,[[2],[12]],395000,[21,18]);
  finish(1,[[5],[13]],220000,[21,18]);
  finish(1,[[6],[14]],390000,[21,18]);
  finish(1,[[5],[15]],170000,null);
  const backup=Buffer.from(JSON.stringify({format:'羽球轮转助手-1.6.2-beta',saved:at,activity:s}));
  await p.goto(url);await load(p,backup);await visible(p,'startAll');
  const stats=async()=>{await tap(p,'nav:stats');await tap(p,'statsTab:rank');await count(p,'.standing',40)};
  await stats();await count(p,'.rankGroup',3);
  await txt(p,'.rankGroup[data-sex=U]','球友1');await txt(p,'.rankGroup[data-sex=U]','16:15');
  await tap(p,'nav:players');await tap(p,'edit:1');await p.selectOption('#psex','M');await tap(p,'saveP:1');await closed(p);
  await stats();await count(p,'.rankGroup',2);await count(p,'.rankGroup[data-sex=M] .standing',10);
  const lead=p.locator('.rankGroup[data-sex=M] .standing');
  assert.deepEqual((await lead.locator('b').allTextContents()).slice(0,4),['球友5','球友2','球友6','球友1']);
  assert.deepEqual(await lead.evaluateAll(arr=>arr.slice(0,4).map(el=>el.dataset.place)),['1','2','3','4']);
  await txt(p,'.rankGroup[data-sex=M]','16:15');
  await txt(p,'.rankGroup[data-sex=M] .standing:first-of-type .rankMeta','单打 2');
  await txt(p,'.rankGroup[data-sex=M] .standing:first-of-type .rankMeta','双打 1');
  await txt(p,'.rankGroup[data-sex=M] .standing:first-of-type .rankMeta','共 3 场');
  for(const width of [320,360,390,430,840,1280]){
    await p.setViewportSize({width,height:844});
    const ok=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
      [...document.querySelectorAll('.rankLine,.rankMeta,.rankGroup')].every(e=>e.scrollWidth<=e.clientWidth+1));
    assert.ok(ok,'ranking width '+width)
  }
  await p.setViewportSize({width:360,height:844});
  await snap(p,'rank-tiebreaks','.rankGroup[data-sex=M]');
  await tap(p,'exportMenu');const csv=(await download(p,'csv:stats')).toString('utf8');
  assert.ok(csv.includes('"球友1","2","1","1","16:15"'));
  assert.match(csv,/"球友1",[^\n]+"男子组","4","2","9"/);
  await p.evaluate(()=>{
    const print=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(value,...args){
      if(this.canvas.width===1100)window.printed.push(value);
      return print.call(this,value,...args)
    };window.printed=[]
  });
  await tap(p,'exportMenu');await tap(p,'picture:rank');await visible(p,'picture:rank:1');
  const words=()=>p.evaluate(()=>window.printed.splice(0));
  const first=await words();assert.ok(first.includes('男子组')&&first.includes('女子组')&&first.includes('16:15'));
  await tap(p,'picture:rank:1');await visible(p,'picture:rank:0');const second=await words();
  assert.ok(second.includes('女子组')&&!second.includes('男子组'));
  const names=first.concat(second).filter(v=>/^球友\d+$/.test(v));
  assert.equal(names.length,40);assert.equal(new Set(names).size,40);
  fs.writeFileSync(output+'/rank-page2.png',await download(p,'saveImage'));
  await p.context().close();console.log('PASS 40 players, grouping after edit, same-score games before time, six widths, CSV and paginated PNG')
}
async function main(){
  fs.mkdirSync(output,{recursive:true});
  const b=await chromium.launch({channel:'msedge',headless:true});
  try{
    if(process.argv.includes('--groups')){await groupsAndPages(b);assert.deepEqual(errors,[]);return}
    if(process.argv.includes('--sample')){await sample(b);assert.deepEqual(errors,[]);return}
    if(!process.argv.includes('--public')&&!process.argv.includes('--rooms')){await local(b);await manualResume(b);await migration(b);await sample(b);await groupsAndPages(b)}
    if(!process.argv.includes('--local'))for(const mode of ['host','open'])await room(b,mode);
    assert.deepEqual(errors,[])
  }catch(e){
    for(const c of b.contexts())for(const p of c.pages()){
      console.log((await p.locator('#toast,#formError,#guestStatus,#hostSignal,h1,h2').allInnerTexts()).join(' ').slice(-240))
    }
    console.log(errors);throw e
  }finally{await b.close()}
}
main().catch(e=>{console.error(String(e.stack||e).replace(/#room=[A-Z2-9-]+/g,'#room=[removed]'));process.exitCode=1});
