'use strict';
const fs=require('node:fs'),path=require('node:path');
const local=mod=>require('./tools/pack/node_modules/'+mod);
const babel=local('@babel/core'),preset=local('@babel/preset-env'),acorn=local('acorn'),terser=local('terser');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8').replace(/\r\n?/g,'\n');
const lite=require('./offline-forms.cjs');
async function build(){
  const qr=read('tools/pack/node_modules/qrcode-generator/dist/qrcode.js').split('(function (factory)')[0];
  const site='https://mrzhou-s.github.io/badminton-rotation-tool/BRT-v1.6.3-beta.html';
  const ui=['results-ui.js','room-wire.js','room-store.js','collaboration.js','operations.js','friends.js','guest-fixtures.js','rooms.js','view.js','beta-ui.js','ratings.js','home.js','setup.js','settings.js','pages.js','agenda.js','fixture-ui.js','dialogs.js','actions.js','exports.js','app.js'].map(read).join('\n');
  const engine=['fixtures.js','horizon.js','rolling.js','mixplan.js','match.js','strategies.js','learning.js','form.js','rotation.js','mixed-cycle.js','planner.js','league.js','results.js','engine.js','schedule.js'].map(f=>read(f).replace(/^.*(?:typeof module|=require\().*$/gm,'')).join('\n');
  const source="(function(){\n\n"+qr+"\n"+engine+"\n"+ui+"\n})();";
  new Function(source);
  // A single classic script avoids module/CORS and top-level lexical scope
  // differences between client WebViews. Check the emitted syntax, not only source.
  const downlevel=babel.transformSync(source,{
    sourceType:'script',babelrc:false,configFile:false,compact:true,
    presets:[[preset,{targets:{chrome:'49',ios:'10'},modules:false,bugfixes:true,useBuiltIns:false}]],
    comments:false
  }).code;
  const compact=await terser.minify(downlevel,{ecma:5,compress:false,mangle:false,format:{ascii_only:false,comments:false,max_line_len:400,inline_script:true}});
  const js=compact.code;
  const compat=read('compat.js');
  acorn.parse(compat,{ecmaVersion:5});acorn.parse(js,{ecmaVersion:2017});
  new Function(js);
  const body=read('shell.html')
   .replace('@@LITE@@',()=>lite.markup)
   .replace('/*STYLE*/',()=>read('style.css')+'\n'+read('clean.css')+'\n\n'+read('compat.css')+'\n'+read('rooms.css')+'\n'+read('beta.css')+'\n'+read('agenda.css')+'\n'+read('fixtures.css')+'\n' +read('results.css')+'\n'+read('settings.css')+'\n'+lite.css)
   .replace('/*COMPAT*/',()=>compat)
   .replace('/*BUNDLE*/',()=>js)
   .replace('@@NOTICES@@',()=>read('notices.txt'))
   .replace(/@@SITE@@/g,site)
   .replace(/@@VERSIONS@@/g,site.slice(0,site.lastIndexOf('/')+1));
  if(/<(?:link|script|img)[^>]*(?:href|src)=["']https?:/i.test(body)||body.split('</script>').length!==3)throw Error('External asset or unescaped script');
  const out=path.join(__dirname,'../outputs');
  fs.mkdirSync(out,{recursive:true});
  fs.writeFileSync(path.join(__dirname,'../BRT-v1.6.3-beta.html'),body);
  console.log('Built offline HTML',Buffer.byteLength(body),'bytes')
}
build().catch(e=>{console.error(e);process.exitCode=1});
