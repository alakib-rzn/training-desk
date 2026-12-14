#!/usr/bin/env node
/* Build Training Desk public site + authenticated editor. Never publish private seed or source workbook. */
'use strict';
const fs=require('fs'),path=require('path');
const root=path.resolve(__dirname,'..');
const oi=process.argv.indexOf('--out');const out=oi>=0&&process.argv[oi+1]?path.resolve(process.argv[oi+1]):path.join(root,'site');
const api=String(process.env.TRAINING_DESK_PUBLIC_API_URL||'').trim();
const requireApi=process.argv.includes('--require-api');
if(requireApi&&!api)throw Error('TRAINING_DESK_PUBLIC_API_URL is required for a production release. Add the GitHub Actions repository variable before deploying.');
if(api){let u;try{u=new URL(api)}catch(_){throw Error('Invalid Apps Script URL')}if(u.protocol!=='https:'||u.hostname!=='script.google.com'||!/^\/macros\/s\/[^/]+\/exec\/?$/.test(u.pathname)||u.search||u.hash)throw Error('Expected Apps Script /exec URL')}
if(fs.existsSync(out))fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true});
function copyFile(rel){const src=path.join(root,rel),dst=path.join(out,rel);if(!fs.existsSync(src))throw Error('Missing '+rel);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst)}
function copyTree(rel,filter){const src=path.join(root,rel);if(!fs.existsSync(src))throw Error('Missing '+rel);for(const n of fs.readdirSync(src)){const r=rel+'/'+n,p=path.join(src,n),isDir=fs.statSync(p).isDirectory();if(!isDir&&filter&&!filter(r,n))continue;if(isDir)copyTree(r,filter);else copyFile(r)}}
['index.html','manifest.webmanifest'].forEach(copyFile);
copyTree('public',(r,n)=>['public.js','public.css','icon.svg'].includes(n));copyTree('admin',(r,n)=>['index.html','admin.js'].includes(n));copyTree('editor',(r,n)=>r==='editor/src/assets/logo.jpeg'||(r.startsWith('editor/src/fonts/')&&/\.woff2$/i.test(n))||/\.(?:html|js|css)$/i.test(n));
const cfg=path.join(out,'public','config.js');fs.writeFileSync(cfg,'/* Generated at deploy time. Endpoint URL only; no password. */\nwindow.TRAINING_DESK_PUBLIC_API_URL = '+JSON.stringify(api)+';\n');
const assets=[];function list(d,rel=''){for(const n of fs.readdirSync(d)){const p=path.join(d,n),r=rel?rel+'/'+n:n;if(fs.statSync(p).isDirectory())list(p,r);else if(r!=='sw.js')assets.push(r)}}list(out);
const sw=`const CACHE='trainingdesk-shell-v3';\nconst BASE=new URL('./',self.registration.scope);\nconst SHELL=${JSON.stringify(assets)}.map(p=>new URL(p,BASE).href);\nself.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SHELL)).then(()=>self.skipWaiting())));\nself.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));\nself.addEventListener('fetch',event=>{const request=event.request;if(request.method!=='GET')return;const url=new URL(request.url);if(url.origin!==self.location.origin)return;event.respondWith((async()=>{const cached=await caches.match(request);if(cached)return cached;try{const response=await fetch(request);if(response.ok){const cache=await caches.open(CACHE);await cache.put(request,response.clone());}return response;}catch(error){return await caches.match(new URL('index.html',BASE).href);}})());});\n`;
fs.writeFileSync(path.join(out,'sw.js'),sw);
const deny=/(^|\/)(latest_files|reference|spec|cloud|tests|tools|\.git|02_PRIVATE_SETUP_DATA)(\/|$)|(^|\/)(public-data\.json|TrainingDesk_Initial_State_PRIVATE\.json|sample_photo\.jpeg|Shonar\.ttf|Shonarb\.ttf)$/i;
function verify(d,rel=''){for(const n of fs.readdirSync(d)){const r=rel?rel+'/'+n:n,p=path.join(d,n);if(deny.test(r))throw Error('Private path leaked into publish tree: '+r);if(fs.statSync(p).isDirectory())verify(p,r)}}verify(out);
console.log('Release site built:',out,'files:',assets.length+1,'API:',api?'configured':'not configured (local preview only)');
