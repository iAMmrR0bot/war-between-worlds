/*
 * arcade-abc.js — WAR BETWEEN WORLDS · Arcade · A to Z list with favourite stars (ARCADEABC1, Tom 2026-12-14
 * "Arcade let's make it ABC but with a favorites star button similar to boards to send favorites to the top").
 * The cabinet list reads A to Z by name. Each cabinet gets the Boards star; a starred cabinet moves to the top
 * (starred ones also A to Z). The EFFECTS row stays last. Stored like Boards favourites: on this device, per account,
 * localStorage wbw_arcade_v1[~account] = {"fav":[...]}. Nothing else reads it.
 */
(function (global) {
  'use strict';
  if (global.WBW_ARCADE_ABC) return;
  var doc = global.document;
  var STAR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.75 5.95 6.5.72-4.85 4.4 1.36 6.4L12 17.02l-5.76 3.25 1.36-6.4L2.75 9.47l6.5-.72z"/></svg>';
  var CSS = '#arcade-mount .wbwa-star{flex:0 0 auto;width:44px;height:44px;margin:0 -6px 0 0;display:flex;align-items:center;justify-content:center;border-radius:50%;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
    '#arcade-mount .wbwa-star svg{width:26px;height:26px;display:block;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.9))}' +
    '#arcade-mount .wbwa-star path{fill:rgba(10,13,29,.55);stroke:#f3e2ac;stroke-width:1.6;stroke-linejoin:round}' +
    '#arcade-mount .wbwa-star[aria-pressed="true"] path{fill:#f0c75e;stroke:#5a4517}' +
    '#arcade-mount .wbwa-star:focus-visible{outline:2px solid var(--gold-hi,#f0c75e);outline-offset:-2px}' +
    '#arcade-mount .wbwa-cab .wbwa-cab-best{margin-left:auto}';
  function acct() { try { return typeof ACCOUNT_ID !== 'undefined' && ACCOUNT_ID ? String(ACCOUNT_ID) : ''; } catch (e) { return ''; } }
  function key() { var a = acct(); return 'wbw_arcade_v1' + (a ? '~' + a : ''); }
  function get() { try { var v = JSON.parse(global.localStorage.getItem(key()) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
  function put(v) { try { global.localStorage.setItem(key(), JSON.stringify(v)); } catch (e) { } }
  function favs() { var f = get().fav; return Array.isArray(f) ? f.filter(function (x) { return typeof x === 'string'; }) : []; }
  function nameOf(c) { var n = c.querySelector('.wbwa-cab-name'); return n ? n.textContent.trim() : ''; }
  function idOf(c) { return c.getAttribute('data-ab') || ('cab:' + nameOf(c).toLowerCase()); }
  function isGame(c) { return c.classList.contains('wbwa-cab') && !c.hasAttribute('data-fx') && !!c.querySelector('.wbwa-cab-name'); }
  function star(c, on) {
    var s = c.querySelector(':scope > .wbwa-star');
    if (!s) {
      s = doc.createElement('span'); s.className = 'wbwa-star'; s.setAttribute('role', 'button'); s.setAttribute('tabindex', '0');
      s.setAttribute('aria-label', 'Favourite ' + nameOf(c)); s.innerHTML = STAR_SVG; c.appendChild(s);
    }
    if (s.getAttribute('aria-pressed') !== String(on)) s.setAttribute('aria-pressed', String(on));
  }
  var busy = false;
  function arrange(list) {
    if (busy || !list) return;
    busy = true;
    try {
      var f = favs(), kids = [].map.call(list.children, function(item){
        return item.classList.contains('hb-tile-wrap') ? item.querySelector('.wbwa-cab') || item : item;
      }), cabs = kids.filter(isGame), tail = kids.filter(function (c) { return !isGame(c); });
      cabs.forEach(function (c) { star(c, f.indexOf(idOf(c)) >= 0); });
      var az = function (a, b) { return nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' }); };
      var want = cabs.filter(function (c) { return f.indexOf(idOf(c)) >= 0; }).sort(az)
        .concat(cabs.filter(function (c) { return f.indexOf(idOf(c)) < 0; }).sort(az)).concat(tail);
      var same = want.length === kids.length && want.every(function (c, i) { return c === kids[i]; });
      if (!same) want.forEach(function (c) { list.appendChild(c.closest('.hb-tile-wrap') || c); });
    } finally { busy = false; }
  }
  function toggle(s) {
    var c = s.closest('.wbwa-cab'), list = c && c.closest('.wbwa-cabinets'); if (!c) return;
    var id = idOf(c), v = get(), f = Array.isArray(v.fav) ? v.fav.slice() : [], i = f.indexOf(id);
    if (i >= 0) f.splice(i, 1); else f.push(id);
    v.fav = f; put(v); arrange(list);
    try { s.focus({ preventScroll: true }); c.scrollIntoView({ block: 'nearest' }); } catch (e) { }
  }
  var seen = null, mo = null;
  function place() {
    var host = doc.getElementById('arcade-mount'); if (!host) return;
    var list = host.querySelector('.wbwa-cabinets'); if (!list) return;
    arrange(list);
    if (seen !== list && typeof MutationObserver === 'function') {
      if (mo) mo.disconnect();
      seen = list; mo = new MutationObserver(function () { arrange(list); });
      mo.observe(list, { childList: true });
    }
  }
  function onStar(e) { var s = e.target && e.target.closest ? e.target.closest('#arcade-mount .wbwa-star') : null; return s; }
  function boot() {
    var st = doc.createElement('style'); st.setAttribute('data-fix', 'ARCADEABC1'); st.textContent = CSS; doc.head.appendChild(st);
    global.addEventListener('click', function (e) { var s = onStar(e); if (!s) return; e.preventDefault(); e.stopImmediatePropagation(); toggle(s); }, true);
    global.addEventListener('keydown', function (e) { var s = onStar(e); if (!s || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); e.stopImmediatePropagation(); toggle(s); }, true);
    ['pointerdown', 'mousedown', 'touchstart'].forEach(function (t) { global.addEventListener(t, function (e) { if (onStar(e)) e.stopPropagation(); }, { capture: true, passive: true }); });
    var host = doc.getElementById('arcade-mount');
    if (host && typeof MutationObserver === 'function') new MutationObserver(place).observe(host, { childList: true });
    place();
  }
  global.WBW_ARCADE_ABC = { place: place, favs: favs };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
