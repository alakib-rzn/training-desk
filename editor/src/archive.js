/* archive.js — port of ArchiveTools.bas CloseMonth (+ the "move to next month" step). Pure functions, no DOM.
   Browser: window.ArchiveTools ; Node: module.exports.
   state.archive rows : { month, date, day, name, start, end, source, id }   (Archive sheet A..I; start/end = minutes after midnight)
   state.freezeLog    : [{ id, date, start, name, dur }]                     (FreezeLog sheet; used here only to turn frozen MANUAL rows into AUTO)
   Excel rules kept:
   - eligible = Planner rows whose date lies in the HOME month AND source is AUTO or MANUAL (NO SLOT / blank are never archived);
   - a missing permanent ID stops everything; nothing to archive -> nothing changes;
   - rows of that month already in the Archive are REPLACED (not merged), other months stay untouched;
   - capacity 60,000 rows (Archive!6:60005): refuse (no change) when the new rows do not fit;
   - a MANUAL row that is still frozen (FreezeLog has same ID + same date + same start) is stored as AUTO;
   - afterwards the Archive is sorted by date (blank rows last, equal dates keep their order);
   - optional next-month step: clear all pins (date / start / frozen duration), clear the FreezeLog, HOME month + 1.
   Not byte-compared with the live VBA (macros cannot run here); behaviour follows the VBA source line by line. */
(function (root) {
  'use strict';
  const EPOCH = Date.UTC(1899, 11, 30);
  const CAPACITY = 60000;
  const ymd = s => { const d = new Date(EPOCH + Math.floor(s) * 86400000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
  const serial = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000);
  const isNum = v => typeof v === 'number' && isFinite(v);
  const sameMonth = (v, ms) => { if (!isNum(v) || v <= 0) return false; const a = ymd(v), b = ymd(ms); return a.y === b.y && a.m === b.m; };
  const monthStartOf = serialDate => { const t = ymd(serialDate); return serial(t.y, t.m, 1); };
  const addMonths = (ms, n) => { const t = ymd(ms); return serial(t.y, t.m + n, 1); };       // DateAdd("m", n, first-of-month)
  const emptyRow = a => !a || (!isNum(a.date) && !String(a.id || '').trim() && !String(a.name || '').trim());

  function isFrozen(st, id, date, start) {            // ArchiveTools.IsFrozenRow: first log row with this ID decides
    for (const f of st.freezeLog || []) {
      if (String(f.id).toLowerCase() === String(id).toLowerCase()) return isNum(f.date) && isNum(f.start) && isNum(date) && isNum(start) && f.date === date && f.start === start;
    }
    return false;
  }

  /* what Close Month would do — used for the confirmation text. plan = PlannerEngine.computePlan(st) */
  function preview(st, plan) {
    const ms = monthStartOf(st.homeMonth), rows = [];
    for (const r of plan.rows) {
      if (!sameMonth(r.N, ms) || (r.S !== 'AUTO' && r.S !== 'MANUAL')) continue;
      rows.push(r);
    }
    const arch = st.archive || [];
    const existing = arch.filter(a => a && sameMonth(a.date, ms)).length;
    const used = arch.filter(a => !emptyRow(a)).length;
    return { monthStart: ms, eligible: rows, count: rows.length, replacing: existing, free: CAPACITY - (used - existing) };
  }

  /* atomic: on any problem the state is left exactly as it was. opts.next = also run the next-month step. */
  function closeMonth(st, plan, opts) {
    const pv = preview(st, plan);
    if (pv.count === 0) return { ok: false, code: 'NOTHING', message: 'Nothing to archive for ' + label(pv.monthStart) + '.' };
    for (const r of pv.eligible) if (!String(r.id || '').trim()) return { ok: false, code: 'NO_ID', message: 'A training is missing its permanent ID. Please check the Trainings list and try again.' };
    if (pv.count > pv.free) return { ok: false, code: 'FULL', message: 'Archive capacity is insufficient. No existing data was changed. Required rows: ' + pv.count + ' | Available rows: ' + pv.free };
    const ms = pv.monthStart;
    const keep = (st.archive || []).filter(a => a && !emptyRow(a) && !sameMonth(a.date, ms));
    const added = pv.eligible.map(r => {
      let source = r.S;
      if (source === 'MANUAL' && isFrozen(st, r.id, r.N, r.P)) source = 'AUTO';
      const t = ymd(r.N);
      return { month: serial(t.y, t.m, 1), date: r.N, day: t.d, name: r.B, start: r.P, end: r.Q, source, id: String(r.id) };
    });
    const all = keep.concat(added);
    const order = all.map((a, i) => [a, i]).sort((x, y) => (x[0].date - y[0].date) || (x[1] - y[1]));   // stable, like the Excel sort
    st.archive = order.map(x => x[0]);
    const res = { ok: true, archived: added.length, replaced: pv.replacing, monthStart: ms, message: added.length + ' trainings archived for ' + label(ms) + '.' };
    if (opts && opts.next) { nextMonth(st); res.homeMonth = st.homeMonth; }
    return res;
  }

  /* "Clear the MANUAL pins and duration overrides, then move HOME to the next month" */
  function nextMonth(st) {
    st.pins = (st.pins || []).map(() => ({ date: null, startMin: null, frozenDur: null }));
    st.freezeLog = [];
    st.homeMonth = addMonths(monthStartOf(st.homeMonth), 1);
    return st.homeMonth;
  }

  const MN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const label = ms => { const t = ymd(ms); return MN[t.m - 1] + ' ' + t.y; };

  const api = { preview, closeMonth, nextMonth, isFrozen, label, CAPACITY };
  if (typeof module !== 'undefined') module.exports = api; else root.ArchiveTools = api;
})(typeof window !== 'undefined' ? window : globalThis);
