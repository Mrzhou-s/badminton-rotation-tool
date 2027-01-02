'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const css=fs.readFileSync(path.join(__dirname,'version-nav.css'),'utf8');
const selector='https://mrzhou-s.github.io/badminton-rotation-tool/';
const icon='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16l-4-4m4 14H4l4 4"/></svg>';
const link=href=>`<a class="brt-switch" href="${href}" rel="noreferrer">${icon}切换版本</a>`;

// The original app redraws its entire header. Change the host template once
// at build time, leaving both the home button and the guest headers intact.
function withVersionNav(html,v,root){
  const brand=/(<button class="brand" [^>]+>\$\{logo\})羽球轮转助手[^`]*?<\/button>/g;
  assert.equal(html.match(brand)?.length,1,'Unexpected header in '+v);
  const badge=`<small${v.endsWith('-beta')?' class="brt-beta"':''}>${v.replace('-beta',' Beta')}</small>`;
  // Website navigation stays on this deployment. A saved copy should never
  // resolve ./ to a local folder, including when the app cannot start.
  const href='${location.protocol==="file:"?"'+selector+'":"'+root+'"}';
  html=html.replace(brand,(_,button)=>`<div class="brt-product">${button}<span>羽球轮转助手${badge}</span></button>${link(href)}</div>`)
    .replace('</style>',()=>css+'\n</style>')
    .replace(`href="${selector}" target="_blank" rel="noopener noreferrer"`,()=>`href="${href}" data-brt-versions rel="noopener noreferrer"`);

  // Hosting may start or stop without a redraw. Only hosts need a separate
  // tab so the current device can keep sending scores to the room.
  if(v!=='1.0'&&v!=='1.1'){
    assert(html.includes('function head(){')&&html.includes('Rooms.hosting()'),v);
    html=html.replace('function head(){',`
document.addEventListener("click",function(event){
  var a=event.target.closest("a.brt-switch,a[data-brt-versions]");
  if(a)a.target=Rooms.hosting()?"_blank":"_self";
});
function head(){`);
  }
  // These elements are removed or replaced by the app after a normal boot.
  if(v==='1.0')return html.replace('<header id="top"></header>',`<header id="top">${link(selector)}</header>`);
  const simple=/羽球轮转助手<small>[^<]+ 简易版<\/small><\/div>/;
  assert(simple.test(html),'Unexpected simple header in '+v);
  return html.replace(simple,()=>`<span>羽球轮转助手<small>${v.replace('-beta',' Beta')} 简易版</small></span>${link(selector)}</div>`);
}
module.exports={withVersionNav};
