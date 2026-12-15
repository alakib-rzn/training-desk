/* backup.js — local backup/restore helpers for Training Desk. */
(function (root) {
  'use strict';
  const VERSION = 1;
  const STATE_KEY = 'trainingdesk_state_v1';
  const PHOTO_KEY = 'trainingdesk_photolog';
  function validateState(state) {
    if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('The backup has no State object.');
    if (!Array.isArray(state.trainings)) throw new Error('The backup’s Trainings list is not valid.');
    if (!Array.isArray(state.holidays || [])) throw new Error('The backup’s Holidays list is not valid.');
    if (!Array.isArray(state.archive || [])) throw new Error('The backup’s Archive list is not valid.');
    return state;
  }
  function validateBackup(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('This file is not a Training Desk Backup JSON.');
    if (data.format !== 'TrainingDeskBackup' || data.version !== VERSION) throw new Error('The backup format/version is not supported.');
    validateState(data.state);
    if (!Array.isArray(data.photoLog)) throw new Error('The backup’s Photo Log list is not valid.');
    return data;
  }
  function makeBackup(state, photoLog, now) {
    validateState(state);
    if (!Array.isArray(photoLog)) throw new Error('The Photo Log list is not valid.');
    return { format: 'TrainingDeskBackup', version: VERSION, createdAt: now || new Date().toISOString(), state, photoLog };
  }
  function restore(data, storage) {
    const b = validateBackup(data);
    const stateJson = JSON.stringify(b.state), photoJson = JSON.stringify(b.photoLog);
    // Keep old values so a quota/error on the second write does not destroy the prior state.
    const oldState = storage.getItem(STATE_KEY), oldPhotos = storage.getItem(PHOTO_KEY);
    storage.setItem(STATE_KEY, stateJson);
    try { storage.setItem(PHOTO_KEY, photoJson); }
    catch (e) {
      try { if (oldState === null) storage.removeItem(STATE_KEY); else storage.setItem(STATE_KEY, oldState); } catch (_) {}
      try { if (oldPhotos === null) storage.removeItem(PHOTO_KEY); else storage.setItem(PHOTO_KEY, oldPhotos); } catch (_) {}
      throw e;
    }
    return { trainings: b.state.trainings.length, archive: (b.state.archive || []).length, photoLog: b.photoLog.length };
  }
  const api = { VERSION, STATE_KEY, PHOTO_KEY, validateState, validateBackup, makeBackup, restore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TrainingDeskBackup = api;
})(typeof window !== 'undefined' ? window : globalThis);
