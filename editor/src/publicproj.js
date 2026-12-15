/* publicproj.js — keeps state.publicCalendar (what the public website shows) in step with the Year plan and the Trainings list.
   This used to happen only in the Admin panel; now it runs on every save, so Admin and Editor can be one.
   It only touches what the Year plan owns (month days of trainings that have a Year row, the schedule list, holidays).
   Other rows (e.g. "Orientation — On Recruitment") and text cells ("Depend on Recruitment") are left exactly as they are. */
(function (root) {
  'use strict';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const norm = v => String(v == null ? '' : v).toLowerCase().replace(/\s+/g, ' ').trim();
  const iso = serial => new Date((Number(serial) - 25569) * 86400000).toISOString().slice(0, 10);
  const two = n => String(n).padStart(2, '0');

  function rebuild(st) {
    const pc = st && st.publicCalendar, y = pc && Number(pc.year);
    const plan = y && st.yearPlans && (st.yearPlans[y] || st.yearPlans[String(y)]);
    if (!pc || !plan || !Array.isArray(st.yearRows) || !Array.isArray(pc.rows)) return false;
    const trainings = new Map((st.trainings || []).map(t => [t.id, t]));
    const live = r => { const t = trainings.get(r.id); return !!t && t.active !== 'No'; };
    const rowsByName = new Map(pc.rows.map(r => [norm(r['Training Name']), r]));
    const yearNames = new Set(); st.yearRows.forEach(r => { yearNames.add(norm(r.name)); if (r.short) yearNames.add(norm(r.short)); });
    const keep = []; let setChanged = false;
    for (const r of pc.rows) {                      // rows of trainings that are now inactive/deleted disappear; all other rows stay
      const n = norm(r['Training Name']);
      const yr = st.yearRows.find(x => norm(x.name) === n);
      if (yr && !live(yr)) { setChanged = true; continue; }
      keep.push(r);
    }
    for (const yr of st.yearRows) {                 // active Year rows without a public row get one
      if (!live(yr) || rowsByName.has(norm(yr.name))) continue;
      const row = { SL: 0, 'Training Name': yr.name, 'Target Group': yr.target || 'Workers', 'Man power': yr.manpower == null ? 30 : yr.manpower, Organizer: yr.organizer || 'Welfare', Frequency: yr.freq || 'Every 1 Month' };
      MON.forEach(m => { row[m] = null; }); row.Remarks = null;
      row._monthStyles = Array.from({ length: 12 }, () => ({ fill: '', color: '', bold: true }));
      keep.push(row); rowsByName.set(norm(yr.name), row); setChanged = true;
    }
    const oldSched = new Map((pc.schedule || []).map(x => [x.date + '|' + x.name, x])), oldHol = new Map((pc.holidays || []).map(h => [h.date, h]));
    const schedule = [];
    for (const yr of st.yearRows) {
      if (!live(yr)) continue;
      const row = rowsByName.get(norm(yr.name)), days = (plan.days && plan.days[yr.id]) || [];
      MON.forEach((m, k) => {
        const d = days[k] || null;
        if (row && (row[m] == null || Number.isInteger(row[m]))) row[m] = d;   // never overwrite text such as "Depend on Recruitment"
        if (d) { const date = y + '-' + two(k + 1) + '-' + two(Number(d)); schedule.push(oldSched.get(date + '|' + yr.name) || { date, name: yr.name }); }
      });
    }
    if (setChanged) keep.forEach((r, i) => { r.SL = i + 1; });   // the user's own SL numbers stay unless rows were added or removed
    schedule.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);   // stable: same-day order follows the Year plan row order
    const holidays = (st.holidays || []).map(h => { const date = iso(h.date); return oldHol.get(date) || { date, name: h.name || '' }; }).filter(h => h.date.startsWith(y + '-'));
    holidays.forEach(h => { const src = (st.holidays || []).find(x => iso(x.date) === h.date); if (src && (src.name || '') !== (h.name || '')) h.name = src.name || ''; });
    const before = JSON.stringify([pc.rows, pc.schedule, pc.holidays]);
    pc.rows = keep; pc.schedule = schedule; pc.holidays = holidays;
    return before !== JSON.stringify([pc.rows, pc.schedule, pc.holidays]);
  }

  /* A training that has no Year row yet (e.g. added on the Trainings page) gets one, so it can be planned and shown. */
  function ensureYearRows(st) {
    if (!st || !Array.isArray(st.trainings) || !Array.isArray(st.yearRows)) return false;
    let changed = false;
    const sl = () => st.yearRows.reduce((m, r) => Math.max(m, Number(r.sl) || 0), 0) + 1;
    for (const t of st.trainings) {
      if (t.active === 'No' || !t.id || st.yearRows.some(r => r.id === t.id)) continue;
      if (!t.added) continue;                        // only trainings the user created through the new-training flow; the 25 seed trainings without a Year row are on purpose
      st.yearRows.push({ id: t.id, sl: sl(), name: t.name, every: 1, first: 0, freq: 'Every 1 Month', committee: false, target: 'Workers', manpower: 30, organizer: 'Welfare', rh: 17.1, short: String(t.name).replace(/\s+Training$/i, '') });
      changed = true;
    }
    for (const r of st.yearRows) {                   // keep names in step when a training is renamed
      const t = st.trainings.find(x => x.id === r.id);
      if (t && t.name && norm(r.name) !== norm(t.name)) { r.name = t.name; changed = true; }
    }
    return changed;
  }
  const api = { rebuild, ensureYearRows };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TDPublic = api;
})(typeof window !== 'undefined' ? window : globalThis);
