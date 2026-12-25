// A player has one original rating. skill is the 1–10 local value, or 0 if absent.
// A missing rating object denotes the original Zhongyu field from version 1.
const ratingKinds={zy:'中羽评级',sd:'闪动评级',pro:'运动员等级'};
const proAliases={'国三':0,'国家三级':0,'三级':0,'国二':1,'国家二级':1,'二级':1,'国一':2,'国家一级':2,'一级':2,'健将':3,'国家健将':3,'国家级运动健将':3,'国际健将':4,'国际级健将':4,'国际运动健将':4};
const proOptions=Object.fromEntries(R.proGrades.map((g,i)=>[g,g+['（国三）','（国二）','（国一）','',''][i]]));
const owns=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const halfWidth=x=>String(x||'').replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248)).replace(/．/g,'.').replace(/[Ｌｌ]/g,'L');
const sexTags={男:'M',女:'F',男生:'M',女生:'F',男士:'M',女士:'F',M:'M',F:'F',U:'U',m:'M',f:'F',u:'U',未设:'U',未设置:'U',未知:'U','♂':'M','♀':'F'};
const wishes={单:'s',单打:'s',只打单打:'s',双:'d',双打:'d',只打双打:'d',均可:'a',单双:'a',单双打:'a',单双打均可:'a'};
function proName(v){
  const k=v.replace(/^国家(一|二|三)级运动员$/,'$1级运动员');
  return R.proGrades.includes(k)?k:owns(proAliases,k)?R.proGrades[proAliases[k]]:''
}
function localValue(v,caption='中羽等级',zero=true){
  if(!v||zero&&v==='0')return 0;
  if(!/^\d{1,2}(?:\.\d)?$/.test(v)||!R.validSkill(+v)||+v===0)throw Error(caption+'请填 1～10，最多一位小数，例如 3.5');
  return +v
}
function asRating(v='',ref='',kind=''){
  let t=halfWidth(v).trim().replace(/^(专业|运动员等级)[:：]?/,'');
  const p={rating:null,skill:0};
  if(!kind||kind!=='zy'){
    const parts=t.split(/[@＠]/);
    if(parts.length>2||parts.length===2&&!(parts[1]||'').length)throw Error('请在 @ 后填写本局参考分');
    if(parts.length===2){ref=parts[1];t=parts[0]}
  }
  if(kind==='pro'||!kind&&proName(t)){
    if(!proName(t))throw Error('请选择运动员等级，例如国二、国一、健将或国际健将');
    p.rating={type:'pro',value:proName(t)}
  }else if(kind==='sd'||!kind&&(/^(?:闪动|[Ll](?:[Vv]\.?)?[\d.])/.test(t)||R.flashGrades.some(g=>g[1]===t))){
    const grade=R.flashGrade(t);
    if(!grade)throw Error('请选择闪动 L0.5～L7 的半级档，或 L8、L9。例如 L3.5');
    p.rating={type:'sd',value:grade[0]}
  }else{
    if(/^(?:未设|未设置|未评级|未知|-|—)$/.test(t)&&!ref)return p;
    const clean=t.replace(/^中羽(?:评级)?[:：]?/,'').replace(/级$/,'').trim();
    if(ref&&(!clean||localValue(clean)!==localValue(halfWidth(ref).trim(),'本局参考分',false)))throw Error('中羽等级直接作为匹配分，无需再加参考分');
    if(t&&!clean)throw Error('请填写中羽等级，例如中羽 3.5');
    p.skill=localValue(clean,'中羽等级',!kind);
    return p
  }
  p.skill=localValue(halfWidth(ref).trim(),'本局参考分',false);
  return p
}
function ratingLabel(p,detail=false){
  const r=p.rating;
  if(!r)return p.skill?'中羽 '+p.skill:'未评级';
  const grade=r.type==='sd'?R.flashGrade(r.value):null;
  const title=r.type==='pro'?r.value:grade?'闪动 '+grade[0]+(detail?' · '+grade[1]:''):'闪动旧标记 '+r.value;
  return title+(detail&&p.skill?' · 参考 '+p.skill:'')
}
const flashOptions=Object.fromEntries(R.flashGrades.map(g=>[g[0],g[0]+' '+g[1]]));
function flashHelp(){
  return `<details class="guide flashTable"><summary>查看闪动 16 档说明</summary><div>${R.flashGrades.map(([k,t,d])=>`<div class="flashGuide"><b>${k}</b><div><strong>${t}</strong><small>${d}</small></div></div>`).join('')}</div></details>`
}
function ratingInfo(){
  const z=R.assessed(s);
  if(z.uncalibrated.length)return info(esc(z.uncalibrated.map(i=>name(i)).join('、'))+' 暂按在场平均水平匹配。可在编辑球员时填写本局参考分，统一不同评级的尺度。','att');
  if(z.mode==='pro'||z.mode==='sd')return info(z.mode==='pro'?'本场按运动员称号顺序平衡两队，仅用于本次排场。':'本场按闪动数值平衡两队，保留原始等级。');
  return ''
}
function levelInput(id,v,placeholder='如 3.5'){
  return `<input id="${id}" type="text" inputmode="decimal" maxlength="6" placeholder="${placeholder}" value="${esc(v||'')}" autocomplete="off">`
}
function ratingFields(p){
  const kind=p.rating?.type||'zy',original=kind==='sd'?p.rating.value:'';
  const chosen=R.flashGrade(original),old=original&&!chosen;
  const sd={'':'请选择',...flashOptions};
  if(old)sd[original]='旧标记 · '+original;
  return `<div class="stack ratingFields">
    <div class="two">${field('评级体系',select('ptype',ratingKinds,kind))}
      <label id="zyBox">中羽等级（可不填）${levelInput('plevel',p.rating?'':p.skill)}</label>
      <label id="sdBox">闪动等级${select('pflash',sd,chosen?chosen[0]:original,old?'data-old="'+esc(original)+'"':'')}</label>
      <label id="proBox">运动员称号${select('ppro',{'':'请选择',...proOptions},kind==='pro'?p.rating.value:'')}</label>
    </div>
    <small id="zyHelp">1～10 级，支持 2.5、3.5 等一位小数。未填按平均水平匹配。</small>
    <div id="sdExplain"><div id="flashDesc" aria-live="polite"></div>${flashHelp()}</div>
    <label id="refBox">本局参考分（可不填）${levelInput('prefScore',p.rating?p.skill:'','1～10，如 4.5')}
      <small>只用同一体系时可留空。混用体系或已有参考分时，未填的非中羽球友按平均水平匹配。</small>
    </label>
  </div>`
}
function showRating(){
  const kind=$('#ptype').value;
  for(const k of Object.keys(ratingKinds))$('#'+k+'Box').classList.toggle('hide',kind!==k);
  $('#zyHelp').classList.toggle('hide',kind!=='zy');
  $('#refBox').classList.toggle('hide',kind==='zy');
  $('#sdExplain').classList.toggle('hide',kind!=='sd');
  if(kind==='sd'){
    const value=$('#pflash').value,grade=R.flashGrade(value);
    $('#flashDesc').textContent=grade?grade[2]:value?'旧标记不属于 16 个档位。可改选等级或保留原记录。':'从 L0.5 起，每半级一档至 L7，再到 L8、L9。'
  }
}
function formRating(){
  const kind=$('#ptype').value;
  if(kind==='sd'&&$('#pflash').dataset.old&&$('#pflash').value===$('#pflash').dataset.old)
    return {skill:localValue(halfWidth($('#prefScore').value).trim(),'本局参考分',false),rating:{type:'sd',value:$('#pflash').value}};
  return asRating($({zy:'#plevel',sd:'#pflash',pro:'#ppro'}[kind]).value,kind==='zy'?'':$('#prefScore').value,kind)
}
function parseTokens(tokens,strict=false){
  const [name,...parts]=tokens;
  if(!name)return [];
  const p={name,sex:'U',play:'a',skill:0,rating:null,insert:true};
  let sex=false,play=false,rating=false,insert=false;
  const bad=()=>{throw Error('请检查“'+name+'”后面的性别、评级或参与意愿')};
  for(let i=0;i<parts.length;i++){
    let t=parts[i];if(!t)continue;
    if(owns(sexTags,t)&&!sex){sex=true;p.sex=sexTags[t];continue}
    if(owns(wishes,t)&&!play){play=true;p.play=wishes[t];continue}
    if(['是','否','接受','拒绝'].includes(t)&&!insert){
      insert=true;p.insert=t==='是'||t==='接受';continue
    }
    if(['中羽','中羽评级','闪动','闪动评级','专业','运动员等级'].includes(t)&&parts[i+1])t+=parts[++i];
    if(!rating&&(/^(?:闪动|[Ll](?:[Vv]\.?)?[\d.]|中羽|专业|运动员等级|未设|未知|[-+.\d]|—)/.test(t)||proName(t.split(/[@＠]/)[0])||R.flashGrade(t.split(/[@＠]/)[0]))){
      try{Object.assign(p,asRating(t));rating=true}catch(e){throw Error(name+' · '+e.message)}
      continue
    }
    if(!strict&&!sex&&!play&&!rating&&!insert&&!parts.some(a=>owns(sexTags,a)||owns(wishes,a)||/^中羽|^闪动/.test(a)))return tokens.map(name=>({name,sex:'U',skill:0,rating:null,play:'a',insert:true}));
    bad()
  }
  if(p.play==='d')p.insert=false;
  return [p]
}
function cellsOf(line){
  const sep=line.includes('\t')?'\t':line.includes(',')?',':'，';
  let out=[],current='',quoted=false;
  for(let i=0;i<line.length;i++){
    const c=line[i];
    if(c==='"'){
      if(quoted&&line[i+1]==='"'){current+='"';i++}else quoted=!quoted
    }else if(!quoted&&c===sep){out.push(current.trim());current=''}
    else current+=c
  }
  if(quoted)throw Error('名单中有未闭合的引号');
  return [...out,current.trim()]
}
function parseBatch(raw){
  const values=[];
  if(raw.length>20000)throw Error('名单过长，请保留 4～20 人的报名信息');
  let lines=raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/).map(l=>l.trim()).filter(Boolean);
  const number=/^(?:\d{1,2}\s*[.、．)）:：]|[（(]\d{1,2}[）)])\s*/;
  if(lines[0]?.startsWith('#接龙')||lines[0]?.startsWith('＃接龙')){
    const first=lines.findIndex(l=>number.test(l));
    if(first===-1)lines=lines.slice(1);else lines=lines.slice(first)
  }
  let headers=null;
  for(let line of lines){
    line=halfWidth(line);
    const numericList=!headers&&/^\d+(?:[ \t,，、;；]+\d+){2,}$/.test(line);
    if(!headers&&!numericList)line=line.replace(number,'').replace(/[\(（](男|女|男生|女生)[）\)]/g,' $1 ').replace(/([♂♀])/g,' $1 ').trim();
    if(!line)continue;
    const cells=cellsOf(line);
    if(numericList){
      for(const name of line.split(/[ \t,，、;；]+/))values.push(...parseTokens([name]));
      continue
    }
    if(!values.length&&cells.length>1&&/^(姓名|昵称|名字|球员|姓名或昵称)$/.test(cells[0])&&cells.slice(1).some(t=>/性别|等级|实力|评级|水平|意愿|场次/.test(t))){
      headers=cells;continue
    }
    if(headers){
      const get=re=>cells[headers.findIndex(v=>re.test(v))]||'';
      if(get(/^名单状态$/)==='已移除')continue;
      const kind=get(/^评级体系$|^体系$/),rating=get(/^评级$|^实力$|^等级$|^水平$|^原始评级$|^中羽等级$|^级别$/);
      const lookup={闪动:'sd',闪动评级:'sd',中羽:'zy',中羽评级:'zy',运动员等级:'pro',专业:'pro'};
      if(kind&&!owns(lookup,kind))throw Error('无法识别评级体系“'+kind+'”');
      const member=parseTokens([headers.includes('名单状态')?cells[0].replace(/^'(?=[=+@-])/,''):cells[0],get(/^性别$/),get(/^意愿$|^参与意愿$|^项目$/),get(/^临时单打$|^接受临时单打$/)],true)[0];
      if(!member)throw Error('名单中有空白姓名');
      Object.assign(member,asRating(rating,get(/^(本局)?参考分$/),kind?lookup[kind]:''));
      values.push(member);continue
    }
    if(cells.length>1&&(!cells[1]||owns(sexTags,cells[1])||owns(wishes,cells[1])||/^(中羽|闪动|[Ll][\d.]|运动员等级|专业)/.test(cells[1])||proName(cells[1])||/^\d{1,2}\.\d+$/.test(cells[1]))){
      values.push(...parseTokens(cells,true));continue
    }
    for(let piece of cells){
      for(let item of piece.split(/[、;；]/)){
        const tokens=item.trim().replace(number,'').split(/[\s|｜]+/).filter(Boolean);
        values.push(...parseTokens(tokens))
      }
    }
  }
  return values
}
const rosterGuide=()=>`<details class="guide"><summary>可选填写性别和等级</summary>
  <div><p>每行一人，例如</p><pre>林一 男 3.5
小夏 女 L3.5
阿森 男 国二
可可 女 2.5 双 否</pre><small>默认用中羽，精确到一位小数。闪动加 L，如 L3.5、L8。「双 否」表示只打双打、不接受临时单打。混用评级时可写“L4@3.5”或“国二@7”指定本局参考分。名单文件支持 UTF-8 的 TXT、CSV 和活动备份 JSON。</small></div></details>`;
