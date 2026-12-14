/* glass-dialog.js — accessible shared confirmation / alert dialogs. No business logic. */
(function (global) {
  'use strict';
  let active = null;

  function open(message, options, isConfirm) {
    if (active) active.finish(false);
    const o = options || {};
    const previous = document.activeElement;
    const overlay = document.createElement('div');
    overlay.className = 'gd-overlay';
    overlay.innerHTML = '<section class="gd-panel" role="' + (isConfirm ? 'alertdialog' : 'alertdialog') + '" aria-modal="true" aria-labelledby="gd-title" aria-describedby="gd-message" tabindex="-1">' +
      '<div class="gd-mark" aria-hidden="true">' + (o.icon || (isConfirm ? '✦' : 'ⓘ')) + '</div>' +
      '<h2 id="gd-title"></h2><p id="gd-message"></p><div class="gd-actions"></div></section>';
    const panel = overlay.querySelector('.gd-panel');
    overlay.querySelector('#gd-title').textContent = o.title || (isConfirm ? 'Please confirm' : 'Notice');
    overlay.querySelector('#gd-message').textContent = String(message == null ? '' : message);
    const actions = overlay.querySelector('.gd-actions');
    let settled = false;
    const finish = value => {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKey);
      overlay.classList.remove('is-open');
      setTimeout(() => overlay.remove(), 180);
      if (active && active.overlay === overlay) active = null;
      if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus();
      resolvePromise(value);
    };
    let resolvePromise;
    const promise = new Promise(resolve => { resolvePromise = resolve; });
    const addButton = (label, cls, value) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = cls; b.textContent = label;
      b.addEventListener('click', () => finish(value)); actions.appendChild(b);
      return b;
    };
    if (isConfirm) addButton(o.cancelText || 'Cancel', 'gd-cancel', false);
    const primary = addButton(o.confirmText || (isConfirm ? 'Continue' : 'OK'), 'gd-primary' + (o.danger ? ' danger' : ''), true);
    function onKey(e) {
      if (e.key === 'Escape' && isConfirm) { e.preventDefault(); finish(false); }
      else if (e.key === 'Escape' && !isConfirm) { e.preventDefault(); finish(true); }
      else if (e.key === 'Tab') {
        const buttons = Array.from(actions.querySelectorAll('button'));
        if (!buttons.length) return;
        if (e.shiftKey && document.activeElement === buttons[0]) { e.preventDefault(); buttons[buttons.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === buttons[buttons.length - 1]) { e.preventDefault(); buttons[0].focus(); }
      }
    }
    overlay.addEventListener('click', e => { if (e.target === overlay && isConfirm) finish(false); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
    active = { overlay, finish };
    requestAnimationFrame(() => { overlay.classList.add('is-open'); primary.focus(); });
    return promise;
  }

  global.GlassDialog = {
    confirm: (message, options) => open(message, options, true),
    alert: (message, options) => open(message, options, false)
  };
})(window);
