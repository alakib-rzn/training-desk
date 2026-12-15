/* notice.js — exact port of the Excel V7 "Print" sheet helper formulas (Print!AC2:AC41 + visible cells).
   Pure functions, no DOM. Works in browser (window.NoticeCalc) and Node (module.exports).
   Source of truth: spec/formulas_Print_HOME_Rules.txt  — verified by tests/test_print.js against spec/expected_print.json */
(function (root) {
  'use strict';
  const BN = '০১২৩৪৫৬৭৮৯';
  const bn = s => String(s).replace(/[0-9]/g, d => BN[+d]);
  const p2 = n => (n < 10 ? '0' : '') + n;                 // TEXT(n,"00") for 0..99
  const mod = (a, b) => ((a % b) + b) % b;                  // Excel MOD (sign of divisor)
  const WD = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
  const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const trimX = s => String(s == null ? '' : s).replace(/^ +| +$/g, '').replace(/ {2,}/g, ' '); // Excel TRIM: ends + inner multiple spaces
  function serialToDate(serial) { return new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000); }
  function ymd(serial) { const d = serialToDate(serial); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), wd: d.getUTCDay() }; }
  // time fraction -> "hh:mm" like TEXT(x,"hh:mm") (Excel rounds to the nearest second first)
  function hhmm(frac) { const sec = Math.round(frac * 86400); const h = Math.floor(sec / 3600) % 24, m = Math.floor((sec % 3600) / 60); return p2(h) + ':' + p2(m); }

  /* inp = {
       name,                       // Print!E1
       g2, g4, g5,                 // Print!G2 ("Yes"/"No"), G4 subject override, G5 reshuffle number
       home: {B9..B17},            // HOME defaults (strings)
       tr:   {C,D,F,G,H,I,K,L},    // Trainings row cells (strings; "" when blank)
       pl:   null | {C,D,N,P,Q,S,T,V}  // Planner row: C active, D duration(min), N date serial, P start frac, Q end frac, S source, T notice serial, V conflict text; numbers are numbers or null
     } */
  function computePrint(inp) {  // inp.plIndex = 1-based position of the training in the Planner list (Excel MATCH), caller supplies it
    const o = {}; const home = inp.home; const tr = inp.tr; const pl = inp.pl;
    const isNum = v => typeof v === 'number' && isFinite(v);
    o.AC2 = pl ? String(inp.plIndex || 1) : '';
    o.AC3 = pl ? String(pl.C == null ? '' : pl.C) : '';
    const N = pl ? pl.N : null, Pst = pl ? pl.P : null, Pen = pl ? pl.Q : null, Tn = pl ? pl.T : null;
    o.AC9 = pl ? String(pl.V == null ? '' : pl.V) : '';
    const ok = (pl && o.AC3 === 'Yes' && isNum(N) && isNum(Pst) && isNum(Pen) && isNum(Tn)) ? 1 : 0;
    o.AC10 = String(ok);
    o.AC8 = pl && pl.D != null ? String(pl.D) : '';
    // subject
    o.AC11 = pl ? trimX(tr.D) : '';
    let auto = o.AC11;
    if (o.AC11 !== '') {
      const i = o.AC11.indexOf('(');
      if (i >= 0) { const ch = o.AC11.codePointAt(i + 1); auto = (ch !== undefined && ch < 128) ? trimX(o.AC11.slice(0, i)) : o.AC11; }
    }
    o.AC12 = auto;
    o.AC13 = trimX(inp.g4 || '') !== '' ? trimX(inp.g4) : o.AC12;
    const dflt = (v, d) => (pl ? ((v == null || v === '') ? d : v) : '');
    o.AC14 = dflt(tr.F, home.B9); o.AC15 = dflt(tr.G, home.B10); o.AC16 = dflt(tr.H, home.B11); o.AC17 = dflt(tr.I, home.B12);
    if (!ok) { for (const k of ['AC18','AC19','AC20','AC21','AC22','AC23','AC24','AC25','AC26','AC27','AC28','AC29','AC30','AC31','AC32','AC33','AC34','AC35','AC36','AC37','AC38','AC39','AC40']) o[k] = ''; }
    else {
      const s = Math.round(Pst * 1440), e = Math.round(Pen * 1440);
      o.AC18 = String(s); o.AC19 = String(e);
      const sh = Math.floor(s / 60), sm = mod(s, 60), eh = mod(Math.floor(e / 60), 24), em = mod(e, 60);
      o.AC20 = String(sh); o.AC21 = String(sm); o.AC22 = String(eh); o.AC23 = String(em);
      o.AC24 = sh < 12 ? 'সকাল' : (sh < 16 ? 'বেলা' : 'বিকাল');
      const h12 = h => (mod(h, 12) === 0 ? 12 : mod(h, 12));
      o.AC25 = bn(h12(sh) + '.' + p2(sm)); o.AC26 = bn(h12(eh) + '.' + p2(em));
      const dt = ymd(N), nt = ymd(Tn);
      o.AC27 = WD[dt.wd];
      o.AC28 = bn(nt.d + '/' + p2(nt.m) + '/' + nt.y);
      o.AC29 = bn(dt.d + '/' + p2(dt.m) + '/' + dt.y);
      o.AC30 = bn(p2(dt.d) + '/' + p2(dt.m) + '/' + dt.y);
      o.AC31 = 'স্মারক নং: ' + String(home.B13 == null ? '' : home.B13).replace(/[\s/]+$/, '') + '/' + bn(dt.y) + '/' + bn(p2(dt.m));
      const L = trimX(tr.L);
      const secs = L === '' ? 'বিভিন্ন সেকশনের কিছু সংখ্যক ' : (L === '0' ? '' : L + ' ');
      o.AC32 = 'এতদ্বারা শাহজেব ওয়াশিং এণ্ড ডাইং লিঃ এর সকল কর্মকর্তা, কর্মচারী ও শ্রমিকদের অবগতির জন্য জানানো যাচ্ছে যে, আগামী ' + o.AC29 + ' ইং তারিখ রোজ ' + o.AC27 + ' ' + o.AC24 + ' ' + o.AC25 + ' ঘটিকার সময় কারখানার ' + secs + (tr.K == null ? '' : tr.K) + ' নিয়ে ' + o.AC13 + ' বিষয়ক সচেতনতামূলক প্রশিক্ষণের আয়োজন করা হয়েছে ।';
      o.AC33 = o.AC13 + ' বিষয়ক সচেতনতামূলক প্রশিক্ষণের বিবরণ ও ছবি ।';
      o.AC34 = o.AC24 + ' ' + o.AC25 + ' থেকে ' + o.AC26 + ' ঘটিকা পর্যন্ত';
      o.AC35 = o.AC30 + ' ইং';
      o.AC36 = 'তারিখঃ ' + o.AC28 + ' ইং';
      const dur1 = Math.max(1, Number(pl.D) || 0); o.AC37 = String(dur1);
      const ser = Math.floor(N), len = inp.name.length, n5 = isNum(Number(inp.g5)) ? Number(inp.g5) || 0 : 0;
      const stamp = (a, b, c, d, a2, b2, c2, d2) => {
        const tot = s + mod(ser * a + len * b + n5 * c + d, dur1);
        const hh = Math.floor(tot / 60); const hh12 = mod(hh, 12) === 0 ? 12 : mod(hh, 12);
        return p2(dt.d) + '/' + p2(dt.m) + '/' + dt.y + ' ' + p2(hh12) + ':' + p2(mod(tot, 60)) + ':' + p2(mod(ser * a2 + len * b2 + n5 * c2 + d2, 60)) + ' ' + (hh < 12 ? 'AM' : 'PM');
      };
      o.AC38 = stamp(37, 11, 101, 7, 53, 29, 17, 3);
      o.AC39 = stamp(41, 19, 131, 5, 59, 31, 17, 3);
      o.AC40 = inp.g2 === 'Yes' ? o.AC38 : o.AC39;
    }
    // AC41 status message
    const d4 = ok ? ymd(N) : null;
    if (!pl) o.AC41 = '✖ Select a training in the yellow box';
    else if (o.AC3 !== 'Yes') o.AC41 = '✖ This training is INACTIVE (Trainings sheet → Active = Yes)';
    else if (!ok) o.AC41 = '✖ No date/time yet for this training — open Planner (pick the month on HOME or pin a MANUAL date + time)';
    else if (o.AC13 === '') o.AC41 = '✖ Bangla subject is empty — fill Trainings column D or type it in the yellow Subject box';
    else if (o.AC9 !== '' && o.AC9.slice(0, 2) !== 'OK') o.AC41 = '⚠ ' + o.AC9;
    else o.AC41 = '✔ Ready — notice date ' + p2(ymd(Tn).d) + '/' + p2(ymd(Tn).m) + '/' + ymd(Tn).y + ', training ' + WD_EN[d4.wd] + ' ' + p2(d4.d) + '/' + p2(d4.m) + '/' + d4.y + ' ' + hhmm(Pst) + '–' + hhmm(Pen) + (pl.S === 'MANUAL' ? '  (pinned)' : '') + '  ·  add photos, then Print / Save PDF';
    // visible cells
    o.A8 = home.B14; o.A10 = home.B15; o.A11 = home.B16; o.A34 = home.B14; o.A36 = home.B15; o.A37 = home.B16;
    o.B15 = ok ? o.AC31 : ''; o.Q15 = ok ? o.AC36 : ''; o.B19 = ok ? o.AC32 : '';
    o.I45 = ok ? o.AC35 : ''; o.I46 = ok ? o.AC34 : ''; o.I47 = ok ? o.AC15 : ''; o.I48 = ok ? o.AC16 : ''; o.I49 = ok ? o.AC14 : ''; o.I51 = ok ? o.AC17 : '';
    o.Q1 = ok ? (WD_EN[d4.wd] + ' ' + p2(d4.d) + '/' + p2(d4.m) + '/' + d4.y + '  ·  ' + hhmm(Pst) + '–' + hhmm(Pen) + '  ·  Notice ' + p2(ymd(Tn).d) + '/' + p2(ymd(Tn).m) + '/' + ymd(Tn).y) : '—';
    return o;
  }
  const api = { computePrint, bn, ymd, serialToDate, hhmm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NoticeCalc = api;
})(typeof window !== 'undefined' ? window : this);
