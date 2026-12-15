/* pdfsave.js — "Save PDF" without the print dialog.
   Every .page (A4) is drawn into a canvas (HTML -> SVG foreignObject, fonts/logo/photos inlined as data URIs),
   stored as a JPEG inside a small hand-written PDF (A4, one image per page) and downloaded directly.
   No library, no network. The PDF is a picture of the page (text is not selectable). */
(function (root) {
  'use strict';
  const W = 794, H = 1123, SCALE = 3;                 // 96-dpi CSS pixels of an A4 page, canvas at 3x (~288 dpi)
  const FONTS = [['Shonar Bangla', 400, 'fonts/shonar-bangla-400-normal.woff', 'woff'], ['Shonar Bangla', 700, 'fonts/shonar-bangla-700-normal.woff', 'woff'],
                 ['Noto Sans Bengali', 400, 'fonts/noto-sans-bengali-bengali-400-normal.woff2', 'woff2'], ['Noto Sans Bengali', 700, 'fonts/noto-sans-bengali-bengali-700-normal.woff2', 'woff2']];
  const FONT_WAIT = 900, cache = {};
  const b64 = buf => { let s = '', a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  async function dataUri(url, mime) {
    if (cache[url]) return cache[url];
    const r = await fetch(url); if (!r.ok) throw new Error('cannot read ' + url);
    return (cache[url] = 'data:' + mime + ';base64,' + b64(await r.arrayBuffer()));
  }
  const mimeOf = f => f.endsWith('woff2') ? 'font/woff2' : f.endsWith('woff') ? 'font/woff' : 'application/octet-stream';
  async function css() {
    let out = '';
    for (const [fam, w, file, fmt] of FONTS) out += `@font-face{font-family:'${fam}';font-weight:${w};src:url(${await dataUri(new URL(file, document.baseURI).href, mimeOf(file))}) format('${fmt}')}`;
    for (const sh of document.styleSheets) {
      if (!/print\.css(\?|$)/.test(sh.href || '')) continue;
      for (const r of sh.cssRules) if (r.type === CSSRule.STYLE_RULE) out += r.cssText;      // plain rules only (no @font-face / @page / @media)
    }
    return out + '.phint{display:none}.page{margin:0!important;box-shadow:none!important;overflow:hidden}';
  }
  async function inlineImages(html) {
    const urls = [...new Set([...html.matchAll(/(?:src|url\()=?["']?([^"')\s>]+)/g)].map(m => m[1]).filter(u => !/^data:/.test(u) && /\.(jpe?g|png|webp|gif|svg)(\?|$)/i.test(u)))];
    for (const u of urls) { const ext = u.split('?')[0].split('.').pop().toLowerCase(); const mime = ext === 'jpg' ? 'image/jpeg' : ext === 'svg' ? 'image/svg+xml' : 'image/' + ext; html = html.split(u).join(await dataUri(new URL(u, document.baseURI).href, mime)); }
    return html;
  }
  function svgOf(xml, style) {
    style = style.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${W}px;height:${H}px;overflow:hidden"><style>${style}</style>${xml}</div></foreignObject></svg>`;
  }
  async function pageJpeg(pageEl, style) {
    const el = pageEl.cloneNode(true); el.removeAttribute('id');
    el.style.cssText = `position:relative;width:${W}px;height:${H}px;margin:0;box-shadow:none`;
    const svg = svgOf(await inlineImages(new XMLSerializer().serializeToString(el)), style);
    const img = new Image(); img.decoding = 'sync';
    await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('page could not be drawn')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    // fonts inside an SVG image load after the image 'load' event: draw once to trigger them, wait, then draw for real
    const warm = document.createElement('canvas'); warm.width = warm.height = 8; warm.getContext('2d').drawImage(img, 0, 0, 8, 8);
    await new Promise(r => setTimeout(r, FONT_WAIT));
    const c = document.createElement('canvas'); c.width = W * SCALE; c.height = H * SCALE;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92)); if (!blob) throw new Error('canvas export failed');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
  }
  function buildPdf(imgs) {
    const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
    const put = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; };
    const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body.forEach(put); put('\nendobj\n'); };
    const n = imgs.length, kids = imgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
    obj(2, [`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`]);
    imgs.forEach((im, i) => {
      const p = 3 + i * 3, c = p + 1, x = p + 2, cs = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
      obj(p, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ${x} 0 R >> >> /Contents ${c} 0 R >>`]);
      obj(c, [`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`]);
      obj(x, [`<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`, im.bytes, '\nendstream']);
    });
    const total = 3 + n * 3, xref = len;
    put(`xref\n0 ${total}\n0000000000 65535 f \n`);
    for (let i = 1; i < total; i++) put(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
    put(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(len); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  }
  const safeName = s => String(s).replace(/[\\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').replace(/^[\s.-]+|[\s.-]+$/g, '').slice(0, 150) || 'Training';
  /* pages: NodeList of .page elements; fileName without extension. Resolves with the saved file name. */
  async function save(pages, fileName) {
    if (document.fonts && document.fonts.load) { try { await Promise.all([document.fonts.load('400 16px "Shonar Bangla"'), document.fonts.load('700 16px "Shonar Bangla"')]); } catch (e) {} }
    const style = await css(), imgs = [];
    for (const p of pages) imgs.push(await pageJpeg(p, style));
    const name = safeName(fileName) + '.pdf';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buildPdf(imgs)], { type: 'application/pdf' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return name;
  }
  root.PdfSave = { save, safeName, buildPdf };
})(window);
