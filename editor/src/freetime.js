/* freetime.js — port of Excel V7 FreeTime (day finder), Summary card and Conflict centre.
   Pure functions. Browser: window.FreeTimeCalc ; Node: module.exports.
   Needs the result of PlannerEngine.computePlan(state) and the same state (rules.dayStart/dayEnd/breakStart/breakEnd/grid,
   trainings[].D/F/G/H/I = Bangla subject/trainer/venue/participants/topic, homeText.B9..B12 defaults + B20 month text).
   Verified by tests/test_freetime.js against spec/expected_freetime.json (real Excel formulas via LibreOffice). */
(function (root) {
  'use strict';
  const PE = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.PlannerEngine;
  const WD_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
  const DOT = '   •   ';
  const ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const blank = v => v === null || v === undefined || v === '';
  const p2 = n => (n < 10 ? '0' : '') + n;
  const abbr = s => ABBR[PE.weekday(s) - 1];
  const ddmmyyyy = PE.ddmmyyyy, ddmm = PE.ddmm, hhmm = PE.hhmm;

  /* Planner G3 input; blank => date of the LAST row that has a MANUAL date (FreeTime!B2) */
  function finderDate(plan, g3) {
    if (!blank(g3)) return g3;
    let last = ''; for (const r of plan.rows) if (r.G !== '') last = r.G;
    return last;
  }

  /* one free-time block (FreeTime A:G / N:T). date '' => "no date" */
  function freeDay(plan, st, date) {
    const cal = PE.makeCalendar(st.holidays), R = st.rules, g = Number(R.grid), maxPerDay = st.maxPerDay;
    const out = { date, off: '', reason: '', booked: '', freeMin: '', windows: [], windowsJoined: '', bookedList: [], bookedJoined: '', message: '' };
    if (!blank(date)) { out.off = cal.inRange(date) ? (cal.isOff(date) ? 1 : 0) : '?'; out.reason = out.off === 1 ? cal.reason(date) : ''; }
    const C = [], B = [];
    for (let i = 1; i <= 64; i++) {
      const t = R.dayStart + (i - 1) * g; B.push(t);
      let c = 0;
      if (!(blank(date) || out.off === 1 || out.off === '?')) {
        c = (t + g <= R.dayEnd && !(t < R.breakEnd && t + g > R.breakStart) &&
          !plan.rows.some(r => r.N === date && r.W !== '' && r.X !== '' && r.W < t + g && r.X > t)) ? 1 : 0;
      }
      C.push(c);
    }
    const E = [], G = []; let ce = 0, cg = 0;
    for (let i = 0; i < 64; i++) {
      const prev = i ? C[i - 1] : undefined;                       // C21 is a header text => <>1
      if (C[i] === 1 && prev !== 1) ce++;
      if (C[i] !== 1 && prev === 1) cg++;
      E.push(ce); G.push(cg);
    }
    if (!blank(date)) {
      out.booked = plan.rows.filter(r => r.N === date).length;
      out.freeMin = C.reduce((a, b) => a + b, 0) * g;
    }
    for (let k = 1; k <= 6; k++) {
      const a = E.indexOf(k), b = G.indexOf(k);
      out.windows.push(a >= 0 && b >= 0 ? hhmm(B[a]) + '–' + hhmm(B[b]) : '');
    }
    out.windowsJoined = out.windows[0] + out.windows.slice(1).map(w => (w !== '' ? DOT + w : '')).join('');
    if (!blank(date)) {                                              // booked list sorted by start minute then sheet row
      const bl = plan.rows.filter(r => r.N === date && r.W !== '').sort((x, y) => (x.W - y.W) || (x.idx - y.idx)).slice(0, 4);
      out.bookedList = bl.map(r => hhmm(r.P) + '–' + hhmm(r.Q) + ' ' + r.B);
    }
    const bj = out.bookedList; out.bookedJoined = bj.length ? bj[0] + bj.slice(1).map(x => DOT + x).join('') : '';
    if (blank(date)) out.message = 'Type a date in the yellow cell to see free time';
    else if (out.off === '?') out.message = 'Date is outside the calendar (2026–2035)';
    else if (out.off === 1) out.message = 'OFF DAY (' + out.reason + ') — no training possible on ' + ddmmyyyy(date);
    else if (out.windowsJoined === '') out.message = 'No free time left on ' + ddmmyyyy(date) + (out.bookedJoined !== '' ? '   |   Booked: ' + out.bookedJoined : '');
    else out.message = 'FREE on ' + abbr(date) + ' ' + ddmm(date) + ':  ' + out.windowsJoined + '      (' + out.freeMin + ' min free · ' + out.booked + ' of ' + maxPerDay + ' trainings booked)' +
      (out.booked >= maxPerDay ? '   ⛔ MAX/DAY REACHED' : '') + (out.bookedJoined !== '' ? '      Booked: ' + out.bookedJoined : '');
    return out;
  }

  /* Summary card for one training name (Summary!C4) */
  function summaryCard(plan, st, name) {
    const q = String(name == null ? '' : name).toLowerCase();
    const i = plan.rows.findIndex(r => r.B !== '' && String(r.B).toLowerCase() === q);
    const c = { row: i < 0 ? '' : i };
    if (i < 0) { c.B6 = 'Select a training in the yellow box'; return c; }
    const r = plan.rows[i], tr = st.trainings[i] || {}, h = st.homeText || {};
    const date = r.N, dflt = (v, d) => (blank(v) ? d : v);
    c.M3 = date; c.M4 = date === '' ? '—' : ddmmyyyy(date);
    c.M5 = date === '' ? '—' : WD_BN[PE.weekday(date) - 1] + '  ·  ' + PE.dayName(date);
    c.M6 = r.R === '' ? '—' : r.R.split(' - ').join(' → ');
    c.M7 = r.S;
    c.M8 = r.T === '' ? '—' : ddmmyyyy(r.T) + '  ·  ' + r.U;
    c.M9 = r.D + ' min'; c.M10 = r.V; c.M11 = r.C;
    c.B6 = r.C !== 'Yes' ? '⏸  This training is INACTIVE (set Active = Yes in Trainings)' : ((r.V === '' || r.V.slice(0, 2) === 'OK') ? '✔  No conflict — schedule is clean' : '⚠  ' + r.V);
    c.C15 = r.B;
    c.C16 = blank(tr.D) ? '(Bangla subject not set in Trainings sheet)' : tr.D;
    c.C17 = c.M4 + '   ·   ' + c.M5;
    c.C18 = c.M6 + '   ·   ' + c.M9;
    c.C19 = c.M7 + (c.M7 === 'MANUAL' ? '  (pinned by you)' : (c.M7 === 'AUTO' ? '  (auto-planned)' : ''));
    c.C20 = c.M8;
    c.C21 = dflt(tr.F, h.B9); c.C22 = dflt(tr.G, h.B10); c.C23 = dflt(tr.H, h.B11); c.C24 = dflt(tr.I, h.B12);
    const ft = freeDay(plan, st, date);
    c.C27 = date === '' ? '—' : (ft.off === 1 ? 'OFF DAY — ' + ft.reason : (ft.windowsJoined === '' ? 'No free time left' :
      'FREE:  ' + ft.windowsJoined + '      (' + ft.freeMin + ' min · ' + ft.booked + ' of ' + st.maxPerDay + ' trainings booked)'));
    c.C28 = date === '' ? '—' : (ft.bookedJoined === '' ? '(nothing booked)' : ft.bookedJoined);
    return c;
  }

  /* Conflict centre (Summary B31:F43) + holidays this month (B46:D53) */
  function conflictCenter(plan, st) {
    const n = plan.home.conflicts, month = (st.homeText && st.homeText.B20) || '';
    const cc = { B31: n === 0 ? '✔  No conflicts in ' + month : '⚠  ' + n + ' conflict(s) in ' + month + ' — details below', B43: n > 10 ? '… and ' + (n - 10) + ' more — see Planner column V' : '' };
    const bad = plan.rows.filter(r => r.Z === 1);
    for (let k = 1; k <= 10; k++) {
      const r = bad[k - 1], row = 32 + k;
      cc['B' + row] = r ? String(r.A) : ''; cc['C' + row] = r ? r.B : '';
      cc['E' + row] = r ? (r.N === '' ? '' : ddmmyyyy(r.N)) + '\n' + r.R : ''; cc['F' + row] = r ? r.V : '';
    }
    const cal = PE.makeCalendar(st.holidays), ms = PE.serialToYMD(st.homeMonth), hol = [];
    const dim = PE.serialToYMD(PE.ymdToSerial(ms.y, ms.m + 1, 0)).d;
    for (let d = 1; d <= dim; d++) { const s = PE.ymdToSerial(ms.y, ms.m, d); if (cal.isOff(s) && PE.weekday(s) !== 6) hol.push(s); }
    for (let k = 1; k <= 8; k++) {
      const s = hol[k - 1], row = 45 + k;
      cc['B' + row] = s ? ddmmyyyy(s) : ''; cc['C' + row] = s ? PE.dayName(s) : '';
      cc['D' + row] = s ? cal.reason(s) : (k === 1 && hol.length === 0 ? 'No holiday or blocked day this month' : '');
    }
    return cc;
  }
  const monthText = serial => { const t = PE.serialToYMD(serial); return MONTHS[t.m - 1] + ' ' + t.y; };

  const api = { finderDate, freeDay, summaryCard, conflictCenter, monthText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FreeTimeCalc = api;
})(typeof window !== 'undefined' ? window : this);
