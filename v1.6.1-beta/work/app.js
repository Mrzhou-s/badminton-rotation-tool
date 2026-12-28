function render(){
   if(Rooms.watching())return;
   $('#main').dataset.dirty='';
   Rooms.schedule();
   document.body.classList.toggle('home',page==='home');
   if(page==='home'){
     document.body.classList.remove('big');head();$('#main').innerHTML=homeHTML();syncHome();return
   }
   if(s.endedAt){
     if(page!=='schedule'&&page!=='stats'){page='stats';statsTab='rank'}
     if(!eligible||changed)refreshDraft();
     document.body.classList.remove('big');head();$('#main').innerHTML=settledView();return
   }
   if(Rooms.peer()){
     $('#main').dataset.revision=Friends.revision();
     if(page==='settings')$('#main').dataset.settings=JSON.stringify([s.title,s.cfg,s.insertPolicy,s.jumpChoice]);
   }
   else{
     if(R.tick(s)){changed=true;save()}
     if((changed||!eligible)&&!preserveChoices())refreshDraft();
     if(page==='live'||page==='schedule'||Rooms.hosting())nextDraw();
   }
   document.body.classList.toggle('big',big);
   head();
   $('#main').innerHTML=({live:liveView,players:playersPage,schedule:schedulePage,stats:statsPage,settings:settingsPage})[page]();
   if(page==='settings')syncFactors();
   if(Rooms.peer())Friends.freeze();
 }
 function updateTimes(){
   if(Friends.ended()||!Rooms.watching()&&s?.endedAt)return;
   const now=Friends.time();
   $$('[data-since]').forEach(el=>el.textContent=duration(now-Number(el.dataset.since)));
   $$('[data-left]').forEach(el=>el.textContent=duration(Number(el.dataset.left)-now));
   if(Rooms.watching()||Rooms.peer())return;
   if((!dlg.open||$('#hostSignal'))&&R.tick(s,now)){
     if(!preserveChoices())resetChoices();
     save();
     if(page!=='settings'&&page!=='home')render()
   }
 }
 document.addEventListener('click',e=>{
   const trigger=e.target.closest('[data-act]');
   if(!trigger||trigger.disabled)return;
   if(!Rooms.peer()&&!Rooms.watching()&&RoomStore.other()&&!/^(roomHost|roomBack|close|confirmed|library|nav|backup|home|roomJoin|roomEnter)/.test(trigger.dataset.act))
     return Rooms.displaced();
   if($('#formError'))$('#formError').textContent='';
   try{act(...trigger.dataset.act.split(':'))}catch(err){toast(err.message)}
 });
 document.addEventListener('change',e=>{
   const el=e.target;
   if(page==='settings'&&el.closest('#main'))$('#main').dataset.dirty='yes';
   try{
     if(el.id==='ptype'||el.id==='pflash')showRating();
     if(el.id==='manualType')toggleMatch();
     if(el.id==='numCourts')updateCards(+el.value,Rooms.watching()?Rooms.activeSettings():s.cfg);
     if(el.id==='pplay')$('#pinsert').disabled=el.value==='d';
     if(el.id==='pref')syncFactors('select');
     if(el.dataset.factor!==undefined&&el.getAttribute('aria-valuetext')!==el.value+'%')syncFactors('move',el);
     if(el.id==='formScale'||el.id==='max'||el.id==='adapt')syncFactors();
     if(el.id==='homePref'){
       const base=(home.custom?.cfg||getTpl(home.tid).cfg).pref;
       home.preference=el.value===base?'':el.value;
       syncHome();save()
     }
     if(el.id==='numCourts'||el.dataset.cmode!==undefined)syncFactors();
     if(el.dataset.cmode!==undefined)courtVisibility(+el.dataset.cmode);
     if(el.dataset.preset!==undefined)$('#custom'+el.dataset.preset).open=el.value==='custom';
     if(el.dataset.preset!==undefined&&el.value!=='custom'){
       const i=el.dataset.preset;
       for(const k of Object.keys(doubles))$('#dc'+i+k).checked=el.value==='*'||el.value.split(',').includes(k)
     }
     if(el.dataset.dcheck!==undefined)$('#preset'+el.dataset.dcheck).value='custom';
     if(['newMode','newCourts','newCount'].includes(el.id))quickTip()
   }catch(err){toast(err.message)}
 });
 document.addEventListener('input',e=>{
   if(page==='settings'&&e.target.closest('#main'))$('#main').dataset.dirty='yes';
   if(e.target.id==='score0'||e.target.id==='score1')chooseWinner();
   if(e.target.id==='weight')syncFactors();
   if(e.target.dataset.factor!==undefined)syncFactors('move',e.target);
   if(e.target.dataset.pct!==undefined)syncFactors('typed',e.target);
   if(e.target.id==='raw')quickTip();
   if(e.target.id==='homeNames'){syncHome();save();if(unsafe)head()}
 });
 document.addEventListener('focusin',e=>{
   if(e.target.matches?.('[data-pct]'))e.target.select()
 });
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&dlg.open&&dlg.classList.contains('fallback')){close();return}
   if(e.key==='Escape'&&!dlg.open&&big){big=false;render()}
 });
 dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
 dlg.addEventListener('click',e=>{
   if(e.target!==dlg)return;
   const box=dlg.getBoundingClientRect();
   if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close()
 });
 window.addEventListener('storage',e=>{
   if(!Rooms.watching()&&!Rooms.peer()&&e.key===STORE&&e.newValue){
     if(Rooms.hosting())Rooms.stop('displaced');
     preserveOnReload=true;unsafe=true;storageMsg='另一窗口更新了本地记录。请先备份当前数据，避免两处同时操作。';head()
   }
 });
 async function init(){
   if(!dlg.showModal){
     dlg.classList.add('fallback');
     dlg.showModal=()=>{dlg.setAttribute('open','');dlg.open=true;document.body.classList.add('overlay')};
     dlg.close=()=>{dlg.removeAttribute('open');dlg.open=false;document.body.classList.remove('overlay')}
   }
   home=freshHome();
   await RoomStore.ready();
   if(Rooms.fromLink()){
     $('#boot').remove();
     setInterval(updateTimes,1000);
     return
   }
   let data=null,raw=null;
   try{
     raw=localStorage.getItem(STORE);
     if(raw){
       data=JSON.parse(raw);
       if(data.current){s=validateData(data.current);activityOpen=true}
       if(Array.isArray(data.archive))for(const a of data.archive)archive.push(validateData(a));
       if(Array.isArray(data.templates))for(const t of data.templates)templates.push(validateTemplate(t));
       if(data.home&&typeof data.home.raw==='string'&&data.home.raw.length<=20000){
         home.raw=data.home.raw;home.tid=getTpl(data.home.tid).id;
         if(owns(Match.presets,data.home.preference))home.preference=data.home.preference;
         const c=data.home.custom;
         if(c&&typeof c.title==='string'&&c.title.trim()&&c.title.length<=32){
           const {cfg}=validateTemplate({id:'localdraft',label:'自定义',count:c.count,cfg:c.cfg});
           home.custom={cfg,title:c.title,count:c.count,insert:c.insert!==false}
         }
       }else if(s)page='live'
     }
   }catch{
     unsafe=true;preserveOnReload=!!raw;storageMsg='无法完整读取本地存档。请先备份活动，或换用可保存数据的浏览器。'
   }
   if(!s)s=R.create();
   if(R.tick(s)&&!RoomStore.other())save();
   if(!s.endedAt&&data?.preview&&Array.isArray(data.preview)&&!s.wave&&hasActivity()){
     try{
       validatePreview(data.preview);
       if(!R.validate(s,data.preview)){draft=data.preview;manual=true;changed=false;eligible=R.eligibility(s)}
     }catch{}
   }
   render();
   Rooms.resume();
   $('#boot').remove();$('#mobile').hidden=false;
   setInterval(updateTimes,1000);
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateTimes()})
 }
 init()
