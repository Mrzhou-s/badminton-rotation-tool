'use strict';
// Run after building the individual HTML files. This tool only reads the
// version archives and writes to an isolated staging directory.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {withVersionNav}=require('./version-nav.cjs');
const root=path.resolve(__dirname,'..');
const stage=path.join(root,'v1.6.3-beta/work/output/site');
const file=v=>'BRT-v'+v+'.html';
const versions=[
  ['1.3','赛程协作','切换当前和全部对阵，房主可开放记分与管理。'],
  ['1.2.1','名单与历史管理','可清空名单、删除历史活动，支持只读观赛。'],
  ['1.2','共享观赛','房主排场和记分，球友通过链接看现场。'],
  ['1.1','常用模板','单机排场，支持保存模板和多种水平评级。'],
  ['1.0','初版轮转','单机使用，从示例球局开始，含轮休和统计。']
];
const arrow='<svg class="arrow" aria-hidden="true"><use href="#arrow"/></svg>';
const selector=fs.readFileSync(path.join(__dirname,'selector.html.in'),'utf8');
function landing(from){
  const badge=from?'<a class="from" href="versions/'+file(from)+'"><span>你从 '+from+' 进入</span><b>打开原版本 '+from+arrow+'</b></a>':'';
  const lines=versions.map(([v,title,desc])=>
    `  <a class="link" data-version="${v}" href="versions/${file(v)}"><span class="id">${v}</span><div><h3>${title}</h3><p>${desc}</p></div>${arrow}</a>`);
  return selector.replace('@@VERSIONS@@',lines.join('\n')).replace('@@FROM@@',badge)
    .replace('@@ROOM@@',from?'versions/'+file(from):file('1.4'));
}
function source(v){return path.join(root,'v'+v,file(v))}
function archived(v){
  let html=fs.readFileSync(source(v),'utf8');
  // 1.2 through 1.4 used the same key on HTTPS. Leave it to 1.4.
  // Old builds also have a fallback migration reader. Scope every reference
  // to the archive version so an old page can never overwrite a modern save.
  if(v.startsWith('1.2')||v==='1.3'){
    assert(html.includes('yuqiu.rotate.v1.2')&&html.includes('brt.host.v1.2'));
    html=html.replace(/yuqiu\.rotate\.v1(?:\.\d+)+/g,'brt.archive.'+v+'.activity')
      .replace(/brt\.host\.v1(?:\.\d+)+/g,'brt.archive.'+v+'.owner')
      .replaceAll('badminton-rotation-tool/'+file(v),'badminton-rotation-tool/versions/'+file(v));
    assert(!html.includes('yuqiu.rotate.v1.2')&&!html.includes('brt.host.v1.2'));
  }
  if(v==='1.0')html=html.replace('</title>',' · 1.0</title>');
  return html
}
function build(){
  fs.mkdirSync(path.join(stage,'versions'),{recursive:true});
  for(const [v] of versions){
    fs.writeFileSync(path.join(stage,'versions',file(v)),withVersionNav(archived(v),v,'../'));
    if(v.startsWith('1.2')||v==='1.3')fs.writeFileSync(path.join(stage,file(v)),landing(v))
  }
  const direct=['1.4','1.5-beta','1.5.1','1.5.2','1.5.3','1.6-beta','1.6.1-beta','1.6.2-beta','1.6.3-beta'];
  for(const v of direct){
    const html=fs.readFileSync(source(v),'utf8');
    fs.writeFileSync(path.join(stage,file(v)),withVersionNav(html,v,'./'))
  }
  fs.writeFileSync(path.join(stage,'index.html'),landing(''));
  fs.copyFileSync(path.join(root,'LICENSE'),path.join(stage,'LICENSE'));
  fs.writeFileSync(path.join(stage,'.nojekyll'),'');
  console.log('Built version selector, 3 legacy entrances and '+(direct.length+versions.length)+' apps.')
}
if(require.main===module)build();
module.exports={versions,file,root,stage,source,build};
