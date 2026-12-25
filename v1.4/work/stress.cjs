const R=require('./engine'),assert=require('assert/strict'),fs=require('fs');
 let z=20261222;function rand(n){z=(Math.imul(z,1664525)+1013904223)>>>0;return Math.floor(z/4294967296*n)}
 const choose=xs=>xs[rand(xs.length)];
 let matches=0,attempts=0,actual=0,moves=0,over=0,dupes=0,failed=0;
 const t0=Date.now(),start=1800000000000;
 let peak=0;
 for(let trial=0;trial<360;trial++){
   const s=R.create('压力测试',R.defaults(),start);s.seed=trial;
   const n=4+rand(17),k=1+rand(6);let t=start;
   s.cfg.mode=choose(['free','sync']);s.cfg.rest=choose(['clock','skip','queue']);s.cfg.max=1+rand(5);
   s.cfg.pref=choose(['social','skill','random']);s.cfg.fair=choose(['time','games']);s.cfg.balance=rand(101);
   s.cfg.courts=Array.from({length:k},()=>({mode:choose(['d','d','a','s']),d:choose([['*'],['*'],['MM','XX'],['XX'],['MX','FX'],['FF','MF','MM']]),s:choose(['*','*','F','M','X'])}));
   for(let id=1;id<=n;id++)R.add(s,{name:String(id),sex:choose(['M','M','F','F','U']),play:choose(['a','a','a','d','s']),insert:!!rand(4),skill:rand(11)},t);
   if(rand(2))s.rules={'1-2':choose(['wish','fix','ban']),'3-4':'ban'};
   for(let r=0;r<13;r++){
     const busy=R.occupied(s);const p=choose(s.players);
     if(!busy.has(p.id)&&!rand(5)){
       R.hold(s,p,p.status!=='ready'?'resume':choose(['clock','away','skip','queue','resume']),t);moves++
     }
     R.tick(s,t);
     const ts=performance.now();
     const gs=R.draw(s,t);attempts++;
     peak=Math.max(peak,performance.now()-ts);
     if(gs.length){
       const list=gs.flatMap(R.ids);
       if(new Set(list).size!==list.length||list.some(id=>busy.has(id)))dupes++;
       assert.equal(R.validate(s,gs),'');
       for(const g of gs){
         const ps=R.ids(g).map(id=>R.byId(s,id));assert.ok(ps.every(p=>!p.hold&&p.status==='ready'&&p.streak<s.cfg.max));
         const d=ps.length===4,co=s.cfg.courts[g.c];
         const sex=R.sexCode(g.teams.map(team=>team.map(x=>R.byId(s,x))));
         assert.ok(d?(co.d.includes('*')||co.d.includes(sex)):(co.s==='*'||co.s===sex));
         if(g.insert)assert.ok(ps.every(p=>p.play!=='d'&&p.insert));
         if(d)assert.ok(g.teams.every(a=>s.rules[R.key(...a)]!=='ban'))
       }
       if(R.begin(s,gs,t))failed++;
       actual++;
     }
     if(!R.live(s).length){
       s.clock=t+s.cfg.mins*R.MIN;t=s.clock;R.tick(s,t);continue
     }
     const ended=s.cfg.mode==='sync'||rand(3)===0?R.live(s):[choose(R.live(s))];
     for(const g of ended){t+=R.MIN*(1+rand(8));R.finish(s,g.c,t,rand(2)?[21,rand(20)]:null);matches++}
     if(s.players.some(p=>p.peak>s.cfg.max))over++;
     if(!rand(6))s.players=R.copy(s.players);
   }
 }
 const result={trials:360,attempts,actual,matches,moves,over,dupes,failed,peakMs:Math.round(peak),elapsed:(Date.now()-t0)/1000};
 console.log(result);fs.writeFileSync('stress.json',JSON.stringify(result,null,2));assert.equal(over+dupes+failed,0);
