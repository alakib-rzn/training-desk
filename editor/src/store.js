/* store.js — shared state, auto-save on this device (localStorage) and the nav bar. Load right after demo_state.js. */
(function () {
  'use strict';
  const KEY = 'trainingdesk_state_v1';
  let last = null, broken = false;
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
    last = JSON.stringify(window.DEMO_STATE);
  }
  function note(text) { const n = document.getElementById('savemsg'); if (n) n.textContent = text; }
  function save() {
    if (broken || !window.DEMO_STATE) return;
    const now = JSON.stringify(window.DEMO_STATE);
    if (now === last) return;
    try { localStorage.setItem(KEY, now); last = now; note('✔ saved'); }
    catch (e) { note('⚠ save হয়নি'); }
  }
  /* window is last in the bubble path, so the screen's own handlers have already changed the state */
  window.addEventListener('change', save);
  window.addEventListener('click', save);
  window.addEventListener('storage', e => { if (e.key === KEY) location.reload(); });   // another tab saved
  window.addEventListener('DOMContentLoaded', () => {
    const nav = document.createElement('nav');
    nav.id = 'nav';
    const pages = [['planner', 'Planner', '🗓'], ['year', 'Year', '📅'], ['summary', 'Summary', '📊'], ['trainings', 'Trainings', '📚'], ['holidays', 'Holidays', '🏖'], ['rules', 'Rules', '⚙'], ['print', 'Print', '🖨'], ['archive', 'Archive', '🗄'], ['idregistry', 'IDs', '🪪'], ['photolog-import', 'Photo Import', '📋'], ['backup', 'Backup', '🛡️'], ['cloud', 'Cloud Sync', '☁️']];
    const here = location.pathname.split('/').pop();
    nav.innerHTML = '<style>#nav{display:flex;flex-wrap:wrap;gap:10px;padding:8px 12px;font:14px sans-serif}#nav a{color:#2E74B5}@media print{#nav{display:none}}</style>' +
      pages.map(p => `<a href="${p[0]}.html"${here === p[0] + '.html' ? ' class="cur" aria-current="page"' : ''} title="${p[1]}"><span class="i">${p[2]}</span><span class="l">${p[1]}</span></a>`).join('') + '<span id="savemsg"></span>';
    document.body.prepend(nav);
    /* Balanced page transitions: short entrance and a guarded outgoing transition. */
    document.body.classList.add('page-enter');
    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let navigating = false;
    nav.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduceMotion) return;
      const target = new URL(a.href, location.href);
      if (target.origin !== location.origin || target.pathname === location.pathname || target.search || target.hash) return;
      e.preventDefault();
      if (navigating) return;
      navigating = true;
      document.body.classList.add('page-leave');
      window.setTimeout(() => { location.href = target.href; }, 110);
    });
    if (broken) note('⚠ saved data পড়া যায়নি, save বন্ধ');
  });
})();
