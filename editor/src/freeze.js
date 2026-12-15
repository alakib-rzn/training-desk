/* freeze.js — port of ArchiveTools.bas FreezeMonth / UnfreezeMonth (+ FreezeLog). Pure functions, no DOM.
   Browser: window.FreezeTools ; Node: module.exports.
   state.freezeLog : [{ id, date, start, name, dur }]   (FreezeLog sheet A..E; dur = duration override in minutes or null)
   state.pins[i]   : { date, startMin, frozenDur }       (Planner G / H / AE, same row position as state.trainings[i])
   FREEZE  : every Planner row with source AUTO + numeric date + numeric start + permanent ID (and not yet in the log)
             -> log row (ID, date, start, name, duration override), pin date + start, and if the scheduled duration
             (end - start) differs from the Trainings duration, the actual duration is stored as frozenDur so the printed END time stays.
   UNFREEZE: for each log row: find the Planner row by ID.
             state 1 = pins still exactly as frozen  -> pins cleared, then up to 25 passes with the engine;
                       a row returns to AUTO only if AUTO gives the same date + start, otherwise it is pinned again (state 2);
             state 3 = pins edited by the user after freezing -> stay as the user set them, log record dropped;
             state 4 = no matching Planner row / non-numeric log values -> log record kept (orphan, for recovery).
             New log = state 2 + state 4 records, in log order.
   Not run against the live VBA (macros cannot run here); follows the VBA source line by line. */
(function (root) {
  'use strict';
  const isNum = v => typeof v === 'number' && isFinite(v);
  const EPS = 0.000001;
  const lc = s => String(s == null ? '' : s).trim().toLowerCase();
  const getPE = () => root.PlannerEngine || (typeof require !== 'undefined' ? require('./engine.js') : null);

  function ensurePins(st) {
    st.pins = st.pins || [];
    while (st.pins.length < st.trainings.length) st.pins.push({ date: null, startMin: null, frozenDur: null });
    for (let i = 0; i < st.pins.length; i++) if (!st.pins[i]) st.pins[i] = { date: null, startMin: null, frozenDur: null };
  }
  const inLog = (st, id) => (st.freezeLog || []).some(f => lc(f.id) === lc(id) && lc(id) !== '');
  const logCount = st => (st.freezeLog || []).filter(f => String(f.id || '').trim() !== '').length;

  /* rows FreezeMonth would freeze (VBA: source AUTO, numeric date + start, ID present) */
  function eligible(plan) {
    const out = [];
    plan.rows.forEach((r, i) => { if (r.S === 'AUTO' && isNum(r.N) && isNum(r.P) && String(r.id || '').trim() !== '') out.push(i); });
    return out;
  }
  const preview = (st, plan) => ({ count: eligible(plan).length, logged: logCount(st) });

  function freezeMonth(st, plan) {
    const idx = eligible(plan);
    if (!idx.length) return { ok: false, code: 'NOTHING', message: 'There are no AUTO trainings to freeze.' };
    ensurePins(st); st.freezeLog = st.freezeLog || [];
    const longList = []; let frozen = 0;
    for (const i of idx) {
      const r = plan.rows[i], id = String(r.id);
      if (inLog(st, id)) continue;                                   // already frozen: untouched
      let actual = 0, base = 0;
      if (isNum(r.W) && isNum(r.X)) actual = Math.round(r.X - r.W);
      const tr = st.trainings[i]; if (tr && isNum(tr.duration)) base = tr.duration;
      let dur = null;
      if (actual > 0 && base > 0 && Math.abs(actual - base) > 0.5) { dur = actual; longList.push(r.B); }
      st.freezeLog.push({ id, date: r.N, start: r.P, name: r.B, dur });
      st.pins[i] = { date: r.N, startMin: r.P, frozenDur: dur };
      frozen++;
    }
    const after = getPE().computePlan(st);
    return { ok: true, n: idx.length, frozen, differentDuration: longList, conflicts: after.home.conflicts, message: idx.length + ' trainings frozen.' };
  }

  function unfreezeMonth(st) {
    const log = (st.freezeLog || []).map(f => Object.assign({}, f));
    if (!log.length || logCount(st) === 0) return { ok: false, code: 'NOTHING', message: 'Nothing is frozen.' };
    const PE = getPE(); ensurePins(st);
    const plan0 = PE.computePlan(st), n = log.length;
    const rowOf = new Array(n).fill(-1), state = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      if (String(log[i].id || '').trim() === '') continue;
      rowOf[i] = plan0.rows.findIndex(r => lc(r.id) === lc(log[i].id));
      if (rowOf[i] >= 0) {
        if (isNum(log[i].date) && isNum(log[i].start)) {
          const p = st.pins[rowOf[i]];
          state[i] = (p && isNum(p.date) && isNum(p.startMin) && Math.abs(p.date - log[i].date) < EPS && Math.abs(p.startMin - log[i].start) < EPS) ? 1 : 3;
        } else state[i] = 4;
      } else state[i] = 4;
    }
    for (let i = 0; i < n; i++) if (state[i] === 1) st.pins[rowOf[i]] = { date: null, startMin: null, frozenDur: null };
    for (let pass = 1; pass <= 25; pass++) {
      const plan = PE.computePlan(st); let changed = false;
      for (let i = 0; i < n; i++) {
        if (state[i] !== 1) continue;
        const r = plan.rows[rowOf[i]];
        const back = isNum(r.N) && isNum(r.P) && r.S === 'AUTO' && Math.abs(r.N - log[i].date) <= EPS && Math.abs(r.P - log[i].start) <= EPS;
        if (!back) {
          st.pins[rowOf[i]] = { date: log[i].date, startMin: log[i].start, frozenDur: (log[i].dur === null || log[i].dur === undefined || log[i].dur === '') ? null : log[i].dur };
          state[i] = 2; changed = true;
        }
      }
      if (!changed) break;
    }
    const kept = [], newLog = []; let nBack = 0, nStay = 0, nEdited = 0, nOrphan = 0;
    for (let i = 0; i < n; i++) {
      if (state[i] === 1) nBack++;
      else if (state[i] === 2) { nStay++; kept.push(log[i].name); newLog.push(log[i]); }
      else if (state[i] === 3) nEdited++;
      else if (state[i] === 4) { nOrphan++; newLog.push(log[i]); }
    }
    st.freezeLog = newLog;
    const after = PE.computePlan(st);
    return { ok: true, back: nBack, stay: nStay, stayNames: kept, edited: nEdited, orphans: nOrphan, conflicts: after.home.conflicts };
  }

  const api = { preview, freezeMonth, unfreezeMonth, logCount };
  if (typeof module !== 'undefined') module.exports = api; else root.FreezeTools = api;
})(typeof window !== 'undefined' ? window : globalThis);
