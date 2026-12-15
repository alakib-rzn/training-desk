/* yearimport.js — read the user's own yearly "Training Calendar Summary" .xlsx (day numbers per training per month)
   and turn it into a Year plan (state.yearPlans[year]). Pure JS, no libraries (uses the browser's DecompressionStream).
   Window: window.YearImport ; Node: module.exports. */
(function (root) {
  'use strict';
  const dec = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
  const td = new TextDecoder('utf-8');
  const colNum = c => { let n = 0; for (const ch of c) n = n * 26 + ch.charCodeAt(0) - 64; return n; };

  /* ---- minimal ZIP reader ---- */
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(buf);
    let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Not an .xlsx file (zip not found)');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const files = {};
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Broken zip directory');
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
      files[name] = { method, csize, off }; p += 46 + nl + xl + cl;
    }
    const get = async name => {
      const f = files[name]; if (!f) return null;
      const lh = f.off, nl = dv.getUint16(lh + 26, true), xl = dv.getUint16(lh + 28, true), start = lh + 30 + nl + xl, data = u8.subarray(start, start + f.csize);
      if (f.method === 0) return td.decode(data);
      if (f.method !== 8) throw new Error('Unsupported zip compression');
      if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot read .xlsx. Use a current Chrome, Edge or Safari.');
      const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(data); w.close();
      return td.decode(await new Response(ds.readable).arrayBuffer());
    };
    return { names: Object.keys(files), get };
  }

  function sharedStrings(xml) {
    if (!xml) return [];
    return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => dec([...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')));
  }
  /* sheet xml -> Map("H6" -> string|number) */
  function parseSheet(xml, ss) {
    const cells = new Map();
    for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = m[1], body = m[2] || '', r = /\br="([A-Z]+\d+)"/.exec(attrs); if (!r) continue;
      const t = (/\bt="(\w+)"/.exec(attrs) || [])[1], v = /<v>([\s\S]*?)<\/v>/.exec(body);
      let val = null;
      if (t === 'inlineStr') val = dec([...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''));
      else if (v) val = t === 's' ? ss[+v[1]] : (t === 'str' || t === 'e' || t === 'b') ? dec(v[1]) : Number(v[1]);
      if (val !== null && val !== '') cells.set(r[1], val);
    }
    return cells;
  }
  async function readXlsx(buf) {
    const z = await unzip(buf), wb = await z.get('xl/workbook.xml'), rels = await z.get('xl/_rels/workbook.xml.rels');
    if (!wb || !rels) throw new Error('Not an Excel workbook');
    const ss = sharedStrings(await z.get('xl/sharedStrings.xml')), out = [];
    for (const m of wb.matchAll(/<sheet\b[^>]*?>/g)) {
      const name = dec((/\bname="([^"]*)"/.exec(m[0]) || [])[1] || ''), rid = (/\br:id="([^"]*)"/.exec(m[0]) || [])[1];
      const rel = new RegExp('<Relationship\\b[^>]*\\bId="' + rid + '"[^>]*>').exec(rels); if (!rel) continue;
      const target = (/\bTarget="([^"]*)"/.exec(rel[0]) || [])[1]; if (!target) continue;
      const xml = await z.get(target.startsWith('/') ? target.slice(1) : 'xl/' + target); if (!xml) continue;
      out.push({ name, cells: parseSheet(xml, ss) });
    }
    return out;
  }

  const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const norm = s => String(s == null ? '' : s).toLowerCase().replace(/\s+/g, ' ').trim();
  /* find the calendar grid: a row holding Jan..Dec in 12 consecutive columns */
  function findGrid(sheets) {
    for (const sh of sheets) {
      const byRow = new Map();
      for (const [a, v] of sh.cells) { const m = /^([A-Z]+)(\d+)$/.exec(a); (byRow.get(+m[2]) || byRow.set(+m[2], []).get(+m[2])).push([colNum(m[1]), v]); }
      for (const [row, arr] of [...byRow].sort((x, y) => x[0] - y[0])) {
        const cols = new Map(arr.map(x => [x[0], norm(x[1])])); let jan = null;
        for (const [c, v] of cols) if (v === 'jan' && MON.every((mm, k) => cols.get(c + k) === mm)) { jan = c; break; }
        if (jan === null) continue;
        let nameCol = null; for (const [c, v] of cols) if (/training name|^name$/.test(v)) nameCol = c;
        return { sheet: sh, headerRow: row, janCol: jan, nameCol: nameCol || 3 };
      }
    }
    return null;
  }
  const letters = n => { let s = ''; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };

  /* sheets + yearRows -> { year, days:{id:[12]}, manual:{id:m:1}, matched:n, unmatched:[names], dates:n } */
  function fromSheets(sheets, yearRows, fallbackYear) {
    const g = findGrid(sheets); if (!g) throw new Error('Could not find a Jan–Dec calendar table in this file');
    const c = g.sheet.cells, byName = new Map();
    for (const r of yearRows) { byName.set(norm(r.name), r); if (r.short) byName.set(norm(r.short), r); }
    let year = null; for (let r = 1; r < g.headerRow && !year; r++) for (const [a, v] of c) if (a.endsWith(String(r)) && /^[A-Z]+\d+$/.test(a) && +a.replace(/^[A-Z]+/, '') === r) { const m = /(20\d\d)/.exec(String(v)); if (m) { year = +m[1]; break; } }
    year = year || fallbackYear || null;
    const days = {}, manual = {}, unmatched = [], matchedIds = new Set(); let dates = 0;
    for (let row = g.headerRow + 1; row < g.headerRow + 400; row++) {
      const nm = c.get(letters(g.nameCol) + row); if (nm == null) { if (row > g.headerRow + 120) break; continue; }
      const tr = byName.get(norm(nm));
      const vals = MON.map((_, k) => c.get(letters(g.janCol + k) + row));
      const hasDay = vals.some(v => typeof v === 'number');
      if (!tr) { if (hasDay) unmatched.push(String(nm)); continue; }
      matchedIds.add(tr.id);
      const a = days[tr.id] = Array(12).fill(null);
      vals.forEach((v, k) => { if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 31) { a[k] = v; dates++; } manual[tr.id + ':' + k] = 1; });
    }
    return { year, days, manual, matched: matchedIds.size, unmatched, dates, rowsInList: yearRows.length, sheetName: g.sheet.name };
  }
  async function fromFile(buf, yearRows, fallbackYear) { return fromSheets(await readXlsx(buf), yearRows, fallbackYear); }

  const api = { readXlsx, fromSheets, fromFile, findGrid, parseSheet };
  if (typeof module !== 'undefined') module.exports = api; else root.YearImport = api;
})(typeof window !== 'undefined' ? window : globalThis);
