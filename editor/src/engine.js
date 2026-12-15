/* engine.js — exact port of the Excel V7 planning chain:
   Calendar (off days, notice date) -> ManualCalc (auto-time of MANUAL pins) -> Engine (month slot grid)
   -> AutoAssign (rank-ordered slot picking with repeat-check) -> Planner (final date/time/source/notice/conflict text) + HOME counters.
   Pure functions, no DOM. Browser: window.PlannerEngine ; Node: module.exports.
   Source of truth: spec/STAGE2_ALGORITHM.md + spec/formulas_stage2.txt. Verified later by tests/test_planner.js.
   Dates are Excel serial integers (46023 = 2026-01-01). Times are minutes after midnight. */
(function (root) {
  'use strict';
  const mod = (a, b) => ((a % b) + b) % b;
  const p2 = n => (n < 10 ? '0' : '') + n;
  const xround = x => (x < 0 ? -Math.round(-x) : Math.round(x));          // Excel ROUND half away from zero
  const EPOCH = Date.UTC(1899, 11, 30);
  const serialToYMD = s => { const d = new Date(EPOCH + Math.floor(s) * 86400000); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
  const ymdToSerial = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000);   // handles month/day overflow like DATE()
  const weekday = s => mod(Math.floor(s) - 1, 7) + 1;                      // Excel WEEKDAY(): Sunday=1 ... Friday=6
  const DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayName = s => DAYS_EN[weekday(s) - 1];                            // TEXT(x,"dddd") (English; Excel follows PC locale)
  const ddmm = s => { const t = serialToYMD(s); return p2(t.d) + '/' + p2(t.m); };
  const ddmmyyyy = s => { const t = serialToYMD(s); return p2(t.d) + '/' + p2(t.m) + '/' + t.y; };
  const hhmm = min => p2(Math.floor(min / 60) % 24) + ':' + p2(Math.round(min) % 60);   // TEXT(min/1440,"hh:mm") for whole minutes
  const edateMonths = (monthStart, back) => { const t = serialToYMD(monthStart); return ymdToSerial(t.y, t.m - back, 1); };
  const blank = v => v === null || v === undefined || v === '';

  const CAL_START = 46023, CAL_LEN = 3652;          // Calendar sheet: 2026-01-01 + 3652 rows (10 years)

  /* ---------- Calendar ---------- */
  function makeCalendar(holidays) {
    const hol = new Map();                           // first match wins (Excel MATCH exact)
    for (const h of holidays || []) if (h && !blank(h.date) && !hol.has(Math.floor(h.date))) hol.set(Math.floor(h.date), h.name == null ? '' : String(h.name));
    const isOff = d => weekday(d) === 6 || hol.has(Math.floor(d));
    const reason = d => weekday(d) === 6 ? 'Friday — weekly off' : (hol.has(Math.floor(d)) ? hol.get(Math.floor(d)) : '');
    const notice = d => { let y = Math.floor(d); while (y > CAL_START && isOff(y - 1)) y--; return y - 1; };   // previous working day
    const inRange = d => d >= CAL_START && d < CAL_START + CAL_LEN;
    return { isOff, reason, notice, inRange };
  }

  /* ---------- main ----------
     state = {
       homeMonth,                         // HOME!B5 (any date serial in the month)
       maxPerDay, shift, windowMonths,    // HOME!B6, B7, B8
       rules: { slots:[{start:min|null, minutes:min|null} x up to 20], dayEnd, breakStart, breakEnd },   // Rules F/E, L6, L7, L8 (minutes)
       holidays:[{date,name}],
       trainings:[{id,name,active,duration}],   // Trainings rows 5.. (position = Planner row). blank name = empty row. active blank => Yes
       pins:[{date|null, startMin|null, frozenDur|null}],   // Planner G / H(minutes) / AE, same positions as trainings
       archive:[{month,date,day,id}]            // Archive rows 6.. in sheet order (month/day derived from date if missing)
     } */
  function computePlan(st) {
    const maxPerDay = Number(st.maxPerDay), shift = Number(st.shift) || 0, winM = Number(st.windowMonths) || 0;
    const cal = makeCalendar(st.holidays);
    const slots = (st.rules.slots || []).slice(0, 20);
    while (slots.length < 20) slots.push({ start: null, minutes: null });
    const slotStart = slots.map(s => (blank(s.start) ? null : s.start));
    const slotMin = slots.map(s => (blank(s.minutes) ? null : s.minutes));
    const S = slotStart.filter(v => v !== null).length;                                // Rules!I4 = COUNT(F5:F24)
    const dayEnd = Math.round(st.rules.dayEnd), bS = Math.round(st.rules.breakStart), bE = Math.round(st.rules.breakEnd);
    const NROW = st.trainings.length;

    /* ----- Planner part 1: name / active / duration / rank ----- */
    const rows = [];
    for (let i = 0; i < NROW; i++) {
      const t = st.trainings[i] || {}, pin = (st.pins && st.pins[i]) || {};
      const has = !blank(t.name);
      const r = { idx: i, A: has ? i + 1 : '', B: has ? t.name : '', id: has ? (t.id == null ? '' : t.id) : '' };
      r.C = has ? (blank(t.active) ? 'Yes' : t.active) : '';
      r.D = has ? (!blank(pin.frozenDur) ? pin.frozenDur : (blank(t.duration) ? 60 : t.duration)) : '';
      r.G = blank(pin.date) ? '' : pin.date;
      r.H = blank(pin.startMin) ? '' : pin.startMin;
      rows.push(r);
    }
    let run = 0;
    for (const r of rows) { if (r.B === '' || r.C !== 'Yes' || r.G !== '') r.E = ''; else { run++; r.E = run; } }
    const maxE = Math.max(0, ...rows.map(r => (r.E === '' ? 0 : r.E)));
    for (const r of rows) r.F = r.E === '' ? '' : mod(r.E - 1 + shift, maxE) + 1;

    /* ----- ManualCalc ----- */
    const mc = rows.map(r => {
      const B = (r.G !== '' && r.C === 'Yes') ? r.G : '';
      const C = r.D;
      const D = (B !== '' && r.H !== '') ? xround(r.H) : '';
      return { B, C, D, E: D === '' ? '' : D + C, Z: '', AA: '' };
    });
    for (let i = 0; i < mc.length; i++) {
      const m = mc[i];
      if (m.B === '') { m.Z = ''; m.AA = ''; continue; }
      if (m.D !== '') { m.Z = m.D; m.AA = m.Z + m.C; continue; }
      let found = '';
      for (let k = 0; k < 20 && found === ''; k++) {
        const s = slotStart[k]; if (s === null) continue;
        const e = s + m.C;
        if (!(e <= dayEnd)) continue;
        if (s < bE && e > bS) continue;
        let clash = false;
        for (let j = 0; j < mc.length && !clash; j++) {                         // OTHER rows' explicit intervals (any row)
          const o = mc[j]; if (o.B === m.B && o.D !== '' && o.D < e && o.E > s) clash = true;
        }
        for (let j = 0; j < i && !clash; j++) {                                  // earlier rows' resolved intervals
          const o = mc[j]; if (o.B === m.B && o.Z !== '' && o.Z < e && o.AA > s) clash = true;
        }
        if (!clash) found = s;
      }
      m.Z = found; m.AA = found === '' ? '' : found + m.C;
    }
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      r.I = (r.G === '' || r.C !== 'Yes') ? '' : (mc[i].Z === '' ? '' : mc[i].Z);
      r.J = r.I === '' ? '' : r.I + r.D;
    }

    /* ----- Engine (month grid) ----- */
    const ms = serialToYMD(st.homeMonth);
    const daysInMonth = serialToYMD(ymdToSerial(ms.y, ms.m + 1, 0)).d;
    const workDates = [];
    for (let d = 1; d <= daysInMonth; d++) { const s = ymdToSerial(ms.y, ms.m, d); if (!cal.isOff(s)) workDates.push(s); }
    const W = workDates.length;
    const manualOn = new Map();                                                  // active manual rows per date
    for (const r of rows) if (r.G !== '' && r.C === 'Yes') manualOn.set(r.G, (manualOn.get(r.G) || 0) + 1);
    const cells = [];
    const validOn = new Map();                                                   // earlier VALID cells per date
    for (let n = 1; n <= 620; n++) {
      const c = { n, K: '', L: '', M: '', N: '', O: '', P: 0, S: '' };
      if (W !== 0) {
        const pass = Math.floor((n - 1) / W) + 1, dayNo = mod(n - 1, W) + 1;
        c.K = (S === 0 || pass > S) ? '' : mod(pass - 1 + dayNo - 1, S) + 1;
        if (c.K !== '') {
          c.L = workDates[dayNo - 1]; c.M = slotStart[c.K - 1]; c.N = c.M + slotMin[c.K - 1];
          let free = 1;
          for (const r of rows) if (r.G === c.L && r.C === 'Yes' && r.I !== '' && r.I < c.N && r.J > c.M) { free = 0; break; }
          c.O = free;
          let ok = c.O === 1;
          const list = validOn.get(c.L) || [];
          if (ok) for (const v of list) if (v.M < c.N && v.N > c.M) { ok = false; break; }
          if (ok && (manualOn.get(c.L) || 0) + list.length + 1 > maxPerDay) ok = false;
          c.P = ok ? 1 : 0;
          if (ok) { list.push(c); validOn.set(c.L, list); }
          c.S = serialToYMD(c.L).d;
        }
      }
      cells.push(c);
    }

    /* ----- AutoAssign ----- */
    const monthStart = ymdToSerial(ms.y, ms.m, 1);
    const winFrom = edateMonths(monthStart, Math.max(0, Math.trunc(winM)));
    const arch = (st.archive || []).map(a => {
      if (!a || blank(a.date)) return null;
      const t = serialToYMD(a.date);
      return { month: blank(a.month) ? ymdToSerial(t.y, t.m, 1) : a.month, day: blank(a.day) ? t.d : a.day, id: blank(a.id) ? '' : String(a.id) };
    });
    let lastPos = 0; for (let i = 0; i < arch.length; i++) if (arch[i]) lastPos = i + 1;     // ArchLast-5
    const winN = 500 * Math.max(1, Math.trunc(winM));
    const aFrom = Math.max(1, lastPos - winN + 1), aTo = Math.max(1, lastPos);
    const recent = [];
    for (let p = aFrom; p <= aTo; p++) if (arch[p - 1]) recent.push(arch[p - 1]);
    const sameId = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
    const dayCounts = id => {                                                   // AutoAssign J..AN (days 1..31)
      const cnt = new Array(32).fill(0);
      for (const a of recent) if (sameId(a.id, id) && a.month >= winFrom && a.month < monthStart && a.day >= 1 && a.day <= 31) cnt[a.day]++;
      return cnt;
    };
    const usedN = new Set();
    const aa = [];                                                              // index rank-1
    for (let r = 1; r <= 500; r++) {
      const pr = rows.findIndex(x => x.F === r);
      const a = { rank: r, B: pr < 0 ? '' : pr, D: '', E: '', F: '', G: '', H: '' };
      if (pr >= 0) {
        a.AO = rows[pr].id; const cnt = dayCounts(a.AO);
        let pick = cells.find(c => c.P === 1 && !usedN.has(c.n) && cnt[c.S] === 0);
        if (!pick) pick = cells.find(c => c.P === 1 && !usedN.has(c.n));
        if (pick) { a.D = pick.n; a.E = pick.L; a.F = pick.M; a.G = pick.N; a.H = cnt[pick.S] > 0 ? 1 : 0; usedN.add(pick.n); }
        else a.D = 'NO SLOT';
      }
      aa.push(a);
    }

    /* ----- Planner part 2 ----- */
    for (const r of rows) {
      r.K = r.F === '' ? '' : (typeof aa[r.F - 1].D === 'number' ? aa[r.F - 1].E : 'NO SLOT');
      r.L = (r.F === '' || r.K === 'NO SLOT') ? '' : aa[r.F - 1].F;               // minutes (Excel keeps /1440 fractions; we keep minutes)
      r.M = (r.F === '' || r.K === 'NO SLOT') ? '' : aa[r.F - 1].G;
      r.N = (r.B === '' || r.C !== 'Yes') ? '' : (r.G !== '' ? r.G : (r.K === 'NO SLOT' ? '' : r.K));
      r.O = r.N === '' ? '' : dayName(r.N);
      r.P = r.N === '' ? '' : (r.G !== '' ? (r.I === '' ? '' : r.I) : r.L);          // minutes
      r.Q = r.N === '' ? '' : (r.G !== '' ? (r.J === '' ? '' : r.J) : r.M);
      r.R = (r.P === '' || r.Q === '') ? '' : hhmm(r.P) + ' - ' + hhmm(r.Q);
      r.S = (r.B === '' || r.C !== 'Yes') ? (r.B === '' ? '' : 'INACTIVE') : (r.G !== '' ? 'MANUAL' : (r.K === 'NO SLOT' ? 'NO SLOT' : 'AUTO'));
      r.T = r.N === '' ? '' : cal.notice(r.N);
      r.U = r.T === '' ? '' : dayName(r.T);
      r.W = r.P === '' ? '' : xround(r.P);
      r.X = r.Q === '' ? '' : xround(r.Q);
    }
    for (const r of rows) {
      r.Y = '';
      if (r.N === '' || r.W === '') continue;
      for (const o of rows) if (o !== r && o.N === r.N && o.W !== '' && o.X !== '' && o.W < r.X && o.X > r.W) { r.Y = o.idx; break; }
    }
    const nCount = new Map(); for (const r of rows) if (r.N !== '') nCount.set(r.N, (nCount.get(r.N) || 0) + 1);
    for (const r of rows) {
      let v = '';
      if (!(r.B === '' || r.C !== 'Yes')) {
        if (r.N === '') v = r.S === 'NO SLOT' ? 'NO SLOT: no free slot this month — raise Max/day, add slots or deactivate a training' : '';
        else if (cal.isOff(r.N)) v = 'OFF DAY: ' + ddmm(r.N) + ' is ' + cal.reason(r.N) + ' — move to a working day';
        else if (r.P === '') v = 'NO FREE TIME on ' + ddmmyyyy(r.N) + ' — pick another date or type a start time';
        else if (r.Y !== '') { const o = rows[r.Y]; v = 'TIME CLASH with #' + o.A + ' ' + o.B + ' (' + o.R + ') on ' + ddmm(r.N) + ' — this one is ' + r.R; }
        else if (nCount.get(r.N) > maxPerDay) v = 'OVER MAX/DAY: ' + nCount.get(r.N) + ' trainings on ' + ddmm(r.N) + ' (max ' + maxPerDay + ')';
        else {
          const dom = serialToYMD(r.N).d;
          let rep = 0; const repW = [];
          const MN = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
          for (const a of recent) if (sameId(a.id, r.id) && a.day === dom && a.month >= winFrom && a.month < monthStart) { rep++; const t = serialToYMD(a.month); const w = dom + ' ' + MN[t.m - 1] + ' ' + t.y; if (!repW.includes(w)) repW.push(w); }
          if (rep > 0) v = 'WARN: repeat — same date as in last ' + st.windowMonths + ' months (Archive: ' + repW.join(', ') + ')';
          else v = r.S === 'MANUAL' ? (r.H === '' ? 'OK (manual · time auto-set)' : 'OK (manual)') : 'OK';
        }
      }
      r.V = v; r.Z = (v !== '' && v.slice(0, 2) !== 'OK') ? 1 : 0;
    }

    /* ----- HOME counters ----- */
    const active = rows.filter(r => r.C === 'Yes').length;
    const home = {
      active, workingDays: W, capacity: W * maxPerDay,
      fits: active <= W * maxPerDay ? 'YES' : 'NO — ' + (active - W * maxPerDay) + ' too many; raise max/day or deactivate',
      auto: rows.filter(r => r.S === 'AUTO').length, manual: rows.filter(r => r.S === 'MANUAL').length,
      noSlot: rows.filter(r => r.S === 'NO SLOT').length, conflicts: rows.reduce((a, r) => a + r.Z, 0)
    };
    return { rows, cells, autoAssign: aa, manualCalc: mc, workDates, slotsUsed: S, home, windowFrom: winFrom, monthStart };
  }

  const api = { computePlan, makeCalendar, serialToYMD, ymdToSerial, weekday, dayName, ddmm, ddmmyyyy, hhmm, CAL_START, CAL_LEN };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PlannerEngine = api;
})(typeof window !== 'undefined' ? window : this);
