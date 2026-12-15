/* cloud-client.js — explicit, conflict-aware client for the Stage 5 Apps Script API. */
(function (root) {
  'use strict';
  const CONFIG_KEY = 'trainingdesk_cloud_config_v1';
  const VERSION_KEY = 'trainingdesk_cloud_version_v1';
  const STATE_KEY = 'trainingdesk_state_v1';
  const PHOTO_KEY = 'trainingdesk_photolog';
  function validateEndpoint(value) {
    let u;
    try { u = new URL(String(value || '').trim()); } catch (_) { throw new Error('The Apps Script Web App URL is not valid.'); }
    if (u.protocol !== 'https:' || u.hostname !== 'script.google.com' || !/^\/macros\/s\/[^/]+\/exec\/?$/.test(u.pathname)) {
      throw new Error('Enter the deployed Google Apps Script URL (https://script.google.com/macros/s/.../exec).');
    }
    if (u.search || u.hash) throw new Error('The Web App URL must not contain an extra query or fragment.');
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
    if (!Number.isInteger(Number(version)) || Number(version) < 0) throw new Error('The Cloud version is not valid.');
    storage.setItem(VERSION_KEY, String(Number(version)));
  }
  async function request(endpoint, action, password, extra, fetcher) {
    const url = validateEndpoint(endpoint);
    if (!String(password || '')) throw new Error('A password is required for every sync.');
    const fetchFn = fetcher || root.fetch;
    if (typeof fetchFn !== 'function') throw new Error('The Fetch API is not available in this browser.');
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
      throw new Error('Could not connect to the Cloud. Check Apps Script CORS/deployment. Details: ' + String(e && e.message || e).slice(0, 120));
    }
    if (!response || !response.ok) throw new Error('The Cloud server HTTP response is not acceptable.');
    let data;
    try { data = await response.json(); } catch (_) { throw new Error('The Cloud server did not return JSON. Check the deployment or access setting.'); }
    if (!data || typeof data !== 'object') throw new Error('The Cloud response format is not valid.');
    return data;
  }
  async function status(endpoint, password, fetcher) {
    const r = await request(endpoint, 'status', password, {}, fetcher);
    if (!r.ok) throw new Error(r.error || 'Cloud status was not available.');
    if (r.service !== 'TrainingDesk') throw new Error('No Training Desk backend was found at this URL. Enter the correct Apps Script deployment URL.');
    if (!Number.isInteger(Number(r.version)) || Number(r.version) < 0) throw new Error('The Cloud version response is not valid.');
    return { version: Number(r.version), serverTime: String(r.serverTime || '') };
  }
  async function load(endpoint, password, fetcher) {
    const r = await request(endpoint, 'load', password, {}, fetcher);
    if (!r.ok) throw new Error(r.error || 'Cloud Load failed.');
    if (!Number.isInteger(Number(r.version)) || Number(r.version) < 0) throw new Error('The Cloud version response is not valid.');
    if (r.state && (typeof r.state !== 'object' || Array.isArray(r.state) || !Array.isArray(r.state.trainings))) throw new Error('The Cloud State format is not valid; local data was not changed.');
    if (!Array.isArray(r.photoLog)) throw new Error('The Cloud Photo Log format is not valid; local data was not changed.');
    return { version: Number(r.version), state: r.state, photoLog: r.photoLog };
  }
  async function save(endpoint, password, expectedVersion, state, photoLog, fetcher) {
    if (!Number.isInteger(Number(expectedVersion)) || Number(expectedVersion) < 0) throw new Error('The Cloud version must be known before saving.');
    if (!state || typeof state !== 'object' || !Array.isArray(state.trainings)) throw new Error('The local Training State is not valid.');
    if (!Array.isArray(photoLog)) throw new Error('The local Photo Log is not valid.');
    const r = await request(endpoint, 'save', password, { expectedVersion: Number(expectedVersion), state, photoLog }, fetcher);
    if (r.conflict) return { conflict: true, version: Number(r.version), error: r.error || 'Another device has newer data.' };
    if (!r.ok || !Number.isInteger(Number(r.version))) throw new Error(r.error || 'Cloud Save failed.');
    return { conflict: false, version: Number(r.version), savedAt: r.savedAt || '' };
  }
  function readLocal(storage, fallbackState) {
    const raw = storage.getItem(STATE_KEY);
    const state = raw ? JSON.parse(raw) : fallbackState;
    if (!state || !Array.isArray(state.trainings)) throw new Error('The local Training State cannot be read.');
    const pRaw = storage.getItem(PHOTO_KEY);
    const photoLog = pRaw ? JSON.parse(pRaw) : [];
    if (!Array.isArray(photoLog)) throw new Error('The local Photo Log format is not valid.');
    return { state, photoLog };
  }
  function writeLocal(data, storage) {
    if (!data || !data.state || !Array.isArray(data.state.trainings) || !Array.isArray(data.photoLog)) throw new Error('The Cloud payload is not valid.');
    const oldState = storage.getItem(STATE_KEY), oldPhotos = storage.getItem(PHOTO_KEY);
    storage.setItem(STATE_KEY, JSON.stringify(data.state));
    try { storage.setItem(PHOTO_KEY, JSON.stringify(data.photoLog)); }
    catch (e) {
      try { if (oldState == null) storage.removeItem(STATE_KEY); else storage.setItem(STATE_KEY, oldState); } catch (_) {}
      try { if (oldPhotos == null) storage.removeItem(PHOTO_KEY); else storage.setItem(PHOTO_KEY, oldPhotos); } catch (_) {}
      throw e;
    }
  }
  /* Sign-in safety: never replace this device's data with the Cloud copy if it holds changes that were not synced yet. */
  const HASH_KEY = 'trainingdesk_cloud_hash_v1';
  function fingerprint(storage) {
    const str = (storage.getItem(STATE_KEY) || '') + '|' + (storage.getItem(PHOTO_KEY) || '');
    let h = 5381; for (let i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0;
    return h.toString(36) + ':' + str.length;
  }
  function markSynced(storage) { try { storage.setItem(HASH_KEY, fingerprint(storage)); } catch (_) {} }
  /* returns 'take-cloud' (nothing local to lose), 'keep-local' (Cloud unchanged since this device last synced: push local edits) or 'ask' (both changed) */
  function signInPlan(storage, cloud) {
    const raw = storage.getItem(STATE_KEY);
    if (!raw) return 'take-cloud';
    try { if (JSON.stringify(JSON.parse(raw)) === JSON.stringify(cloud.state)) return 'take-cloud'; } catch (_) { return 'ask'; }
    const known = readVersion(storage), stored = storage.getItem(HASH_KEY);
    if (stored && stored === fingerprint(storage)) return 'take-cloud';            // no edits since the last sync
    if (known !== null && known === Number(cloud.version)) return 'keep-local';
    if (known === null && !stored) return 'take-cloud';                            // brand-new device with the starter data
    return 'ask';
  }
  const api = { HASH_KEY, fingerprint, markSynced, signInPlan, CONFIG_KEY, VERSION_KEY, STATE_KEY, PHOTO_KEY, validateEndpoint, readConfig, saveConfig, readVersion, writeVersion, request, status, load, save, readLocal, writeLocal };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrainingDeskCloud = api;
})(typeof window !== 'undefined' ? window : globalThis);
