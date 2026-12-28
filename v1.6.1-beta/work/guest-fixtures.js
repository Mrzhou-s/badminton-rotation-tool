// Restricted rooms share names and slot references only. The host rechecks
// every court, permission, participant and revision when committing the action.
const GuestFixtures=(()=>{
  function read(data){
    let index=0;
    const members=new Map(data.members);
    return data.plan.map(([round,flags,games])=>({round,games:games.map(([c,type,...ids])=>{
      const [why,other]=data.available?.[index]||['',[]];
      const [fid,rev,defer,locked,manual,insert]=data.slots[index++];
      const teams=[ids.slice(0,ids.length/2),ids.slice(ids.length/2)];
      return {why,other,round,c,type:CoPlay.gameTypes[type],fid,ref:[fid,rev],defer,locked:locked||flags&1,manual,insert,
        ids:teams,teams:teams.map(t=>t.map(id=>members.get(id)))}
    })}))
  }
  function rows(data,access){
    return read(data).map(({round,games},i)=>{
      const can=access('fixtureStart');
      const ops=can&&games.length>1?btn('roomFxWave:'+round,'整轮开赛','play','small faint'):'';
      const items=games.map(g=>{
        const note=[g.why,g.defer?'暂缓':'',g.locked?'锁定':'',g.manual?'手动':''].filter(Boolean).join(' · ');
        const actions=can?btn('roomFxStart:'+g.fid,'开始比赛','play','small primary')+link('roomFxRecord:'+g.fid,'补记完赛','check')+
          (g.locked?'':link('roomFxSwap:'+g.fid,'换人','swap'))+(access('slot')&&!g.locked?link('roomFxDefer:'+g.fid,g.defer?'恢复待赛':'暂缓','clock'):''):'';
        return fixtureRow({...g,state:g.why?'hold':g.defer?'deferred':'future',caption:note},actions)
      }).join('');
      return fixtureBlock('第 '+round+' 轮',items,ops,'later',i?'':'agendaNext')
    }).join('')
  }
  function act(action,id,{guest,submit,access,editTeams}){
    const data=guest.data,form=guest.form;
    if(action==='roomFxRepair'){
      guest.form={source:data};
      return modal('调整赛程',`<div class="stack"><p>保留正在比赛、已完赛、锁定、暂缓及手动确认的对阵。无法补位时保留原表。</p>
        ${btn('roomFxFix:0','只修复受影响场次','repeat','primary')}${btn('roomFxFix:1','重新均衡未锁定赛程','shuffle','faint')}</div>`)
    }
    if(action==='roomFxFix')return submit('repair',{scope:id?'all':'affected'},'已重新核对赛程',form.source);
    if(action==='roomFxCommit'){
      const {source,record,items,whole,current}=form;
      const result=record?{record:true,score:getScore(),...readMatchTime()}:{};
      const item=items[0],insertPolicy=items.some(g=>g.insert)?'once':undefined;
      if(current)return submit('complete',{c:source.round?null:item.c,insertPolicy,...result},'已补记完赛',source);
      const policy=$('#roomFxPolicy')?.value||(source.jumpChoice!=='ask'?source.jumpChoice:'keep');
      const c=$('#roomFxCourt')?+$('#roomFxCourt').value:undefined;
      return submit('fixtureStart',{refs:items.map(g=>g.ref),c,insertPolicy,policy,whole,...result},record?'已补记完赛':'已开始比赛',source)
    }
    const groups=data.flexible?read(data):[],whole=action==='roomFxWave',current=action==='roomFxCurrent';
    const row=groups.find(r=>whole?r.round===id:r.games.some(g=>g.fid===id));
    const game=current?data.courts.find(g=>g.number===id&&!g.serial&&g.ids):row?.games.find(g=>g.fid===id);
    if(!row&&!current||!whole&&!game)throw Error('对阵已更新，请重新选择');
    if(action==='roomFxSwap')return editTeams({ref:game.ref,ids:game.ids,number:game.c+1},data);
    if(action==='roomFxDefer')return submit('slot',{action:'defer',ref:game.ref},'已调整待赛状态');
    const conflicts=whole?row.games.filter(g=>g.why):[];
    const items=whole?row.games.filter(g=>!g.why):current?[{...game,c:id-1}]:[game],record=current||action==='roomFxRecord';
    if(!whole&&game.why&&!game.other.length){
      const ready=groups.flatMap(r=>r.games).filter(g=>!g.why).slice(0,3);
      return modal('这场还不能开始',`<div class="stack">${info(esc(game.why),'att')}
        ${ready.length?'<small>其他可立即开始的比赛</small>'+ready.map(g=>btn('roomFxStart:'+g.fid,'第 '+g.round+' 轮 · '+(g.c+1)+' 号场','play','small')).join(''):''}
        ${access('repair')?link('roomFxRepair','调整赛程','shuffle'):''}</div>`,btn('close','返回'))
    }
    const jump=!current&&row!==groups[0];
    guest.form={source:data,record,items,whole:whole&&!conflicts.length,current};
    const selectCourt=whole||current||data.courts.length===1?'':field('实际使用场地',select('roomFxCourt',Object.fromEntries(
      data.courts.filter(c=>!c.serial&&(!game.why||game.other.includes(c.number-1))).map(c=>[c.number-1,c.number+' 号场'])),game.why?game.other[0]:game.c));
    const policy=jump&&access('repair')?field('后续安排',select('roomFxPolicy',{keep:'保留全部原对阵',optimize:'优化后续未锁定对阵'},data.jumpChoice==='optimize'?'optimize':'keep')):'';
    return modal(record?'补记完赛':(jump?'提前开始':'开始')+'第 '+row.round+' 轮',`<div class="stack">
      ${items.map(g=>`<b>${g.c+1} 号场 · ${g.teams.map(t=>t.map(esc).join(' / ')).join(' vs ')}</b>`).join('')}
      ${conflicts.length?info(conflicts.map(g=>(g.c+1)+' 号场 · '+esc(g.why)).join('<br>')+'<br>冲突的比赛保留在原轮次。','att'):''}
      ${!whole&&game.why?info(esc(game.why)+'，可换场开赛。','att'):''}
      ${selectCourt}${record?scoreFields(game.teams.map(t=>t.join(' / ')),null)+timeField():''}
      ${items.some(g=>g.insert)?info('确认本场临时单打，原玩法保留。'):''}
      ${jump?info('早先未打的比赛会保留，可随时回去打。'):''}${policy}
      <small>以房主最新同步的出勤、轮休和场地为准。${whole?'提交时再次核对所选场次。':''}</small></div>`,
      items.length?footer('roomFxCommit',record?'确认完赛':conflicts.length?'只开始可用场地 · '+items.length+' 片':'确认开始',record?'check':'play'):btn('close','返回'))
  }
  return {rows,act}
})();
