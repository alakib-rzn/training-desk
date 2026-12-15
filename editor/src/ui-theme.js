/* ui-theme.js — runs in <head> BEFORE any CSS paints. Applies the saved Light/Dark choice (default = follow the device).
   Shared by login, editor screens, public site and admin. No data, no network. */
(function () {
  'use strict';
  var KEY = 'td_theme';
  function get() { try { var t = localStorage.getItem(KEY); return t === 'light' || t === 'dark' ? t : 'auto'; } catch (e) { return 'auto'; } }
  function apply(t) {
    var r = document.documentElement;
    if (t === 'light' || t === 'dark') r.setAttribute('data-theme', t); else r.removeAttribute('data-theme');
    var dark = t === 'dark' || (t !== 'light' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    r.style.colorScheme = (t === 'light' || t === 'dark') ? t : 'light dark';
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', dark ? '#070b16' : '#eef2fa');
  }
  function set(t) { try { if (t === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch (e) {} apply(t); try { window.dispatchEvent(new CustomEvent('td-theme', { detail: t })); } catch (e) {} }
  window.TDTheme = { get: get, set: set, apply: apply, cycle: function () { var n = { auto: 'light', light: 'dark', dark: 'auto' }[get()]; set(n); return n; } };
  try { var cs = document.createElement('meta'); cs.name = 'color-scheme'; cs.content = 'light dark'; document.head.appendChild(cs); } catch (e) {}
  apply(get());
  document.addEventListener('DOMContentLoaded', function () { apply(get()); });
  if (window.matchMedia) { try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () { apply(get()); }); } catch (e) {} }
})();
