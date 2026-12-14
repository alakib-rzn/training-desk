/* printdata.js — builds NoticeCalc.computePrint input from the shared state + the planner result. */
(function (root) {
  'use strict';
  const s = v => (v == null ? '' : String(v));
  const n = (v, div) => (v === '' || v == null ? null : v / (div || 1));
  function build(st, plan, idx, fallbackHome) {
    const r = plan.rows[idx], t = st.trainings[idx], home = {}, tr = {};
    for (let i = 9; i <= 17; i++) { const k = 'B' + i; home[k] = (st.homeText && st.homeText[k] != null) ? st.homeText[k] : s((fallbackHome || {})[k]); }
    for (const k of 'CDFGHIKL') tr[k] = s(k === 'C' ? r.C : t[k]);
    return { name: s(r.B), plIndex: idx + 1, home, tr,
      pl: { C: r.C, D: n(r.D), N: n(r.N), P: n(r.P, 1440), Q: n(r.Q, 1440), S: r.S, T: n(r.T), V: r.V } };
  }
  const api = { build };
  if (typeof module !== 'undefined') module.exports = api; else root.PrintData = api;
})(typeof window !== 'undefined' ? window : globalThis);
