// The only durable copy of a host key is a non-exportable CryptoKey in this
// browser's IndexedDB. Never attach it to an activity or a public snapshot.
const RoomStore=(()=>{
  const ns='brt.rooms.v1.6.3-beta', flag=ns+'.writer', reload=ns+'.resume', recentKey=ns+'.recent';
  const hour=3600000, day=24*hour, week=7*day, token=R.uid();
  const bindings=new Map(),expiredOnOpen=new Set();
  let db,readyTask,active='',disabled=false,fenced=false;
  const read=(key,session=false)=>{
    try{return JSON.parse((session?sessionStorage:localStorage).getItem(key))}catch(_){return null}
  };
  function write(key,val,session=false){
    try{const store=session?sessionStorage:localStorage;
      if(val==null)store.removeItem(key);else store.setItem(key,JSON.stringify(val));
      return true
    }catch(_){return false}
  }
  function fetchAll(){
    return new Promise(resolve=>{
      let finished=false;
      const finish=()=>{clearTimeout(timeout);finished=true;resolve()};
      const timeout=setTimeout(()=>{disabled=true;finish()},4500);
      try{
        const request=indexedDB.open(ns,1);
        request.onupgradeneeded=()=>request.result.createObjectStore('host',{keyPath:'activity'});
        request.onerror=request.onblocked=finish;
        request.onsuccess=()=>{
          if(finished){request.result.close();return}
          db=request.result;db.onversionchange=()=>{db.close();db=null};
          const tx=db.transaction('host','readonly'),cursor=tx.objectStore('host').openCursor();
          cursor.onsuccess=()=>{
            const c=cursor.result;
            if(!c||finished)return;
            const v=c.value;
            if(v?.owner?.privateKey&&typeof v.activity==='string')bindings.set(v.activity,v);
            c.continue()
          };
          tx.oncomplete=tx.onabort=finish
        }
      }catch(_){finish()}
    })
  }
  // A delayed write in an old tab cannot recreate a reset or deleted invite.
  function persist(row,previous,remove=false){
    if(!db||disabled)return Promise.resolve(false);
    return new Promise(resolve=>{
      try{
        const tx=db.transaction('host','readwrite'),store=tx.objectStore('host');
        const check=store.get(row.activity);
        let ok=false;
        check.onsuccess=()=>{
          const old=check.result;
          if((old?.owner.code||'')!==previous){
            // Another tab created, replaced or deleted this invitation while
            // this page was idle. Never publish against a stale binding.
            ok={conflict:true,current:old};return
          }
          if(!remove&&row.writer&&row.writer!==token)return;
          if(!remove&&row.writer&&other())return;
          if(remove&&old?.keepUntil>row.keepUntil&&row.keepUntil<=Date.now())return;
          try{
            if(remove)store.delete(row.activity);else store.put(row);
            ok=true
          }catch(_){ok=false}
        };
        tx.oncomplete=()=>resolve(ok);tx.onabort=()=>resolve(false)
      }catch(_){resolve(false)}
    })
  }
  function ready(){
    if(!readyTask)readyTask=fetchAll().then(()=>{for(const id of sweep())expiredOnOpen.add(id)});
    return readyTask
  }
  const get=id=>{const v=bindings.get(id);return v&&v.keepUntil>Date.now()?v:null};
  const byCode=code=>Array.from(bindings.values()).find(x=>x.owner.code===code&&get(x.activity));
  const stored=()=>!!db&&!disabled;
  const marker=()=>read(reload,true);
  const leader=()=>read(flag);
  // A crashed renderer cannot run pagehide. Bound the life of its fence.
  const other=id=>{const v=leader();return !!v&&v.until>Date.now()&&(!id||v.activity===id)&&v.token!==token};
  function renew(){
    if(active&&leader()?.token===token)write(flag,{activity:active,token,until:Date.now()+120000})
  }
  setInterval(renew,25000);
  function owned(){
    if(!active)return false;
    const v=leader();
    return v?v.token===token:!fenced
  }
  function acquire(id,replace=false){
    if(!replace&&other())return false;
    active=id;
    fenced=write(flag,{activity:id,token,until:Date.now()+120000});
    write(reload,id,true);
    return !other()
  }
  function release(clear=true){
    if(clear)write(reload,null,true);
    if(active&&leader()?.token===token)write(flag,null);
    active='';fenced=false
  }
  async function put(room,previous=room.owner.code){
    const {owner,activity,mode,until,keepUntil,permission,remember,paused,hours,ended}=room;
    const row={owner,activity,mode,until,keepUntil,permission,remember,paused,hours,ended,writer:token,
      receipts:room.receipts||[]};
    bindings.set(activity,row);
    const saved=await persist(row,previous);
    if(bindings.get(activity)===row){
      if(saved?.conflict){
        if(saved.current)bindings.set(activity,saved.current);else bindings.delete(activity);
        room.conflict=true
      }
      room.saved=saved===true
    }
    return saved===true
  }
  function drop(id){
    const row=bindings.get(id);
    if(!row)return;
    if(marker()===id)write(reload,null,true);
    bindings.delete(id);forgetMe(row.owner.code);
    return persist(row,row.owner.code,true)
  }
  function forgetMe(code){
    try{sessionStorage.removeItem('brt.me.v1.6.3-beta.'+code)}catch(_){}
  }
  function recent(){
    const row=read(recentKey);
    if(row?.until>Date.now()&&typeof row.title==='string'&&typeof row.code==='string'&&RoomWire.normalize(row.code))return row;
    if(row){forgetMe(row.code);write(recentKey,null)}
    return null
  }
  function rememberGuest(room,title){
    return write(recentKey,{title,code:room.code,until:Math.min(room.entered+day,room.keepUntil)})
  }
  function leave(code,forget=false){
    forgetMe(code);
    if(forget&&recent()?.code===code)write(recentKey,null)
  }
  function sweep(){
    const expired=[];
    for(const [id,row] of bindings)if(!(row.keepUntil>Date.now())){
      expired.push(id);drop(id)
    }
    recent();return expired
  }
  return {hour,day,week,ready,stored,get,byCode,marker,acquire,other,release,put,drop,sweep,recent,rememberGuest,leave,
    fence:flag,owned,wasExpired:id=>expiredOnOpen.delete(id)};
})();
