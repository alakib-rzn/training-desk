/* store.js — shared state, auto-save on this device (localStorage) and the nav bar. Load right after demo_state.js. */
(function () {
  'use strict';
  const KEY = 'trainingdesk_state_v1';
  let last = null, broken = false;
  /* One Save: after every local save, sync.js pushes the data to the Cloud. Load its scripts here so every page gets it. */
  try {
    const base = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '');
    if (base) for (const f of ['publicproj.js', 'backup.js', 'cloud-client.js', 'sync.js']) {
      const key = { 'publicproj.js': 'TDPublic', 'backup.js': 'TrainingDeskBackup', 'cloud-client.js': 'TrainingDeskCloud' }[f];
      if (key && window[key]) continue;
      const sc = document.createElement('script'); sc.src = base + f; sc.async = false; document.head.appendChild(sc);
    }
  } catch (e) { /* sync is optional: local saving still works */ }
  if (window.DEMO_STATE) {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (!s || !Array.isArray(s.trainings)) throw new Error('bad data');
        for (const t of s.trainings) {   // older saves have no K/L: copy them from the bundled data
          const d = t && t.id && window.DEMO_STATE.trainings.find(x => x && x.id === t.id);
          if (d) for (const k of ['K', 'L']) if (t[k] === undefined) t[k] = d[k];
        }
        for (const a of s.archive || []) if (!a.name) {   // older saves: fill archive details
          const d = window.DEMO_STATE.archive.find(x => x.id === a.id && x.date === a.date);
          if (d) Object.assign(a, d);
        }
        s.homeText = Object.assign({}, window.DEMO_STATE.homeText, s.homeText);
        window.DEMO_STATE = s;
      }
    } catch (e) { broken = true; }   // never overwrite data we could not read
    /* The yearly calendar dates already live in state.publicCalendar. If there is no Year plan for that year yet,
       build it from there (once), so no Excel file is needed. Dates are marked as manual (they are the user's own calendar). */
    try {
      const s = window.DEMO_STATE, pc = s.publicCalendar, y = pc && Number(pc.year);
      if (y && Array.isArray(pc.rows) && Array.isArray(s.yearRows) && s.yearRows.length && !(s.yearPlans && s.yearPlans[y])) {
        const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], norm = v => String(v == null ? '' : v).toLowerCase().replace(/\s+/g, ' ').trim();
        const byName = new Map(); for (const r of s.yearRows) { byName.set(norm(r.name), r); if (r.short) byName.set(norm(r.short), r); }
        const days = {}, manual = {}; let n = 0;
        for (const row of pc.rows) {
          const r = byName.get(norm(row['Training Name'])); if (!r) continue;
          const a = days[r.id] = Array(12).fill(null);
          MON.forEach((m, k) => { const v = row[m]; if (Number.isInteger(v) && v >= 1 && v <= 31) { a[k] = v; n++; } manual[r.id + ':' + k] = 1; });
        }
        if (n) (s.yearPlans || (s.yearPlans = {}))[y] = { days, manual, frozen: {} };
      }
    } catch (e) { /* optional step: ignore */ }
    last = JSON.stringify(window.DEMO_STATE);
  }
  function note(text) { const n = document.getElementById('savemsg'); if (n) n.textContent = text; }
  function save() {
    if (broken || !window.DEMO_STATE) return;
    /* keep the public website's calendar in step with the Year plan / Trainings list (this used to be an Admin-only step) */
    try { if (window.TDPublic) { window.TDPublic.ensureYearRows(window.DEMO_STATE); window.TDPublic.rebuild(window.DEMO_STATE); } } catch (e) { /* never block saving */ }
    const now = JSON.stringify(window.DEMO_STATE);
    if (now === last) return;
    try {
      localStorage.setItem(KEY, now); last = now;
      if (window.TDSync) window.TDSync.markDirty(); else { window.TDSyncPending = true; note('✔ saved'); }
    }
    catch (e) { note('⚠ not saved'); }
  }
  /* window is last in the bubble path, so the screen's own handlers have already changed the state */
  window.TDSave = save;   // for screens that change the state after an async step (e.g. file import)
  window.addEventListener('change', save);
  window.addEventListener('click', save);
  window.addEventListener('storage', e => { if (e.key === KEY) location.reload(); });   // another tab saved
  /* ---- navigation dock (bottom tab bar + "More" sheet). Icons are inline SVG (stroke) so they follow the theme colour. ---- */
  const ICON = {
    planner: '<rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01"/>',
    year: '<path d="M12 3.5l9 4.8-9 4.8-9-4.8 9-4.8z"/><path d="M3 12.6l9 4.8 9-4.8M3 16.9l9 4.8 9-4.8"/>',
    summary: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M8 16.5v-4M12 16.5V7.5M16 16.5v-6.5"/>',
    trainings: '<path d="M5 5a2 2 0 0 1 2-2h12v15H7a2 2 0 0 0-2 2V5z"/><path d="M5 20a2 2 0 0 0 2 2h12v-4M9 7.5h6"/>',
    holidays: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7"/>',
    rules: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
    wording: '<path d="M5 4.5h9l5 5V19a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 19V4.5z"/><path d="M14 4.5V10h5M8.5 14h7M8.5 17h4.5"/>',
    print: '<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="2.5"/><path d="M7 14h10v6.5H7z"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1.8"/><path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4"/>',
    idregistry: '<rect x="3" y="5" width="18" height="14" rx="3.2"/><circle cx="9" cy="11" r="2"/><path d="M6.3 16c.6-1.5 1.7-2.1 2.7-2.1s2.1.6 2.7 2.1M14.5 10h3.5M14.5 14h2.5"/>',
    'photolog-import': '<rect x="3.5" y="4" width="17" height="16" rx="3.5"/><circle cx="9" cy="10" r="1.7"/><path d="M4 17.5l5-4.5 4 3.5 3-2.5 4.5 3.5"/>',
    backup: '<path d="M12 3l7.5 3v5.5c0 4.6-3.1 8.1-7.5 9.5-4.4-1.4-7.5-4.9-7.5-9.5V6L12 3z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    cloud: '<path d="M7.2 18.5a4.6 4.6 0 0 1-.7-9.14A6.1 6.1 0 0 1 18.2 9.6a4.45 4.45 0 0 1 .4 8.9H7.2z"/>',
    more: '<circle cx="5.5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="18.5" cy="12" r="1.5"/>',
    lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.8"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    home: '<path d="M4 11l8-7 8 7v8.5a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 19.5V11z"/><path d="M10 21v-6h4v6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3l1.7 1.7M17 17l1.7 1.7M18.7 5.3L17 7M7 17l-1.7 1.7"/>',
    moon: '<path d="M20 14.6A8.2 8.2 0 1 1 9.4 4a6.7 6.7 0 0 0 10.6 10.6z"/>',
    auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>'
  };
  const svg = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[k] || '') + '</svg>';
  window.addEventListener('DOMContentLoaded', () => {
    const nav = document.createElement('nav');
    nav.id = 'nav';
    nav.setAttribute('aria-label', 'Main');
    const pages = [['planner', 'Planner', '🗓'], ['year', 'Year', '📅'], ['summary', 'Summary', '📊'], ['trainings', 'Trainings', '📚'], ['holidays', 'Holidays', '🏖'], ['rules', 'Rules', '⚙'], ['wording', 'Wording', '✍'], ['print', 'Print', '🖨'], ['archive', 'Archive', '🗄'], ['idregistry', 'IDs', '🪪'], ['photolog-import', 'Photo Import', '📋'], ['backup', 'Backup', '🛡️']];
    const here = location.pathname.split('/').pop();
    const PRIMARY = ['planner', 'year', 'summary', 'trainings'];
    const link = (p, cls) => `<a href="${p[0]}.html"${here === p[0] + '.html' ? ' class="cur" aria-current="page"' : ''} title="${p[1]}">${svg(p[0])}<span class="l">${p[1]}</span></a>`;
    const moreActive = !PRIMARY.includes(here.replace('.html', ''));
    nav.innerHTML = pages.filter(p => PRIMARY.includes(p[0])).map(link).join('') +
      `<button type="button" class="more${moreActive ? ' cur' : ''}" id="moreBtn" aria-haspopup="dialog" aria-expanded="false" aria-controls="more">${svg('more')}<span class="l">More</span></button><span id="savemsg" role="status"></span>`;
    document.body.appendChild(nav);
    const scrim = document.createElement('div'); scrim.id = 'more-scrim';
    const more = document.createElement('div'); more.id = 'more'; more.setAttribute('role', 'dialog'); more.setAttribute('aria-label', 'More screens');
    const themeLabel = () => ({ auto: 'Auto', light: 'Light', dark: 'Dark' }[(window.TDTheme && TDTheme.get()) || 'auto']);
    const themeIcon = () => ({ auto: 'auto', light: 'sun', dark: 'moon' }[(window.TDTheme && TDTheme.get()) || 'auto']);
    more.innerHTML = '<div class="mg">' + pages.filter(p => !PRIMARY.includes(p[0])).map(p => `<a href="${p[0]}.html"${here === p[0] + '.html' ? ' class="cur"' : ''}>${svg(p[0])}<span>${p[1]}</span></a>`).join('') + '</div>' +
      `<div class="mrow"><button type="button" id="themeBtn">${svg(themeIcon())}<span>Theme: ${themeLabel()}</span></button><button type="button" id="lockBtn">${svg('lock')}<span>Lock</span></button></div>`;
    document.body.appendChild(scrim); document.body.appendChild(more);
    const setMore = open => { more.classList.toggle('open', open); scrim.classList.toggle('open', open); nav.querySelector('#moreBtn').setAttribute('aria-expanded', String(open)); };
    nav.querySelector('#moreBtn').addEventListener('click', () => setMore(!more.classList.contains('open')));
    scrim.addEventListener('click', () => setMore(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') setMore(false); });
    more.querySelector('#themeBtn').addEventListener('click', e => {
      if (!window.TDTheme) return; TDTheme.cycle();
      e.currentTarget.innerHTML = svg(themeIcon()) + '<span>Theme: ' + themeLabel() + '</span>';
    });
    more.querySelector('#lockBtn').addEventListener('click', () => { try { sessionStorage.removeItem('trainingdesk_editor_session_v1'); sessionStorage.removeItem('trainingdesk_cloud_pw_v1'); } catch (_) {} location.href = '../'; });
    /* Balanced page transitions: short entrance and a guarded outgoing transition. */
    document.body.classList.add('page-enter');
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let navigating = false;
    const go = e => {
      const a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduceMotion) return;
      const target = new URL(a.href, location.href);
      if (target.origin !== location.origin || target.pathname === location.pathname || target.search || target.hash) return;
      e.preventDefault();
      if (navigating) return;
      navigating = true;
      document.body.classList.add('page-leave');
      window.setTimeout(() => { location.href = target.href; }, 110);
    };
    nav.addEventListener('click', go); more.addEventListener('click', go);
    if (broken) note('⚠ saved data could not be read, saving is off');
  });
})();
