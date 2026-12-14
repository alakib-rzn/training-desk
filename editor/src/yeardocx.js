/* yeardocx.js — builds the "Training Calendar Monthly <year>.docx" (12 landscape pages, one per month) in the 2027 design.
   All fixed parts (styles, theme, header with logo, footer, settings) come verbatim from the real 2027 file via docx_template.js;
   only word/document.xml is generated here. No libraries, works in browser and Node.
   model = same as yearxlsx.js: { year, rows:[{sl,name,short?,committee,days:[12 x day|null]}], holidays:[{date:'YYYY-MM-DD',name}], free:['YYYY-MM-DD'] }
   Week runs Saturday..Thursday, then Friday (red), then 'Weekly Training- NN' (count of trainings in that week). */
(function (root) {
  'use strict';
  const XW = typeof require !== 'undefined' ? require('./xlsxwriter.js') : root.XlsxWriter;
  const TPL = typeof require !== 'undefined' ? require('./docx_template.js') : root.DocxTemplate;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const HEAD = ['SATURDAY', 'SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'TOTAL'];
  const W = [2150, 1860, 1855, 1975, 1975, 2096, 1490, 1980];           // column widths (twips), sum 15381
  const TOTAL_W = 15381, HEAD_H = 480, BAR_H = 130, TABLE_BUDGET = 8180, ROW_CAP = 1515;
  /* height estimate (twips) so a month never spills onto a 2nd page: Times New Roman, 12 pt day number, 8.5 pt training lines, 108 twips cell margins */
  const NUM_H = 276, SMALL_H = 196, BEFORE = 20, CHAR_W = 80, SAFETY = 12;
  function lines(text, w) {
    const per = Math.max(4, Math.floor((w - 216) / CHAR_W)); let n = 1, cur = 0;
    for (const word of String(text).split(/\s+/)) { const l = word.length; if (cur && cur + 1 + l > per) { n++; cur = l; } else cur += (cur ? 1 : 0) + l; }
    return n;
  }
  function need(c, list, hol, isFree, shortOf) {
    let h = NUM_H + SAFETY;
    if (hol) h += lines(hol, W[c]) * 184; else if (isFree && !list.length) h += SMALL_H + BEFORE;
    list.forEach((tr, i) => { h += lines((i + 1) + '. ' + shortOf(tr), W[c]) * SMALL_H + BEFORE; });
    return h;
  }
  /* smallest-growth row height: every row at least 'min', rows with more text grow; shrink 'min' until the table fits the page */
  function fitRows(needs, avail) {
    let min = Math.min(ROW_CAP, Math.floor(avail / needs.length));
    for (let k = 0; k < 40; k++) {
      const total = needs.reduce((a, n) => a + Math.max(min, n), 0);
      if (total <= avail || min <= 300) break;
      min -= Math.ceil((total - avail) / needs.length);
    }
    return Math.max(300, min);
  }
  const enc = new TextEncoder();
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  /* calendar display name: the row's own short name, else the full name without a trailing " Training" and with " and " -> " & " */
  const shortName = r => r.short || String(r.name).replace(/\s+Training$/, '').replace(/ and /g, ' & ');
  const pad2 = n => (n < 10 ? '0' : '') + n;
  const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const isoOf = (y, m, d) => y + '-' + pad2(m + 1) + '-' + pad2(d);

  const run = (rpr, text) => '<w:r><w:rPr>' + rpr + '</w:rPr><w:t' + (/^\s|\s$/.test(text) ? ' xml:space="preserve"' : '') + '>' + esc(text) + '</w:t></w:r>';
  const para = (ppr, runs) => '<w:p><w:pPr>' + ppr + '</w:pPr>' + runs + '</w:p>';
  const CENTER = '<w:jc w:val="center"/>';
  const cell = (w, fill, paras, span) => '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (span ? '<w:gridSpan w:val="' + span + '"/>' : '') +
    (fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + fill + '"/>' : '') + (span ? '' : '<w:vAlign w:val="center"/>') + '</w:tcPr>' + paras + '</w:tc>';
  const row = (h, header, cells) => '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="' + h + '"/>' + (header ? '<w:tblHeader/>' : '') + '<w:jc w:val="center"/></w:trPr>' + cells + '</w:tr>';

  function trainingPara(n, name, committee) {
    const col = committee ? '<w:color w:val="7030A0"/>' : '';
    return para('<w:spacing w:before="20"/>' + CENTER + (committee ? '<w:rPr><w:b/></w:rPr>' : ''),
      run('<w:b/><w:bCs/>' + col + '<w:sz w:val="17"/>', n + '.') + run((committee ? '<w:b/>' : '') + col + '<w:sz w:val="17"/>', ' ' + name));
  }

  function monthTable(model, m, idx) {
    const y = model.year, n = dim(y, m);
    const lead = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 1) % 7;          // Saturday = 0 ... Friday = 6
    const nRows = Math.ceil((lead + n) / 7);
    const items = [];                                                      // trainings by day, in list order (sl)
    for (const r of [...model.rows].sort((a, b) => a.sl - b.sl)) { const d = (r.days || [])[m]; if (d) (items[d] = items[d] || []).push(r); }
    const hol = idx.hol, free = idx.free;
    const needs = [];
    for (let r = 0, dd = 1 - lead; r < nRows; r++) {
      let mx = 0;
      for (let c = 0; c < 7; c++, dd++) if (dd >= 1 && dd <= n) mx = Math.max(mx, need(c, items[dd] || [], hol[isoOf(y, m, dd)], free.has(isoOf(y, m, dd)), shortName));
      needs.push(mx);
    }
    const rowH = fitRows(needs, TABLE_BUDGET - HEAD_H - BAR_H);
    let t = '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="' + TOTAL_W + '" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/>' +
      '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>' +
      W.map(w => '<w:gridCol w:w="' + w + '"/>').join('') + '</w:tblGrid>';
    t += row(HEAD_H, true, HEAD.map((h, i) => cell(W[i], 'FDE9D9', para(CENTER, run('<w:b/><w:color w:val="' + (i === 6 ? 'FF0000' : '000000') + '"/>', h)))).join(''));
    let day = 1 - lead;
    for (let r = 0; r < nRows; r++) {
      let cells = '', weekCount = 0;
      for (let c = 0; c < 7; c++, day++) {
        if (day < 1 || day > n) { cells += cell(W[c], null, para(CENTER, '')); continue; }
        const iso = isoOf(y, m, day), list = items[day] || [], h = hol[iso], isFree = free.has(iso);
        weekCount += list.length;
        const fill = h ? 'FFE4E1' : (isFree ? 'E2EFDA' : null);
        let ps = para(CENTER, run('<w:b/><w:color w:val="' + (c === 6 || h ? 'FF0000' : '3333FF') + '"/>', String(day)));
        if (h) ps += para(CENTER, run('<w:i/><w:color w:val="FF0000"/><w:sz w:val="16"/>', h));
        else if (isFree && !list.length) ps += para('<w:spacing w:before="20"/>' + CENTER, run('<w:i/><w:color w:val="548235"/><w:sz w:val="17"/>', 'Free Day'));
        list.forEach((tr, i) => { ps += trainingPara(i + 1, shortName(tr), !!tr.committee); });
        cells += cell(W[c], fill, ps);
      }
      cells += cell(W[7], null, para(CENTER, run('<w:b/><w:color w:val="0000CC"/>', 'Weekly Training- ' + pad2(weekCount))));
      t += row(rowH, false, cells);
    }
    t += row(BAR_H, false, cell(TOTAL_W, '0000CC', para(CENTER, ''), 8));
    return t + '</w:tbl>';
  }

  const LEGEND = para('<w:spacing w:before="60"/>' + CENTER,
    run('<w:i/><w:color w:val="548235"/><w:sz w:val="18"/>', 'Green box = Free Day (no training planned). Use it to hold any missed training.') +
    run('<w:i/><w:color w:val="7030A0"/><w:sz w:val="18"/>', '  |  Purple text = Committee training.'));
  const TINY = para('<w:spacing w:line="20" w:lineRule="exact"/>' + CENTER, '');

  function documentXml(model) {
    const idx = { hol: {}, free: new Set(model.free || []) };
    for (const h of model.holidays || []) idx.hol[h.date] = idx.hol[h.date] ? idx.hol[h.date] + ' / ' + h.name : h.name;
    let b = '';
    for (let m = 0; m < 12; m++) {
      b += para('<w:pageBreakBefore/><w:spacing w:after="40"/>' + CENTER, run('<w:b/><w:color w:val="0000CC"/><w:sz w:val="40"/>', 'Monthly Training Schedule, ' + MONTHS[m] + '-' + model.year));
      b += monthTable(model, m, idx) + LEGEND + TINY + TINY;
    }
    return TPL.docRoot + '<w:body>' + b + TPL.sectPr + '</w:body></w:document>';
  }

  function build(model) {
    const files = [['[Content_Types].xml', enc.encode(TPL.text['[Content_Types].xml'])]];
    for (const k of Object.keys(TPL.text)) if (k !== '[Content_Types].xml') files.push([k, enc.encode(TPL.text[k])]);
    files.push(['word/document.xml', enc.encode(documentXml(model))]);
    for (const k of Object.keys(TPL.binary)) files.push([k, b64(TPL.binary[k])]);
    return XW.zip(files);
  }
  function b64(s) {
    if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64'));
    const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u;
  }
  const api = { build, documentXml, shortName };
  if (typeof module !== 'undefined') module.exports = api; else root.YearDocx = api;
})(typeof window !== 'undefined' ? window : globalThis);
