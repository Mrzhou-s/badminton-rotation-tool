'use strict';
// A bounded, disposable queue. This is never a fixture list and is never
// serialized to an activity, a template or a room. Validate before use.
const Rolling=(()=>{
  const memo=new Map();
  function span(s,x,opts){
    if(s.cfg.mode!=='sync'||s.cfg.fair!=='games'||s.wave||s.clock||s.endedAt||s.plan.length||
       Object.keys(s.running).length||opts.extra||opts.force!=null||opts.only||opts.reserved||opts.booked||
       opts.remaining||opts.allowInsert===false||x.old||x.cycle||x.singles||s.cfg.rest==='clock'||
       s.players.some(p=>p.hold||p.restNext)||s.cfg.pref==='random')return 0;
    const n=s.players.filter(p=>p.status==='ready').length;
    if(n<=6||!x.open.length)return 0;
    // A pair of fully interchangeable courts can refine a whole sequence
    // of 4+2 assignments without changing anybody's attendance.
    if(x.ordinary&&n>=8&&n<=10&&x.open.length===2&&s.insertPolicy!=='off'&&!Object.keys(s.rules).length&&
       x.open.every(c=>c.mode==='d'&&c.d.includes('*')&&c.s==='*')&&s.players.every(p=>p.play==='a'&&p.insert))return 24;
    return n<=8?n:n<=10?6:n<=12?4:n<=24?3:2
  }
  function key(s){
    return JSON.stringify([s.seed,s.cfg,s.rules,s.insertPolicy==='off',s.mixOrigin,s.players.map(p=>[p.id,p.status,p.play,p.insert,p.sex,p.skill,p.rating,p.credit,p.joined])])
  }
  function history(s,rated){
    // Finishing court B before A must not discard the rest of a valid
    // synchronized cycle. Match start order, not input order, is stable.
    return s.history.slice().sort((a,b)=>(a.serial||0)-(b.serial||0)).map(g=>
      g.c+(g.insert?'s':'=')+g.teams.map(t=>t.join('.')).join('/')+
      (rated?(g.exchange?'x':'')+JSON.stringify(g.score??null):'')).join(';')
  }
  function obtain(s,x,opts,length,plan,valid){
    const k=key(s),at=s.history.length;
    let entry=memo.get(s.id);
    const same=entry&&entry.key===k&&entry.salt===(opts.salt||0)&&at>=entry.base;
    const log=history(s,x.rated);
    if(same){
      const cached=entry.rows.get(at);
      if(cached&&cached.prefix===log&&cached.load===state(s)&&valid(cached.games))return clone(cached.games)
    }
    const result=plan(length);
    if(result.error||!result.out.length||result.out[0].pause||!valid(result.out[0].games))return;
    entry={key:k,salt:opts.salt||0,base:at,rows:new Map()};
    const load=s.players.map(p=>({...p}));
    let index=at,prefix=log;
    for(const r of result.out){
      if(r.pause)break;
      entry.rows.set(index,{prefix,load:state({players:load}),games:r.games});
      const playing=new Set(r.games.flatMap(g=>g.teams.flat()));
      for(const p of load)if(p.status==='ready'){
        if(playing.has(p.id)){p.games++;p.streak++}else p.streak=0
      }
      prefix+=(index?';':'')+history({history:r.games.map(g=>({...g,score:null}))},x.rated);
      index+=r.games.length
    }
    if(memo.size>=4)memo.delete(memo.keys().next().value);
    memo.set(s.id,entry);
    return clone(result.out[0].games)
  }
  const state=s=>s.players.map(p=>p.games+'.'+p.streak).join(',');
  const clone=games=>games.map(g=>({...g,teams:g.teams.map(t=>t.slice())}));
  return {span,obtain}
})();
if(typeof module!=='undefined')module.exports=Rolling;
