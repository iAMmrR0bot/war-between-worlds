/*
 * arcade board games UI (FIX100_ARCADE_CHESS + FIX100_ARCADE_CHECKERS). WAR BETWEEN WORLDS · Arcade.
 * Loaded on first tap of the CHESS or CHECKERS cabinet (a content-hashed sidecar, same origin: CSP script-src 'self').
 * Renders inside #arcade-mount in place of the cabinet list; ARCADE returns to the list.
 *
 * Modes:
 *   vs bot   — live. Three levels reuse the app's difficulty names (SQUIRE / KNIGHT / WARLORD). The bot runs in a Web
 *              Worker (CSP worker-src 'self'); if a worker cannot start it runs on the page with a short budget.
 *              The game in progress is kept on this device (localStorage) and resumes where it was left.
 *   challenge — async games against one of your FELLOW SOLDIERS, behind WBW_ARCADE_BOARDS.pvp (default OFF) until the
 *              PROPOSED server half (arcade_* RPCs) exists; even with the flag on it stays hidden unless arcade_list answers.
 * Every on-screen string below is functional wording and PROPOSED.
 * ARCADECHAT1 (2026-12-14): online challenge games show the shared Arcade chat (arcade-chat.*.js) in the header. Bot games never do.
 * Rules live in the engine sidecars (pure, deterministic); this file never decides legality itself.
 * ARCADEONLINE1: challenge moves go to the arcade-move Edge Function (server rules check); pvp flag on.
 * ARCADEONLINE3: FIND AN OPPONENT pairs with any general looking for the same game (arcade_seek); shown only when arcade_list answers `seeking`.
 * FIX100_ARCADEREWARD: a finished vs-bot game is handed to WBW_ARCADE_REWARD (page script) once; a win pays a little gold + XP.
 * ARCADEFX1 (Tom 2026-12-14 "All"): moves ease in and land with a small squash, a taken piece pops and flies to the captured row,
 *   check pulses the king's square twice, a checkers crown drops on with a glint, the other general's online move slides in,
 *   and the result slides up (gold shimmer on a win). Reduce Motion turns all of it off; the Arcade EFFECTS switch
 *   (localStorage wbw_arcade_fx = '0') turns off the gold shimmer.
 * NOJUMP1 (Tom 2026-12-14 "Make a setting to remove force jump inside checkers arcade"): checkers JUMPS FORCED / OPTIONAL,
 *   picked when a game starts (bot menu, challenge screen) so both sides play one rule. It rides on the game state (st.free)
 *   and, online, on the game row (free_jumps, checked by the server). FIND AN OPPONENT games stay forced.
 * ARCADETAP1 (Tom 2026-12-14 "Build that fix"): the board takes taps and drags while the other side's move (online or bot)
 *   is still sliding in; only my own move's slide blocks input. A move made mid-slide cuts the other slide short.
 */
(function (global) {
  'use strict';
  var REG = global.WBW_ARCADE_BOARDS;
  if (!REG || global.WBW_AB_UI) return;

  /* PROPOSED: every string in T is functional wording, pending Tom. */
  var T = { /* PROPOSED */
    title: { chess: 'CHESS', checkers: 'CHECKERS' },
    back: 'ARCADE',
    botH: 'PLAY THE BOT', levelH: 'LEVEL', sideH: 'YOU PLAY',
    side: { w: 'WHITE', b: 'BLACK' },
    start: 'START', resume: 'RESUME', newGame: 'NEW GAME', menu: 'MENU',
    resumeSub: function (lvl, n, mine) { return 'Against ' + lvl + ' · move ' + n + (mine ? ' · your move' : ''); },
    record: function (r) { return 'Your record at this level: ' + r.w + ' W · ' + r.l + ' L · ' + r.d + ' D'; },
    firstMove: { chess: 'White moves first.', checkers: 'Black moves first.' },
    yourMove: 'Your move', thinking: 'Thinking…', theirMove: 'Their move', check: 'Check', mustJump: 'You must jump.',
    jumpsH: 'JUMPS', jumps: { forced: 'FORCED', optional: 'OPTIONAL' }, jumpsOpt: 'Jumps optional',   /* NOJUMP1 */
    jumpsSub: { forced: 'You must jump when you can.', optional: 'You can skip a jump.' },
    youWin: 'You win.', youLose: 'You lose.', drawn: 'Draw.',
    reason: { checkmate: 'Checkmate', stalemate: 'Stalemate', threefold: 'Threefold repetition', fifty: '50-move rule',
      material: 'Insufficient material', nomoves: 'No moves left', quiet: '40 moves with no capture or man move',
      resign: 'Resigned', timeout: 'Out of time', agreed: 'Draw agreed', declined: 'Challenge declined', cancelled: 'Challenge cancelled' },
    resign: 'RESIGN', resignAsk: 'Resign this game?', resignYes: 'RESIGN', keep: 'KEEP PLAYING',
    promote: 'Promote to',
    you: 'You', bot: function (lvl) { return 'Bot · ' + lvl; },
    moves: 'Moves',
    // challenge (flag)
    pvpH: 'CHALLENGE A FELLOW SOLDIER', pvpSub: 'Moves are async, like a war. Only the two of you can see the game.',
    pickBtn: 'CHALLENGE', pickH: 'Choose a fellow soldier', none: 'No fellow soldiers yet. Add them in Online Mode.',
    send: 'SEND CHALLENGE', cancel: 'CANCEL', gamesH: 'YOUR GAMES',
    findH: 'OR PLAY ANY GENERAL', findBtn: 'FIND AN OPPONENT', finding: 'Looking for an opponent…',
    seekingB: 'Looking for a general', seekingS: 'Your game shows here when one joins.', matched: 'Opponent found.',
    st: { yours: 'Your move', theirs: 'Their move', invited: 'Wants to play', sent: 'Challenge sent', over: 'Finished', review: 'Under review' },
    accept: 'ACCEPT', decline: 'DECLINE', open: 'OPEN',
    vs: function (n) { return 'vs ' + n; },
    left: function (s) { return s + ' left'; },
    offerDraw: 'OFFER DRAW', drawOffered: 'Draw offered', acceptDraw: 'ACCEPT DRAW', theyOffer: 'Your opponent offers a draw.',
    sending: 'Sending…', sentOk: 'Challenge sent.', err: 'Could not do that. Check your connection and try again.',
    badMove: 'A move in this game breaks the rules. It is waiting for review.',
    errs: { ab_not_soldier: 'You can only challenge your FELLOW SOLDIERS.', ab_rate: 'Too many new games today. Try again tomorrow.',
      ab_cap: 'You have too many games open. Finish one first.', ab_stale: 'The game moved on. It has been refreshed.',
      ab_not_your_turn: 'It is not your move.', ab_over: 'This game is over.', ab_illegal: 'That move is not allowed.' }
  };
  var LEVELS = ['SQUIRE', 'KNIGHT', 'WARLORD'];   // the app's difficulty names (DECISIONS 2026-11-29 locked copy)
  var LS_KEY = 'wbw_arcade_boards_v1';
  var doc = global.document;

  /* ---------------- helpers ---------------- */
  function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function tryv(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }
  // saved games and the bot record are per signed-in account on this device (the app's ACCOUNT_ID, a global let)
  function uid() {
    var a = tryv(function () { return typeof ACCOUNT_ID !== 'undefined' && ACCOUNT_ID ? String(ACCOUNT_ID) : null; }, null);  // eslint-disable-line no-undef
    if (a) return a;
    return tryv(function () { var u = global.WBW_SB && WBW_SB.getUser && WBW_SB.getUser(); return u && u.id ? String(u.id) : 'local'; }, 'local');
  }
  function lsAll() { try { var o = JSON.parse(global.localStorage.getItem(LS_KEY) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function lsMine() { var a = lsAll(), u = uid(); return a[u] && typeof a[u] === 'object' ? a[u] : {}; }
  function lsSave(mine) { try { var a = lsAll(); a[uid()] = mine; global.localStorage.setItem(LS_KEY, JSON.stringify(a)); } catch (e) { } }
  function hms(ms) { ms = Math.max(0, ms); var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  function loadScript(src) {
    return new Promise(function (res, rej) { var s = doc.createElement('script'); s.src = src; s.async = true; s.onload = function () { res(); }; s.onerror = function () { rej(new Error('load ' + src)); }; doc.head.appendChild(s); });
  }

  /* ---------------- piece art: clean SVG in the house palette (no characters, no lore) ---------------- */
  var INK = '#232838', IRON = '#2a2418', PARCH = '#efe3c2', BRONZE = '#c9a44a';
  var BASE = 'M24 90H76V83Q76 76 69 76H31Q24 76 24 83Z';
  var SHAPES = {
    p: '<circle cx="50" cy="29" r="12"/><path d="M38 44H62L58 51H42Z"/><path d="M42 51Q41 66 31 76H69Q59 66 58 51Z"/>',
    r: '<path d="M33 76L36 42H64L67 76Z"/><path d="M28 42V19H37V27H45V19H55V27H63V19H72V42Z"/>',
    n: '<path d="M30 76C30 62 39 55 44 46C38 48 31 52 27 47C23 42 29 36 35 30C40 25 42 18 50 14L54 7L58 15C71 20 77 35 75 52C74 62 71 69 70 76Z"/>',
    b: '<circle cx="50" cy="15" r="5.5"/><path d="M50 21C37 31 33 44 37 55H63C67 44 63 31 50 21Z"/><path d="M36 55H64V62H36Z"/><path d="M40 62Q39 70 31 76H69Q61 70 60 62Z"/>',
    q: '<path d="M31 66L20 30L31 46L35 22L43 42L50 18L57 42L65 22L69 46L80 30L69 66Z"/><circle cx="20" cy="28" r="4.5"/><circle cx="35" cy="20" r="4.5"/><circle cx="50" cy="15" r="4.5"/><circle cx="65" cy="20" r="4.5"/><circle cx="80" cy="28" r="4.5"/><path d="M31 66H69V76H31Z"/>',
    k: '<path d="M46 5H54V13H62V21H54V29H46V21H38V13H46Z"/><path d="M50 29C30 29 23 43 29 55L33 66H67L71 55C77 43 70 29 50 29Z"/><path d="M33 66H67V76H33Z"/>'
  };
  var DETAIL = {   // stroke-only details drawn in the outline colour
    b: '<path d="M54 31L46 44" fill="none"/>',
    n: '<circle cx="52" cy="27" r="2.6" stroke="none" fill="currentColor"/><path d="M47 46C52 52 55 60 55 70" fill="none"/>',
    k: '<path d="M33 55H67" fill="none"/>', q: '', r: '<path d="M36 50H64" fill="none"/>', p: ''
  };
  var holidayArt={};
  function winterChess(ch) {
    if(holidayArt[ch])return holidayArt[ch];
    var red=ch===ch.toUpperCase(),t=ch.toLowerCase(),edge=red?'#510e22':'#fff2bf',body=red?'#ee4646':'#005444';
    var hat={p:'translate(50 24) rotate(-10) scale(.83)',k:'translate(70 32) rotate(28) scale(.82)',q:'translate(47 21) rotate(-9) scale(.7)',n:'translate(58 21) rotate(16) scale(.89)',r:'translate(34 19) rotate(-27) scale(.68)',b:'translate(50 25) rotate(8) scale(.82)'}[t];
    return holidayArt[ch]='<svg class="wbab-pc" viewBox="0 0 100 100" aria-hidden="true" focusable="false" style="color:'+edge+'">'+
      '<g fill="'+body+'" stroke="'+edge+'" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">'+SHAPES[t]+'<path d="'+BASE+'"/></g>'+
      '<g stroke="'+edge+'" stroke-width="4" stroke-linecap="round">'+DETAIL[t]+'</g>'+
      '<path fill="none" stroke="'+(red?'#ffe9ad':'#68c995')+'" stroke-width="4" d="M31 83H69"/>'+
      '<g transform="'+hat+'" stroke="#4d1720" stroke-width="3.2" stroke-linejoin="round">'+
      '<path d="M-16 0Q-5-34 14-24Q29-18 31-4L17-12L18 0Z" fill="#e91f35"/>'+
      '<path d="M-10-9Q-3-20 7-21" stroke="#ff947b" fill="none"/>'+
      '<g fill="#fff8df"><rect x="-20" y="-6" rx="5" width="41" height="12"/><circle cx="31" cy="-3" r="7"/></g></g></svg>';
  }
  function chessPiece(ch) {
    if(festive("chess"))return winterChess(ch);
    var white = ch === ch.toUpperCase(), t = ch.toLowerCase();
    var fill = white ? PARCH : INK, line = white ? IRON : BRONZE;
    return '<svg class="wbab-pc" viewBox="0 0 100 100" aria-hidden="true" focusable="false" style="color:' + line + '">' +
      '<g fill="' + fill + '" stroke="' + line + '" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round">' + SHAPES[t] + '<path d="' + BASE + '"/></g>' +
      '<g stroke="' + line + '" stroke-width="3" stroke-linecap="round">' + DETAIL[t] + '</g></svg>';
  }
  var CROWN = '<path d="M34 58L30 40L41 49L50 36L59 49L70 40L66 58Z" stroke-width="3" stroke-linejoin="round"/>';
  // Keep notation, move generation and saved games in their original b/w coordinates.
  function festive(key){return (key==='checkers'||key==='chess') && global.__WBW_XMAS?.on}
  function sideName(key,sd){return festive(key)?(sd===(key==='chess'?'w':'b')?'RED':'GREEN'):T.side[sd]}
  var coins = {};
  function holidayCoin(ch) {
    if(coins[ch])return coins[ch];
    var red=ch.toLowerCase()==='b', king=ch===ch.toUpperCase();
    var enamel=red?'#b02235':'#006344', edge=red?'#5c1024':'#003528';
    var santa='<g fill="#fff6db">'+
      '<path d="M30 39Q37 13 58 24Q66 27 72 37Q64 33 61 38Q45 32 30 39Z"/>'+
      '<circle cx="72" cy="39" r="5"/><path d="M31 44Q43 37 62 42" fill="none" stroke="#fff6db" stroke-width="6" stroke-linecap="round"/>'+
      '<path d="M31 48Q33 58 41 55Q47 50 51 55Q61 59 63 47Q70 57 63 64Q63 70 53 72L47 77Q44 73 39 72Q31 71 31 64Q24 57 31 48Z"/>'+
      '<circle cx="40" cy="48" r="2.4"/><circle cx="54" cy="48" r="2.4"/>'+
      '<path d="M40 61Q47 64 54 61Q47 72 40 61Z" fill="'+enamel+'"/></g>';
    return coins[ch]='<svg class="wbab-pc" viewBox="0 0 100 100" aria-hidden="true" focusable="false">'+
      '<circle cx="50" cy="54" r="43" fill="'+edge+'" stroke="#111827" stroke-width="3"/>'+
      '<circle cx="50" cy="48" r="42" fill="'+enamel+'" stroke="#ffe2a0" stroke-width="3"/>'+
      '<circle cx="50" cy="48" r="34" fill="none" stroke="#ffdf9d" '+(red?'stroke-width="2.8"':'stroke-width="5" stroke-linecap="round" stroke-dasharray="0.3 11"')+'/>'+
      (king?santa:'<path d="M30 35Q43 19 64 30" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".19"/>')+'</svg>';
  }
  function checkerPiece(ch) {
    if(festive("checkers"))return holidayCoin(ch);
    var black = ch === 'b' || ch === 'B', king = ch === 'B' || ch === 'W';
    var fill = black ? INK : PARCH, line = black ? BRONZE : IRON;
    return '<svg class="wbab-pc" viewBox="0 0 100 100" aria-hidden="true" focusable="false">' +
      '<circle cx="50" cy="54" r="38" fill="' + line + '" opacity=".55"/>' +
      '<circle cx="50" cy="50" r="38" fill="' + fill + '" stroke="' + line + '" stroke-width="4"/>' +
      '<circle cx="50" cy="50" r="27" fill="none" stroke="' + line + '" stroke-width="2.5" opacity=".8"/>' +
      (king ? '<g fill="' + line + '" stroke="' + line + '">' + CROWN + '</g>' : '') + '</svg>';
  }
  var PIECE_NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
  var VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };

  /* ---------------- game adapters ---------------- */
  function chessAdapter(api) {
    return {
      key: 'chess', api: api, first: 'w', glob: 'WBW_CHESS', file: REG.files.chess,
      create: function () { return api.create(); }, freeOf: function () { return false; },
      sq: function (r, f) { return 'abcdefgh'.charAt(f) + (8 - r); },
      grid: function (st) { return api.board(st); },
      playable: function () { return true; },
      piece: function (ch) { return chessPiece(ch); },
      owner: function (ch) { return ch ? (ch === ch.toUpperCase() ? 'w' : 'b') : null; },
      label: function (ch) { return sideName('chess',ch===ch.toUpperCase()?'w':'b').toLowerCase()+' ' + PIECE_NAME[ch.toLowerCase()]; },
      status: function (st) { return api.status(st); },
      turn: function (st) { return api.turn(st); },
      moves: function (st) { return api.legalMoves(st); },
      apply: function (st, m) { return api.apply(st, m); },
      replay: function (list) { return api.replay(list); },
      last: function (st) { var l = api.lastMove(st); return l ? [l.from, l.to] : []; },
      checkSq: function (st) { var s = api.status(st); return s.check ? api.kingSquare(st, s.turn) : null; },
      moveText: function (st) { var s = st.sans || []; var out = []; for (var i = 0; i < s.length; i += 2) out.push(((i / 2) + 1) + '. ' + s[i] + (s[i + 1] ? ' ' + s[i + 1] : '')); return out.join('  '); },
      lost: function (st) {   // pieces each side has lost, for the captured rows
        var c = api.captured(st);
        return { w: c.w.map(function (x) { return x; }), b: c.b.map(function (x) { return x; }) };
      },
      lostHtml: function (list) { return list.map(function (x) { return '<span class="wbab-cap">' + chessPiece(x) + '</span>'; }).join(''); },
      edge: function (list) { var v = 0; list.forEach(function (x) { v += VAL[x.toLowerCase()] || 0; }); return v; },
      head: function (m) { return m.from; },
      rcOf: function (sq) { return [8 - +sq.charAt(1), 'abcdefgh'.indexOf(sq.charAt(0))]; },
      anim: function (prev, mv) {   // FIX100_CHECKERS_INPUT: what slides and what fades for one move (uci)
        var g = api.board(prev), a = this.rcOf(mv.slice(0, 2)), b = this.rcOf(mv.slice(2, 4)), ch = g[a[0]][a[1]];
        var legs = [{ ch: ch, path: [a, b] }], caps = [], to = g[b[0]][b[1]];
        if (to) caps.push({ ch: to, rc: b, at: 1 });
        else if (ch && ch.toLowerCase() === 'p' && a[1] !== b[1] && g[a[0]][b[1]]) caps.push({ ch: g[a[0]][b[1]], rc: [a[0], b[1]], at: 1 });   // en passant
        if (ch && ch.toLowerCase() === 'k' && Math.abs(a[1] - b[1]) === 2) { var f0 = b[1] > a[1] ? 7 : 0, f1 = b[1] > a[1] ? 5 : 3; if (g[a[0]][f0]) legs.push({ ch: g[a[0]][f0], path: [[a[0], f0], [a[0], f1]] }); }
        return { legs: legs, caps: caps };
      }
    };
  }
  function checkersAdapter(api) {
    return {
      key: 'checkers', api: api, first: 'b', glob: 'WBW_CHECKERS', file: REG.files.checkers,
      create: function (o) { return o && o.free === true ? api.create(null, null, { free: true }) : api.create(); },   // NOJUMP1
      freeOf: function (st) { return !!(st && st.free === true); },
      sq: function (r, f) { var n = api.idxOf(r, f); return n < 0 ? null : String(n); },
      grid: function (st) { return api.board(st); },
      playable: function (r, f) { return ((r + f) & 1) === 1; },
      piece: function (ch) { return checkerPiece(ch); },
      owner: function (ch) { return ch ? (ch === 'b' || ch === 'B' ? 'b' : 'w') : null; },
      label: function (ch) { return sideName('checkers',ch.toLowerCase()).toLowerCase()+' ' + (ch === 'B' || ch === 'W' ? 'king' : 'piece'); },
      status: function (st) { return api.status(st); },
      turn: function (st) { return api.turn(st); },
      moves: function (st) { return api.legalMoves(st); },
      apply: function (st, m) { return api.apply(st, m); },
      replay: function (list) { return api.replay(list); },
      last: function (st) { var l = api.lastMove(st); return l ? l.path.map(String) : []; },
      checkSq: function () { return null; },
      moveText: function (st) { var s = st.moves; var out = []; for (var i = 0; i < s.length; i += 2) out.push(((i / 2) + 1) + '. ' + s[i] + (s[i + 1] ? ' ' + s[i + 1] : '')); return out.join('  '); },
      lost: function (st) { var c = api.captured(st), o = { w: [], b: [] }, i; for (i = 0; i < c.w; i++) o.w.push('w'); for (i = 0; i < c.b; i++) o.b.push('b'); return o; },
      lostHtml: function (list) { return list.length ? '<span class="wbab-cap">' + checkerPiece(list[0]) + '</span><span class="wbab-capn">× ' + list.length + '</span>' : ''; },
      edge: function (list) { return list.length; },
      head: function (m) { return String(m.path[0]); },
      rcOf: function (sq) { return api.rc(+sq); },
      anim: function (prev, mv) {   // FIX100_CHECKERS_INPUT: the piece slides hop by hop; each jumped piece fades on its hop
        var g = api.board(prev), pts = mv.split(/[-x]/).map(function (x) { return api.rc(+x); }), caps = [];
        if (mv.indexOf('x') > 0) for (var i = 1; i < pts.length; i++) { var r = (pts[i - 1][0] + pts[i][0]) / 2, f = (pts[i - 1][1] + pts[i][1]) / 2; caps.push({ ch: g[r][f], rc: [r, f], at: i }); }
        return { legs: [{ ch: g[pts[0][0]][pts[0][1]], path: pts }], caps: caps };
      }
    };
  }

  /* ---------------- bot driver: Web Worker, main-thread fallback ---------------- */
  var worker = null, workerBroken = false, reqId = 0, pending = {};
  function warmUp(ad) {   // one small search in the worker while the player reads the board (JIT start-up off the clock)
    if (workerBroken || typeof global.Worker !== 'function' || ad.warmed) return;
    ad.warmed = true;
    botMove(ad, ad.create(), 'KNIGHT', 1, true).then(function () { }, function () { });
  }
  function botMove(ad, st, tier, seed, warm) {
    var budget = (ad.api.TIERS[tier] || {}).ms || 900;
    return new Promise(function (resolve, reject) {
      if (!workerBroken && typeof global.Worker === 'function') {
        try {
          if (!worker) {
            worker = new Worker(REG.files.worker);
            worker.onmessage = function (e) { var d = e.data || {}, p = pending[d.id]; if (!p) return; delete pending[d.id]; if (d.ok) p.res(d.r); else p.rej(new Error(d.err)); };
            worker.onerror = function () { workerBroken = true; var ks = Object.keys(pending); ks.forEach(function (k) { var p = pending[k]; delete pending[k]; p.fallback(); }); worker = null; };
          }
          var id = ++reqId;
          pending[id] = { res: resolve, rej: reject, fallback: function () { if (warm) resolve(null); else local(); } };
          worker.postMessage({ id: id, url: ad.file, global: ad.glob, state: st, tier: tier, seed: seed, ms: budget, warm: !!warm });
          return;
        } catch (e) { workerBroken = true; }
      }
      if (warm) { resolve(null); return; }
      local();
      function local() {
        setTimeout(function () {
          try { var t0 = Date.now(); var r = ad.api.botMove(st, { tier: tier, seed: seed, ms: Math.min(budget, 600), now: function () { return Date.now(); } }); resolve({ move: r.uci || r.move, depth: r.depth, nodes: r.nodes, ms: Date.now() - t0, local: true }); }
          catch (x) { reject(x); }
        }, 30);
      }
    });
  }

  /* ---------------- styles ---------------- */
  var CSS = [
    '.wbab-root{box-sizing:border-box;width:100%;max-width:560px;margin:0 auto;height:100%;display:flex;flex-direction:column;background:var(--ink-navy,#0a0d1d);color:var(--cream,#efe6cc);border:2px solid var(--bronze,#8a6d2f);border-radius:10px;overflow:hidden;font-family:var(--font-body,"Alegreya",Georgia,serif);-webkit-tap-highlight-color:transparent;position:relative}',
    '.wbab-root *{box-sizing:border-box}',
    '.wbab-head{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--bronze-dk,#5d4a1e);min-height:52px}',
    '.wbab-head h2{flex:1 1 auto;margin:0;text-align:center;font-family:var(--font-head,"Cinzel",serif);font-size:19px;letter-spacing:2px;color:var(--gold-hi,#f0c75e)}',
    '.wbab-hbtn{font-family:var(--font-head,"Cinzel",serif);font-size:12px;font-weight:700;letter-spacing:1px;background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);border:1px solid var(--bronze,#8a6d2f);border-radius:6px;min-height:40px;min-width:76px;padding:6px 10px;cursor:pointer}',
    '.wbab-hbtn:active,.wbab-big:active,.wbab-seg button:active{border-color:var(--gold-hi,#f0c75e)}',
    '.wbab-hspace{min-width:76px}',
    '.wbab-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:12px}',
    '.wbab-sec{border:1px solid var(--bronze-dk,#5d4a1e);border-radius:8px;padding:12px;background:rgba(36,23,8,.45)}',
    '.wbab-k{font-family:var(--font-head,"Cinzel",serif);font-size:13px;letter-spacing:1.5px;color:var(--gold-hi,#f0c75e);margin:0 0 8px}',
    '.wbab-k2{font-size:11px;letter-spacing:1.5px;color:var(--cream-dim,#b3a888);margin:10px 0 6px;font-family:var(--font-head,"Cinzel",serif)}',
    '.wbab-sub{font-size:13px;color:var(--cream-dim,#b3a888);margin:4px 0 0;line-height:1.35}',
    '.wbab-seg{display:flex;gap:6px}',
    '.wbab-seg button{flex:1 1 0;min-height:44px;font-family:var(--font-head,"Cinzel",serif);font-size:13px;font-weight:700;letter-spacing:1px;border-radius:6px;border:2px solid var(--bronze-dk,#5d4a1e);background:#1d1608;color:var(--cream,#efe6cc);cursor:pointer;padding:4px}',
    '.wbab-seg button[aria-pressed="true"]{background:#54431a;border-color:var(--bronze,#8a6d2f);color:#ffe9a3}',
    '.wbab-big{display:block;width:100%;min-height:48px;margin-top:12px;font-family:var(--font-head,"Cinzel",serif);font-weight:700;font-size:15px;letter-spacing:2px;background:var(--bronze-dk,#5d4a1e);color:var(--parchment,#e9dcba);border:2px solid var(--gold,#d4af37);border-radius:8px;cursor:pointer}',
    '.wbab-big.wbab-alt{background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);border-color:var(--bronze,#8a6d2f)}',
    '.wbab-big[disabled]{opacity:.5;cursor:default}',
    '.wbab-row{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--bronze-dk,#5d4a1e);min-height:52px}',
    '.wbab-row:last-child{border-bottom:0}',
    '.wbab-row .wbab-who{flex:1 1 auto;min-width:0}',
    '.wbab-row .wbab-who b{display:block;color:var(--cream,#efe6cc);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}',
    '.wbab-row .wbab-who span{display:block;font-size:12.5px;color:var(--cream-dim,#b3a888)}',
    '.wbab-row .wbab-who span.wbab-hot{color:var(--gold-hi,#f0c75e)}',
    '.wbab-row button{flex:0 0 auto;min-height:44px;min-width:44px;padding:6px 12px;font-family:var(--font-head,"Cinzel",serif);font-size:12px;font-weight:700;letter-spacing:1px;border-radius:6px;border:1px solid var(--bronze,#8a6d2f);background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);cursor:pointer}',
    '.wbab-msg{min-height:18px;font-size:13px;color:var(--cream-dim,#b3a888);margin-top:6px}',
    '.wbab-msg.wbab-bad{color:#ff9aa2}',
    /* game view */
    '.wbab-game{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;align-items:center;padding:6px 8px 8px;gap:6px}',
    '.wbab-bar{flex:0 0 auto;width:100%;display:flex;align-items:center;gap:8px;min-height:30px;font-size:14px}',
    '.wbab-bar .wbab-name{font-family:var(--font-head,"Cinzel",serif);font-size:13px;letter-spacing:1px;color:var(--cream,#efe6cc);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46%}',
    '.wbab-bar .wbab-dot{width:12px;height:12px;border-radius:50%;flex:0 0 auto;border:1.5px solid var(--bronze,#8a6d2f)}',
    '.wbab-bar .wbab-caps{flex:1 1 auto;display:flex;align-items:center;flex-wrap:nowrap;overflow:hidden;min-width:0}',
    '.wbab-cap{display:inline-block;width:18px;height:18px;margin-right:-4px}',
    '.wbab-cap svg{width:100%;height:100%}',
    '.wbab-capn{font-size:12.5px;color:var(--cream-dim,#b3a888);margin-left:8px}',
    '.wbab-edge{font-size:12.5px;color:var(--cream-dim,#b3a888);margin-left:8px}',
    '.wbab-clock{font-variant-numeric:tabular-nums;font-size:13px;color:var(--cream-dim,#b3a888);flex:0 0 auto}',
    '.wbab-clock.wbab-on{color:var(--gold-hi,#f0c75e)}',
    '.wbab-stage{flex:1 1 auto;min-height:0;width:100%;display:flex;align-items:flex-start;justify-content:center;padding-top:4px}',
    '.wbab-col{display:flex;flex-direction:column;gap:4px;max-width:100%}',
    '.wbab-board{display:grid;grid-template-columns:repeat(8,1fr);grid-template-rows:repeat(8,1fr);border:3px solid var(--bronze,#8a6d2f);border-radius:4px;box-shadow:0 0 0 1px #000,0 4px 14px rgba(0,0,0,.5);touch-action:manipulation;user-select:none;-webkit-user-select:none}',
    '.wbab-sq{position:relative;border:0;margin:0;padding:0;display:flex;align-items:center;justify-content:center;cursor:pointer;background:linear-gradient(145deg,#ead9b1,#d9c498);outline:none;-webkit-tap-highlight-color:transparent}',
    '.wbab-sq.wbab-dk{background:linear-gradient(145deg,#957348,#795a37)}',
    '.wbab-root[data-game="chess"] .wbab-stage{background:radial-gradient(ellipse at 50% 7%,#36271e 0,transparent 61%),#101322}',
    '.wbab-root[data-game="checkers"] .wbab-stage{background:radial-gradient(ellipse at 50% 9%,#30374a 0,transparent 62%),#0d1123}',
    '.wbab-root .wbab-board{border-color:#a9874c;box-shadow:0 0 0 1px #3c2c16,0 0 0 3px #18151b,0 7px 14px #0008}',
    '.wbab-board::before{content:"";position:absolute;inset:-3px;z-index:5;pointer-events:none;background:linear-gradient(90deg,#f0d496,#f0d496) 0 0/19px 2px,linear-gradient(#f0d496,#f0d496) 0 0/2px 19px,linear-gradient(90deg,#f0d496,#f0d496) 100% 0/19px 2px,linear-gradient(#f0d496,#f0d496) 100% 0/2px 19px,linear-gradient(90deg,#f0d496,#f0d496) 0 100%/19px 2px,linear-gradient(#f0d496,#f0d496) 0 100%/2px 19px,linear-gradient(90deg,#f0d496,#f0d496) 100% 100%/19px 2px,linear-gradient(#f0d496,#f0d496) 100% 100%/2px 19px;background-repeat:no-repeat}',
    '.wbab-root[data-game="chess"] .wbab-sq{background:#ddc198}',
    '.wbab-root[data-game="chess"] .wbab-sq.wbab-dk{background:#825244}',
    '.wbab-root[data-game="checkers"] .wbab-sq{background:#d3c4a2}',
    '.wbab-root[data-game="checkers"] .wbab-sq.wbab-dk{background:#646f82}',
    '.wbab-root[data-game="chess"] .wbab-sq.wbab-dk .wbab-co{color:#f7e3ba}',
    '.wbab-root[data-game="checkers"] .wbab-sq.wbab-dk .wbab-co{color:#fff0ce}',
    '.wbab-root .wbab-sq:focus-visible{box-shadow:inset 0 0 0 3px #a9d2ff}',
    '.wbab-sq.wbab-origin::after{content:"";position:absolute;inset:34%;border-radius:50%;border:2px solid #422d19;box-shadow:0 0 0 2px #fbe2a2;z-index:2}',
    '.wbab-sq.wbab-destination::before{box-shadow:inset 0 0 0 3px #ffdc72}',
    '.wbab-line .wbab-fromto{display:block}.wbab-line .wbab-fromto::first-letter{text-transform:uppercase}',
    '.wbab-root .wbab-sq:disabled{cursor:default;opacity:1}',
    '.wbab-root .wbab-review{display:flex;align-items:center;gap:4px;overflow:hidden;border-top:1px solid #856638}',
    '.wbab-review button{flex:none;height:44px;min-width:44px;border:0;border-radius:6px;background:#372a1b;color:#ffda80;font:27px Georgia,serif;cursor:pointer;padding:0 8px;touch-action:manipulation}',
    '.wbab-review button:disabled{opacity:.4;cursor:default}',
    '.wbab-review button:focus-visible{outline:2px solid white;outline-offset:-3px}',
    '.wbab-rail{position:relative;min-width:0;flex:1;display:flex;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain}',
    '.wbab-rail button{color:#efe6cc;background:none;font:600 15px Georgia,serif}',
    '.wbab-rail button[aria-current]{color:#ffda80;background:#f0c75e1a;box-shadow:inset 0 -3px #e9b854}',
    '.wbab-sq.wbab-off{cursor:default}',
    '.wbab-sq:focus-visible{box-shadow:inset 0 0 0 3px #7fb2ff}',
    'html.xm100 .wbab-root[data-game="chess"] .wbab-sq{background:#f0e3c7}',
    'html.xm100 .wbab-root[data-game="chess"] .wbab-sq.wbab-dk{background:#000000}',
    'html.xm100 .wbab-root[data-game="chess"] .wbab-stage{background:#000}',
    'html.xm100 .wbab-root[data-game="chess"] .wbab-pc{width:96%;height:96%}',
    '.wbab-sq .wbab-pc{width:88%;height:88%;position:relative;z-index:2;pointer-events:none}',
    '.wbab-sq.wbab-last::before{content:"";position:absolute;inset:0;background:rgba(240,199,94,.42);z-index:1}',
    '.wbab-sq.wbab-mj::before{content:"";position:absolute;inset:0;box-shadow:inset 0 0 0 3px #f0c75e;z-index:1}',
    '.wbab-sq.wbab-sel::before{content:"";position:absolute;inset:0;background:rgba(240,199,94,.55);box-shadow:inset 0 0 0 3px #f0c75e;z-index:1}',
    '.wbab-sq.wbab-path::before{content:"";position:absolute;inset:0;background:rgba(240,199,94,.35);z-index:1}',
    '.wbab-sq.wbab-chk::before{content:"";position:absolute;inset:0;background:radial-gradient(circle,rgba(214,40,40,.95) 0%,rgba(214,40,40,.6) 40%,rgba(214,40,40,0) 75%);z-index:1}',
    '.wbab-sq.wbab-tgt::after{content:"";position:absolute;width:30%;height:30%;border-radius:50%;background:#201c26;box-shadow:0 0 0 2px #f4dfaa;z-index:3;pointer-events:none}',
    '.wbab-sq.wbab-tgt.wbab-cap-t::after{width:92%;height:92%;background:none;border:3px solid #f4dfaa;box-shadow:inset 0 0 0 1px #201c26,0 0 0 1px #201c26}',
    '.wbab-co{position:absolute;font-size:10px;line-height:1;font-weight:700;z-index:2;pointer-events:none;font-family:var(--font-body,Georgia,serif)}',
    '.wbab-co.wbab-cf{right:2px;bottom:1px}.wbab-co.wbab-cr{left:2px;top:2px}',
    '.wbab-sq .wbab-co{color:#7d6229}.wbab-sq.wbab-dk .wbab-co{color:#e6d6ab}',
    '.wbab-status{flex:0 0 auto;width:100%;display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;min-height:44px}',
    '.wbab-status>span{flex:0 0 auto;display:flex;gap:8px;margin-left:auto}',
    '.wbab-status .wbab-line{flex:1 1 140px;min-width:0;font-size:15px;color:var(--cream,#efe6cc)}',
    '.wbab-status .wbab-line b{color:var(--gold-hi,#f0c75e);font-weight:600}',
    '.wbab-status .wbab-line .wbab-rw{display:block;font-size:13px;color:var(--gold-hi,#f0c75e);margin-top:2px}',   /* FIX100_ARCADEREWARD */
    '.wbab-status button{flex:0 0 auto;min-height:44px;padding:6px 12px;font-family:var(--font-head,"Cinzel",serif);font-size:12px;font-weight:700;letter-spacing:1px;border-radius:6px;border:1px solid var(--bronze,#8a6d2f);background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);cursor:pointer}',
    '.wbab-movelist{flex:0 0 auto;width:100%;font-size:12.5px;color:var(--cream-dim,#b3a888);white-space:nowrap;overflow-x:auto;overflow-y:hidden;min-height:20px;scrollbar-width:none;font-variant-numeric:tabular-nums}',
    '.wbab-movelist::-webkit-scrollbar{display:none}',
    '.wbab-sheet{position:absolute;inset:0;z-index:20;background:rgba(5,7,16,.78);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.wbab-sheet[hidden]{display:none}',
    '.wbab-card{width:100%;max-width:340px;background:var(--ink-navy,#0a0d1d);border:2px solid var(--bronze,#8a6d2f);border-radius:10px;padding:16px;text-align:center}',
    '.wbab-card h3{margin:0 0 6px;font-family:var(--font-head,"Cinzel",serif);font-size:20px;letter-spacing:2px;color:var(--gold-hi,#f0c75e)}',
    '.wbab-card p{margin:0 0 6px;font-size:15px}',
    '.wbab-card .wbab-btns{display:flex;gap:10px;margin-top:12px}',
    '.wbab-card .wbab-btns button{flex:1 1 0;margin-top:0}',
    '.wbab-promo{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px}',
    '.wbab-promo button{aspect-ratio:1;border-radius:8px;border:2px solid var(--bronze,#8a6d2f);background:#d8c69a;cursor:pointer;padding:4px;min-height:56px}',
    '.wbab-promo svg{width:100%;height:100%}',
    '@media (min-width:900px){.wbab-head{min-height:48px}}',
    /* FIX100_CHECKERS_INPUT: drag a piece (finger or mouse), moves slide hop by hop, captured pieces fade where they stood */
    '.wbab-board{position:relative;touch-action:none;-webkit-touch-callout:none}',
    '.wbab-fx{position:absolute;left:0;top:0;width:0;height:0;z-index:6;pointer-events:none}',
    '.wbab-fly{position:absolute;left:0;top:0;pointer-events:none;will-change:transform;display:flex;align-items:center;justify-content:center}',
    '.wbab-fly svg{width:88%;height:88%}',
    '.wbab-fly.wbab-drag{filter:drop-shadow(0 6px 6px rgba(0,0,0,.55))}',
    '.wbab-fly.wbab-drag svg{width:104%;height:104%}',
    '.wbab-sq.wbab-hide .wbab-pc{visibility:hidden}',
    '.wbab-sq.wbab-ghost .wbab-pc{opacity:.3}',
    '.wbab-sq.wbab-over::before{content:"";position:absolute;inset:0;box-shadow:inset 0 0 0 4px #f0c75e;background:rgba(240,199,94,.3);z-index:1}',
    /* ARCADEFX1 */
    '.wbab-fly .wbab-pc{transform-origin:50% 88%}',
    '.wbab-glint{position:absolute;inset:6%;border-radius:50%;overflow:hidden;pointer-events:none}',
    '.wbab-glint i{position:absolute;top:-20%;bottom:-20%;left:-60%;width:45%;transform:skewX(-20deg);background:linear-gradient(90deg,rgba(255,240,190,0),rgba(255,240,190,.85),rgba(255,240,190,0))}',
    '@media (prefers-reduced-motion:no-preference){.wbab-sq.wbab-chk::before{animation:wbabChk .22s cubic-bezier(.2,.8,.2,1) .2s 2 both}}',
    '@keyframes wbabChk{0%{transform:scale(1);opacity:1}50%{transform:scale(1.45);opacity:.55}100%{transform:scale(1);opacity:1}}',
    '.wbab-line.wbab-shine{position:relative;overflow:hidden}',
    '.wbab-line.wbab-shine::after{content:"";position:absolute;top:0;bottom:0;left:0;width:40%;pointer-events:none;background:linear-gradient(100deg,rgba(240,199,94,0),rgba(255,226,140,.55),rgba(240,199,94,0));animation:wbabShine .6s cubic-bezier(.2,.8,.2,1) .15s both}',
    '@keyframes wbabShine{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}',
    '.wbab-line b{display:inline-block}'
  ].join('');

  /* ARCADEFX1: one curve for every board-game motion (fast start, soft finish); off with Reduce Motion; gold flourishes off with EFFECTS */
  var FX_EASE = 'cubic-bezier(.2,.8,.2,1)';
  function fxMotion() { return !tryv(function () { return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; }, false) && typeof doc.body.animate === 'function'; }
  function fxFlair() { return fxMotion() && tryv(function () { return global.localStorage.getItem('wbw_arcade_fx') !== '0'; }, true); }

  /* ---------------- the view ---------------- */
  var VIEW = null;   // one at a time

  function open(container, key, opts) {
    opts = opts || {};
    close();
    var api = key === 'chess' ? global.WBW_CHESS : global.WBW_CHECKERS;
    if (!api) throw new Error('engine not loaded');
    var ad = key === 'chess' ? chessAdapter(api) : checkersAdapter(api);
    var cab = container.querySelector('.wbwa-root');
    var root = el('div', 'wbab-root'); root.setAttribute('data-game', key);
    var style = el('style'); style.textContent = CSS; root.appendChild(style);
    var head = el('div', 'wbab-head');
    var backB = btn('wbab-hbtn', T.back, function () { onBack(); });
    var h2 = el('h2', '', T.title[key]);
    var rightSlot = el('span', 'wbab-hspace');
    head.appendChild(backB); head.appendChild(h2); head.appendChild(rightSlot);
    root.appendChild(head);
    var body = el('div', 'wbab-body'); body.style.cssText = 'flex:1 1 auto;min-height:0;display:flex;flex-direction:column';
    root.appendChild(body);
    var sheet = el('div', 'wbab-sheet'); sheet.hidden = true; root.appendChild(sheet);
    if (cab) cab.style.display = 'none';
    container.appendChild(root);

    var V = VIEW = { key: key, ad: ad, root: root, container: container, cab: cab, body: body, sheet: sheet, backB: backB, screen: 'menu',
      g: null, sel: null, timers: [], ro: null, busy: false, dead: false, pvp: null, chat: null };
    /* ARCADECHAT1 (Tom 2026-12-14 "Any thing that has online chess checkers etc should have a chat", "No bots on those"):
       the shared Arcade chat (arcade-chat.*.js) in the header; shown in online games only, never against a bot */
    if (global.WBW_ARCADE_CHAT) {
      try {
        V.chat = global.WBW_ARCADE_CHAT.create({ host: root, btnClass: 'wbab-hbtn',
          title: function () { var g = V.g; return g && g.mode === 'pvp' && g.names ? g.names[g.side === 'w' ? 'b' : 'w'] : ''; } });
        rightSlot.appendChild(V.chat.button);
      } catch (e) { V.chat = null; }
    }

    function clearTimers() { V.pvpReload = null; V.review = null; if (V.ro) { V.ro.disconnect(); V.ro = null; } V.timers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); V.timers = []; }
    function onBack() {
      if (V.screen === 'game' || V.screen === 'pick') { showMenu(); return; }
      close();
    }
    V.close = function () { V.dead = true; clearTimers(); if (V.chat) V.chat.destroy(); if (root.parentNode) root.parentNode.removeChild(root); if (cab) cab.style.display = ''; };

    /* ---------- menu ---------- */
    function mine() { return lsMine(); }
    function saved() { var m = mine(); var g = m[key]; return g && g.state && !g.over ? g : null; }
    function rec(lvl) { var m = mine(); var r = (m.rec && m.rec[key] && m.rec[key][lvl]) || {}; return { w: r.w | 0, l: r.l | 0, d: r.d | 0 }; }
    function prefs() { var m = mine(); var p = (m.prefs && m.prefs[key]) || {}; return { lvl: LEVELS.indexOf(p.lvl) >= 0 ? p.lvl : 'KNIGHT', side: p.side === 'b' ? 'b' : (p.side === 'w' ? 'w' : ad.first), free: key === 'checkers' && p.free === true }; }
    function setPrefs(p) { var m = mine(); m.prefs = m.prefs || {}; m.prefs[key] = p; lsSave(m); }

    // NOJUMP1: JUMPS FORCED / OPTIONAL (checkers), with one plain line under it saying what the pick means
    function jumpsRow(sec, on, set) {
      sec.appendChild(el('p', 'wbab-k2', T.jumpsH));
      var sg = el('div', 'wbab-seg'); sg.setAttribute('role', 'group'); sg.setAttribute('aria-label', T.jumpsH);
      var sub = el('p', 'wbab-sub', on ? T.jumpsSub.optional : T.jumpsSub.forced);
      [['forced', false], ['optional', true]].forEach(function (o) {
        var b = btn('', T.jumps[o[0]], function () { set(o[1]); sub.textContent = o[1] ? T.jumpsSub.optional : T.jumpsSub.forced; Array.prototype.forEach.call(sg.children, function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-free') === String(o[1]))); }); });
        b.setAttribute('data-free', String(o[1])); b.setAttribute('aria-pressed', String(o[1] === !!on)); sg.appendChild(b);
      });
      sec.appendChild(sg); sec.appendChild(sub);
    }
    V.jumpsRow = jumpsRow;
    function showMenu() {
      if (V.chat) V.chat.setGame(null);
      clearTimers(); V.screen = 'menu'; V.g = null; V.anim = false; V.animOpp = false; V.busy = false; V.hideCells = null; V.drag = null; V.animTok = (V.animTok | 0) + 1; V.sel = null; V.sheet.hidden = true;
      body.innerHTML = '';
      var sc = el('div', 'wbab-scroll'); body.appendChild(sc);
      var sv = saved();
      if (sv) {
        var rs = el('div', 'wbab-sec');
        rs.appendChild(el('p', 'wbab-k', T.resume));
        var st0 = sv.state, n = Math.floor(st0.moves.length / 2) + 1, mineTurn = ad.turn(st0) === sv.side;
        rs.appendChild(el('p', 'wbab-sub', T.resumeSub(sv.lvl, n, mineTurn) + (ad.freeOf(st0) ? ' · ' + T.jumpsOpt : '')));
        rs.appendChild(btn('wbab-big', T.resume, function () { startBot(sv); }));
        sc.appendChild(rs);
      }
      var p = prefs();
      var sec = el('div', 'wbab-sec');
      sec.appendChild(el('p', 'wbab-k', T.botH));
      sec.appendChild(el('p', 'wbab-k2', T.levelH));
      var seg = el('div', 'wbab-seg'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', T.levelH);
      var recLine = el('p', 'wbab-sub', T.record(rec(p.lvl)));
      LEVELS.forEach(function (lv) {
        var b = btn('', lv, function () { p.lvl = lv; setPrefs(p); Array.prototype.forEach.call(seg.children, function (c) { c.setAttribute('aria-pressed', String(c.textContent === lv)); }); recLine.textContent = T.record(rec(lv)); rwLine.textContent = rwMenu(lv); rwLine.hidden = !rwLine.textContent; });
        b.setAttribute('aria-pressed', String(lv === p.lvl)); seg.appendChild(b);
      });
      var rwLine = el('p', 'wbab-sub wbab-rwm', rwMenu(p.lvl));   /* FIX100_ARCADEREWARD */
      rwLine.hidden = !rwLine.textContent;
      sec.appendChild(seg); sec.appendChild(recLine); sec.appendChild(rwLine);
      sec.appendChild(el('p', 'wbab-k2', T.sideH));
      var seg2 = el('div', 'wbab-seg'); seg2.setAttribute('role', 'group'); seg2.setAttribute('aria-label', T.sideH);
      (key === 'chess' ? ['w', 'b'] : ['b', 'w']).forEach(function (sd) {
        var b = btn('', sideName(key,sd), function () { p.side = sd; setPrefs(p); Array.prototype.forEach.call(seg2.children, function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-side') === sd)); }); });
        b.setAttribute('data-side', sd); b.setAttribute('aria-pressed', String(sd === p.side)); seg2.appendChild(b);
      });
      sec.appendChild(seg2);
      sec.appendChild(el('p', 'wbab-sub', festive(key)?'Red moves first.':T.firstMove[key]));
      if (key === 'checkers') jumpsRow(sec, p.free, function (v) { p.free = v; setPrefs(p); });   // NOJUMP1
      sec.appendChild(btn('wbab-big' + (sv ? ' wbab-alt' : ''), sv ? T.newGame : T.start, function () {
        startBot({ lvl: p.lvl, side: p.side, state: ad.create({ free: p.free }), seed: (Date.now() & 0x7fffffff), over: false });
      }));
      sc.appendChild(sec);
      if (PVP.enabled()) PVP.menu(V, sc);
    }

    /* ---------- game view (shared by bot + challenge) ---------- */
    // A review position belongs to this board, never to the saved or network game.
    function chessReview(d) {
      var cursor = null, shown = null, history = [], marked = null, enteredAt = 0;
      var rail = el('div', 'wbab-rail');
      var previous = btn('', '‹', function () { go(index() - 1); });
      var next = btn('', '›', function () { go(index() + 1); });
      var resume = btn('', 'LIVE', function () { go(history.length); });
      previous.setAttribute('aria-label', 'Previous move');
      next.setAttribute('aria-label', 'Next move');
      d.line.setAttribute('aria-live', 'polite');
      d.ml.classList.add('wbab-review');
      d.ml.setAttribute('role', 'group');
      d.ml.append(previous, rail, next);

      function index() { return cursor === null ? history.length : cursor; }
      function go(n) {
        if (!V.g || V.dead || V.drag || !sheet.hidden || d !== V.dom || blocked(V.g) || n < 0 || n > history.length || n === index()) return;
        if (n === history.length) { cursor = shown = null; }
        else {
          shown = ad.replay(history.slice(0, n));
          cursor = n;
          if (!resume.parentNode) enteredAt = history.length;
        }
        V.sel = null;
        render();
      }
      function blocked(G) {
        return G.bad || V.anim || (G.mode === 'pvp' && V.busy);
      }
      function position(G) {
        var moves = G.state.moves;
        // Polls replace G. Preserve the view only across genuine continuations.
        if (G.bad || moves.length < history.length || history.some(function (m, i) { return m !== moves[i]; })) {
          cursor = shown = marked = null;
          history = [];
          rail.textContent = '';
        }
        return shown || G.state;
      }
      function add(n, san) {
        var label = n ? (n % 2 ? ((n + 1) / 2) + '. ' : '') + san : 'Start';
        var b = btn('', label, function () { go(n); });
        if (n) b.setAttribute('aria-label', (n % 2 ? 'White ' : 'Black ') + Math.ceil(n / 2) + ', ' + san);
        rail.appendChild(b);
      }

      // Bot time measures this visit only. The live server deadline stays authoritative online.
      var elapsed = el('span', 'wbab-clock wbab-on');
      var since = 0, ply = -1;
      function tick() {
        if (elapsed.isConnected) elapsed.textContent = hms(Date.now() - since).replace(/^00:/, '') + ' elapsed';
      }
      function paint(G, over) {
        if (G.mode === 'bot' && !over) {
          if (ply !== G.state.moves.length) {
            if (ply < 0) V.timers.push(setInterval(tick, 1000));
            ply = G.state.moves.length;
            since = Date.now();
          }
          var bar = ad.turn(G.state) === G.side ? d.bot : d.top;
          if (elapsed.parentNode !== bar) bar.appendChild(elapsed);
          tick();
        } else elapsed.remove();
        var disabled = !!blocked(G);
        if (!rail.firstChild) add(0);
        if (!G.bad && history !== G.state.moves) {
          for (var i = history.length; i < G.state.moves.length; i++) add(i + 1, (G.state.sans || [])[i] || G.state.moves[i]);
          history = G.state.moves;
        }
        previous.disabled = disabled || index() === 0;
        next.disabled = disabled || cursor === null;
        rail.inert = disabled;
        var current = rail.children[index()];
        if (current !== marked) {
          if (marked) marked.removeAttribute('aria-current');
          marked = current;
          marked.setAttribute('aria-current', 'step');
          rail.scrollLeft = current.offsetLeft - (rail.clientWidth - current.offsetWidth) / 2;
        }
        if (cursor === null) return false;
        var move = history[cursor - 1];
        var label = 'Start';
        if (move) {
          var initial = shown.sans[cursor - 1].charAt(0);
          var piece = initial === 'O' ? 'king' : /[KQRBN]/.test(initial) ? PIECE_NAME[initial.toLowerCase()] : 'pawn';
          label = piece + ' ' + move.slice(0, 2) + ' → ' + move.slice(2, 4);
        }
        d.line.textContent = 'Review ' + cursor + '/' + history.length;
        d.line.appendChild(el('b', 'wbab-fromto', label));
        resume.textContent = over ? 'RESULT' : 'LIVE' + (history.length > enteredAt ? ' +' + (history.length - enteredAt) : '');
        if (!resume.parentNode) d.act.replaceChildren(resume);
        return true;
      }
      return { position: position, paint: paint, active: function () { return cursor !== null; } };
    }

    function buildGame() {
      if (V.chat) V.chat.setGame(null);
      body.innerHTML = '';
      var g = el('div', 'wbab-game');
      var top = el('div', 'wbab-bar'), bot = el('div', 'wbab-bar');
      var stage = el('div', 'wbab-stage'), col = el('div', 'wbab-col'), board = el('div', 'wbab-board');
      board.setAttribute('role', 'grid');
      col.appendChild(top); col.appendChild(board); col.appendChild(bot); stage.appendChild(col);
      var status = el('div', 'wbab-status'), line = el('div', 'wbab-line'), act = el('span');
      status.appendChild(line); status.appendChild(act);
      var ml = el('div', 'wbab-movelist'); ml.setAttribute('aria-label', T.moves);
      col.appendChild(status); col.appendChild(ml); g.appendChild(stage);   // status + moves ride under the board, not at the screen's foot
      body.appendChild(g);
      var cells = [];
      for (var i = 0; i < 64; i++) {
        var c = doc.createElement('button'); c.type = 'button'; c.className = 'wbab-sq';
        c.setAttribute('data-i', String(i));
        c.addEventListener('click', onCell);
        board.appendChild(c); cells.push(c);
      }
      var fx = el('div', 'wbab-fx'); board.appendChild(fx);   // FIX100_CHECKERS_INPUT: sliding / dragged / fading pieces
      V.dom = { top: top, bot: bot, stage: stage, board: board, line: line, act: act, ml: ml, cells: cells, fx: fx };
      if (key === 'chess') V.review = chessReview(V.dom);
      wireDrag(board);
      function fit() {
        var w = stage.clientWidth, h = stage.clientHeight - top.offsetHeight - bot.offsetHeight - status.offsetHeight - ml.offsetHeight - 16;
        var s = Math.max(160, Math.floor(Math.min(w, h, 640) / 8) * 8);
        board.style.width = s + 'px'; board.style.height = s + 'px'; col.style.width = s + 'px';
      }
      fit();
      if (typeof global.ResizeObserver === 'function') { V.ro = new ResizeObserver(fit); V.ro.observe(stage); if (V.review) V.ro.observe(status); }
      else { var t = setInterval(fit, 500); V.timers.push(t); }
    }

    // map display index -> logical (r, f) depending on orientation (my side at the bottom)
    function rf(i) { var r = i >> 3, f = i & 7; if (V.g && V.g.side === 'b') { r = 7 - r; f = 7 - f; } return [r, f]; }

    function render() {
      if (V.dead || !V.g || !V.dom) return;
      var G = V.g, st = V.review ? V.review.position(G) : G.state, grid = ad.grid(st), d = V.dom;
      var stt = G.bad ? { over: false } : ad.status(st);
      var turn = ad.turn(st);
      var last = ad.last(st), chk = ad.checkSq(st);
      var tgts = {}, caps = {}, pathSq = {}, ghost = {};
      if (key === 'checkers' && V.sel && V.sel.prefix.length > 1) {   // FIX100_CHECKERS_INPUT: a chain in progress shows the piece where it has hopped to
        var o0 = ad.rcOf(V.sel.from), h0 = ad.rcOf(V.sel.head), pc0 = grid[o0[0]][o0[1]];
        grid[o0[0]][o0[1]] = ''; grid[h0[0]][h0[1]] = pc0;
        (V.sel.cands[0].caps || []).slice(0, V.sel.prefix.length - 1).forEach(function (x) { ghost[String(x)] = 1; });
      }
      if (V.sel) {
        V.sel.cands.forEach(function (m) {
          if (key === 'chess') { tgts[m.to] = 1; if (m.capture) caps[m.to] = 1; }
          else { var nx = m.path[V.sel.prefix.length]; if (nx != null) tgts[String(nx)] = 1; }
        });
        if (key === 'checkers') V.sel.prefix.forEach(function (x) { pathSq[String(x)] = 1; });
      }
      var mj = {};   // checkers, capture compulsory: ring the pieces that can jump so "You must jump." points somewhere
      if (key === 'checkers' && !V.sel && !G.bad && G.side === ad.turn(st) && stt.mustJump) ad.moves(st).forEach(function (m) { mj[String(m.path[0])] = 1; });
      for (var i = 0; i < 64; i++) {
        var p = rf(i), r = p[0], f = p[1], c = d.cells[i];
        var sq = ad.sq(r, f), ch = grid[r][f];
        var dark = ((r + f) & 1) === 1, play = ad.playable(r, f);
        var cls = 'wbab-sq' + (dark ? ' wbab-dk' : '') + (play ? '' : ' wbab-off');
        if (sq && last.indexOf(sq) >= 0) cls += ' wbab-last';
        if (V.review && !V.sel && sq === last[0]) cls += ' wbab-origin';
        if (V.review && !V.sel && sq === last[1]) cls += ' wbab-destination';
        if (sq && V.sel && V.sel.head === sq) cls += ' wbab-sel';
        if (sq && pathSq[sq] && !(V.sel && V.sel.head === sq)) cls += ' wbab-path';
        if (sq && ghost[sq]) cls += ' wbab-ghost';
        if ((V.hideCells && V.hideCells[i]) || (sq && V.drag && V.drag.on && V.sel && V.sel.head === sq)) cls += ' wbab-hide';
        if (V.drag && V.drag.on && V.drag.over === i && sq && tgts[sq]) cls += ' wbab-over';
        if (sq && chk === sq) cls += ' wbab-chk';
        if (sq && mj[sq]) cls += ' wbab-mj';
        if (sq && tgts[sq]) cls += ' wbab-tgt' + (caps[sq] ? ' wbab-cap-t' : '');
        if (c.className !== cls) c.className = cls;
        var html = ch ? ad.piece(ch) : '';
        if (key === 'chess') {
          var vr = i >> 3, vf = i & 7;
          if (vr === 7) html += '<span class="wbab-co wbab-cf">' + 'abcdefgh'.charAt(f) + '</span>';
          if (vf === 0) html += '<span class="wbab-co wbab-cr">' + (8 - r) + '</span>';
        }
        if (c.__h !== html) { c.__h = html; c.innerHTML = html; }
        var lab = sq ? (key === 'checkers' ? 'square ' + sq : sq) + (ch ? ', ' + ad.label(ch) : '') : '';
        if (sq) { c.setAttribute('aria-label', lab); c.disabled = !!(V.review && V.review.active()); c.tabIndex = 0; } else { c.removeAttribute('aria-label'); c.tabIndex = -1; }
      }
      // player bars: opponent on top, me at the bottom; each shows the pieces that side has taken
      var lost = ad.lost(V.anim && V.barFrom ? V.barFrom : st), me = G.side, op = me === 'w' ? 'b' : 'w';   // ARCADEFX1: the captured row fills when the piece arrives
      var myTaken = lost[op], theirTaken = lost[me];
      var diff = ad.edge(myTaken) - ad.edge(theirTaken);
      var liveTurn = ad.turn(G.state);
      var over = V.review ? G.bad || G.result || (G.state === st ? stt : ad.status(G.state)).over : stt.over;
      var deadline = over || (V.review && V.busy) ? null : G.clock;
      barHtml(d.top, G.names[op], op, theirTaken, diff < 0 ? -diff : 0, liveTurn === op ? deadline : null);
      barHtml(d.bot, G.names[me], me, myTaken, diff > 0 ? diff : 0, liveTurn === me ? deadline : null);
      if (V.review && V.review.paint(G, over)) return;
      // status line + action
      var txt;
      if (G.bad) txt = T.badMove;
      else if (stt.over || G.result) txt = resultText(G, stt);
      else if (G.mode === 'pvp' && G.drawBy && G.drawBy !== me) txt = (turn === me ? T.yourMove + (stt.check ? ' · <b>' + T.check + '</b>' : '') + ' · ' : '') + T.theyOffer;   // moving declines it (server)
      else if (turn === me) txt = T.yourMove + (stt.check ? ' · <b>' + T.check + '</b>' : '') + (stt.mustJump ? ' · ' + T.mustJump : '') + (G.drawBy === me ? ' · ' + T.drawOffered : '');
      else txt = G.mode === 'bot' ? T.thinking : T.theirMove + (stt.check ? ' · ' + T.check : '') + (G.drawBy === me ? ' · ' + T.drawOffered : '');
      if (!G.bad && !stt.over && !G.result && ad.freeOf(st)) txt += ' · ' + T.jumpsOpt;   // NOJUMP1: the rule stays in view all game
      d.line.innerHTML = txt;
      var rwEl = d.line.querySelector('.wbab-rw'); if (rwEl && G.rw) rwEl.textContent = G.rw.text;   /* FIX100_ARCADEREWARD */
      d.act.innerHTML = '';
      if (stt.over || G.result) {
        if (G.mode === 'bot') d.act.appendChild(btn('', T.newGame, function () { startBot({ lvl: G.lvl, side: G.side, state: ad.create({ free: ad.freeOf(G.state) }), seed: (Date.now() & 0x7fffffff), over: false }); }));
        else d.act.appendChild(btn('', T.menu, function () { showMenu(); }));
      } else if (!G.bad) {
        if (G.mode === 'pvp' && G.active && G.drawBy && G.drawBy !== me) d.act.appendChild(btn('', T.acceptDraw, function () { PVP.draw(V, 'accept'); }));
        else if (G.mode === 'pvp' && G.active && !G.drawBy && turn === me) d.act.appendChild(btn('', T.offerDraw, function () { PVP.draw(V, 'offer'); }));
        d.act.appendChild(btn('', T.resign, function () { askResign(); }));
      }
      if (!V.review) {
        var mt = ad.moveText(st);
        if (d.ml.textContent !== mt) { d.ml.textContent = mt; d.ml.scrollLeft = d.ml.scrollWidth; }
      }
      if (!G.bad) endFx(G, !!(stt.over || G.result), stt);   // ARCADEFX1
    }
    function barHtml(bar, name, side, taken, edge, clock) {
      var dotFill = festive(key)?(side===(key==='chess'?'w':'b')?'#ce3145':'#008860'):side === 'w' ? PARCH : INK;
      var h = '<span class="wbab-dot" style="background:' + dotFill + '"></span><span class="wbab-name"></span><span class="wbab-caps">' + ad.lostHtml(taken) + (edge ? '<span class="wbab-edge">+' + edge + '</span>' : '') + '</span>' +
        (clock ? '<span class="wbab-clock wbab-on" data-deadline="' + clock + '">' + hms(clock - Date.now()) + (V.review ? ' left' : '') + '</span>' : '');
      if (bar.__h !== h + '|' + name) { bar.__h = h + '|' + name; bar.innerHTML = h; bar.querySelector('.wbab-name').textContent = name; }
    }
    function resultText(G, stt) {
      var w = G.result ? G.result.winner : stt.winner, why = T.reason[(G.result && G.result.reason) || stt.reason] || '';
      var head = w ? (w === G.side ? T.youWin : T.youLose) : T.drawn;
      return '<b>' + head + '</b>' + (why ? ' ' + why + '.' : '') + (G.rw && G.rw.text ? '<span class="wbab-rw"></span>' : '');   /* FIX100_ARCADEREWARD: text set below, never as HTML */
    }

    function askResign() {
      sheet.innerHTML = '';
      var card = el('div', 'wbab-card');
      card.appendChild(el('p', '', T.resignAsk));
      var row = el('div', 'wbab-btns');
      row.appendChild(btn('wbab-big wbab-alt', T.keep, function () { sheet.hidden = true; }));
      row.appendChild(btn('wbab-big', T.resignYes, function () { sheet.hidden = true; resign(); }));
      card.appendChild(row); sheet.appendChild(card); sheet.hidden = false;
    }
    function resign() {
      var G = V.g; if (!G) return;
      if (G.mode === 'bot') { G.result = { winner: G.side === 'w' ? 'b' : 'w', reason: 'resign' }; finishBot(); render(); }
      else PVP.resign(V);
    }

    /* ---------- input: tap to select, tap to move; or drag (FIX100_CHECKERS_INPUT) ---------- */
    function canMove() {
      if (V.review && V.review.active()) return false;
      var G = V.g; if (!G || G.bad || G.result || V.busy || (V.anim && !V.animOpp)) return false;   // ARCADETAP1
      if (ad.turn(G.state) !== G.side) return false;
      if (G.mode === 'pvp' && !G.active) return false;
      return !ad.status(G.state).over;
    }
    function selFor(sq) {   // select my piece on sq (null when it has no legal move)
      var all = ad.moves(V.g.state), c = all.filter(function (m) { return ad.head(m) === sq; });
      if (!c.length) return null;
      return key === 'chess' ? { from: sq, head: sq, cands: c } : { from: sq, head: sq, prefix: [+sq], cands: c };
    }
    // a tap or a drop on sq while a piece is selected: { commit: move, at: hop index the piece is shown on } | { promo: [...] } |
    // { extend: sel } (checkers: a hop of a chain that still branches) | null (not a destination)
    function target(sq) {
      if (!V.sel) return null;
      if (key === 'chess') {
        var hit = V.sel.cands.filter(function (m) { return m.to === sq; });
        return hit.length > 1 ? { promo: hit } : hit.length ? { commit: hit[0].uci, at: 1 } : null;
      }
      // checkers: the next hop, or any later landing square of the chain (tap the end square of a whole multi-jump)
      var n = +sq, k0 = V.sel.prefix.length, best = -1, pre = null, ok = true;
      V.sel.cands.forEach(function (m) {
        for (var j = k0; j < m.path.length; j++) if (m.path[j] === n) {
          var p = m.path.slice(0, j + 1).join();
          if (best < 0 || j < best) { best = j; pre = p; ok = true; } else if (j === best && p !== pre) ok = false;
          break;
        }
      });
      if (best < 0 || !ok) return null;
      var nx = V.sel.cands.filter(function (m) { return m.path.slice(0, best + 1).join() === pre; });
      var done = nx.filter(function (m) { return m.path.length === best + 1; });
      if (done.length === 1 || nx.length === 1) return { commit: (done[0] || nx[0]).move, at: best };   // the rest of a forced chain completes itself
      return { extend: { from: V.sel.from, head: sq, prefix: nx[0].path.slice(0, best + 1), cands: nx } };
    }
    function onCell(e) {
      if (V.suppress && Date.now() - V.suppress < 450) return;   // the click a finished drag leaves behind
      var i = +e.currentTarget.getAttribute('data-i'), p = rf(i), sq = ad.sq(p[0], p[1]);
      if (!sq || !canMove()) return;
      var G = V.g, t = target(sq);
      if (t && t.promo) { askPromo(t.promo); return; }
      if (t && t.commit) { commit(t.commit); return; }
      if (t && t.extend) { V.sel = t.extend; render(); return; }
      if (V.sel && V.sel.head === sq && V.sel.head !== V.sel.from) return;   // the piece mid-chain: keep the chain
      var ns = selFor(sq);
      V.sel = ns && !(V.sel && V.sel.from === sq && V.sel.head === sq) ? ns : null;
      render();   // always repaint, so no highlight outlives its selection
      if (key === 'checkers' && !ns && ad.status(G.state).mustJump) { var all = ad.moves(G.state); if (all.length && all[0].jump && ad.owner(ad.grid(G.state)[p[0]][p[1]]) === G.side) V.dom.line.textContent = T.mustJump; }
    }
    function wireDrag(board) {
      function cs() { return board.clientWidth / 8; }
      function cellAt(x, y) {
        var r = board.getBoundingClientRect(), c = cs(); if (!c) return -1;
        var cx = Math.floor((x - r.left - board.clientLeft) / c), cy = Math.floor((y - r.top - board.clientTop) / c);
        return cx < 0 || cy < 0 || cx > 7 || cy > 7 ? -1 : cy * 8 + cx;
      }
      function sqAt(i) { if (i < 0) return null; var p = rf(i); return ad.sq(p[0], p[1]); }
      function place(n, x, y) { var r = board.getBoundingClientRect(), c = cs(); n.style.transform = 'translate(' + (x - r.left - board.clientLeft - c / 2) + 'px,' + (y - r.top - board.clientTop - c / 2) + 'px)'; }
      board.addEventListener('pointerdown', function (e) {
        if (V.drag || (e.button && e.button !== 0) || !canMove()) return;
        var i = cellAt(e.clientX, e.clientY), sq = sqAt(i); if (!sq) return;
        if (!(V.sel && V.sel.head === sq) && !selFor(sq)) return;   // only my movable piece (or a chain's head) lifts
        V.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, sq: sq, on: false, over: -1, fly: null };   // no pointer capture yet: a plain tap must still click its cell
      });
      board.addEventListener('pointermove', function (e) {
        var D = V.drag; if (!D || e.pointerId !== D.id) return;
        if (!D.on) {
          if (Math.abs(e.clientX - D.x0) + Math.abs(e.clientY - D.y0) < 8) return;
          if (!canMove()) { V.drag = null; return; }
          if (!(V.sel && V.sel.head === D.sq)) V.sel = selFor(D.sq);
          if (!V.sel) { V.drag = null; return; }
          D.on = true;
          try { board.setPointerCapture(e.pointerId); } catch (x) { }
          var o = ad.rcOf(V.sel.from), ch = ad.grid(V.g.state)[o[0]][o[1]];
          D.fly = el('div', 'wbab-fly wbab-drag'); D.fly.style.width = D.fly.style.height = cs() + 'px'; D.fly.innerHTML = ad.piece(ch);
          V.dom.fx.appendChild(D.fly);
        }
        if (e.cancelable) e.preventDefault();
        place(D.fly, e.clientX, e.clientY);
        var i = cellAt(e.clientX, e.clientY), sq = sqAt(i);
        // checkers: passing over a hop of a chain that still branches takes that hop (drag through each hop)
        if (key === 'checkers' && sq && sq !== V.sel.head) { var t = target(sq); if (t && t.extend && t.extend.prefix.length === V.sel.prefix.length + 1) { V.sel = t.extend; D.sq = sq; } }
        if (i !== D.over) { D.over = i; render(); }
      });
      function end(e, cancel) {
        var D = V.drag; if (!D || e.pointerId !== D.id) return;
        V.drag = null;
        try { board.releasePointerCapture(D.id); } catch (x) { }
        if (!D.on) return;   // no movement: a tap, the click handler takes it
        V.suppress = Date.now();
        var sq = cancel ? null : sqAt(cellAt(e.clientX, e.clientY)), t = sq && canMove() ? target(sq) : null;
        if (t && t.commit) { if (D.fly.parentNode) D.fly.parentNode.removeChild(D.fly); commit(t.commit, { from: t.at }); return; }
        if (t && t.extend) { if (D.fly.parentNode) D.fly.parentNode.removeChild(D.fly); V.sel = t.extend; render(); return; }
        if (t && t.promo) { if (D.fly.parentNode) D.fly.parentNode.removeChild(D.fly); render(); askPromo(t.promo); return; }
        if (sq && V.sel && sq === V.sel.head) { if (D.fly.parentNode) D.fly.parentNode.removeChild(D.fly); render(); return; }   // dropped where it stands (e.g. on the hop it just took)
        // not a destination: the piece goes back to its square, still selected
        var fly = D.fly, hi = disp(ad.rcOf(V.sel ? V.sel.head : D.sq)), c = cs();
        var back = 'translate(' + (hi & 7) * c + 'px,' + (hi >> 3) * c + 'px)';
        var fin = function () { if (fly.parentNode) fly.parentNode.removeChild(fly); render(); };
        if (fly.animate && !reduced()) { var a = fly.animate([{ transform: fly.style.transform }, { transform: back }], { duration: 140, easing: 'ease-out', fill: 'forwards' }); a.onfinish = fin; setTimeout(fin, 400); }
        else fin();
      }
      board.addEventListener('pointerup', function (e) { end(e, false); });
      board.addEventListener('pointercancel', function (e) { end(e, true); });
      board.addEventListener('lostpointercapture', function (e) { if (e.target === board && V.drag && V.drag.on && V.drag.id === e.pointerId) end(e, true); });   // the cell's implicit touch capture moving to the board is not a loss
      // older iOS: hold the page still while a piece is under the finger (touch-action alone is not always honoured)
      board.addEventListener('touchmove', function (e) { if (V.drag && e.cancelable) e.preventDefault(); }, { passive: false });
    }
    function disp(rc) { var r = rc[0], f = rc[1]; if (V.g && V.g.side === 'b') { r = 7 - r; f = 7 - f; } return r * 8 + f; }
    function reduced() { return tryv(function () { return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; }, false); }
    // slide the move's piece hop by hop (from hop o.from), fade each captured piece as it is jumped; resolves when done
    function playAnim(prev, mv, o) {
      if (V.review && V.review.active()) { render(); return Promise.resolve(); }
      o = o || {};
      var d = V.dom, A = null; if (!d) return Promise.resolve();
      try { A = ad.anim(prev, mv); } catch (e) { A = null; }
      var c = d.board.clientWidth / 8;
      if (!A || !c || reduced() || typeof d.fx.animate !== 'function') { render(); return Promise.resolve(); }
      /* ARCADEFX1: each hop eases (fast start, soft finish), the piece lands with a small squash; captures pop and fly to
         the captured row; a man reaching the far row gets its crown dropped on with a glint */
      var HOP = 190, SQ = 170, from = o.from | 0, tok = V.animTok = (V.animTok | 0) + 1, end = 0, hide = {}, next = null;
      try { next = ad.grid(ad.apply(prev, mv)); } catch (e) { next = null; }
      A.legs.forEach(function (l) { var e = l.path[l.path.length - 1]; hide[disp(e)] = 1; });
      V.anim = true; V.animOpp = !!(V.g && ad.turn(prev) !== V.g.side); V.hideCells = hide; V.barFrom = prev; render();   // ARCADETAP1
      clearFx(d);
      function at(rc) { var i = disp(rc); return 'translate(' + (i & 7) * c + 'px,' + (i >> 3) * c + 'px)'; }
      function mk(ch, rc) { var n = el('div', 'wbab-fly'); n.style.width = n.style.height = c + 'px'; n.innerHTML = ad.piece(ch); n.style.transform = at(rc); d.fx.appendChild(n); return n; }
      A.legs.forEach(function (l, li) {
        var s0 = li === 0 ? Math.min(from, l.path.length - 1) : 0, pts = l.path.slice(s0), n = mk(l.ch, pts[0]);
        var slide = HOP * (pts.length - 1);
        if (pts.length > 1) n.animate(pts.map(function (p) { return { transform: at(p), easing: FX_EASE }; }), { duration: slide, easing: 'linear', fill: 'forwards' });
        var pc = n.firstChild, t = slide;
        if (pc && pc.animate) pc.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.1,.88)', offset: 0.35 }, { transform: 'scale(.96,1.04)', offset: 0.7 }, { transform: 'scale(1)' }], { duration: SQ, delay: slide, easing: 'ease-out' });
        t += SQ;
        var e = l.path[l.path.length - 1], now = next && next[e[0]] && next[e[0]][e[1]];
        if (key === 'checkers' && now && l.ch && now !== l.ch && now === l.ch.toUpperCase()) {   // crowned on this move
          var ct = setTimeout(function () {
            if (V.animTok !== tok || !n.parentNode) return;
            n.innerHTML = ad.piece(now);
            var g = n.querySelector('svg > g'); if (g && g.animate) g.animate([{ transform: 'translateY(-34px)', opacity: 0 }, { transform: 'translateY(3px)', opacity: 1, offset: 0.7 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: FX_EASE, fill: 'backwards' });
            var gl = el('div', 'wbab-glint'), sh = el('i'); gl.appendChild(sh); n.appendChild(gl);
            if (sh.animate) sh.animate([{ transform: 'translateX(0) skewX(-20deg)' }, { transform: 'translateX(430%) skewX(-20deg)' }], { duration: 340, delay: 170, easing: FX_EASE, fill: 'both' });
          }, t);
          V.timers.push(ct);
          t += 240 + 340;
        }
        end = Math.max(end, t);
      });
      A.caps.forEach(function (x) {
        if (!x.ch) return;
        var n = mk(x.ch, x.rc), dl = Math.max(0, x.at <= from ? 0 : HOP * (x.at - from) - HOP / 2);
        // fly to the captured row of the side that took it (my captures show under the board, theirs above)
        var bar = ad.owner(x.ch) === V.g.side ? d.top : d.bot, cap = bar && bar.querySelector('.wbab-caps'), br = d.board.getBoundingClientRect();
        var to = null;
        if (cap) {
          var r = cap.getBoundingClientRect(), lcs = cap.querySelectorAll('.wbab-cap'), lc = lcs[lcs.length - 1], lx = lc ? lc.getBoundingClientRect().right + 4 : r.left + 8;
          to = 'translate(' + (lx - br.left - c / 2) + 'px,' + (r.top + r.height / 2 - br.top - c / 2) + 'px) scale(.3)';
        }
        var from0 = at(x.rc), kf = [{ transform: from0 + ' scale(1)', opacity: 1 }, { transform: from0 + ' scale(1.22)', opacity: 1, offset: 0.22, easing: FX_EASE }];
        kf.push(to ? { transform: to, opacity: 0.9, offset: 0.9 } : { transform: from0 + ' scale(.6)', opacity: 0, offset: 0.9 });
        kf.push(to ? { transform: to, opacity: 0 } : { transform: from0 + ' scale(.6)', opacity: 0 });
        n.animate(kf, { duration: 380, delay: dl, easing: 'linear', fill: 'both' });
        end = Math.max(end, dl + 380);
      });
      var total = end + 40;
      return new Promise(function (res) {
        setTimeout(function () {
          var mineA = V.animTok === tok;
          if (mineA) {
            V.anim = false; V.animOpp = false; V.hideCells = null; V.barFrom = null; if (d.fx) clearFx(d);
            if (A.caps.length && !V.dead) {   // the captured row takes the new piece with a small pop
              var h0 = [d.top.__h, d.bot.__h]; render();
              [d.top, d.bot].forEach(function (b, bi) { var all = b.__h !== h0[bi] ? b.querySelectorAll('.wbab-cap') : [], lc = all[all.length - 1]; if (lc && lc.animate) lc.animate([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 220, easing: FX_EASE }); });
            }
          }
          res(mineA);
        }, total);
      });
    }
    V.playAnim = playAnim;
    function clearFx(d) {   // ARCADETAP1: remove the slide's pieces, keep a piece the player is dragging
      Array.prototype.slice.call(d.fx.children).forEach(function (n) { if (!n.classList.contains('wbab-drag')) d.fx.removeChild(n); });
    }
    /* ARCADEFX1: the result slides up when a game ends on this screen (not when a finished game is opened); a win shimmers gold */
    function endFx(G, over, stt) {
      var gk = G.id || G;
      if (!over) { V.liveKey = gk; if (V.dom) V.dom.line.style.opacity = ''; return; }
      if (V.endKey === gk) return;
      if (V.anim) { if (V.liveKey === gk && V.dom && fxMotion()) V.dom.line.style.opacity = '0'; return; }   // the result waits for the last move to land
      V.endKey = gk;
      if (V.dom) V.dom.line.style.opacity = '';
      if (V.liveKey !== gk || !fxMotion() || !V.dom) return;
      var line = V.dom.line, w = G.result ? G.result.winner : stt.winner, won = !!w && w === G.side;
      line.animate([{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: FX_EASE });
      var b = line.querySelector('b');
      if (won && b && b.animate) b.animate([{ transform: 'scale(.8)', color: '#fff4c8' }, { transform: 'scale(1.14)', offset: 0.55 }, { transform: 'none' }], { duration: 420, easing: FX_EASE });
      if (won && fxFlair()) { line.classList.add('wbab-shine'); var t = setTimeout(function () { line.classList.remove('wbab-shine'); }, 900); V.timers.push(t); }
    }
    function askPromo(hit) {
      sheet.innerHTML = '';
      var card = el('div', 'wbab-card');
      card.appendChild(el('p', '', T.promote));
      var grid = el('div', 'wbab-promo');
      ['q', 'r', 'b', 'n'].forEach(function (x) {
        var m = hit.filter(function (h) { return h.promo === x; })[0]; if (!m) return;
        var b = btn('', null, function () { sheet.hidden = true; commit(m.uci); });
        b.innerHTML = chessPiece(V.g.side === 'w' ? x.toUpperCase() : x);
        b.setAttribute('aria-label', PIECE_NAME[x]);
        grid.appendChild(b);
      });
      card.appendChild(grid);
      var row = el('div', 'wbab-btns'); row.appendChild(btn('wbab-big wbab-alt', T.cancel, function () { sheet.hidden = true; }));
      card.appendChild(row);
      sheet.appendChild(card); sheet.hidden = false;
    }
    function commit(m, o) {
      if (V.review && V.review.active()) return;
      var G = V.g, prev = G.state; V.sel = null;
      var next;
      try { next = ad.apply(prev, m); } catch (e) { render(); return; }
      if (G.mode === 'bot') { G.state = next; saveBot(); playAnim(prev, m, o).then(function (mineAnim) { if (V.dead || V.g !== G) return; if (mineAnim) render(); afterMove(); }); }
      else { PVP.move(V, m, next); playAnim(prev, m, o).then(function (mineAnim) { if (!V.dead && mineAnim) render(); }); }
    }

    /* ---------- vs bot ---------- */
    function startBot(sv) {
      clearTimers(); V.screen = 'game'; V.anim = false; V.animOpp = false; V.busy = false; V.hideCells = null; V.drag = null; V.sel = null; V.animTok = (V.animTok | 0) + 1;
      V.g = { mode: 'bot', lvl: sv.lvl, side: sv.side, seed: sv.seed | 0, state: sv.state, result: sv.result || null,
        names: {} };
      var op = sv.side === 'w' ? 'b' : 'w';
      V.g.names[sv.side] = T.you; V.g.names[op] = T.bot(sv.lvl);
      buildGame(); saveBot(); render();
      if (ad.turn(V.g.state) === V.g.side) warmUp(ad);
      afterMove();
    }
    function saveBot() {
      var G = V.g; if (!G || G.mode !== 'bot') return;
      var m = mine(); m[key] = { lvl: G.lvl, side: G.side, seed: G.seed, state: G.state, result: G.result, over: !!G.result || ad.status(G.state).over, at: Date.now() };
      lsSave(m);
      if (m[key].over) rwClaim(G);   /* FIX100_ARCADEREWARD: also before the last move finishes drawing (a reload mid-slide) */
    }
    function finishBot() {
      var G = V.g, s = ad.status(G.state), w = G.result ? G.result.winner : s.winner;
      if (G.booked) return; G.booked = true;
      var m = mine(); m.rec = m.rec || {}; m.rec[key] = m.rec[key] || {}; var r = m.rec[key][G.lvl] = m.rec[key][G.lvl] || { w: 0, l: 0, d: 0 };
      if (!w) r.d++; else if (w === G.side) r.w++; else r.l++;
      m[key] = { lvl: G.lvl, side: G.side, seed: G.seed, state: G.state, result: G.result, over: true, at: Date.now() };
      lsSave(m);
      rwClaim(G);   /* FIX100_ARCADEREWARD */
    }
    /* FIX100_ARCADEREWARD: one claim per finished game (the page script dedupes by game key; a loss or draw pays 0) */
    function rwClaim(G) {
      var RW = global.WBW_ARCADE_REWARD; if (!RW || !G || G.mode !== 'bot' || G.rw) return;
      var s = ad.status(G.state), w = G.result ? G.result.winner : s.winner;
      if (!(s.over || G.result)) return;
      G.rw = { text: '' };
      RW.claim({ game: key, lvl: G.lvl, outcome: !w ? 'draw' : (w === G.side ? 'win' : 'loss'), seed: G.seed }).then(function (r) {
        if (!r || !r.text) return; G.rw.text = r.text; if (!V.dead && V.g === G) render();
      }, function () { });
    }
    function rwMenu(lvl) { var RW = global.WBW_ARCADE_REWARD; return RW && RW.menuText ? RW.menuText(key, lvl) : ''; }
    function afterMove() {
      var G = V.g; if (!G || G.mode !== 'bot') return;
      var s = ad.status(G.state);
      if (s.over || G.result) { finishBot(); render(); return; }
      if (ad.turn(G.state) === G.side) return;
      V.busy = true; render();
      var t0 = Date.now(), want = G.state, seed = (G.seed + G.state.moves.length * 7919) | 0;
      botMove(ad, want, G.lvl, seed).then(function (r) {
        var wait = Math.max(0, 450 - (Date.now() - t0));
        var t = setTimeout(function () {
          if (V.dead || V.g !== G || G.state !== want || G.result) return;   // a stale answer (new game, menu, resign) changes nothing
          V.busy = false;
          var prev = G.state;
          try { G.state = ad.apply(prev, r.move); } catch (e) { render(); return; }
          G.lastBot = r; global.__wbabLastBot = r;
          saveBot(); playAnim(prev, r.move).then(function (mineAnim) { if (V.dead || V.g !== G || mineAnim === false) return; if (mineAnim) render(); afterMove(); });   // ARCADETAP1: false = my move cut it short and asks the bot itself
        }, wait);
        V.timers.push(t);
      }, function () { if (V.g === G) { V.busy = false; render(); } });
    }

    V.render = render; V.buildGame = buildGame; V.showMenu = showMenu; V.clearTimers = clearTimers;
    if (opts.pvpGame) PVP.openGame(V, opts.pvpGame); else showMenu();
    return V;
  }

  function close() { if (VIEW) { var v = VIEW; VIEW = null; v.close(); } }

  /* =====================================================================================
   * CHALLENGE (async, one FELLOW SOLDIER). Behind REG.pvp (default OFF). Server: PROPOSED arcade_* RPCs.
   * ===================================================================================== */
  var PVP = (function () {
    var on = null, probing = null, list = null, listAt = 0, seeking = null;   // seeking: null = server has no FIND AN OPPONENT yet
    function SB() { return tryv(function () { return global.WBW_SB && WBW_SB.session && WBW_SB.session() ? WBW_SB : null; }, null); }
    function enabled() { return !!REG.pvp && on === true; }
    function probe() {   // a missing RPC is a quiet "off" (no toast, no error report), the FELLOW SOLDIERS pattern
      var api = SB(); if (!REG.pvp || !api) return Promise.resolve(false);
      if (on !== null) return Promise.resolve(on);
      if (probing) return probing;
      var tok = tryv(function () { return api.session().access_token; }, null); if (!tok) return Promise.resolve(false);
      probing = fetch(api.url + '/rest/v1/rpc/arcade_list', { method: 'POST', headers: { apikey: api.anonKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: '{}' })
        .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } return { s: r.status, j: j }; }); })
        .then(function (r) { probing = null; if (r.s >= 200 && r.s < 300) { on = true; list = norm(r.j); listAt = Date.now(); return true; } if (r.s === 404 || (r.j && /^(PGRST202|42883)$/.test(r.j.code || ''))) on = false; return false; },
              function () { probing = null; return false; });
      return probing;
    }
    function call(name, args) { var api = SB(); if (!api) return Promise.reject(new Error('off')); if (name === 'arcade_move') return edgeMove(api, args, false); return Promise.resolve().then(function () { return api.rpc(name, args); }); }
    // ARCADEONLINE1: a move is checked by the server's copy of the rules (Edge Function arcade-move), never written straight to the database
    function edgeMove(api, args, retried) {
      var tok = tryv(function () { return api.session().access_token; }, null);
      if (!tok) return Promise.reject(new Error('signed out'));
      return fetch(api.url + '/functions/v1/arcade-move', { method: 'POST', headers: { apikey: api.anonKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) })
        .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } return { r: r, j: j }; }); })
        .then(function (x) {
          if (x.r.status === 401 && !retried && api.refresh) return Promise.resolve(api.refresh()).then(function (ok) { if (ok && ok.ok) return edgeMove(api, args, true); throw new Error('signed out'); });
          if (!x.r.ok) { var e = new Error((x.j && x.j.message) || ('HTTP ' + x.r.status)); e.status = x.r.status; throw e; }
          return x.j;
        });
    }
    function why(e) { var m = String((e && e.message) || ''); var k = (/ab_[a-z_]+/.exec(m) || [])[0]; return (k && T.errs[k]) || T.err; }
    function norm(d) {
      d = d && typeof d === 'object' ? d : {};
      seeking = Array.isArray(d.seeking) ? d.seeking.filter(function (k) { return typeof k === 'string'; }) : null;
      return (Array.isArray(d.games) ? d.games : []).filter(function (g) { return g && typeof g.id === 'string'; });
    }
    function refresh() { return call('arcade_list', {}).then(function (d) { list = norm(d); listAt = Date.now(); return list; }); }
    function counts() { if (!list) return 0; return list.filter(function (g) { return g.state === 'yours' || g.state === 'invited'; }).length; }

    function rowFor(V, g) {
      var row = el('div', 'wbab-row');
      var who = el('div', 'wbab-who'); var b = el('b'); b.textContent = T.vs(g.opponent_name || 'General'); who.appendChild(b);
      var sub = el('span', g.state === 'yours' || g.state === 'invited' ? 'wbab-hot' : '');
      var s = T.st[g.state] || '';
      if ((g.state === 'yours' || g.state === 'theirs') && g.turn_deadline) s += ' · ' + T.left(hms(Date.parse(g.turn_deadline) - Date.now()));
      if (g.state === 'over' && (g.winner || g.reason)) s += ' · ' + (g.winner ? (g.winner === g.my_side ? T.youWin : T.youLose) : T.drawn);
      if (g.free_jumps === true) s += ' · ' + T.jumpsOpt;   // NOJUMP1: the invite shows the rule before ACCEPT
      sub.textContent = s; who.appendChild(sub); row.appendChild(who);
      if (g.state === 'invited') {
        row.appendChild(btn('', T.accept, function () { respond(V, g, true); }));
        row.appendChild(btn('', T.decline, function () { respond(V, g, false); }));
      } else if (g.state === 'sent') {
        row.appendChild(btn('', T.cancel, function () { respond(V, g, false); }));
      } else row.appendChild(btn('', T.open, function () { openGame(V, g.id); }));
      return row;
    }
    function menu(V, sc) {
      var sec = el('div', 'wbab-sec'); sec.setAttribute('data-pvp', '1');
      sec.appendChild(el('p', 'wbab-k', T.pvpH));
      sec.appendChild(el('p', 'wbab-sub', T.pvpSub));
      sec.appendChild(btn('wbab-big wbab-alt', T.pickBtn, function () { pick(V); }));
      var find = el('div'); sec.appendChild(find);
      var msg = el('p', 'wbab-msg'); msg.id = 'wbab-msg'; sec.appendChild(msg);
      var games = el('div'); sec.appendChild(games);
      sc.appendChild(sec);
      function paintFind() {
        find.innerHTML = '';
        if (!seeking) return;   // server half not there yet: no button
        find.appendChild(el('p', 'wbab-k2', T.findH));
        if (seeking.indexOf(V.key) < 0) {
          var fb = btn('wbab-big', T.findBtn, function () { seek(V, fb, repaint); });
          find.appendChild(fb); return;
        }
        var row = el('div', 'wbab-row'); row.setAttribute('data-seeking', '1');
        var who = el('div', 'wbab-who'); var b = el('b'); b.textContent = T.seekingB; who.appendChild(b);
        var sp = el('span'); sp.textContent = T.seekingS; who.appendChild(sp); row.appendChild(who);
        row.appendChild(btn('', T.cancel, function () {
          call('arcade_seek_cancel', { p_kind: V.key }).then(function () { return refresh(); }).then(repaint, function (e) { say(V, why(e), true); });
        }));
        find.appendChild(row);
      }
      function repaint() { if (!V.dead && V.screen === 'menu') { paintFind(); paint(); } }
      function paint() {
        games.innerHTML = '';
        var mineList = (list || []).filter(function (g) { return g.kind === V.key; });
        if (!mineList.length) return;
        games.appendChild(el('p', 'wbab-k2', T.gamesH));
        mineList.forEach(function (g) { games.appendChild(rowFor(V, g)); });
      }
      paintFind(); paint();
      refresh().then(repaint, function () { });
      // while looking, check every 10 s so a match shows quickly; otherwise every 30 s
      var t = setInterval(function () {
        if (V.dead || V.screen !== 'menu') return;
        var looking = !!(seeking && seeking.indexOf(V.key) >= 0);
        if (!looking && ++V.pvpTick % 3) return;
        refresh().then(repaint, function () { });
      }, 10000);
      V.pvpTick = 0;
      V.timers.push(t);
    }
    function say(V, m, bad) { var e = V.root.querySelector('#wbab-msg'); if (e) { e.textContent = m || ''; e.classList.toggle('wbab-bad', !!bad); } }
    function seek(V, b, repaint) {
      b.disabled = true; say(V, T.finding);
      call('arcade_seek', { p_kind: V.key }).then(function (d) {
        return refresh().then(function () {
          if (d && d.matched && d.game && typeof d.game.id === 'string') { say(V, T.matched); openGame(V, d.game.id); return; }
          say(V, ''); repaint();
        });
      }, function (e) { b.disabled = false; say(V, why(e), true); });
    }
    function respond(V, g, yes) {
      call('arcade_respond', { p_game: g.id, p_accept: !!yes }).then(function () { return refresh(); }).then(function () { if (yes) openGame(V, g.id); else V.showMenu(); }, function (e) { say(V, why(e), true); });
    }
    function pick(V) {
      V.clearTimers(); V.screen = 'pick';
      var body = V.body; body.innerHTML = '';
      var sc = el('div', 'wbab-scroll'); body.appendChild(sc);
      function current() { return !V.dead && V.screen === 'pick' && V.body === body && sc.parentNode === body; }
      var sec = el('div', 'wbab-sec'); sc.appendChild(sec);
      sec.appendChild(el('p', 'wbab-k', T.pickH));
      var box = el('div'); sec.appendChild(box);
      var sideSeg = el('div', 'wbab-seg'), side = V.key === 'chess' ? 'w' : 'b', chosen = null, free = false;
      var msg = el('p', 'wbab-msg');
      var sendB = btn('wbab-big', T.send, function () {
        if (!current() || !chosen || sendB.disabled) return;
        sendB.disabled = true; msg.textContent = T.sending; msg.classList.remove('wbab-bad');
        var args = { p_kind: V.key, p_opponent: chosen, p_side: side }; if (V.key === 'checkers' && free) args.p_free_jumps = true;   // NOJUMP1: sent only when on
        call('arcade_challenge', args).then(function () {
          function settled() { if (current()) { V.showMenu(); say(V, T.sentOk); } }
          return refresh().then(settled, settled);
        }, function (e) { if (!current()) return; sendB.disabled = false; msg.textContent = why(e); msg.classList.add('wbab-bad'); });
      });
      sendB.disabled = true;
      call('fs_list', {}).then(function (d) {
        if (!current()) return;
        var sol = (d && Array.isArray(d.soldiers) ? d.soldiers : []).filter(function (x) { return x && typeof x.id === 'string'; });
        if (!sol.length) { box.appendChild(el('p', 'wbab-sub', T.none)); return; }
        sol.forEach(function (x) {
          var r = el('div', 'wbab-row'); var w = el('div', 'wbab-who'); var b = el('b'); b.textContent = String(x.name || x.username || 'General').slice(0, 40); w.appendChild(b);
          if (x.username) { var u = el('span'); u.textContent = '@' + String(x.username).slice(0, 40); w.appendChild(u); }
          r.appendChild(w);
          var c = btn('', T.pickBtn, function () {
            chosen = x.id; sendB.disabled = false;
            Array.prototype.forEach.call(box.querySelectorAll('.wbab-row'), function (rr) { rr.style.background = ''; });
            r.style.background = 'rgba(84,67,26,.55)';
          });
          c.setAttribute('aria-label', T.pickBtn + ' ' + b.textContent);
          r.appendChild(c); box.appendChild(r);
        });
      }, function () { if (!current()) return; box.appendChild(el('p', 'wbab-sub wbab-bad', T.err)); });
      sec.appendChild(el('p', 'wbab-k2', T.sideH));
      (V.key === 'chess' ? ['w', 'b'] : ['b', 'w']).forEach(function (sd) {
        var b = btn('', sideName(V.key,sd), function () { side = sd; Array.prototype.forEach.call(sideSeg.children, function (c) { c.setAttribute('aria-pressed', String(c.getAttribute('data-side') === sd)); }); });
        b.setAttribute('data-side', sd); b.setAttribute('aria-pressed', String(sd === side)); sideSeg.appendChild(b);
      });
      sec.appendChild(sideSeg);
      if (V.key === 'checkers' && V.jumpsRow) V.jumpsRow(sec, false, function (v) { free = v; });   // NOJUMP1
      sec.appendChild(sendB); sec.appendChild(msg);
    }
    // a game from the server: { id, kind, white:{id,name}, black:{id,name}, my_side, status, moves[], turn_deadline, result, reason, winner, draw_offer_by }
    function apply(V, d) {
      var ad = V.ad, G = V.g || {};
      var st = ad.create({ free: d.free_jumps === true }), bad = false;   // NOJUMP1
      var moves = Array.isArray(d.moves) ? d.moves : [];
      for (var i = 0; i < moves.length; i++) { try { st = ad.apply(st, moves[i]); } catch (e) { bad = true; break; } }
      var me = d.my_side === 'b' ? 'b' : 'w', op = me === 'w' ? 'b' : 'w';
      var names = {}; names[me] = T.you; names[op] = String(((me === 'w' ? d.black : d.white) || {}).name || 'General').slice(0, 40);
      V.g = { mode: 'pvp', id: d.id, side: me, state: st, names: names, bad: bad, active: d.status === 'active',
        result: d.status === 'finished' ? { winner: d.winner || null, reason: d.reason || null } : null,
        clock: d.status === 'active' && d.turn_deadline ? Date.parse(d.turn_deadline) : null, drawBy: d.draw_offer_by || null, ply: moves.length };
      if (V.chat && typeof d.id === 'string') V.chat.setGame(d.id);   /* ARCADECHAT1 */
      return G;
    }
    function openGame(V, id) {
      V.clearTimers(); V.screen = 'game'; V.anim = false; V.animOpp = false; V.drag = null; V.sel = null; V.buildGame();
      function ownsView() { return !V.dead && V.screen === 'game' && V.pvpReload === load; }
      var load = function () {
        if (!ownsView()) return Promise.resolve(false);
        return call('arcade_game', { p_game: id }).then(function (d) {
          if (!ownsView()) return false;
          if (!d || d.id !== id) throw new Error('Unexpected Arcade match');

          var was = V.g && V.g.id === d.id && !V.anim && !V.busy ? V.g.state : null;
          apply(V, d);
          // ARCADEFX1: one new move from the other general slides in like a local one
          var dm = Array.isArray(d.moves) ? d.moves : [], mv = was && !V.g.bad && dm.length === was.moves.length + 1 ? dm[dm.length - 1] : null;
          if (mv && V.playAnim) V.playAnim(was, mv).then(function (mineA) { if (mineA && ownsView()) V.render(); }); else V.render();
          return true;
        });
      };
      V.pvpReload = load;
      load().catch(function () { if (ownsView() && V.dom) V.dom.line.textContent = T.err; });
      var tick = 0;
      V.timers.push(setInterval(function () {
        if (V.dead || V.screen !== 'game' || !V.g) return;
        tick++;
        // their move, or my draw offer is waiting on them: look every 10 s
        if (tick % 10 === 0 && V.g.active && !V.busy && (ad_turn(V) !== V.g.side || V.g.drawBy === V.g.side)) load().catch(function () { });
        var cs = V.root.querySelectorAll('.wbab-clock[data-deadline]');
        Array.prototype.forEach.call(cs, function (c) { c.textContent = hms(+c.getAttribute('data-deadline') - Date.now()) + (V.review ? ' left' : ''); });
      }, 1000));
    }
    function ad_turn(V) { return V.ad.turn(V.g.state); }
    function move(V, m, next) {
      var G = V.g, ply = G.state.moves.length, prev = G.state;
      G.state = next; V.busy = true; V.render();
      var s = V.ad.status(next);
      call('arcade_move', { p_game: G.id, p_ply: ply, p_move: m, p_claim: s.over ? s.reason : null }).then(function (d) {
        V.busy = false; if (V.dead) return;
        if (d && typeof d === 'object') apply(V, d);
        V.render();
      }, function (e) {
        V.busy = false; if (V.dead) return;
        G.state = prev; V.render(); if (V.dom) V.dom.line.textContent = why(e);
        // the server is ahead of this screen (another device, a timeout, a finished game): show its version, keep the message
        if (/ab_(stale|not_your_turn|over)/.test(String((e && e.message) || '')) && V.pvpReload) {
          var msg = why(e), reload = V.pvpReload; reload().then(function (loaded) { if (loaded && V.pvpReload === reload && V.dom && !V.dead) V.dom.line.textContent = msg; }, function () { });
        }
      });
    }
    function resign(V) {
      call('arcade_resign', { p_game: V.g.id }).then(function (d) { if (d && typeof d === 'object') apply(V, d); V.render(); }, function (e) { if (V.dom) V.dom.line.textContent = why(e); });
    }
    function draw(V, act) {
      call('arcade_draw', { p_game: V.g.id, p_action: act }).then(function (d) { if (d && typeof d === 'object') apply(V, d); V.render(); }, function (e) { if (V.dom) V.dom.line.textContent = why(e); });
    }
    return { enabled: enabled, probe: probe, menu: menu, openGame: openGame, move: move, resign: resign, draw: draw, counts: counts, refresh: refresh };
  })();

  global.WBW_AB_UI = {
    open: function (container, key, opts) {
      var go = function () { return open(container, key, opts); };
      return REG.pvp ? PVP.probe().then(go, go) : Promise.resolve(go());
    },
    close: close,
    current: function () { return VIEW; },
    pvp: PVP,
    strings: T
  };
})(typeof window !== 'undefined' ? window : this);
