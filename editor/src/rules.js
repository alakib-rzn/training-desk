/* rules.js — Rules editor logic. Times are minutes. 20 slot rows (Excel F5:F24), used rows kept first. */
(function (root) {
  'use strict';
  const ROWS = 20;
  /* r = {slots:[{start,minutes}], dayStart, dayEnd, breakStart, breakEnd, grid}; returns '' or the reason */
  function apply(st, r) {
    const ok = v => Number.isInteger(v) && v >= 0 && v < 1440;
    if (![r.dayStart, r.dayEnd, r.breakStart, r.breakEnd].every(ok)) return 'Enter all times';
    if (r.dayStart >= r.dayEnd) return 'Day start must be before Day end';
    if (r.breakStart > r.breakEnd) return 'The break times are reversed';
    if (!(Number.isInteger(r.grid) && r.grid > 0)) return 'Grid step must be greater than 0';
    const used = r.slots.filter(s => s.start !== null || s.minutes !== null);
    if (!used.length || used.length > ROWS) return 'Enter 1 to 20 slots';
    if (!used.every(s => ok(s.start) && s.minutes > 0)) return 'Enter a time and minutes for every slot';
    const slots = used.map(s => ({ start: s.start, minutes: s.minutes }));
    while (slots.length < ROWS) slots.push({ start: null, minutes: null });
    Object.assign(st.rules, r, { slots });
    return '';
  }
  const api = { apply };
  if (typeof module !== 'undefined') module.exports = api; else root.RulesStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
