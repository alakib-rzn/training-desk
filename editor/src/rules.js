/* rules.js — Rules editor logic. Times are minutes. 20 slot rows (Excel F5:F24), used rows kept first. */
(function (root) {
  'use strict';
  const ROWS = 20;
  /* r = {slots:[{start,minutes}], dayStart, dayEnd, breakStart, breakEnd, grid}; returns '' or the reason */
  function apply(st, r) {
    const ok = v => Number.isInteger(v) && v >= 0 && v < 1440;
    if (![r.dayStart, r.dayEnd, r.breakStart, r.breakEnd].every(ok)) return 'সব সময় দিন';
    if (r.dayStart >= r.dayEnd) return 'Day start অবশ্যই Day end-এর আগে হবে';
    if (r.breakStart > r.breakEnd) return 'Break-এর সময় উল্টো';
    if (!(Number.isInteger(r.grid) && r.grid > 0)) return 'Grid step ০-এর বেশি দিন';
    const used = r.slots.filter(s => s.start !== null || s.minutes !== null);
    if (!used.length || used.length > ROWS) return 'Slot ১ থেকে ২০টি দিন';
    if (!used.every(s => ok(s.start) && s.minutes > 0)) return 'প্রতি slot-এ সময় ও মিনিট দিন';
    const slots = used.map(s => ({ start: s.start, minutes: s.minutes }));
    while (slots.length < ROWS) slots.push({ start: null, minutes: null });
    Object.assign(st.rules, r, { slots });
    return '';
  }
  const api = { apply };
  if (typeof module !== 'undefined') module.exports = api; else root.RulesStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
