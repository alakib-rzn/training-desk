/* planner.js — compact Planner screen: month calendar (default) + one-line list + bottom sheets. All calculations come from engine.js / freetime.js (verified against Excel). */
(function () {
  'use strict';
  const PE = window.PlannerEngine, FT = window.FreeTimeCalc, st = window.DEMO_STATE;
  const $ = id => document.getElementById(id);
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const iso = s => { const t = PE.serialToYMD(s); return t.y + '-' + String(t.m).padStart(2, '0') + '-' + String(t.d).padStart(2, '0'); };
  const fromIso = v => { if (!v) return null; const p = v.split('-').map(Number); return PE.ymdToSerial(p[0], p[1], p[2]); };
  const toTime = m => (m === null || m === undefined || m === '' ? '' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
  const fromTime = v => { if (!v) return null; const p = v.split(':').map(Number); return p[0] * 60 + p[1]; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isNum = v => typeof v === 'number' && isFinite(v);
  const dayLong = s => PE.dayName(s).slice(0, 3) + ' ' + PE.ddmmyyyy(s);
  let plan, view = 'cal', filter = 'all', query = '', sheetKind = null, sheetArg = null;
  const todaySerial = (() => { const d = new Date(); return PE.ymdToSerial(d.getFullYear(), d.getMonth() + 1, d.getDate()); })();

  function recalc() {
    st.homeText = st.homeText || {}; st.homeText.B20 = FT.monthText(st.homeMonth);
    st.pins = st.pins || [];
    plan = PE.computePlan(st);
    render();
    if (sheetKind === 'day') renderDaySheet(); else if (sheetKind === 'edit') renderEditInfo();
  }
  const visibleRows = () => plan.rows.map((r, i) => [r, i]).filter(x => x[0].B !== '');
  function toast(t) { const el = $('closemsg'); el.textContent = t; el.classList.add('show'); }
  $('closemsg').addEventListener('click', () => $('closemsg').classList.remove('show'));

  /* ---------- header / stats ---------- */
  function renderStats() {
    const h = plan.home, chips = [
      ['Active ' + h.active], ['Days ' + h.workingDays], ['Capacity ' + h.capacity, h.fits === 'YES' ? 'good' : 'bad'],
      ['AUTO ' + h.auto], ['MANUAL ' + h.manual], ['NO SLOT ' + h.noSlot, h.noSlot ? 'bad' : ''], ['Conflicts ' + h.conflicts, h.conflicts ? 'bad' : 'good']];
    $('stats').innerHTML = chips.map(c => '<span class="chip ' + (c[1] || '') + '">' + esc(c[0]) + '</span>').join('') + (h.fits === 'YES' ? '' : '<span class="chip bad">' + esc(h.fits) + '</span>');
  }

  /* ---------- scope: which trainings are planned this month ---------- */
  function renderScope() {
    const s = plan.scope, el = $('scope'); if (!s || !el) return;
    const name = FT.monthText(st.homeMonth), cur = s.mode;
    let text;
    if (s.fallback) text = 'No yearly list found, so all active trainings are shown.';
    else if (cur === 'due') text = s.due + ' due in ' + name + ' (by frequency)' + (s.notDue ? ' · ' + s.notDue + ' not due' : '') + (s.missingFromYear ? ' · ' + s.missingFromYear + ' active but not in the Year list' : '');
    else text = 'All ' + plan.home.active + ' active trainings, frequency ignored';
    const dm = st.dates === 'calendar' ? 'calendar' : 'auto', c = s.calendar || {};
    let dtext = '';
    if (dm === 'calendar') dtext = c.used + ' date(s) from the ' + s.info.year + ' Year plan';
    el.innerHTML = '<div class="seg2" role="group" aria-label="Which trainings"><button type="button" data-s="due" class="' + (cur === 'due' ? 'on' : '') + '">Due this month</button><button type="button" data-s="all" class="' + (cur === 'all' ? 'on' : '') + '">All active</button></div>' +
      '<div class="seg2" role="group" aria-label="Where dates come from"><button type="button" data-dm="auto" class="' + (dm === 'auto' ? 'on' : '') + '">Auto dates</button><button type="button" data-dm="calendar" class="' + (dm === 'calendar' ? 'on' : '') + '">My calendar</button></div>' +
      '<small>' + esc(text) + (dtext ? ' · ' + esc(dtext) : '') + '</small>';
  }
  $('scope').addEventListener('click', e => {
    const b = e.target.closest('button[data-s]'), d = e.target.closest('button[data-dm]');
    if (b) st.scope = b.dataset.s; else if (d) st.dates = d.dataset.dm; else return;
    closeSheet(); recalc();
  });
  const srcLabel = r => (r.cal ? 'CALENDAR' : r.S);
  $('mpick').addEventListener('change', e => { const p = e.target.value.split('-').map(Number); if (p.length === 2 && p[0] && p[1]) { st.homeMonth = PE.ymdToSerial(p[0], p[1], 1); closeSheet(); recalc(); } });

  /* ---------- calendar view ---------- */
  function byDate() {
    const m = new Map();
    visibleRows().forEach(([r, i]) => { if (r.C === 'Yes' && isNum(r.N) && (r.S === 'AUTO' || r.S === 'MANUAL')) { if (!m.has(r.N)) m.set(r.N, []); m.get(r.N).push(i); } });
    for (const a of m.values()) a.sort((x, y) => (plan.rows[x].P || 0) - (plan.rows[y].P || 0));
    return m;
  }
  function renderCalendar() {
    const t = PE.serialToYMD(st.homeMonth), ms = PE.ymdToSerial(t.y, t.m, 1), len = PE.ymdToSerial(t.y, t.m + 1, 1) - ms;
    const cal = PE.makeCalendar(st.holidays), map = byDate(), lead = PE.weekday(ms) % 7;      // Saturday = column 0, Friday = column 6
    const out = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d, k) => '<div class="dow' + (k === 6 ? ' f' : '') + '">' + d + '</div>');
    for (let k = 0; k < lead; k++) out.push('<div class="day blank"></div>');
    let inMonth = 0;
    for (let d = 0; d < len; d++) {
      const s = ms + d, rows = map.get(s) || [], off = cal.isOff(s), reason = off && PE.weekday(s) !== 6 ? cal.reason(s) : '';
      inMonth += rows.length;
      const dots = rows.map(i => '<span class="dot ' + (plan.rows[i].Z === 1 ? 'bad' : plan.rows[i].S) + '"></span>').join('');
      const names = rows.slice(0, 3).map(i => '<span class="nm ' + (plan.rows[i].Z === 1 ? 'bad' : plan.rows[i].S) + '">' + esc(PE.hhmm(plan.rows[i].P)) + ' ' + esc(plan.rows[i].B) + '</span>').join('') + (rows.length > 3 ? '<span class="nm">+' + (rows.length - 3) + ' more</span>' : '');
      out.push('<button class="day' + (off ? ' off' : '') + (s === todaySerial ? ' today' : '') + '" data-d="' + s + '" aria-label="' + esc(dayLong(s)) + '">' +
        '<span class="n">' + (d + 1) + '</span>' + (rows.length ? '<span class="cnt">' + rows.length + '</span>' : '') + (reason ? '<span class="h">' + esc(reason) + '</span>' : '') + names + '<span class="dots">' + dots + '</span></button>');
    }
    const outside = visibleRows().filter(([r]) => r.C === 'Yes' && isNum(r.N) && (r.N < ms || r.N >= ms + len)).length;
    const none = visibleRows().filter(([r]) => r.C === 'Yes' && !isNum(r.N)).length;
    $('main').innerHTML = '<div class="cal">' + out.join('') + '</div>' +
      '<div class="legend"><span><i style="background:var(--auto)"></i>AUTO</span><span><i style="background:var(--man)"></i>MANUAL</span><span><i style="background:var(--warn)"></i>Conflict</span><span>Tap a day to see / add trainings</span></div>' +
      (outside || none ? '<div class="note">' + (outside ? outside + ' pinned outside this month. ' : '') + (none ? none + ' without a date (NO SLOT). ' : '') + '<a href="#" id="toList">Open list</a></div>' : '');
    const tl = $('toList'); if (tl) tl.onclick = e => { e.preventDefault(); setView('list'); };
  }

  /* ---------- list view ---------- */
  const matches = (r, i) => {
    if (filter === 'auto' && !(r.C === 'Yes' && r.S === 'AUTO')) return false;
    if (filter === 'manual' && !(r.C === 'Yes' && r.S === 'MANUAL')) return false;
    if (filter === 'conf' && !(r.Z === 1 || r.S === 'NO SLOT')) return false;
    if (filter === 'off' && r.C === 'Yes') return false;
    return !query || String(r.B).toLowerCase().includes(query.toLowerCase());
  };
  function listRowsHtml() {
    const rows = visibleRows().filter(x => matches(x[0], x[1])).sort((a, b) => ((isNum(a[0].N) ? a[0].N : 9e9) - (isNum(b[0].N) ? b[0].N : 9e9)) || ((a[0].P || 0) - (b[0].P || 0)));
    if (!rows.length) return '<div class="note">Nothing matches.</div>';
    return rows.map(([r, i]) => {
      const cls = ['lr']; if (r.C !== 'Yes') cls.push('inactive'); else if (r.S === 'MANUAL') cls.push('manual'); if (r.Z === 1) cls.push('conflict');
      const d = isNum(r.N) ? '<b>' + PE.dayName(r.N).slice(0, 3) + ' ' + PE.ddmm(r.N).slice(0, 2) + '</b>' + PE.ddmm(r.N) : '<b>—</b>';
      const time = r.R === '' ? '' : r.R.replace(' - ', '–');
      return '<button class="' + cls.join(' ') + '" data-i="' + i + '"><span class="d">' + d + '</span><span class="t">' + esc(r.B) + '<small>' + esc(time) + (r.Z === 1 ? ' · ⚠ ' + esc(r.V) : '') + '</small></span><span class="badge ' + (r.cal ? 'MANUAL' : r.S) + '">' + srcLabel(r) + '</span></button>';
    }).join('');
  }
  function renderList() {
    const f = [['all', 'All'], ['auto', 'AUTO'], ['manual', 'MANUAL'], ['conf', 'Conflicts'], ['off', 'Not planned']];
    $('main').innerHTML = '<div class="tools"><input id="q" type="search" placeholder="🔍 Search training…" value="' + esc(query) + '"><div class="fchips">' +
      f.map(x => '<button data-f="' + x[0] + '" class="' + (filter === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div></div><div id="rows">' + listRowsHtml() + '</div>';
    $('q').addEventListener('input', e => { query = e.target.value; $('rows').innerHTML = listRowsHtml(); });
    $('main').querySelector('.fchips').onclick = e => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.f; renderList(); };
  }
  function render() {
    const t = PE.serialToYMD(st.homeMonth); $('mtext').textContent = MONTHS[t.m - 1] + ' ' + t.y;
    renderStats(); renderScope();
    { const mp = $('mpick'); if (mp) mp.value = t.y + '-' + String(t.m).padStart(2, '0'); }
    if (view === 'cal') renderCalendar(); else if (!document.getElementById('q')) renderList(); else $('rows').innerHTML = listRowsHtml();
  }
  function setView(v) {
    view = v; $('vCal').classList.toggle('on', v === 'cal'); $('vList').classList.toggle('on', v === 'list');
    if (v === 'cal') renderCalendar(); else renderList();
  }
  $('vCal').onclick = () => setView('cal'); $('vList').onclick = () => setView('list');
  $('main').addEventListener('click', e => {
    const d = e.target.closest('.day[data-d]'); if (d) { openDay(+d.dataset.d); return; }
    const r = e.target.closest('.lr[data-i]'); if (r) openEdit(+r.dataset.i);
  });
  const step = n => { const t = PE.serialToYMD(st.homeMonth); st.homeMonth = PE.ymdToSerial(t.y, t.m + n, 1); closeSheet(); recalc(); };
  $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);

  /* ---------- bottom sheet ---------- */
  function openSheet(kind, arg) {
    sheetKind = kind; sheetArg = arg; const sh = $('sheet'), sc = $('scrim');
    sh.hidden = false; sc.hidden = false; void sh.offsetWidth; sh.classList.add('open'); sc.classList.add('open'); sh.scrollTop = 0;
  }
  function closeSheet() {
    if (!sheetKind) return; sheetKind = null; const sh = $('sheet'), sc = $('scrim'); sh.classList.remove('open'); sc.classList.remove('open');
    setTimeout(() => { if (!sheetKind) { sh.hidden = true; sc.hidden = true; } }, 350);
  }
  $('scrim').addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

  /* day sheet: what is on that day + free time + pin a training here */
  function openDay(s) { sheetArg = s; renderDaySheet(true); openSheet('day', s); }
  function renderDaySheet(first) {
    const s = sheetArg, map = byDate(), rows = map.get(s) || [], cal = PE.makeCalendar(st.holidays);
    const fd = FT.freeDay(plan, st, s);
    const opts = visibleRows().filter(([r]) => r.C === 'Yes' && !(isNum(r.N) && r.N === s)).sort((a, b) => String(a[0].B).localeCompare(String(b[0].B)));
    $('sheetBody').innerHTML = '<h2>' + esc(PE.dayName(s) + ' ' + PE.ddmmyyyy(s)) + '</h2><div class="sub">' + (cal.isOff(s) ? '⛔ Off day: ' + esc(cal.reason(s)) : rows.length + ' training(s) · max ' + esc(st.maxPerDay) + '/day') + '</div>' +
      rows.map(i => { const r = plan.rows[i]; return '<button class="item' + (r.Z === 1 ? ' bad' : '') + '" data-i="' + i + '"><span class="tm">' + esc(r.R.replace(' - ', '–')) + '</span><span class="nmx">' + esc(r.B) + '</span><span class="badge ' + (r.cal ? 'MANUAL' : r.S) + '">' + srcLabel(r) + '</span>' + (r.Z === 1 ? '<span class="msg2">⚠ ' + esc(r.V) + '</span>' : '') + '</button>'; }).join('') +
      '<div class="free">' + esc(fd.message) + '</div>' +
      '<div class="pinrow"><label class="sub">Pin a training to this day (MANUAL)</label><select id="pinSel"><option value="">— choose training —</option>' + opts.map(([r, i]) => '<option value="' + i + '">' + esc(r.B) + '</option>').join('') + '</select></div>' +
      '<div class="row2"><button id="dayClose">Close</button></div>';
    $('sheetBody').querySelectorAll('.item').forEach(b => b.onclick = () => openEdit(+b.dataset.i));
    $('pinSel').onchange = e => { const i = +e.target.value; if (e.target.value === '') return; const pin = st.pins[i] = st.pins[i] || {}; pin.date = s; pin.startMin = null; recalc(); };
    $('dayClose').onclick = closeSheet;
  }

  /* edit sheet: one training */
  function openEdit(i) {
    sheetArg = i; const r = plan.rows[i], pin = st.pins[i] || {};
    $('sheetBody').innerHTML = '<h2>' + esc(r.B) + '</h2><div id="esInfo"></div>' +
      '<div class="fld"><label>Active<select data-f="active"><option' + (r.C === 'Yes' ? ' selected' : '') + '>Yes</option><option' + (r.C !== 'Yes' ? ' selected' : '') + '>No</option></select></label>' +
      '<label>Duration (min)<input data-f="dur" type="number" min="5" step="5" placeholder="60" value="' + esc(st.trainings[i].duration === null || st.trainings[i].duration === '' ? '' : st.trainings[i].duration) + '"></label>' +
      '<label>MANUAL date<input data-f="date" type="date" value="' + (pin.date ? iso(pin.date) : '') + '"></label>' +
      '<label>Start time<input data-f="start" type="time" value="' + toTime(pin.startMin) + '"></label></div>' +
      '<div class="row2"><button id="unpin">↩ Back to AUTO</button><button id="eClose" class="primary">Done</button></div>';
    $('sheetBody').querySelectorAll('[data-f]').forEach(el => el.addEventListener('change', () => {
      const f = el.dataset.f, p = st.pins[i] = st.pins[i] || {};
      if (f === 'active') st.trainings[i].active = el.value;
      else if (f === 'dur') st.trainings[i].duration = el.value === '' ? null : Number(el.value);
      else if (f === 'date') { p.date = fromIso(el.value); if (!p.date) p.startMin = null; }
      else if (f === 'start') p.startMin = fromTime(el.value);
      recalc();
    }));
    $('unpin').onclick = () => { st.pins[i] = { date: null, startMin: null, frozenDur: null }; recalc(); openEdit(i); };
    $('eClose').onclick = closeSheet;
    renderEditInfo(); openSheet('edit', i);
  }
  function renderEditInfo() {
    const i = sheetArg, r = plan.rows[i], el = $('esInfo'); if (!el) return;
    const when = isNum(r.N) ? dayLong(r.N) + (r.R ? ' · ' + r.R.replace(' - ', '–') : '') : 'No date yet';
    el.innerHTML = '<div class="sub">' + esc(when) + ' · <span class="badge ' + (r.cal ? 'MANUAL' : r.S) + '">' + srcLabel(r) + '</span>' + (isNum(r.T) ? ' · notice ' + PE.ddmm(r.T) : '') + '</div>' + (r.cal ? '<div class="sub">This date comes from your Year plan calendar. To change it for good, edit it in Year; to move it only here, pick a MANUAL date below.</div>' : '') + (r.V ? '<div class="status ' + (r.V.slice(0, 2) === 'OK' ? 'ok' : 'bad') + '">' + esc(r.V) + '</div>' : '');
  }

  /* ---------- tools sheet: settings + Close month + Freeze ---------- */
  let advOpen = false;
  $('toolsBtn').onclick = () => {
    $('sheetBody').innerHTML = '<h2>Tools</h2><div class="sub">' + esc(FT.monthText(st.homeMonth)) + '</div>' +
      '<div class="row2"><button id="freeze">❄ Freeze month</button><button id="unfreeze">🔓 Unfreeze</button></div>' +
      '<div class="row2"><button id="close" class="primary">📦 Close month</button></div>' +
      '<details class="adv"' + (advOpen ? ' open' : '') + '><summary>⚙ Advanced settings</summary>' +
      '<div class="sub">You normally do not need to change these. Defaults: Max/day 2, Rotation 0, Repeat-check 3.</div>' +
      '<div class="fld"><label class="full">Max trainings per day<input id="maxPerDay" type="number" min="1" max="10" value="' + esc(st.maxPerDay) + '"><small>Auto dates never put more than this many trainings on one day.</small></label>' +
      '<label class="full">Rotation shift<input id="shift" type="number" min="0" max="500" value="' + esc(st.shift) + '"><small>Changes which trainings come first in the monthly order. Leave 0 unless the order looks wrong.</small></label>' +
      '<label class="full">Repeat-check months<input id="windowMonths" type="number" min="0" max="24" value="' + esc(st.windowMonths) + '"><small>Warns if a training lands on the same date as in the last N months. 0 = no warning.</small></label></div>' +
      '<div class="row2"><button id="advReset" type="button">↺ Back to defaults</button></div></details>';
    const advEl = document.querySelector('#sheetBody details.adv'); if (advEl) advEl.addEventListener('toggle', () => { advOpen = advEl.open; });
    ['maxPerDay', 'shift', 'windowMonths'].forEach(k => $(k).addEventListener('change', e => { st[k] = Math.max(0, Number(e.target.value) || 0); if (k === 'maxPerDay') st[k] = Math.max(1, st[k]); recalc(); }));
    $('advReset').onclick = () => { st.maxPerDay = 2; st.shift = 0; st.windowMonths = 3; $('maxPerDay').value = 2; $('shift').value = 0; $('windowMonths').value = 3; recalc(); toast('Advanced settings reset to defaults'); };
    $('close').onclick = doClose; $('freeze').onclick = doFreeze; $('unfreeze').onclick = doUnfreeze;
    openSheet('tools');
  };
  const msg = t => { closeSheet(); toast(t); };
  /* Close month = ArchiveTools.CloseMonth: replace this month's Archive rows, then optionally move to the next month */
  async function doClose() {
    const AT = window.ArchiveTools;
    const cover = window.HolidayStore ? window.HolidayStore.coverage(st, st.homeMonth) : '';
    if (cover && !await GlassDialog.confirm(cover + '\n\nContinue anyway?', { title: 'Holiday coverage warning', confirmText: 'Continue', danger: true, icon: '⚠️' })) return;
    const pv = AT.preview(st, plan), label = AT.label(pv.monthStart);
    if (!pv.count) { msg('Nothing to archive for ' + label + '.'); return; }
    if (!await GlassDialog.confirm('Close ' + label + ' and save ' + pv.count + ' trainings to the Archive?\n\nIMPORTANT: if this month already exists in the Archive (' + pv.replacing + ' rows), those rows will be REPLACED by the current Planner rows. Other months stay unchanged. Please confirm the Planner is complete.', { title: 'Close month and archive', confirmText: 'Close month', danger: true, icon: '📦' })) return;
    const r = AT.closeMonth(st, plan);
    if (!r.ok) { msg('⚠ ' + r.message); return; }
    let text = '✔ ' + r.message;
    if (await GlassDialog.confirm(r.archived + ' trainings archived for ' + label + '.\n\nClear the MANUAL pins and duration overrides, then move to the next month?', { title: 'Move to next month?', confirmText: 'Next month', icon: '➡️' })) { AT.nextMonth(st); text += ' Now planning ' + FT.monthText(st.homeMonth) + ' (all AUTO).'; }
    recalc(); msg(text);
  }
  async function doFreeze() {
    const FZ = window.FreezeTools;
    const cover = window.HolidayStore ? window.HolidayStore.coverage(st, st.homeMonth) : '';
    if (cover && !await GlassDialog.confirm(cover + '\n\nContinue anyway?', { title: 'Holiday coverage warning', confirmText: 'Continue', danger: true, icon: '⚠️' })) return;
    const pv = FZ.preview(st, plan);
    if (!pv.count) { msg('There are no AUTO trainings to freeze.'); return; }
    if (!await GlassDialog.confirm('Freeze ' + pv.count + ' AUTO trainings at their current date and time?\n\nThey become MANUAL (pinned) until you run Unfreeze.\nDo this AFTER printing, then add the management dates.', { title: 'Freeze this month', confirmText: 'Freeze', icon: '❄️' })) return;
    const r = FZ.freezeMonth(st, plan); if (!r.ok) { msg('⚠ ' + r.message); return; }
    recalc(); msg('❄ ' + r.n + ' trainings frozen. Conflict warnings now: ' + r.conflicts + '.' + (r.differentDuration.length ? ' Different scheduled duration (printed END time kept): ' + r.differentDuration.join(', ') + '.' : ''));
  }
  async function doUnfreeze() {
    const FZ = window.FreezeTools, cnt = FZ.logCount(st);
    if (!cnt) { msg('Nothing is frozen.'); return; }
    if (!await GlassDialog.confirm('Unfreeze ' + cnt + ' trainings?\nEach returns to AUTO only if AUTO gives the same date and start time as when frozen; otherwise it stays pinned.', { title: 'Unfreeze trainings', confirmText: 'Unfreeze', icon: '🔓' })) return;
    const r = FZ.unfreezeMonth(st); if (!r.ok) { msg('⚠ ' + r.message); return; }
    recalc(); msg('🔓 ' + r.back + ' returned to AUTO with the same date and time. ' + r.stay + ' stay pinned because AUTO would have moved them' + (r.stay ? ': ' + r.stayNames.join(', ') : '') + '. ' + r.edited + ' edited by you after freezing (kept as you set). ' + r.orphans + ' log record(s) not matched (kept). Conflict warnings now: ' + r.conflicts + '.');
  }
  recalc();
})();
