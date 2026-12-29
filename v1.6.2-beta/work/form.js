'use strict';
const Match=require('./match');
const Learning=require('./learning');
// Derive form from completed games each time. Editing a result or undoing a
// finish has no side effects on the player's original rating.
const Form=(()=>{
  const bands=['特别胶着','对抗良好','有一定差距','明显失衡','实力悬殊'];
  const winOnly=v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===1&&[0,1].includes(v.winner);
  const validScore=v=>v===null||winOnly(v)||Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=999);
  const label=v=>v.winner===0?'A 胜':'B 胜';
  const text=(v,empty='VS',sep=' : ')=>!v?empty:winOnly(v)?label(v):v.join(sep);
  function result(g){
    if(!g.score||g.projected)return null;
    if(winOnly(g.score))return {sign:g.score.winner===0?1:-1,only:true,band:-1,ratio:null,label:'仅胜负',limit:.025};
    const [a,b]=g.score,hi=Math.max(a,b);
    if(!hi||a===b)return null;
    const ratio=Math.abs(a-b)/hi;
    const band=ratio<=.1?0:ratio<=.2?1:ratio<=.35?2:ratio<=.5?3:4;
    return {sign:a>b?1:-1,ratio,band,label:bands[band],limit:[.03,.06,.10,.15,.20][band]}
  }
  function make(s,assessment,policy=Match.config(s.cfg)){
    const active=s.players.filter(p=>p.status==='ready'),ids=active.map(p=>p.id);
    const base={},sex={},missing=[],known=new Set();
    const daily=policy.rated&&policy.pref==='daily';
    for(const p of s.players){
      const calibrated=assessment.mode==='sd'||assessment.mode==='pro'?p.rating&&!assessment.uncalibrated.includes(p.id):p.skill;
      if(calibrated&&!daily&&p.status==='ready')known.add(p.id);
      if(!calibrated&&p.status==='ready'&&policy.required)missing.push(p);
      base[p.id]=daily?5:(assessment.scores[p.id]||p.skill||assessment.avg);
      sex[p.id]=p.sex
    }
    const infer=policy.rated&&!policy.required&&(daily||known.size<active.length);
    const rows={s:[],d:[]};
    let learning=null,only=0;
    let special=policy.adapt&&!infer?Match.extremes(ids,base):{};
    let strong=ids.map(id=>base[id]).sort((a,b)=>b-a)[1];
    let strength=base;
    const tough=teams=>{
      if(!special.low)return false;
      const side=teams.findIndex(t=>t.includes(special.low));
      return side>=0&&teams[1-side].every(id=>strength[id]>=strong)
    };
    const single={...base},double={...base},repeat={},played={},trend={},boost={s:{},d:{}};
    const last={},recent={},count=[0,0,0,0,0];
    const windowSize=6*policy.open.length;
    const track=policy.rated&&policy.scale>0;
    for(let index=0;index<s.history.length;index++){
      const game=s.history[index];
      const one=game.teams[0].length===1,k=one?'s':'d',levels=one?single:double;
      const players=game.teams.flat(),r=result(game);
      if(r&&!r.only)count[r.band]++;
      if(infer&&r&&!game.practice){
        rows[k].push({game,result:r});
        if(r.only)only++
      }
      if(policy.rated){
        const sig=Match.sig(game.teams);
        // A full score is evidence about the particular teams, not a new
        // personal rating. Forget it after about six rounds or a fresh score.
        if(!one&&r&&!r.only&&!game.practice&&index>=s.history.length-windowSize){
          recent[sig]=r.band
        }
        const run=players.every(id=>last[id]?.sig===sig)?last[players[0]].run+1:1;
        const outcome={sig,band:r?r.band:-1,run,tough:tough(game.teams),teams:infer?game.teams:null};
        for(const id of players)last[id]=outcome
      }
      if(infer||!r||!track||game.practice)continue;
      const start=game.baseline;
      if(start&&start.scheme!==assessment.mode)continue;
      const x=start?{}:levels,kind=start?{}:sex;
      if(start)players.forEach((id,i)=>{x[id]=start.levels[i]+levels[id]-base[id];kind[id]=start.sex[i]});
      const metric=Match.details(game.teams,x,kind);
      const expected=metric.edge*r.sign;
      const winner=game.teams[r.sign===1?0:1],loser=game.teams[r.sign===1?1:0];
      const spikes=start||special;
      const ordinary=!one&&(winner.includes(spikes.high)||loser.includes(spikes.low)||
        spikes.duo&&spikes.duo.every(id=>winner.includes(id)));
      const ease=ordinary ? .25 : 1;
      const step=r.limit*policy.scale*ease/(1+Math.max(0,expected)*.65);
      game.teams.forEach((side,sideIndex)=>{
        const dir=sideIndex===0?r.sign:-r.sign;
        const pair=one?'':side.slice().sort((a,b)=>a-b).join('-');
        if(!one)repeat[pair]=(repeat[pair]||0)+1;
        for(const id of side){
          const code=k+id;
          played[code]=(played[code]||0)+1;
          // Calibrate conservatively. Repeated evidence from the same
          // team says progressively less about its individual members.
          const trust=Math.min(played[code]<=2 ? .5 : 1,one?1:1/Math.sqrt(repeat[pair]));
          const delta=levels[id]-base[id]+dir*step*trust;
          levels[id]=Math.min(10,Math.max(.5,base[id]+Math.max(-policy.cap,Math.min(policy.cap,delta))));
          const prev=trend[code]||0;
          trend[code]=dir>0?Math.max(0,prev)+1:r.band>=3?Math.min(0,prev)-1:0;
          const target=trend[code]>=(r.only?3:2)||dir>0&&r.band>=3?1:trend[code]<=-2?-1:0;
          boost[k][id]=target*.5*policy.scale*ease
        }
      })
    }
    if(infer){
      const d=Learning.fit(rows.d,double,base,sex,known,policy);
      const one=Learning.fit(rows.s,single,base,sex,known,policy);
      const settled=id=>Math.max(d.experience[id]||0,one.experience[id]||0)>=3;
      learning={s:one,d,games:d.count+one.count,only,anchored:known.size>0,
        ready:ids.length>0&&ids.filter(settled).length>=ids.length/2};
      strength=double;
      strong=ids.map(id=>double[id]).sort((a,b)=>b-a)[1];
      if(policy.adapt&&ids.length>=4){
        special=Match.extremes(ids,double);
        const enough=id=>known.has(id)||(d.experience[id]||0)>=3;
        for(const k of ['high','low'])if(special[k]&&!enough(special[k]))special[k]=null;
        if(special.duo&&!special.duo.every(enough))special.duo=null;
        for(const v of Object.values(last))if(v.teams)v.tough=tough(v.teams)
      }
    }
    const span=ids.length?Math.max(...ids.map(i=>double[i]))-Math.min(...ids.map(i=>double[i])):0;
    return {...policy,size:ids.length,runnerUp:strong,tough,base,single,double,sex,boost,special,missing,count,last,recent,
      learning,close:policy.adapt&&!infer&&span<=1.000001,random:s.cfg.pref==='random',scheme:assessment.mode}
  }
  function baseline(x,g){
    const ids=g.teams.flat();
    return {scheme:x.scheme,levels:ids.map(i=>x.base[i]),sex:ids.map(i=>x.sex[i]),...x.special}
  }
  const warning=x=>x.missing.length?'请先补齐自评等级或本局参考分（'+x.missing.map(p=>p.name).join('、')+'）':'';
  return {validScore,winOnly,text,result,make,baseline,warning,bands}
})();
if(typeof module!=='undefined')module.exports=Form;
