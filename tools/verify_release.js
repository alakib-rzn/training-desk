#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const args = process.argv.slice(2);
const at = args.indexOf('--site');
const site = path.resolve(at >= 0 && args[at + 1] ? args[at + 1] : path.join(__dirname, '..', 'site'));
const requireApi = args.includes('--require-api');
const fail = message => { console.error('VERIFY FAILED:', message); process.exitCode = 1; };
if (!fs.existsSync(site) || !fs.statSync(site).isDirectory()) throw new Error('Release directory does not exist: ' + site);
const mustExist = ['index.html','manifest.webmanifest','sw.js','public/public.js','public/config.js','admin/index.html','editor/index.html','editor/src/planner.html','editor/src/year.html','editor/src/cloud.html'];
for (const rel of mustExist) if (!fs.existsSync(path.join(site, rel))) fail('Required release file missing: ' + rel);
const deny = /(^|\/)(latest_files|reference|spec|cloud|tests|\.git|02_PRIVATE_SETUP_DATA|ORIGINAL_REFERENCE_FILES)(\/|$)|(^|\/)(public-data\.json|TrainingDesk_Initial_State_PRIVATE\.json|Original_5\.9a_Source_Archive\.zip|TrainingDesk_5\.9a_PWA_Offline_Shell(?:\(1\))?\.zip)$/i;
const files=[];
function walk(dir, rel='') {
  for (const name of fs.readdirSync(dir)) {
    const childRel = rel ? rel + '/' + name : name;
    const full = path.join(dir, name);
    if (deny.test(childRel)) fail('Private asset found in release: ' + childRel);
    if (fs.statSync(full).isDirectory()) walk(full, childRel); else files.push({rel:childRel,full});
  }
}
walk(site);
function allowedReleasePath(rel) {
  if (['index.html','manifest.webmanifest','sw.js'].includes(rel)) return true;
  if (['public/public.js','public/public.css','public/config.js','public/icon.svg'].includes(rel)) return true;
  if (['admin/index.html','admin/admin.js'].includes(rel)) return true;
  if (rel === 'editor/src/assets/logo.jpeg') return true;
  if (rel.startsWith('editor/src/fonts/') && /\.woff2?$/i.test(rel)) return true;
  return /^editor\/(?:index\.html|src\/[^/]+\.(?:html|js|css))$/i.test(rel);
}
for (const f of files) if (!allowedReleasePath(f.rel)) fail('File is outside the release allowlist: '+f.rel);
// Validate API configuration. A blank endpoint is allowed only for a local preview build.
const config = fs.readFileSync(path.join(site,'public/config.js'),'utf8');
const m = config.match(/window\.TRAINING_DESK_PUBLIC_API_URL\s*=\s*("(?:[^"\\]|\\.)*")\s*;/);
if (!m) fail('Generated public/config.js has no valid endpoint assignment.');
else {
  let endpoint=''; try { endpoint=JSON.parse(m[1]); } catch (_) { fail('Generated API URL is not valid JSON string content.'); }
  if (requireApi && !endpoint) fail('Production release has an empty Apps Script endpoint.');
  if (endpoint) {
    try { const u=new URL(endpoint); if(u.protocol!=='https:'||u.hostname!=='script.google.com'||!/^\/macros\/s\/[^/]+\/exec\/?$/.test(u.pathname)||u.search||u.hash) fail('Apps Script endpoint has an unexpected format.'); }
    catch (_) { fail('Apps Script endpoint is not a valid URL.'); }
  }
}
// All editor screens must have the short-lived sign-in session gate before application code.
const editorPages=files.filter(x=>/^editor\/src\/[^/]+\.html$/.test(x.rel));
if (editorPages.length < 10) fail('Too few editor screens found ('+editorPages.length+').');
for (const f of editorPages) {
  const html=fs.readFileSync(f.full,'utf8');
  if (!html.includes('trainingdesk_editor_session_v1') || !html.includes('location.replace("../")')) fail('Editor screen is missing its sign-in route guard: '+f.rel);
}
// The public fallback is intentionally empty; real company data must be loaded only after sign-in.
const demoPath=path.join(site,'editor/src/demo_state.js');
if (fs.existsSync(demoPath)) { const demo=fs.readFileSync(demoPath,'utf8'); if (!/[\"']?trainings[\"']?\s*:\s*\[\s*\]/.test(demo) || !/[\"']?archive[\"']?\s*:\s*\[\s*\]/.test(demo)) fail('Public editor starter state is not sanitized/empty.'); }
else fail('Published demo_state.js is missing.');
const yearDataPath=path.join(site,'editor/src/year_data.js');
if (fs.existsSync(yearDataPath)) { const yearData=fs.readFileSync(yearDataPath,'utf8'); if (!/const\s+d\s*=\s*\[\s*\]/.test(yearData)) fail('Published year data is not an empty starter list.'); }
else fail('Published year_data.js is missing.');
// Check every local script/style/link target in each HTML page.
const attrRe=/(?:src|href)\s*=\s*(["'])(.*?)\1/gi;
for (const f of files.filter(x=>x.rel.endsWith('.html'))) {
  const html=fs.readFileSync(f.full,'utf8'); let match;
  while ((match=attrRe.exec(html))) {
    let ref=match[2].split('#')[0].split('?')[0];
    if (!ref || /^(?:https?:|data:|mailto:|javascript:|\/\/)/i.test(ref)) continue;
    if (ref.startsWith('/')) ref=ref.slice(1);
    const target=path.resolve(site,path.dirname(f.rel),ref);
    const normalizedRoot=path.resolve(site);
    if (target!==normalizedRoot && !target.startsWith(normalizedRoot+path.sep)) { fail('HTML reference escapes release root: '+f.rel+' -> '+match[2]); continue; }
    if (!fs.existsSync(target)) fail('Missing local HTML reference: '+f.rel+' -> '+match[2]);
  }
}
// Parse-check JavaScript files with the same Node runtime used in the workflow.
for (const f of files.filter(x=>x.rel.endsWith('.js'))) {
  const r=cp.spawnSync(process.execPath,['--check',f.full],{encoding:'utf8'});
  if (r.status!==0) fail('JavaScript syntax error in '+f.rel+': '+(r.stderr||r.stdout).trim());
}
if (!process.exitCode) console.log('Release verification PASS:',files.length,'files;',editorPages.length,'editor pages; no private paths; JavaScript syntax and local HTML references valid; API',m&&JSON.parse(m[1])?'configured':'preview-only');
