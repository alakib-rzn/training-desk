/* cloud-client.js — explicit, conflict-aware client for the Stage 5 Apps Script API. */
(function (root) {
  'use strict';
  const CONFIG_KEY = 'trainingdesk_cloud_config_v1';
  const VERSION_KEY = 'trainingdesk_cloud_version_v1';
  const STATE_KEY = 'trainingdesk_state_v1';
  const PHOTO_KEY = 'trainingdesk_photolog';
  function validateEndpoint(value) {
    let u;
    try { u = new URL(String(value || '').trim()); } catch (_) { throw new Error('Apps Script Web App URL সঠিক নয়।'); }
    if (u.protocol !== 'https:' || u.hostname !== 'script.google.com' || !/^\/macros\/s\/[^/]+\/exec\/?$/.test(u.pathname)) {
      throw new Error('Deploy করা Google Apps Script-এর https://script.google.com/macros/s/.../exec URL দিন।');
    }
    if (u.search || u.hash) throw new Error('Web App URL-এ অতিরিক্ত query বা fragment রাখা যাবে না।');
    return u.href.replace(/\/$/, '');
  }
  function readConfig(storage) {
    const raw = storage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    return { endpoint: validateEndpoint(c.endpoint) };
  }
  function saveConfig(endpoint, storage) {
    const config = { endpoint: validateEndpoint(endpoint) };
    storage.setItem(CONFIG_KEY, JSON.stringify(config));
    return config;
  }
  function readVersion(storage) {
    const raw = storage.getItem(VERSION_KEY);
    if (raw == null || raw === '') return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  }
  function writeVersion(version, storage) {
    if (!Number.isInteger(Number(version)) || Number(version) < 0) throw new Error('Cloud version সঠিক নয়।');
    storage.setItem(VERSION_KEY, String(Number(version)));
  }
  async function request(endpoint, action, password, extra, fetcher) {
    const url = validateEndpoint(endpoint);
    if (!String(password || '')) throw new Error('প্রতিবার Sync-এর সময় Password দিতে হবে।');
    const fetchFn = fetcher || root.fetch;
    if (typeof fetchFn !== 'function') throw new Error('এই Browser-এ Fetch API পাওয়া যায়নি।');
    let response;
    try {
      response = await fetchFn(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action, password: String(password) }, extra || {})),
        redirect: 'follow',
        cache: 'no-store'
      });
    } catch (e) {
      throw new Error('Cloud-এ সংযোগ হয়নি। Apps Script CORS/Deployment পরীক্ষা করুন। বিস্তারিত: ' + String(e && e.message || e).slice(0, 120));
    }
    if (!response || !response.ok) throw new Error('Cloud server HTTP response গ্রহণযোগ্য নয়।');
    let data;
    try { data = await response.json(); } catch (_) { throw new Error('Cloud server JSON response দেয়নি। Deployment বা Access setting পরীক্ষা করুন।'); }
    if (!data || typeof data !== 'object') throw new Error('Cloud response format সঠিক নয়।');
    return data;
  }
  async function status(endpoint, password, fetcher) {
    const r = await request(endpoint, 'status', password, {}, fetcher);
    if (!r.ok) throw new Error(r.error || 'Cloud status পাওয়া যায়নি।');
    if (r.service !== 'TrainingDesk') throw new Error('এই URL-এ Training Desk Backend পাওয়া যায়নি। সঠিক Apps Script Deployment URL দিন।');
    if (!Number.isInteger(Number(r.version)) || Number(r.version) < 0) throw new Error('Cloud version response সঠিক নয়।');
    return { version: Number(r.version), serverTime: String(r.serverTime || '') };
  }
  async function load(endpoint, password, fetcher) {
    const r = await request(endpoint, 'load', password, {}, fetcher);
    if (!r.ok) throw new Error(r.error || 'Cloud Load ব্যর্থ হয়েছে।');
    if (!Number.isInteger(Number(r.version)) || Number(r.version) < 0) throw new Error('Cloud version response সঠিক নয়।');
    if (r.state && (typeof r.state !== 'object' || Array.isArray(r.state) || !Array.isArray(r.state.trainings))) throw new Error('Cloud State format সঠিক নয়; Local data পরিবর্তন করা হয়নি।');
    if (!Array.isArray(r.photoLog)) throw new Error('Cloud Photo Log format সঠিক নয়; Local data পরিবর্তন করা হয়নি।');
    return { version: Number(r.version), state: r.state, photoLog: r.photoLog };
  }
  async function save(endpoint, password, expectedVersion, state, photoLog, fetcher) {
    if (!Number.isInteger(Number(expectedVersion)) || Number(expectedVersion) < 0) throw new Error('Save-এর আগে Cloud version জানা প্রয়োজন।');
    if (!state || typeof state !== 'object' || !Array.isArray(state.trainings)) throw new Error('Local Training State সঠিক নয়।');
    if (!Array.isArray(photoLog)) throw new Error('Local Photo Log সঠিক নয়।');
    const r = await request(endpoint, 'save', password, { expectedVersion: Number(expectedVersion), state, photoLog }, fetcher);
    if (r.conflict) return { conflict: true, version: Number(r.version), error: r.error || 'অন্য ডিভাইসে নতুন ডেটা আছে।' };
    if (!r.ok || !Number.isInteger(Number(r.version))) throw new Error(r.error || 'Cloud Save ব্যর্থ হয়েছে।');
    return { conflict: false, version: Number(r.version), savedAt: r.savedAt || '' };
  }
  function readLocal(storage, fallbackState) {
    const raw = storage.getItem(STATE_KEY);
    const state = raw ? JSON.parse(raw) : fallbackState;
    if (!state || !Array.isArray(state.trainings)) throw new Error('Local Training State পড়া যাচ্ছে না।');
    const pRaw = storage.getItem(PHOTO_KEY);
    const photoLog = pRaw ? JSON.parse(pRaw) : [];
    if (!Array.isArray(photoLog)) throw new Error('Local Photo Log format সঠিক নয়।');
    return { state, photoLog };
  }
  function writeLocal(data, storage) {
    if (!data || !data.state || !Array.isArray(data.state.trainings) || !Array.isArray(data.photoLog)) throw new Error('Cloud payload সঠিক নয়।');
    const oldState = storage.getItem(STATE_KEY), oldPhotos = storage.getItem(PHOTO_KEY);
    storage.setItem(STATE_KEY, JSON.stringify(data.state));
    try { storage.setItem(PHOTO_KEY, JSON.stringify(data.photoLog)); }
    catch (e) {
      try { if (oldState == null) storage.removeItem(STATE_KEY); else storage.setItem(STATE_KEY, oldState); } catch (_) {}
      try { if (oldPhotos == null) storage.removeItem(PHOTO_KEY); else storage.setItem(PHOTO_KEY, oldPhotos); } catch (_) {}
      throw e;
    }
  }
  const api = { CONFIG_KEY, VERSION_KEY, STATE_KEY, PHOTO_KEY, validateEndpoint, readConfig, saveConfig, readVersion, writeVersion, request, status, load, save, readLocal, writeLocal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrainingDeskCloud = api;
})(typeof window !== 'undefined' ? window : globalThis);
