/* Legacy Photo Log CSV importer. Excel's Photo Log sheet can be exported as CSV UTF-8. */
(function(root){'use strict';
 const HEADERS=['Logged At','Training ID','Training Name','Training Date','Photo SHA-256','Photo File','PDF File','Photo dHash (visual)'];
 function parseCSV(text){const rows=[];let row=[],cell='',quoted=false; text=String(text||'').replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;}else if(c==='"'){quoted=true;}else if(c===','){row.push(cell);cell='';}else if(c==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell='';}else cell+=c;}
  row.push(cell.replace(/\r$/,''));if(row.some(v=>v!==''))rows.push(row);return rows;
 }
 function normalize(text){const rows=parseCSV(text);if(!rows.length)throw Error('The CSV file is empty.');const h=rows[0].map(x=>x.trim());const ix=HEADERS.map(x=>h.indexOf(x));const missing=HEADERS.filter((x,i)=>ix[i]<0);if(missing.length)throw Error('Required columns not found: '+missing.join(', '));
  const out=[],bad=[];for(let n=1;n<rows.length;n++){const r=rows[n];if(!r.some(x=>String(x||'').trim()))continue;const v=ix.map(i=>String(r[i]??'').trim());const [loggedAt,trainingId,trainingName,trainingDate,sha,file,pdf,dhash]=v;
   if(!trainingId||!trainingName||!trainingDate||(!sha&&!dhash)){bad.push({row:n+1,reason:'Training ID/Name/Date and SHA or dHash are required'});continue;}
   out.push({loggedAt,trainingId,trainingName,trainingDate,sha:sha.toLowerCase(),file,pdf,dhash:dhash.toLowerCase(),legacyImport:true});}
  return {rows:out,invalid:bad,sourceRows:rows.length-1};
 }
 function merge(existing,incoming){const list=Array.isArray(existing)?existing.slice():[],keys=new Set(list.map(key));let added=0,skipped=0;for(const r of incoming){const k=key(r);if(keys.has(k)){skipped++;continue;}keys.add(k);list.push(r);added++;}return {rows:list,added,skipped};}
 function key(r){return [r.loggedAt,r.trainingId,r.trainingName,r.trainingDate,r.sha,r.file,r.pdf,r.dhash].map(v=>String(v??'').trim()).join('|');}
 const api={HEADERS,parseCSV,normalize,merge,key};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.PhotoLogImport=api;
})(typeof window!=='undefined'?window:globalThis);
