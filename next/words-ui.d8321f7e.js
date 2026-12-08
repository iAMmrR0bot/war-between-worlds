/*
 * words-ui.js — WAR BETWEEN WORLDS · Arcade · Words with Generals (name: Tom 2026-12-07) — cabinet UI.
 * PROPOSED (lane wg189, FIX100_ARCADE_WORDS). Needs words-core.<hash>.js loaded first (WBW_WORDS).
 * Mounted by the FIX100_ARCADE_WORDS loader inside the ARCADE drawer (#arcade-mount), beside the arcade's own root, which
 * it hides while open. Portrait phone first (390x844, 360x740); desktop works in the same drawer.
 * Every on-screen string is functional and PROPOSED (STR below). Art-bible register: ink-navy, bronze, parchment tiles.
 * vs bot: local only (state in localStorage 'wbw_words_v1'). Challenge a player: behind the default-OFF flag
 * (localStorage 'wbw_words_challenge' = '1'), talks to the PROPOSED arcade_* RPCs (ship/n100/words/*_PROPOSED.sql),
 * or to window.WBW_WORDS_NET when a test stub provides one.
 * FIX100_ARCADEREWARD: a finished vs-bot game is handed to WBW_ARCADE_REWARD (page script) once; a win pays a little gold + XP.
 */
(function (global) {
  'use strict';
  var W = global.WBW_WORDS;
  var CFG = global.WBW_WORDS_CFG || {};
  var LS_KEY = 'wbw_words_v1', FLAG_KEY = 'wbw_words_challenge';
  var N = W.SIZE;
  var STR = {
    title: 'WORDS WITH GENERALS',                                   /* Tom's name */
    arcade: 'ARCADE',                                               /* PROPOSED */
    menu: 'MENU',                                                   /* PROPOSED */
    resume: 'RESUME GAME',                                          /* PROPOSED */
    playBot: 'PLAY A BOT',                                          /* PROPOSED */
    tierDesc: { SQUIRE: 'Easiest', KNIGHT: 'Middle', WARLORD: 'Hardest' }, /* PROPOSED */
    newWarn: 'Starting a new game ends the one in progress.',       /* PROPOSED */
    howTitle: 'HOW TO PLAY',                                        /* PROPOSED */
    how: ['Tap a tile, then tap a square. You can also drag tiles.', /* PROPOSED */
      'Words read left to right or top to bottom, all in one line.', /* PROPOSED */
      'The first word covers the centre square. After that, connect to tiles on the board.', /* PROPOSED */
      '2L and 3L multiply a letter. 2W and 3W multiply the word.',  /* PROPOSED */
      'Use all 7 tiles in one turn: +40.',                          /* PROPOSED */
      'The blank tile is any letter and scores 0.',                 /* PROPOSED */
      'The game ends when the bag is empty and a player uses their last tile, or after 6 scoreless turns in a row.'], /* PROPOSED */
    you: 'YOU',                                                     /* PROPOSED */
    bag: 'BAG',                                                     /* PROPOSED */
    shuffle: 'SHUFFLE', recall: 'RECALL', swap: 'SWAP', pass: 'PASS', play: 'PLAY', /* PROPOSED */
    zoom: 'ZOOM', unzoom: 'FIT',                                    /* PROPOSED */
    resign: 'RESIGN',                                               /* PROPOSED */
    cancel: 'CANCEL', yes: 'YES', no: 'NO',                         /* PROPOSED */
    yourTurn: 'Your turn.',                                         /* PROPOSED */
    pickTile: 'Pick a tile first.',                                 /* PROPOSED */
    thinking: function (n) { return n + ' is thinking.'; },         /* PROPOSED */
    waiting: function (n) { return 'Waiting for ' + n + '.'; },     /* PROPOSED */
    played: function (n, w, s) { return n + ' played ' + w + ' for ' + s + '.'; }, /* PROPOSED */
    youPlayed: function (w, s) { return 'You played ' + w + ' for ' + s + '.'; }, /* PROPOSED */
    swapped: function (n, k) { return n + ' swapped ' + k + (k === 1 ? ' tile.' : ' tiles.'); }, /* PROPOSED */
    passed: function (n) { return n + ' passed.'; },                /* PROPOSED */
    resigned: function (n) { return n + ' resigned.'; },            /* PROPOSED */
    err: {                                                          /* PROPOSED */
      line: 'Tiles must be in one row or one column.', gap: 'Fill the gap between your tiles.',
      start: 'The first word must cover the centre square.', island: 'Connect to the tiles on the board.',
      one: 'Place at least 2 tiles to make a word.', word: function (w) { return 'Not a word: ' + w; },
      turn: 'It is not your turn.', stale: 'The game moved on. Reloaded.', net: 'Could not reach the server. Try again.'
    },
    swapPick: 'Tap the tiles to swap.',                             /* PROPOSED */
    swapN: function (k) { return 'SWAP ' + k; },                    /* PROPOSED */
    swapBag: 'Swapping needs 7 tiles in the bag.',                  /* PROPOSED */
    passQ: 'Pass your turn?',                                       /* PROPOSED */
    resignQ: 'Resign this game?',                                   /* PROPOSED */
    blankQ: 'Choose a letter for the blank tile.',                  /* PROPOSED */
    win: 'YOU WIN', lose: 'YOU LOSE', draw: 'DRAW',                 /* PROPOSED */
    final: function (a, b) { return 'Final score ' + a + ' to ' + b + '.'; }, /* PROPOSED */
    newGame: 'NEW GAME',                                            /* PROPOSED */
    best: function (n) { return 'BEST ' + n; },                     /* PROPOSED */
    loading: 'Loading the word list.',                              /* PROPOSED */
    loadFail: 'The word list did not load. Close and try again.',   /* PROPOSED */
    chTitle: 'CHALLENGE A PLAYER',                                  /* PROPOSED */
    chHint: 'Enter the exact player name. Only players you have played a war with can be challenged.', /* PROPOSED */
    chName: 'Player name',                                          /* PROPOSED */
    chSend: 'SEND',                                                 /* PROPOSED */
    chSent: 'Challenge sent.',                                      /* PROPOSED */
    chNope: 'That player cannot be challenged.',                    /* PROPOSED */
    chGames: 'YOUR CHALLENGES',                                     /* PROPOSED */
    chNone: 'No challenges yet.',                                   /* PROPOSED */
    chYourTurn: 'YOUR TURN', chTheirTurn: 'THEIR TURN', chInvited: 'WANTS TO PLAY', chPending: 'WAITING FOR REPLY', /* PROPOSED */
    chAccept: 'ACCEPT', chDecline: 'DECLINE',                       /* PROPOSED */
    chOver: 'FINISHED',                                             /* PROPOSED */
    seeBoard: 'SEE BOARD',                                          /* PROPOSED */
    vs: 'vs'                                                        /* PROPOSED */
  };

  /* ---------------- storage ---------------- */
  function lsGet() { try { var v = global.localStorage.getItem(LS_KEY); return v ? JSON.parse(v) : {}; } catch (e) { return {}; } }
  function lsSet(o) { try { global.localStorage.setItem(LS_KEY, JSON.stringify(o)); } catch (e) { } }
  function flagOn() { try { return global.WBW_WORDS_CHALLENGE === true || global.localStorage.getItem(FLAG_KEY) === '1'; } catch (e) { return false; } }

  /* ---------------- network (challenge path; flag default OFF) ---------------- */
  function sbNet() {
    function sb() { try { var s = global.WBW_SB; return s && s.rpc && s.session && s.session() ? s : null; } catch (e) { return null; } }
    function rpc(n, a) { var s = sb(); if (!s) return Promise.reject(new Error('signed out')); try { return Promise.resolve(s.rpc(n, a || {})); } catch (e) { return Promise.reject(e); } }
    return {
      available: function () { return !!sb(); },
      list: function () { return rpc('arcade_list', { p_type: 'words' }); },
      view: function (id) { return rpc('arcade_view', { p_game: id }); },
      challenge: function (name) { return rpc('arcade_challenge', { p_type: 'words', p_opponent: name }); },
      respond: function (id, yes) { return rpc('arcade_respond', { p_game: id, p_accept: !!yes }); },
      move: function (id, moveNo, act) { return rpc('arcade_move', { p_game: id, p_move_no: moveNo, p_move: act }); },
      resign: function (id) { return rpc('arcade_resign', { p_game: id }); }
    };
  }
  function net() { return global.WBW_WORDS_NET || sbNet(); }
  /* server view -> the state shape the renderer uses */
  function fromView(v) {
    var p = v.pub || {}, b = String(p.board || '');
    var board = new Array(N * N).fill(null);
    for (var i = 0; i < N * N; i++) { var ch = b.charAt(i); if (ch && ch !== '.') board[i] = { l: ch.toUpperCase(), b: ch === ch.toLowerCase() ? 1 : 0 }; }
    var racks = [null, null]; racks[v.my_seat] = (v.hand && v.hand.rack) || [];
    if (v.status === 'finished' && p.final_racks) racks = p.final_racks;
    return {
      online: true, id: v.id, mySeat: v.my_seat, status: v.status, board: board, scores: p.scores || [0, 0], turn: v.to_move,
      moveNo: v.move_no, bagCount: p.bag_count || 0, rackCounts: p.rack_counts || [0, 0], racks: racks,
      over: v.status === 'finished', winner: v.result ? v.result.winner : null, last: p.last || null,
      players: [{ name: v.names ? v.names[0] : 'P1', kind: 'human' }, { name: v.names ? v.names[1] : 'P2', kind: 'human' }]
    };
  }

  /* ---------------- dictionary + worker ---------------- */
  var dictP = null, worker = null, wSeq = 0, wWait = {};
  function dict() {
    if (!dictP) dictP = W.loadDict(CFG.dict).catch(function (e) { dictP = null; throw e; });
    return dictP;
  }
  function getWorker() {
    if (worker !== null) return worker;
    try {
      worker = new Worker(CFG.core);
      worker.onmessage = function (ev) { var m = ev.data || {}; var cb = wWait[m.id]; if (cb) { delete wWait[m.id]; cb(m); } };
      worker.onerror = function () { var w = wWait; wWait = {}; worker = false; Object.keys(w).forEach(function (k) { w[k]({ type: 'error', err: 'worker' }); }); };
      worker.postMessage({ type: 'init', dict: new URL(CFG.dict, global.location.href).href });
    } catch (e) { worker = false; }
    return worker;
  }
  /* bot move: worker when possible, main thread otherwise. Returns Promise<{ action, ms, via }> */
  function botMove(st, tier) {
    var seed = ((st.seed >>> 0) ^ Math.imul(st.moveNo + 1, 0x9E3779B1)) >>> 0;
    var w = getWorker();
    var mainThread = function () {
      return dict().then(function (d) {
        var s = seed || 1, rand = function () { var o = W.mulberry(s); s = o.state; return o.value; };
        var r = W.botMove(st, d, tier, rand); r.via = 'main'; return r;
      });
    };
    if (!w) return mainThread();
    return new Promise(function (res) {
      var id = ++wSeq;
      /* watchdog: a worker that never answers is dropped and the move is made on the main thread, so a game cannot stall */
      var dog = setTimeout(function () {
        if (!wWait[id]) return;
        delete wWait[id]; try { w.terminate(); } catch (e) { }
        if (worker === w) worker = false;
        res(null);
      }, 25000);
      wWait[id] = function (m) { clearTimeout(dog); if (m.type === 'move') res({ action: m.action, ms: m.ms, via: 'worker' }); else res(null); };
      w.postMessage({ type: 'move', id: id, state: st, tier: tier, seed: seed });
    }).then(function (r) { return r || mainThread(); });
  }

  /* ---------------- DOM helpers ---------------- */
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  var PREM_LABEL = { W3: '3W', W2: '2W', L3: '3L', L2: '2L' };

  var CSS = [
    '.wgw-root{box-sizing:border-box;width:100%;max-width:560px;margin:0 auto;height:100%;display:flex;flex-direction:column;position:relative;',
    'background:var(--ink-navy,#0a0d1d);color:var(--cream,#efe6cc);border:2px solid var(--bronze,#8a6d2f);border-radius:10px;overflow:hidden;',
    'font-family:var(--font-body,"Alegreya",Georgia,serif);-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}',
    '.wgw-root *{box-sizing:border-box}',
    '.wgw-root[hidden]{display:none}',
    '.wgw-hud{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 8px;border-bottom:1px solid var(--bronze-dk,#5d4a1e)}',
    '.wgw-hbtn{font-family:var(--font-head,"Cinzel",serif);font-size:12px;font-weight:700;letter-spacing:1px;background:var(--wood,#241708);',
    'color:var(--gold-hi,#f0c75e);border:1px solid var(--bronze,#8a6d2f);border-radius:6px;padding:0 10px;min-height:36px;cursor:pointer}',
    '.wgw-hbtn:active,.wgw-btn:active{border-color:var(--gold-hi,#f0c75e);background:#2e1e0a}',
    '.wgw-score{flex:1 1 auto;display:flex;justify-content:center;gap:12px;font-family:var(--font-head,"Cinzel",serif);font-size:13px;letter-spacing:1px;font-variant-numeric:tabular-nums;min-width:0}',
    '.wgw-side{display:flex;flex-direction:column;align-items:center;line-height:1.15;padding:2px 6px;border-radius:6px;border:1px solid transparent;min-width:0}',
    '.wgw-side b{font-size:17px;color:var(--gold-hi,#f0c75e)}',
    '.wgw-side small{font-size:10px;color:var(--cream-dim,#b3a888);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:110px}',
    '.wgw-side.on{border-color:var(--bronze,#8a6d2f);background:rgba(138,109,47,.18)}',
    '.wgw-bagc{font-family:var(--font-head,"Cinzel",serif);font-size:10px;color:var(--cream-dim,#b3a888);text-align:center;line-height:1.15}',
    '.wgw-bagc b{display:block;font-size:15px;color:var(--parchment,#e9dcba)}',
    '.wgw-status{flex:0 0 auto;min-height:24px;padding:4px 10px 2px;font-size:13.5px;text-align:center;color:var(--cream,#efe6cc);line-height:1.3}',
    '.wgw-status.bad{color:#f19a8e}',
    '.wgw-boardwrap{flex:0 0 auto;margin:2px auto 0;overflow:hidden;touch-action:manipulation;position:relative;max-width:100%}',
    '.wgw-boardwrap.zoomed{overflow:auto;touch-action:pan-x pan-y;-webkit-overflow-scrolling:touch}',
    '.wgw-board{display:grid;gap:1px;background:#1b2140;padding:1px;border:2px solid var(--bronze,#8a6d2f);border-radius:4px}',
    '.wgw-cell{position:relative;background:#151a33;display:flex;align-items:center;justify-content:center;font-family:var(--font-head,"Cinzel",serif);',
    'font-weight:700;color:rgba(233,220,186,.85);overflow:hidden;cursor:pointer}',
    '.wgw-cell.L2{background:#1d3b52}.wgw-cell.L3{background:#1f4f6e}.wgw-cell.W2{background:#5a3220}.wgw-cell.W3{background:#7a2a1c}',
    '.wgw-cell.ST{background:#2e2a1a}',
    '.wgw-cell.ST::after{content:"";width:42%;height:42%;transform:rotate(45deg);border:2px solid var(--gold,#d4af37);background:rgba(212,175,55,.18)}',
    '.wgw-cell.drop{outline:2px solid var(--gold-hi,#f0c75e);outline-offset:-2px}',
    '.wgw-tile{position:absolute;inset:1px;border-radius:3px;display:flex;align-items:center;justify-content:center;',
    'background:linear-gradient(160deg,#f1e4c0,#d9c08a);color:#2a1d0c;box-shadow:inset 0 -2px 0 rgba(90,60,20,.45),0 1px 1px rgba(0,0,0,.5);touch-action:none}',
    '.wgw-tile .v{position:absolute;right:2px;bottom:1px;font-size:.5em;line-height:1;font-family:var(--font-body,"Alegreya",Georgia,serif);font-weight:700}',
    '.wgw-tile.blank{color:#7a4a12}',
    '.wgw-tile.pend{background:linear-gradient(160deg,#ffe9a8,#e8be5a);box-shadow:0 0 0 2px var(--gold-hi,#f0c75e),inset 0 -2px 0 rgba(90,60,20,.45)}',
    '.wgw-tile.last{box-shadow:0 0 0 2px #e07a3c,inset 0 -2px 0 rgba(90,60,20,.45)}',
    '.wgw-preview{flex:0 0 auto;min-height:26px;display:flex;flex-wrap:wrap;justify-content:center;gap:4px 8px;padding:4px 8px 0;font-size:13px;color:var(--cream-dim,#b3a888)}',
    '.wgw-preview span{font-family:var(--font-head,"Cinzel",serif);letter-spacing:1px}',
    '.wgw-preview span b{color:var(--gold-hi,#f0c75e);margin-left:4px}',
    '.wgw-preview span.bad{color:#f19a8e}',
    '.wgw-rack{flex:0 0 auto;display:flex;justify-content:center;gap:5px;padding:8px 8px 4px;min-height:60px;touch-action:none}',
    '.wgw-rt{position:relative;width:44px;height:48px;border-radius:5px;display:flex;align-items:center;justify-content:center;font-family:var(--font-head,"Cinzel",serif);',
    'font-weight:700;font-size:23px;background:linear-gradient(160deg,#f1e4c0,#d9c08a);color:#2a1d0c;border:0;padding:0;cursor:pointer;',
    'box-shadow:inset 0 -3px 0 rgba(90,60,20,.45),0 2px 2px rgba(0,0,0,.5);touch-action:none;transition:transform .08s}',
    '.wgw-rt .v{position:absolute;right:4px;bottom:3px;font-size:11px;font-family:var(--font-body,"Alegreya",Georgia,serif)}',
    '.wgw-rt.w2{padding-right:8px}.wgw-rt .v2,.wgw-tile .v2{right:1px;letter-spacing:-.5px;font-size:9px}.wgw-tile .v2{font-size:.42em}',
    '.wgw-rt.sel{transform:translateY(-7px);box-shadow:0 0 0 3px var(--gold-hi,#f0c75e),0 6px 8px rgba(0,0,0,.6)}',
    '.wgw-rt.mark{box-shadow:0 0 0 3px #e07a3c;opacity:.85}',
    '.wgw-rt.ghost{opacity:.25}',
    '.wgw-rslot{width:44px;height:48px;border-radius:5px;border:1px dashed rgba(138,109,47,.5)}',
    '.wgw-ctl{flex:0 0 auto;display:flex;gap:6px;padding:6px 8px 10px;justify-content:center}',
    '.wgw-grow{flex:1 1 0;min-height:0}',
    '.wgw-btn{flex:1 1 0;min-width:0;min-height:48px;font-family:var(--font-head,"Cinzel",serif);font-size:12.5px;font-weight:700;letter-spacing:.5px;white-space:nowrap;overflow:hidden;',
    'background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);border:2px solid var(--bronze,#8a6d2f);border-radius:8px;cursor:pointer;padding:0 2px}',
    '.wgw-btn[disabled]{opacity:.38;cursor:default}',
    '.wgw-btn.pri{flex:1.4 1 0;background:var(--bronze-dk,#5d4a1e);color:var(--parchment,#e9dcba);border-color:var(--gold,#d4af37)}',
    '.wgw-btn.pri[disabled]{background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);border-color:var(--bronze,#8a6d2f)}',
    '.wgw-sub{flex:0 0 auto;display:flex;justify-content:space-between;align-items:center;padding:0 10px 8px;gap:8px}',
    '.wgw-link{background:none;border:0;color:var(--cream-dim,#b3a888);font-family:var(--font-head,"Cinzel",serif);font-size:11.5px;letter-spacing:1px;min-height:34px;padding:0 6px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}',
    '.wgw-modal{position:absolute;inset:0;background:rgba(10,13,29,.86);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:18px;text-align:center;z-index:5}',
    '.wgw-modal[hidden]{display:none}',
    '.wgw-mt{font-family:var(--font-head,"Cinzel",serif);font-size:22px;letter-spacing:2px;color:var(--gold-hi,#f0c75e);margin:0}',
    '.wgw-mb{font-size:15px;margin:0;max-width:300px}',
    '.wgw-mb.wgw-rw{font-size:14px;color:var(--gold-hi,#f0c75e)}',   /* FIX100_ARCADEREWARD */
    '.wgw-mrow{display:flex;gap:10px;flex-wrap:wrap;justify-content:center}',
    '.wgw-mrow .wgw-btn{flex:0 0 auto;min-width:110px;padding:0 14px}',
    '.wgw-letters{display:grid;grid-template-columns:repeat(7,40px);gap:6px}',
    '.wgw-letters button{height:42px;font-family:var(--font-head,"Cinzel",serif);font-weight:700;font-size:18px;border-radius:5px;border:0;background:linear-gradient(160deg,#f1e4c0,#d9c08a);color:#2a1d0c;cursor:pointer}',
    '.wgw-lobby{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px}',
    '.wgw-lobby h2{font-family:var(--font-head,"Cinzel",serif);font-size:21px;letter-spacing:2px;color:var(--gold-hi,#f0c75e);margin:4px 0 12px;text-align:center}',
    '.wgw-lobby h3{font-family:var(--font-head,"Cinzel",serif);font-size:13px;letter-spacing:2px;color:var(--parchment,#e9dcba);margin:16px 2px 8px}',
    '.wgw-card{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:13px 14px;border:2px solid var(--bronze,#8a6d2f);border-radius:8px;',
    'background:var(--wood,#241708);color:var(--cream,#efe6cc);text-align:left;cursor:pointer;margin-bottom:8px;font-family:inherit}',
    '.wgw-card:active{border-color:var(--gold-hi,#f0c75e);background:#2e1e0a}',
    '.wgw-card.pri{border-color:var(--gold,#d4af37)}',
    '.wgw-card .n{font-family:var(--font-head,"Cinzel",serif);font-weight:700;font-size:17px;letter-spacing:2px;color:var(--gold-hi,#f0c75e)}',
    '.wgw-card .d{display:block;font-size:13px;color:var(--cream-dim,#b3a888);margin-top:2px}',
    '.wgw-card .t{font-family:var(--font-head,"Cinzel",serif);font-size:12px;letter-spacing:1px;color:var(--parchment,#e9dcba);white-space:nowrap}',
    '.wgw-note{font-size:12.5px;font-style:italic;color:var(--cream-dim,#b3a888);text-align:center;margin:4px 0 8px}',
    '.wgw-how{margin:0;padding:0 0 0 18px;font-size:13.5px;line-height:1.45;color:var(--cream,#efe6cc)}',
    '.wgw-legend{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0 0;font-size:12px;color:var(--cream-dim,#b3a888)}',
    '.wgw-legend i{display:inline-block;width:14px;height:14px;vertical-align:-2px;margin-right:4px;border-radius:2px}',
    '.wgw-form{display:flex;gap:8px}',
    '.wgw-form input{flex:1 1 auto;min-width:0;min-height:44px;border-radius:8px;border:2px solid var(--bronze,#8a6d2f);background:#0d1122;color:var(--cream,#efe6cc);font-size:16px;padding:0 10px;font-family:inherit;user-select:text;-webkit-user-select:text}',
    '.wgw-form .wgw-btn{flex:0 0 auto;padding:0 16px}',
    '.wgw-drag{position:fixed;z-index:2147483000;pointer-events:none;width:46px;height:50px;margin:-25px 0 0 -23px;border-radius:5px;display:flex;align-items:center;justify-content:center;',
    'font-family:var(--font-head,"Cinzel",serif);font-weight:700;font-size:24px;background:linear-gradient(160deg,#ffe9a8,#e8be5a);color:#2a1d0c;box-shadow:0 8px 14px rgba(0,0,0,.6)}',
    '@media (max-width:380px){.wgw-ctl .wgw-btn{font-size:11.5px;letter-spacing:.2px}}',
    '@media (min-width:700px){.wgw-rt{width:50px;height:54px;font-size:26px}.wgw-rslot{width:50px;height:54px}}'
  ].join('');

  /* ---------------- the cabinet ---------------- */
  function open(host, arcadeRoot, opts) {
    opts = opts || {};
    if (host.__wgw) { host.__wgw.show(); return host.__wgw; }
    var root = el('div', 'wgw-root'); root.setAttribute('data-fix', 'FIX100_ARCADE_WORDS'); root.tabIndex = 0;
    var style = el('style'); style.textContent = CSS; root.appendChild(style);
    host.appendChild(root);

    var view = 'lobby', st = null, d = null, pend = [], order = [], sel = -1, swapMode = false, swapSel = {}, zoomed = false;
    var busy = false, msg = null, msgBad = false, pollT = null;
    var store = lsGet();
    var lobby = el('div', 'wgw-lobby'), game = el('div'); game.style.cssText = 'display:flex;flex-direction:column;flex:1 1 auto;min-height:0';
    var modal = el('div', 'wgw-modal'); modal.hidden = true;
    /* a modal opened by a tap must not take that same tap's trailing click: buttons act only after a press that starts inside it */
    var modalArmed = false;
    modal.addEventListener('pointerdown', function () { modalArmed = true; }, true);
    modal.addEventListener('click', function (e) { if (!modalArmed && e.detail !== 0) { e.stopPropagation(); e.preventDefault(); } }, true);
    root.appendChild(lobby); root.appendChild(game); root.appendChild(modal);

    function show() { if (arcadeRoot) arcadeRoot.style.display = 'none'; root.hidden = false; render(); try { root.focus({ preventScroll: true }); } catch (e) { } }
    function hide() { stopPoll(); root.hidden = true; if (arcadeRoot) arcadeRoot.style.display = ''; if (opts.onClose) opts.onClose(); }
    function save() { if (st && !st.online) { store.game = st; } lsSet(store); }
    function seatName(s) { if (!st) return ''; if (st.online) return s === st.mySeat ? STR.you : st.players[s].name; return st.players[s].kind === 'bot' ? st.players[s].tier : STR.you; }
    function mySeat() { return st ? (st.online ? st.mySeat : 0) : 0; }
    function isMyTurn() { return st && !st.over && st.turn === mySeat() && (!st.online || st.status === 'active'); }

    /* rack model: order = [{ id, L }] (the tiles not on the board) */
    function rackFromState() {
      var rack = (st.racks && st.racks[mySeat()]) || [];
      order = rack.map(function (L, i) { return { id: i, L: L }; });
      pend = []; sel = -1; swapMode = false; swapSel = {};
    }
    function boardForAnalyze() { return st.board; }
    function preview() {
      if (!pend.length || !d) return null;
      return W.analyze(boardForAnalyze(), pend.map(function (p) { return { r: p.r, c: p.c, l: p.l, blank: p.blank }; }), d);
    }

    /* ---------- lobby ---------- */
    function renderLobby() {
      lobby.textContent = '';
      var top = el('div', 'wgw-sub'); top.style.padding = '0 0 4px';
      top.appendChild(btn('wgw-hbtn', STR.arcade, hide));
      lobby.appendChild(top);
      lobby.appendChild(el('h2', '', STR.title));
      var g = store.game;
      if (g && !g.over) {
        var c = btn('wgw-card pri', null, function () { st = g; rackFromState(); view = 'game'; ensureDict(); render(); maybeBot(); });
        var l = el('span'); l.appendChild(el('span', 'n', STR.resume));
        l.appendChild(el('span', 'd', STR.you + ' ' + g.scores[0] + ' · ' + g.players[1].tier + ' ' + g.scores[1]));
        c.appendChild(l); c.appendChild(el('span', 't', g.turn === 0 ? STR.chYourTurn : ''));
        c.setAttribute('data-wg', 'resume');
        lobby.appendChild(c);
      }
      lobby.appendChild(el('h3', '', STR.playBot));
      W.TIERS.forEach(function (t) {
        var c = btn('wgw-card', null, function () { startBot(t); });
        var rwp = rwPay(t);   /* FIX100_ARCADEREWARD */
        var l = el('span'); l.appendChild(el('span', 'n', t)); l.appendChild(el('span', 'd', STR.tierDesc[t] + (rwp ? ' · ' + rwp : '')));
        c.appendChild(l); c.setAttribute('data-wg', 'tier-' + t);
        lobby.appendChild(c);
      });
      var rwn = rwNote(); if (rwn) lobby.appendChild(el('p', 'wgw-note wgw-rwn', rwn));   /* FIX100_ARCADEREWARD */
      if (g && !g.over) lobby.appendChild(el('p', 'wgw-note', STR.newWarn));
      if (store.best != null) lobby.appendChild(el('p', 'wgw-note', STR.best(store.best)));
      if (flagOn()) renderChallenge();
      lobby.appendChild(el('h3', '', STR.howTitle));
      var ul = el('ul', 'wgw-how'); STR.how.forEach(function (s) { ul.appendChild(el('li', '', s)); }); lobby.appendChild(ul);
      var lg = el('div', 'wgw-legend');
      [['L2', '#1d3b52'], ['L3', '#1f4f6e'], ['W2', '#5a3220'], ['W3', '#7a2a1c']].forEach(function (x) {
        var s = el('span'); var i = el('i'); i.style.background = x[1]; s.appendChild(i); s.appendChild(document.createTextNode(PREM_LABEL[x[0]])); lg.appendChild(s);
      });
      lobby.appendChild(lg);
    }
    var chList = null, chMsg = '';
    function renderChallenge() {
      lobby.appendChild(el('h3', '', STR.chTitle));
      lobby.appendChild(el('p', 'wgw-note', STR.chHint));
      var f = el('form', 'wgw-form'); var inp = el('input'); inp.placeholder = STR.chName; inp.maxLength = 40; inp.autocomplete = 'off'; inp.setAttribute('aria-label', STR.chName);
      var sb = btn('wgw-btn pri', STR.chSend); sb.type = 'submit';
      f.appendChild(inp); f.appendChild(sb);
      f.addEventListener('submit', function (e) {
        e.preventDefault(); var name = inp.value.trim(); if (!name) return;
        net().challenge(name).then(function () { chMsg = STR.chSent; inp.value = ''; loadList(); }, function () { chMsg = STR.chNope; renderLobby(); });
      });
      lobby.appendChild(f);
      if (chMsg) lobby.appendChild(el('p', 'wgw-note', chMsg));
      lobby.appendChild(el('h3', '', STR.chGames));
      var box = el('div'); lobby.appendChild(box);
      if (!chList) { loadList(); return; }
      if (!chList.length) { box.appendChild(el('p', 'wgw-note', STR.chNone)); return; }
      chList.forEach(function (g) {
        var other = g.names[1 - g.my_seat];
        var c = el('div', 'wgw-card'); c.setAttribute('data-wg', 'ch-' + g.id);
        var l = el('span'); l.appendChild(el('span', 'n', STR.vs + ' ' + other));
        var p = g.pub || {}; if (p.scores) l.appendChild(el('span', 'd', STR.you + ' ' + p.scores[g.my_seat] + ' · ' + other + ' ' + p.scores[1 - g.my_seat]));
        c.appendChild(l);
        var right = el('span', 'wgw-mrow');
        if (g.status === 'invited' && g.my_seat === 1) {
          right.appendChild(btn('wgw-hbtn', STR.chAccept, function () { net().respond(g.id, true).then(function (v) { openOnline(v); }, function () { loadList(); }); }));
          right.appendChild(btn('wgw-hbtn', STR.chDecline, function () { net().respond(g.id, false).then(loadList, loadList); }));
        } else if (g.status === 'invited') right.appendChild(el('span', 't', STR.chPending));
        else {
          right.appendChild(el('span', 't', g.status === 'finished' ? STR.chOver : (g.to_move === g.my_seat ? STR.chYourTurn : STR.chTheirTurn)));
          c.style.cursor = 'pointer';
          c.addEventListener('click', function () { net().view(g.id).then(openOnline, function () { }); });
        }
        c.appendChild(right); box.appendChild(c);
      });
    }
    function loadList() {
      net().list().then(function (rows) {
        rows = (rows || []).slice().sort(function (a, b) {
          var pa = (a.status === 'active' && a.to_move === a.my_seat) || (a.status === 'invited' && a.my_seat === 1) ? 0 : a.status === 'finished' ? 2 : 1;
          var pb = (b.status === 'active' && b.to_move === b.my_seat) || (b.status === 'invited' && b.my_seat === 1) ? 0 : b.status === 'finished' ? 2 : 1;
          return pa - pb;
        });
        chList = rows; if (view === 'lobby') renderLobby();
      }, function () { chList = []; if (view === 'lobby') renderLobby(); });
    }
    function openOnline(v) {
      st = fromView(v); rackFromState(); view = 'game'; ensureDict(); render(); startPoll();
    }
    function startPoll() { stopPoll(); pollT = setInterval(function () { if (!st || !st.online || root.hidden || busy || isMyTurn() && pend.length) return; if (st.over) return stopPoll(); refreshOnline(); }, 20000); }
    function stopPoll() { if (pollT) clearInterval(pollT); pollT = null; }
    function refreshOnline() {
      if (!st || !st.online) return;
      net().view(st.id).then(function (v) { if (v.move_no !== st.moveNo || v.status !== st.status) { var keep = st.id; st = fromView(v); if (st.id === keep) rackFromState(); render(); } }, function () { });
    }

    function startBot(tier) {
      var seed = 0;
      try { var a = new Uint32Array(1); global.crypto.getRandomValues(a); seed = a[0]; } catch (e) { seed = (Date.now() ^ (Math.random() * 4294967296)) >>> 0; }
      st = W.newGame({ seed: seed || 1, players: [{ id: 'me', name: STR.you, kind: 'human' }, { id: 'bot', name: tier, kind: 'bot', tier: tier }] });
      store.tier = tier; save(); rackFromState(); view = 'game'; msg = null; ensureDict(); render();
    }
    function ensureDict() {
      if (d) return;
      dict().then(function (x) { d = x; render(); maybeBot(); }, function () { msg = STR.loadFail; msgBad = true; render(); });
    }

    /* ---------- game ---------- */
    var hud, sideA, sideB, bagEl, statusEl, wrap, boardEl, cells = [], prevEl, rackEl, ctl, sub, bShuffle, bRecall, bSwap, bPass, bPlay, bZoom, bResign;
    function buildGame() {
      game.textContent = ''; cells = [];
      hud = el('div', 'wgw-hud');
      hud.appendChild(btn('wgw-hbtn', STR.menu, function () { view = 'lobby'; stopPoll(); chList = null; render(); }));
      var sc = el('div', 'wgw-score'); sideA = el('div', 'wgw-side'); sideB = el('div', 'wgw-side'); sc.appendChild(sideA); sc.appendChild(sideB);
      hud.appendChild(sc);
      bagEl = el('div', 'wgw-bagc'); hud.appendChild(bagEl);
      game.appendChild(hud);
      statusEl = el('div', 'wgw-status'); statusEl.setAttribute('role', 'status'); statusEl.setAttribute('aria-live', 'polite'); game.appendChild(statusEl);
      wrap = el('div', 'wgw-boardwrap'); boardEl = el('div', 'wgw-board');
      for (var i = 0; i < N * N; i++) {
        var p = W.PREMIUM[i], c = el('div', 'wgw-cell' + (p ? ' ' + p : '') + (i === W.CENTER * N + W.CENTER ? ' ST' : ''));
        c.setAttribute('data-i', i);
        if (p) c.appendChild(el('span', 'pl', PREM_LABEL[p]));
        boardEl.appendChild(c); cells.push(c);
      }
      wrap.appendChild(boardEl); game.appendChild(wrap);
      game.appendChild(el('div', 'wgw-grow'));
      prevEl = el('div', 'wgw-preview'); game.appendChild(prevEl);
      rackEl = el('div', 'wgw-rack'); game.appendChild(rackEl);
      ctl = el('div', 'wgw-ctl');
      /* one button is SHUFFLE with an empty board selection and RECALL once tiles are down (CANCEL in swap mode) */
      bShuffle = btn('wgw-btn', STR.shuffle, function () { if (swapMode) onShuffle(); else if (pend.length) onRecall(); else onShuffle(); });
      bRecall = bShuffle; bSwap = btn('wgw-btn', STR.swap, onSwap);
      bPass = btn('wgw-btn', STR.pass, onPass); bPlay = btn('wgw-btn pri', STR.play, onPlay);
      [bShuffle, bSwap, bPass, bPlay].forEach(function (b) { ctl.appendChild(b); });
      game.appendChild(ctl);
      sub = el('div', 'wgw-sub');
      bZoom = btn('wgw-link', STR.zoom, function () { zoomed = !zoomed; layout(); render(); if (zoomed) zoomFocus(); });
      bResign = btn('wgw-link', STR.resign, onResign);
      sub.appendChild(bZoom); sub.appendChild(bResign); game.appendChild(sub);
      boardEl.addEventListener('pointerdown', onBoardDown);
      rackEl.addEventListener('pointerdown', onRackDown);
      layout();
    }
    var cellPx = 26;
    function layout() {
      if (!boardEl) return;
      var w = root.clientWidth - 12, hAvail = root.clientHeight - 46 - 28 - 30 - 68 - 62 - 44 - 8;
      /* measure the real chrome around the board so tall panes (desktop drawer) give the board the spare height */
      var used = 0, kids = game.children;
      for (var k = 0; k < kids.length; k++) { var ch = kids[k]; if (ch === wrap || ch.classList.contains('wgw-grow')) continue; var cs = getComputedStyle(ch); used += ch.offsetHeight + (parseFloat(cs.marginTop) || 0) + (parseFloat(cs.marginBottom) || 0); }
      var rcs = getComputedStyle(root), gh = root.clientHeight - (parseFloat(rcs.paddingTop) || 0) - (parseFloat(rcs.paddingBottom) || 0);
      if (used > 100 && gh > 0) hAvail = Math.max(hAvail, gh - used - 20);
      var fit = Math.floor((Math.min(w, Math.max(200, hAvail)) - 6) / N) - 1;
      fit = Math.max(18, Math.min(fit, 44));
      cellPx = zoomed ? Math.max(38, Math.round(fit * 1.6)) : fit;
      var boardPx = N * (cellPx + 1) + 1 + 4;
      boardEl.style.gridTemplateColumns = 'repeat(' + N + ',' + cellPx + 'px)';
      boardEl.style.gridAutoRows = cellPx + 'px';
      boardEl.style.width = boardPx + 'px';
      boardEl.style.fontSize = Math.round(cellPx * 0.6) + 'px';
      wrap.classList.toggle('zoomed', zoomed);
      var fitPx = N * (fit + 1) + 1 + 4;
      wrap.style.width = Math.min(fitPx, w) + 'px';
      /* zoomed: let the board window take the spare height too */
      wrap.style.height = (zoomed ? Math.min(boardPx, Math.max(fitPx, Math.floor(hAvail))) : fitPx) + 'px';
      cells.forEach(function (c) { var pl = c.querySelector('.pl'); if (pl) pl.style.fontSize = Math.max(8, Math.round(cellPx * 0.36)) + 'px'; });
      bZoom.textContent = zoomed ? STR.unzoom : STR.zoom;
    }
    function tileEl(L, blank, val, cls) {
      var t = el('div', 'wgw-tile' + (blank ? ' blank' : '') + (cls ? ' ' + cls : ''));
      t.appendChild(document.createTextNode(L));
      if (!blank) t.appendChild(el('span', val >= 10 ? 'v v2' : 'v', String(val)));
      return t;
    }
    function renderGame() {
      if (!hud) buildGame();
      var me = mySeat(), op = 1 - me;
      sideA.textContent = ''; sideB.textContent = '';
      sideA.appendChild(el('small', '', STR.you)); sideA.appendChild(el('b', '', String(st.scores[me])));
      sideB.appendChild(el('small', '', seatName(op))); sideB.appendChild(el('b', '', String(st.scores[op])));
      sideA.classList.toggle('on', !st.over && st.turn === me); sideB.classList.toggle('on', !st.over && st.turn === op);
      bagEl.textContent = ''; bagEl.appendChild(document.createTextNode(STR.bag)); bagEl.appendChild(el('b', '', String(st.online ? st.bagCount : st.bag.length)));
      /* board */
      var lastSet = {}; if (st.last && st.last.cells) st.last.cells.forEach(function (i) { lastSet[i] = 1; });
      var pendAt = {}; pend.forEach(function (p, k) { pendAt[p.r * N + p.c] = k; });
      for (var i = 0; i < N * N; i++) {
        var c = cells[i], old = c.querySelector('.wgw-tile'); if (old) c.removeChild(old);
        var pl = c.querySelector('.pl');
        var cell = st.board[i];
        if (cell) { c.appendChild(tileEl(cell.l, cell.b, W.VALUES[cell.l], lastSet[i] ? 'last' : '')); if (pl) pl.style.visibility = 'hidden'; }
        else if (pendAt[i] != null) { var p = pend[pendAt[i]]; var t = tileEl(p.l, p.blank, W.VALUES[p.l], 'pend'); t.setAttribute('data-p', pendAt[i]); c.appendChild(t); if (pl) pl.style.visibility = 'hidden'; }
        else if (pl) pl.style.visibility = '';
      }
      /* rack */
      rackEl.textContent = '';
      order.forEach(function (t, k) {
        var b = el('button', 'wgw-rt' + (t.L !== '?' && W.VALUES[t.L] >= 10 ? ' w2' : '') + (k === sel ? ' sel' : '') + (swapMode && swapSel[t.id] ? ' mark' : ''));
        b.type = 'button'; b.setAttribute('data-k', k);
        b.setAttribute('aria-label', t.L === '?' ? 'blank' : t.L);
        b.appendChild(document.createTextNode(t.L === '?' ? '' : t.L));
        if (t.L !== '?') b.appendChild(el('span', W.VALUES[t.L] >= 10 ? 'v v2' : 'v', String(W.VALUES[t.L])));
        rackEl.appendChild(b);
      });
      for (var e = 0; e < pend.length; e++) rackEl.appendChild(el('div', 'wgw-rslot'));
      /* preview + status */
      prevEl.textContent = '';
      var pv = preview(), mine = isMyTurn();
      if (pv && pv.words) pv.words.forEach(function (w) {
        var bad = d && !d.has(w.w); var s = el('span', bad ? 'bad' : ''); s.appendChild(document.createTextNode(w.w)); if (!bad) s.appendChild(el('b', '', String(w.s))); prevEl.appendChild(s);
      });
      if (pv && pv.ok && pv.bingo) { var bs = el('span'); bs.appendChild(document.createTextNode('+' + W.BINGO)); prevEl.appendChild(bs); }
      var text, bad = false;
      if (msg) { text = msg; bad = msgBad; }
      else if (!d) text = STR.loading;
      else if (st.over) text = (st.winner === -1 ? STR.draw : st.winner === me ? STR.win : STR.lose) + ' · ' + STR.final(st.scores[me], st.scores[1 - me]);
      else if (swapMode) text = st.online ? (st.bagCount < W.SWAP_MIN_BAG ? STR.swapBag : STR.swapPick) : (st.bag.length < W.SWAP_MIN_BAG ? STR.swapBag : STR.swapPick);
      else if (pv && !pv.ok) { text = errText(pv.err); bad = true; }
      else if (!mine) text = st.online ? STR.waiting(seatName(1 - me)) : STR.thinking(seatName(1));
      else if (!pend.length) text = lastText() || STR.yourTurn;
      else text = '';
      statusEl.textContent = text || ' '; statusEl.classList.toggle('bad', bad);
      /* controls */
      var canAct = mine && !busy && !!d;
      if (swapMode) {
        var nSel = Object.keys(swapSel).length;
        bShuffle.textContent = STR.cancel; bShuffle.disabled = false;
        bPass.hidden = true; bSwap.hidden = true;
        bPlay.textContent = STR.swapN(nSel); bPlay.disabled = !canAct || !nSel;
      } else {
        bPass.hidden = false; bSwap.hidden = false;
        bShuffle.textContent = pend.length ? STR.recall : STR.shuffle; bShuffle.disabled = !pend.length && order.length < 2;
        var bagN = st.online ? st.bagCount : st.bag.length;
        bSwap.disabled = !canAct || bagN < W.SWAP_MIN_BAG;
        bPass.disabled = !canAct;
        bPlay.textContent = pv && pv.ok ? STR.play + ' ' + pv.score : STR.play;
        bPlay.disabled = !canAct || !(pv && pv.ok);
        if (st.over) { bPlay.textContent = st.online ? STR.menu : STR.newGame; bPlay.disabled = false; [bShuffle, bSwap, bPass].forEach(function (b) { b.disabled = true; }); }
      }
      bResign.disabled = st.over || busy; bResign.hidden = !!st.over;
      if (st.over) showOver(); else if (modal.getAttribute('data-k') === 'over') closeModal();
    }
    function errText(e) {
      if (!e) return '';
      if (e.indexOf('word:') === 0) return STR.err.word(e.slice(5));
      return STR.err[e] || e;
    }
    function lastText() {
      var l = st.last; if (!l) return '';
      var who = l.seat === mySeat() ? null : seatName(l.seat);
      if (l.resign) return STR.resigned(who || STR.you);
      if (l.pass) return who ? STR.passed(who) : '';
      if (l.swap) return who ? STR.swapped(who, l.swap) : '';
      var word = (l.words && l.words[0]) || '';
      return who ? STR.played(who, word, l.score) : STR.youPlayed(word, l.score);
    }
    function render() {
      if (view === 'lobby') { lobby.style.display = ''; game.style.display = 'none'; renderLobby(); return; }
      lobby.style.display = 'none'; game.style.display = 'flex'; renderGame();
    }

    /* ---------- placing ---------- */
    function placeAt(k, i) {
      var t = order[k]; if (!t) return;
      var r = Math.floor(i / N), c = i % N;
      if (st.board[i] || pend.some(function (p) { return p.r === r && p.c === c; })) return;
      if (t.L === '?') { askBlank(function (L) { order.splice(k, 1); pend.push({ r: r, c: c, l: L, blank: true, id: t.id }); sel = -1; msg = null; render(); }); return; }
      order.splice(k, 1); pend.push({ r: r, c: c, l: t.L, blank: false, id: t.id }); sel = -1; msg = null;
      render(); keepInView(i);
    }
    function unplace(pi, toK) {
      var p = pend[pi]; if (!p) return;
      pend.splice(pi, 1);
      var t = { id: p.id, L: p.blank ? '?' : p.l };
      if (toK == null || toK > order.length) order.push(t); else order.splice(toK, 0, t);
      msg = null;
    }
    function zoomFocus() {
      /* centre the zoomed window on the tiles being placed, else the centre square */
      var r = W.CENTER, c = W.CENTER;
      if (pend.length) { r = 0; c = 0; pend.forEach(function (p) { r += p.r; c += p.c; }); r = Math.round(r / pend.length); c = Math.round(c / pend.length); }
      var cell = cells[r * N + c]; if (!cell) return;
      wrap.scrollLeft = cell.offsetLeft - wrap.clientWidth / 2 + cell.offsetWidth / 2;
      wrap.scrollTop = cell.offsetTop - wrap.clientHeight / 2 + cell.offsetHeight / 2;
    }
    function keepInView(i) {
      if (!zoomed) return;
      var c = cells[i]; if (!c) return;
      var wr = wrap.getBoundingClientRect(), cr = c.getBoundingClientRect();
      if (cr.left < wr.left || cr.right > wr.right || cr.top < wr.top || cr.bottom > wr.bottom)
        wrap.scrollBy({ left: cr.left - wr.left - wr.width / 2 + cr.width / 2, top: cr.top - wr.top - wr.height / 2 + cr.height / 2, behavior: 'smooth' });
    }
    function onBoardTap(i) {
      if (!st || st.over || swapMode) return;
      var r = Math.floor(i / N), c = i % N;
      var pi = -1; pend.forEach(function (p, k) { if (p.r === r && p.c === c) pi = k; });
      if (pi >= 0) {
        if (sel >= 0) { /* the selected rack tile takes this square; the pending tile goes back to the rack */
          var t = order[sel]; unplace(pi); sel = -1; placeAt(order.indexOf(t), i); return;
        }
        unplace(pi); render(); return;
      }
      if (st.board[i]) return;
      if (sel < 0) { if (order.length && isMyTurn()) { msg = STR.pickTile; msgBad = false; render(); } return; }
      placeAt(sel, i);
    }
    function onRackTap(k) {
      if (!st || st.over) return;
      if (swapMode) { var t = order[k]; if (!t) return; if (swapSel[t.id]) delete swapSel[t.id]; else swapSel[t.id] = 1; render(); return; }
      if (sel === k) sel = -1;
      else if (sel >= 0) { var a = order[sel]; order[sel] = order[k]; order[k] = a; sel = -1; }
      else sel = k;
      msg = null; render();
    }
    /* pointer: tap or drag (rack tile -> board / rack; pending tile -> board / rack) */
    var drag = null;
    function startDrag(ev, src) {
      drag = { src: src, x0: ev.clientX, y0: ev.clientY, moved: false, ghost: null, id: ev.pointerId, over: null };
      try { ev.target.setPointerCapture(ev.pointerId); } catch (e) { }
      ev.target.addEventListener('pointermove', onMove);
      ev.target.addEventListener('pointerup', onUp, { once: true });
      ev.target.addEventListener('pointercancel', onCancel, { once: true });
    }
    function onRackDown(ev) {
      var b = ev.target.closest && ev.target.closest('.wgw-rt'); if (!b) return;
      ev.preventDefault();
      startDrag(ev, { kind: 'rack', k: +b.getAttribute('data-k'), el: b });
    }
    function onBoardDown(ev) {
      var t = ev.target.closest && ev.target.closest('.wgw-tile.pend');
      var c = ev.target.closest && ev.target.closest('.wgw-cell'); if (!c) return;
      if (t) { ev.preventDefault(); startDrag(ev, { kind: 'pend', p: +t.getAttribute('data-p'), el: t, i: +c.getAttribute('data-i') }); return; }
      /* plain cell: tap on release unless the finger scrolled (zoomed board) */
      var x0 = ev.clientX, y0 = ev.clientY, i = +c.getAttribute('data-i');
      var up = function (e2) { boardEl.removeEventListener('pointerup', up); if (Math.abs(e2.clientX - x0) < 10 && Math.abs(e2.clientY - y0) < 10) onBoardTap(i); };
      boardEl.addEventListener('pointerup', up);
      setTimeout(function () { boardEl.removeEventListener('pointerup', up); }, 1500);
    }
    function targetAt(x, y) {
      var e = document.elementFromPoint(x, y); if (!e) return null;
      var c = e.closest('.wgw-cell'); if (c && boardEl.contains(c)) return { kind: 'cell', i: +c.getAttribute('data-i'), el: c };
      var rt = e.closest('.wgw-rt'); if (rt && rackEl.contains(rt)) return { kind: 'rack', k: +rt.getAttribute('data-k'), el: rt };
      if (e.closest('.wgw-rack') === rackEl) return { kind: 'rack', k: null, el: rackEl };
      return null;
    }
    function onMove(ev) {
      if (!drag || ev.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) < 8) return;
      if (swapMode || !st || st.over) return;
      if (!drag.moved) {
        drag.moved = true;
        var L = drag.src.kind === 'rack' ? order[drag.src.k].L : (pend[drag.src.p].blank ? '' : pend[drag.src.p].l);
        drag.ghost = el('div', 'wgw-drag', L === '?' ? '' : L); document.body.appendChild(drag.ghost);
        drag.src.el.classList.add('ghost');
      }
      drag.ghost.style.left = ev.clientX + 'px'; drag.ghost.style.top = (ev.clientY - 30) + 'px';
      var t = targetAt(ev.clientX, ev.clientY - 30);
      if (drag.over && (!t || t.el !== drag.over)) drag.over.classList.remove('drop');
      if (t && t.kind === 'cell' && !st.board[t.i]) { t.el.classList.add('drop'); drag.over = t.el; } else drag.over = null;
    }
    function endDrag() {
      if (!drag) return;
      if (drag.ghost && drag.ghost.parentNode) drag.ghost.parentNode.removeChild(drag.ghost);
      if (drag.over) drag.over.classList.remove('drop');
      try { drag.src.el.removeEventListener('pointermove', onMove); } catch (e) { }
      drag = null;
    }
    function onCancel() { endDrag(); render(); }
    function onUp(ev) {
      var dg = drag; if (!dg) return;
      if (!dg.moved) {
        endDrag();
        if (dg.src.kind === 'rack') onRackTap(dg.src.k); else onBoardTap(dg.src.i);
        return;
      }
      var t = targetAt(ev.clientX, ev.clientY - 30);
      endDrag();
      if (!t) { render(); return; }
      if (dg.src.kind === 'rack') {
        if (t.kind === 'cell' && !st.board[t.i]) {
          var r = Math.floor(t.i / N), c = t.i % N, pi = -1;
          pend.forEach(function (p, k) { if (p.r === r && p.c === c) pi = k; });
          if (pi >= 0) { var tt = order[dg.src.k]; unplace(pi); placeAt(order.indexOf(tt), t.i); return; }
          placeAt(dg.src.k, t.i); return;
        }
        if (t.kind === 'rack' && t.k != null && t.k !== dg.src.k) { var a = order.splice(dg.src.k, 1)[0]; order.splice(t.k, 0, a); sel = -1; }
        render(); return;
      }
      /* pending tile */
      if (t.kind === 'cell' && !st.board[t.i]) {
        var r2 = Math.floor(t.i / N), c2 = t.i % N, p = pend[dg.src.p];
        var other = -1; pend.forEach(function (q, k) { if (q.r === r2 && q.c === c2) other = k; });
        if (other >= 0 && other !== dg.src.p) { var o = pend[other]; o.r = p.r; o.c = p.c; }
        p.r = r2; p.c = c2; msg = null; render(); keepInView(t.i); return;
      }
      if (t.kind === 'rack') { unplace(dg.src.p, t.k == null ? null : t.k); render(); return; }
      render();
    }

    function askBlank(cb) {
      modalArmed = false; modal.textContent = ''; modal.setAttribute('data-k', 'blank'); modal.hidden = false;
      modal.appendChild(el('p', 'wgw-mb', STR.blankQ));
      var g = el('div', 'wgw-letters');
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (L) { var b = btn('', L, function () { closeModal(); cb(L); }); g.appendChild(b); });
      modal.appendChild(g);
      var row = el('div', 'wgw-mrow'); row.appendChild(btn('wgw-btn', STR.cancel, function () { closeModal(); sel = -1; render(); })); modal.appendChild(row);
    }
    function confirmBox(q, yes) {
      modalArmed = false; modal.textContent = ''; modal.setAttribute('data-k', 'confirm'); modal.hidden = false;
      modal.appendChild(el('p', 'wgw-mt', q));
      var row = el('div', 'wgw-mrow');
      row.appendChild(btn('wgw-btn', STR.no, closeModal));
      row.appendChild(btn('wgw-btn pri', STR.yes, function () { closeModal(); yes(); }));
      modal.appendChild(row);
    }
    function closeModal() { modal.hidden = true; modal.textContent = ''; modal.removeAttribute('data-k'); }
    function showOver() {
      if (modal.getAttribute('data-k') === 'over') return;
      var me = mySeat(), a = st.scores[me], b = st.scores[1 - me];
      modalArmed = false; modal.textContent = ''; modal.setAttribute('data-k', 'over'); modal.hidden = false;
      modal.appendChild(el('p', 'wgw-mt', st.winner === -1 ? STR.draw : st.winner === me ? STR.win : STR.lose));
      modal.appendChild(el('p', 'wgw-mb', STR.final(a, b)));
      var rwe = el('p', 'wgw-mb wgw-rw', rwText); rwe.hidden = !rwText || rwFor !== st; modal.appendChild(rwe);   /* FIX100_ARCADEREWARD */
      var lt = lastText(); if (lt && st.last && st.last.resign) modal.appendChild(el('p', 'wgw-mb', lt));
      var row = el('div', 'wgw-mrow');
      row.appendChild(btn('wgw-btn', STR.menu, function () { closeModal(); view = 'lobby'; render(); }));
      if (!st.online) row.appendChild(btn('wgw-btn pri', STR.newGame, function () { closeModal(); startBot(st.players[1].tier); }));
      modal.appendChild(row);
      var view0 = btn('wgw-link', STR.seeBoard, function () { closeModal(); modal.setAttribute('data-k', 'over'); });
      modal.appendChild(view0);
    }

    /* ---------- actions ---------- */
    function onShuffle() {
      if (swapMode) { swapMode = false; swapSel = {}; render(); return; }
      for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = order[i]; order[i] = order[j]; order[j] = t; }
      sel = -1; render();
    }
    function onRecall() { while (pend.length) unplace(pend.length - 1); sel = -1; render(); }
    function onSwap() { onRecall(); swapMode = true; swapSel = {}; sel = -1; render(); }
    function onPass() { confirmBox(STR.passQ, function () { submit({ type: 'pass', seat: mySeat() }); }); }
    function onResign() { confirmBox(STR.resignQ, function () { submit({ type: 'resign', seat: mySeat() }); }); }
    function onPlay() {
      if (st && st.over) { if (st.online) { view = 'lobby'; chList = null; render(); } else startBot(st.players[1].tier); return; }
      if (swapMode) {
        var letters = order.filter(function (t) { return swapSel[t.id]; }).map(function (t) { return t.L; });
        swapMode = false; swapSel = {};
        submit({ type: 'swap', seat: mySeat(), letters: letters });
        return;
      }
      var pv = preview(); if (!pv || !pv.ok) return;
      submit({ type: 'play', seat: mySeat(), tiles: pend.map(function (p) { return { r: p.r, c: p.c, l: p.l, blank: p.blank }; }) });
    }
    function submit(act) {
      if (busy) return;
      if (st.online) {
        busy = true; render();
        net().move(st.id, st.moveNo, act).then(function (v) { busy = false; st = fromView(v); rackFromState(); msg = null; render(); },
          function (e) {
            busy = false; var code = e && (e.body && e.body.message || e.message) || '';
            var wm = /words:([a-z]+(?::[A-Z]+)?)/.exec(code);
            if (/stale|move_no|not_your_turn/.test(code)) { msg = STR.err.stale; msgBad = false; refreshOnline(); }
            else if (wm) { msg = errText(wm[1]); msgBad = true; }
            else { msg = STR.err.net; msgBad = true; }
            render();
          });
        return;
      }
      var res = W.apply(st, act, d);
      if (!res.ok) { msg = errText(res.err); msgBad = true; render(); return; }
      st = res.state; msg = null; rackFromState(); finishCheck(); save(); render(); maybeBot();
    }
    function finishCheck() {
      if (!st.over || st.online) return;
      if (store.best == null || st.scores[0] > store.best) store.best = st.scores[0];
      if (opts.onBest) opts.onBest(store.best);
      rwClaim();   /* FIX100_ARCADEREWARD */
    }
    /* FIX100_ARCADEREWARD: one claim per finished vs-bot game (the page script dedupes by game key; a loss or draw pays 0) */
    var rwFor = null, rwText = '';
    function rwClaim() {
      var RW = global.WBW_ARCADE_REWARD; if (!RW || !st || st.online || !st.over || rwFor === st) return;
      var g = st, me = mySeat(); rwFor = g; rwText = '';
      RW.claim({ game: 'words', lvl: g.players[1].tier, outcome: g.winner === -1 ? 'draw' : (g.winner === me ? 'win' : 'loss'), seed: g.seed }).then(function (r) {
        if (!r || !r.text || rwFor !== g) return; rwText = r.text;
        var p = modal.querySelector('.wgw-rw'); if (p && st === g) { p.textContent = rwText; p.hidden = false; }
      }, function () { });
    }
    function rwPay(t) { var RW = global.WBW_ARCADE_REWARD; return RW && RW.payShort ? RW.payShort('words', t) : ''; }
    function rwNote() { var RW = global.WBW_ARCADE_REWARD; return RW && RW.capNote ? RW.capNote() : ''; }
    function maybeBot() {
      if (!st || st.online || st.over || !d || busy) return;
      if (st.players[st.turn].kind !== 'bot') return;
      busy = true; render();
      var t0 = Date.now(), forState = st; root.setAttribute('data-bot-step', 'asked ' + st.moveNo);
      botMove(st, st.players[st.turn].tier).then(function (r) {
        root.setAttribute('data-bot-step', 'answered ' + forState.moveNo);
        var wait = Math.max(0, 700 - (Date.now() - t0));
        setTimeout(function () {
          busy = false;
          if (st !== forState) { root.setAttribute('data-bot-step', 'stale ' + forState.moveNo); return; }
          root.setAttribute('data-bot-step', 'applied ' + forState.moveNo);
          var res = r && W.apply(st, r.action, d);
          if (!res || !res.ok) res = W.apply(st, { type: 'pass', seat: st.turn }, d);
          st = res.state; root.setAttribute('data-bot-ms', String(r ? r.ms : -1)); root.setAttribute('data-bot-via', r ? r.via : 'none');
          /* keep the player's own rack arrangement and any tiles they laid down while the bot thought */
          var keepOrder = order.slice(), keepPend = pend.slice(); rackFromState();
          var had = keepOrder.map(function (t) { return t.L; }).concat(keepPend.map(function (p) { return p.blank ? '?' : p.l; })).sort().join('');
          if (had === order.map(function (t) { return t.L; }).sort().join('')) {
            order = keepOrder; pend = [];
            keepPend.forEach(function (p) { if (st.board[p.r * N + p.c] || st.over) order.push({ id: p.id, L: p.blank ? '?' : p.l }); else pend.push(p); });
          }
          finishCheck(); save(); render();
        }, wait);
      }, function () {
        /* no move could be computed: the bot passes rather than leave the game waiting */
        busy = false; if (st !== forState || st.over) return render();
        var res = W.apply(st, { type: 'pass', seat: st.turn }, d);
        if (res.ok) { st = res.state; root.setAttribute('data-bot-via', 'none'); finishCheck(); save(); }
        render();
      });
    }

    root.addEventListener('keydown', function (e) {
      if (view !== 'game' || !st) return;
      if (e.key === 'Enter' && !bPlay.disabled) { e.preventDefault(); onPlay(); }
      else if (e.key === 'Escape' && pend.length) { e.preventDefault(); e.stopPropagation(); onRecall(); }
    });
    /* safety net: if it is the bot's turn and nothing is in flight, ask again */
    setInterval(function () { if (root.isConnected && !root.hidden && view === 'game' && st && !st.online && !st.over && !busy && d && st.players[st.turn].kind === 'bot') { root.setAttribute('data-bot-nudge', String(st.moveNo)); maybeBot(); } }, 4000);
    var ro = null;
    try { ro = new ResizeObserver(function () { if (view === 'game' && boardEl) { layout(); } }); ro.observe(root); } catch (e) { }

    var api = {
      el: root, show: show, hide: hide,
      state: function () { return st; }, pending: function () { return pend.slice(); }, view: function () { return view; },
      startBot: startBot, openOnline: openOnline, reloadList: function () { chList = null; loadList(); }
    };
    host.__wgw = api;
    /* a returning player lands on the game in progress: one tap from the arcade picker */
    if (store.game && !store.game.over) { st = store.game; rackFromState(); view = 'game'; ensureDict(); }
    show();
    return api;
  }

  global.WBW_WORDS_UI = { open: open, STR: STR, best: function () { var s = lsGet(); return s.best == null ? null : s.best; }, flagOn: flagOn, fromView: fromView };
})(typeof window !== 'undefined' ? window : this);
