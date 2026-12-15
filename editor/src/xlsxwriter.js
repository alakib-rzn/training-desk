/* xlsxwriter.js — tiny dependency-free .xlsx writer (zip STORE + SpreadsheetML). Works in browser and Node.
   API:  const wb = new XlsxWriter.Workbook();
         const ws = wb.addSheet('Name', {hidden, showGrid, freeze:{col,row}, cols:[{min,max,width,hidden}], autoFilter:'A1:G9',
                                         landscape, fitToPage, fitHeight0, margins:{l,r,t,b,h,f}, hCenter, footer, printTitles:'$4:$4', printArea:'$A$1:$T$64'});
         ws.set(row, col, value, style)   // 1-based row/col; value: number | string | null | {f:'COUNT(A1:A2)', v:2}
         ws.merge('B1:T1'); ws.rowHeight(r, pts);
         wb.toBytes() -> Uint8Array
   style = {font:{name,sz,b,i,color}, fill:'FFRRGGBB' | {theme:9,tint:0.8}, border:true, align:{h,v,wrap}, numFmt:'dd\\-mmm\\-yyyy'}  */
(function (root) {
  'use strict';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const colName = n => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const ref = (r, c) => colName(c) + r;
  const enc = new TextEncoder();

  /* ---- CRC32 + zip (STORE) ---- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {                    /* files = [[name, Uint8Array]] */
    const parts = [], central = []; let off = 0;
    const u16 = v => [v & 255, (v >> 8) & 255], u32 = v => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
    const time = 0, date = ((2026 - 1980) << 9) | (12 << 5) | 14;      // fixed DOS stamp (reproducible output)
    for (const [name, data] of files) {
      const nb = enc.encode(name), crc = crc32(data);
      const head = [0x50, 0x4B, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0)];
      parts.push(Uint8Array.from(head), nb, data);
      central.push(Uint8Array.from([0x50, 0x4B, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
      off += head.length + nb.length + data.length;
    }
    let csize = 0; for (const c of central) csize += c.length;
    const end = Uint8Array.from([0x50, 0x4B, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csize), ...u32(off), ...u16(0)]);
    const all = [...parts, ...central, end]; let n = 0; for (const p of all) n += p.length;
    const out = new Uint8Array(n); let o = 0; for (const p of all) { out.set(p, o); o += p.length; } return out;
  }

  /* ---- styles ---- */
  class Styles {
    constructor() {
      this.fonts = ['<font><sz val="11"/><name val="Calibri"/><family val="2"/></font>'];
      this.fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
      this.borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
      this.numFmts = []; this.xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']; this.cache = new Map();
    }
    _idx(list, xml) { let i = list.indexOf(xml); if (i < 0) { i = list.length; list.push(xml); } return i; }
    get(st) {
      if (!st) return 0;
      const key = JSON.stringify(st); if (this.cache.has(key)) return this.cache.get(key);
      const f = st.font || {};
      const fx = '<font>' + (f.b ? '<b/>' : '') + (f.i ? '<i/>' : '') + `<sz val="${f.sz || 11}"/>` + (f.color ? `<color rgb="${f.color}"/>` : '') + `<name val="${esc(f.name || 'Calibri')}"/><family val="2"/></font>`;
      const fontId = this._idx(this.fonts, fx);
      let fillId = 0;
      if (st.fill) {
        const fg = typeof st.fill === 'string' ? `<fgColor rgb="${st.fill}"/>` : `<fgColor theme="${st.fill.theme}" tint="${st.fill.tint}"/>`;
        fillId = this._idx(this.fills, `<fill><patternFill patternType="solid">${fg}<bgColor indexed="64"/></patternFill></fill>`);
      }
      let borderId = 0;
      if (st.border) { const s = '<color rgb="FF000000"/>'; borderId = this._idx(this.borders, `<border><left style="thin">${s}</left><right style="thin">${s}</right><top style="thin">${s}</top><bottom style="thin">${s}</bottom><diagonal/></border>`); }
      let nf = 0;
      if (st.numFmt) { let i = this.numFmts.indexOf(st.numFmt); if (i < 0) { i = this.numFmts.length; this.numFmts.push(st.numFmt); } nf = 164 + i; }
      const a = st.align, al = a ? `<alignment${a.h ? ` horizontal="${a.h}"` : ''}${a.v ? ` vertical="${a.v}"` : ''}${a.wrap ? ' wrapText="1"' : ''}/>` : '';
      const attrs = `numFmtId="${nf}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0"${nf ? ' applyNumberFormat="1"' : ''} applyFont="1"${fillId ? ' applyFill="1"' : ''}${borderId ? ' applyBorder="1"' : ''}${a ? ' applyAlignment="1"' : ''}`;
      const xf = al ? `<xf ${attrs}>${al}</xf>` : `<xf ${attrs}/>`;
      const id = this._idx(this.xfs, xf); this.cache.set(key, id); return id;
    }
    xml() {
      const nf = this.numFmts.length ? `<numFmts count="${this.numFmts.length}">${this.numFmts.map((c, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(c)}"/>`).join('')}</numFmts>` : '';
      return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + nf +
        `<fonts count="${this.fonts.length}">${this.fonts.join('')}</fonts><fills count="${this.fills.length}">${this.fills.join('')}</fills><borders count="${this.borders.length}">${this.borders.join('')}</borders>` +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        `<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    }
  }

  class Sheet {
    constructor(wb, name, o) { this.wb = wb; this.name = name; this.o = o || {}; this.cells = new Map(); this.merges = []; this.heights = {}; }
    set(r, c, v, st) { this.cells.set(r * 100000 + c, { r, c, v, s: this.wb.styles.get(st) }); return this; }
    merge(a) { this.merges.push(a); return this; }
    rowHeight(r, h) { this.heights[r] = h; return this; }
    xml() {
      const o = this.o, rows = new Map(); let maxR = 1, maxC = 1;
      for (const x of this.cells.values()) { (rows.get(x.r) || rows.set(x.r, []).get(x.r)).push(x); maxR = Math.max(maxR, x.r); maxC = Math.max(maxC, x.c); }
      for (const r of Object.keys(this.heights)) { if (!rows.has(+r)) rows.set(+r, []); maxR = Math.max(maxR, +r); }
      let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
      x += `<sheetPr>${o.tabColor ? `<tabColor rgb="${o.tabColor}"/>` : ''}${o.fitToPage ? '<pageSetUpPr fitToPage="1"/>' : ''}</sheetPr>`;
      x += `<dimension ref="A1:${ref(maxR, maxC)}"/>`;
      x += `<sheetViews><sheetView${o.showGrid === false ? ' showGridLines="0"' : ''}${o.selected ? ' tabSelected="1"' : ''} workbookViewId="0">`;
      if (o.freeze) {
        const fc = o.freeze.col || 0, fr = o.freeze.row || 0, tl = ref(fr + 1, fc + 1), pane = fc && fr ? 'bottomRight' : fr ? 'bottomLeft' : 'topRight';
        x += `<pane${fc ? ` xSplit="${fc}"` : ''}${fr ? ` ySplit="${fr}"` : ''} topLeftCell="${tl}" activePane="${pane}" state="frozen"/>`;
        if (fc && fr) x += '<selection pane="topRight"/><selection pane="bottomLeft"/>';
        x += `<selection pane="${pane}" activeCell="${tl}" sqref="${tl}"/>`;
      }
      x += '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/>';
      if (o.cols) x += '<cols>' + o.cols.map(c => `<col min="${c.min}" max="${c.max || c.min}" width="${c.width}"${c.hidden ? ' hidden="1"' : ''} customWidth="1"/>`).join('') + '</cols>';
      x += '<sheetData>';
      for (const r of [...rows.keys()].sort((a, b) => a - b)) {
        const h = this.heights[r];
        x += `<row r="${r}"${h ? ` ht="${h}" customHeight="1"` : ''}>`;
        for (const c of rows.get(r).sort((a, b) => a.c - b.c)) x += this._cell(c);
        x += '</row>';
      }
      x += '</sheetData>';
      if (o.autoFilter) x += `<autoFilter ref="${o.autoFilter}"/>`;
      if (this.merges.length) x += `<mergeCells count="${this.merges.length}">${this.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`;
      if (o.hCenter) x += '<printOptions horizontalCentered="1"/>';
      const m = Object.assign({ l: 0.75, r: 0.75, t: 1, b: 1, h: 0.5, f: 0.5 }, o.margins || {});
      x += `<pageMargins left="${m.l}" right="${m.r}" top="${m.t}" bottom="${m.b}" header="${m.h}" footer="${m.f}"/>`;
      if (o.landscape) x += `<pageSetup paperSize="9"${o.fitHeight0 ? ' fitToHeight="0"' : ''} orientation="landscape"/>`;
      else x += '<pageSetup paperSize="9" orientation="portrait"/>';
      if (o.footer) x += `<headerFooter><oddFooter>${esc(o.footer)}</oddFooter></headerFooter>`;
      return x + '</worksheet>';
    }
    _cell(c) {
      const a = ` r="${ref(c.r, c.c)}"${c.s ? ` s="${c.s}"` : ''}`, v = c.v;
      if (v === null || v === undefined || v === '') return `<c${a}/>`;
      if (typeof v === 'number') return `<c${a}><v>${v}</v></c>`;
      if (typeof v === 'object' && v.f) return `<c${a}><f>${esc(v.f)}</f>${v.v !== undefined ? `<v>${v.v}</v>` : ''}</c>`;
      return `<c${a} t="s"><v>${this.wb.str(String(v))}</v></c>`;
    }
  }

  class Workbook {
    constructor() { this.sheets = []; this.styles = new Styles(); this._ss = []; this._sm = new Map(); this.scount = 0; }
    str(s) { this.scount++; let i = this._sm.get(s); if (i === undefined) { i = this._ss.length; this._ss.push(s); this._sm.set(s, i); } return i; }
    addSheet(name, o) { const s = new Sheet(this, name, o); this.sheets.push(s); return s; }
    toBytes() {
      const T = s => enc.encode(s), n = this.sheets.length, H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
      const sheetXml = this.sheets.map(s => s.xml());         // builds shared strings + styles first
      const names = [];
      this.sheets.forEach((s, i) => {
        if (s.o.printTitles) names.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${esc(s.name)}'!${s.o.printTitles}</definedName>`);
        if (s.o.printArea) names.push(`<definedName name="_xlnm.Print_Area" localSheetId="${i}">'${esc(s.name)}'!${s.o.printArea}</definedName>`);
      });
      const files = [
        ['[Content_Types].xml', T(H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          this.sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>')],
        ['_rels/.rels', T(H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')],
        ['xl/workbook.xml', T(H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24240" windowHeight="13140"/></bookViews><sheets>' +
          this.sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.o.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('') + '</sheets>' + (names.length ? `<definedNames>${names.join('')}</definedNames>` : '') + '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>')],
        ['xl/_rels/workbook.xml.rels', T(H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          this.sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') +
          `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId${n + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`)],
        ['xl/styles.xml', T(this.styles.xml())],
        ['xl/sharedStrings.xml', T(H + `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.scount}" uniqueCount="${this._ss.length}">${this._ss.map(s => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join('')}</sst>`)],
        ...sheetXml.map((x, i) => [`xl/worksheets/sheet${i + 1}.xml`, T(x)])
      ];
      return zip(files);
    }
  }
  const api = { Workbook, crc32, colName, zip };
  if (typeof module !== 'undefined') module.exports = api; else root.XlsxWriter = api;
})(typeof window !== 'undefined' ? window : globalThis);
