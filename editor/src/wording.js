/* wording.js — default notice wording (state.homeText B9..B17). Pure helpers, no DOM; used by wording.html and tests. */
(function (root) {
  'use strict';
  /* key = homeText cell, group = card on the screen, label = what the person sees, hint = where it appears in the notice */
  const FIELDS = [
    { key: 'B9',  group: 'details', label: 'Trainer name & designation', bn: 'প্রশিক্ষকের নাম ও পদবী', hint: 'Used when a training has no Trainer of its own.' },
    { key: 'B10', group: 'details', label: 'Venue',                      bn: 'প্রশিক্ষণের স্থান',       hint: 'Used when a training has no Venue of its own.' },
    { key: 'B11', group: 'details', label: 'Participants',               bn: 'প্রশিক্ষণের অংশগ্রহণকারী', hint: 'Used when a training has no Participants of its own.' },
    { key: 'B12', group: 'details', label: 'Topic',                      bn: 'প্রশিক্ষণের আলোচ্য বিষয়',  hint: 'Used when a training has no Topic of its own.' },
    { key: 'B13', group: 'memo',    label: 'Memo number (স্মারক নং) prefix', bn: 'স্মারক নং', hint: 'The year and month are added automatically after it. A trailing "/" is fine.' },
    { key: 'B14', group: 'head',    label: 'Letterhead line 1 (company name)', bn: '', hint: 'Blue, bold, top of both pages.' },
    { key: 'B15', group: 'head',    label: 'Letterhead line 2 (address)',      bn: '', hint: 'Dark blue, under the company name.' },
    { key: 'B16', group: 'head',    label: 'Letterhead line 3 (tagline)',      bn: '', hint: 'Red, under the address.' },
    { key: 'B17', group: 'foot',    label: 'Footer line (corporate office)',   bn: '', hint: 'Bottom of both pages.' }
  ];
  const KEYS = FIELDS.map(f => f.key);
  const clean = v => String(v == null ? '' : v).replace(/[\r\n]+/g, ' ');           // one line only (a line break would break the page layout)
  /* memo prefix as printed: no trailing "/" or spaces, so the notice never shows "//" */
  const memoPrefix = v => clean(v).replace(/[\s/]+$/, '').replace(/^\s+/, '');
  function get(st) { const h = (st && st.homeText) || {}, o = {}; for (const k of KEYS) o[k] = h[k] == null ? '' : String(h[k]); return o; }
  function set(st, key, value) {
    if (!KEYS.includes(key)) return false;
    st.homeText = st.homeText || {};
    st.homeText[key] = clean(value);
    return true;
  }
  /* which fields differ from a snapshot (used for the "Changed" marks and the Undo button) */
  const changed = (st, snap) => { const g = get(st); return KEYS.filter(k => g[k] !== (snap[k] == null ? '' : snap[k])); };
  const api = { FIELDS, KEYS, clean, memoPrefix, get, set, changed };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WordingStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
