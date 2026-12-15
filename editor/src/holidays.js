/* holidays.js — Holidays editor logic. Holidays!A5:A204 = 200 rows; coverage warning = ArchiveTools.ConfirmHolidayCoverage. */
(function (root) {
  'use strict';
  const MAX = 200;
  const year = s => new Date((Math.floor(s) - 25569) * 86400000).getUTCFullYear();
  /* returns '' on success, else the reason */
  function add(st, date, name) {
    if (!date) return 'Enter a date';
    if (st.holidays.some(h => Math.floor(h.date) === date)) return 'This date already exists';
    if (st.holidays.length >= MAX) return 'Maximum 200';
    st.holidays.push({ date, name: String(name || '').trim() || 'Factory Off' });
    st.holidays.sort((a, b) => a.date - b.date);
    return '';
  }
  function remove(st, date) { st.holidays = st.holidays.filter(h => h.date !== date); }
  function coverage(st, target) {
    if (!st.holidays.length) return 'No holiday dates are loaded.';
    const last = year(Math.max(...st.holidays.map(h => h.date)));
    return year(target) <= last ? '' : `Holiday coverage currently ends in ${last}. ${year(target)} holidays have not been loaded.`;
  }
  const api = { add, remove, coverage };
  if (typeof module !== 'undefined') module.exports = api; else root.HolidayStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
