/* yearxlsx.js — builds the yearly "Training Calender Summary" workbook in the 2027 design.
   Sheets: Annual Calendar <year> | Date-wise Schedule | Holidays <year> | Free Buffer Days | _Plan (hidden).
   model = { year, rows:[{id,sl,name,target,manpower,organizer,freq,committee,rh,days:[12 x day|null]}],
             holidays:[{date:'YYYY-MM-DD', name}], free:['YYYY-MM-DD'], team?, company?, place? }
   The fixed "Orientation Training" row (SL 1, depends on recruitment) is added here, like in the 2027 file. */
(function (root) {
  'use strict';
  const XW = typeof require !== 'undefined' ? require('./xlsxwriter.js') : root.XlsxWriter;
  const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const TEAM = 'Training Team:  Asst. Manager (Compliance), Asst. Manager-( HR), Welfare Officer, Environment Officer,  Admin Officer.';
  const FREE_TXT = 'Free day: make-up for missed training / emergency';
  const FREE_EID = FREE_TXT + ' (next to Eid - date may shift by 1 day)';
  const FREE_RULE = 'Rule: no training is planned on these days. If a training is missed, hold it on the next free day.';
  const HOL_NOTE = 'Source: Holidays sheet of Training_Scheduler_V7_Latest. Friday is the weekly off. Eid dates can shift by a day after moon sighting; re-check.';
  const MONTH_FILL = ['FFFFFFFF', 'FF92D050', 'FFFCD5B4', 'FF00B0F0'];     // month cell colour cycles Jan..Dec by month % 4
  const day0 = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const serial = s => Math.round(day0(s) / 86400000) + 25569;
  const dow = s => new Date(day0(s)).getUTCDay();
  const mon = s => +s.slice(5, 7) - 1;
  const iso = ms => new Date(ms).toISOString().slice(0, 10);

  /* a free day is "next to Eid" when it lies within 2 days before / 1 day after an Eid-ul-Fitr / Eid-ul-Azha holiday block */
  function nextToEid(date, holidays) {
    const t = day0(date), eid = holidays.filter(h => /eid-ul-(fitr|azha)/i.test(h.name)).map(h => day0(h.date));
    if (!eid.length) return false;
    const blocks = []; eid.sort((a, b) => a - b).forEach(d => { const b = blocks[blocks.length - 1]; if (b && d - b[1] <= 86400000 * 2) b[1] = d; else blocks.push([d, d]); });
    return blocks.some(([a, b]) => (a - t >= 1 && a - t <= 2 * 86400000) || (t - b === 86400000));
  }

  function build(model) {
    const Y = model.year, wb = new XW.Workbook(), TNR = (sz, b, color) => ({ name: 'Times New Roman', sz, b, color });
    const VD = { name: 'Verdana', sz: 10 }, VDB = { name: 'Verdana', sz: 10, b: true };
    const rows = model.rows.slice().sort((a, b) => a.sl - b.sl);
    const main = rows.filter(r => !r.committee), comm = rows.filter(r => r.committee);
    const orient = { sl: 1, name: 'Orientation Training', target: 'All Employees', manpower: 30, organizer: 'HR & Welfare', freq: 'On Recruitment', rh: 17.1, fixed: true };
    const list = [orient, ...main];

    /* ---------- Annual Calendar ---------- */
    const cw = [2, 3.5703125, 53.7109375, 21.28515625, 11.85546875, 15.28515625, 13.42578125, 4.28515625, 4.5703125, 5, 4.5703125, 5.140625, 4.42578125, 3.85546875, 4.85546875, 4.42578125, 4.42578125, 4.85546875, 4.7109375, 10.5703125];
    const A = wb.addSheet('Annual Calendar ' + Y, {
      showGrid: false, selected: true, freeze: { col: 3, row: 4 }, fitToPage: true, landscape: true, fitHeight0: true, hCenter: true,
      margins: { l: 0.15, r: 0.15, t: 0.25, b: 0.25, h: 0.25, f: 0.25 }, footer: '&CPage &P of &N', printTitles: '$4:$4',
      cols: cw.map((w, i) => ({ min: i + 1, width: w, hidden: i === 6 }))
    });
    const ctr = { h: 'center', v: 'center', wrap: true }, ctr0 = { h: 'center', v: 'center' };
    const bodyS = (b, extra) => Object.assign({ font: TNR(10, b), border: true, align: ctr }, extra);
    A.set(1, 2, model.company || 'Shahzaib Washing & Dyeing Ltd', { font: TNR(16, true, 'FF002060'), align: ctr }).merge('B1:T1').rowHeight(1, 26.1);
    A.set(2, 2, model.place || 'Gorai, Mirzapur Tangail', { font: TNR(11, true, 'FF002060'), align: ctr }).merge('B2:T2').rowHeight(2, 20.1);
    A.set(3, 2, 'Annual Awareness Training & Meeting Calendar-' + Y, { font: TNR(14, true), align: ctr }).merge('B3:T3').rowHeight(3, 26.1);
    A.rowHeight(4, 32.1);
    ['SL', 'Training Name', 'Target Group', 'Man power', 'Organizer', 'Frequency', ...SHORT, 'Remarks'].forEach((h, i) =>
      A.set(4, i + 2, h, { font: TNR(11, true), fill: 'FFFDE9D9', border: true, align: ctr }));
    const trainingRow = (r, t) => {
      A.set(r, 2, t.sl, bodyS(true)).set(r, 3, t.name, bodyS(false)).set(r, 4, t.target, bodyS(false)).set(r, 5, t.manpower, bodyS(true))
        .set(r, 6, t.organizer, bodyS(false)).set(r, 7, t.freq, bodyS(false));
      for (let m = 0; m < 12; m++) {
        const d = t.days && t.days[m] ? t.days[m] : null;
        A.set(r, 8 + m, d, { font: TNR(10, true), fill: MONTH_FILL[m % 4], border: true, align: ctr0 });
      }
      A.set(r, 20, null, { font: TNR(9, false), border: true, align: t.fixed ? ctr0 : ctr }).rowHeight(r, t.rh || 17.1);
    };
    list.forEach((t, i) => trainingRow(5 + i, t));
    /* orientation: months merged into one yellow note */
    for (let m = 0; m < 12; m++) A.set(5, 8 + m, m === 0 ? 'Depend on Recruitment' : null, { font: TNR(10, true, 'FF7F6000'), fill: 'FFFFF2CC', border: true, align: ctr });
    A.merge('H5:S5');
    const total = (r, label, color, fill, f) => {
      const st = { font: TNR(10, true, color), fill, border: true, align: ctr0 }, big = Object.assign({}, st, { font: TNR(color ? 10 : 11, true, color) });
      for (let c = 2; c <= 20; c++) A.set(r, c, null, c <= 7 && c !== 3 ? big : st);
      A.set(r, 3, label, Object.assign({}, st, { align: color ? ctr : ctr0 }));
      for (let m = 0; m < 12; m++) A.set(r, 8 + m, f(m), st);
      A.rowHeight(r, 17.1);
    };
    const cnt = (rowsArr, m) => rowsArr.filter(t => t.days && t.days[m]).length;
    const rTot = 5 + list.length, col = m => XW.colName(8 + m), LG = { theme: 9, tint: 0.7999816888943144 };
    total(rTot, 'Total trainings in the month (excluding committee trainings)', undefined, LG, m => ({ f: `COUNT(${col(m)}6:${col(m)}${rTot - 1})`, v: cnt(main, m) }));
    const white = { font: TNR(12, true, 'FF000000'), fill: { theme: 0, tint: 0 }, align: ctr0 };
    for (let c = 3; c <= 20; c++) { A.set(rTot + 1, c, c === 3 ? (model.team || TEAM) : null, white); A.set(rTot + 2, c, null, white); }
    A.merge(`C${rTot + 1}:T${rTot + 1}`).rowHeight(rTot + 1, 17.1).rowHeight(rTot + 2, 17.1);
    const c0 = rTot + 3;
    comm.forEach((t, i) => trainingRow(c0 + i, t));
    const rAll = c0 + comm.length;
    total(rAll, 'Total trainings in the month (including committee trainings)', 'FF7030A0', 'FFE4DFEC',
      m => ({ f: `${col(m)}${rTot}+COUNT(${col(m)}${c0}:${col(m)}${rAll - 1})`, v: cnt(main, m) + cnt(comm, m) }));
    for (let r = rAll + 1; r <= rAll + 14; r++) { for (let c = 3; c <= 20; c++) A.set(r, c, null, white); A.rowHeight(r, r - rAll <= 6 ? 18.95 : 15.75); }
    A.o.printArea = `$A$1:$T$${rAll + 11}`;

    /* ---------- Date-wise Schedule ---------- */
    const out = [];
    for (const t of rows) (t.days || []).forEach((d, m) => { if (d) out.push({ date: iso(Date.UTC(Y, m, d)), t }); });
    out.sort((a, b) => a.date.localeCompare(b.date) || a.t.sl - b.t.sl);
    const hdr = { font: VDB, fill: 'FFFDE9D9', border: true, align: ctr0 }, cell = { font: VD, border: true };
    const D = wb.addSheet('Date-wise Schedule', { freeze: { row: 1 }, autoFilter: `A1:G${out.length + 1}`, landscape: true, fitHeight0: true,
      cols: [{ min: 1, width: 14 }, { min: 2, max: 3, width: 12 }, { min: 4, width: 52 }, { min: 5, width: 32 }, { min: 6, width: 28 }, { min: 7, width: 16 }] });
    ['Date', 'Day', 'Month', 'Training Name', 'Target Group', 'Organizer', 'Frequency'].forEach((h, i) => D.set(1, i + 1, h, hdr));
    out.forEach((x, i) => {
      const r = i + 2;
      D.set(r, 1, serial(x.date), { font: VD, border: true, align: { h: 'center' }, numFmt: 'dd\\-mmm\\-yyyy' }).set(r, 2, DAYS[dow(x.date)], cell).set(r, 3, MONTHS[mon(x.date)], cell)
        .set(r, 4, x.t.name, cell).set(r, 5, x.t.target, cell).set(r, 6, x.t.organizer, cell).set(r, 7, x.t.freq, cell);
    });

    /* ---------- Holidays ---------- */
    const hol = model.holidays.slice().sort((a, b) => a.date.localeCompare(b.date));
    const H = wb.addSheet('Holidays ' + Y, { cols: [{ min: 1, width: 14 }, { min: 2, width: 12 }, { min: 3, width: 42 }] });
    ['Date', 'Day', 'Holiday'].forEach((h, i) => H.set(1, i + 1, h, { font: VDB, fill: 'FFFDE9D9', border: true }));
    hol.forEach((h, i) => H.set(i + 2, 1, serial(h.date), { font: VD, border: true, numFmt: 'dd\\-mmm\\-yyyy' }).set(i + 2, 2, DAYS[dow(h.date)], cell).set(i + 2, 3, h.name, cell));
    H.set(hol.length + 3, 1, HOL_NOTE, { font: { name: 'Verdana', sz: 9 } });

    /* ---------- Free Buffer Days ---------- */
    const free = model.free.slice().sort();
    const F = wb.addSheet('Free Buffer Days', { freeze: { row: 1 }, cols: [{ min: 1, width: 14 }, { min: 2, max: 3, width: 12 }, { min: 4, width: 70 }] });
    ['Date', 'Day', 'Month', 'Purpose'].forEach((h, i) => F.set(1, i + 1, h, { font: VDB, fill: 'FFFDE9D9', border: true }));
    free.forEach((d, i) => F.set(i + 2, 1, serial(d), { font: VD, border: true, numFmt: 'dd\\-mmm\\-yyyy' }).set(i + 2, 2, DAYS[dow(d)], cell).set(i + 2, 3, MONTHS[mon(d)], cell)
      .set(i + 2, 4, nextToEid(d, hol) ? FREE_EID : FREE_TXT, { font: { name: 'Calibri', sz: 11 } }));
    F.set(free.length + 3, 1, FREE_RULE, { font: { name: 'Verdana', sz: 9 }, border: true });

    /* ---------- _Plan (hidden helper, same columns as 2027) ---------- */
    const P = wb.addSheet('_Plan', { hidden: true });
    ['Training ID', 'SL', 'Training', 'Frequency', 'Committee', ...Array.from({ length: 12 }, (_, i) => 'M' + (i + 1)), 'Target', 'Manpower', 'Organizer', 'RowHeight'].forEach((h, i) => P.set(1, i + 1, h));
    rows.forEach((t, i) => {
      const r = i + 2;
      P.set(r, 1, t.id).set(r, 2, t.sl).set(r, 3, t.name).set(r, 4, t.freq).set(r, 5, t.committee ? 'Yes' : 'No');
      for (let m = 0; m < 12; m++) P.set(r, 6 + m, t.days && t.days[m] ? t.days[m] : null);
      P.set(r, 18, t.target).set(r, 19, t.manpower).set(r, 20, t.organizer).set(r, 21, t.rh || 17.1);
    });
    return wb.toBytes();
  }
  const api = { build, nextToEid };
  if (typeof module !== 'undefined') module.exports = api; else root.YearXlsx = api;
})(typeof window !== 'undefined' ? window : globalThis);
