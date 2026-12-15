/* print.js — builds the Notice (page 1) + Details/Photo page (page 2) as HTML, same geometry as Excel "Print" sheet.
   render(out, opts) -> HTML string.  out = NoticeCalc.computePrint(...) result.
   opts: {logo:'assets/logo.jpeg', photos:[dataUrl1,dataUrl2], stamp1, stamp2, stampColor:'#FFFFFF'}  */
(function (root) {
  'use strict';
  const CW = 196, K = CW / 202.48;
  let FS = 1, RS = 1;   // RS = vertical row stretch per page                                       // font-width compensation when 'Shonar Bangla' is not installed (fallback Noto is wider)
  function detectFS() { try { const c = document.createElement('canvas').getContext('2d'), t = 'প্রশিক্ষণের তারিখ সংগঠন'; c.font = '40px monospace'; const a = c.measureText(t).width; c.font = '40px "Shonar Bangla", monospace'; return c.measureText(t).width !== a ? 1 : 0.82; } catch (e) { return 1; } }                                   // Excel print scale 94 %
  const COLS = [392].concat(Array(24).fill(811), [392]);      // mm100, A..Z
  const ROWS = {"8":423,"9":423,"10":476,"11":476,"12":106,"13":106,"14":529,"15":1058,"16":635,"17":1614,"18":979,"19":4445,"20":344,"21":1958,"22":476,"23":1085,"24":3519,"25":1085,"26":1746,"27":1085,"28":1085,"29":1085,"30":1085,"31":1085,"32":2646,"33":106,"34":423,"35":423,"36":476,"37":476,"38":106,"39":106,"40":476,"41":2884,"42":423,"43":1482,"44":212,"45":1164,"46":1164,"47":1164,"48":1164,"49":1164,"50":476,"51":1164,"52":635,"53":1270,"54":767,"55":767,"56":767,"57":767,"58":767,"59":767,"60":767,"61":767,"62":767,"63":3863,"64":1191,"65":106};
  ROWS[63] = 2200;
  ROWS[14] = 80; ROWS[40] = 200;   // compact: memo line right under the header rules; small gap before page-2 title box
  ROWS[50] = 0;                    // details table is now ONE continuous table (no gap row)   // spare gap under photos (was 3863) — frames keep the 4:3 photo shape
  const PAGE_W = 210, MB = 3;
  const sumW = COLS.reduce((a, b) => a + b, 0) / 100 * K;
  const X0 = (PAGE_W - sumW) / 2;
  const colX = c => X0 + COLS.slice(0, c - 1).reduce((a, b) => a + b, 0) / 100 * K;       // c = 1-based column
  const colW = (c1, c2) => COLS.slice(c1 - 1, c2).reduce((a, b) => a + b, 0) / 100 * K;
  function rowY(r, first) { let y = BODY_TOP; for (let i = first; i < r; i++) y += ROWS[i] / 100 * K * RS; return y; }
  const rowH = (r1, r2) => { let h = 0; for (let i = r1; i <= r2; i++) h += ROWS[i] / 100 * K * RS; return h; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
  const f = n => n.toFixed(3);
  const COLORS = { '': '#FF8C1A', orange: '#FF8C1A', yellow: '#FFE600', white: '#FFFFFF', red: '#FF0000', black: '#000000', green: '#00C800', blue: '#0070FF', cyan: '#00DCFF', magenta: '#FF00C8' };
  function stampColor(v) {
    const s = String(v == null ? '' : v).trim().toLowerCase();
    if (s in COLORS) return COLORS[s];
    const m = s.replace(/^#/, ''); return /^[0-9a-f]{6}$/.test(m) ? '#' + m.toUpperCase() : COLORS.orange;
  }
  // one cell/merged block. b = border spec string css, al = [h, v], wrap, ind (indent units ≈ 3 chars ≈ 1.0 -> ~2.5mm)
  function cell(first, r1, c1, r2, c2, text, o) {
    o = o || {};
    const st = [`left:${f(colX(c1))}mm`, `top:${f(rowY(r1, first))}mm`, `width:${f(colW(c1, c2))}mm`, `height:${f(rowH(r1, r2))}mm`,
      `font-size:${f((o.size || 14) * K * (o.font === 'verd' ? 1 : FS))}pt`, `font-weight:${o.bold ? 700 : 400}`, `color:${o.color || '#000'}`,
      `align-items:${o.v === 'top' ? 'flex-start' : 'center'}`];
    if (o.border) st.push('border:' + o.border);
    if (o.bb) st.push('border-bottom:' + o.bb);
    if (o.extra) st.push(o.extra);
    if (o.pt) st.push(`padding-top:${o.pt}mm`);
    if (o.ind) st.push(`padding-left:${f(o.ind * 2.54 * K)}mm`);
    const ta = o.h === 'center' ? 'center' : o.h === 'right' ? 'right' : o.h === 'justify' ? 'justify' : 'left';
    const ws = o.wrap ? 'normal' : 'nowrap';
    return `<div class="c ${o.font || 'shonar'}" style="${st.join(';')}"><span style="text-align:${ta};white-space:${ws}">${esc(text)}</span></div>`;
  }
  const THIN = `${f(0.75 * 0.3528 * K)}mm solid #000`.replace(/^[0-9.]+mm/, '0.26mm');
  const MED = '0.53mm solid #000';
  /* Letterhead geometry copied 1:1 from Shahzaib-Blank-Letterhead-Pad.docx (A4, margins L/R 1080tw, header 432tw, footer 144tw).
     pt = 0.35278 mm. Header: logo 1155268x607051 EMU at (-343535 EMU from left margin, -130479 EMU from header top);
     title Verdana 18 bold #2E74B5; address Verdana 10 #1F3864; tagline Verdana 10 #C00000;
     orange rounded line 7800975x45085 EMU, 2pt #F79646, white fill, x=-885825 EMU from margin, 227965 EMU below tagline-paragraph top.
     Footer: top border 0.5pt black over 81.3 % of text width, Verdana 10 centered, bottom 144tw from page edge. */
  /* v10.20: the orange rule is centred and bleeds equally past both page edges. The Word letterhead's own geometry (left -5.55 mm / right +1.1 mm past the page) looked lopsided once the page is shrunk to 96% and centred. LINE_L/LINE_W = outer border box before scaling. */
  const LINE_W = 226, LINE_L = (210 - LINE_W) / 2;
  const GAP = 0.55; /* white gap between the two orange lines, measured on the Word letterhead (5px @200dpi) */
  const PT = 0.35278, EMU = 1 / 36000, MARG = 1080 * 0.017639, HDR_TOP = 4;
  const HN = 19, HS = 11;                                                 // header sizes (was 18 / 10) — company name, address, tagline
  const L1 = HN * 1.215 * PT, L2 = HS * 1.215 * PT;                       // Verdana single line heights
  const BODY_TOP = HDR_TOP + L1 + 3 * L2;                                // end of header block (4 paragraphs)
  function header(first, out, _css, logoSrc) {
    const r = first; let h = '';
    const p3top = HDR_TOP + L1 + L2;
    const line = (txt, y, size, bold, color) => `<div class="c verd" style="left:0;width:${PAGE_W}mm;top:${f(y)}mm;height:${f(size * 1.215 * PT)}mm;font-size:${size}pt;font-weight:${bold ? 700 : 400};color:${color};justify-content:center"><span style="text-align:center;white-space:nowrap">${esc(txt)}</span></div>`;
    h += line(out['A' + r], HDR_TOP, HN, 1, '#2E74B5');
    h += line(out['A' + (r + 2)], HDR_TOP + L1, HS, 0, '#1F3864');
    h += line(out['A' + (r + 3)], p3top, HS, 0, '#C00000');
    h += `<div style="position:absolute;left:${f(LINE_L + 1 * PT)}mm;top:${f(p3top + 227965 * EMU + (45085 * EMU - GAP) / 2)}mm;width:${f(LINE_W - 4 * PT)}mm;height:${GAP}mm;background:#fff;border:${f(2 * PT)}mm solid #F79646;border-radius:1mm;box-sizing:content-box;margin:${f(-1 * PT)}mm 0 0 ${f(-1 * PT)}mm"></div>`;
    h += `<img src="${logoSrc}" style="position:absolute;left:${f(X0 - 1)}mm;top:${f(HDR_TOP - 130479 * EMU + 3)}mm;width:${f(1155268 * EMU)}mm;height:${f(607051 * EMU)}mm">`;
    return h;
  }
  const FOOT_H = L2 + 2 * 72 * 0.017639, FOOT_TOP = 297 - MB - FOOT_H;
  let FOOT = 'Corporate Office: 387 (South), Tejgaon Industrial Area, Dhaka-1208.';   // default; replaced by state.homeText.B17 via render option `footer`
  function footer() {
    return `<div class="ft" style="left:${f(X0)}mm;width:${f(CW)}mm;top:${f(FOOT_TOP)}mm;border-top:0.5pt solid #000;padding-top:${f(72 * 0.017639)}mm;font-size:10pt;white-space:nowrap;text-align:center">${esc(FOOT)}</div>`;
  }
  // stretch body rows so the page is filled between header and footer (cap keeps it natural)
  function fit(first, last, cap) { let t = 0; for (let i = first; i <= last; i++) t += ROWS[i] / 100 * K; RS = Math.max(0.9, Math.min(cap, (FOOT_TOP - 3 - BODY_TOP) / t)); }
  function page1(out, o) {
    const F = 14; fit(14, 33, 1.2); let h = `<section class="page" id="page1">`;
    h += header(8, out, '', o.logo);
    h += cell(F, 15, 2, 15, 16, out.B15, { size: 16, v: 'top', pt: 0.6 });
    h += cell(F, 15, 17, 15, 25, out.Q15, { size: 16, h: 'right', v: 'top', pt: 0.6 });
    h += cell(F, 17, 1, 17, 26, '“অফিস নোটিশ”', { size: 26, bold: 1, h: 'center' });
    h += cell(F, 19, 2, 19, 25, out.B19, { size: 18, h: 'justify', v: 'top', wrap: 1 });
    h += cell(F, 21, 2, 21, 25, 'উক্ত প্রশিক্ষণে নির্দিষ্ট সময়ে সকল অংশগ্রহণকারীকে উপস্থিত থাকার জন্য অনুরোধ করা হল।', { size: 18, h: 'justify', v: 'top', wrap: 1 });
    h += cell(F, 23, 2, 23, 25, 'ধন্যবাদান্তে,', { size: 18 });
    h += cell(F, 25, 2, 25, 25, 'কর্তৃপক্ষ', { size: 18 });
    h += cell(F, 27, 2, 27, 25, 'অনুলিপিঃ', { size: 18 });
    ['১. নির্বাহী পরিচালক', '২. ব্যবস্থাপক - প্রশাসন', '৩.নোটিশবোর্ড', '৪.অফিস নথি'].forEach((t, i) => { h += cell(F, 28 + i, 4, 28 + i, 25, t, { size: 18 }); });
    return h + footer() + '</section>';
  }
  function photoFrame(first, r1, c1, r2, c2, src, stamp, color, ph) {
    const x = colX(c1), y = rowY(r1, first), w = colW(c1, c2), hh = rowH(r1, r2);
    let h = `<div class="c" style="left:${f(x)}mm;top:${f(y)}mm;width:${f(w)}mm;height:${f(hh)}mm;border:${THIN};background:#fff;justify-content:center;font-size:${f(9 * K)}pt;color:#BBB;font-family:'Noto Sans Bengali',sans-serif;text-align:center">${src ? '' : '<i class="phint">' + esc(ph) + '</i>'}</div>`;
    if (src) {
      const pad = 2 * 0.3528 * K;                    // 2pt padding
      const bw = f(w - 2 * pad), bh = f(hh - 2 * pad);
      // box centred in the frame; wrapper shrinks to the real (contained) image, so the stamp sits on the photo's own bottom-right corner
      h += `<div style="position:absolute;left:${f(x + pad)}mm;top:${f(y + pad)}mm;width:${bw}mm;height:${bh}mm;display:flex;align-items:center;justify-content:center">`
        + `<div style="position:relative;display:inline-block;line-height:0;max-width:${bw}mm;max-height:${bh}mm">`
        + `<img class="photo" src="${src}" style="display:block;max-width:${bw}mm;max-height:${bh}mm;width:auto;height:auto">`
        + (stamp ? `<div class="stamp" style="position:absolute;right:${f(2 * 0.3528 * K)}mm;bottom:${f(1 * 0.3528 * K)}mm;line-height:1.2;white-space:nowrap;font-size:${f(9 * K)}pt;color:${color}">${esc(stamp)}</div>` : '')
        + `</div></div>`;
    }
    return h;
  }
  function page2(out, o) {
    const F = 40; fit(40, 65, 1.25); let h = `<section class="page" id="page2">`;
    h += header(34, out, '', o.logo);
    // title box F41 -> V41 (cols 6..21), 1022350 EMU high
    h += `<div class="titlebox shonar" style="left:${f(colX(6))}mm;top:${f(rowY(41, F))}mm;width:${f(colW(6, 21))}mm;height:${f(1022350 / 36000 * K)}mm;border-radius:${f(4 * K)}mm;font-size:${f(20 * K * FS)}pt;padding:0 3mm">${esc(out.AC33)}</div>`;
    h += cell(F, 43, 1, 43, 26, 'প্রশিক্ষণের বিবরণঃ', { size: 26, bold: 1, h: 'center' });
    const rows = [[45, 'প্রশিক্ষণের তারিখ:', out.I45], [46, 'প্রশিক্ষণের সময়:', out.I46], [47, 'প্রশিক্ষণের স্থান:', out.I47], [48, 'প্রশিক্ষণের অংশগ্রহণকারী:', out.I48], [49, 'প্রশিক্ষকের নাম ও পদবী:', out.I49], [51, 'প্রশিক্ষণের আলোচ্য বিষয়:', out.I51]];
    const T = THIN, last = 51;
    rows.forEach(([r, l, v]) => {
      const bb = r === last ? `;border-bottom:${T}` : '';
      h += cell(F, r, 2, r, 8, l, { size: 15, ind: 1, extra: `border-top:${T};border-left:${T}${bb}` });
      h += cell(F, r, 9, r, 25, v, { size: 16, ind: 1, wrap: 1, extra: `border-top:${T};border-left:${T};border-right:${T}${bb}` });
    });
    h += cell(F, 53, 2, 53, 25, 'প্রশিক্ষণের ছবি', { size: 22, bold: 1, h: 'center', extra: `border-top:${THIN};border-left:${THIN};border-right:${THIN}` });
    const ph = o.photos || [], col = o.stampColor || '#FFFFFF';
    h += photoFrame(F, 54, 2, 62, 13, ph[0], o.stamp1, col, 'Photo 1 — press "📷 Photo 1"');
    h += photoFrame(F, 54, 14, 62, 25, ph[1], o.stamp2, col, 'Photo 2 — press "📷 Photo 2"');
    h += cell(F, 64, 15, 64, 25, 'সহকারী ব্যবস্থাপক (কমপ্লায়েন্স)', { size: 16, bold: 1, h: 'right' });
    return h + footer() + '</section>';
  }
  function render(out, o) { o = Object.assign({ logo: 'assets/logo.jpeg' }, o || {}); FS = o.fontScale || 1; if (o.footer != null) FOOT = String(o.footer); return (page1(out, o) + page2(out, o)).replace(/(<section class="page"[^>]*>)/g, '$1<div class="fit">').replace(/<\/section>/g, '</div></section>'); }
  const api = { render, stampColor };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NoticePrint = api;
})(typeof window !== 'undefined' ? window : this);
