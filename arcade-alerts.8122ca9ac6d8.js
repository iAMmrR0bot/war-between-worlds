/*! ARCADEONLINE2 HOMEBUNDLE1 — online Arcade games that wait on you: a count on the in-war Arcade button,
   and opening a game from a push alert. Branch only.
   ARCADEONLINE4 (Tom 2026-12-13): nothing on Home. Arcade games show only inside the Arcade tab, and the Arcade
   button and tab carry a red count of games waiting on you.
   WORDSONLINE1 (Tom 2026-12-13 "Build Words online"): a Words game opens from an alert too, and the Words cabinet
   carries its own count.
   ARCADEONLINE5 (Tom 2026-12-13 "Add Arcade button"): Home's top bar gets the Arcade button with the same count;
   it opens the whole Arcade over Home.
   FIX100_ARCADE_DUO (Tom 2026-12-14 "Add connect four and hangman with online and chat"): Connect Four and Hangman
   games open from an alert in their own screen (WBW_DUO_OPEN).
   CHATX2 (Tom 2026-12-14 "there should only be an x mid arcade game"): the plain overlay a game falls back to when the
   Arcade can't open over Home gets the same X. With a chat open the X closes the chat (arcade-chat CHATX1);
   otherwise it closes the game and the overlay.
   FIX7_ARCADE401 (Tom 2026-12-14 "Fix all"): the Arcade list refreshes an expired sign-in once and retries.
   ARCADEPILL1 (Tom 2026-12-15): each Arcade tile's count is a small round badge in the tile's top-left corner.
   ARCADEYT1 (Tom 2026-12-14 "At top of arcade, we should be able to click YOUR TURN at the top which opens up the lobby of
   arcade games where it is your turn"): the top of the Arcade list gets a YOUR TURN bar with the same red count, shown
   only while an online game waits on you. A tap opens the list of those games (your move first, oldest clock first,
   then challenges to answer); a tap on one opens that game, the same way a push alert does. */
(function (global) {
  'use strict';
  var R = global.WBW_ARCADE_BOARDS;
  if (!R || !R.pvp || global.WBW_ARCADE_ALERTS) return;
  var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  var off = false, busy = null, last = [], timer = null, pending = null, raf = 0;
  var CSS = '.ah-badge[hidden]{display:none!important}#arcade-mount .wbwa-cab[data-ab]{position:relative}' + 'header.top > #btn-arcade-head > .ah-badge{position:absolute!important;top:-7px!important;right:-7px!important;left:auto!important;bottom:auto!important;margin:0!important;z-index:2;min-width:20px;height:20px;padding:0 6px;box-sizing:border-box;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;background:#a33c2a!important;color:#fff3d6!important;font:bold 12px/1 var(--font-body)!important;letter-spacing:0!important;text-transform:none!important;box-shadow:0 1px 0 #000,0 0 0 1.5px rgba(10,13,29,.9);pointer-events:none}' +
    // ARCADEPILL1 (Tom 2026-12-15 "Alert over words with generals looks terrible"): the menu tiles' span rule (MENUFIX1) stretched the
    // tile count into a full-width bar over the tile's top edge. Now a small round red count, the same as the YOUR TURN bar's,
    // tucked inside the tile's top-left corner, clear of the star and the icon.
    '#arcade-mount .wbwa-cab[data-ab] > .ah-badge{position:absolute!important;top:4px!important;left:4px!important;right:auto!important;bottom:auto!important;margin:0!important;z-index:2;width:auto!important;min-width:18px;height:18px;padding:0 4px;box-sizing:border-box;border-radius:9px;display:inline-flex!important;align-items:center;justify-content:center;text-align:center;background:#a33c2a!important;color:#fff3d6!important;font:bold 11px/1 var(--font-body,Georgia,serif)!important;letter-spacing:0!important;text-transform:none!important;box-shadow:0 1px 0 #000,0 0 0 1.5px rgba(10,13,29,.9);pointer-events:none}#arcade-mount .wbwa-cab[data-ab] > .ah-badge[hidden]{display:none!important}' +
    '.ah-ov{position:fixed;inset:0;z-index:85;display:flex;flex-direction:column;background:linear-gradient(180deg,#141a33,#0a0d1d);padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)}' +
    '.ah-ov > .ah-host{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;overflow:hidden}' +
    '#btn-arcade-head{position:relative;overflow:visible}' +
    'body:not(.hx-gs):has(#screen-home:not(.hidden)) header.top > #btn-arcade-head{display:inline-flex;align-items:center;justify-content:center}' +
    // Home's top bar now holds four square buttons, so all four take the in-war bar's 40px size
    'body:not(.hx-gs):has(#screen-home:not(.hidden)) header.top{gap:5px}' +
    'body:not(.hx-gs):has(#screen-home:not(.hidden)) header.top > :is(#btn-profile-head,#btn-msg-head,#btn-arcade-head,#btn-mute,#hb-menu){box-sizing:border-box;width:40px!important;min-width:40px!important;max-width:40px;height:40px!important;min-height:40px!important;padding:0!important;display:inline-flex;align-items:center;justify-content:center;flex:0 0 40px}' +
    'body:not(.hx-gs):has(#screen-home:not(.hidden)) header.top > :is(#btn-profile-head,#btn-arcade-head,#btn-mute,#hb-menu) .ic-svg{width:20px;height:20px}' +
    'body:not(.hx-gs):has(#screen-home:not(.hidden)) header.top > #btn-profile-head > :not(svg){display:none!important}' +
    '.ah-arc > #page-arcade{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}' +
    '.ah-ov > .ah-arc-head{display:flex;align-items:center;justify-content:space-between;padding:9px 12px;border-bottom:2px solid var(--bronze-dk);flex:0 0 auto}' +
    '.ah-ov > .ah-arc-head > span{font-size:16px}' +
    '#arcade-mount .ah-yt{margin:12px 12px 0;border:2px solid var(--gold-hi,#f0c75e);border-radius:8px;background:#2a1b08;overflow:hidden}' +
    '#arcade-mount .ah-yt[hidden]{display:none}' +
    '#arcade-mount .ah-yt-bar{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;padding:12px 14px;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
    '#arcade-mount .ah-yt-bar:focus-visible{outline:2px solid var(--gold-hi,#f0c75e);outline-offset:-4px}' +
    '#arcade-mount .ah-yt-t{font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;font-size:18px;letter-spacing:2px;color:var(--gold-hi,#f0c75e)}' +
    '#arcade-mount .ah-yt-n{min-width:22px;height:22px;padding:0 7px;box-sizing:border-box;border-radius:11px;display:inline-flex;align-items:center;justify-content:center;background:#a33c2a;color:#fff3d6;font:bold 13px/1 var(--font-body,Georgia,serif)}' +
    '#arcade-mount .ah-yt-c{margin-left:auto;width:12px;height:12px;border-right:2.5px solid var(--gold-hi,#f0c75e);border-bottom:2.5px solid var(--gold-hi,#f0c75e);transform:rotate(45deg) translate(-3px,-3px);transition:transform .15s}' +
    '#arcade-mount .ah-yt.open .ah-yt-c{transform:rotate(-135deg) translate(-3px,-3px)}' +
    '#arcade-mount .ah-yt-list{display:none;border-top:1px solid var(--bronze-dk,#5d4a1e)}' +
    '#arcade-mount .ah-yt.open .ah-yt-list{display:block}' +
    '#arcade-mount .ah-yt-g{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-height:52px;padding:9px 14px;cursor:pointer;border-top:1px solid rgba(93,74,30,.6);-webkit-tap-highlight-color:transparent}' +
    '#arcade-mount .ah-yt-g:first-child{border-top:0}' +
    '#arcade-mount .ah-yt-g:active{background:#3a2610}' +
    '#arcade-mount .ah-yt-g:focus-visible{outline:2px solid var(--gold-hi,#f0c75e);outline-offset:-3px}' +
    '#arcade-mount .ah-yt-g > span:first-child{min-width:0;flex:1 1 auto}' +
    '#arcade-mount .ah-yt-k{display:block;font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;font-size:14px;letter-spacing:1.5px;color:var(--gold-hi,#f0c75e)}' +
    '#arcade-mount .ah-yt-w{display:block;font-family:var(--font-body,Georgia,serif);font-size:13px;color:var(--cream,#efe6cc);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '#arcade-mount .ah-yt-go{flex:0 0 auto;font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;font-size:12px;letter-spacing:1px;color:var(--gold-hi,#f0c75e);border:1px solid var(--bronze,#8a6d2f);border-radius:6px;padding:6px 10px}';

  function api() { try { return global.WBW_SB && WBW_SB.session && WBW_SB.session() ? WBW_SB : null; } catch (e) { return null; } }
  function waiting(g) { return g && (g.state === 'yours' || g.state === 'invited'); }

  // the in-war Arcade button and the drawer's ARCADE tab carry a count, like Messages
  function countOn(el, n) {
    if (!el) return;
    var bd = el.querySelector(':scope > .ah-badge');
    if (!bd) {
      if (!n) return;
      // the in-war tab row has its own red badge (same as Chat); everywhere else uses the Home badge
      var tab = el.classList.contains('hd-tab');
      bd = document.createElement('span'); bd.className = (tab ? 'tab-badge' : 'hc-badge') + ' ah-badge'; bd.setAttribute('aria-hidden', 'true');
      var lab = tab && el.querySelector(':scope > label');
      if (lab) el.insertBefore(bd, lab); else el.appendChild(bd);
    }
    var t = n > 9 ? '9+' : String(n || '');
    if (bd.textContent !== t) bd.textContent = t;
    if (bd.hidden === !!n) bd.hidden = !n;
  }
  function css() { if (!document.getElementById('ah-css')) { var st = document.createElement('style'); st.id = 'ah-css'; st.textContent = CSS; document.head.appendChild(st); } }
  CSS += `
    #ah-games[hidden]{display:none!important}
    #ah-games .ah-rows{overflow:hidden;border:1px solid #957039;border-radius:12px;background:linear-gradient(115deg,#19243b,#0c1427)}
    #ah-games button{appearance:none;font:inherit;display:flex;gap:10px;align-items:center;min-height:56px;text-align:left;width:100%;box-sizing:border-box;padding:9px 12px;color:var(--cream);background:none;border:0;cursor:pointer}
    #ah-games button+button{border-top:1px solid #c99f5338}
    #ah-games button:is(:focus-visible,:active,:hover){background:#b4924121;outline-offset:-3px}
    #ah-games svg{flex:none;width:32px;height:32px}
    #ah-games .ah-copy{flex:1;min-width:0}
    #ah-games strong{display:block;font:700 14px/1.2 var(--font-head);color:var(--gold-hi)}
    #ah-games small{display:block;margin-top:3px;font:14px/1.2 var(--font-body);color:#dfd7bf;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
    #ah-games .ah-action{font:700 11px/1.2 var(--font-head);color:#9ce3ca;text-align:right}
    #ah-games .ah-action.invite{color:#ffd07e}
    #ah-games .ah-action:after{content:'›';font:20px/0 Georgia;vertical-align:-1px;margin-left:6px}
    @media(max-width:365px){#ah-games button{gap:7px;padding:8px}#ah-games svg{width:26px;height:26px}}
  `;
  var homeKey = '', homeRows;
  var titles = {words:'Words with Generals', chess:'Chess', checkers:'Checkers', connect4:'Connect Four', hangman:'Hangman'};
  function drawHome(me, enabled, mine) {
    if (!enabled || me !== homeListUid || !mine.length) {
      if (homeRows) homeRows.remove();
      homeRows = null; homeKey = '';
      return;
    }
    var before = document.getElementById('home-offline-sec');
    if (!before) return;
    var games = mine.slice().sort(ytSort);
    var key = JSON.stringify([me, games.map(g => [g.id,g.kind,g.opponent_name,g.state,g.turn_deadline])]);
    if (key === homeKey && homeRows && homeRows.isConnected) return;
    if (!homeRows) {
      homeRows = document.createElement('section');
      homeRows.id = 'ah-games'; homeRows.className = 'home-sec';
      homeRows.setAttribute('aria-labelledby','ah-heading');
      homeRows.innerHTML = '<div class="home-div" id="ah-heading">ARCADE</div><div class="ah-rows"></div>';
    }
    var rows = document.createDocumentFragment();
    for (const g of games) {
      const row = document.createElement('button');
      row.type = 'button';
      const invited = g.state === 'invited';
      if (Object.hasOwn(titles,g.kind) && global.WBW_HOME_ICON) row.innerHTML = global.WBW_HOME_ICON(g.kind);
      const copy = document.createElement('span'), title = document.createElement('strong');
      const info = document.createElement('small'), action = document.createElement('span');
      copy.className = 'ah-copy';
      title.textContent = Object.hasOwn(titles,g.kind) ? titles[g.kind] : kindName(g.kind);
      const who = String(g.opponent_name || 'General').slice(0,40);
      row.dataset.arcadeKind=g.kind; if(!invited && g.turn_deadline)row.dataset.turnDeadline=g.turn_deadline;
      info.textContent = (invited ? 'From ' : 'vs ') + who;
      action.className = invited ? 'ah-action invite' : 'ah-action';
      action.textContent = invited ? 'Invite' : 'Your turn';
      copy.append(title,info); row.append(copy,action);
      row.onclick = function () {
        if (homeUid() === me && homeListUid === me && row.isConnected && homePref(me)) openArcade(String(g.id));
      };
      rows.append(row);
    }
    homeRows.lastChild.replaceChildren(rows);
    if (!homeRows.isConnected) before.before(homeRows);
    homeKey = key;
  }
  // Account-specific Home rows and badge. Missing preferences default to on.
  // Keep the in-war badge, cabinet and Your Turn counts, and push routing unchanged.
  var HOME_PREF = 'wbw_arcade_home_badge_v1:';
  function homeUid() {
    var a = api(); if (!a) return null;
    try { var u = a.session().user || (a.getUser && a.getUser()); return u && UUID.test(String(u.id || '')) ? String(u.id).toLowerCase() : null; } catch (e) { return null; }
  }
  function homePref(me) { try { return !!me && localStorage.getItem(HOME_PREF + me) !== '0'; } catch (e) { return !!me; } }
  function paintHome(mine) {
    var n = mine.length;
    var me = homeUid(), enabled = homePref(me), input = document.getElementById('ah-home-enabled'), box = document.getElementById('ah-home-fld');
    drawHome(me, enabled, mine);
    if (box) box.classList.toggle('hidden', !me);
    if (input && input.checked !== enabled) input.checked = enabled;
    countOn(document.getElementById('btn-arcade-head'), document.body.classList.contains('hx-gs') || (enabled && homeListUid === me) ? n : 0);
  }
  function paintHomeNow() { paintHome(last.filter(waiting)); }
  var homeListUid = null;
  function paint() {
    var mine = last.filter(waiting), n = mine.length;
    paintHome(mine);
    countOn(document.querySelector('#game-head .hd-tab[data-drawer="arcade"]'), n);
    // inside the Arcade, each game's cabinet carries its own count
    var cabs = document.querySelectorAll('#arcade-mount .wbwa-cab[data-ab]');
    for (var i = 0; i < cabs.length; i++) {
      var k = cabs[i].getAttribute('data-ab');
      countOn(cabs[i], mine.filter(function (g) { return g.kind === k; }).length);
    }
    ytPaint(mine);
  }

  // ARCADEYT1: the YOUR TURN bar at the top of the Arcade list, and the list of games that wait on you
  var KIND_NAME = { chess: 'CHESS', checkers: 'CHECKERS', words: 'WORDS WITH GENERALS', connect4: 'CONNECT FOUR', hangman: 'HANGMAN' };
  var ytOpen = false, ytKey = '';
  function kindName(k) {
    if (KIND_NAME[k]) return KIND_NAME[k];
    var c = document.querySelector('#arcade-mount .wbwa-cab[data-ab="' + String(k).replace(/[^a-z0-9_-]/gi, '') + '"] .wbwa-cab-name');
    return c ? c.textContent.trim() : String(k || '').toUpperCase();
  }
  function left(g) {
    var t = Date.parse(g.turn_deadline || ''); if (!t) return '';
    var h = Math.floor((t - Date.now()) / 3600000);
    return h < 1 ? 'under 1h left' : h + 'h left';
  }
  function ytSort(a, b) {
    var ra = a.state === 'yours' ? 0 : 1, rb = b.state === 'yours' ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return (Date.parse(a.turn_deadline || '') || 9e15) - (Date.parse(b.turn_deadline || '') || 9e15);
  }
  function ytPaint(mine) {
    var pick = document.querySelector('#arcade-mount .wbwa-picker-view');
    var box = pick && pick.querySelector(':scope > .ah-yt');
    if (!pick) return;
    if (!mine.length) { if (box && !box.hidden) box.hidden = true; ytOpen = false; ytKey = ''; return; }
    var games = mine.slice().sort(ytSort);
    var key = (ytOpen ? 'o' : 'c') + '|' + games.map(function (g) { return g.id + ':' + g.state + ':' + g.kind + ':' + (g.opponent_name || '') + ':' + left(g); }).join(',');
    if (box && !box.hidden && box.__key === key && pick.firstElementChild === box) return;
    if (!box) {
      box = document.createElement('div'); box.className = 'ah-yt';
      var bar = document.createElement('button'); bar.type = 'button'; bar.className = 'ah-yt-bar';
      bar.innerHTML = '<span class="ah-yt-t">YOUR TURN</span><span class="ah-yt-n"></span><span class="ah-yt-c" aria-hidden="true"></span>';
      bar.addEventListener('click', function (e) { e.stopPropagation(); ytOpen = !ytOpen; ytPaint(last.filter(waiting)); });
      var lst = document.createElement('div'); lst.className = 'ah-yt-list';
      box.appendChild(bar); box.appendChild(lst);
    }
    if (pick.firstElementChild !== box) pick.insertBefore(box, pick.firstChild);
    box.hidden = false;
    box.classList.toggle('open', ytOpen);
    var b = box.querySelector('.ah-yt-bar'), n = box.querySelector('.ah-yt-n'), l = box.querySelector('.ah-yt-list');
    b.setAttribute('aria-expanded', String(ytOpen));
    b.setAttribute('aria-label', 'Your turn: ' + games.length + (games.length === 1 ? ' game waits' : ' games wait') + ' on you');
    n.textContent = games.length > 9 ? '9+' : String(games.length);
    l.textContent = '';
    games.forEach(function (g) {
      var r = document.createElement('button'); r.type = 'button'; r.className = 'ah-yt-g';
      var who = String(g.opponent_name || 'General').slice(0, 40), tl = g.state === 'yours' ? left(g) : '';
      var a = document.createElement('span');
      var k = document.createElement('span'); k.className = 'ah-yt-k'; k.textContent = kindName(g.kind);
      var w = document.createElement('span'); w.className = 'ah-yt-w'; w.textContent = g.state === 'invited' ? who + ' wants to play' : 'vs ' + who + (tl ? ' \u00b7 ' + tl : '');
      a.appendChild(k); a.appendChild(w); r.appendChild(a);
      var go = document.createElement('span'); go.className = 'ah-yt-go'; go.textContent = g.state === 'invited' ? 'REPLY' : 'PLAY'; r.appendChild(go);
      r.addEventListener('click', function (e) { e.stopPropagation(); ytOpen = false; openArcade(String(g.id)); });
      l.appendChild(r);
    });
    box.__key = key;
  }

  // a missing arcade_list is a quiet "off", the same as the Arcade's own probe
  var listOwner = null;
  function list() {
    var owner = homeUid();
    if (owner !== listOwner) {
      busy = null; last = []; homeListUid = null; listOwner = owner; paint();
    }
    var a = api(); if (off || !a) { last = []; paint(); return Promise.resolve(null); }
    if (busy) return busy;
    var tok = null; try { tok = a.session().access_token; } catch (e) { }
    if (!tok) { last = []; paint(); return Promise.resolve(null); }
    // HOMEBUNDLE1: at Home startup the first list comes from the one home_bundle read; otherwise the old fetch
    var hb = global.WBW_HB;
    var request = busy = (hb ? hb.get('arcade_list') : Promise.resolve(null)).then(function (h) {
      if (h) return { s: 200, j: h.v };
      return fetchList(a, tok, false);
    })
      .then(function (r) {
        if (busy !== request || homeUid() !== owner) return null;
        busy = null;
        if (r.s === 404 || (r.j && /^(PGRST202|42883)$/.test(r.j.code || ''))) { off = true; last = []; paint(); return null; }
        if (r.s < 200 || r.s >= 300 || !r.j) return null;
        homeListUid = owner;
        last = Array.isArray(r.j.games) ? r.j.games : [];
        paint();
        return last;
      }, function () { if (busy === request) busy = null; return null; });
    return busy;
  }
  // FIX7_ARCADE401: an expired sign-in token got a 401 here with no retry (39 a day in the logs), so the count
  // stayed empty until the next page load. Now one refresh and one retry, as reports.js does; never across a
  // sign-out or account switch (auth generation check).
  function fetchList(a, tok, retried) {
    var gen = null; try { gen = a.authGeneration ? a.authGeneration(a.session()) : null; } catch (e) { }
    return fetch(a.url + '/rest/v1/rpc/arcade_list', { method: 'POST', body: '{}',
        headers: { apikey: a.anonKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } })
      .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } return { s: r.status, j: j }; }); })
      .then(function (res) {
        if (res.s !== 401 || retried || !a.refresh) return res;
        try { if (a.authGeneration && gen !== a.authGeneration()) return res; } catch (e) { return res; }
        return Promise.resolve(a.refresh()).then(function (rr) {
          var t2 = null; try { t2 = rr && rr.ok && a.session() ? a.session().access_token : null; } catch (e) { }
          return t2 ? fetchList(a, t2, true) : res;
        }, function () { return res; });
      });
  }
  function soon() { if (timer) clearTimeout(timer); timer = setTimeout(function () { timer = null; list(); }, 2500); }

  function need(src, glob) {
    if (global[glob]) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { res(); }; s.onerror = function () { rej(new Error('load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function inWar() { return document.body.classList.contains('hx-gs') && !!document.getElementById('arcade-mount'); }
  function drawerOnArcade() {
    var d = document.getElementById('drawer'), p = document.getElementById('page-arcade');
    return !!(d && d.classList.contains('open') && p && !p.classList.contains('hidden'));
  }
  function waitFor(test, ms) {
    return new Promise(function (res, rej) {
      var t0 = Date.now();
      (function look() { var v = test(); if (v) return res(v); if (Date.now() - t0 > ms) return rej(new Error('timeout')); setTimeout(look, 100); })();
    });
  }
  // Home: the board opens over Home; BACK goes to that game's menu, BACK again closes it
  function xBtn(onTap) {
    var x = document.createElement('button'); x.className = 'ghost-btn'; x.type = 'button'; x.setAttribute('aria-label', 'Close');
    x.innerHTML = '<svg class="ic-svg" viewBox="0 0 24 24" fill="none" stroke="#c9a44a" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    x.addEventListener('click', onTap);
    return x;
  }
  function overlayHost() {
    var ov = document.createElement('div'); ov.className = 'ah-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Arcade');
    var host = document.createElement('div'); host.className = 'ah-host';
    // CHATX2: the same X as the Arcade over Home (an open chat takes it first, in arcade-chat)
    var head = document.createElement('div'); head.className = 'ah-arc-head';
    var t = document.createElement('span'); t.className = 'chiseled'; t.textContent = 'The Arcade';
    head.appendChild(t); head.appendChild(xBtn(function () {
      try { if (host.__wgw && host.__wgw.hide) host.__wgw.hide(); } catch (e) { }
      try { if (host.querySelector('.wbab-root') && global.WBW_AB_UI) global.WBW_AB_UI.close(); } catch (e) { }
      try { if (host.querySelector('.wbdu-root') && global.WBW_DUO_UI) global.WBW_DUO_UI.close(); } catch (e) { }
      if (ov.parentNode) ov.parentNode.removeChild(ov);
      soon();
    }));
    ov.appendChild(head); ov.appendChild(host); document.body.appendChild(ov);
    if (typeof MutationObserver === 'function') new MutationObserver(function (m, o) {
      if (!host.querySelector('.wbab-root, .wgw-root, .wbdu-root')) { o.disconnect(); if (ov.parentNode) ov.parentNode.removeChild(ov); soon(); }
    }).observe(host, { childList: true });
    return host;
  }
  // Home: the Arcade button opens the whole Arcade over Home. The Arcade's page is borrowed from the
  // in-war drawer and put back on close, so there is one Arcade with one set of bests.
  var homeOv = null, slot = null, wasHidden = false;
  function mountIt() { try { if (typeof mountArcade === 'function') return mountArcade(); } catch (e) { } return null; }
  function homeArcade() {
    if (homeOv) return true;
    var page = document.getElementById('page-arcade');
    if (!page || !page.parentNode) return false;
    slot = document.createComment('ah-page'); page.parentNode.insertBefore(slot, page);
    wasHidden = page.classList.contains('hidden');
    homeOv = document.createElement('div'); homeOv.className = 'ah-ov ah-arc'; homeOv.setAttribute('role', 'dialog'); homeOv.setAttribute('aria-label', 'The Arcade');
    var head = document.createElement('div'); head.className = 'ah-arc-head';
    var t = document.createElement('span'); t.className = 'chiseled'; t.textContent = 'The Arcade';
    var x = xBtn(closeHome);
    head.appendChild(t); head.appendChild(x); homeOv.appendChild(head);
    homeOv.appendChild(page); page.classList.remove('hidden');
    document.body.appendChild(homeOv);
    if (!mountIt() && global.WBW_ARCADE_ENSURE) global.WBW_ARCADE_ENSURE().then(function () { if (homeOv) { mountIt(); paint(); } }, function () { });
    list();
    return true;
  }
  function closeHome() {
    if (!homeOv) return;
    try { if (typeof pauseArcade === 'function') pauseArcade(); } catch (e) { }
    var page = document.getElementById('page-arcade');
    if (page && slot && slot.parentNode) { slot.parentNode.insertBefore(page, slot); if (wasHidden) page.classList.add('hidden'); }
    if (slot && slot.parentNode) slot.parentNode.removeChild(slot);
    if (homeOv.parentNode) homeOv.parentNode.removeChild(homeOv);
    homeOv = null; slot = null; soon();
  }
  function openArcade(id) {
    if (!UUID.test(id || '')) return;
    id = id.toLowerCase();
    if (!api()) { pending = id; return; }
    pending = null;
    var find = function (games) { return (games || []).filter(function (g) { return g && String(g.id).toLowerCase() === id; })[0]; };
    var g0 = find(last);
    (g0 ? Promise.resolve(g0) : list().then(find)).then(function (g) {
      var words = !!(g && g.kind === 'words' && global.WBW_WORDS_OPEN);   // Words keeps its own screen (hidden tiles)
      var duo = !!(g && (g.kind === 'connect4' || g.kind === 'hangman') && global.WBW_DUO_OPEN);   // FIX100_ARCADE_DUO: own screen too
      if (!g || (!words && !duo && !R.files[g.kind])) return;
      var glob = g.kind === 'chess' ? 'WBW_CHESS' : 'WBW_CHECKERS';
      var hostP;
      if (inWar()) {
        if (!drawerOnArcade()) { var b = document.getElementById('btn-arcade-head'); if (b) b.click(); }
        hostP = waitFor(function () { var h = document.getElementById('arcade-mount'); return h && h.querySelector('.wbwa-root') && h; }, 8000);
      } else if (homeArcade()) {
        hostP = waitFor(function () { var h = document.getElementById('arcade-mount'); return h && h.querySelector('.wbwa-root') && h; }, 8000).catch(function () { return null; });
      } else hostP = Promise.resolve(null);
      if (!duo && global.WBW_DUO_UI) try { global.WBW_DUO_UI.close(); } catch (e) { }   // one Arcade screen at a time
      if (words) return hostP.then(function (h) { return global.WBW_WORDS_OPEN(h || overlayHost(), id, g.state === 'invited'); }).then(soon);
      if (duo) return hostP.then(function (h) { return global.WBW_DUO_OPEN(h || overlayHost(), g.kind, id, g.state === 'invited'); }).then(soon);
      return Promise.all([hostP, need(R.files[g.kind], glob), need(R.files.ui, 'WBW_AB_UI')]).then(function (r) {
        var UI = global.WBW_AB_UI, host = r[0] || overlayHost();
        return Promise.resolve(UI.open(host, g.kind)).then(function () {
          var V = UI.current();   // a challenge opens the menu, where ACCEPT and DECLINE are
          if (g.state !== 'invited' && V && UI.pvp && UI.pvp.enabled()) UI.pvp.openGame(V, id);
          soon();
        });
      });
    }).catch(function () { });
  }

  function fromHash() {
    var m = /^#arcade=([0-9a-f-]{36})$/i.exec(location.hash || '');
    if (!m) return;
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { location.hash = ''; }
    openArcade(m[1]);
  }

  global.WBW_ARCADE_ALERTS = { refresh: list, open: openArcade, home: homeArcade, closeHome: closeHome };
  function start() {
    list(); fromHash();
    setInterval(function () { if (document.visibilityState === 'visible') list(); }, 60000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') list(); });
    global.addEventListener('hashchange', fromHash);
    css();
    var homeInput = document.getElementById('ah-home-enabled');
    if (homeInput) homeInput.addEventListener('change', function () {
      var me = homeUid(); if (me) try { localStorage.setItem(HOME_PREF + me, homeInput.checked ? '1' : '0'); } catch (e) { }
      paintHomeNow();
    });
    global.addEventListener('storage', function (e) { var me = homeUid(); if (me && (e.key === HOME_PREF + me || e.key === null)) paintHomeNow(); });
    paintHomeNow();
    var mount = document.getElementById('arcade-mount');   // after a move or an answer inside the Arcade, look again
    if (mount) mount.addEventListener('click', soon, true);
    if (mount && typeof MutationObserver === 'function') new MutationObserver(function () { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; paint(); }); }).observe(mount, { childList: true, subtree: true });
    document.addEventListener('click', function (e) { if (e.target && e.target.closest && e.target.closest('.ah-ov')) soon(); }, true);
    // outside a war the drawer is hidden, so the Arcade button opens the Arcade over Home instead
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest && e.target.closest('#btn-arcade-head');
      if (!b || document.body.classList.contains('hx-gs')) return;
      e.preventDefault(); e.stopImmediatePropagation(); homeArcade();
    }, true);
    document.addEventListener('keydown', function (e) { if (homeOv && e.key === 'Escape' && !homeOv.querySelector('.wbab-root, .wbdu-root')) closeHome(); });
    // lead review Dec 13: a war opening (e.g. from a war alert) closes the Home Arcade, so its page goes back to the war's drawer
    try { new MutationObserver(function () { if (homeOv && document.body.classList.contains('hx-gs')) closeHome(); paintHomeNow(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) { }
    try { if (WBW_SB.onAuthChange) WBW_SB.onAuthChange(function (s) { if (s) { paintHomeNow(); list(); if (pending) openArcade(pending); } else { listOwner = busy = homeListUid = null; last = []; paint(); } }); } catch (e) { }
    if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) {
      var d = e.data || {};
      if (d.type === 'wbw-open-arcade' && UUID.test(String(d.arcade_id || ''))) openArcade(d.arcade_id);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : this);
