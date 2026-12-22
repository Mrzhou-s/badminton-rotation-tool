/* The bootstrap must parse even if the scheduler itself cannot start. */
(function(){
  'use strict';
  var board=document.getElementById('boot');
  function id(k){return document.getElementById(k)}
  function visible(el,on){if(el)el.style.display=on?'block':'none'}
  function mark(code,ln){
    if(!id('boot'))return;
    var sig=(navigator.userAgent||'').match(/(?:Chrome|CriOS)\/(\d+)/i);
    var version=(navigator.userAgent||'').match(/MicroMessenger\/([\d.]+)/);
    id('failure').textContent='启动未完成，可先用简易轮转';
    id('supportCode').textContent='1.2 · '+code+(ln?' / '+ln:'')+' · '+(version?'微信 '+version[1]:'浏览器')+(sig?' · Chromium '+sig[1]:'')+' · '+(location.protocol==='file:'?'本地文件':location.protocol.replace(':','').toUpperCase());
    board.className='failed';
    if(id('wxGuide'))id('wxGuide').open=true;
    visible(id('bootTips'),true)
  }
  window.addEventListener('error',function(e){
    if(id('boot'))mark(e.error&&e.error.name||'JS',e.lineno)
  });
  window.setTimeout(function(){
    if(id('boot')&&board.className!=='failed')mark('启动超时')
  },4000);
  if(!Object.values)Object.values=function(o){return Object.keys(o).map(function(k){return o[k]})};
  if(!Object.entries)Object.entries=function(o){return Object.keys(o).map(function(k){return [k,o[k]]})};
  if(!Object.fromEntries)Object.fromEntries=function(rows){
    var result={};
    Array.from(rows).forEach(function(r){Object.defineProperty(result,r[0],{value:r[1],enumerable:true,writable:true,configurable:true})});
    return result
  };
  if(!Array.prototype.flat)Object.defineProperty(Array.prototype,'flat',{configurable:true,writable:true,value:function(n){
    n=n==null?1:Number(n);
    if(!n||n<1)return this.slice();
    return this.reduce(function(acc,x){return acc.concat(Array.isArray(x)&&n>1?x.flat(n-1):x)},[])
  }});
  if(!Array.prototype.flatMap)Object.defineProperty(Array.prototype,'flatMap',{configurable:true,writable:true,value:function(fn,ctx){
    return this.map(fn,ctx).flat()
  }});
  if(!String.prototype.padStart)String.prototype.padStart=function(width,c){
    var str=String(this),x=c===undefined?' ':String(c),pad='';
    if(!x||width<=str.length)return str;
    while(pad.length<width-str.length)pad+=x;
    return pad.slice(0,width-str.length)+str
  };
  if(!Array.prototype.includes)Array.prototype.includes=function(x,i){return this.indexOf(x,i||0)!==-1};
  if(!Element.prototype.matches)Element.prototype.matches=Element.prototype.webkitMatchesSelector||Element.prototype.msMatchesSelector;
  if(!Element.prototype.closest)Element.prototype.closest=function(sel){
    var el=this;while(el){if(el.matches(sel))return el;el=el.parentElement}return null
  };
  if(!Element.prototype.remove)Element.prototype.remove=function(){if(this.parentNode)this.parentNode.removeChild(this)};
  visible(id('bootTips'),false);
  id('failure').textContent='正在打开球局…';
  if(typeof window.Symbol==='undefined'||typeof window.Map==='undefined'||typeof window.Set==='undefined'||!Array.from){
    mark('缺少基础网页接口')
  }
  var test=document.createElement('div');
  test.style.cssText='position:absolute;top:-9999px;display:flex;flex-direction:column;row-gap:1px;';
  test.appendChild(document.createElement('div'));test.appendChild(document.createElement('div'));
  document.body.appendChild(test);
  if(test.scrollHeight!==1)document.documentElement.className+=' no-flex-gap';
  test.remove();
})();
