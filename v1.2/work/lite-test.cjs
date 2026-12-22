'use strict';
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const which=process.argv[2]||'edge',lib=require('playwright-core');
const output=path.resolve('output/playwright');
const fileURL=pathToFileURL(path.resolve('../BRT-v1.2.html')).href;
const names=['周宁','小杰','林一','陈可','夏禾','小雨'];
const results=[];
(async()=>{
 const b=await (which==='edge'?lib.chromium.launch({headless:true,channel:'msedge'}):lib.webkit.launch({headless:true}));
 try{
   const ctx=await b.newContext({offline:true,javaScriptEnabled:false,isMobile:true,hasTouch:true,locale:'zh-CN',userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 MicroMessenger/8.0.55',viewport:{width:390,height:844}});
   const p=await ctx.newPage();p.setDefaultTimeout(2900);
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('external '+r.url())});
   const Q=sel=>p.locator(sel),tap=async key=>Q('label[for="'+key+'"]').tap();
   const snap=async x=>p.screenshot({path:path.join(output,x+'-'+which+'.png'),animations:'disabled',fullPage:true});
   for(const [width,height] of [[390,844],[320,640],[1360,850]]){
     await p.setViewportSize({width,height});await p.goto(fileURL);
     assert.equal(await Q('#homeNames').count(),0);assert.equal(await Q('#mobile').isVisible(),false);
     assert.equal(await Q('.pickRound:visible').count(),0);assert.equal(await Q('.benchTitle:visible').count(),0);
     for(const [preset,n] of [['mix',6],['single',4],['doubles',6]]){
       await tap('tab-'+preset);
       const root='.'+preset+' ';
       assert.equal(await Q('.quickForm:visible').count(),1);
       assert.equal(await Q(root+'.qname:visible').count(),n);
       assert.equal(await Q('.allRows[open]').count(),0);
       for(let j=1;j<=n;j++)await Q(root+'.q'+j+' input').fill(names[j-1]);
       await tap('play-'+preset);
       if(width===390&&preset==='mix')await snap('lite-mix');
       let counts=names.slice(0,n).map(()=>0),peak=counts.slice(),pairs=new Set();
       const rows=await Q(root+'tbody tr').evaluateAll(list=>list.map(row=>Array.from(row.cells,td=>td.textContent)));
       assert.equal(rows.length,n===6?9:6);
       for(const [round,game,bench] of rows){
         await tap(preset+'-'+round);
         assert.ok(await Q('#'+preset+'-'+round).isChecked());
         const expected=game.split(' 对 ').map(side=>side.split('＋').map(Number));
         const rest=bench.split('、').map(Number);
         const view=await Q(root+'.qname input').evaluateAll(inputs=>inputs.map((el,i)=>{const r=el.getBoundingClientRect();return [i+1,el.value,r.x,r.y,r.width,r.height]}));
         const split=(await Q(root+'.benchTitle').boundingBox()).y;
         const mid=width/2;
         const actual=[[],[]],off=[];
         for(const [id,val,x,y,w,h] of view){
           assert.equal(names[id-1],val);assert.ok(x>=0&&x+w<=width+1);
           if(y>split){off.push(id);peak[id-1]=0}else{
             actual[x+w/2<mid?0:1].push(id);
             counts[id-1]++;peak[id-1]++;assert.ok(peak[id-1]<=2);
           }
           assert.ok(h>=40);
           for(const [other,,ox,oy,ow,oh] of view)if(id!==other)
             assert.ok(x+w<=ox+0.1||ox+ow<=x+0.1||y+h<=oy+0.1||oy+oh<=y+0.1,'overlapping inputs');
         }
         const sort=a=>a.slice().sort().join();
         assert.deepEqual(actual.map(sort),expected.map(sort),JSON.stringify({round,expected,actual,view}));
         assert.equal(sort(off),sort(rest));
         (n===4?[actual.flat()]:actual).forEach(t=>pairs.add(sort(t)));
         assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
         if(width===320&&preset==='single'&&round==='3')await snap('lite-320')
       }
       assert.equal(pairs.size,n===4?6:preset==='mix'?14:15);
       assert.ok(counts.every(x=>x===(n===6?6:3)));
       await tap('play-'+preset);
       assert.equal(await Q('.pickRound:visible').count(),0);
       await Q(root+'.allRows summary').tap();assert.equal(await Q('tbody tr:visible').count(),rows.length);await Q(root+'.allRows summary').tap();
       results.push({width,preset,rounds:rows.length,pairs:pairs.size,counts});
     }
     await tap('tab-mix');assert.equal(await Q('.mix .q1 input').inputValue(),names[0]);
     await Q('#wxGuide summary').tap();assert.equal(await Q('#supportCode').isVisible(),true);
   }
   assert.deepEqual(errors,[]);
   const ret={which,engine:b.version(),javascript:false,errors,results};
   fs.writeFileSync('lite-'+which+'.json',JSON.stringify(ret,null,2));
   console.log(which,'OK, JavaScript disabled, mobile taps and table compared:',results.length,'layouts',results.reduce((s,r)=>s+r.rounds,0),'rounds');
 }finally{await b.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
