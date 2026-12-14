/* idregistry.js — read-only registry projection; does not allocate or mutate IDs. */
(function(root){'use strict';
  function build(st){
    const byId=new Map();
    const put=(id,name,status,source)=>{
      if(!id) return;
      let r=byId.get(String(id));
      if(!r){r={id:String(id),name:String(name||''),status:status||'UNKNOWN',source:source||''};byId.set(r.id,r);return;}
      if(name && (!r.name || source==='training')) r.name=String(name);
      const rank={RETIRED:0,INACTIVE:1,ACTIVE:2,UNKNOWN:3};
      if((rank[status]??3)<(rank[r.status]??3)) r.status=status;
      if(source && !r.source) r.source=source;
    };
    (st.idRegistry||[]).forEach(x=>put(x.id,x.name,x.status,'Registry'));
    (st.archive||[]).forEach(x=>put(x.id,x.name,'UNKNOWN','Archive'));
    (st.trainings||[]).forEach(t=>{
      if(!t||!t.id||!String(t.name||'').trim()) return;
      put(t.id,t.name,t.active==='No'?'INACTIVE':'ACTIVE','training');
    });
    return [...byId.values()].sort((a,b)=>a.id.localeCompare(b.id,undefined,{numeric:true}));
  }
  const api={build}; if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.IDRegistry=api;
})(typeof window!=='undefined'?window:globalThis);
