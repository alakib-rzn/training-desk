/* photolog.js — port of PhotoTools.bas duplicate-photo log (SHA-256 exact file + dHash visual).
   Rules copied from VBA: dHash = 9x8 grey (0.299R+0.587G+0.114B), bit = left>right, 64 bits -> 16 hex chars;
   visual duplicate when Hamming distance <= 8; exact duplicate when SHA-256 equal; log written ONLY after the PDF was saved;
   photo 2 is logged only if it differs from photo 1 (h2<>h1 or v2<>v1). */
(function (root) {
  'use strict';
  const MAX_DIST = 8;
  async function sha256Hex(buf) {
    const d = await (root.crypto || require('crypto').webcrypto).subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  // rgba: Uint8ClampedArray of a 9x8 image (w=9,h=8)
  function dhashFromRGBA(rgba) {
    let bits = '';
    const lum = (x, y) => { const i = (y * 9 + x) * 4; return 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]; };
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits += lum(x, y) > lum(x + 1, y) ? '1' : '0';
    let hex = ''; for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    return hex;
  }
  function hexDistance(a, b) {
    if (!a || !b || a.length !== 16 || b.length !== 16) return 65;
    let n = 0; for (let i = 0; i < 16; i++) { let x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { x &= x - 1; n++; } }
    return n;
  }
  // log = array of {sha, dhash, ...}
  function alreadyLogged(log, sha, dh) {
    for (const e of log) {
      if (sha && e.sha && e.sha.toLowerCase() === sha.toLowerCase()) return true;
      if (dh && dh.length === 16 && e.dhash && e.dhash.length === 16 && hexDistance(dh, e.dhash.toLowerCase()) <= MAX_DIST) return true;
    }
    return false;
  }
  // photos = [{sha, dhash, file}|null, ...]; returns true if any photo was used before
  function checkDuplicates(log, p1, p2) {
    let dup = false;
    if (p1 && (p1.sha || p1.dhash)) dup = alreadyLogged(log, p1.sha, p1.dhash);
    if (p2 && (p2.sha || p2.dhash) && (!p1 || p2.sha !== p1.sha || p2.dhash !== p1.dhash)) { if (alreadyLogged(log, p2.sha, p2.dhash)) dup = true; }
    return dup;
  }
  // new log rows for a successfully saved PDF
  function makeRows(p1, p2, meta) {
    const rows = [], base = { loggedAt: meta.now || new Date().toISOString(), trainingId: meta.trainingId || '', trainingName: meta.trainingName, trainingDate: meta.trainingDate, pdf: meta.pdf || '' };
    if (p1 && (p1.sha || p1.dhash)) rows.push(Object.assign({}, base, { sha: p1.sha, dhash: p1.dhash, file: p1.file }));
    if (p2 && (p2.sha || p2.dhash) && (!p1 || p2.sha !== p1.sha || p2.dhash !== p1.dhash)) rows.push(Object.assign({}, base, { sha: p2.sha, dhash: p2.dhash, file: p2.file }));
    return rows;
  }
  const api = { sha256Hex, dhashFromRGBA, hexDistance, alreadyLogged, checkDuplicates, makeRows, MAX_DIST };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PhotoLog = api;
})(typeof window !== 'undefined' ? window : globalThis);
