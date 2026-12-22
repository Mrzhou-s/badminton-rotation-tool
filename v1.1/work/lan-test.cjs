const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),http=require('node:http'),{spawn,execFileSync}=require('node:child_process');
const folder=path.resolve('output/lan-test'),result=path.resolve('output/playwright');
const waitFile=path.join(folder,'stop.txt');
const html=fs.readFileSync(path.resolve('../outputs/羽毛球多人轮转助手-1.1.html'));
if(fs.existsSync(waitFile))fs.unlinkSync(waitFile);
const server=spawn(path.join(folder,'Verify.exe'),[],{cwd:folder,windowsHide:true});
let errors='',out='';
server.stderr.on('data',c=>errors+=c);
let resolveUrl,rejectUrl;
const started=new Promise((resolve,reject)=>{resolveUrl=resolve;rejectUrl=reject});
server.stdout.on('data',c=>{out+=c;let m=out.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)resolveUrl(m[0])});
const done=new Promise(res=>server.on('exit',c=>{res(c);if(!out)rejectUrl(new Error('Test window failed '+c+' '+errors.slice(0,2000)))}));
const timer=setTimeout(()=>rejectUrl(new Error('Window not ready '+errors)),10000);
function request(url,route='',method='GET',headers={}){return new Promise((resolve,reject)=>{
 const r=http.request(url+route,{agent:false,headers,method,timeout:5000},response=>{
  let parts=[];response.on('data',part=>parts.push(part));response.on('end',()=>resolve({code:response.statusCode,headers:response.headers,data:Buffer.concat(parts)}))
 });
 r.on('error',reject);r.on('timeout',()=>r.destroy(new Error('timeout')));r.end();
})}
(async()=>{
 let url;
 try{
   url=await started;clearTimeout(timer);
   const qr=execFileSync('python',['-X','utf8','-c',`import sys
sys.path.insert(0,'tools/decoder')
from PIL import Image
import zxingcpp
for f in ('code.png','during.png'):
 r=zxingcpp.read_barcode(Image.open('output/lan-test/'+f))
 assert r is not None,f
 print(r.text)`],{windowsHide:true,encoding:'utf8'}).trim().split(/\s+/);
   assert.deepEqual(qr,[url,url]);
   for(const name of ['before','during'])fs.copyFileSync(path.join(folder,name+'.png'),path.join(result,'lan-'+name+'.png'));
   const h=await request(url);assert.equal(h.code,200);assert.ok(h.data.equals(html));assert.match(h.headers['content-type'],/text\/html; charset=utf-8/);
   const attachment=await request(url,'offline.html');
   assert.equal(attachment.code,200);assert.match(attachment.headers['content-disposition'],/^attachment;/);assert.ok(attachment.data.equals(html));
   const head=await request(url,'index.html','HEAD');assert.equal(head.code,200);assert.equal(head.data.length,0);assert.equal(+head.headers['content-length'],html.length);
   for(const [route,method,headers,status] of [['?from=wx','GET',{},200],['a','GET',{},404],['','POST',{},405],['','GET',{Host:'other.invalid'},403],['index.html','PUT',{},405],['share.json','GET',{},404],['files/data.html','HEAD',{},404]]) {
     const x=await request(url,route,method,headers);assert.equal(x.code,status);if(status!==200)assert.equal(x.data.length,0)
   }
   await Promise.all(Array.from({length:12},async()=>{let r=await request(url);assert.ok(r.data.equals(html))}));
   console.log('PASS Windows loopback, address filter, QR decoded twice, HTML byte equality, HEAD, query, disallowed path/POST/PUT/host, 12 concurrent requests');
   if(!process.argv.includes('--short'))await new Promise((resolve,reject)=>{
     const type=process.argv[2]||'edge';
     const test=spawn(process.execPath,['features.cjs',type],{cwd:process.cwd(),env:{...process.env,LAN_URL:url},windowsHide:true,stdio:'inherit'});
     test.on('exit',code=>code===0?resolve():reject(new Error('browser '+code)))
   });
 }finally{
   clearTimeout(timer);fs.writeFileSync(waitFile,'stop');
   let code=await done;
   if(code!==0)throw Error('Server test failed '+code+' '+errors.slice(0,1000));
   if(url)await assert.rejects(request(url));
   if(url)console.log('PASS stopped and restarted, test port closed')
 }
 fs.writeFileSync('lan-check.json',JSON.stringify({loopback:true,qrCount:2,contentBytes:html.length,parallel:12,stopped:true,ok:true},null,2));
})().catch(e=>{console.error(e);process.exitCode=1})
