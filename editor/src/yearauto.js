/* yearauto.js — automatic yearly dates with manual changes and freeze. A new app rule (not from Excel). */
(function (root) {
  'use strict';
  const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const isOff = (y, m, d, off) => { const x = new Date(Date.UTC(y, m, d)); return x.getUTCDay() === 5 || off.has(x.toISOString().slice(0, 10)); };
  const key = (id, m) => id + ':' + m;
  /* plan = {days:{id:[12]}, manual:{key:1}, frozen:{key:1}} ; manual and frozen cells are kept */
  function generate(plan, year, rows, holidays, opt) {
    const max = (opt && opt.maxPerDay) || 2, keepFree = opt && opt.freePerMonth != null ? opt.freePerMonth : 5;
    const off = new Set(holidays), unplaced = [];
    for (let m = 0; m < 12; m++) {
      const work = [];
      for (let d = 1; d <= dim(year, m); d++) if (!isOff(year, m, d, off)) work.push(d);
      const due = rows.filter(r => r.every > 0 && (m - r.first % r.every + 12) % r.every === 0);
      const load = {}, todo = [];
      for (const r of rows) {
        const a = plan.days[r.id] || (plan.days[r.id] = Array(12).fill(null)), k = key(r.id, m);
        if (plan.manual[k] || plan.frozen[k]) { if (a[m]) load[a[m]] = (load[a[m]] || 0) + 1; }
        else { a[m] = null; if (due.includes(r)) todo.push(r); }
      }
      /* reserve evenly spaced free days, only as many as capacity allows */
      const need = Math.ceil(due.length / max), nFree = Math.max(0, Math.min(keepFree, work.length - need));
      const free = new Set(Array.from({ length: nFree }, (_, i) => work[Math.floor((i + 0.5) * work.length / nFree)]));
      const open = work.filter(d => !free.has(d));
      const shift = todo.length ? (m * 7) % todo.length : 0;   // vary the order month by month
      const order = todo.slice(shift).concat(todo.slice(0, shift));
      order.forEach((r, i) => {
        const start = Math.floor(i * open.length / order.length);
        let best = null;
        for (let j = 0; j < open.length; j++) {
          const d = open[(start + j) % open.length];
          if ((load[d] || 0) < max && (best === null || (load[d] || 0) < (load[best] || 0))) best = d;
        }
        if (best === null) unplaced.push({ name: r.name, month: m });
        else { plan.days[r.id][m] = best; load[best] = (load[best] || 0) + 1; }
      });
    }
    return unplaced;
  }
  /* returns false when the cell is frozen or the day is invalid; blank day = none this month */
  function setDay(plan, year, id, m, day) {
    const k = key(id, m);
    if (plan.frozen[k] || (day !== null && !(Number.isInteger(day) && day >= 1 && day <= dim(year, m)))) return false;
    (plan.days[id] || (plan.days[id] = Array(12).fill(null)))[m] = day;
    plan.manual[k] = 1;
    return true;
  }
  /* months: list of month numbers; on = freeze or unfreeze */
  function freeze(plan, ids, months, on) {
    for (const id of ids) for (const m of months) { if (on) plan.frozen[key(id, m)] = 1; else delete plan.frozen[key(id, m)]; }
  }
  const api = { generate, setDay, freeze, isOff, key };
  if (typeof module !== 'undefined') module.exports = api; else root.YearAuto = api;
})(typeof window !== 'undefined' ? window : globalThis);
