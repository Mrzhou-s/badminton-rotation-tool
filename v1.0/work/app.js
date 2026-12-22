function render(){
   if(R.tick(s)){changed=true;save()}
   if(changed||!eligible)refreshDraft();
   if(page==='live'||page==='schedule')nextDraw();
   document.body.classList.toggle('big',big);
   head();
   $('#main').innerHTML=({live:liveView,players:playersPage,schedule:schedulePage,stats:statsPage,settings:settingsPage})[page]();
 }
 function updateTimes(){
   const now=Date.now();
   $$('[data-since]').forEach(el=>el.textContent=duration(now-Number(el.dataset.since)));
   $$('[data-left]').forEach(el=>el.textContent=duration(Number(el.dataset.left)-now));
   if(!dlg.open&&R.tick(s,now)){
     resetChoices();save();
     if(page!=='settings')render()
   }
 }
 document.addEventListener('click',e=>{
   const trigger=e.target.closest('[data-act]');
   if(!trigger||trigger.disabled)return;
   if($('#formError'))$('#formError').textContent='';
   try{act(...trigger.dataset.act.split(':'))}catch(err){toast(err.message)}
 });
 document.addEventListener('change',e=>{
   const el=e.target;
   try{
     if(el.id==='manualType')toggleMatch();
     if(el.id==='numCourts')updateCards(+el.value);
     if(el.id==='pplay')$('#pinsert').disabled=el.value==='d';
     if(el.id==='pref'){
       $('#weightBox').classList.toggle('hide',el.value==='random');
       $('#weight').value=el.value==='skill'?85:18;
       $('#weight').dispatchEvent(new Event('input',{bubbles:true}))
     }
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
   if(e.target.id==='weight'){
     $('#socialW').textContent='多换搭档 '+(100-e.target.value)+'%';
     $('#skillW').textContent='实力均衡 '+e.target.value+'%'
   }
   if(e.target.id==='raw')quickTip()
 });
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!dlg.open&&big){big=false;render()}
 });
 dlg.addEventListener('cancel',e=>{e.preventDefault();close()});
 dlg.addEventListener('click',e=>{
   if(e.target!==dlg)return;
   const box=dlg.getBoundingClientRect();
   if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close()
 });
 window.addEventListener('storage',e=>{
   if(e.key===STORE&&e.newValue){
     unsafe=true;storageMsg='另一窗口更新了本地记录。请先备份当前数据，避免两处同时操作。';head()
   }
 });
 function init(){
   let data=null;
   try{
     const raw=localStorage.getItem(STORE);
     if(raw){
       data=JSON.parse(raw);s=validateData(data.current);
       archive=Array.isArray(data.archive)?data.archive.filter(a=>{try{return !!validateData(a)}catch{return false}}):[]
     }
   }catch{
     unsafe=true;storageMsg='无法读取本地存档，请从备份导入，或在正常浏览模式下使用。'
   }
   if(!s){s=makeDemo();if(!unsafe)save()}
   if(R.tick(s))save();
   if(data?.preview&&Array.isArray(data.preview)&&!s.wave){
     try{
       validateData({...s,plan:[{round:s.round,games:data.preview}]});
       if(!R.validate(s,data.preview)){draft=data.preview;manual=true;changed=false;eligible=R.eligibility(s)}
     }catch{}
   }
   render();
   setInterval(updateTimes,1000);
   document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateTimes()})
 }
 init()
