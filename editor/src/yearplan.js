/* yearplan.js — yearly Summary data: from the month grid (day numbers) to the date-wise list and free days. */
(function (root) {
  'use strict';
  const iso = d => d.toISOString().slice(0, 10);
  /* rows = [{sl, name, days:[12 x day|null]}] ; holidays = ['YYYY-MM-DD'] */
  function datewise(year, rows) {
    const out = [];
    for (const r of rows) r.days.forEach((d, m) => { if (d) out.push({ date: iso(new Date(Date.UTC(year, m, d))), sl: r.sl, name: r.name }); });
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.sl - b.sl);
  }
  function freeDays(year, rows, holidays) {
    const used = new Set(datewise(year, rows).map(x => x.date)), off = new Set(holidays), out = [];
    for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year; d.setUTCDate(d.getUTCDate() + 1))
      if (d.getUTCDay() !== 5 && !off.has(iso(d)) && !used.has(iso(d))) out.push(iso(d));
    return out;
  }
  const api = { datewise, freeDays };
  if (typeof module !== 'undefined') module.exports = api; else root.YearPlan = api;
})(typeof window !== 'undefined' ? window : globalThis);
