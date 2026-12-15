/* scope.js — which trainings the monthly Planner uses.
   Wraps PlannerEngine.computePlan (the Excel-verified engine.js is NOT changed):
   - st.scope === 'due' (default): only trainings that are DUE in st.homeMonth by their yearly frequency
     (Year plan rows: every N months). Others are shown as "NOT DUE".
   - st.scope === 'all': every Active training (use e.g. for a month where you want to print everything).
   Due rule for a training in month m of year y:
     if the Year plan for y has a manual/frozen cell for it -> due when that cell has a day
     else due when  (m - first % every + 12) % every === 0   (same rule as yearauto.js).
   st.dates === 'calendar' (default 'auto'): dates of due trainings come from the Year plan of that year (your own yearly calendar).
   If the state has no Year list at all, the wrapper falls back to "all" so nothing disappears. */
(function (root) {
  'use strict';
  const PE = root.PlannerEngine || (typeof require !== 'undefined' ? require('./engine.js') : null);
  if (!PE || PE.__scoped) return;
  const orig = PE.computePlan;

  function isDue(r, m0) { return r.every > 0 && (m0 - r.first % r.every + 12) % r.every === 0; }

  /* info about the month in st.homeMonth */
  function dueInfo(st) {
    const t = PE.serialToYMD(st.homeMonth), y = t.y, m0 = t.m - 1;
    const rows = Array.isArray(st.yearRows) ? st.yearRows : [];
    const plan = st.yearPlans && st.yearPlans[y];
    const due = new Set();
    for (const r of rows) {
      const k = r.id + ':' + m0;
      let d;
      if (plan && plan.days && ((plan.manual && plan.manual[k]) || (plan.frozen && plan.frozen[k]))) d = !!(plan.days[r.id] || [])[m0];
      else d = isDue(r, m0);
      if (d) due.add(r.id);
    }
    const inYear = new Set(rows.map(r => r.id));
    return { year: y, month0: m0, hasYearList: rows.length > 0, due, inYear };
  }

  /* st.dates === 'calendar': dates come from the user's own Year plan (the yearly calendar they follow).
     A real pin on the Planner still wins. The time is chosen automatically (first free slot). */
  function withCalendarPins(st, info) {
    const yp = st.yearPlans && st.yearPlans[info.year];
    const res = { st, used: 0, available: !!(yp && yp.days), idx: [] };
    if (st.dates !== 'calendar' || !res.available) return res;
    const dim = new Date(Date.UTC(info.year, info.month0 + 1, 0)).getUTCDate();
    const pins = st.trainings.map((t, i) => {
      const pin = (st.pins && st.pins[i]) || {};
      if (pin.date !== undefined && pin.date !== null && pin.date !== '') return pin;
      const d = t && t.name && t.id ? (yp.days[t.id] || [])[info.month0] : null;
      if (!Number.isInteger(d) || d < 1 || d > dim) return pin;
      res.used++; res.idx.push(i);
      return Object.assign({}, pin, { date: PE.ymdToSerial(info.year, info.month0 + 1, d), startMin: null });
    });
    res.st = Object.assign({}, st, { pins });
    return res;
  }

  /* Any year works automatically: if there is no Year plan for the year of st.homeMonth, build one now
     (same auto rule as the Year page: frequency, max/day, no Fridays/holidays). The user can still edit it by hand. */
  function ensureYearPlan(st) {
    const y = PE.serialToYMD(st.homeMonth).y;
    if (!Array.isArray(st.yearRows) || !st.yearRows.length || (st.yearPlans && st.yearPlans[y])) return;
    const YA = root.YearAuto || (typeof require !== 'undefined' ? require('./yearauto.js') : null); if (!YA) return;
    const iso = s => new Date(Math.round((Math.floor(s) - 25569) * 86400000)).toISOString().slice(0, 10);
    const plan = { days: {}, manual: {}, frozen: {} };
    YA.generate(plan, y, st.yearRows, (st.holidays || []).map(h => iso(h.date)), { maxPerDay: st.maxPerDay });
    (st.yearPlans || (st.yearPlans = {}))[y] = plan;
  }

  function computePlan(st0) {
    ensureYearPlan(st0);
    const info = dueInfo(st0), cal = withCalendarPins(st0, info), st = cal.st;
    const wanted = st.scope === 'all' ? 'all' : 'due';
    const mode = (wanted === 'due' && !info.hasYearList) ? 'all' : wanted;
    if (mode === 'all') {
      const plan = orig(st);
      plan.scope = { mode, wanted, fallback: wanted === 'due', due: info.due.size, notDue: 0, missingFromYear: 0, info, calendar: { on: st0.dates === 'calendar', available: cal.available, used: cal.used } };
      cal.idx.forEach(i => { if (plan.rows[i]) plan.rows[i].cal = true; });
      return plan;
    }
    let notDue = 0, missing = 0;
    const trainings = st.trainings.map(t => {
      if (t && t.name && t.active !== 'No' && !info.due.has(t.id)) {
        notDue++; if (!info.inYear.has(t.id)) missing++;
        return Object.assign({}, t, { active: 'No', _notDue: true });
      }
      return t;
    });
    const plan = orig(Object.assign({}, st, { trainings }));
    plan.rows.forEach((r, i) => { if (trainings[i] && trainings[i]._notDue) { r.S = 'NOT DUE'; r.V = ''; } });
    plan.scope = { mode, wanted, fallback: false, due: info.due.size, notDue, missingFromYear: missing, info, calendar: { on: st0.dates === 'calendar', available: cal.available, used: cal.used } };
    cal.idx.forEach(i => { if (plan.rows[i] && plan.rows[i].S !== 'NOT DUE') plan.rows[i].cal = true; });
    return plan;
  }

  PE.computePlan = computePlan; PE.rawComputePlan = orig; PE.dueInfo = dueInfo; PE.ensureYearPlan = ensureYearPlan; PE.isDue = isDue; PE.__scoped = true;
})(typeof window !== 'undefined' ? window : globalThis);
