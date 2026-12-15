/* sync.js — one Save: every change is saved on this device (store.js) and then pushed to the Cloud automatically.
   Safe by design: the Cloud only accepts a push made on top of the version this browser last saw (expectedVersion).
   If another device saved in between, nothing is overwritten: the user chooses "Use Cloud version" (a backup of
   local data is downloaded first) or "Keep mine" (replaces the Cloud copy, after a confirmation). */
(function (root) {
  'use strict';
  const PW_KEY = 'trainingdesk_cloud_pw_v1';          // sessionStorage only: cleared when the tab closes or on Lock
  const SESSION_KEY = 'trainingdesk_editor_session_v1';
  const EIGHT_HOURS = 8 * 60 * 60 * 1000;

  function createSync(o) {
    const C = o.cloud, storage = o.storage, session = o.session, fetcher = o.fetcher;
    const delay = o.delay == null ? 3000 : o.delay, retryDelay = o.retryDelay == null ? 30000 : o.retryDelay;
    const setT = o.setTimeout || setTimeout, clearT = o.clearTimeout || clearTimeout;
    let st = { state: 'idle', message: '', version: C.readVersion(storage), cloudVersion: null };
    let timer = null, running = false, again = false;
    const set = (state, message, extra) => { st = Object.assign({}, st, { state, message: message || '' }, extra || {}); if (o.onStatus) o.onStatus(Object.assign({}, st)); };
    function password() {
      let s = null;
      try { s = JSON.parse(session.getItem(SESSION_KEY) || 'null'); } catch (_) {}
      if (!s || !s.at || Date.now() - s.at > EIGHT_HOURS) return '';
      return session.getItem(PW_KEY) || '';
    }
    function creds() {
      let cfg = null; try { cfg = C.readConfig(storage); } catch (_) {}
      const pw = password(), known = C.readVersion(storage);
      if (!cfg || !pw || known === null) return null;
      return { endpoint: cfg.endpoint, pw, known };
    }
    function markDirty() {
      if (st.state === 'conflict') return;               // wait for the user's decision; local data is still saved
      set('pending', 'Waiting to sync…');
      if (timer) clearT(timer);
      timer = setT(() => { timer = null; return push(); }, delay);
    }
    async function push() {
      if (st.state === 'conflict') return;
      if (running) { again = true; return; }
      const c = creds();
      if (!c) { set('signin', 'Saved on this device only. Sign in again to sync.'); return; }
      running = true; again = false;
      set('syncing', 'Syncing…');
      try {
        const local = C.readLocal(storage, null);
        const r = await C.save(c.endpoint, c.pw, c.known, local.state, local.photoLog, fetcher);
        if (r.conflict) { set('conflict', 'Another device saved newer data.', { cloudVersion: r.version }); return; }
        C.writeVersion(r.version, storage); if (C.markSynced) C.markSynced(storage);
        set('synced', '', { version: r.version });
      } catch (e) {
        set('offline', String(e && e.message || e).slice(0, 140));
        if (timer) clearT(timer);
        timer = setT(() => { timer = null; return push(); }, retryDelay);
        return;
      } finally { running = false; }
      if (again) markDirty();
    }
    async function useCloud() {                          // discard local changes, keep a backup file first
      const c = creds(); if (!c) throw new Error('Sign in again first.');
      const r = await C.load(c.endpoint, c.pw, fetcher);
      if (!r.state) throw new Error('The Cloud has no data to load.');
      const local = C.readLocal(storage, null);
      if (o.onBackup) o.onBackup(local);                 // must download/keep the file before we overwrite anything
      C.writeLocal(r, storage); C.writeVersion(r.version, storage); if (C.markSynced) C.markSynced(storage);
      set('synced', '', { version: r.version });
      if (o.onReload) o.onReload();
      return r.version;
    }
    async function keepMine() {                          // overwrite the Cloud copy with this device's data (old Cloud copy stays in the server backup sheet)
      const c = creds(); if (!c) throw new Error('Sign in again first.');
      const s = await C.status(c.endpoint, c.pw, fetcher);
      const local = C.readLocal(storage, null);
      const r = await C.save(c.endpoint, c.pw, s.version, local.state, local.photoLog, fetcher);
      if (r.conflict) { set('conflict', 'The Cloud changed again. Try once more.', { cloudVersion: r.version }); return false; }
      C.writeVersion(r.version, storage); if (C.markSynced) C.markSynced(storage);
      set('synced', '', { version: r.version });
      return true;
    }
    return { markDirty, push, useCloud, keepMine, status: () => Object.assign({}, st), PW_KEY };
  }

  const api = { createSync, PW_KEY, SESSION_KEY };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.TDSyncLib = api;

  /* ---- browser wiring ---- */
  if (!root.document || !root.TrainingDeskCloud) return;
  const doc = root.document;
  function line(s) {
    const n = doc.getElementById('savemsg'); if (!n) return;
    const t = { idle: '', pending: '✔ saved · ☁ waiting…', syncing: '✔ saved · ☁ syncing…', synced: '✔ saved · ☁ synced', offline: '✔ saved · ⚠ offline, will retry', signin: '✔ saved here · ⚠ sign in to sync', conflict: '⚠ sync conflict' }[s.state] || '';
    n.textContent = t; n.title = s.message || '';
    n.style.cursor = s.state === 'signin' ? 'pointer' : '';
    banner(s);
  }
  function banner(s) {
    let b = doc.getElementById('tdConflict');
    if (s.state !== 'conflict') { if (b) b.remove(); return; }
    if (!b) {
      b = doc.createElement('div'); b.id = 'tdConflict'; b.setAttribute('role', 'alert');
      b.style.cssText = 'position:fixed;left:12px;right:12px;top:12px;z-index:9999;padding:14px;border-radius:16px;background:#fff7ed;color:#7c2d12;border:1px solid #fdba74;box-shadow:0 8px 30px rgba(0,0,0,.2);font:14px/1.45 system-ui,sans-serif;max-width:560px;margin:auto';
      b.innerHTML = '<b>Another device saved newer data.</b><div style="margin:6px 0 10px">Your changes are safe on this device. Choose what to do:</div>' +
        '<button type="button" id="tdUseCloud" style="margin:0 8px 6px 0;padding:9px 12px;border-radius:10px">Use Cloud version (my changes are downloaded as a backup)</button>' +
        '<button type="button" id="tdKeepMine" style="padding:9px 12px;border-radius:10px">Keep mine (replace Cloud)</button><div id="tdConflictMsg" style="margin-top:6px"></div>';
      doc.body.appendChild(b);
      const msg = t => { const m = doc.getElementById('tdConflictMsg'); if (m) m.textContent = t; };
      doc.getElementById('tdUseCloud').onclick = async () => { try { await sync.useCloud(); } catch (e) { msg('⚠ ' + e.message); } };
      doc.getElementById('tdKeepMine').onclick = async () => { if (!root.confirm('Replace the Cloud copy with the data on this device? The other device’s newer changes will be overwritten (the old Cloud copy stays in the Backup sheet).')) return; try { await sync.keepMine(); } catch (e) { msg('⚠ ' + e.message); } };
    }
  }
  function download(local) {
    try {
      const B = root.TrainingDeskBackup;
      const data = B ? B.makeBackup(local.state, local.photoLog) : { state: local.state, photoLog: local.photoLog };
      const a = doc.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      a.href = u; a.download = 'TrainingDesk_LocalChanges_Backup_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json';
      doc.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);
    } catch (_) { throw new Error('Could not create the backup file; nothing was changed.'); }
  }
  let sync;
  try {
    sync = createSync({ cloud: root.TrainingDeskCloud, storage: root.localStorage, session: root.sessionStorage, fetcher: root.fetch && root.fetch.bind(root), onStatus: line, onBackup: download, onReload: () => setTimeout(() => root.location.reload(), 300) });
  } catch (_) { return; }
  root.TDSync = sync;
  root.addEventListener('online', () => { if (sync.status().state === 'offline') sync.push(); });
  root.addEventListener('beforeunload', e => { const s = sync.status().state; if (s === 'pending' || s === 'syncing' || s === 'conflict') { e.preventDefault(); e.returnValue = ''; } });
  doc.addEventListener('DOMContentLoaded', () => {
    const n = doc.getElementById('savemsg'); if (n) n.addEventListener('click', () => { if (sync.status().state === 'signin') root.location.href = '../'; });
    if (root.TDSyncPending) { root.TDSyncPending = false; sync.markDirty(); }
  });
  if (root.TDSyncPending && doc.readyState !== 'loading') { root.TDSyncPending = false; sync.markDirty(); }
})(typeof window !== 'undefined' ? window : globalThis);
