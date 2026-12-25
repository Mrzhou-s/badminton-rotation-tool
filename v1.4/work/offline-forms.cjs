// Render an independent HTML/CSS-only emergency draw for clients that do not
// execute JavaScript at all. No content is sent to a host. Nothing is persisted.
const R=require('./engine');
const assert=require('node:assert/strict');
const forms=[
  {id:'mix',label:'混双＋男双',n:6,note:'6 人转 · 1～4 号为男，5、6 号为女'},
  {id:'single',label:'4 人单打',n:4,note:'两人上场，另外两人轮休'},
  {id:'doubles',label:'自由双打',n:6,note:'6 人双打，不限性别'}
];
let css=`
#boot{font-size:14px;max-width:540px;padding:18px;margin:15px auto;line-height:1.65;color:#193c30}
#boot .lightBrand{font-size:17px;font-weight:700;color:#0b6c4e}
#boot #failure{font-size:17px;line-height:1.5;margin:13px 0 6px}
#boot p{font-size:13px;color:#526b62}
#boot .statusInfo{padding:13px 14px;border-radius:12px;background:#ecf8f1;margin:0 0 15px}
#boot .statusInfo #failure{margin:0 0 3px}
#boot #supportCode{font-size:12px;color:#ac4d21;overflow-wrap:anywhere;margin-top:7px}
#boot .lightNote{font-size:13px;margin:10px 0 12px}
#boot .liteRadio{position:absolute;left:2px;width:1px;height:1px;opacity:0;pointer-events:none}
#boot .quickForm{display:none}
#boot .chooseLite,#boot .pickRound{display:flex;margin:9px -2px}
#boot .chooseLite label,#boot .pickRound label{display:block;border-radius:8px;padding:10px 0;text-align:center;border:1px solid #dae7df;color:#335c4a;margin:0 2px;flex:1;cursor:pointer;white-space:nowrap}
#boot .chooseLite label:first-child{flex:1.28}
#boot h3{font-size:15px;margin-top:12px}
#boot .quickCourt{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:34px 62px 62px 34px 62px;grid-gap:5px 13px;background:linear-gradient(180deg,#0b7654 0%,#0b7654 63.4%,#eef6f1 63.4%,#eef6f1 100%);border-radius:14px;padding:5px 13px 12px}
#boot .single .quickCourt{grid-template-rows:34px 62px 34px 62px;background:linear-gradient(180deg,#0b7654 0%,#0b7654 52%,#eef6f1 52%,#eef6f1 100%)}
#boot .quickCourt .sideTitle{color:white;grid-row:1;text-align:center;line-height:34px;font-size:14px;font-weight:650}
#boot .sideTitle:first-child{grid-column:1}
#boot .sideTitle:nth-child(2){grid-column:2}
#boot .benchTitle{grid-row:4;grid-column:1/3;text-align:center;color:#365d4a;font-size:13px;font-weight:600;line-height:41px}
#boot .single .benchTitle{grid-row:3}
#boot .qname{grid-row:2;position:relative;align-self:center;grid-gap:0;min-width:0}
#boot .qname input{font-size:16px;line-height:22px;border:0;border-radius:10px;background:white;color:#1b4232;padding:17px 5px 3px;text-align:center;font-weight:650;min-height:48px;width:100%}
#boot .qname input::placeholder{font-size:13px;font-weight:500;color:#667c72}
#boot .qname span{position:absolute;top:3px;left:0;right:0;font-size:10px;font-weight:550;color:#5b776b;text-align:center;pointer-events:none}
#boot .pickRound label{min-width:0;flex:1;font-size:14px;line-height:1.4;padding:10px 0}
#boot .allRows{border:0;font-size:13px}
#boot .allRows summary{background:#f6f9f7;padding:11px 13px}
#boot .allRows table{width:100%;font-size:14px}
#boot .allRows th,#boot .allRows td{padding:7px 5px}
#boot .safety{margin:14px 0 10px;text-align:center}
#boot .lightBrand{display:flex;align-items:center;line-height:26px}
#boot .lightBrand small{margin-left:7px;font-size:12px;padding:0 7px;border-radius:6px;background:#ecf7f0;color:#267358}
#boot .lightBrand svg{margin-right:7px}
#boot .quickForm .liteStart{display:block;text-align:center;border-radius:11px;padding:11px 0;color:#fff;background:#087953;cursor:pointer;margin:12px 0;font-size:15px}
#boot .quickForm .liteStart span{display:none}
#boot .seeDraw:checked~.liteStart span{display:block}
#boot .seeDraw:checked~.liteStart b{display:none}
#boot .seeDraw:checked~.liteStart{background:#f0f7f3;color:#0a7651;font-size:13px;padding:9px 0;margin:12px 0 10px}
#boot .seeDraw:not(:checked)~.quickCourt{background:#f0f6f3;grid-template-rows:repeat(3,62px);padding:9px 12px;grid-gap:5px 10px}
#boot .single .seeDraw:not(:checked)~.quickCourt{grid-template-rows:repeat(2,62px)}
#boot .seeDraw:not(:checked)~.quickCourt .qname{grid-row:auto;grid-column:auto}
#boot .seeDraw:not(:checked)~.quickCourt .sideTitle,#boot .seeDraw:not(:checked)~.quickCourt .benchTitle,
#boot .seeDraw:not(:checked)~.pickRound,#boot .seeDraw:not(:checked)~.liteEntry,#boot .seeDraw:not(:checked)~.onTip,#boot .seeDraw:checked~.beforeTip{display:none}
#boot .wxGuide{border:none}
#boot .wxGuide summary{color:#266951;background:#f4f8f6;padding:10px 12px;font-size:13px}
#boot .wxGuide>div{padding:10px 12px}
#boot .wxGuide p+p{margin-top:6px}
#boot .allRows summary{color:#3a6050;background:white}
#boot .allRows{border:1px solid #e8efe9}
#boot .allRows th,#boot .allRows td{text-align:center}
#boot .pickRound label{touch-action:manipulation;cursor:pointer}
#boot .liteRadio:focus-visible~.pickRound{outline:1px solid #0a7651}
#boot .seeDraw:focus-visible~.liteStart{outline:3px solid #61bb82}
#boot.failed #supportCode{font-weight:bold;color:#923808}
#boot.failed #failure{color:#864017}
@media(max-width:354px){
  #boot .chooseLite label{font-size:12px}
  #boot .pickRound label{margin:0 1px}
  #boot .quickCourt{padding-left:9px;padding-right:9px}
}
@media(max-height:700px){#boot .statusInfo{padding:9px 12px;margin-bottom:11px}#boot .lightNote{margin:7px 0}#boot .liteEntry{margin-top:7px}}

#boot .safety b{color:#a95228}
@media(max-width:560px){#boot{margin:0 auto;border-radius:0;padding:18px 15px;min-height:100vh}}
@supports not (display:grid){#boot .quickCourt,#boot .pickRound,#boot .liteEntry,#boot .liteStart{display:none!important}#boot .allRows{display:block}}
`;
function makeForm(t){
  const v=R.create('轮转表');v.seed=35;
  if(t.id==='mix')v.cfg.courts[0].d=['MM','XX'];else if(t.n===4)v.cfg.courts[0].mode='s';
  for(let i=1;i<=t.n;i++)R.add(v,{name:String(i),sex:i<=4?'M':'F'});
  const {out,error}=R.forecast(v,t.n===6?9:6);
  assert.equal(error,'');
  const relations=new Set(),counts=Array(t.n).fill(0);
  const roundRows=out.map(r=>{
    const g=r.games[0],groups=g.teams.map(a=>a.join('＋')).join(' 对 ');
    const rest=v.players.filter(q=>!R.ids(g).includes(q.id)).map(q=>q.id);
    const list=g.teams[0].map((p,i)=>[p,2+i,1]).concat(g.teams[1].map((p,i)=>[p,2+i,2]),rest.map((p,i)=>[p,t.n===6?5:4,i+1]));
    const key=t.id+'-'+r.round;
    for(const [p,row,col] of list){
      css+='#'+key+':checked~.quickCourt .q'+p+'{grid-row:'+row+';grid-column:'+col+'}\n'
    }
    css+='#'+key+':checked~.pickRound label[for="'+key+'"]{background:#087953;color:white;border-color:#087953}\n';
    R.ids(g).forEach(x=>counts[x-1]++);
    (t.n===4?[R.ids(g)]:g.teams).forEach(a=>relations.add(a.slice().sort().join()));
    return '<tr><td>'+r.round+'</td><td>'+groups+'</td><td>'+rest.join('、')+'</td></tr>'
  });
  assert.equal(relations.size,t.id==='mix'?14:t.n===4?6:15);
  assert.ok(counts.every(q=>q===(t.n===6?6:3)));
  css+='#tab-'+t.id+':checked~.'+t.id+'{display:block}#tab-'+t.id+':checked~.chooseLite label[for="tab-'+t.id+'"]{background:#e6f6ec;color:#087953;border-color:#0a9061}\n';
  return `<section class="quickForm ${t.id}">
   <input class="liteRadio seeDraw" type="checkbox" aria-label="显示或收起对阵" id="play-${t.id}">
   <p class="lightNote beforeTip">${t.note}。昵称选填。</p>
   <p class="lightNote onTip">${t.note}。点轮次换人。</p>
   ${out.map(r=>`<input class="liteRadio" type="radio" aria-label="第${r.round}轮" name="choose-${t.id}" id="${t.id}-${r.round}" ${r.round===1?'checked':''}>`).join('')}
   <div class="quickCourt"><div class="sideTitle">A 队</div><div class="sideTitle">B 队</div><div class="benchTitle">本轮休息</div>
   ${v.players.map(p=>`<label class="qname q${p.id}"><input type="text" maxlength="16" aria-label="${t.label}球友${p.id}" placeholder="球友 ${p.id}" autocomplete="off"><span>${p.id} 号${t.id==='mix'?p.sex==='M'?' · 男':' · 女':''}</span></label>`).join('')}</div>
   <h3 class="liteEntry">选择轮次</h3>
   <div class="pickRound">${out.map(r=>`<label for="${t.id}-${r.round}">${r.round}</label>`).join('')}</div>
   <label for="play-${t.id}" class="liteStart"><b>查看对阵</b><span>返回名单</span></label>
   <details class="allRows"><summary>查看完整编号表</summary><table>
    <thead><tr><th>轮次</th><th>对阵</th><th>轮休</th></tr></thead>
    <tbody>${roundRows.join('\n')}</tbody></table></details>
  </section>`
}
const markup=`<section id="boot">
 <div class="lightBrand"><svg width="27" height="27" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#07855b"/><path fill="white" d="M6 23l10 10 18-15-12-12ZM5 25a7 7 0 0 0 9 9Z"/><path d="M9 20l11 10m-8-5 16-14" stroke="#07855b" stroke-width="1.6"/></svg>羽球轮转助手<small>1.4 简易版</small></div>
 <div id="bootTips">
  <div class="statusInfo">
   <h2 id="failure">今天谁来打球？</h2>
   <p>选玩法后填入昵称。多人观赛请点 <a href="@@SITE@@">在线完整版</a>。</p>
  </div>
  ${forms.map((t,i)=>`<input class="liteRadio" type="radio" name="quick-mode" id="tab-${t.id}" aria-label="${t.label}" ${i===0?'checked':''}>`).join('')}
  <div class="chooseLite">${forms.map(t=>`<label for="tab-${t.id}">${t.label}</label>`).join('')}</div>
  ${forms.map(makeForm).join('')}
  <p class="safety">简易模式不保存名单和比分，离开前请截图。</p>
  <details class="wxGuide" id="wxGuide"><summary>如何在微信里打开完整版？</summary><div>
   <p>这个窗口未启动自动排场。完整版支持自定义规则、评级、计时和存档。</p>
   <p>可将文件保存到手机，用支持网页脚本的浏览器打开。微信右上角「…」如有「在浏览器打开」，也可直接试用。</p>
   <p>请在微信聊天中点房主发来的观赛网址，或访问 <a href="@@SITE@@">在线完整版</a> 后选「加入房间」。</p>
   <p id="supportCode">1.4 · 这个窗口未执行脚本或页面未完整加载</p>
  </div></details>
 </div>
</section>`;
module.exports={css,markup}
