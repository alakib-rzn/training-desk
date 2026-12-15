/* trainings.js — add / rename / remove with permanent IDs (port of ArchiveTools.bas HandleTrainingNameChanges). */
(function (root) {
  'use strict';
  const MAX = 500, blank = v => v == null || String(v).trim() === '';
  const serial = id => { const m = /^(?:TRN-)?(\d+)$/i.exec(String(id || '').trim()); return m ? +m[1] : 0; };
  const fmt = n => 'TRN-' + String(n).padStart(6, '0');
  const maxSerial = st => Math.max(0, ...[...st.trainings, ...(st.idRegistry || []), ...(st.archive || [])].map(x => serial(x && x.id)));
  function record(st, id, name, status) {
    const reg = st.idRegistry || (st.idRegistry = []);
    let e = reg.find(x => x.id === id);
    if (!e) reg.push(e = { id, name: '', status });
    if (name) e.name = name;
    e.status = status;
  }
  /* set the name of row i; blank name retires the ID and empties the row (and its pin) */
  function setName(st, i, name) {
    const t = st.trainings[i] || (st.trainings[i] = {}), nm = String(name || '').trim();
    if (!nm) {
      if (t.id) record(st, t.id, '', 'RETIRED');
      st.trainings[i] = { id: '', name: '' };
      if (st.pins) st.pins[i] = null;
      return null;
    }
    const old = (st.idRegistry || []).find(x => x.id === t.id);
    if (!serial(t.id) || (old && old.status === 'RETIRED')) t.id = fmt(maxSerial(st) + 1);
    t.name = nm;
    record(st, t.id, nm, 'ACTIVE');
    return t.id;
  }
  function add(st, name) {
    if (blank(name)) return -1;
    let i = st.trainings.findIndex(t => !t || blank(t.name));
    if (i < 0) i = st.trainings.length;
    if (i >= MAX) return -1;
    st.trainings[i] = { id: '', name: '', active: 'Yes', duration: 60, D: '', F: '', G: '', H: '', I: '', added: true };   // 'added': publicproj.js gives it a Year row
    if (st.pins) st.pins[i] = null;
    setName(st, i, name);
    return i;
  }
  const api = { add, setName, MAX };
  if (typeof module !== 'undefined') module.exports = api; else root.TrainingsStore = api;
})(typeof window !== 'undefined' ? window : globalThis);
