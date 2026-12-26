'use strict';
// Fully local end-to-end tests. Drop or delay opaque relay frames to model
// weak reception. Neither body contents nor addresses are logged.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const wire=fs.readFileSync(require.resolve('./room-wire'),'utf8');
const html='<!doctype html><meta charset="utf-8"><script>'+wire+'</script>';
async function verify(){
 const browser=await chromium.launch({channel:'msedge'}),network=new Map(),errors=[];
 let drop=true,delay=false,lost=0,sent=0;
 async function fixture(owner){
   const c=await browser.newContext();
   await c.route('https://brt.test/**',r=>r.fulfill({body:html,contentType:'text/html'}));
   await c.routeWebSocket(/^wss:/,ws=>{
     if(ws.url().includes('itty.ws'))return;
     network.set(ws,owner);ws.onClose(()=>network.delete(ws));
     ws.onMessage(packet=>{
       if(owner&&packet.length>8000){
         if(drop&&sent++===1){drop=false;lost++;return}
         if(delay&&sent++%3===0){
           const targets=[...network.keys()];
           setTimeout(()=>targets.forEach(p=>{if(network.has(p)&&p!==ws)p.send(packet)}),210);
           return
         }
       }
       for(const p of network.keys())if(p!==ws)p.send(packet)
     })
   });
   const p=await c.newPage();
   p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(14000);
   await p.goto('https://brt.test/');return p
 }
 try{
   const [h,a,b]=await Promise.all([fixture(true),fixture(false),fixture(false)]);
   const key=await h.evaluate(async()=>{
     const owner=await RoomWire.create();
     window.host=await RoomWire.connect({code:owner.code,owner});
     window.send=(n,length=25000)=>host.publish({n,length,text:('羽'+n+'◇🏸').repeat(length)});
     if(!send(1))throw Error('publish');return owner.code
   });
   const connect=p=>p.evaluate(async code=>{
     window.received=[];window.bad=false;
     window.g=await RoomWire.connect({code,onState:s=>{
       if(s.text!==('羽'+s.n+'◇🏸').repeat(s.length))window.bad=true;
       received.push(s.n)
     },onEnd:()=>window.done=true})
   },key);
   const wait=(p,n)=>p.waitForFunction(n=>received[received.length-1]===n,n);
   await connect(a);await wait(a,1);assert.equal(lost,1);
   delay=true;
   await connect(b);await wait(b,1);
   await h.evaluate(()=>send(2));await Promise.all([wait(a,2),wait(b,2)]);
   await h.evaluate(()=>{send(3);setTimeout(()=>send(4),90);setTimeout(()=>send(5),160)});
   await Promise.all([wait(a,5),wait(b,5)]);
   await h.evaluate(()=>send(6,10));await Promise.all([wait(a,6),wait(b,6)]);
   await h.evaluate(()=>send(7));await Promise.all([wait(a,7),wait(b,7)]);
   for(const p of [a,b]){
     assert(await p.evaluate(()=>!bad&&received.every((n,i)=>!i||n>=received[i-1])))
   }
   await h.evaluate(()=>host.close(true));
   for(const p of [a,b])await p.waitForFunction(()=>window.done);
   assert.deepEqual(errors,[]);
   console.log('PASS 丢失一段、延迟乱序、迟到入房、连续修改、大小包切换和结束共享')
 }finally{await browser.close()}
}
verify().catch(e=>{console.error(e.stack);process.exitCode=1});
