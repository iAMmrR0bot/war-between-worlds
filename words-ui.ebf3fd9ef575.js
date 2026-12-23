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
 * WORDSONLINE1 (Tom 2026-12-13 "Build Words online"): PLAY A GENERAL is on for signed-in players whenever the server
 * answers (same arcade_* RPCs as chess: FIND AN OPPONENT, challenge a FELLOW SOLDIER, accept, resign). The game itself
 * goes through the Edge Function arcade-words, which keeps the tile bag and the other general's rack on the server
 * and checks every word with the same word list. The old flag and its name box are gone.
 * CHAT1 / ARCADECHAT1 (Tom 2026-12-14 "Add a chat online words with generals", "Any thing that has online chess checkers etc should
 * have a chat", "No bots on those"): online games get the shared Arcade chat (arcade-chat.*.js, WBW_ARCADE_CHAT): a CHAT
 * button with an unread count. Same chat as chess and checkers. Never in a game against a bot.
 * ARCADEFX1 (Tom 2026-12-14 "All"): your tiles snap onto the board one by one, the other general's word flips in tile by tile,
 * "+points" floats off the word while the score counts up, a bingo gets a gold burst, and the result card slides up (gold
 * shimmer on a win). Reduce Motion turns all of it off; the Arcade EFFECTS switch (localStorage wbw_arcade_fx = '0') turns
 * off the burst and the shimmer. Board cells keep their tile element when nothing changed, so a re-render never cuts a motion.
 * ZOOMPIN1 (Tom 2026-12-14 "as you zoom, keep the letters in view"): a pinch inside the game zooms the board only, never the
 * page, so the rack and buttons stay on screen; the zoomed board window is sized from the space measured above the rack.
 * ARCADEYT1 (Tom 2026-12-14 "my game with Bobthefish should be the top thing in the words with generals section not the
 * bottom"): online games that wait on you (your turn, or a challenge to answer) sit at the very top of the lobby under
 * YOUR TURN; the rest stay in YOUR GAMES at the bottom.
 */
(function (global) {
  'use strict';
  var W = global.WBW_WORDS;
  if (!W) return; // Network failures leave the cabinet retryable.
  var CFG = global.WBW_WORDS_CFG || {};
  var LS_KEY = 'wbw_words_v1', FLAG_KEY = 'wbw_words_challenge';
  var N = W.SIZE;
  var STR = {
    title: 'WORDS WITH GENERALS',                                   /* Tom's name */
    arcade: 'BACK TO ARCADE',                                               /* PROPOSED */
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
    /* WORDSONLINE1: PLAY A GENERAL (wording follows the chess and checkers menus) */
    onH: 'PLAY A GENERAL',                                          /* PROPOSED */
    onSub: 'Take turns at your own pace, like a war. Your tiles stay hidden from the other general.', /* PROPOSED */
    findBtn: 'FIND AN OPPONENT', findD: 'Play any general who is looking.', /* PROPOSED */
    seekingB: 'LOOKING FOR A GENERAL', seekingS: 'Your game shows here when one joins.', /* PROPOSED */
    soldierBtn: 'CHALLENGE A FELLOW SOLDIER', soldierD: 'Pick one of your fellow soldiers.', /* PROPOSED */
    pickBtn: 'CHALLENGE',                                           /* PROPOSED */
    noSoldiers: 'No fellow soldiers yet. Add them in Online Mode.', /* PROPOSED */
    finding: 'Looking for an opponent…', matched: 'Opponent found.', /* PROPOSED */
    wait: 'Loading.',                                               /* PROPOSED */
    gamesH: 'YOUR GAMES', ytH: 'YOUR TURN',                                           /* PROPOSED */
    st: { yours: 'YOUR TURN', theirs: 'THEIR TURN', invited: 'WANTS TO PLAY', sent: 'CHALLENGE SENT', over: 'FINISHED' }, /* PROPOSED */
    youWon: 'YOU WON', youLost: 'YOU LOST', drawn: 'DRAW',          /* PROPOSED */
    netErr: 'Could not do that. Check your connection and try again.', /* PROPOSED */
    errs: { ab_not_soldier: 'You can only challenge your FELLOW SOLDIERS.', ab_rate: 'Too many new games today. Try again tomorrow.', /* PROPOSED */
      ab_cap: 'You have too many games open. Finish one first.', ab_cap_them: 'They have too many games open right now.',
      ab_over: 'This game is over.', ab_not_found: 'That game is gone.' },
    vs: 'vs',                                                       /* PROPOSED */
  };

  /* ---------------- storage ---------------- */
  function lsGet() { try { var v = global.localStorage.getItem(LS_KEY); return v ? JSON.parse(v) : {}; } catch (e) { return {}; } }
  function lsSet(o) { try { global.localStorage.setItem(LS_KEY, JSON.stringify(o)); } catch (e) { } }
  function flagOn() { try { return global.WBW_WORDS_CHALLENGE === true || global.localStorage.getItem(FLAG_KEY) === '1'; } catch (e) { return false; } }

  /* ---------------- network (WORDSONLINE1) ----------------
     Lists, challenges, matching, accept and resign are the arcade_* RPCs chess uses; the game view and every move go
     through the Edge Function arcade-words. A test stub can stand in as window.WBW_WORDS_NET. */
  function sbNet() {
    function sb() { try { var s = global.WBW_SB; return s && s.rpc && s.session && s.session() ? s : null; } catch (e) { return null; } }
    function rpc(n, a) { var s = sb(); if (!s) return Promise.reject(new Error('signed out')); try { return Promise.resolve(s.rpc(n, a || {})); } catch (e) { return Promise.reject(e); } }
    function edge(body, retried) {
      var s = sb(); if (!s) return Promise.reject(new Error('signed out'));
      var tok = null; try { tok = s.session().access_token; } catch (e) { }
      if (!tok) return Promise.reject(new Error('signed out'));
      return fetch(s.url + '/functions/v1/arcade-words', { method: 'POST', body: JSON.stringify(body),
          headers: { apikey: s.anonKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' } })
        .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } return { r: r, j: j }; }); })
        .then(function (x) {
          if (x.r.status === 401 && !retried && s.refresh) return Promise.resolve(s.refresh()).then(function (ok) { if (ok && ok.ok) return edge(body, true); throw new Error('signed out'); });
          if (!x.r.ok) { var e = new Error((x.j && x.j.message) || ('HTTP ' + x.r.status)); e.status = x.r.status; throw e; }
          return x.j;
        });
    }
    function view(id) { return edge({ op: 'view', p_game: id }); }
    return {
      available: function () { return !!sb(); },
      list: function () {
        return rpc('arcade_list', {}).then(function (d) {
          d = d && typeof d === 'object' ? d : {};
          return { pairs: Array.isArray(d.team_games) ? d.team_games : [], games: (Array.isArray(d.games) ? d.games : []).filter(function (g) { return g && g.kind === 'words' && typeof g.id === 'string'; }),
            seeking: Array.isArray(d.seeking) ? d.seeking.indexOf('words') >= 0 : false };
        });
      },
      view: view,
      soldiers: function () { return rpc('fs_list', {}).then(function (d) { return (d && Array.isArray(d.soldiers) ? d.soldiers : []).filter(function (x) { return x && typeof x.id === 'string'; }); }); },
      challenge: function(who,rules){return rpc('words_invite',{p_opponent:who,p_rules:rules})},
      quiz:function(id,ply,word,choice){return rpc('words_question',{p_game:id,p_ply:ply,p_word:word,p_choice:choice})},
      seek: function () { return rpc('arcade_seek', { p_kind: 'words' }); },
      seekCancel: function () { return rpc('arcade_seek_cancel', { p_kind: 'words' }); },
      respond: function (id, yes) { return rpc('arcade_respond', { p_game: id, p_accept: !!yes }).then(function () { return yes ? view(id) : null; }); },
      move: function (id, moveNo, act) { return edge({ op: 'move', p_game: id, p_ply: moveNo, p_move: act }); },
      resign: function (id) { return rpc('arcade_resign', { p_game: id }).then(function () { return view(id); }); },
      chatList: function (id, after) { return rpc('arcade_chat_list', { p_game: id, p_after: after || 0 }); },   /* CHAT1 */
      chatSend: function (id, body) { return rpc('arcade_chat_send', { p_game: id, p_body: body }); }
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
      online: true, wordRules:v.word_rules??p.word_rules, team:v.team||null, reason:v.result?.reason, id: v.id, mySeat: v.my_seat, status: v.status, board: board, scores: p.scores || [0, 0], turn: v.to_move,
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
    '.wgw-game{touch-action:pan-x pan-y}',   /* ZOOMPIN1: no page pinch inside the game */
    '.wgw-boardwrap{flex:0 0 auto;margin:2px auto 0;overflow:hidden;touch-action:pan-x pan-y;position:relative;max-width:100%}',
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
    '.wgw-tile.pend{background:linear-gradient(160deg,#ffe9a8,#e8be5a);box-shadow:0 0 0 1px #efc46f,inset 0 -2px #ac7738}',
    '.wgw-tile.last{box-shadow:inset 0 -3px #b47139}',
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
    /* WORDSONLINE1 */
    '.wgw-on .wgw-card{margin-bottom:8px}.wgw-card[aria-expanded="true"]{margin-bottom:4px}.wgw-card .t.hot{color:var(--gold-hi,#f0c75e)}',
    '.wgw-pick{display:flex;flex-direction:column;gap:6px;margin:0 0 10px;padding:8px;border:1px solid var(--bronze-dk,#5d4a1e);border-radius:8px;background:#0d1122}',
    '.wgw-row{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px}',
    '.wgw-pick .wgw-row .wgw-hbtn{min-height:44px;min-width:44px}',
    '.wgw-who{display:flex;flex-direction:column;min-width:0}.wgw-who b{color:var(--parchment,#e9dcba);font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wgw-who span{font-size:12.5px;color:var(--cream-dim,#b3a888)}',
    '.wgw-note.wgw-bad{color:#e88a7a;font-style:normal}',
    '.wgw-form input{flex:1 1 auto;min-width:0;min-height:44px;border-radius:8px;border:2px solid var(--bronze,#8a6d2f);background:#0d1122;color:var(--cream,#efe6cc);font-size:16px;padding:0 10px;font-family:inherit;user-select:text;-webkit-user-select:text}',
    '.wgw-form .wgw-btn{flex:0 0 auto;padding:0 16px}',
    '.wgw-drag{position:fixed;z-index:2147483000;pointer-events:none;width:46px;height:50px;margin:-25px 0 0 -23px;border-radius:5px;display:flex;align-items:center;justify-content:center;',
    'font-family:var(--font-head,"Cinzel",serif);font-weight:700;font-size:24px;background:linear-gradient(160deg,#ffe9a8,#e8be5a);color:#2a1d0c;box-shadow:0 8px 14px rgba(0,0,0,.6)}',
    '@media (max-width:380px){.wgw-ctl .wgw-btn{font-size:11.5px;letter-spacing:.2px}}',
    '@media (min-width:700px){.wgw-rt{width:50px;height:54px;font-size:26px}.wgw-rslot{width:50px;height:54px}}',
    /* WORDSINVITESTYLE1 */
    ".wgw-lobby>.wgw-sub>.wgw-hbtn{min-height:44px;min-width:44px}",
    ".wgw-lobby [data-wg^=\"ch-\"]:has(>.wgw-mrow>.wgw-hbtn:nth-of-type(2)){display:grid;gap:7px;background:linear-gradient(180deg,var(--wood2,#32220f),var(--wood,#24180a));border:1px solid var(--bronze-dk,#5d4a1e);border-radius:8px 10px 9px 10px;padding:10px 12px;cursor:default}",
    ".wgw-lobby [data-wg^=\"ch-\"]:has(>.wgw-mrow>.wgw-hbtn:nth-of-type(2))>span:first-child{min-width:0}",
    ".wgw-lobby [data-wg^=\"ch-\"]:has(>.wgw-mrow>.wgw-hbtn:nth-of-type(2)) .n{font-size:14px;letter-spacing:.065em;line-height:1.25;overflow-wrap:anywhere}",
    ".wgw-lobby [data-wg^=\"ch-\"]>.wgw-mrow:has(>.wgw-hbtn:nth-of-type(2)){justify-content:flex-start;gap:7px}",
    ".wgw-lobby [data-wg^=\"ch-\"]>.wgw-mrow:has(>.wgw-hbtn:nth-of-type(2))>.wgw-hbtn{min-width:44px;min-height:44px;padding-inline:10px}",
    ".wgw-lobby [data-wg^=\"ch-\"]>.wgw-mrow:has(>.wgw-hbtn:nth-of-type(2))>.wgw-hbtn:first-child{border-color:var(--bronze-hi,#b38c3d);background:var(--wood2,#32220f)}",
    ".wgw-lobby [data-wg^=\"ch-\"]>.wgw-mrow:has(>.wgw-hbtn:nth-of-type(2))>.wgw-hbtn:focus-visible,.wgw-lobby>.wgw-sub>.wgw-hbtn:focus-visible{outline:2px solid var(--gold-hi,#f0c75e);outline-offset:1px}",
    /* ARCADEFX1 */
    '.wgw-board{position:relative}',
    '.wgw-mt.wgw-shine{position:relative;overflow:hidden;padding:0 6px}',
    '.wgw-mt.wgw-shine::after{content:"";position:absolute;top:0;bottom:0;left:0;width:40%;pointer-events:none;background:linear-gradient(100deg,rgba(240,199,94,0),rgba(255,236,170,.7),rgba(240,199,94,0));animation:wgwShine .6s cubic-bezier(.2,.8,.2,1) .2s both}',
    '@keyframes wgwShine{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}'
  ].join('');

  /* ARCADEFX1: one curve for every board-game motion; off with Reduce Motion; gold flourishes off with the EFFECTS switch */
  var FX_EASE = 'cubic-bezier(.2,.8,.2,1)';
  function fxMotion() { var r = false; try { r = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { } return !r && !document.body.classList.contains('ti100-calm') && typeof document.body.animate === 'function'; }
  function fxFlair() { if (!fxMotion()) return false; try { return global.localStorage.getItem('wbw_arcade_fx') !== '0'; } catch (e) { return true; } }

  /* ---------------- the cabinet ---------------- */
  // The Arcade page moves between Home and the war drawer. Resolve its current
  // host on the tap, without holding a reference to an old mount or overlay.
  if(typeof document!=='undefined')document.addEventListener('click',function(e){
    const x=e.target.closest?.('.ah-arc-head > button[aria-label="Close"],#drawer-close')
    if(!x||e.defaultPrevented)return
    const scope=x.id==='drawer-close'
      ?x.closest('#drawer.open')?.querySelector('#page-arcade:not(.hidden)')
      :x.closest('.ah-ov')
    const host=scope?.querySelector('#arcade-mount,.ah-host')
    const words=host?.__wgw
    if(!words||words.el.hidden||!host.contains(words.el))return
    if(words.backFromBoard?.()){
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  },true)
  function open(host, arcadeRoot, opts) {
    opts = opts || {};
    if (host.__wgw) { host.__wgw.show(opts.inviteId); return host.__wgw; }
    var root = el('div', 'wgw-root'); root.setAttribute('data-fix', 'FIX100_ARCADE_WORDS'); root.tabIndex = 0;
    var style = el('style'); style.textContent = CSS+".rare-settings,.rare-panel{background:#111e33;border:1px solid #a68647;border-radius:11px;padding:14px;text-align:left;color:#f8eacc}\n.rare-caption{font:700 12px var(--font-head,serif);text-transform:uppercase;letter-spacing:1.5px;color:#f4c76b}\n.rare-caption span{float:right;font-size:16px}\n.rare-row:not([hidden]){display:flex;align-items:center;justify-content:space-between;min-height:45px;gap:8px;font-size:17px}\n.rare-row input{appearance:none;flex:none;width:42px;height:24px;border-radius:15px;background:radial-gradient(circle at 11px 50%,#e0dace 7px,transparent 8px),#283344;border:1px solid #646d7a;cursor:pointer}\n.rare-row input:checked{background:radial-gradient(circle at 29px 50%,#f4ce7c 7px,transparent 8px),#165343;border-color:#73b5a2}\n.rare-info,.rare-panel small{display:block;font-size:15px;color:#c9c8bb;line-height:1.3;padding-bottom:8px}\n.rare-row+.rare-row,.rare-info+.rare-row{border-top:1px solid #ffffff20}\n.wgw-modal[data-k=rare]{overflow:auto;justify-content:safe center}\n.rare-panel{width:min(100%,365px);padding:20px;box-sizing:border-box}\n.rare-panel h3{font:700 32px var(--font-head,serif);margin:22px 0 0;text-align:center;letter-spacing:4px}\n.rare-panel p{text-align:center;margin:5px 0 18px;font-size:18px}\n.rare-answer{display:flex;gap:12px;align-items:center;width:100%;text-align:left;min-height:52px;border-radius:7px;background:#0a1424;color:#ffefd4;border:1px solid #54627a;font:inherit;font-size:17px;padding:9px 12px;margin:8px 0}\n.rare-answer span{color:#efc772;font:700 15px var(--font-head,serif)}\n.rare-panel small{text-align:center;margin-top:18px;padding:0}\n"; style.textContent+=".wgw-root:has(>.wg-menu),.wgw-root:has(>.wgw-game[style*=\"flex\"]){border:0;border-radius:0;background:radial-gradient(ellipse at 40% 0,#203454 0,transparent 56%),#0c1426}\n.wgw-root .wg-menu{position:relative}.wgw-root .wg-menu>.wg-back{display:grid;place-items:center;position:absolute;z-index:2;top:21px;left:clamp(2px,calc(10vw - 28px),15px);width:44px;height:44px;border:0;padding:0;background:none;box-shadow:none;cursor:pointer}.wg-menu>.wg-back .wg-mark svg{fill:currentColor;stroke:none}.wg-menu>.wg-back:active{opacity:.65}.wgw-root .wg-menu .wg-title .wg-tiles b{width:min(41px,calc((100vw - 148px)/5))}.wg-mark,.wg-mark svg{display:block;flex:none;width:24px;height:24px;color:#ffd78a}\n.wgw-root .wg-menu{padding:0 clamp(12px,4vw,21px) 18px;overscroll-behavior:contain}\n.wg-menu .wg-title{display:grid;justify-content:center;gap:10px;margin:0;padding:21px 0 18px;position:relative;isolation:isolate}\n.wg-title:before{content:\"\";position:absolute;inset:0 -10px;z-index:-1;opacity:.23;background:repeating-linear-gradient(90deg,#819bbf55 0 1px,transparent 1px 28px),repeating-linear-gradient(#819bbf55 0 1px,transparent 1px 28px);mask-image:radial-gradient(ellipse,#000,transparent 78%)}\n.wg-tiles,.wg-line{display:flex;align-items:center;gap:4px;justify-content:center}\n.wg-tiles b{position:relative;display:grid;place-items:center;background:linear-gradient(145deg,#fff5d4,#f4ca82);width:41px;height:43px;border-radius:5px;color:#2b2115;font:700 26px/1 Georgia;letter-spacing:0;box-shadow:0 3px #bd8844,0 6px 8px #01091688,inset 0 1px #fff9e8}\n.wg-tiles b:first-child{transform:rotate(-8deg) translateY(2px)}\n.wg-tiles b:last-child{transform:rotate(6deg) translateY(2px)}\n.wg-tiles small{position:absolute;bottom:2px;right:3px;font:700 9px/1 Georgia}\n.wg-line{font:700 17px var(--font-head);color:#ffdc94;gap:9px;letter-spacing:.06em}\n.wg-line:before,.wg-line:after{content:\"\";width:34px;height:1px;background:linear-gradient(90deg,transparent,#ffd384)}\n.wg-line:after{transform:rotate(180deg)}\n.wg-menu .wgw-card,.wgw-root .wg-menu [data-wg^=\"ch-\"]:has(>.wgw-mrow>.wgw-hbtn:nth-of-type(2)){background:#192944;color:#fff1d3;border:1px solid #425675;border-radius:12px;padding:11px 13px;min-height:54px;gap:9px;margin:0 0 8px}\n.wg-menu .wgw-card>span{min-width:0}\n.wg-menu .wgw-card .n{color:#fff2d6;font:700 17px/1.16 var(--font-body);letter-spacing:0;overflow-wrap:anywhere}\n.wg-menu .wgw-card .d,.wg-menu .wgw-note{color:#becee1;font:14px/1.25 var(--font-body);letter-spacing:0}\n.wg-menu .wgw-card .t{letter-spacing:0;color:#c3d4ed}\n.wgw-root .wg-menu .wgw-card.wg-waiting,.wg-menu .wgw-card.pri{background:linear-gradient(110deg,#293f61,#1c304e);border-color:#d0a75d}\n.wg-menu .wgw-card .t.hot{font-weight:bold;color:#ffdd8c}\n.wg-menu .wgw-mrow{align-items:center;flex-shrink:0;gap:5px}\n.wg-menu .wgw-hbtn,.wgw-root .wg-menu [data-wg^=\"ch-\"] .wgw-mrow button{min-height:44px;background:#263d5c;box-shadow:none;border:1px solid #5b7494;color:#f5e2b9;letter-spacing:0}\n.wgw-root .wg-menu [data-wg^=\"ch-\"] .wgw-mrow button:first-child{background:#f5cf80;color:#15213a;border-color:#f6d899}\n.wg-modes{border:1px solid #394e6e;background:linear-gradient(105deg,#192b47,#132139);border-radius:13px;overflow:hidden}\n.wgw-root .wg-menu .wg-modes .wgw-card{border:0;border-radius:0;background:none;justify-content:flex-start;gap:13px;padding:10px 14px;min-height:63px;margin:0}\n.wgw-root .wg-menu .wg-modes .wgw-card:not(:first-child){border-top:1px solid #354963}\n.wg-menu .wg-modes button.wgw-card:after,.wg-fold summary:after{content:\"\";margin-left:auto;flex:none;width:7px;height:7px;transform:rotate(45deg);border:solid #edc77d;border-width:1.5px 1.5px 0 0}\n.wg-menu .wg-modes button[aria-expanded=true]:after,.wg-fold[open] summary:after{transform:rotate(135deg)}\n.wg-menu .wg-modes .wgw-card:active,.wg-menu .wgw-card:active{filter:brightness(1.25)}\n.wg-menu .wg-modes .wgw-pick{background:#0d192c;border:0;padding:6px 10px}\n.wg-menu .wgw-pick .wgw-who{overflow-wrap:anywhere}\n.wg-menu .wg-modes .wgw-note{padding:4px 14px}\n.wg-menu .wgw-note.wgw-bad{color:#ffae9c}\n.wg-menu h3{font:700 15px/1.3 var(--font-head);letter-spacing:.045em;color:#ffda8d;margin:16px 0 9px}\n.wg-tiers{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}\n.wg-menu .wg-tiers button{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:9px 1px 11px;gap:4px;background:linear-gradient(#213554,#14243d);border-color:#456080}\n.wg-tiers button:first-child svg{color:#ebac86}\n.wg-tiers button:nth-child(2) svg{color:#c7e2ff}\n.wg-menu .wg-tiers .n{font:700 clamp(12px,3.6vw,15px) var(--font-head)}\n.wg-menu .wg-tiers .d{font-size:clamp(11px,3.15vw,14px);margin:0}\n.wg-fold{border-bottom:1px solid #354966}\n.wg-fold summary{cursor:pointer;display:flex;align-items:center;gap:10px;min-height:51px;padding:6px 8px 6px 2px;color:#fff0d4;font:700 16px var(--font-body);list-style:none}\n.wg-fold summary::-webkit-details-marker{display:none}\n.wg-fold summary small{margin-left:auto;color:#bdcfe8;font:14px var(--font-body);text-align:right}\n.wg-fold summary:has(small):after{margin-left:0}\n.wg-fold .rare-settings{border-color:#405676;margin-bottom:10px}\n.wg-fold .wgw-how{padding-left:18px;color:#d6dfed;font-size:15px}\n.wg-fold .wgw-legend{margin-bottom:16px}\n@media(max-width:359px){.wgw-root .wg-menu .wg-modes .wgw-card{gap:9px;padding-inline:9px}.wg-menu .wgw-card .d{font-size:12px}.wg-menu .wg-tiers .d{font-size:11px}}\n.wgw-root:has(.wgw-game[style*=\"flex\"]){background:linear-gradient(160deg,#182b46,#0d192e 57%,#101e35);border:none;border-radius:0}\n.wgw-game .wgw-hud{padding:6px 12px;gap:9px;border-color:#40516b;background:#0d1728}\n.wgw-game .wgw-hbtn,.wgw-root .wgw-modal .wgw-btn,.wgw-game .wgw-ctl button{background:linear-gradient(#283f60,#1c304d);border:1px solid #486184;border-radius:9px;color:#fff0d2;font:700 clamp(11px,3.25vw,14px) var(--font-head);letter-spacing:0;box-shadow:inset 0 1px #ffffff0a,0 2px 3px #02091670}\n.wgw-game .wgw-hud .wgw-hbtn{color:#ffd587;padding:0 7px;height:42px}\n.wgw-game .wgw-score{gap:7px}\n.wgw-game .wgw-side{flex:1;min-width:0;padding:4px;border-radius:8px;color:#fce8c5;letter-spacing:0}\n.wgw-side small,.wgw-game .wgw-bagc{font:700 11px/1.1 var(--font-head);color:#becee4;max-width:100%;text-overflow:ellipsis}\n.wgw-game .wgw-side b,.wgw-game .wgw-bagc b{color:#f6efdd;font:700 20px/1.1 Georgia;margin-top:2px}\n.wgw-game .wgw-side.on{background:#233953;border:1px solid #a58b5c}\n.wgw-game .wgw-side.on :is(b,small){color:#ffda8d}\n.wgw-game .wgw-bagc{width:44px;flex:none}\n.wgw-game .wgw-status{padding:7px 6px;font-size:15px;min-height:33px}\n.wgw-game .wgw-status:not(.bad){color:#ffe0a2}\n.wgw-game .wgw-boardwrap{border-radius:8px;box-shadow:0 4px 10px #02081360,0 0 0 1px #61738c}\n.wgw-game .wgw-board{border:2px solid #0b182c;border-radius:8px;background:#091528}\n.wgw-board .wgw-cell{border-radius:3px;background:#21344c}\n.wgw-board .wgw-cell .pl{color:#c2d9ef;letter-spacing:0;text-shadow:none}.wgw-board :is(.W2,.W3) .pl{color:#f4d3cc}\n.wgw-board .L2{background:#30475f}\n.wgw-board .L3{background:#385573}\n.wgw-board .W2{background:#4b4051}\n.wgw-board .W3{background:#614958}\n.wgw-board .ST{background:radial-gradient(#926832,#614627);box-shadow:inset 0 0 0 1px #d6aa68}\n.wgw-board .ST:after{background:#ffda81;width:78%;height:78%;clip-path:polygon(50% 0,61% 35%,98% 35%,68% 57%,80% 95%,50% 72%,20% 95%,32% 57%,2% 35%,39% 35%);transform:none;border:0}\n.wgw-board .ST:has(.wgw-tile):after{display:none}\n.wgw-game .wgw-tile:not(.pend),.wgw-game .wgw-rt{background:linear-gradient(145deg,#fff9e9,#f6d9a1);color:#191d2e;font-family:Georgia}\n.wgw-game .wgw-tile.blank{color:#8d4209}\n.wgw-game .wgw-tile.pend{background:linear-gradient(#ffe7ad,#efbe65)}\n.wgw-game .wgw-rt:not(.sel,.mark){box-shadow:inset 0 1px #fff9e7,inset 0 -3px #c7a269,0 3px 4px #050810}\n.wgw-game .wgw-rack{margin:0 8px;gap:5px;padding:9px 5px;background:#0a1425;border-radius:10px;border:1px solid #354c69}\n.wgw-game .wgw-rt,.wgw-game .wgw-rslot{min-width:0;max-width:56px;flex:1;height:clamp(42px,12.6vw,55px)}\n.wgw-game .wgw-rt .v{bottom:4px;right:3px}\n.wgw-game .wgw-ctl{padding:9px 9px 5px}\n.wgw-game .wgw-sub{gap:3px;padding:0 9px 3px}\n.wgw-game .wgw-link{color:#b9cde7;font:700 12px var(--font-head);min-height:44px;letter-spacing:0;text-decoration:none}\n.wgw-root .wgw-btn.pri:not(:disabled),.wgw-game .wgw-ctl button.pri:not(:disabled){background:linear-gradient(#ffe29a,#eaba64);border-color:#f6d38b;color:#122039}\n.wgw-game .wgw-ctl button:disabled{opacity:1;background:#192942;color:#899bb4;border-color:#2d4461;box-shadow:none}\n\n.wgw-game .wgw-preview{color:#e4ebf7;font-size:15px;align-items:center;min-height:32px}\n.wgw-game .wgw-boardwrap:not(.zoomed){margin-block:auto}\n@media(max-height:680px){\n.wgw-game .wgw-hud{padding:2px 7px}\n.wgw-game .wgw-status{padding:3px;font-size:13px;min-height:22px}\n.wgw-game .wgw-rack{min-height:49px;padding:4px}\n.wgw-game .wgw-rt,.wgw-game .wgw-rslot{height:40px;font-size:20px}\n.wgw-game .wgw-preview{min-height:23px;font-size:13px}\n.wgw-game .wgw-ctl{padding:6px 8px 1px}\n.wgw-game .wgw-ctl button,.wgw-game .wgw-link{min-height:40px}\n}\n.wgw-root .wgw-game .wg-key{display:flex;align-items:center;justify-content:center;gap:clamp(10px,4vw,22px);font-size:13px;color:#c7d5eb;overflow:hidden;container-type:size}\n.wg-key span{display:flex;align-items:center;gap:5px}\n.wg-key b{padding:5px 4px;border-radius:5px;color:white;font:700 11px/1 Georgia}\n.wg-key b.L2{background:#30475f}.wg-key b.L3{background:#385573}.wg-key b.W2{background:#4b4051}.wg-key b.W3{background:#614958}\n@container (max-height:35px){.wg-key span{display:none}}\n.wgw-game .wgw-status{display:grid;align-items:center}\n@media(min-height:730px){.wgw-game .wgw-status{min-height:clamp(40px,6.5vh,66px)}.wgw-game .wgw-hud{padding:12px}.wgw-game .wgw-side{padding:8px}.wgw-game .wgw-side small{font-size:13px}.wgw-game .wgw-rack{padding-block:13px}.wgw-game .wgw-ctl{padding-top:13px}.wgw-game .wgw-sub{padding-bottom:8px}}\n";root.appendChild(style);
    host.appendChild(root);

    var view = 'lobby', st = null, d = null, pend = [], order = [], sel = -1, swapMode = false, swapSel = {}, zoomed = false;
    var busy = false, msg = null, msgBad = false, pollT = null;
    var pollEpoch = 0;   /* WORDSPOLL1 (Dot 7760983283): a poll reply belongs to the open that issued it */
    var openEpoch = 0;   /* WORDSOPEN1 (Dot 7769840919): an explicit open reply belongs to the tap that issued it */
    var fxGame = null, fxLast = null, fxScores = null, fxLive = null, fxEnd = null, scoreEls = [null, null];   /* ARCADEFX1 */
    var store = lsGet();
    var lobby = el('div', 'wgw-lobby'), game = el('div', 'wgw-game'); game.style.cssText = 'display:flex;flex-direction:column;flex:1 1 auto;min-height:0';
    var modal = el('div', 'wgw-modal'); modal.hidden = true;
    /* a modal opened by a tap must not take that same tap's trailing click: buttons act only after a press that starts inside it */
    var modalArmed = false;
    modal.addEventListener('pointerdown', function () { modalArmed = true; }, true);
    modal.addEventListener('click', function (e) { if (!modalArmed && e.detail !== 0) { e.stopPropagation(); e.preventDefault(); } }, true);
    root.appendChild(lobby); root.appendChild(game); root.appendChild(modal);

    // An invitation owns the opening screen. Keep the local game in the
    // resume slot, even when this host previously displayed its board.
    var requestedInvite = null;
    function show(inviteId) {
      if(!inviteId)prepareOpening()
      else cancelOpening()
      if (inviteId) {
        if (activeQuiz) return;
        if (pend.length && !global.confirm('Leave the current word draft?')) return;
        requestedInvite = inviteId;
        onState = null; chList = null; chMsg = '';
        if (owner || view === 'pairs') leaveTeams();
        else {
          pollEpoch++; openEpoch++; stopPoll(); closeModal();
          st = null; rackFromStateEmpty(); busy = false; view = 'lobby';
        }
        lobby.scrollTop = 0;
      }
      const resume = root.hidden && view === 'game' && st?.online && !st.over;
      if (arcadeRoot) arcadeRoot.style.display = 'none';
      root.hidden = false;
      startWatchers();
      render();
      if (resume) {
        startPoll();
        pollVisible();
      }
      try { root.focus({ preventScroll: true }); } catch (e) { }
    }
    let boardExit=0
    function backFromBoard(){
      // The shared Arcade chat owns its first X, regardless of script order.
      if(view!=='game'||!st||chat?.isOpen())return false
      if(activeQuiz)return true
      if(!modal.hidden&&modal.dataset.k!=='over'){
        // Use each sheet's own back action, including unsaved-note protection.
        const cancel=modal.querySelector('.wg-paper header button,.wg-history .wgw-hbtn,.duo-chat .duo-head button,.wgw-mrow button')
        if(cancel)cancel.click()
        else closeModal()
        return true
      }
      if(pend.length&&!busy&&!global.confirm('Leave the current word draft?'))return true
      boardExit++
      endDrag()
      cancelOpening()
      requestedInvite=null
      onState=null
      chMsg=''
      // The same cleanup stops the team watcher, invalidates pending reads,
      // clears the board and reloads the Words menu without auto-entry.
      leaveTeams()
      lobby.scrollTop=0
      root.focus({preventScroll:true})
      return true
    }
    function hide() {
      cancelOpening();listSerial++
      if(currentNote||modal.dataset.k==='plays')closeModal()
      if (activeQuiz) return;
      endDrag(); requestedInvite=null;
      if (owner || view==='pairs') leaveTeams();
      pollEpoch++; openEpoch++; stopPoll();
      clearInterval(listTimer); clearInterval(botTimer);
      listTimer = botTimer = null;
      root.hidden = true;
      if (arcadeRoot) arcadeRoot.style.display = '';
      if (opts.onClose) opts.onClose();
      // Alerts can discard the entire mount, unlike the persistent Arcade cabinet.
      queueMicrotask(() => {
        if (!root.isConnected && root.hidden && chat) {
          chat.destroy();
          chat = null;
        }
      });
    }
    function save() { if (st && !st.online) { store.game = st; } lsSet(store); }
    function seatName(s) { if (!st) return ''; if(st.team)return st.players[s].name; if (st.online) return s === st.mySeat ? STR.you : st.players[s].name; return st.players[s].kind === 'bot' ? st.players[s].tier : STR.you; }
    function mySeat() { return st ? (st.online ? st.mySeat : 0) : 0; }
    function isMyTurn() { return st && !st.over && st.turn === mySeat() && (!st.team||st.team.seat===st.team.turn&&!watching) && (!st.online || st.status === 'active'); }

    /* rack model: order = [{ id, L }] (the tiles not on the board) */
    function rackFromState() {
      endDrag();
      var rack = (st.racks && st.racks[mySeat()]) || [];
      order = rack.map(function (L, i) { return { id: i, L: L }; });
      pend = []; sel = -1; swapMode = false; swapSel = {};
    }
    function boardForAnalyze() { return st.board; }
// A dictionary miss is the only rejected action that spends a turn. Apply
// the existing pass to the original state so the bag and racks are unchanged
// and normal scoreless-game settlement runs exactly once.
function judgeWord(W, state, action, dict, oneGuess) {
  const result = W.apply(state, action, dict)
  if (!oneGuess || result.ok || action.type !== 'play' || !/^word:[A-Z]+$/.test(result.err)) return result
  const skipped = W.apply(state, {type:'pass', seat:action.seat}, dict)
  if (skipped.ok) skipped.state.last.miss = true
  return skipped
}

    function matchBits(p){
      return (p?.oneGuess?8:0) | (p?.enabled?1+(p.timer?2:0)+(p.leave?4:0):0)
    }
    function wordBits(){
      if(!st.online)return matchBits(st.rare)
      return st.team?st.team.rules:st.wordRules??chList?.find(g=>g.id===st.id)?.word_rules??(lookupId===st.id?fetchedRules:null)
    }
    function oneGuess(){return !!(wordBits()&8)}
    function preview(submitting=false) {
      if (!pend.length || !d) return null;
      return W.analyze(boardForAnalyze(), pend.map(function (p) { return { r: p.r, c: p.c, l: p.l, blank: p.blank }; }), oneGuess()&&!submitting?null:d);
    }

    /* ---------- lobby ---------- */
    const bank={"GAE":[0,1,2,3],"XI":[4,5,6,7],"XU":[8,9,10,11],"AA":[12,13,14,15],"AE":[16,17,18,19],"JO":[20,21,22,23],"QAT":[24,25,26,27],"ZAX":[28,29,30,31],"ADZ":[32,33,34,35],"OBI":[36,37,38,39],"QOPH":[40,41,42,43],"OAST":[44,45,46,47],"WADI":[48,49,50,51],"TARN":[52,53,54,55],"TOR":[56,57,58,59],"JUNCO":[60,61,62,63],"IBEX":[25,64,65,66],"AUK":[67,68,69,70],"ERNE":[71,72,73,74],"EWER":[75,76,77,78],"ADIT":[79,80,81,82],"VELDT":[83,84,85,86],"AG":[87,88,89,90],"AR":[91,92,93,89],"AY":[94,92,95,96],"BA":[97,98,88,99],"EF":[93,100,101,102],"ES":[103,102,104,105],"ET":[106,101,99,102],"KA":[107,99,92,102],"LI":[101,92,90,108],"MU":[89,108,87,109],"NU":[102,92,104,110],"OD":[111,90,112,113],"OE":[88,111,109,87],"OS":[104,88,114,95],"SI":[115,102,105,95],"TI":[99,109,103,113],"UT":[113,98,93,90],"WO":[116,106,117,109],"EDH":[118,99,92,94],"EMF":[119,114,112,94],"GOX":[114,92,88,91],"IFF":[109,95,92,91],"KAF":[105,94,110,87],"KHI":[110,91,113,106],"KUE":[96,88,109,108],"WYN":[117,105,114,87],"YOD":[120,100,92,109],"AFF":[121,122,123,124],"AMI":[125,126,127,128],"COZ":[129,130,127,121],"EME":[130,122,128,123],"FER":[131,127,130,132],"FET":[132,130,133,134],"FOU":[135,130,124,122],"GEY":[126,123,130,122],"NAE":[128,130,127,126],"SAE":[136,124,121,134],"SEL":[133,130,134,135],"TAE":[134,136,124,129],"WUD":[122,128,127,121],"YOM":[127,121,134,123],"AAL":[137,138,139,140],"AGA":[141,142,143,138],"BAL":[144,145,146,147],"ECU":[138,148,147,149],"FIL":[147,137,145,143],"ICH":[150,140,151,152],"JEU":[153,154,143,155],"KAB":[145,146,154,138],"KAE":[151,138,145,137],"KEF":[156,148,157,143],"KIR":[149,143,137,138],"KOA":[155,141,158,138],"MIG":[152,151,143,142],"MOC":[159,140,149,139],"MOR":[158,141,140,146],"OSE":[143,139,145,138],"RIN":[139,156,137,138],"SEI":[142,138,155,153],"SKA":[146,149,156,143],"SUQ":[148,143,147,145],"TUI":[140,139,137,141],"CWM":[160,161,162,163],"ULU":[164,165,166,163],"TINE":[163,167,164,162],"AERIE":[168,160,169,170],"GHYLL":[166,167,162,171],"MUREX":[170,171,162,169],"OXTER":[161,160,162,171],"PELF":[169,163,161,166],"FANE":[167,163,166,165],"CAIRN":[171,161,162,165],"KERN":[165,169,162,168],"LOESS":[162,168,161,171],"DOWSE":[172,173,174,175],"DUP":[176,173,172,174],"GIE":[175,172,177,176],"JEE":[177,176,175,173],"KEP":[174,175,177,173],"RIF":[173,176,177,174],"FIE":[178,179,180,181],"GOR":[181,179,178,180],"HUP":[180,179,181,178],"HIC":[179,181,180,178],"OUD":[182,183,184,185],"REBEC":[186,187,188,183],"ZITHER":[189,186,188,190],"TABLA":[188,191,189,183],"SITAR":[192,191,193,189],"GAMBA":[194,184,192,188],"BODHRAN":[193,188,185,183],"GUIRO":[184,195,183,186],"ARCO":[196,193,188,195],"LARGO":[187,189,184,195],"CODA":[190,191,183,186],"TUTTI":[191,183,185,193],"OSTINATO":[183,187,196,184],"FUGUE":[195,196,185,190],"KEEL":[197,198,199,200],"LUFF":[201,198,197,202],"YAWL":[203,202,204,200],"PROW":[205,200,206,201],"HALYARD":[207,199,200,205],"GUNWALE":[202,208,200,206],"BILGE":[208,200,201,209],"BOLLARD":[204,199,197,200],"CAPSTAN":[209,202,205,207],"KETCH":[210,207,197,198],"JETTY":[200,202,205,206],"SLOOP":[206,202,208,197],"FJORD":[211,212,213,214],"KARST":[215,216,217,213],"SCREE":[218,219,220,212],"ESKER":[221,215,222,223],"MORAINE":[212,215,221,224],"ATOLL":[213,217,224,223],"KNOLL":[225,219,215,224],"BUTTE":[220,225,221,222],"FEN":[222,212,214,216],"ISTHMUS":[223,225,213,222],"ARROYO":[224,211,223,221],"DRUMLIN":[219,220,212,224],"CALDERA":[216,220,219,218],"RILL":[214,217,225,213],"FIRTH":[217,222,220,215],"KUDU":[226,227,228,229],"ORIBI":[230,228,231,232],"OKAPI":[233,234,235,236],"OCELOT":[235,237,238,233],"COATI":[239,240,234,238],"PACA":[232,233,226,238],"NENE":[240,228,238,227],"KAKAPO":[237,233,227,228],"KEA":[241,229,240,234],"EFT":[236,226,242,235],"ORCA":[228,241,234,230],"EIDER":[242,239,226,231],"TENCH":[227,239,236,235],"SKUA":[243,241,240,232],"IBIS":[244,243,229,233],"AUKLET":[231,242,232,239],"MOA":[234,238,240,232],"DUGONG":[238,240,234,233],"TAPIR":[229,235,234,242],"BURIN":[245,246,247,248],"RASP":[249,250,246,251],"AUGER":[251,252,253,254],"MATTOCK":[254,251,245,250],"SIEVE":[250,248,255,254],"QUERN":[256,257,248,247],"WATTLE":[252,246,251,249],"CLEAT":[255,258,254,252],"YOKE":[246,251,255,250],"PITON":[253,250,249,258],"GIMLET":[257,249,255,248],"CALIPER":[248,245,256,254],"BODKIN":[258,253,252,248],"TROWEL":[247,246,253,248],"NAVE":[259,260,261,262],"APSE":[261,263,262,264],"LINTEL":[265,264,266,261],"PLINTH":[267,268,259,260],"OGEE":[269,267,264,268],"DADO":[270,268,260,263],"FINIAL":[266,271,267,260],"SOFFIT":[264,259,269,260],"MERLON":[262,263,261,267],"MULLION":[268,259,271,269],"OCULUS":[260,263,264,271],"GABLE":[271,266,270,269],"BATTEN":[263,262,269,266],"AZURE":[272,273,274,275],"TAWNY":[276,277,278,279],"RUDDY":[280,281,276,282],"LURID":[283,279,272,276],"VIRID":[275,284,285,280],"DUN":[286,287,288,277],"SERE":[284,289,290,291],"FETID":[292,284,290,293],"ACRID":[294,295,273,272],"TEPID":[290,296,297,298],"TORPID":[295,285,280,296],"LITHE":[289,290,276,273],"TACIT":[273,293,286,278],"TERSE":[277,296,284,272],"PLACID":[279,278,298,286],"BRASH":[281,291,272,276],"ARCANE":[287,286,283,276],"WILY":[297,287,281,293],"DEFT":[274,297,296,284],"TRITE":[291,283,277,275],"OBTUSE":[293,291,290,285],"LUCID":[298,272,273,279],"ZANY":[296,284,279,281],"PITHY":[288,284,296,278],"ALOOF":[282,283,278,297],"ABATE":[299,300,301,302],"ABJURE":[303,304,301,305],"BALK":[306,303,307,305],"BIDE":[308,309,310,307],"CULL":[311,308,312,304],"DAUB":[313,308,307,314],"DOTE":[305,315,310,308],"ELIDE":[316,304,317,312],"FEIGN":[312,299,318,303],"GAINSAY":[319,317,300,320],"HEW":[307,310,321,306],"JIBE":[300,306,322,313],"KNELL":[315,300,305,304],"LAVE":[302,303,307,315],"MIRE":[318,301,323,300],"OGLE":[324,320,312,305],"PARE":[320,301,306,302],"QUELL":[321,300,324,317],"SATE":[304,299,305,308],"TARRY":[325,321,300,310],"USURP":[314,315,312,313],"VEX":[322,325,319,307],"WANE":[310,303,307,323],"YAW":[323,300,307,299],"EFFACE":[309,322,318,303],"REND":[301,311,302,300],"GLEAN":[317,299,320,305],"OHM":[326,327,328,329],"ERG":[330,328,327,331],"JOULE":[331,332,333,327],"LUMEN":[329,334,328,327],"LUX":[335,333,329,326],"MHO":[336,332,328,337],"HERTZ":[338,332,326,331],"TORR":[337,326,327,332],"RADIAN":[339,340,327,332],"PICA":[328,341,333,330],"DRAM":[327,326,330,336],"FURLONG":[332,341,326,334],"ELL":[340,330,334,326],"ANGSTROM":[333,327,329,338],"BO":[342,343,344,345],"MO":[345,346,347,344],"OY":[343,345,348,342],"NA":[349,343,347,350],"OPE":[346,342,349,345],"YON":[348,347,349,345],"WIS":[347,350,343,345],"YAR":[350,344,349,347],"AWA":[344,342,343,346],"AFT":[351,342,346,349],"WOLD":[352,353,354,355],"DACE":[356,357,358,359],"BRUME":[354,360,356,358],"EYRIE":[359,358,354,355],"GLOAM":[360,354,358,357],"VOE":[353,359,360,354],"DOR":[361,358,353,359],"LAC":[355,353,360,356],"KOP":[357,356,352,358],"ALP":[358,357,359,352],"EPEE":[362,363,364,365],"HAFT":[366,362,367,363],"BORT":[368,363,366,365],"ECRU":[363,366,364,369],"DAK":[370,367,366,371],"LAT":[365,369,367,362],"MOL":[371,363,367,369],"UKE":[364,363,366,369],"HOB":[367,370,362,368],"NOG":[369,366,365,362],"ZED":[372,373,374,375],"PEH":[376,377,374,378],"CEE":[374,103,377,373],"ETA":[373,375,103,377],"FIZ":[377,375,103,373],"JOW":[378,377,379,103],"ESS":[103,374,379,378],"SYN":[379,374,376,377],"PYE":[375,374,379,372],"VEE":[380,379,373,376],"QUAGGA":[381,382,383,384],"QUAHOG":[385,381,383,386],"QUOKKA":[386,387,381,384],"ZEBU":[388,382,389,383],"ADDAX":[387,390,385,388],"HYRAX":[382,390,383,389],"JERBOA":[383,390,382,385],"JACANA":[389,387,383,385],"JABIRU":[390,388,384,383],"ZANDER":[384,383,381,385],"KUDZU":[391,392,393,394],"FURZE":[395,391,392,394],"IXIA":[396,391,397,398],"JARRAH":[397,393,392,399],"LOQUAT":[394,392,393,396],"JICAMA":[392,399,393,397],"JOJOBA":[398,394,392,399],"ZINNIA":[399,391,397,396],"JUJUBE":[393,394,397,398],"XYLEM":[400,401,402,403],"AXIL":[402,404,405,403],"CALYX":[405,404,403,400],"AUXIN":[403,404,406,402],"SPADIX":[401,405,404,407],"EXINE":[407,406,401,400],"CAUDEX":[404,406,407,401],"ZEATIN":[406,402,405,401],"CIRQUE":[408,409,410,411],"QANAT":[412,413,414,409],"QUAG":[415,408,411,414],"FRAZIL":[413,416,417,408],"PODZOL":[411,408,410,413],"OXBOW":[416,410,413,414],"EXURB":[417,411,415,410],"KOPJE":[414,413,409,412],"FJELD":[410,409,411,415],"ZEPHYR":[409,416,408,415],"BISQUE":[418,419,420,421],"PULQUE":[422,423,421,424],"ADZUKI":[425,421,426,424],"BLINTZ":[427,426,424,418],"ORZO":[426,422,427,421],"ROUX":[421,427,419,424],"MEZE":[424,423,427,425],"OUZO":[423,420,419,425],"JULEP":[419,425,421,426],"JOWAR":[420,421,427,423],"DONJON":[428,429,430,431],"QUOIN":[432,433,434,435],"JAMB":[429,436,431,432],"JOIST":[430,432,437,434],"SHOJI":[437,429,430,428],"FRIEZE":[433,431,430,429],"EXEDRA":[431,432,434,436],"PIAZZA":[434,428,437,430],"ZAREBA":[436,437,432,430],"JACAL":[435,432,434,436],"QUAICH":[438,439,440,441],"QUIPU":[440,442,443,439],"QUIRT":[444,443,441,445],"ZARF":[442,445,446,443],"TAZZA":[445,439,443,440],"JEZAIL":[439,445,440,443],"XYSTER":[443,442,441,445],"JORUM":[441,442,440,446],"KYLIX":[446,440,438,444],"QIVIUT":[447,448,449,450],"BAIZE":[451,449,452,453],"CHINTZ":[449,447,453,454],"REBOZO":[453,448,454,452],"JABOT":[450,454,455,448],"JERKIN":[448,453,450,451],"CASQUE":[455,449,450,447],"VIZARD":[452,449,454,450],"QUIFF":[454,453,450,448],"CALQUE":[456,457,458,459],"LEXEME":[460,461,458,462],"INFIX":[463,461,456,459],"ZEUGMA":[462,458,461,463],"CODEX":[458,462,461,457],"URTEXT":[459,460,463,457],"KANJI":[464,459,457,458],"HAMZA":[457,462,459,463],"QUARTO":[461,459,462,458],"VIZIER":[465,466,467,468],"HAFIZ":[467,469,470,471],"JARL":[472,466,473,468],"JUDOKA":[473,472,468,469],"PATZER":[474,467,469,472],"AUSPEX":[466,467,473,472],"CHAZAN":[469,472,465,474],"JAWAN":[471,469,473,474],"EVZONE":[470,474,465,469],"ROZZER":[468,471,466,470],"ALEXIA":[475,476,477,478],"ATAXIA":[478,479,477,476],"ANOXIA":[480,481,482,483],"QUINSY":[484,476,482,483],"CORYZA":[482,476,475,477],"HALLUX":[477,482,483,481],"POLLEX":[479,481,482,475],"AXILLA":[483,481,478,479],"COCCYX":[476,481,478,477],"BEZOAR":[481,478,477,483],"QUASAR":[485,486,487,488],"SYZYGY":[489,485,487,490],"AXION":[490,488,489,491],"QUARK":[491,487,485,490],"XENON":[486,488,491,490],"REDOX":[487,486,489,492],"ZENITH":[492,487,490,491],"EJECTA":[493,487,489,488],"AZOTE":[488,489,492,493],"XERIC":[494,495,496,497],"XYLOID":[496,495,494,498],"AXENIC":[499,494,500,497],"PROLIX":[497,498,501,496],"JEJUNE":[498,494,502,503],"JOCOSE":[503,494,498,501],"JURAL":[495,497,503,499],"ERSATZ":[502,501,495,498],"ZAFTIG":[501,500,496,498],"EXTANT":[500,501,494,495],"ADJURE":[504,505,506,507],"COZEN":[508,505,509,504],"EXTOL":[509,510,511,506],"EXHUME":[512,508,506,511],"LUXATE":[506,511,505,509],"BRAZE":[511,505,509,513],"DIZEN":[513,511,505,504],"QUAFF":[505,510,513,512],"KIBITZ":[507,504,506,510],"JINK":[510,505,512,504],"QINDAR":[514,515,516,517],"GROSZ":[518,519,514,515],"JIAO":[516,517,520,515],"BAIZA":[519,515,516,514],"BEZANT":[515,518,521,514],"KWANZA":[521,520,519,518],"JETON":[520,521,514,517],"EXACTA":[517,516,515,518],"CLAQUE":[522,523,524,525],"MASQUE":[526,525,522,527],"JETE":[524,528,529,526],"LUTZ":[523,524,529,528],"QUAVER":[528,522,525,526],"ZILL":[530,526,524,522],"KLAXON":[525,527,523,522],"SYRINX":[527,522,525,524],"ZAZEN":[529,523,524,522],"AIT":[531,532,533,534],"CAY":[532,535,536,531],"RIA":[534,537,535,538],"LEY":[537,536,539,535],"VUG":[538,533,535,539],"AWN":[533,540,535,534],"KEX":[535,534,532,540],"BUR":[539,538,531,540],"PED":[540,534,539,532],"EBB":[536,532,538,537],"ANI":[541,542,71,543],"ASP":[543,544,541,545],"ERN":[71,541,544,546],"GAM":[544,541,547,542],"GAR":[546,544,71,543],"GED":[545,541,542,548],"KOB":[549,71,547,543],"GID":[547,546,541,544],"NEB":[542,549,547,545],"NIT":[548,549,546,545],"BAP":[550,551,552,553],"CEP":[554,555,550,556],"DAL":[551,557,550,554],"GHI":[556,558,552,555],"LOX":[557,550,554,559],"OCA":[553,551,552,550],"ORT":[552,551,554,559],"POI":[555,558,551,552],"UDO":[559,553,551,556],"URD":[558,553,552,557],"ABA":[560,561,562,563],"ALB":[564,565,566,567],"GUL":[561,564,568,562],"LEI":[563,565,561,569],"RYA":[567,569,561,564],"TAJ":[569,560,566,561],"TAM":[565,567,568,566],"FOB":[568,560,563,566],"PYX":[566,568,561,567],"TUN":[562,565,563,566],"ATT":[570,571,572,573],"AVO":[572,574,575,576],"HAO":[575,576,573,577],"LEK":[577,578,575,574],"LEU":[574,575,576,573],"LEV":[571,570,574,579],"PUL":[573,572,575,571],"PYA":[578,575,577,572],"SOU":[576,572,574,575],"VIG":[579,573,571,575],"EM":[580,581,582,583],"EN":[582,584,585,586],"ETH":[583,587,588,580],"MEM":[586,583,581,584],"PE":[588,583,589,582],"RHO":[587,580,582,583],"TAU":[581,583,588,580],"TAV":[589,587,580,581],"VAV":[584,587,580,583],"WYE":[585,588,589,586],"DAH":[590,591,592,593],"DIT":[593,594,595,596],"FA":[596,597,594,590],"FEH":[591,596,592,594],"NOH":[597,594,593,595],"OM":[595,591,598,596],"PIU":[598,596,599,593],"TA":[594,598,597,592],"UTA":[592,599,594,593],"VOX":[599,596,595,591],"AMU":[600,601,602,603],"AZO":[604,605,606,601],"DEX":[605,602,601,607],"DOL":[606,605,602,603],"HIN":[607,608,601,603],"KOR":[608,601,600,606],"KOS":[609,605,603,602],"OVA":[603,601,608,609],"REM":[601,604,606,609],"TOG":[602,603,600,606],"CEL":[610,611,612,613],"EL":[614,610,615,616],"FID":[611,614,612,617],"HOD":[618,611,615,619],"HOY":[615,610,616,613],"JIB":[612,617,613,611],"LYE":[616,618,612,611],"NIB":[613,617,614,612],"SAX":[617,618,619,615],"TYE":[619,616,618,610],"ABY":[620,621,622,623],"DAP":[622,620,624,625],"DIB":[624,621,620,626],"EKE":[627,628,626,620],"HIE":[623,627,628,621],"RAX":[625,620,628,624],"RET":[626,623,627,628],"TAW":[629,620,628,626],"TEW":[621,626,624,628],"VIE":[628,625,626,621],"ANE":[16,630,631,632],"ELD":[632,633,630,634],"ERE":[631,630,635,636],"HAE":[637,16,630,638],"LUM":[633,635,636,638],"NOO":[634,636,630,637],"OOT":[635,638,16,633],"TWA":[630,632,636,637],"WAB":[638,634,632,637],"WAE":[636,632,16,630],"BEY":[639,640,641,642],"DEY":[641,643,644,645],"FOP":[646,641,643,642],"GUV":[644,640,643,642],"HAJ":[645,647,639,640],"LAR":[643,648,639,647],"RAS":[647,641,642,643],"YOB":[648,645,643,642],"ZEK":[642,641,639,644],"MIR":[640,646,645,648],"CUD":[649,650,651,152],"DAG":[652,653,152,650],"DAW":[654,651,650,152],"FAY":[653,654,655,152],"GIB":[650,656,652,653],"ROC":[651,152,652,650],"TEG":[657,152,651,656],"TOD":[656,649,650,653],"TUP":[655,652,653,654],"MIB":[152,651,654,657],"FUG":[658,659,660,661],"FEY":[662,659,663,661],"FOY":[664,658,661,663],"HAP":[660,664,662,665],"ILK":[663,660,666,661],"IRE":[666,662,660,663],"MIM":[661,663,659,665],"MOT":[667,665,664,666],"QUA":[659,667,661,665],"VIM":[665,659,667,664],"ANON":[668,669,670,671],"AVAUNT":[672,673,674,675],"HITHER":[675,672,676,670],"MAYHAP":[671,677,668,672],"NIGH":[676,673,678,668],"PRITHEE":[677,672,675,673],"SWAIN":[670,677,668,674],"WHENCE":[669,670,677,671],"WHITHER":[673,671,675,674],"WROTH":[678,676,671,669],"YONDER":[674,672,677,678],"BETIDE":[679,680,681,682],"BEFIT":[682,680,683,684],"BEREAVE":[685,686,687,681],"CHIDE":[688,679,683,680],"CLEAVE":[687,682,688,686],"DALLY":[689,681,683,684],"DEIGN":[684,683,685,688],"ENTREAT":[680,685,684,686],"FLAY":[683,684,686,679],"GIRD":[681,689,679,680],"HEARKEN":[686,689,688,681],"ESCHEW":[690,691,692,693],"PERUSE":[693,692,694,691],"SEETHE":[694,695,691,693],"SMITE":[696,691,697,692],"SPURN":[691,695,692,696],"SUCCOR":[692,691,696,694],"WEND":[695,696,692,691],"YEARN":[697,693,695,692],"ACACIA":[698,699,700,701],"ALDER":[700,702,701,699],"BANYAN":[703,700,701,698],"BAOBAB":[701,704,698,703],"GORSE":[705,698,701,704],"LARCH":[702,698,703,700],"LILAC":[704,703,698,700],"POPLAR":[699,702,701,704],"ABACA":[706,707,708,709],"AGAVE":[708,710,711,712],"BORAGE":[709,708,707,710],"BRACKEN":[711,707,713,712],"BURDOCK":[712,707,713,711],"NETTLE":[707,706,708,711],"SEDGE":[713,710,714,711],"VETCH":[714,710,711,707],"YARROW":[710,711,713,708],"ANISE":[715,716,717,718],"CASSIA":[719,715,720,721],"CATKIN":[718,715,721,717],"CHERVIL":[720,718,716,719],"KELP":[717,715,722,719],"MYRRH":[716,722,717,715],"ORRIS":[722,719,720,718],"PAPYRUS":[721,717,716,722],"BARD":[723,724,725,726],"CANTO":[727,728,729,730],"COUPLET":[724,727,728,731],"EPIGRAM":[729,726,725,728],"HAIKU":[731,725,728,730],"IAMB":[728,724,731,723],"SONNET":[726,730,724,729],"TANKA":[730,723,724,726],"TROCHEE":[725,726,731,728],"CADENCE":[732,733,734,735],"CIPHER":[733,736,737,735],"ECLOGUE":[736,738,737,734],"ELEGY":[735,733,738,734],"FOLIO":[734,737,733,736],"GLYPH":[737,735,732,734],"SIMILE":[738,732,737,733],"AIOLI":[739,740,741,742],"BLINI":[740,742,743,739],"BORSCHT":[744,740,742,556],"CEVICHE":[745,742,739,740],"CHUTNEY":[743,746,741,747],"CONGEE":[746,744,740,747],"DASHI":[741,747,556,745],"DOLMA":[747,748,739,743],"GHEE":[556,743,740,739],"KEFIR":[748,742,741,743],"LATKE":[742,746,741,739],"COULIS":[749,750,751,752],"FLAN":[753,752,754,755],"GNOCCHI":[756,757,752,758],"HALVA":[757,756,759,749],"MISO":[759,756,751,755],"NORI":[750,756,755,754],"PIEROGI":[758,750,756,749],"PILAF":[754,756,758,750],"POLENTA":[751,760,750,759],"TAHINI":[760,757,756,750],"TEMPEH":[752,754,759,758],"WHEY":[755,753,750,752],"ASCOT":[761,762,763,764],"BODICE":[765,764,762,766],"BOLERO":[762,761,766,764],"BROGUE":[767,768,769,762],"COWL":[766,762,769,768],"FICHU":[763,769,764,766],"GAITER":[764,765,761,769],"MITER":[769,761,762,766],"MUFF":[770,766,769,763],"SARI":[768,770,766,761],"PEPLUM":[771,772,773,774],"SMOCK":[772,775,776,774],"TABARD":[773,775,777,771],"TARTAN":[778,777,774,771],"TOGA":[774,772,775,776],"TUTU":[775,777,778,772],"WEFT":[776,771,775,773],"PURL":[777,773,771,778],"CUBIT":[779,780,781,782],"FATHOM":[783,784,780,779],"BUSHEL":[784,780,779,783],"CARAT":[780,782,779,781],"DYNE":[781,784,783,779],"VOLT":[782,783,784,779],"AGATE":[785,786,787,788],"BASALT":[789,790,785,791],"BERYL":[792,787,793,794],"GYPSUM":[793,790,788,795],"HALITE":[786,793,791,795],"LOAM":[795,788,789,791],"MAGMA":[790,788,789,792],"MICA":[787,794,791,785],"OCHRE":[791,788,787,790],"PUMICE":[788,793,791,785],"TALC":[794,786,790,787],"FLAIL":[796,797,798,799],"GLAIVE":[798,800,796,797],"CUDGEL":[801,796,802,798],"HALBERD":[800,798,803,796],"MUSKET":[804,796,803,799],"RAPIER":[797,803,805,802],"CUIRASS":[799,804,801,805],"GREAVE":[803,804,802,801],"HAUBERK":[802,804,800,805],"BUCKLER":[805,799,797,800],"XIS":[4,5,6,7],"QATS":[24,25,26,27],"ZAXES":[28,29,30,31],"OBIS":[36,37,38,39],"QOPHS":[40,41,42,43],"OASTS":[44,45,46,47],"WADIS":[48,49,50,51],"TARNS":[52,53,54,55],"JUNCOS":[60,61,62,63],"IBEXES":[25,64,65,66],"AUKS":[67,68,69,70],"ERNES":[71,72,73,74],"EWERS":[75,76,77,78],"ADITS":[79,80,81,82],"ODS":[111,90,112,113],"OES":[88,111,109,87],"KAFS":[105,94,110,87],"KHIS":[110,91,113,106],"KUES":[96,88,109,108],"WYNS":[117,105,114,87],"YODS":[120,100,92,109],"AMIS":[125,126,127,128],"COZES":[129,130,127,121],"EMES":[130,122,128,123],"FETS":[132,130,133,134],"SELS":[133,130,134,135],"AALS":[137,138,139,140],"AGAS":[141,142,143,138],"BALS":[144,145,146,147],"ECUS":[138,148,147,149],"FILS":[147,137,145,143],"ICHS":[150,140,151,152],"KABS":[145,146,154,138],"KAES":[151,138,145,137],"KEFS":[156,148,157,143],"KIRS":[149,143,137,138],"KOAS":[155,141,158,138],"MIGS":[152,151,143,142],"MOCS":[159,140,149,139],"MORS":[158,141,140,146],"RINS":[139,156,137,138],"SEIS":[142,138,155,153],"SKAS":[146,149,156,143],"SUQS":[148,143,147,145],"TUIS":[140,139,137,141],"ULUS":[164,165,166,163],"TINES":[163,167,164,162],"AERIES":[168,160,169,170],"GHYLLS":[166,167,162,171],"MUREXES":[170,171,162,169],"OXTERS":[161,160,162,171],"FANES":[167,163,166,165],"CAIRNS":[171,161,162,165],"KERNS":[165,169,162,168],"LOESSES":[162,168,161,171],"GIES":[175,172,177,176],"JEES":[177,176,175,173],"OUDS":[182,183,184,185],"REBECS":[186,187,188,183],"ZITHERS":[189,186,188,190],"TABLAS":[188,191,189,183],"SITARS":[192,191,193,189],"GAMBAS":[194,184,192,188],"BODHRANS":[193,188,185,183],"GUIROS":[184,195,183,186],"LARGOS":[187,189,184,195],"CODAS":[190,191,183,186],"TUTTIS":[191,183,185,193],"OSTINATOS":[183,187,196,184],"FUGUES":[195,196,185,190],"KEELS":[197,198,199,200],"LUFFS":[201,198,197,202],"YAWLS":[203,202,204,200],"PROWS":[205,200,206,201],"HALYARDS":[207,199,200,205],"GUNWALES":[202,208,200,206],"BILGES":[208,200,201,209],"BOLLARDS":[204,199,197,200],"CAPSTANS":[209,202,205,207],"KETCHES":[210,207,197,198],"JETTIES":[200,202,205,206],"SLOOPS":[206,202,208,197],"FJORDS":[211,212,213,214],"ESKERS":[221,215,222,223],"ATOLLS":[213,217,224,223],"KNOLLS":[225,219,215,224],"BUTTES":[220,225,221,222],"FENS":[222,212,214,216],"ISTHMUSES":[223,225,213,222],"ARROYOS":[224,211,223,221],"DRUMLINS":[219,220,212,224],"CALDERAS":[216,220,219,218],"RILLS":[214,217,225,213],"FIRTHS":[217,222,220,215],"KUDUS":[226,227,228,229],"ORIBIS":[230,228,231,232],"OKAPIS":[233,234,235,236],"OCELOTS":[235,237,238,233],"COATIS":[239,240,234,238],"PACAS":[232,233,226,238],"KAKAPOS":[237,233,227,228],"KEAS":[241,229,240,234],"EFTS":[236,226,242,235],"ORCAS":[228,241,234,230],"EIDERS":[242,239,226,231],"TENCHES":[227,239,236,235],"SKUAS":[243,241,240,232],"IBISES":[244,243,229,233],"AUKLETS":[231,242,232,239],"MOAS":[234,238,240,232],"DUGONGS":[238,240,234,233],"TAPIRS":[229,235,234,242],"BURINS":[245,246,247,248],"RASPS":[249,250,246,251],"AUGERS":[251,252,253,254],"MATTOCKS":[254,251,245,250],"SIEVES":[250,248,255,254],"QUERNS":[256,257,248,247],"WATTLES":[252,246,251,249],"CLEATS":[255,258,254,252],"YOKES":[246,251,255,250],"PITONS":[253,250,249,258],"GIMLETS":[257,249,255,248],"CALIPERS":[248,245,256,254],"BODKINS":[258,253,252,248],"TROWELS":[247,246,253,248],"NAVES":[259,260,261,262],"APSES":[261,263,262,264],"LINTELS":[265,264,266,261],"PLINTHS":[267,268,259,260],"OGEES":[269,267,264,268],"DADOS":[270,268,260,263],"FINIALS":[266,271,267,260],"SOFFITS":[264,259,269,260],"MERLONS":[262,263,261,267],"MULLIONS":[268,259,271,269],"GABLES":[271,266,270,269],"BATTENS":[263,262,269,266],"OHMS":[326,327,328,329],"ERGS":[330,328,327,331],"JOULES":[331,332,333,327],"LUMENS":[329,334,328,327],"LUXES":[335,333,329,326],"MHOS":[336,332,328,337],"HERTZES":[338,332,326,331],"RADIANS":[339,340,327,332],"PICAS":[328,341,333,330],"DRAMS":[327,326,330,336],"FURLONGS":[332,341,326,334],"ELLS":[340,330,334,326],"ANGSTROMS":[333,327,329,338],"WOLDS":[352,353,354,355],"DACES":[356,357,358,359],"BRUMES":[354,360,356,358],"EYRIES":[359,358,354,355],"VOES":[353,359,360,354],"DORS":[361,358,353,359],"LACS":[355,353,360,356],"KOPS":[357,356,352,358],"EPEES":[362,363,364,365],"HAFTS":[366,362,367,363],"ECRUS":[363,366,364,369],"DAKS":[370,367,366,371],"LATS":[365,369,367,362],"MOLS":[371,363,367,369],"UKES":[364,363,366,369],"HOBS":[367,370,362,368],"NOGS":[369,366,365,362],"ZEDS":[372,373,374,375],"PEHS":[376,377,374,378],"CEES":[374,103,377,373],"ETAS":[373,375,103,377],"ESSES":[103,374,379,378],"PYES":[375,374,379,372],"VEES":[380,379,373,376],"QUAGGAS":[381,382,383,384],"QUAHOGS":[385,381,383,386],"QUOKKAS":[386,387,381,384],"ZEBUS":[388,382,389,383],"ADDAXES":[387,390,385,388],"HYRAXES":[382,390,383,389],"JERBOAS":[383,390,382,385],"JACANAS":[389,387,383,385],"JABIRUS":[390,388,384,383],"ZANDERS":[384,383,381,385],"KUDZUS":[391,392,393,394],"FURZES":[395,391,392,394],"IXIAS":[396,391,397,398],"JARRAHS":[397,393,392,399],"LOQUATS":[394,392,393,396],"JICAMAS":[392,399,393,397],"JOJOBAS":[398,394,392,399],"ZINNIAS":[399,391,397,396],"JUJUBES":[393,394,397,398],"AXILS":[402,404,405,403],"CALYXES":[405,404,403,400],"AUXINS":[403,404,406,402],"SPADIXES":[401,405,404,407],"EXINES":[407,406,401,400],"CAUDEXES":[404,406,407,401],"ZEATINS":[406,402,405,401],"CIRQUES":[408,409,410,411],"QANATS":[412,413,414,409],"QUAGS":[415,408,411,414],"PODZOLS":[411,408,410,413],"OXBOWS":[416,410,413,414],"EXURBS":[417,411,415,410],"KOPJES":[414,413,409,412],"FJELDS":[410,409,411,415],"ZEPHYRS":[409,416,408,415],"BISQUES":[418,419,420,421],"PULQUES":[422,423,421,424],"ADZUKIS":[425,421,426,424],"BLINTZES":[427,426,424,418],"ORZOS":[426,422,427,421],"MEZES":[424,423,427,425],"OUZOS":[423,420,419,425],"JULEPS":[419,425,421,426],"JOWARS":[420,421,427,423],"DONJONS":[428,429,430,431],"QUOINS":[432,433,434,435],"JAMBS":[429,436,431,432],"JOISTS":[430,432,437,434],"SHOJIS":[437,429,430,428],"FRIEZES":[433,431,430,429],"PIAZZAS":[434,428,437,430],"ZAREBAS":[436,437,432,430],"JACALS":[435,432,434,436],"QUAICHS":[438,439,440,441],"QUAICHES":[438,439,440,441],"QUIPUS":[440,442,443,439],"QUIRTS":[444,443,441,445],"ZARFS":[442,445,446,443],"TAZZAS":[445,439,443,440],"JEZAILS":[439,445,440,443],"XYSTERS":[443,442,441,445],"JORUMS":[441,442,440,446],"QIVIUTS":[447,448,449,450],"BAIZES":[451,449,452,453],"CHINTZES":[449,447,453,454],"REBOZOS":[453,448,454,452],"JABOTS":[450,454,455,448],"JERKINS":[448,453,450,451],"CASQUES":[455,449,450,447],"VIZARDS":[452,449,454,450],"QUIFFS":[454,453,450,448],"CALQUES":[456,457,458,459],"LEXEMES":[460,461,458,462],"INFIXES":[463,461,456,459],"URTEXTS":[459,460,463,457],"KANJIS":[464,459,457,458],"HAMZAS":[457,462,459,463],"QUARTOS":[461,459,462,458],"VIZIERS":[465,466,467,468],"JARLS":[472,466,473,468],"PATZERS":[474,467,469,472],"CHAZANS":[469,472,465,474],"JAWANS":[471,469,473,474],"EVZONES":[470,474,465,469],"ROZZERS":[468,471,466,470],"ATAXIAS":[478,479,477,476],"ANOXIAS":[480,481,482,483],"QUINSIES":[484,476,482,483],"AXILLAS":[483,481,478,479],"COCCYXES":[476,481,478,477],"BEZOARS":[481,478,477,483],"QUASARS":[485,486,487,488],"SYZYGIES":[489,485,487,490],"AXIONS":[490,488,489,491],"QUARKS":[491,487,485,490],"XENONS":[486,488,491,490],"REDOXES":[487,486,489,492],"ZENITHS":[492,487,490,491],"AZOTES":[488,489,492,493],"BEZANTS":[515,518,521,514],"KWANZAS":[521,520,519,518],"JETONS":[520,521,514,517],"EXACTAS":[517,516,515,518],"CLAQUES":[522,523,524,525],"MASQUES":[526,525,522,527],"JETES":[524,528,529,526],"LUTZES":[523,524,529,528],"QUAVERS":[528,522,525,526],"ZILLS":[530,526,524,522],"KLAXONS":[525,527,523,522],"SYRINXES":[527,522,525,524],"ZAZENS":[529,523,524,522],"AITS":[531,532,533,534],"CAYS":[532,535,536,531],"RIAS":[534,537,535,538],"LEYS":[537,536,539,535],"VUGS":[538,533,535,539],"AWNS":[533,540,535,534],"KEXES":[535,534,532,540],"BURS":[539,538,531,540],"PEDS":[540,534,539,532],"EBBS":[536,532,538,537],"ANIS":[541,542,71,543],"ASPS":[543,544,541,545],"ERNS":[71,541,544,546],"GARS":[546,544,71,543],"GEDS":[545,541,542,548],"KOBS":[549,71,547,543],"GIDS":[547,546,541,544],"NEBS":[542,549,547,545],"NITS":[548,549,546,545],"BAPS":[550,551,552,553],"CEPS":[554,555,550,556],"DALS":[551,557,550,554],"OCAS":[553,551,552,550],"ORTS":[552,551,554,559],"POIS":[555,558,551,552],"UDOS":[559,553,551,556],"ABAS":[560,561,562,563],"ALBS":[564,565,566,567],"GULS":[561,564,568,562],"LEIS":[563,565,561,569],"RYAS":[567,569,561,564],"TAMS":[565,567,568,566],"FOBS":[568,560,563,566],"PYXES":[566,568,561,567],"TUNS":[562,565,563,566],"AVOS":[572,574,575,576],"LEKS":[577,578,575,574],"PULS":[573,572,575,571],"PYAS":[578,575,577,572],"SOUS":[576,572,574,575],"VIGS":[579,573,571,575],"ETHS":[583,587,588,580],"MEMS":[586,583,581,584],"PES":[588,583,589,582],"RHOS":[587,580,582,583],"TAUS":[581,583,588,580],"TAVS":[589,587,580,581],"VAVS":[584,587,580,583],"WYES":[585,588,589,586],"DAHS":[590,591,592,593],"DITS":[593,594,595,596],"UTAS":[592,599,594,593],"AMUS":[600,601,602,603],"DEXES":[605,602,601,607],"DOLS":[606,605,602,603],"HINS":[607,608,601,603],"KORS":[608,601,600,606],"KOSS":[609,605,603,602],"REMS":[601,604,606,609],"TOGS":[602,603,600,606],"CELS":[610,611,612,613],"FIDS":[611,614,612,617],"HODS":[618,611,615,619],"HOYS":[615,610,616,613],"JIBS":[612,617,613,611],"LYES":[616,618,612,611],"NIBS":[613,617,614,612],"SAXES":[617,618,619,615],"TYES":[619,616,618,610],"LUMS":[633,635,636,638],"WABS":[638,634,632,637],"BEYS":[639,640,641,642],"DEYS":[641,643,644,645],"FOPS":[646,641,643,642],"GUVS":[644,640,643,642],"YOBS":[648,645,643,642],"ZEKS":[642,641,639,644],"MIRS":[640,646,645,648],"DAGS":[652,653,152,650],"DAWS":[654,651,650,152],"FAYS":[653,654,655,152],"GIBS":[650,656,652,653],"ROCS":[651,152,652,650],"TEGS":[657,152,651,656],"TODS":[656,649,650,653],"TUPS":[655,652,653,654],"MIBS":[152,651,654,657],"FUGS":[658,659,660,661],"FOYS":[664,658,661,663],"HAPS":[660,664,662,665],"ILKS":[663,660,666,661],"SWAINS":[670,677,668,674],"ACACIAS":[698,699,700,701],"ALDERS":[700,702,701,699],"BANYANS":[703,700,701,698],"BAOBABS":[701,704,698,703],"GORSES":[705,698,701,704],"LARCHES":[702,698,703,700],"LILACS":[704,703,698,700],"POPLARS":[699,702,701,704],"ABACAS":[706,707,708,709],"AGAVES":[708,710,711,712],"BORAGES":[709,708,707,710],"BRACKENS":[711,707,713,712],"BURDOCKS":[712,707,713,711],"NETTLES":[707,706,708,711],"SEDGES":[713,710,714,711],"VETCHES":[714,710,711,707],"YARROWS":[710,711,713,708],"ANISES":[715,716,717,718],"CASSIAS":[719,715,720,721],"CATKINS":[718,715,721,717],"CHERVILS":[720,718,716,719],"MYRRHS":[716,722,717,715],"ORRISES":[722,719,720,718],"PAPYRUSES":[721,717,716,722],"BARDS":[723,724,725,726],"CANTOS":[727,728,729,730],"EPIGRAMS":[729,726,725,728],"IAMBS":[728,724,731,723],"SONNETS":[726,730,724,729],"TANKAS":[730,723,724,726],"TROCHEES":[725,726,731,728],"CADENCES":[732,733,734,735],"CIPHERS":[733,736,737,735],"ECLOGUES":[736,738,737,734],"ELEGIES":[735,733,738,734],"FOLIOS":[734,737,733,736],"GLYPHS":[737,735,732,734],"SIMILES":[738,732,737,733],"AIOLIS":[739,740,741,742],"BORSCHTS":[744,740,742,556],"CEVICHES":[745,742,739,740],"CHUTNEYS":[743,746,741,747],"CONGEES":[746,744,740,747],"DASHIS":[741,747,556,745],"DOLMAS":[747,748,739,743],"KEFIRS":[748,742,741,743],"LATKES":[742,746,741,739],"COULISES":[749,750,751,752],"FLANS":[753,752,754,755],"HALVAS":[757,756,759,749],"MISOS":[759,756,751,755],"POLENTAS":[751,760,750,759],"TAHINIS":[760,757,756,750],"TEMPEHS":[752,754,759,758],"WHEYS":[755,753,750,752],"ASCOTS":[761,762,763,764],"BODICES":[765,764,762,766],"BOLEROS":[762,761,766,764],"BROGUES":[767,768,769,762],"COWLS":[766,762,769,768],"FICHUS":[763,769,764,766],"GAITERS":[764,765,761,769],"MITERS":[769,761,762,766],"MUFFS":[770,766,769,763],"SARIS":[768,770,766,761],"PEPLUMS":[771,772,773,774],"SMOCKS":[772,775,776,774],"TABARDS":[773,775,777,771],"TARTANS":[778,777,774,771],"TOGAS":[774,772,775,776],"TUTUS":[775,777,778,772],"WEFTS":[776,771,775,773],"PURLS":[777,773,771,778],"CUBITS":[779,780,781,782],"FATHOMS":[783,784,780,779],"BUSHELS":[784,780,779,783],"CARATS":[780,782,779,781],"DYNES":[781,784,783,779],"VOLTS":[782,783,784,779],"AGATES":[785,786,787,788],"BASALTS":[789,790,785,791],"BERYLS":[792,787,793,794],"GYPSUMS":[793,790,788,795],"HALITES":[786,793,791,795],"MICAS":[787,794,791,785],"OCHRES":[791,788,787,790],"PUMICES":[788,793,791,785],"TALCS":[794,786,790,787],"FLAILS":[796,797,798,799],"GLAIVES":[798,800,796,797],"CUDGELS":[801,796,802,798],"HALBERDS":[800,798,803,796],"MUSKETS":[804,796,803,799],"RAPIERS":[797,803,805,802],"GREAVES":[803,804,802,801],"HAUBERKS":[802,804,800,805],"BUCKLERS":[805,799,797,800],"DOWSES":[172,173,174,175],"DOWSED":[172,173,174,175],"DOWSING":[172,173,174,175],"ABATES":[299,300,301,302],"ABATED":[299,300,301,302],"ABATING":[299,300,301,302],"ABJURES":[303,304,301,305],"ABJURED":[303,304,301,305],"ABJURING":[303,304,301,305],"BALKS":[306,303,307,305],"BALKED":[306,303,307,305],"BALKING":[306,303,307,305],"BIDES":[308,309,310,307],"BIDED":[308,309,310,307],"BIDING":[308,309,310,307],"CULLS":[311,308,312,304],"CULLED":[311,308,312,304],"CULLING":[311,308,312,304],"DAUBS":[313,308,307,314],"DAUBED":[313,308,307,314],"DAUBING":[313,308,307,314],"DOTES":[305,315,310,308],"DOTED":[305,315,310,308],"DOTING":[305,315,310,308],"ELIDES":[316,304,317,312],"ELIDED":[316,304,317,312],"ELIDING":[316,304,317,312],"FEIGNS":[312,299,318,303],"FEIGNED":[312,299,318,303],"FEIGNING":[312,299,318,303],"GAINSAYS":[319,317,300,320],"GAINSAYING":[319,317,300,320],"JIBES":[300,306,322,313],"JIBED":[300,306,322,313],"JIBING":[300,306,322,313],"KNELLS":[315,300,305,304],"KNELLED":[315,300,305,304],"KNELLING":[315,300,305,304],"LAVES":[302,303,307,315],"LAVED":[302,303,307,315],"LAVING":[302,303,307,315],"MIRES":[318,301,323,300],"MIRED":[318,301,323,300],"MIRING":[318,301,323,300],"OGLES":[324,320,312,305],"OGLED":[324,320,312,305],"OGLING":[324,320,312,305],"PARES":[320,301,306,302],"PARED":[320,301,306,302],"PARING":[320,301,306,302],"QUELLS":[321,300,324,317],"QUELLED":[321,300,324,317],"QUELLING":[321,300,324,317],"SATES":[304,299,305,308],"SATED":[304,299,305,308],"SATING":[304,299,305,308],"TARRYING":[325,321,300,310],"TARRIED":[325,321,300,310],"TARRIES":[325,321,300,310],"USURPS":[314,315,312,313],"USURPED":[314,315,312,313],"USURPING":[314,315,312,313],"WANES":[310,303,307,323],"WANED":[310,303,307,323],"WANING":[310,303,307,323],"EFFACES":[309,322,318,303],"EFFACED":[309,322,318,303],"EFFACING":[309,322,318,303],"RENDS":[301,311,302,300],"RENDED":[301,311,302,300],"RENDING":[301,311,302,300],"GLEANS":[317,299,320,305],"GLEANED":[317,299,320,305],"GLEANING":[317,299,320,305],"ADJURES":[504,505,506,507],"ADJURED":[504,505,506,507],"ADJURING":[504,505,506,507],"COZENS":[508,505,509,504],"COZENED":[508,505,509,504],"COZENING":[508,505,509,504],"EXTOLS":[509,510,511,506],"EXHUMES":[512,508,506,511],"EXHUMED":[512,508,506,511],"EXHUMING":[512,508,506,511],"LUXATES":[506,511,505,509],"LUXATED":[506,511,505,509],"LUXATING":[506,511,505,509],"BRAZES":[511,505,509,513],"BRAZED":[511,505,509,513],"BRAZING":[511,505,509,513],"DIZENS":[513,511,505,504],"DIZENED":[513,511,505,504],"DIZENING":[513,511,505,504],"QUAFFS":[505,510,513,512],"QUAFFED":[505,510,513,512],"QUAFFING":[505,510,513,512],"KIBITZES":[507,504,506,510],"KIBITZED":[507,504,506,510],"KIBITZING":[507,504,506,510],"JINKS":[510,505,512,504],"JINKED":[510,505,512,504],"JINKING":[510,505,512,504],"BETIDES":[679,680,681,682],"BETIDED":[679,680,681,682],"BETIDING":[679,680,681,682],"BEFITS":[682,680,683,684],"BEREAVES":[685,686,687,681],"BEREAVED":[685,686,687,681],"BEREAVING":[685,686,687,681],"CHIDES":[688,679,683,680],"CHIDED":[688,679,683,680],"CHIDING":[688,679,683,680],"CLEAVES":[687,682,688,686],"CLEAVED":[687,682,688,686],"CLEAVING":[687,682,688,686],"DALLYING":[689,681,683,684],"DALLIED":[689,681,683,684],"DALLIES":[689,681,683,684],"DEIGNS":[684,683,685,688],"DEIGNED":[684,683,685,688],"DEIGNING":[684,683,685,688],"ENTREATS":[680,685,684,686],"ENTREATED":[680,685,684,686],"ENTREATING":[680,685,684,686],"FLAYS":[683,684,686,679],"FLAYED":[683,684,686,679],"FLAYING":[683,684,686,679],"GIRDS":[681,689,679,680],"GIRDED":[681,689,679,680],"GIRDING":[681,689,679,680],"HEARKENS":[686,689,688,681],"HEARKENED":[686,689,688,681],"HEARKENING":[686,689,688,681],"ESCHEWS":[690,691,692,693],"ESCHEWED":[690,691,692,693],"ESCHEWING":[690,691,692,693],"PERUSES":[693,692,694,691],"PERUSED":[693,692,694,691],"PERUSING":[693,692,694,691],"SEETHES":[694,695,691,693],"SEETHED":[694,695,691,693],"SEETHING":[694,695,691,693],"SMITES":[696,691,697,692],"SMITING":[696,691,697,692],"SPURNS":[691,695,692,696],"SPURNED":[691,695,692,696],"SPURNING":[691,695,692,696],"SUCCORS":[692,691,696,694],"SUCCORED":[692,691,696,694],"SUCCORING":[692,691,696,694],"WENDS":[695,696,692,691],"WENDED":[695,696,692,691],"WENDING":[695,696,692,691],"YEARNS":[697,693,695,692],"YEARNED":[697,693,695,692],"YEARNING":[697,693,695,692]}
    const meanings=["To go, in Scots","To gather wool","To polish a blade","To call out at sea","A Greek letter","A Chinese musical scale","A type of reed","A ceremonial sash","A Vietnamese monetary unit","An ancient stringed instrument","A small fishing boat","A measure of distance","Rough, jagged lava","A grassy wetland","A glacial ridge","A sheltered inlet","One, in Scots","Far away","Out of breath","Without warning","A sweetheart, in Scots","A young soldier","A village elder","A traveling merchant","A shrub with stimulant leaves","A wild mountain goat","A woven saddle pad","A curved sword","A tool for cutting roof slates","A device for measuring wind","A fastener for sails","A small copper coin","A tool for shaping wood","A raised garden bed","A short curtain","A metal ornament","A sash worn with a kimono","A wooden sandal","A painted fan","A paper lantern","A Hebrew letter","A unit of weight","An arched doorway","A woolen cloak","A kiln for drying hops","A trough for feeding cattle","A frame for weaving cloth","A mill for crushing grain","A streambed that is often dry","A deep volcanic crater","A coral reef","An underground lake","A small mountain lake","A cave in a cliff","A low sandy island","A narrow waterfall","A rocky hill or outcrop","A marshy hollow","A woodland path","A fast river current","A small American songbird","A climbing vine","A short fishing rod","A striped lizard","A migratory seabird","A spotted wildcat","A freshwater fish","A diving seabird","A nocturnal insect","A freshwater eel","A mountain sheep","A sea eagle","A young deer","A white poplar","A herring net","A wide-mouthed pitcher","A lidded chest","A woven rug","A woolen scarf","A horizontal mine entrance","A stone bridge support","A sloping roof beam","A metal hinge","Open grassland in southern Africa","A belt of frozen soil","A steep-sided canyon","An offshore sandbar","The field of agriculture","A small island","The twelfth Greek letter","A syllable for the seventh note of a scale","The name of the letter R","The voltage supplied by an energy source","The name of the letter F","An expression of agreement","A spiritual double in ancient Egyptian belief","An alternative name for the letter Q","The part of the soul pictured as a human-headed bird in ancient Egypt","An Old English letter representing a th sound","A tropical plant with long, colorful leaves","A command to stop","A traditional Chinese unit of distance","The thirteenth Greek letter","The name of the letter S","A bone or a bodily opening","A letter of the Hebrew alphabet","A dialect form of “ate”","A person’s vital force or spiritual double in ancient Egyptian belief","A Hebrew letter or a small mark","If and only if, in logic","A Greek letter also written as chi","A hypothetical force once thought to pervade nature","An aspect of the soul in ancient Egyptian belief","An older name for the first note of a scale","Oxygen in gaseous form","A singing syllable for the seventh note of a major scale","A call telling a horse to slow down or stop","An Old English letter for the sound of W","An Old English letter that represents the sound of th in “this”","Energy supplied by a source per unit of electric charge","The smallest letter of the Hebrew alphabet","A Scots form of “off”","A Scots adjective meaning mad or furious","An obsolete form of “for”","A male friend","A male friend, in French","A Scots term meaning “very”","A day, in Hebrew","A Scots word meaning “no” or “not any”","An informal term for a cousin","An old term for an uncle","A dialect spelling of “for”","An old form of “fetch”","A Scots form of “self”","A Scots form of “to”","A Scots term for drunk","A Scots form of “so”","A tropical tree once used to make red dye","A historical French coin","A former Japanese monetary unit","A New Zealand songbird with white throat tufts","A title for an Ottoman officer","A large baleen whale","A narrow ridge of deposited sand and gravel","A type of lace-up shoe, short for balmoral","An ancient Hebrew unit of dry measure","A Jamaican music style with a strong offbeat","A monetary subdivision used in several Arab countries","A marketplace or bazaar","A drink made with white wine and blackcurrant liqueur","A parasitic disease of fish","A jackdaw, in Scots","A small playing marble","A game or playful diversion","A traditional dance gathering","A Hawaiian tree valued for its wood","A state of dreamy ease","A soft shoe like a moccasin","A layer of acidic forest humus","A soft leather shoe without a separate heel","A steep-sided hollow in a mountain","The armpit","A deposit of fine windblown sediment","A prong of a fork","A curved, broad-bladed Arctic knife","The part of a printed letter that overhangs its body","A narrow ravine or stream in a steep valley","A temple or shrine","A high nest of a bird of prey","Money or wealth, especially when acquired dishonestly","A sea snail once used to produce purple dye","A pile of stones marking a trail or burial site","To search for underground water using a divining rod","To dismiss a worker in a reduction of staff","To catch or intercept, in Scots","A Scots form of “give”","To open a door or gate","A command for a draft animal to turn right","An exclamation of disapproval","A sound made during a hiccup","A call used to set a marching rhythm","An exclamation of surprise","A pear-shaped lute without frets","A repeating musical pattern","A ridged gourd scraped to make music","A bowed viol held between the legs","A medieval bowed string instrument","A slow, broad musical tempo","A pair of hand drums from South Asia","A string instrument played flat across a surface","A closing section of a piece of music","A passage for the whole ensemble","An Indian lute with sympathetic strings","An Irish frame drum","A bowed string instrument held between the legs","A piece in which voices successively imitate a theme","A direction to play with a bow","A beam along the bottom of a boat","A sailing vessel with a small mast behind the rudder post","A sailing vessel with a short mast ahead of the rudder post","A structure extending from shore into water","The forward edge of a sail","The upper edge of a boat’s side","A two-masted sailing vessel with the mizzen mast behind the rudder post","A short post for securing a boat","The forward part of a ship","A single-masted sailboat with one headsail","A line used to raise a sail","The lowest interior part of a ship’s hull","A rotating drum for pulling heavy ropes","A two-masted sailing vessel with the mizzen mast ahead of the rudder post","A long narrow sea inlet between steep cliffs","Debris deposited by a glacier","A ring of coral surrounding a lagoon","A very small stream","Terrain shaped by the dissolving of rock","A large hollow formed by volcanic collapse","A coastal inlet in Scotland","Loose rock fragments on a steep slope","An elongated hill shaped by glacial ice","An isolated hill with steep sides and a flat top","A ridge laid down by a stream beneath a glacier","A wetland fed by mineral-rich water","A narrow strip of land joining two larger areas","A steep-sided channel that runs dry between rains","A small rounded hill","An African antelope with spiral horns","A freshwater fish with tiny scales","A large black-and-white member of the dolphin family","A hoofed mammal with a short flexible snout","A small antelope of African grasslands","A small diving seabird of the North Pacific","A large spotted rodent of tropical America","A forest relative of the giraffe with striped legs","An extinct flightless bird of New Zealand","A spotted wildcat of the Americas","The young land-dwelling stage of a newt","A flightless nocturnal parrot of New Zealand","A marine mammal that feeds on seagrass","A long-snouted relative of the raccoon","A goose native to Hawaii","A mountain parrot native to New Zealand","A sea duck known for its soft down","A seabird that often steals food from other birds","A wading bird with a long curved bill","A tool for engraving metal","A crosspiece joining draft animals","A flat-bladed tool for spreading mortar","An instrument for measuring thickness or diameter","A coarse file for shaping wood","A mesh tool for separating fine particles","A tool with a spiral bit for boring holes","A framework of woven twigs","A metal spike driven into rock for climbing","A digging tool with a wide blade across its head","A fitting with two horns for tying a rope","A hand mill for grinding grain","A small hand tool for boring holes in wood","A blunt needle for threading cord","The main central space in a church","A circular opening in a wall or dome","A rounded recess at the end of a church","A raised solid section of a battlement","A narrow strip used to secure building materials","The exposed underside of an architectural feature","A horizontal support above an opening","An ornament at the top of a post or roof","A base supporting a column or statue","A vertical bar separating window sections","A curve shaped like an elongated S","The lower section of a wall","The triangular wall below a pitched roof","Bright blue like a clear sky","Understood without being stated","Skillful and quick in movement","Green in color","Yellowish brown in color","Brief and direct in speech","Sharply irritating to the nose or throat","Calm and undisturbed","Having a healthy reddish color","Bold in a careless way","Distant and reserved toward others","Harshly bright or sensational","Dry and withered","Having a strong unpleasant smell","Dull grayish brown","Understood by very few people","Expressing much in a few words","Supple and graceful in movement","Only slightly warm","Unoriginal from overuse","Having a strong, foul smell","Slow to understand","Having a sharp, irritating smell or taste","Sluggish or inactive","Amusingly unconventional","Clever at tricking others","Clear and easy to understand","To become less intense","To agree or fit together","To tear violently apart","To wash or bathe","To renounce formally","To satisfy fully","To show excessive affection","To hesitate or refuse to proceed","To chop or shape with an axe","To wait patiently","To erase or rub away","To decrease gradually in size or strength","To select and remove from a group","To pretend or give a false appearance","To spread a substance carelessly","To seize power without the right to it","To ring a bell solemnly","To leave out a sound in speech","To gather information bit by bit","To cause to become stuck in mud","To deny or contradict","To trim away a thin outer layer","To put an end to by force","To annoy or frustrate","To swing off course from side to side","To stare at with inappropriate interest","To linger or delay","A unit of electrical resistance","A unit equal to one sixteenth of an avoirdupois ounce","A typographic unit equal to twelve points","A unit of luminous flux","A unit of energy in the centimeter-gram-second system","A unit of energy equal to one newton-meter","A distance equal to one eighth of a mile","A length equal to one ten-billionth of a meter","The angle spanning an arc as long as its radius","A unit of illuminance equal to one lumen per square meter","A unit of electrical conductance","A unit of pressure equal to 1/760 of an atmosphere","A unit of frequency equal to one cycle per second","A central angle spanning an arc equal in length to the circle’s radius","An old cloth measure based on the length of an arm","A unit of illumination equal to one lumen per square meter","A familiar way of addressing a fellow or friend","An exclamation of dismay","Away, in Scots","A short moment","To open, in poetry","To know, in an old use of the verb","Over there, in older usage","A Scots form of “no”","Quick to respond to the helm, of a sailing vessel","Toward the stern of a ship","A stretch of open rolling upland","A narrow sea inlet in the Shetland Islands","A mist or fog","A resin made by certain scale insects","A small freshwater fish related to carp","A small hill in southern Africa","A high mountain pasture","A nest built high up by a bird of prey","Twilight or dusk","A large dung beetle","A fencing sword with a large guard and a triangular blade","The pale beige color of unbleached linen","A small four-stringed instrument, for short","A former unit of Latvian currency","The handle of a tool or weapon","A flat surface for cooking on a stove","Lower-grade diamond material used as an abrasive","A wooden peg or block","A system for carrying mail in South Asia","A unit for measuring the amount of a substance","A British name for the final letter of the English alphabet","The seventh letter of the Greek alphabet","The name of the third letter of the English alphabet","An old spelling of pie","A Hebrew letter also called pe","A hissing or bubbling sound","To ring or toll, as a bell","A prefix meaning together","A shape like two lines meeting at an angle","An extinct zebra with stripes mainly on its front half","A small, stocky relative of elephants with hooflike nails","A jumping desert rodent with very long hind legs","A freshwater fish in the perch family with sharp canine teeth","A hard-shelled clam of the Atlantic coast","A small, short-tailed wallaby from western Australia","A pale desert antelope with long twisted horns","A type of cattle with a large hump over the shoulders","A wading bird whose long toes let it walk on floating leaves","A large American stork with a red band around its neck","A fast-growing climbing vine that can cover entire trees","A vine grown for its crisp, edible, turnip-shaped root","A tree whose reddish fruit tastes like a date when dried","An evergreen tree bearing small yellow-orange fruits in clusters","A thorny evergreen shrub with yellow flowers, also called gorse","A southern African plant with spikes of star-shaped flowers","A western Australian eucalyptus valued for its durable timber","A desert shrub whose seeds yield a liquid wax","A garden flower with colorful, long-lasting blooms on stiff stems","Plant tissue that carries water from roots toward leaves","A fleshy spike bearing many tiny flowers","The angle between a leaf and the stem it grows from","A hormone that helps shoots bend toward the light","The thickened stem or woody base of certain plants","The outer ring of a flower formed by its sepals","A hormone first isolated from corn that promotes plant cell division","The tough outer layer of a pollen grain","A bowl-shaped hollow carved into a mountain by a glacier","A gentle breeze, especially one from the west","A barren upland or mountain in Scandinavia","An acidic soil with a pale, leached layer near the surface","A gently sloping underground channel that brings water to the surface","Loose crystals of ice forming in turbulent, very cold water","A small rocky hill on a southern African plain","A stretch of soft, boggy ground","A horseshoe-shaped bend in a river","A residential area beyond the suburbs of a city","A smooth, creamy soup traditionally made from shellfish","A drink traditionally made with mint, sugar and crushed ice","A South Asian name for grain sorghum","A cooked mixture of fat and flour used to thicken sauces","A drink made by fermenting agave sap","A Greek spirit flavored with anise","An assortment of small dishes served as appetizers","A small bean often made into a sweet red paste","A small pasta shaped like grains of rice","A thin pancake folded around a filling and lightly fried","The main fortified tower of a medieval castle","An upright side of a door or window frame","A horizontal beam supporting a floor or ceiling","A semicircular recess fitted with seats for conversation","A stone forming the outside corner of a building","A decorative horizontal band near the top of a wall","An open public square in an Italian town","A hut with walls made of upright sticks plastered with mud","A defensive enclosure made of thorny branches","A Japanese sliding screen traditionally covered in paper","A shallow Scottish drinking cup with two handles","A long-barreled firearm once common in Afghanistan","An Andean device that records information using knotted cords","A large bowl for punch or other drinks","A holder for a hot cup without a handle","A surgical tool used to scrape bone","A short riding whip with a braided lash","A shallow ornamental bowl on a pedestal","An ancient Greek wine cup with a wide bowl and a slender stem","The soft underwool of a musk ox","A close-fitting sleeveless jacket, often made of leather","A cotton fabric often printed with colorful floral designs","An ornamental ruffle worn at the throat","A thick woolen cloth often used to cover gaming tables","A mask worn to conceal or protect the face","A long Mexican shawl that can also serve as a carrying sling","A tuft of hair brushed up and back above the forehead","A helmet, especially one worn with armor","A word or phrase borrowed by translating its parts literally","A sign in Arabic writing that represents a glottal stop","An early book made of bound pages rather than a scroll","An original version of a work before later revisions","A unit of vocabulary that includes all its inflected forms","A book format made by folding each printed sheet twice","One word used in two senses, as in losing a bet and one’s temper","A word element inserted inside a root rather than at either end","A character of Chinese origin used in Japanese writing","A senior minister serving a ruler in certain historical monarchies","An ancient Roman diviner who interpreted signs from birds","A person who has memorized the entire Quran","A British slang term for a police officer","A cantor who leads a synagogue congregation in song","A member of a Greek ceremonial guard known for its distinctive uniform","A soldier of junior rank in the Indian army","A Scandinavian nobleman of a rank similar to an earl","Someone who practices the martial art of judo","An unskilled chess player","Loss of the ability to read after brain injury","The small bone at the very bottom of the spine","The big toe of a human foot","A lack of coordination in voluntary movements","The thumb of a hand","A complete lack of oxygen in body tissues","A solid mass of undigested material in the stomach","Inflammation of the lining of the nose, as in a cold","The hollow beneath the shoulder where the arm meets the chest","An abscess in the tissue beside a tonsil","An intensely bright galactic nucleus powered by a black hole","A heavy noble gas used in some powerful lamps","A reaction in which electrons pass from one substance to another","An old name for nitrogen","An alignment of three celestial bodies in a straight line","A hypothetical particle proposed as a possible form of dark matter","A fundamental particle found inside protons and neutrons","The point in the sky directly above an observer","Material thrown out by a volcanic eruption or a meteorite impact","Characterized by very little moisture","Relating to legal rights or obligations","Resembling wood in appearance or texture","Using far more words than necessary","Dull or lacking in substance","Free from all other living organisms, as in a pure culture","Still in existence, especially after many years","Having a full, rounded figure","Serving as an inferior substitute for the real thing","Fond of making jokes","To urge someone solemnly to do something","To drink deeply and eagerly","To dislocate a bone at a joint","To offer unsolicited advice while watching others play","To deceive someone by trickery","To praise very highly","To change direction suddenly to evade pursuit","To join metal pieces using a molten filler metal","To dig up something that has been buried","To dress up in a showy or gaudy way","One hundredth of an Albanian lek","A gold coin of the Byzantine Empire","One tenth of a Chinese yuan","A wager that picks the first two finishers in their exact order","One hundredth of a Polish zloty","One thousandth of an Omani rial","A small token used as a counter or gaming chip","The basic monetary unit of Angola","A group hired to applaud a performance","A skating jump launched from a backward outside edge with a toe assist","A ballet leap that lands on the other foot","A loud warning horn with a harsh sound","An elaborate court entertainment with costumes, music and dance","The vocal organ of a bird","A musical note lasting one eighth of a whole note","A form of seated meditation practiced in Zen Buddhism","A tiny cymbal worn on a dancer’s finger","A small island in a river","A low island of sand or coral in the sea","A stiff bristle on a head of grain","A coastal inlet formed as the sea floods a river valley","A dry, hollow plant stalk","The retreat of the tide","A field temporarily planted with grass for grazing","A cavity in rock, often lined with crystals","A prickly seed case that catches on fur","A natural clump of soil particles","A long-tailed bird in the cuckoo family","A bird’s beak","A venomous snake","A group of whales","A Scots name for the pike fish","A long-jawed fish with armored scales","A disease that makes sheep stagger or turn in circles","The egg of a louse","A species of African antelope","A soft bread roll","A dish of split pulses cooked with spices","A scrap of food left after a meal","An Andean plant grown for its colorful edible tubers","An edible mushroom also known as porcini","A Hawaiian staple made by pounding cooked taro","Clarified butter used in South Asian cooking","Salmon cured in brine","A small bean also called black gram","A Japanese plant with edible young shoots","A loose cloak traditionally woven from wool or hair","A medallion pattern woven into a Central Asian rug","A large cask for wine or ale","A Hawaiian garland worn around the neck","A long white robe worn in Christian worship","A round Scottish cap, usually made of wool","A small container for carrying consecrated bread","A Scandinavian rug with a long shaggy pile","A short chain or ribbon for a pocket watch","A crown worn by a South Asian prince","A hundredth of a Lao kip","The Bulgarian money unit divided into stotinki","A hundredth of a Macao pataca","A hundredth of an Afghan afghani","The main unit of Romanian currency","A former Vietnamese coin worth a tenth of a dong","An old French coin worth a twentieth of a livre","The main unit of Albanian currency","A hundredth of a Myanmar kyat","A fee collected by a bookmaker","A printing unit equal to the point size of the type","The Greek letter corresponding to T","A printing unit half the point size of the type","An Icelandic letter shaped like a crossed, curved d","The sixth letter of the Hebrew alphabet","A junction shaped like the letter Y","The Hebrew letter that represents the sound of M","The Greek letter corresponding to R","The Hebrew letter that can represent P or F","The final letter of the Hebrew alphabet","The long signal in spoken Morse code","An exclamation of disgust","A traditional Japanese poem or song","The short signal in spoken Morse code","An informal British way to say thanks","A sacred syllable chanted in meditation","The fourth note in the movable-do major scale","A Japanese form of drama with masks, music and dance","An Italian musical direction meaning more","The voice, especially in singing","A unit for comparing the masses of atoms","A unit for the biological effect of radiation","A measure of thermal insulation used for bedding","Egg cells","Describing a chemical group with two double-bonded nitrogen atoms","A unit marking a factor of ten on a logarithmic scale","A proposed unit for measuring pain","An ancient Hebrew measure for liquids","An ancient Hebrew measure often used for grain","A traditional South Asian measure of distance","A transparent sheet painted for a frame of animation","A tapered tool for separating strands of rope","A triangular sail set forward of a mast","The writing tip of a pen","A railway raised above street level","A small sailing vessel used to carry cargo near shore","A strong alkali used in making soap","A tool for trimming roofing slate","A carrier for bricks or mortar with a long handle","A trough used to wash ore","To suffer a penalty for a misdeed","To tow a vessel along","To let fishing bait touch the water lightly","To hurry somewhere","To poke a small hole in soil for a seed","To stretch out or reach, in Scots","To soak stalks such as flax to loosen their fibers","To stretch a small supply so it lasts","To compete for an advantage","To treat animal skins with alum to make leather","Two, in Scots","Before, in older English","Old age, in poetry","A chimney, in Scots","Now, in Scots","Out, in Scots","Grief or sorrow, in Scots","To have, in Scots","A woven web, in Scots","A title of rank in the Ottoman Empire","A traditional Russian village commune","A title once held by the ruler of Algiers","A prisoner in a Soviet labor camp","A guardian spirit of an ancient Roman household","A British form of address for a boss","The Muslim pilgrimage to Mecca","A man excessively concerned with his appearance","A title of high rank in Ethiopia","A rowdy, badly behaved young person","Partly digested food brought back up for chewing","A neutered male cat","A legendary bird said to carry off elephants","A clump of dirty wool hanging from a sheep","A fairy or elf","A small crow also called a jackdaw","A ram used for breeding","A male fox","A sheep in its second year","A close, stuffy atmosphere in a room","In the capacity of","A chance event or stroke of luck","Prim or affectedly modest","Seeming to have supernatural insight","A kind or class of people or things","A farewell feast or gift","Lively energy and enthusiasm","Intense anger","A witty remark","Soon or shortly","From what place","A young man courting a sweetheart","Perhaps or possibly","An order to go away","To what place","Over there in the distance","Toward this place","Near in time or distance","A polite way to say please","Very angry","To happen to someone","To beg earnestly","To fasten a belt around","To be suitable for","To strip the skin from","To do something one considers beneath oneself","To deprive someone of a loved one by death","To listen attentively","To split apart with a blow","To scold someone","To waste time instead of getting on with a task","To deliberately avoid","To reject with contempt","To help someone in distress","To read through carefully","To bubble as if boiling","To make one's way along a route","To strike a heavy blow","To long for something deeply","A tree of the pea family often armed with thorns","A fast-growing tree related to willows","A tree of the birch family common along streams","A tree with a massive trunk that stores water","A conifer that sheds its needles in autumn","A fig tree whose aerial roots form extra trunks","A shrub with fragrant clusters of spring flowers","A prickly evergreen shrub with yellow flowers","A banana relative grown for its strong fibers","A plant whose fine hairs often sting on contact","A spiky succulent used to make tequila","An herb with blue star-shaped flowers","An herb with feathery leaves and flat clusters of tiny flowers","A large fern that spreads by underground stems","A plant with hooked burrs that cling to clothes","A grasslike plant often having triangular stems","A climbing relative of the pea with tendrils","A spice with a sweet licorice flavor","An aromatic tree resin used in incense","Large brown seaweed","A slender cluster of tiny flowers on a tree","A cinnamon-like spice made from tree bark","A delicate culinary herb related to parsley","A writing material made from the pith of a water plant","A fragrant dried iris root used in perfume","A poet who tells tales of heroes","Two lines of verse forming a pair","A metrical foot with a strong beat followed by a weak one","A poem traditionally consisting of fourteen lines","A major division of a long poem","A metrical foot with a weak beat followed by a strong one","A short witty saying or poem","A Japanese poem in five parts totaling thirty-one sound units","A Japanese verse form traditionally using seventeen sound units","The rhythmic rise and fall of a voice","A system for disguising a message","A sheet of paper folded once to make two leaves","A poem of mourning","A pastoral poem often written as a dialogue","A written or carved symbol","A comparison using words such as like or as","A garlic and oil sauce","Small pancakes of Eastern European origin","A Japanese stock often made with kelp and dried fish","A fried pancake usually made of grated potatoes","A spiced relish made with fruit or vegetables","An Eastern European soup often made with beets","A dish of raw seafood marinated in citrus juice","A soft rice porridge","A stuffed vegetable or leaf","A fermented milk drink","A smooth sauce of strained fruit or vegetables","Edible seaweed pressed into thin sheets","An Italian dish of cooked cornmeal","A firm cake of fermented soybeans","A baked custard often topped with caramel","Rice cooked in seasoned broth","The liquid left after milk curdles","Small Italian dumplings often made from potatoes","A dense sweet often made with sesame or semolina","Filled dumplings associated with Polish cooking","A Japanese paste made from fermented soybeans","A paste of ground sesame seeds","A broad necktie with ends that overlap","A short open-fronted jacket","A small triangular shawl covering the shoulders","A covering for the ankle and lower leg","The fitted upper part of a dress","A loose hood worn by a monk","A shoe decorated with punched holes","A long cloth draped around the body in South Asia","A tall ceremonial headdress worn by a bishop","A tube of warm material for the hands","A short flared ruffle attached at the waist","A loose garment worn to protect clothing","A sleeveless outer garment often bearing a coat of arms","A draped outer garment of ancient Rome","A skirt worn by a ballet dancer","The threads running across a woven fabric","A knitting stitch with a raised loop on the facing side","A patterned cloth of crossing stripes associated with Scotland","An old length based on the distance from elbow to fingertip","A unit of gemstone mass equal to one fifth of a gram","A unit of force in the centimeter-gram-second system","A unit of electric potential difference","A length of six feet used to measure water depth","A measure of capacity equal to eight dry gallons","A banded variety of chalcedony","The mineral commonly known as rock salt","A mineral that splits into thin flexible sheets","A porous volcanic rock light enough to float","A dark volcanic rock common in oceanic crust","Molten rock below the earth's surface","An earthy yellow or reddish pigment","The mineral whose varieties include emerald and aquamarine","A soft mineral used to make plaster","A very soft mineral used in powders","Soil containing a mixture of sand, silt and clay","A threshing tool with a swinging head","A slender sword designed for thrusting","A pole weapon with a single-edged blade","Armor covering the front and back of the torso","A long pole weapon combining an axe blade and a spike","A short thick stick used as a weapon","A long shirt of chain mail","A piece of armor protecting the shin","A long gun traditionally loaded through the muzzle","A small round shield held in one hand"]
    const prefs=store.challenge||(store.challenge={enabled:true,timer:false,leave:false})
    function quizSettings(){
      const box=el('div','rare-settings')
      const head=el('div','rare-caption','New games')
      box.append(head)
      for(const [key,label] of [['oneGuess','One Guess'],['enabled','Rare Word Challenge'],['timer','10-second timer'],['leave','Leaving the app during a quiz forfeits the game']]){
        const row=el('label','rare-row',label),cb=el('input')
        cb.type='checkbox';cb.checked=!!prefs[key];cb.dataset.rare=key
        cb.onchange=()=>{prefs[key]=cb.checked;lsSet(store);sync()}
        row.append(cb);box.append(row)
        if(key==='oneGuess'){
          const hint=el('div','rare-info','See the score before you play. An invalid word scores zero and ends your turn.')
          cb.setAttribute('aria-description',hint.textContent)
          box.append(hint)
        }
        if(key==='enabled')box.append(el('div','rare-info','Choose the meaning of a rare word to play it.'))
      }
      function sync(){for(const cb of box.querySelectorAll('input'))if(['timer','leave'].includes(cb.dataset.rare)){cb.disabled=!prefs.enabled;cb.parentNode.hidden=!prefs.enabled}}
      sync();lobby.append(box)
    }
    let activeQuiz=null
    function presentQuiz(word,choices,expires,leave,answer){
      modalArmed=false;modal.textContent='';modal.hidden=false;modal.dataset.k='rare'
      const panel=el('div','rare-panel'),cap=el('div','rare-caption','Rare Word Challenge'),time=el('span')
      cap.append(time);panel.append(cap)
      panel.append(el('h3','',word),el('p','','What does this word mean?'))
      let interval
      const finish=i=>{
        if(activeQuiz!==finish)return
        activeQuiz=null;clearInterval(interval);document.removeEventListener('visibilitychange',visibility)
        closeModal();answer(i)
      }
      activeQuiz=finish;finish.cancel=()=>{activeQuiz=null;clearInterval(interval);document.removeEventListener("visibilitychange",visibility)}
      function tick(){
        if(!expires)return
        const left=Math.ceil((expires-Date.now())/1000)
        time.textContent=left+'s'
        if(left<=0)finish(-1)
      }
      function visibility(){if(expires&&Date.now()>=expires)finish(-1);else if(document.hidden&&leave)finish(-2);else tick()}
      choices.forEach((text,i)=>{
        const b=btn('rare-answer',text,()=>finish(expires&&Date.now()>=expires?-1:i))
        b.prepend(el('span','',String.fromCharCode(65+i)));panel.append(b)
      })
      panel.append(el('small','',leave?'Leaving the app during this question forfeits the game.':'A miss blocks this word for you all game.'))
      modal.append(panel)
      document.addEventListener('visibilitychange',visibility)
      if(expires){interval=setInterval(tick,200);tick()}
    }
    function onlineQuiz(act,word){
      if((validBits(wordBits())&&!(wordBits()&1))||!Object.hasOwn(bank,word))return false
      const g=st,epoch=openEpoch,exit=boardExit
      function ask(choice){
        busy=true
        ;(g.team?teamCall('quiz',g.id,{ply:g.moveNo,move:act,word,choice}):net().quiz(g.id,g.moveNo,word,choice)).then(x=>{
          if(exit!==boardExit)return
          busy=false
          if(g!==st||openEpoch!==epoch||root.hidden)return
          if(x.resigned){refreshOnline();return}
          if(x.passed){submit(act,true);return}
          if(x.choices){
            presentQuiz(word,x.choices,x.ms==null?0:Date.now()+Math.max(0,x.ms),x.leave,ask)
          }else{onRecall();msg=word+' is blocked for you this game.';msgBad=true;render()}
        },()=>{if(exit!==boardExit)return;busy=false;if(g===st&&openEpoch===epoch){msg=STR.err.net;msgBad=true;render()}})
      }
      ask(null);return true
    }

    function localQuiz(act,word){
      const g=st
      if(!g.rare||!g.rare.enabled||!Object.hasOwn(bank,word))return false
      if(g.quizTurn!==g.moveNo){
        g.quizTurn=g.moveNo
        g.quizLog=Object.fromEntries(Object.entries(g.quizLog||{}).filter(([,q])=>q.failed||q.expires&&q.expires<=Date.now()).map(([w])=>[w,{failed:true}]))
      }
      const log=g.quizLog
      if(log[word]?.failed){msg=word+' is blocked for you this game.';msgBad=true;render();return true}
      if(!log[word]){
        const choices=bank[word].map(i=>meanings[i])
        for(let i=3;i>0;i--){const j=Math.floor(Math.random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]]}
        log[word]={choices,expires:g.rare.timer?Date.now()+10000:0};save()
      }
      const q=log[word]
      presentQuiz(word,q.choices,q.expires,g.rare.leave,i=>{
        if(g.rare.timer&&q.expires&&Date.now()>=q.expires)i=-1
        if(st!==g||g.over)return
        if(i===-2){submit({type:'resign',seat:mySeat()});return}
        if(q.choices[i]===meanings[bank[word][0]]){delete log[word];submit(act,true);return}
        q.failed=true;save();onRecall();msg=(i===-1?'Time’s up. ':'')+word+' is blocked for you this game.';msgBad=true;render()
      })
      return true
    }

    style.textContent+=".wgw-root .duo-door,.duo-box{background:linear-gradient(115deg,#202f48,#111a2b 75%);border:1px solid #927546;border-radius:12px;padding:14px;margin:0 0 12px}\n.duo-door>span:nth-child(2){flex:1}\n.duo-badge{display:grid;place-items:center;width:58px;height:46px;border-radius:8px;background:linear-gradient(130deg,#ffe5a0,#ce9546);font:900 20px var(--font-head,serif);color:#271908;box-shadow:0 3px #6a4425}\n.duo-head,.duo-actions,.duo-random{display:flex;align-items:center;justify-content:space-between;gap:9px;margin-bottom:12px}\n.duo-head strong,.duo-label{font:700 16px var(--font-head,serif);letter-spacing:1px;color:#f5cd7d;overflow-wrap:anywhere}\n.duo-actions{align-items:stretch;margin:0}\n.duo-actions button:only-child{width:100%}\n.duo-roster,.duo-strip{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}\n.duo-teal,.duo-gold,.duo-neutral{min-width:0;border-radius:10px;background:linear-gradient(#392a18,#211b19);padding:10px;border:1px solid #976e35}\n.duo-teal,.duo-neutral{background:linear-gradient(#14353c,#121f2c);border-color:#407879}\n.duo-teal strong{color:#8ee4d3}\n.duo-spot,.duo-input,.duo-option{display:block;width:100%;border:1px solid #ffffff39;border-radius:7px;background:#090e1cb0;color:#f9efd7;font:inherit;font-size:16px;min-height:44px;padding:7px 9px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.duo-spot{position:relative;margin-top:7px;cursor:pointer;padding-right:16px}\n.duo-spot:disabled{opacity:1;color:#f4deae}\n.duo-spot span{position:absolute;right:6px;color:#dfceac}\n.duo-spot.selected,.duo-input:focus{border-color:#ffcf74;outline:none;box-shadow:0 0 0 1px #f7c15b}\n.duo-name{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;margin-top:4px}\n.duo-input{background:#172336;min-width:0}\n.duo-option small,.duo-input::placeholder{color:#c7c3bc}\n.duo-options{max-height:150px;overflow:auto;color:#dcc9ab}\n.duo-random{font-size:17px;margin:3px 2px 12px}\n.duo-random input{margin:0}\n.duo-note{color:#d0c4ad;font-size:15px;text-align:center;margin:12px auto;overflow-wrap:anywhere}\n.duo-invite{width:100%}\n.duo-strip{font-size:14px;margin:0;gap:0}\n.duo-strip[hidden],.wgw-root [hidden].duo-input{display:none}\n.duo-strip div{display:flex;align-items:center;justify-content:center;gap:6px;min-width:0;padding:5px 3px;border-bottom:1px solid}\n.duo-strip .gold{background:#312516;color:#ffd58c}\n.duo-strip .teal{background:#103134;color:#9ddcd4}\n.duo-strip span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n.duo-strip .active{font-weight:bold;text-decoration:underline;text-underline-offset:3px}\n.duo-strip span+span:before{content:'\u00b7 ';opacity:.6}\n.duo-chat{width:min(400px,100%);margin:0}\n.duo-log{overflow:auto;height:min(32vh,230px);text-align:left}\n.duo-log div{padding:7px 12px;margin:6px 0;width:fit-content;max-width:80%;border-radius:10px;background:#354360;overflow-wrap:anywhere}\n.duo-log .mine{background:#17504b;margin-left:auto}\n.wgw-sub:has(.duo-peek:not([hidden])){gap:3px;padding:0 5px 5px}\n.wgw-sub:has(.duo-peek:not([hidden])) button{font-size:clamp(10px,2.8vw,12px);padding:0 3px;letter-spacing:0;min-height:40px}\n.wgw-sub .duo-peek{color:#f9cc75}\n.wgw-rack.duo-look{background:#15444b}\n@media(max-height:610px){\n.wgw-game:has(.duo-strip:not([hidden])) .wgw-ctl{padding:3px 6px}\n.wgw-game:has(.duo-strip:not([hidden])) .wgw-hud{padding-block:3px}\n.wgw-game:has(.duo-strip:not([hidden])) .wgw-status{min-height:20px;padding-block:1px}\n}\n";
    style.textContent+=`.wgw-root .wgw-game .wgw-cell .pl,.wgw-root .wgw-game .wgw-tile,.wgw-root .wgw-game .wgw-rt,.wgw-root .wgw-game .v,body .wgw-drag{
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif!important;
  font-variant:normal!important;font-variant-numeric:lining-nums tabular-nums!important;letter-spacing:normal;
}
.wgw-root .wgw-game{overflow:auto;overscroll-behavior:contain;min-width:0;scrollbar-width:none}
.wgw-root .wgw-game .wgw-hud{padding:5px 10px}
.wgw-root .wgw-game .wgw-side{padding:3px}
.wgw-game .wgw-side small,.wgw-game .wgw-bagc{font-size:11px}
.wgw-game .wgw-side b,.wgw-game .wgw-bagc b{font-size:19px}
.wgw-root .wgw-game .wgw-status{min-height:34px;padding:3px 6px;font-size:15px;line-height:16px;overflow-wrap:anywhere}
.wgw-game .wgw-status.bad{color:#ffb3a5}
.wgw-root .wgw-game .wgw-status.duo-move{align-self:center;min-width:9em;color:#101a30;background:#ffda87;border-radius:16px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;display:grid;place-items:center}
.wgw-root .wgw-game .wgw-board .wgw-cell,.wgw-root .wgw-game .wgw-board .wgw-tile{border-radius:2px!important}
.wgw-root .wgw-game .wgw-board{border-radius:5px!important}
.wgw-root .wgw-game button.wg-rules{width:100%;height:auto;min-height:30px;flex:none;text-align:center;color:#c4d3e7;background:transparent;border:none;box-shadow:none;letter-spacing:0;text-transform:none;font:500 14px/17px var(--font-body,Alegreya,serif);padding:3px 5px;white-space:normal;display:block}
.wgw-root .wgw-game button.wg-rules:after{content:'i';display:inline-block;font:700 11px/12px Georgia;border-radius:50%;border:1px solid #9caec6;width:12px;height:12px;margin-left:7px}
.wgw-root .wgw-game button.wg-rules:disabled:after{display:none}
.wgw-root .wgw-game.compact button.wg-rules{font-size:12.5px;min-height:23px;line-height:15px}
.wgw-root .wgw-game .wgw-hud{border-bottom:0;padding-bottom:1px}
.wgw-root .wg-earned{display:flex;align-items:center;justify-content:center;gap:10px;white-space:nowrap;font-size:clamp(12px,3.6vw,15px);max-width:100%;color:#ffedc5;line-height:1.05}
.wgw-root .wg-earned span{letter-spacing:.015em;font-weight:600}
.wgw-root .wg-earned strong{color:#ffda81;font-size:1.16em;font-variant-numeric:tabular-nums}
.wgw-root .wgw-game .wgw-preview{min-height:24px;height:24px;padding:0 6px;flex-wrap:nowrap;overflow-x:auto;justify-content:safe center;font-size:13px;white-space:nowrap}
.wgw-root .wgw-game .wgw-rack{min-height:0;padding:7px 5px}
.wgw-root .wgw-game .wgw-ctl{padding:7px 8px 1px}
.wgw-root .wgw-game .wgw-ctl button{min-height:44px;font-size:13px}
.wgw-root .wgw-game .wgw-sub{padding:0 9px 1px}
.wgw-root .wgw-game .wgw-sub button{min-height:44px;font-size:12px;padding:0 5px}
.wgw-root .wgw-game .wgw-boardwrap{margin:0 auto}
.wgw-root .wgw-game .wgw-cell .pl{font-weight:600;line-height:1;font-size:var(--wg-premium,10px)}
.wgw-root .wgw-game .wgw-cell .v{bottom:1px;right:1px;font-size:.47em}
.wgw-root .wgw-game :is(.wgw-tile,.wgw-rt)::before{
 content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
 background:linear-gradient(135deg,#fff8 0%,transparent 33%,transparent 76%,#b46d181a);
 box-shadow:inset 0 1px #fffc,inset 1px 0 #fff7,inset 0 -2px #8146093d
}
.wgw-root .wgw-game .wgw-tile{padding:0 .11em .08em 0;line-height:1}
.wgw-root .wgw-game .wgw-tile:has(.v2){padding-right:.24em;padding-bottom:.22em}
.wgw-root .wgw-game .wgw-cell .v2{font-size:.4em}
.wgw-root .wgw-game .wgw-rt{font-size:clamp(19px,5.8vw,25px);line-height:1;padding:0 2px 2px 0}
.wgw-root .wgw-game .wgw-rt .v{font-size:10px;line-height:1;bottom:5px}
.wgw-root .wgw-game .wgw-rt.w2{padding:0 5px 5px 0}
.wgw-root .wgw-game .duo-strip{flex:none}
.wgw-root .wgw-game.compact .wgw-hud{padding:2px 6px 0}
.wgw-game.compact .wg-rules{font-size:12.5px;line-height:15px;padding:2px}
.wgw-root .wgw-game.compact .wgw-status{min-height:24px;font-size:12px;padding:2px 4px}
.wgw-root .wgw-game.compact .wgw-rack{padding:4px}
.wgw-root .wgw-game.compact .wgw-rt,.wgw-root .wgw-game.compact .wgw-rslot{height:40px}
.wgw-root .wgw-game.compact .wgw-preview{min-height:19px;height:19px;font-size:12px}
.wgw-root .wgw-game.compact .wgw-ctl{padding:4px 6px 0}
.wgw-root .wgw-game.compact :is(.wgw-ctl,.wgw-sub) button{min-height:40px;font-size:11.5px;padding:0 2px}
.wgw-root .wgw-game.compact .wgw-sub{padding:0 6px}
.wgw-root .wgw-game .wg-key{font-size:12px;gap:clamp(6px,3vw,18px)}
.wgw-game .wgw-cell.drop{outline:2px solid #ffe097;outline-offset:-2px}
body .wgw-drag.wg-aim{margin:0;border-radius:3px;outline:2px solid #fff3bb;box-shadow:0 1px 6px #080d1baa;font-size:clamp(14px,4.6vw,22px)}
.wgw-root .wgw-game .wgw-cell:has(.pend){touch-action:none}
`
    let ruleBar, lookupId, lookupState, fetchedRules
    const validBits=x=>[0,1,3,5,7,8,9,11,13,15].includes(x)
    function paintRules(){
      if(!st||!ruleBar||view!=='game')return
      const id=st.id
      let bits=wordBits()
      if(!validBits(bits)&&st.online&&!st.team){
        if(lookupId!==id){
          lookupId=id;lookupState='loading';fetchedRules=null
          const done=d=>{
            if(id!==lookupId)return
            fetchedRules=d?.games?.find(g=>g.id===id)?.word_rules
            lookupState='done'
            if(st?.id===id&&view==="game")render()
          }
          Promise.resolve().then(()=>net().list()).then(done,()=>done(null))
        }
        bits=fetchedRules
      }
      const key=validBits(bits)?String(bits):lookupState==='loading'?'loading':'unknown'
      if(ruleBar.dataset.bits===key)return
      ruleBar.dataset.bits=key
      const short=!validBits(bits)?(key==='loading'?'Checking match rules…':'Quiz rules unknown · Stay in the app'):
        !(bits&1)?'Quiz off · No exit penalty':((bits&2?'10s':'Untimed')+' rare-word quiz · '+(bits&4?'Leave mid-quiz and you lose':'No exit penalty'))
      const details=!validBits(bits)?'The rules could not be verified. Stay in the app during a quiz to avoid a loss.':
        !(bits&1)?'Rare-word quizzes are off. Leaving the app carries no penalty.':
        'Rare words trigger a definition quiz. '+(bits&2?'You have 10 seconds per question. ':'There is no timer. ')+(bits&4?'Leaving the app during a quiz loses the game.':'Leaving the app carries no penalty.')
      const label=(bits&8?'One Guess · ':'')+short
      const explanation=(bits&8?'The score is a preview. If any word is invalid, you score zero and lose your turn. ':'')+details
      ruleBar.disabled=key==='loading'
      ruleBar.textContent=label
      ruleBar.setAttribute('aria-expanded','false')
      ruleBar.onclick=()=>{
        const open=ruleBar.getAttribute('aria-expanded')!=='true'
        ruleBar.textContent=open?explanation:label
        ruleBar.setAttribute('aria-expanded',String(open))
      }
    }
    function aimAt(ev){
      const x=ev.clientX,y=ev.clientY-drag.lift
      // Preserve rack reordering and returns. Keep the bottom row reachable in the gap.
      if(!zoomed&&drag.lift){
        const rackHit=targetAt(x,ev.clientY)
        if(rackHit?.kind==='rack')return rackHit
      }
      const hit=targetAt(x,y)
      if(zoomed||hit||!boardEl)return hit
      // Include the thin grid lines. Both preview and release use this same hit test.
      const b=boardEl.getBoundingClientRect()
      const col=Math.floor((x-b.left-2.5)/(cellPx+1)),row=Math.floor((y-b.top-2.5)/(cellPx+1))
      if(row<0||row>=N||col<0||col>=N)return null
      const i=row*N+col
      return {kind:'cell',i,el:cells[i]}
    }
    function bonus(i){
      if(!PREM_LABEL[W.PREMIUM[i]] || !fxFlair() || document.hidden || root.hidden)return
      // Keep the placement cue inside its square, including at the board edge.
      cells[i]?.querySelector('.wgw-tile.pend')?.animate(
        [{boxShadow:'inset 0 0 0 2px #fff6d8'},{}],{duration:280,easing:'ease-out'})
    }

    // Four seats in play order. Teams are {0,2} and {1,3}.
    let watching=false, peek, owner, teamButton, teamNames, chatTick, watchUser, listTick
    function uid(){return global.WBW_SB?.session()?.user?.id}
    function leaveTeams(){
      clearInterval(watchUser);clearTimeout(listTick);clearInterval(chatTick)
      watching=false;owner=null;openEpoch++;pollEpoch++;stopPoll();busy=false
      if(activeQuiz)activeQuiz.cancel?.()
      closeModal();st=null;rackFromStateEmpty();view='lobby';chList=null;render()
    }
    function rackFromStateEmpty(){if(rackEl)rackEl.replaceChildren();if(teamNames)teamNames.replaceChildren();pend=[];order=[];sel=-1;swapMode=false;msg=null}
    async function teamCall(op,id,data){
      const sb=global.WBW_SB, who=owner
      for(let i=0;i<2;i++){
        if(!who||uid()!==who||owner!==who)throw Error('session')
        const r=await fetch(sb.url+'/functions/v1/words-team',{method:'POST',headers:{apikey:sb.anonKey,Authorization:'Bearer '+sb.session().access_token,'Content-Type':'application/json'},body:JSON.stringify({...data,id,op})})
        if(!i&&r.status===401&&uid()===who){await sb.refresh();continue}
        const x=await r.json()
        if(uid()!==who||owner!==who)throw Error('session')
        if(!r.ok)throw Error(x.message||'session')
        if(['start','move','resign'].includes(op)||x?.resigned)global.WBW_ARCADE_ALERTS?.refresh()
        return x
      }
    }
    function pairError(e){
      return ({ab_rate:'Too many requests. Try again later.',ab_blocked:'A player block prevents this.',ab_stale:'Match changed. Refresh to see it.',session:'Sign in again to continue.'})[e.message]||'Couldn’t connect. Try again.'
    }
    function pairDoor(modes){
      const card=btn('wgw-card duo-door','',()=>teams())
      const copy=el('span','')
      copy.append(el('span','n','Team match'),el('span','d','Four players · Two teams'))
      card.append(mark('team'),copy);modes.append(card)
    }
    function duoShell(back,title){
      if(modal.dataset.k==='over'||modal.dataset.k==='plays')closeModal()
      clearTimeout(listTick);clearInterval(chatTick);stopPoll();pollEpoch++;openEpoch++
      lobby.classList.remove('wg-menu');view='pairs';game.style.display='none';lobby.style.display='';lobby.replaceChildren();lobby.scrollTop=0
      const head=el('div','duo-head')
      head.append(btn('wgw-hbtn',back?'‹ Matches':'‹ Words',back?()=>teams():leaveTeams),el('strong','',title))
      lobby.append(head)
      return openEpoch
    }
    function teams(target,direct=false){
      if(activeQuiz||busy)return
      const epoch=duoShell(false,'2v2 Words')
      if(!uid()){lobby.append(el('p','','Sign in to play with a team.'));return}
      if(owner&&uid()!==owner)return leaveTeams()
      owner=uid();clearInterval(watchUser)
      watchUser=setInterval(()=>{if(owner&&owner!==uid())leaveTeams()},800)
      if(direct && target){
        const me=owner
        lobby.append(el('p','duo-note','Opening match…'))
        return teamCall('view',target).then(v=>{
          if(epoch!==openEpoch||root.hidden||uid()!==me)return
          if(v?.team&&v.id===target)openOnline(v)
          else teams()
        }).catch(()=>{if(epoch===openEpoch&&!root.hidden&&uid()===me)teams()})
      }
      const items=el('div',''),note=el('p','duo-note','Loading matches…')
      const top=el('div','duo-actions')
      top.append(btn('wgw-btn pri','New match',setupPair),btn('wgw-hbtn','Refresh',()=>teams()))
      lobby.append(top,note,items)
      let locked=false,seq=0,prev=''
      async function read(){
        if(epoch!==openEpoch||root.hidden||locked)return
        const ticket=++seq
        try{
          const rows=await teamCall('list')
          if(epoch!==openEpoch||ticket!==seq)return
          if(prev!==JSON.stringify(rows)){
            prev=JSON.stringify(rows);items.replaceChildren()
            const mine=g=>g.status==='active'&&g.players[g.ply%4]===owner
            const priority=g=>g.id===target?0:mine(g)?1:g.status==='waiting'&&!g.ready.includes(owner)?2:3
            for(const g of rows.slice().sort((a,b)=>priority(a)-priority(b))){
              const box=el('section','duo-box'),waiting=g.status==='waiting',host=g.host===owner,ready=g.ready.includes(owner)
              const turn=g.ply%4
              const heading=waiting?(ready?g.ready.length+' of 4 ready':'Invite from '+g.names[0]):g.status==='active'?(g.players[turn]===owner?'Your turn':g.names[turn]+'’s turn'):g.winner===-1?'Draw':(g.winner?'Teal':'Gold')+' won'
              if(mine(g)||waiting&&!ready){
                box.style.borderColor='#f0c36d'
                box.style.background='linear-gradient(110deg,#233956,#142239)'
              }
              box.append(el('strong','duo-label',heading))
              const rows=el('div','duo-roster')
              for(const side of [0,1]){
                const col=el('div',side?'duo-teal':'duo-gold')
                if(!waiting||!g.randomize)col.append(el('strong','duo-label',side?'Teal':'Gold'))
                for(const i of [side,side+2])col.append(el('div','duo-name',g.players[i]===owner?'You':g.names[i]))
                rows.append(col)
              }
              box.append(rows)
              if(waiting)box.append(el('div','duo-note',[(g.randomize?'Random teams · ':'')+'24h per turn',g.rules&8?'One Guess · Invalid word loses turn':'',g.rules&1?'Rare words on':'Rare words off',g.rules&2?'10 seconds':'',g.rules&4?'Leave app during quiz = loss':''].filter(Boolean).join(' · ')))
              const actions=el('div','duo-actions')
              function action(label,op,allowed=true,alt=false){
                const b=btn(alt?'wgw-hbtn':'wgw-btn pri',label,async()=>{
                  if(locked||epoch!==openEpoch)return
                  locked=true;seq++;b.disabled=true;clearTimeout(listTick)
                  try{
                    const r=await teamCall(op,g.id)
                    if(epoch!==openEpoch)return
                    if(op==='view'||op==='start'){
                      const v=op==='start'?await teamCall('view',g.id):r
                      if(epoch===openEpoch&&!root.hidden){
                        openOnline(v)
                        if(st?.team&&st.id===g.id&&global.WBW_GAME_MAIL?.take('pair',g.id))teamChat()
                      }
                    }else teams()
                  }catch(e){if(epoch===openEpoch){b.disabled=false;locked=false;note.textContent=pairError(e);lobby.scrollTop=0}}
                })
                b.disabled=!allowed;actions.append(b)
              }
              if(!waiting)action(g.status==='finished'?'View board':mine(g)?'Play your turn':'View board','view')
              else{
                if(host)action('Start match','start',g.ready.length===4)
                else if(!ready)action('Accept','accept')
                action(host?'Cancel':ready?'Withdraw':'Decline',host?'cancel':'decline',true,true)
              }
              box.append(actions);items.append(box)
              if(target===g.id){
                target=null
                if(waiting)box.scrollIntoView({block:'nearest'})
                else if(g.status==='active')actions.firstElementChild.click()
              }
            }
          }
          note.textContent=rows.length?'':'Invite three players to start a match.'
        }catch(e){if(epoch===openEpoch)note.textContent=pairError(e)}
        if(epoch===openEpoch&&!locked)listTick=setTimeout(read,12000)
      }
      read()
    }
    function setupPair(){
      const epoch=duoShell(true,'New 2v2 match')
      const seats=[{id:owner,display_name:'You'},null,null,null]
      const grid=el('div','duo-roster'),shuffle=el('input'),line=el('label','duo-random rare-row','Randomize teams at start')
      shuffle.type='checkbox';line.append(shuffle)
      const input=el('input','duo-input'),options=el('div','duo-options'),note=el('div','duo-note')
      input.type='search';input.autocomplete='off';input.maxLength=40
      let target=2,timer,seq=0
      const send=btn('wgw-btn pri duo-invite','Send invites',async()=>{
        if(send.disabled||epoch!==openEpoch)return
        send.disabled=true;grid.inert=true;shuffle.disabled=true
        try{
          await teamCall('create',null,{players:seats.slice(1).map(x=>x.id),random:shuffle.checked,rules:matchBits(prefs)})
          if(epoch===openEpoch)teams()
        }catch(e){if(epoch===openEpoch){note.textContent=pairError(e);grid.inert=false;shuffle.disabled=false;send.disabled=false}}
      })
      function draw(){
        grid.replaceChildren();seq++;options.replaceChildren();input.value='';input.hidden=target<0
        input.placeholder=shuffle.checked?'Find a player':target===2?'Find your teammate':'Find an opponent'
        input.setAttribute('aria-label',input.placeholder)
        for(const side of [0,1]){
          const col=el('div',shuffle.checked?'duo-neutral':side?'duo-teal':'duo-gold')
          col.append(el('strong','duo-label',shuffle.checked?'Players':side?'Teal':'Gold'))
          for(const i of [side,side+2]){
            const user=seats[i]
            const name=user?(user.display_name||user.username):shuffle.checked?'+ Player':i===2?'+ Partner':'+ Opponent'
            const b=btn('duo-spot'+(target===i?' selected':''),name,()=>{
              seats[i]=null;target=i;draw();input.focus()
            })
            if(i===0)b.disabled=true
            if(i&&user)b.append(el('span','','×'))
            col.append(b)
          }
          grid.append(col)
        }
        send.disabled=target>=0
        note.textContent='24h per turn · Shared score · Team-only racks'
      }
      shuffle.onchange=draw
      input.oninput=()=>{
        const q=input.value.trim().replace(/^@/,''),s=++seq
        clearTimeout(timer);options.replaceChildren()
        if(q.length<2)return
        timer=setTimeout(async()=>{
          if(epoch!==openEpoch||owner!==uid())return
          try{
            const list=await global.WBW_SB.rpc('search_profiles',{p_query:q,p_limit:8})
            if(epoch!==openEpoch||seq!==s||owner!==uid())return
            for(const user of list.filter(x=>x.id&&!seats.some(y=>y?.id===x.id))){
              const b=btn('duo-option',user.display_name||user.username,()=>{
                seats[target]=user;target=[2,1,3].find(i=>!seats[i])??-1;draw()
                if(target>=0)input.focus()
              })
              if(user.username&&user.username!==user.display_name)b.append(el('small','',' @'+user.username))
              options.append(b)
            }
            if(!options.children.length)options.textContent='No other players found.'
          }catch(e){if(seq===s)options.textContent=pairError(e)}
        },230)
      }
      lobby.append(grid,input,options,line);quizSettings();lobby.lastChild.querySelector('.rare-caption').textContent='Match rules'
      lobby.append(note,send);draw()
    }
    function teamChat(){
      if(!st?.team||busy||activeQuiz)return
      const id=st.id,who=st.team.names[(st.team.seat+2)%4],epoch=openEpoch
      modalArmed=false;modal.hidden=false;modal.dataset.k='team'
      const card=el('section','duo-box duo-chat'),top=el('div','duo-head'),log=el('div','duo-log'),form=el('form','duo-actions'),input=el('input','duo-input'),send=btn('wgw-hbtn','Send'),note=el('div','duo-note')
      top.append(el('strong','','Private · '+who),btn('wgw-hbtn','‹ Back',closeModal))
      send.type='submit';input.maxLength=200;input.placeholder='Message your teammate';form.append(input,send)
      card.append(top,log,form,note);modal.replaceChildren(card)
      let last=0,reading=false
      const current=()=>openEpoch===epoch&&modal.contains(card)
      async function read(){
        if(reading||!current())return
        reading=true
        try{
          const x=await teamCall('chat',id,{after:last})
          if(!current())return
          for(const m of x.messages||[]){
            log.append(el('div',m.mine?'mine':'',m.body));last=m.id
            log.scrollTop=log.scrollHeight
          }
          if(last&&log.getClientRects().length)global.WBW_GAME_MAIL?.read('pair',id,id,last,owner)
          input.disabled=send.disabled=!x.open
          note.textContent=!x.open?'Match ended.':!last?'Only you and '+who+' can read this.':''
        }catch(e){note.textContent=pairError(e)}
        finally{reading=false}
      }
      form.onsubmit=async e=>{
        e.preventDefault()
        const body=input.value.trim()
        if(!body||send.disabled||!current())return
        send.disabled=true;input.disabled=true
        try{await teamCall('send',id,{body});input.value='';await read()}
        catch(e){note.textContent=pairError(e)}
        finally{send.disabled=input.disabled=false}
      }
      read();chatTick=setInterval(read,4500)
    }
    style.textContent+=".wgw-root .wgw-modal[data-k=\"plays\"]{padding:clamp(6px,2.4vw,18px);background:#060c19dc;touch-action:pan-y}\n.wgw-root .wg-history{width:min(100%,480px);max-height:94%;display:flex;flex-direction:column;overflow:hidden;border:1px solid #89704a;border-radius:14px;background:#132339;color:#f7eddb;text-align:left;box-shadow:0 14px 34px #0006;font:16px/1.3 var(--font-body,Georgia,serif);font-variant-numeric:tabular-nums}\n.wg-history header,.wg-actor,.wg-scored,.wg-rackbonus{display:flex;align-items:center;gap:7px}\n.wg-history header{padding:9px 12px;border-bottom:1px solid #92784a;background:linear-gradient(#223652,#14243b)}\n.wg-history header strong{margin-right:auto;font:700 19px var(--font-head,Georgia,serif);color:#ffda91}\n.wg-history header button{min-height:40px}\n.wg-history .wg-turns{overflow:auto;overscroll-behavior:contain;overflow-anchor:none;touch-action:pan-y;scrollbar-color:#7d765f #0f1c31}\n.wg-history .wg-play{padding:0;border-bottom:1px solid #34455c;margin:0}\n.wg-history .wg-play:nth-child(even){background:#101e33}\n.wg-history .wg-entry{padding:12px 14px;list-style:none}\n.wg-history summary{cursor:pointer}\n.wg-history summary::-webkit-details-marker{display:none}\n.wg-history summary .wg-actor::after{content:\"\";height:6px;width:6px;border:solid #aabbcf;border-width:0 1.5px 1.5px 0;transform:rotate(45deg);margin:-4px 1px 0 4px}\n.wg-history [open] .wg-actor::after{transform:rotate(225deg);margin-top:3px}\n.wg-history .wg-actor{color:#ffda89;margin-bottom:7px}\n.wg-history .wg-actor.wg-teal{color:#82e2d5}\n.wg-history .wg-actor strong{min-width:0;overflow-wrap:anywhere}\n.wg-history .wg-actor small,.wg-history .wg-actor span,.wg-history .wg-scored small,.wg-history .wg-skip{font:13px/1.35 system-ui;color:#b5c6dd}\n.wg-history .wg-actor small{white-space:nowrap}\n.wg-history .wg-actor span{color:inherit}\n.wg-history .wg-total{font:bold 20px/1.15 Georgia,serif;margin-left:auto}\n.wg-history .wg-scored,.wg-history .wg-rackbonus{flex-wrap:wrap;gap:4px 6px;padding:2px 0}\n.wg-history .wg-scored strong{letter-spacing:.055em;font:700 16px/1.35 Georgia,serif}\n.wg-history .wg-scored b,.wg-history .wg-rackbonus b{margin-left:auto}\n.wg-history .wg-rackbonus{color:#ffda89;font-size:15px}\n.wg-history .wg-prem{padding:3px 6px;border-radius:4px;font:700 12px/1.15 system-ui;color:#caf1ff;background:#225170}\n.wg-history .wg-prem.L3{background:#2858a0;color:white}\n.wg-history .wg-prem.W2{color:#ffdfc6;background:#753e29}\n.wg-history .wg-prem.W3{color:#fff3e9;background:#9a3525}\n.wg-history .wg-math{padding:10px 14px;background:#091629;color:#c7d6e6;font:14px/1.6 system-ui;overflow-wrap:anywhere}\n.wg-history .wg-math strong{color:#ffe1a0}\n.wg-history p.wg-skip{padding:18px;text-align:center}\n"
    function showPlayLog(){
      if(!st?.team||busy||activeQuiz||chat?.isOpen())return
      const fromResult=!modal.hidden&&modal.dataset.k==='over', wasOver=st.over
      const key=st.id
      function back(){
        closeModal()
        if(fromResult||(!wasOver&&st.over))showOver()
        else{
          if(st.over)modal.dataset.k='over'
          notesButton.focus({preventScroll:true})
        }
      }
      const card=el('section','wg-history'),head=el('header'),list=el('div','wg-turns')
      card.setAttribute('role','dialog')
      card.setAttribute('aria-label','Turn log')
      card.setAttribute('aria-modal','true')
      const close=btn('wgw-hbtn','Done',back)
      const notes=btn('wgw-link','My notes',()=>{
        closeModal()
        if(wasOver&&!fromResult)modal.dataset.k='over'
        openNotes()
      })
      notes.disabled=!noteKey()
      head.append(el('strong','','Turn log'),notes,close)
      list.tabIndex=0
      list.setAttribute('aria-label','Newest turn first')
      card.append(head,list)
      card.onkeydown=e=>{
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();back()}
      }
      modalArmed=false
      game.inert=true
      modal.hidden=false
      modal.dataset.k='plays'
      modal.replaceChildren(card)
      card.dataset.game=key
      paintPlays()
      close.focus({preventScroll:true})
    }
    function showWord(w){
      const line=el('div','wg-scored')
      line.append(el('strong','',w.word))
      for(const {kind,at} of w.bonuses||[]){
        const chip=el('span','wg-prem '+kind,PREM_LABEL[kind]+(kind[0]==='L'?' · '+w.word[at]:''))
        chip.title=({L2:'Double letter',L3:'Triple letter',W2:'Double word',W3:'Triple word'})[kind]+' on '+w.word[at]
        line.append(chip)
      }
      if(w.blanks?.length)line.append(el('small','','Blank '+w.blanks.map(j=>w.word[j]).join(', ')))
      line.append(el('b','',String(w.points)))
      return line
    }
    function mathLine(w){
      const factors=[]
      const letters=[...w.word].map((l,j)=>{
        const val=w.blanks?.includes(j)?0:W.VALUES[l]
        const k=w.bonuses.find(b=>b.at===j)?.kind
        if(k?.[0]==='W')factors.push(k[1])
        return l+' '+val+(k?.[0]==='L'?'×'+k[1]:'')
      }).join(' + ')
      return el('div','wg-equation',(factors.length?'('+letters+') × '+factors.join(' × '):letters)+' = '+w.points)
    }
    function playRow(p){
      const seat=(p.turn-1)%4,team=seat%2?'Teal':'Gold'
      const row=el(p.words.length?'details':'div','wg-play')
      const summary=el(p.words.length?'summary':'div','wg-entry')
      const label=el('div','wg-actor '+(seat%2?'wg-teal':'wg-gold'))
      label.append(el('small','','Turn '+p.turn),el('strong','',st.team.names[seat]+(seat===st.team.seat?' (you)':'')),
                   el('span','',team),el('b','wg-total','+'+p.score))
      summary.append(label)
      for(const w of p.words)summary.append(showWord(w))
      if(p.bonus){
        const rack=el('div','wg-rackbonus','Full rack')
        rack.append(el('b','','+'+p.bonus));summary.append(rack)
      }
      if(!p.words.length){
        const action=p.kind==='miss'?'Invalid word · Turn lost':p.kind==='pass'?'Passed':p.kind==='swap'?'Swapped '+p.count+(p.count===1?' tile':' tiles'):'No word played'
        summary.append(el('div','wg-skip',action))
      }
      row.append(summary)
      if(p.words.length){
        const body=el('div','wg-math')
        for(const w of p.words)if(w.bonuses)body.append(mathLine(w))
        const terms=p.words.map(w=>w.points)
        if(p.bonus)terms.push(p.bonus)
        if(terms.length>1)body.append(el('strong','',terms.join(' + ')+' = '+p.score+' points'))
        else if(!body.childElementCount)body.append(el('span','',p.score+' points'))
        row.append(body)
      }
      return row
    }
    function paintPlays(){
      const card=modal.querySelector('.wg-history')
      if(!card||!st.team||card.dataset.game!==String(st.id)){closeModal();return}
      const list=card.querySelector('.wg-turns'),entries=st.team.plays
      if(!entries?.length){
        list.replaceChildren(el('p','wg-skip',Array.isArray(entries)?'No turns yet.':'Turn history unavailable.'))
        delete list.dataset.last
        return
      }
      // Polling appends immutable turns. Preserve open rows and the reader's place.
      const last=Number(list.dataset.last||0),scroll=list.scrollTop
      if(!last)list.replaceChildren()
      const height=list.scrollHeight
      for(const p of entries)if(p.turn>last)list.prepend(playRow(p))
      list.dataset.last=entries[entries.length-1].turn
      if(scroll>1)list.scrollTop=scroll+list.scrollHeight-height
    }
    function paintTeams(){
      const t=st.team
      peek.hidden=teamButton.hidden=teamNames.hidden=!t
      if(!t)return
      peek.textContent=watching?"My rack":"Partner rack";peek.setAttribute("aria-pressed",String(watching));peek.disabled=busy||swapMode
      teamNames.replaceChildren()
      for(const side of [mySeat(),1-mySeat()]){
        const col=el('div',side?'teal':'gold')
        for(const n of [side,side+2])col.append(el('span',!st.over&&n===t.turn?'active':'',t.seat===n?'You':t.names[n]))
        teamNames.append(col)
      }
    }

    const expanded={rules:false,help:false}
    function disclosure(title,key){
      const d=el('details','wg-fold')
      d.open=expanded[key]
      d.ontoggle=()=>{expanded[key]=d.open}
      d.append(el('summary','',title));lobby.append(d)
      return d
    }
    function mark(kind){
      const paths={
        back:'M2 12L13 4L10 10.6H17L19.5 8.5L22 12L19.5 15.5L17 13.4H10L13 20Z',
        team:'M12 2L3 5v6q0 6 9 11 9-5 9-11V5zM8 9h8m-4-3v11m-4-4h8',
        friend:'M13 8a4 4 0 1 0-8 0 4 4 0 1 0 8 0M2 20a7 6 0 0 1 14 0m3-13v6m-3-3h6',
        find:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 8l-6 2-2 6 6-2z',
        rank0:'M4 10l8 5 8-5',
        rank1:'M4 7l8 5 8-5M4 13l8 5 8-5',
        rank2:'M4 4l8 5 8-5M4 10l8 5 8-5M4 16l8 5 8-5'
      }
      const icon=el('span','wg-mark')
      icon.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[kind]+'"/></svg>'
      return icon
    }
    function menuTitle(){
      lobby.classList.add('wg-menu')
      const back=btn('wg-back','',hide)
      back.setAttribute('aria-label',STR.arcade)
      back.append(mark('back'))
      lobby.append(back)
      const brand=el('h2','wg-title'),tiles=el('span','wg-tiles')
      brand.setAttribute('aria-label',STR.title)
      for(const letter of 'WORDS'){
        const tile=el('b','',letter)
        tile.append(el('small','',String(W.VALUES[letter])))
        tiles.append(tile)
      }
      brand.append(tiles,el('span','wg-line','with Generals'))
      lobby.append(brand)
    }

    function renderLobby() {
      if(view!=='lobby')return;
      lobby.textContent = '';
      menuTitle();
      if (requestedInvite) {
        const requested = chList && chList.find(g => g.id === requestedInvite);
        if (requested) lobby.appendChild(gameCard(requested));
        else if (!onOk()) lobby.appendChild(el('p', 'wgw-note wgw-bad', STR.netErr));
        else if (!chList) lobby.appendChild(el('p', 'wgw-note', 'Loading invitation…'));
        else lobby.appendChild(el('p', 'wgw-note', 'This invitation is no longer available.'));
      }
      /* ARCADEYT1: games that wait on you come first */
      var ytGames = onOk() && chList ? chList.filter(g => g.id !== requestedInvite && (activeHuman(g)||g.state==='invited')) : [];
      if (ytGames.length) {
        ytGames.forEach(function (x) { lobby.appendChild(gameCard(x)); });
      }
      if(!chList&&onOk()&&!requestedInvite)lobby.append(el('p','wgw-note','Checking your matches…'))
      var g = store.game;
      if (g && !g.over) {
        var c = btn('wgw-card', null, function () { openEpoch++;requestedInvite=null; st = g; rackFromState(); view = 'game'; ensureDict(); render(); maybeBot(); });
        var l = el('span'); l.appendChild(el('span', 'n', 'Resume bot game'));
        l.appendChild(el('span', 'd', STR.you + ' ' + g.scores[0] + ' · ' + g.players[1].tier + ' ' + g.scores[1]));
        c.appendChild(l);
        c.setAttribute('data-wg', 'resume');
      }

      const modes=el('div','wg-modes')
      lobby.append(modes)
      pairDoor(modes)
      if(onOk())renderOnline(modes)
      const rules=disclosure('Match rules','rules')
      quizSettings()
      const box=lobby.lastChild
      box.firstChild.textContent='For friends, teams and bots'
      const summary=rules.firstChild,info=el('small')
      summary.append(info)
      const update=()=>info.textContent=(prefs.oneGuess?'One Guess · ':'')+(prefs.enabled?'Rare words'+(prefs.timer?' · 10s':'')+(prefs.leave?' · Leave app during quiz = loss':''):'Rare words off')
      update();box.addEventListener('change',update);rules.append(box)
      lobby.appendChild(el('h3', '', STR.playBot)); if(c)lobby.appendChild(c);
      const tiers=el('div','wg-tiers')
      W.TIERS.forEach(function(t,i){
        const b=btn('wgw-card','',()=>startBot(t))
        const pay=rwPay(t).replace(/^win /i,'')
        b.dataset.wg='tier-'+t
        b.setAttribute('aria-label',t+', '+STR.tierDesc[t]+(pay?', win '+pay:''))
        b.append(mark('rank'+i),el('span','n',t),el('span','d',pay||STR.tierDesc[t]))
        tiers.append(b)
      })
      lobby.append(tiers)
      var rwn = rwNote(); if (rwn) lobby.appendChild(el('p', 'wgw-note wgw-rwn', rwn));   /* FIX100_ARCADEREWARD */
      if (g && !g.over) lobby.appendChild(el('p', 'wgw-note', STR.newWarn));
      if (store.best != null) lobby.appendChild(el('p', 'wgw-note', STR.best(store.best)));
      if(onOk()&&chList)renderRest();
      const guide=disclosure('How to play','help')
      var ul = el('ul', 'wgw-how'); STR.how.forEach(function (s) { ul.appendChild(el('li', '', s)); }); guide.appendChild(ul);
      var lg = el('div', 'wgw-legend');
      [['L2', '#226276'], ['L3', '#2856a1'], ['W2', '#834261'], ['W3', '#ad3a42']].forEach(function (x) {
        var s = el('span'); var i = el('i'); i.style.background = x[1]; s.appendChild(i); s.appendChild(document.createTextNode(PREM_LABEL[x[0]])); lg.appendChild(s);
      });
      guide.appendChild(lg);
    }
    /* ---------- PLAY A GENERAL (WORDSONLINE1) ---------- */
    var chList = null, chMsg = '', chBad = false, seeking = false, onState = null, soldiers = null, pickOpen = false;
    function onOk() { var n = net(); return !!(n && (global.WBW_WORDS_NET || (n.available && n.available()))) && onState !== false; }
    function why(e) { var m = String((e && e.message) || ''); var k = (/ab_[a-z_]+/.exec(m) || [])[0]; return (k && STR.errs[k]) || STR.netErr; }
    function say(m, bad) { chMsg = m || ''; chBad = !!bad; }
    function rank(g) { return g.state==='yours'?0:g.state==='invited'?1:g.state==='theirs'?2:g.state==='sent'?3:4; }
    function renderOnline(sec) {
      sec.dataset.wg='online'
      if (!seeking) {
        var f = btn('wgw-card', null, function () {
          f.disabled = true; say(STR.finding); renderLobby();
          net().seek().then(function (d) {
            if (d && d.matched && d.game && typeof d.game.id === 'string') { say(STR.matched); var oc = openCapture(); return net().view(d.game.id).then(function (v) { if (oc.current(v, d.game.id)) openOnline(v); }, function (e) { if (oc.errCurrent()) throw e; }); }
            seeking = true; say(''); return loadList();
          }).catch(function (e) { say(why(e), true); renderLobby(); });
        });
        var fl = el('span'); fl.appendChild(el('span', 'n', "Find an opponent")); fl.appendChild(el('span', 'd', 'Standard rules · Untimed quiz')); f.append(mark('find'),fl);
        f.setAttribute('data-wg', 'find'); sec.appendChild(f);
      } else {
        var sk = el('div', 'wgw-card'); sk.setAttribute('data-wg', 'seeking');
        var sl = el('span'); sl.appendChild(el('span', 'n', STR.seekingB)); sl.appendChild(el('span', 'd', STR.seekingS)); sk.appendChild(sl);
        sk.appendChild(btn('wgw-hbtn', STR.cancel, function () { net().seekCancel().then(function () { seeking = false; return loadList(); }).catch(function (e) { say(why(e), true); renderLobby(); }); }));
        sec.appendChild(sk);
      }
      var c = btn('wgw-card' + (pickOpen ? ' pri' : ''), null, function () {
        pickOpen = !pickOpen; if (pickOpen && !soldiers) net().soldiers().then(function (x) { soldiers = x; renderLobby(); }, function () { soldiers = []; say(STR.netErr, true); renderLobby(); });
        renderLobby();
      });
      var cl = el('span'); cl.appendChild(el('span', 'n', 'Challenge a friend')); cl.appendChild(el('span', 'd', STR.soldierD)); c.append(mark('friend'),cl);
      c.setAttribute('data-wg', 'soldiers'); c.setAttribute('aria-expanded', String(pickOpen)); sec.insertBefore(c,sec.children[1]);
      if (pickOpen) {
        var box = el('div', 'wgw-pick');
        if (!soldiers) box.appendChild(el('p', 'wgw-note', STR.wait));
        else if (!soldiers.length) box.appendChild(el('p', 'wgw-note', STR.noSoldiers));
        else soldiers.forEach(function (x) {
          var r = el('div', 'wgw-row'); var w = el('span', 'wgw-who');
          w.appendChild(el('b', '', String(x.name || x.username || 'General').slice(0, 40)));
          if (x.username) w.appendChild(el('span', '', '@' + String(x.username).slice(0, 40)));
          r.appendChild(w);
          var cb = btn('wgw-hbtn', STR.pickBtn, function () {
            cb.disabled = true;
            net().challenge(x.id,matchBits(prefs)).then(function () { pickOpen = false; say(STR.chSent); return loadList(); }).catch(function (e) { cb.disabled = false; say(why(e), true); renderLobby(); });
          });
          cb.setAttribute('aria-label', STR.pickBtn + ' ' + (x.name || x.username || 'General'));
          r.appendChild(cb); box.appendChild(r);
        });
        c.after(box);
      }
      if (chMsg) { var m = el('p', 'wgw-note' + (chBad ? ' wgw-bad' : ''), chMsg); m.setAttribute('role', 'status'); sec.appendChild(m); }
      if (!chList) loadList();
    }
    function renderRest() {
      var rest = chList.filter(function (x) { return x.id !== requestedInvite && !activeHuman(x) && x.state!=='invited'; });
      if (!rest.length) return;
      lobby.appendChild(el('h3', '', STR.gamesH));
      rest.forEach(function (g) { lobby.appendChild(gameCard(g)); });
    }
    function waitsOnMe(g) { return g.state === 'yours' || g.state === 'invited'; }
    function gameCard(g) {
        if(g.team){
          const me=uid(),card=btn('wgw-card wg-waiting','',()=>{if(me&&me===uid())api.openTeam(me,g.id,true)})
          const label=el('span')
          label.append(el('span','n','Team match · 2v2'),el('span','d','vs '+g.opponent_name))
          card.classList.toggle('wg-waiting',g.state==='yours')
          card.dataset.wg='ch-'+g.id
          card.append(label,el('span',g.state==='yours'?'t hot':'t',STR.st[g.state]))
          return card
        }
        var other = String(g.opponent_name || 'General').slice(0, 40);
        var c2 = el('div', 'wgw-card'); c2.setAttribute('data-wg', 'ch-' + g.id);
        var l = el('span'); l.appendChild(el('span', 'n', STR.vs + ' ' + other));
        if (g.state === 'over') l.appendChild(el('span', 'd', g.winner ? (g.winner === g.my_side ? STR.youWon : STR.youLost) : STR.drawn));
        if(g.state==='invited'||g.state==='sent')l.appendChild(el('span','d',(g.word_rules&8?'One Guess · Invalid word loses turn · ':'')+(g.word_rules&1?'Rare words'+((g.word_rules&2)?' · 10s':' · Untimed')+((g.word_rules&4)?' · Leave app during quiz = loss':''):'Rare words off')))
        c2.classList.toggle('wg-waiting',waitsOnMe(g));c2.appendChild(l);
        var right = el('span', 'wgw-mrow');
        if (g.state === 'invited') {
          right.appendChild(btn('wgw-hbtn', STR.chAccept, function () { var oc = openCapture(); net().respond(g.id, true).then(function (v) { if (oc.current(v, g.id)) openOnline(v); }, function (e) { if (oc.errCurrent()) { say(why(e), true); loadList(); } }); }));
          right.appendChild(btn('wgw-hbtn', STR.chDecline, function () { net().respond(g.id, false).then(function () { if (requestedInvite === g.id) requestedInvite=null; return loadList(); }, loadList); }));
        } else if (g.state === 'sent') {
          right.appendChild(el('span', 't', STR.st.sent));
          right.appendChild(btn('wgw-hbtn', STR.cancel, function () { net().respond(g.id, false).then(function () { if (requestedInvite === g.id) requestedInvite=null; return loadList(); }, loadList); }));
        } else {
          right.appendChild(el('span', 't' + (g.state === 'yours' ? ' hot' : ''), STR.st[g.state] || ''));
          c2.style.cursor = 'pointer'; c2.setAttribute('role', 'button'); c2.tabIndex = 0;
          var go = function () { var oc = openCapture(); net().view(g.id).then(function (v) { if (oc.current(v, g.id)) openOnline(v); }, function (e) { if (oc.errCurrent()) { say(why(e), true); renderLobby(); } }); };
          c2.addEventListener('click', go);
          c2.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
        }
        c2.appendChild(right); return c2;
    }
    // One ordinary cabinet entry may choose a single active human match. Polls,
    // invites, explicit routes and returning via Menu must never redirect.
    let opening=null,listSerial=0
    function cancelOpening(){opening=null}
    for(const event of ['pointerdown','keydown','click','wheel'])lobby.addEventListener(event,cancelOpening,true)
    function prepareOpening(){
      cancelOpening()
      if(activeQuiz||currentNote||pend.length||busy||view==='pairs')return
      const client=net()
      if(!global.WBW_WORDS_NET&&!client?.available?.())return
      if(view==='game'&&!root.hidden)return
      stopPoll();pollEpoch++;openEpoch++
      closeModal()
      st=null;rackFromStateEmpty();view='lobby'
      onState=null;chList=null;chMsg='';requestedInvite=null
      pickOpen=false;soldiers=null;seeking=false;lobby.scrollTop=0
      opening={epoch:openEpoch,user:uid()}
    }
    function activeHuman(g){return g.state==='yours'||g.state==='theirs'}
    function currentOpening(ticket){
      return ticket&&opening===ticket&&ticket.epoch===openEpoch&&ticket.user===uid()&&
        !root.hidden&&root.isConnected&&view==='lobby'&&!document.hidden&&!requestedInvite
    }
    function enterOnlyMatch(ticket){
      if(!currentOpening(ticket))return
      const active=chList.filter(activeHuman)
      if(active.length!==1||chList.some(g=>g.state==='invited'))return cancelOpening()
      const game=active[0]
      if(game.team){
        cancelOpening()
        if(ticket.user)api.openTeam(ticket.user,game.id,true)
        return
      }
      net().view(game.id).then(v=>{
        if(!currentOpening(ticket))return
        cancelOpening()
        if(v?.id===game.id&&v.status==='active')openOnline(v)
      },()=>{if(opening===ticket)cancelOpening()})
    }
    function loadList(){
      if(!onOk())return Promise.resolve()
      const seq=++listSerial,me=uid(),ticket=opening
      const current=()=>seq===listSerial&&uid()===me&&view==='lobby'&&!root.hidden
      return net().list().then(d=>{
        if(!current())return
        onState=true;seeking=!!d.seeking
        const games=new Map()
        for(const g of [...d.games,...(d.pairs||[]).filter(g=>g.team&&activeHuman(g))]){
          if(g?.id&&!games.has(g.id))games.set(g.id,g)
        }
        chList=[...games.values()].sort((a,b)=>rank(a)-rank(b))
        renderLobby()
        enterOnlyMatch(ticket)
      },()=>{
        if(!current())return
        cancelOpening();onState=false;chList=[];renderLobby()
      })
    }
    /* the lobby looks again every 10 s while looking for a general, otherwise every 30 s */
    var lobbyTick = 0, listTimer, botTimer;
    function refreshLobby() {
      if (!root.isConnected || root.hidden || document.hidden || view !== 'lobby' || !onOk() || !chList) return;
      if (!seeking && ++lobbyTick % 3) return;
      loadList();
    }
    /* WORDSOPEN1: every explicit open (openId, list tap, seek match,
       challenge accept) captures the epoch before its read; a reply
       applies only while that capture is still current and the
       cabinet is visible, and a success must name the game that was
       asked for. openOnline, hide and startBot advance the epoch,
       so any newer open, close or local start supersedes a pending
       one. */
    function openCapture() {
      var epoch = ++openEpoch;
      return {
        current: function (v, id) { return epoch === openEpoch && !root.hidden && !!v && v.id === id; },
        errCurrent: function () { return epoch === openEpoch && !root.hidden; }
      };
    }
    function openOnline(v) { if(activeQuiz)return;
      if (!v || !v.id) return;
      pollEpoch++; openEpoch++;
      requestedInvite=null;watching=false;st = fromView(v); rackFromState(); view = 'game'; msg = null; ensureDict(); render(); startPoll();
    }
    function pollVisible() {
      if (!st?.online || root.hidden || !root.isConnected || document.hidden || view !== 'game' || busy || (isMyTurn() && pend.length)) return;
      if (st.over) return stopPoll();
      refreshOnline();
    }
    function startPoll() {
      stopPoll();
      if (!root.hidden && !st.over) pollT = setInterval(pollVisible, 10000);
    }
    function stopPoll() { if (pollT) clearInterval(pollT); pollT = null; }
    function refreshOnline() {
      if (!st || !st.online) return;
      var owner = pollEpoch, id = st.id;
      (st.team?teamCall('view',id):net().view(id)).then(function (v) {
        if (owner !== pollEpoch || !st || !st.online || st.id !== id || !v || v.id !== id) return;
        if (root.hidden || view !== 'game') return;
        if (Number(v.move_no) < Number(st.moveNo)) return;
        if (st.over && v.status !== 'finished') return;
        if (v.move_no !== st.moveNo || v.status !== st.status) { var keep = st.id; st = fromView(v); if (st.id === keep) rackFromState(); if(st.team){ if(st.team.turn===st.team.seat)watching=false; global.WBW_ARCADE_ALERTS?.refresh(); } render(); }
      }, function () { });
    }

    function startBot(tier) {
      requestedInvite=null;
      openEpoch++;
      var seed = 0;
      try { var a = new Uint32Array(1); global.crypto.getRandomValues(a); seed = a[0]; } catch (e) { seed = (Date.now() ^ (Math.random() * 4294967296)) >>> 0; }
      st = W.newGame({ seed: seed || 1, players: [{ id: 'me', name: STR.you, kind: 'human' }, { id: 'bot', name: tier, kind: 'bot', tier: tier }] });
      st.rare={...prefs};store.tier = tier; save(); rackFromState(); view = 'game'; msg = null; ensureDict(); render();
    }
    function ensureDict() {
      if (d) return;
      dict().then(function (x) { d = x; render(); maybeBot(); }, function () { msg = STR.loadFail; msgBad = true; render(); });
    }

    /* ---------- game ---------- */
    var hud, sideA, sideB, bagEl, statusEl, wrap, boardEl, cells = [], prevEl, rackEl, ctl, sub, bShuffle, bRecall, bSwap, bPass, bPlay, bZoom, bResign, chat = null;
    /* ARCADECHAT1: the shared Arcade chat (arcade-chat.*.js); online games only, never against a bot */
    function ensureChat() {
      if (chat || !sub || !global.WBW_ARCADE_CHAT || !net().chatList) return;
      chat = global.WBW_ARCADE_CHAT.create({ host: game, btnClass: 'wgw-link', title: function () { return st && st.online ? seatName(1 - mySeat()) : ''; },
        rpc: function (n, a) { var x = net(); return n === 'arcade_chat_list' ? x.chatList(a.p_game, a.p_after) : x.chatSend(a.p_game, a.p_body); } });
      sub.insertBefore(chat.button, bResign);
    }
    // The notebook is deliberately separate from game state, moves and chat.
    let notesButton, noteTimer, currentNote, previousSheet
    style.textContent += `
    .wgw-root .wgw-hud .wg-notes{display:flex;align-items:center;justify-content:center;min-height:40px;min-width:44px;padding:0 6px;letter-spacing:.04em;font-size:13px}
    .wgw-root .wg-notes.filled{border-color:#f1cd77;box-shadow:inset 0 -3px #dcb55b}
    .wgw-root .wgw-modal[data-k="notes"]{justify-content:flex-start;overflow:auto;overscroll-behavior:contain;padding:clamp(8px,4vh,42px) 12px 8px;touch-action:pan-y}
    .wgw-root .wg-paper{display:flex;flex-direction:column;gap:10px;width:min(100%,460px);background:#14243b;border:1px solid #8a7347;box-shadow:0 10px 35px #02061199;border-radius:15px;padding:14px;box-sizing:border-box;text-align:left}
    .wg-paper header,.wg-paper footer{display:flex;align-items:center;justify-content:space-between;gap:10px}
    .wg-paper strong{font:700 19px var(--font-head,Georgia);color:#ffe3a1}
    .wg-paper small{color:#c7d4e4;font:14px/1.3 system-ui}
    .wgw-root .wg-paper textarea{display:block;width:100%;height:clamp(100px,25dvh,245px);background:#0b1424;color:#fff2cd;border-radius:9px;border:1px solid #526887;padding:12px;resize:none;box-sizing:border-box;touch-action:pan-y;overflow:auto;user-select:text;-webkit-user-select:text;-webkit-touch-callout:default;font:17px/1.5 system-ui;letter-spacing:normal;text-transform:none}
    .wg-paper textarea:focus{outline:1px solid #f5ce77}
    .wg-paper textarea::placeholder{color:#99a9be}
    .wg-paper .wgw-hbtn{min-height:42px}
    .wg-paper [role=status]{font-size:13px}
    `
    function noteKey(){
      if(!st || view!=='game'||root.hidden)return ''
      const user=uid()
      if(st.online&&(!user||!st.id))return ''
      if(!st.online&&!st.seed)return ''
      return 'wbw_words_notes_v1:'+(user||'local')+':'+(st.online?(st.team?'team:':'match:')+st.id:'bot:'+st.seed)
    }
    function markNotes(){
      const k=noteKey()
      if(!notesButton)return
      notesButton.textContent=st.team?'LOG':'NOTES'
      notesButton.setAttribute('aria-label',st.team?'Turn log':'Notes for this game')
      notesButton.disabled=st.team?busy:!k
      if(st.team){notesButton.classList.remove('filled');return}
      let filled=false
      try{filled=!!k&&!!localStorage.getItem(k)}catch{}
      notesButton.classList.toggle('filled',filled)
    }
    function resetNotes(){
      clearInterval(noteTimer)
      currentNote=null
      game.inert=false
    }
    function openNotes(){
      const k=noteKey()
      if(!k||!modal.hidden||activeQuiz||chat?.isOpen())return
      previousSheet=modal.dataset.k
      currentNote=k
      game.inert=true
      modalArmed=false;modal.hidden=false;modal.dataset.k='notes'
      const paper=el('section','wg-paper'),head=el('header'),foot=el('footer')
      const field=el('textarea'),status=el('small'),count=el('small')
      paper.setAttribute('role','dialog');paper.setAttribute('aria-label','Game notes');paper.setAttribute('aria-modal','true')
      const done=btn('wgw-hbtn','Done',finishNotes)
      head.append(el('strong','','Game notes'),done)
      field.setAttribute('aria-label','Private game notes');field.placeholder='Words to try, tiles to watch…';field.maxLength=4000
      status.setAttribute('role','status')
      foot.append(status,count)
      paper.append(head,el('small','','Only you · Stored on this device for this game.'),field,foot)
      modal.replaceChildren(paper)
      const countText=()=>count.textContent=field.value.length+' / 4000'
      let failed=false
      try{field.value=localStorage.getItem(k)||'';status.textContent=field.value?'Saved':'Saves as you type'}
      catch{field.readOnly=true;status.textContent='Storage unavailable.'}
      countText()
      function finishNotes(){
        if(failed&&!global.confirm('This note could not be saved. Close anyway?'))return
        closeModal()
        if(previousSheet)modal.dataset.k=previousSheet
        markNotes()
        if(st?.over&&!previousSheet)showOver()
        else notesButton.focus({preventScroll:true})
      }
      function valid(){
        if(currentNote===k&&root.isConnected&&noteKey()===k)return true
        if(currentNote===k)closeModal()
        return false
      }
      field.oninput=()=>{
        if(!valid())return
        countText()
        try{
          if(field.value.length)localStorage.setItem(k,field.value)
          else localStorage.removeItem(k)
          failed=false;status.textContent='Saved';markNotes()
        }catch{failed=true;status.textContent='Not saved. Copy your note.'}
      }
      paper.onkeydown=e=>{
        e.stopPropagation()
        if(e.key==='Escape'){e.preventDefault();finishNotes()}
        if(e.key==='Tab'){e.preventDefault();(e.target===field?done:field).focus()}
      }
      noteTimer=setInterval(valid,400)
      field.focus({preventScroll:true})
    }

    function buildGame() {
      game.textContent = ''; cells = [];
      hud = el('div', 'wgw-hud');
      hud.appendChild(btn('wgw-hbtn', STR.menu, function () { if(st.team)return teams();view = 'lobby'; stopPoll(); chList = null; render(); }));
      var sc = el('div', 'wgw-score'); sideA = el('div', 'wgw-side'); sideB = el('div', 'wgw-side'); sc.appendChild(sideA); sc.appendChild(sideB);
      hud.appendChild(sc);
      bagEl = el('div', 'wgw-bagc'); hud.appendChild(bagEl);
      notesButton=btn('wgw-hbtn wg-notes','NOTES',()=>st.team?showPlayLog():openNotes())
      notesButton.setAttribute('aria-label','Notes for this game')
      hud.appendChild(notesButton)
      game.appendChild(hud);teamNames=el('div','duo-strip');teamNames.hidden=true;game.append(teamNames);
      ruleBar=el('button','wg-rules');ruleBar.type='button';ruleBar.setAttribute('aria-live','polite');game.append(ruleBar);
      statusEl = el('div', 'wgw-status'); statusEl.setAttribute('role', 'status'); statusEl.setAttribute('aria-live', 'polite'); game.appendChild(statusEl);
      wrap = el('div', 'wgw-boardwrap'); boardEl = el('div', 'wgw-board');
      for (var i = 0; i < N * N; i++) {
        var p = W.PREMIUM[i], c = el('div', 'wgw-cell' + (p ? ' ' + p : '') + (i === W.CENTER * N + W.CENTER ? ' ST' : ''));
        c.setAttribute('data-i', i);
        if (p) c.appendChild(el('span', 'pl', PREM_LABEL[p]));
        boardEl.appendChild(c); cells.push(c);
      }
      wrap.appendChild(boardEl); game.appendChild(wrap);
      const key=el('div','wgw-grow wg-key')
      for(const [p,label] of Object.entries(PREM_LABEL)){
        const item=el('span','')
        item.append(el('b',p,label),p[0]==='L'?'Letter':'Word')
        key.append(item)
      }
      game.append(key)
      prevEl = el('div', 'wgw-preview'); game.appendChild(prevEl);
      rackEl = el('div', 'wgw-rack'); game.appendChild(rackEl);
      ctl = el('div', 'wgw-ctl');
      /* one button is SHUFFLE with an empty board selection and RECALL once tiles are down (CANCEL in swap mode) */
      bShuffle = btn('wgw-btn', STR.shuffle, function () { if (swapMode) onShuffle(); else if (pend.length) onRecall(true); else onShuffle(); });
      bRecall = bShuffle; bSwap = btn('wgw-btn', STR.swap, onSwap);
      bPass = btn('wgw-btn', STR.pass, onPass); bPlay = btn('wgw-btn pri', STR.play, onPlay);
      [bShuffle, bSwap, bPass, bPlay].forEach(function (b) { ctl.appendChild(b); });
      game.appendChild(ctl);
      sub = el('div', 'wgw-sub');
      bZoom = btn('wgw-link', STR.zoom, function () { zoomed = !zoomed; zoomCell = 0; layout(); render(); if (zoomed) zoomFocus(); });
      bResign = btn('wgw-link', STR.resign, onResign);
      teamButton=btn('wgw-link','Private',teamChat)
      peek=btn('wgw-link duo-peek','Partner rack',()=>{if(!busy&&!swapMode){watching=!watching;sel=-1;render()}})
      sub.append(bZoom,peek,teamButton); sub.appendChild(bResign); game.appendChild(sub);
      ensureChat();
      boardEl.addEventListener('pointerdown', onBoardDown);
      wrap.addEventListener('touchstart', onPinchStart, { passive: false });
      wrap.addEventListener('touchmove', onPinchMove, { passive: false });
      wrap.addEventListener('touchend', onPinchEnd); wrap.addEventListener('touchcancel', onPinchEnd);
      rackEl.addEventListener('pointerdown', onRackDown);
      if(ro)for(const item of [hud,teamNames,ruleBar,statusEl,rackEl,ctl,sub])ro.observe(item)
    }
    var cellPx = 26, fitCell = 26, maxCell = 60, zoomCell = 0;
    function layout() {
      if (!boardEl) return;
      const gh=game.clientHeight,w=game.clientWidth-12
      if(!gh||w<=0)return
      game.classList.toggle('compact',gh<610)
      let used=0
      for(const ch of game.children){
        if(ch===wrap||ch===chat?.panel||ch.classList.contains('wgw-grow'))continue
        used+=ch.getBoundingClientRect().height
      }
      const hAvail=Math.floor(gh-used-4)
      const fit=Math.max(12,Math.min(44,Math.floor((Math.min(w,hAvail)-5)/N)-1))
      fitCell = fit; maxCell = Math.max(44, Math.round(fit * 2.4));
      cellPx = zoomed ? Math.max(fit + 1, Math.min(maxCell, zoomCell || Math.max(38, Math.round(fit * 1.6)))) : fit;
      var boardPx = N * (cellPx + 1) + 1 + 4;
      boardEl.style.gridTemplateColumns = 'repeat(' + N + ',' + cellPx + 'px)';
      boardEl.style.gridAutoRows = cellPx + 'px';
      boardEl.style.width = boardPx + 'px';
      boardEl.style.fontSize = Math.round(cellPx * 0.6) + 'px';
      wrap.classList.toggle('zoomed', zoomed);
      var fitPx = N * (fit + 1) + 1 + 4;
      wrap.style.width = Math.min(fitPx, w) + 'px';
      /* zoomed: the board window takes only the height measured above the rack, so the rack and buttons stay on screen (ZOOMPIN1) */
      var hZ = hAvail;
      wrap.style.height = (zoomed ? Math.min(boardPx, Math.max(fitPx, Math.floor(hZ))) : fitPx) + 'px';
      boardEl.style.setProperty('--wg-premium', Math.max(8, Math.round(cellPx * 0.39)) + 'px');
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
      if(currentNote&&noteKey()!==currentNote)closeModal()
      markNotes()
      var me = mySeat(), op = 1 - me;
      sideA.textContent = ''; sideB.textContent = '';
      paintRules();paintTeams();sideA.appendChild(el('small', '', st.team?seatName(me):STR.you)); scoreEls[me] = el('b', '', String(st.scores[me])); sideA.appendChild(scoreEls[me]);
      sideB.appendChild(el('small', '', seatName(op))); scoreEls[op] = el('b', '', String(st.scores[op])); sideB.appendChild(scoreEls[op]);
      sideA.classList.toggle('on', !st.over && st.turn === me); sideB.classList.toggle('on', !st.over && st.turn === op);
      bagEl.textContent = ''; bagEl.appendChild(document.createTextNode(STR.bag)); bagEl.appendChild(el('b', '', String(st.online ? st.bagCount : st.bag.length)));
      /* board */
      var lastSet = {}; if (st.last && st.last.cells) st.last.cells.forEach(function (i) { lastSet[i] = 1; });
      var pendAt = {}; pend.forEach(function (p, k) { pendAt[p.r * N + p.c] = k; });
      for (var i = 0; i < N * N; i++) {
        var c = cells[i];
        var cell = st.board[i], pk = pendAt[i];
        var sig = cell ? 'B' + cell.l + (cell.b ? 1 : 0) + (lastSet[i] ? 'L' : '') : pk != null ? 'P' + pend[pk].l + (pend[pk].blank ? 1 : 0) + ':' + pk : '';
        if (c.__sig === sig && drag?.src.el.parentNode !== c) continue;   /* ARCADEFX1: unchanged: keep the tile (and any motion on it) */
        var old = c.querySelector('.wgw-tile');
        c.__sig = sig; if (old) c.removeChild(old);
        var pl = c.querySelector('.pl');
        if (cell) { c.appendChild(tileEl(cell.l, cell.b, W.VALUES[cell.l], lastSet[i] ? 'last' : '')); if (pl) pl.style.visibility = 'hidden'; }
        else if (pendAt[i] != null) { var p = pend[pendAt[i]]; var t = tileEl(p.l, p.blank, W.VALUES[p.l], 'pend'); t.setAttribute('data-p', pendAt[i]); c.appendChild(t); if (pl) pl.style.visibility = 'hidden'; }
        else if (pl) pl.style.visibility = '';
      }
      /* rack */
      rackEl.textContent = '';
      rackEl.classList.toggle('duo-look',!!st.team&&watching);
      (st.team&&watching?st.team.partner.map(L=>({L})):order).forEach(function (t, k) {
        var b = el('button', 'wgw-rt' + (t.L !== '?' && W.VALUES[t.L] >= 10 ? ' w2' : '') + (k === sel ? ' sel' : '') + (swapMode && swapSel[t.id] ? ' mark' : ''));
        b.type = 'button'; b.setAttribute('data-k', k);
        b.setAttribute('aria-label', t.L === '?' ? 'blank' : t.L);
        b.appendChild(document.createTextNode(t.L === '?' ? '' : t.L));
        if (t.L !== '?') b.appendChild(el('span', W.VALUES[t.L] >= 10 ? 'v v2' : 'v', String(W.VALUES[t.L])));
        b.disabled=!!st.team&&watching;rackEl.appendChild(b);
      });
      for (var e = 0; !watching && e < pend.length; e++) rackEl.appendChild(el('div', 'wgw-rslot'));
      /* preview + status */
      const earned=prevEl.querySelector('.wg-earned')
      prevEl.textContent = '';
      if(earned&&!pend.length&&!swapMode&&!st.over&&earned.dataset.match===String(st.online?st.id:st.seed))prevEl.append(earned)
      var pv = preview(), mine = isMyTurn(), blind=oneGuess();
      if (!blind && pv && pv.words) pv.words.forEach(function (w) {
        var bad = d && !d.has(w.w); var s = el('span', bad ? 'bad' : ''); s.appendChild(document.createTextNode(w.w)); if (!bad) s.appendChild(el('b', '', String(w.s))); prevEl.appendChild(s);
      });
      if (pv && pv.ok && pv.bingo) { var bs = el('span'); bs.appendChild(document.createTextNode('+' + W.BINGO)); prevEl.appendChild(bs); }
      var text, bad = false;
      if (msg) { text = msg; bad = msgBad; }
      else if (!d) text = STR.loading;
      else if (st.over) text = (st.winner === -1 ? STR.draw : st.winner === me ? STR.win : STR.lose) + ' · ' + STR.final(st.scores[me], st.scores[1 - me]);
      else if (swapMode) text = st.online ? (st.bagCount < W.SWAP_MIN_BAG ? STR.swapBag : STR.swapPick) : (st.bag.length < W.SWAP_MIN_BAG ? STR.swapBag : STR.swapPick);
      else if (pv && !pv.ok) { text = errText(pv.err); bad = true; }
      else if(blind&&pend.length&&mine&&!busy)text='One Guess · An invalid word costs your turn.'
      else if(st.team&&watching)text=st.team.names[(st.team.seat+2)%4]+' · Read only';
      else if(!pend.length && st.last?.miss){
        const own=st.team?(st.moveNo+3)%4===st.team.seat:st.last.seat===me
        text=own?'Invalid word. You lost this turn.':lastText()+(mine?' Your turn.':'')
        bad=own
      }
      else if(st.team&&!mine)text=st.team.names[st.team.turn]+'’s turn';
      else if(st.team&&!pend.length)text=STR.chYourTurn;
      else if (!mine) text = st.online ? STR.waiting(seatName(1 - me)) : STR.thinking(seatName(1));
      else if (!pend.length) text = lastText() || STR.yourTurn;
      else text = '';
      statusEl.textContent = text || ' '; statusEl.classList.toggle('bad', bad);
      statusEl.classList.toggle('duo-move',!!st.team && mine && !busy && !pend.length && !swapMode && !msg && !!d);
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
      if(st.team&&watching)bShuffle.disabled=true;bResign.disabled = st.over || busy; bResign.hidden = !!st.over;
      ensureChat(); if (chat) chat.setGame(st.online&&!st.team ? st.id : null);
      if (!pinch && (!ro || !wrap.style.width || game.dataset.mode!==String(!!st.team))) layout(); game.dataset.mode=String(!!st.team);   /* ZOOMPIN1: the status line can change height */
      fxAfter();   /* ARCADEFX1 */
      if(!modal.hidden&&modal.dataset.k==='plays')paintPlays()
      else if (st.over&&!currentNote) showOver();
    }

    function fxAfter() {
      var gk = st.online ? 'o' + st.id : 's' + st.seed, L = st.last, lk = L ? st.moveNo + ':' + L.seat + ':' + (L.cells || []).join(',') : '';
      var sc = st.scores.slice();
      if (fxGame !== gk) { fxGame = gk; fxLast = lk; fxScores = sc; fxLive = st.over ? null : gk; fxEnd = st.over ? gk : null; return; }   /* opening a game: no replay */
      if (!st.over) fxLive = gk;
      if (lk === fxLast) { fxScores = sc; return; }
      fxLast = lk; var was = fxScores || sc; fxScores = sc;
      if (L && sc[L.seat] > was[L.seat] && fxFlair() && !document.hidden && !root.hidden) {
        scoreEls[L.seat]?.animate([{color:'#ffda8d'},{}],{duration:450,easing:'ease-out'});
      }
    }

    function errText(e) {
      if (!e) return '';
      if (e.indexOf('word:') === 0) return STR.err.word(e.slice(5));
      return STR.err[e] || e;
    }
    function lastText() {
      var l = st.last; if (!l) return '';
      var who = st.team?st.team.names[(st.moveNo+3)%4]:l.seat === mySeat() ? null : seatName(l.seat);
      if (l.resign) return STR.resigned(who || STR.you);
      if(l.miss)return (who||STR.you)+' lost a turn on an invalid word.';
      if (l.pass) return who ? STR.passed(who) : '';
      if (l.swap) return who ? STR.swapped(who, l.swap) : '';
      var word = (l.words && l.words[0]) || '';
      return who ? STR.played(who, word, l.score) : STR.youPlayed(word, l.score);
    }
    function render() {
      if(view==='pairs')return;
      if (view === 'lobby') { if (chat) { chat.hide(); chat.setGame(null); } lobby.style.display = ''; game.style.display = 'none'; renderLobby(); return; }
      lobby.classList.remove('wg-menu');lobby.style.display = 'none'; game.style.display = 'flex'; renderGame();
    }

    /* ---------- placing ---------- */
    function placeAt(k, i) {
      var t = order[k]; if (!t) return;
      var r = Math.floor(i / N), c = i % N;
      if (st.board[i] || pend.some(function (p) { return p.r === r && p.c === c; })) return;
      if (t.L === '?') { askBlank(function (L) { order.splice(k, 1); pend.push({ r: r, c: c, l: L, blank: true, id: t.id }); sel = -1; msg = null; render(); bonus(i); }); return; }
      order.splice(k, 1); pend.push({ r: r, c: c, l: t.L, blank: false, id: t.id }); sel = -1; msg = null;
      render(); keepInView(i); bonus(i);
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
    function onBoardTap(i) { if(st?.team&&(!isMyTurn()||busy))return;
      if (!st || st.over || swapMode || pinch || Date.now() - pinchEnd < 400) return;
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
      if (!msg && (sel === k || sel < 0)) {
        const tile = rackEl.children[k];
        if (!tile || !order[k]) return;
        sel = sel === k ? -1 : k;
        tile.classList.toggle('sel', sel === k);
        return;
      }
      if (sel === k) sel = -1;
      else if (sel >= 0) { var a = order[sel]; order[sel] = order[k]; order[k] = a; sel = -1; }
      else sel = k;
      msg = null; render();
    }
    /* pointer: tap or drag (rack tile -> board / rack; pending tile -> board / rack) */
    var drag = null;
    function startDrag(ev, src) {
      if(drag||pinch)return
      const gap=rackEl.getBoundingClientRect().top-boardEl.getBoundingClientRect().bottom
      const lift=zoomed?30:ev.pointerType==='touch'?Math.max(0,Math.min(45,gap+cellPx*.55)):0
      drag = { lift,target:ev.target,src: src, x0: ev.clientX, y0: ev.clientY, moved: false, ghost: null, id: ev.pointerId, over: null };
      try { ev.target.setPointerCapture(ev.pointerId); } catch (e) { }
      ev.target.addEventListener('pointermove', onMove);
      ev.target.addEventListener('pointerup', onUp, { once: true });
      ev.target.addEventListener('pointercancel', onCancel);
      ev.target.addEventListener('lostpointercapture',onCancel);
    }
    function onRackDown(ev) { if(st?.team&&(!isMyTurn()||busy))return;
      var b = ev.target.closest && ev.target.closest('.wgw-rt'); if (!b) return;
      ev.preventDefault();
      startDrag(ev, { kind: 'rack', k: +b.getAttribute('data-k'), el: b });
    }
    function onBoardDown(ev) { if(st?.team&&(!isMyTurn()||busy))return;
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
      var t = aimAt(ev);
      const snap=!zoomed&&t?.kind==='cell'&&!st.board[t.i]
      drag.ghost.classList.toggle('wg-aim',!!snap)
      if(snap){
        const r=t.el.getBoundingClientRect()
        drag.ghost.style.cssText='left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px;'
      }else{
        drag.ghost.style.cssText='left:'+ev.clientX+'px;top:'+(ev.clientY-(drag.lift||30))+'px;'
      }
      if (drag.over && (!t || t.el !== drag.over)) drag.over.classList.remove('drop');
      if (t && t.kind === 'cell' && !st.board[t.i]) { t.el.classList.add('drop'); drag.over = t.el; } else drag.over = null;
    }
    function endDrag() {
      if (!drag) return;
      if (drag.ghost && drag.ghost.parentNode) drag.ghost.parentNode.removeChild(drag.ghost);
      if (drag.over) drag.over.classList.remove('drop');
      drag.src.el.classList.remove('ghost')
      drag.target.removeEventListener('pointermove',onMove)
      drag.target.removeEventListener('pointerup',onUp)
      drag.target.removeEventListener('pointercancel',onCancel)
      drag.target.removeEventListener('lostpointercapture',onCancel)
      drag = null;
    }
    function onCancel(ev) { if(drag&&ev.pointerId===drag.id){endDrag(); render();} }
    function onUp(ev) {
      var dg = drag; if (!dg||ev.pointerId!==dg.id) return;
      if (!dg.moved) {
        endDrag();
        if (dg.src.kind === 'rack') onRackTap(dg.src.k); else onBoardTap(dg.src.i);
        return;
      }
      var t = aimAt(ev);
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
        p.r = r2; p.c = c2; msg = null; render(); keepInView(t.i); if(t.i!==dg.src.i)bonus(t.i); return;
      }
      if (t.kind === 'rack') { unplace(dg.src.p, t.k == null ? null : t.k); render(); return; }
      render();
    }

    /* ---------- ZOOMPIN1: two-finger pinch zooms the board only ---------- */
    var pinch = null, pinchEnd = 0;
    function twoPts(e) { var a = e.touches[0], b = e.touches[1]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; }
    function onPinchStart(e) {
      if (e.touches.length !== 2 || view !== 'game') return;
      e.preventDefault();
      if (drag) { var dg = drag; endDrag(); try { dg.src.el.classList.remove('ghost'); } catch (x) { } }
      var p = twoPts(e), r = wrap.getBoundingClientRect(), mx = p.x - r.left, my = p.y - r.top;
      pinch = { d0: p.d, c0: cellPx, bx: (wrap.scrollLeft + mx) / (cellPx + 1), by: (wrap.scrollTop + my) / (cellPx + 1) };
    }
    function onPinchMove(e) {
      if (!pinch || e.touches.length < 2) return;
      e.preventDefault();
      pinch.p = twoPts(e);
      if (!pinch.raf) pinch.raf = (global.requestAnimationFrame || setTimeout)(pinchFrame);
    }
    function pinchFrame() {
      var pz = pinch; if (!pz || !pz.p) return; pz.raf = 0;
      var p = pz.p, r = wrap.getBoundingClientRect(), mx = p.x - r.left, my = p.y - r.top;
      var c = Math.max(fitCell, Math.min(maxCell, Math.round(pz.c0 * p.d / pz.d0)));
      if (c !== cellPx) { zoomed = c > fitCell; zoomCell = zoomed ? c : 0; layout(); }
      wrap.scrollLeft = pz.bx * (cellPx + 1) - mx; wrap.scrollTop = pz.by * (cellPx + 1) - my;
    }
    function onPinchEnd(e) {
      if (!pinch || (e.touches && e.touches.length >= 2)) return;
      pinch = null; pinchEnd = Date.now(); render();
    }
    /* iOS Safari pinch gestures and any two-finger move inside the game never zoom the page */
    ['gesturestart', 'gesturechange'].forEach(function (t) { game.addEventListener(t, function (e) { e.preventDefault(); }, { passive: false }); });
    game.addEventListener('touchmove', function (e) { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

    function askBlank(cb) {
      modalArmed = false; modal.textContent = ''; modal.setAttribute('data-k', 'blank'); modal.hidden = false;
      modal.appendChild(el('p', 'wgw-mb', STR.blankQ));
      var g = el('div', 'wgw-letters');
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (L) { var b = btn('', L, function () { closeModal(); cb(L); }); g.appendChild(b); });
      modal.appendChild(g);
      var row = el('div', 'wgw-mrow'); row.appendChild(btn('wgw-btn', STR.cancel, function () { closeModal(); sel = -1; render(); })); modal.appendChild(row);
    }
    function confirmBox(q, yes, resigning=false) {
      modalArmed = false; modal.textContent = ''; modal.setAttribute('data-k', 'confirm'); modal.hidden = false;
      modal.appendChild(el('p', 'wgw-mt', q));
      var row = el('div', 'wgw-mrow');
      row.appendChild(btn('wgw-btn', resigning?STR.cancel:STR.no, closeModal));
      row.appendChild(btn('wgw-btn pri', resigning?STR.resign:STR.yes, function () { closeModal(); yes(); }));
      modal.appendChild(row);
    }
    function closeModal() { if(modal.dataset.k==='plays')game.inert=false; if(currentNote)resetNotes(); clearInterval(chatTick); modal.hidden = true; modal.textContent = ''; modal.removeAttribute('data-k'); }
    function showOver() { clearInterval(chatTick);
      if (modal.getAttribute('data-k') === 'over') return;
      var me = mySeat(), a = st.scores[me], b = st.scores[1 - me];
      modalArmed = false; modal.textContent = ''; modal.setAttribute('data-k', 'over'); modal.hidden = false;
      modal.appendChild(el('p', 'wgw-mt', st.winner === -1 ? STR.draw : st.winner === me ? STR.win : STR.lose));
      modal.appendChild(el('p', 'wgw-mb', STR.final(a, b)));
      const ending=st.endReason||st.reason;
      if ((ending==='out'||ending==='scoreless') && st.racks.every(Array.isArray)) {
        const left=st.racks.map(rack=>W.rackValue(rack));
        modal.appendChild(el('p','wgw-mb',ending==='out'?'Going out · unused tiles':'Stalemate · unused tiles'));
        for(const side of [me,1-me]){
          const delta=ending==='out' && !st.racks[side].length ? left[1-side] : -left[side];
          const total=st.scores[side];
          modal.appendChild(el('p','wgw-mb',seatName(side)+'  ·  '+(total-delta)+(delta<0?' − ':' + ')+Math.abs(delta)+' = '+total));
        }
      }
      if(st.team&&['timeout','resign','quiz'].includes(st.reason))modal.append(el('p','wgw-mb',st.reason==='timeout'?'Turn expired':'Forfeit'));
      var rwe = el('p', 'wgw-mb wgw-rw', rwText); rwe.hidden = !rwText || rwFor !== st; modal.appendChild(rwe);   /* FIX100_ARCADEREWARD */
      var lt = lastText(); if (lt && st.last && st.last.resign) modal.appendChild(el('p', 'wgw-mb', lt));
      var row = el('div', 'wgw-mrow');
      row.appendChild(btn('wgw-btn', STR.menu, function () { closeModal(); if(st.team)return teams();view = 'lobby'; render(); }));
      if (!st.online) row.appendChild(btn('wgw-btn pri', STR.newGame, function () { closeModal(); startBot(st.players[1].tier); }));
      modal.appendChild(row);
      if(st.team)modal.append(btn('wgw-hbtn','Turn log',showPlayLog))
      var view0 = btn('wgw-link', STR.seeBoard, function () { closeModal(); modal.setAttribute('data-k', 'over'); });
      modal.appendChild(view0);
      /* ARCADEFX1: only when the game ended on this screen */
      var gk = st.online ? 'o' + st.id : 's' + st.seed;
      if (fxLive === gk && fxEnd !== gk && fxMotion()) {
        fxEnd = gk;
        modal.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        Array.prototype.forEach.call(modal.children, function (n, k) { n.animate([{ transform: 'translateY(22px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: k * 40, easing: FX_EASE, fill: 'backwards' }); });
        var t0 = modal.querySelector('.wgw-mt'); if (st.winner === me && t0 && fxFlair()) t0.classList.add('wgw-shine');
      } else fxEnd = gk;
    }

    /* ---------- actions ---------- */
    function onShuffle() {
      if (swapMode) { swapMode = false; swapSel = {}; render(); return; }
      for (var i = order.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = order[i]; order[i] = order[j]; order[j] = t; }
      sel = -1; render();
    }
    function onRecall(animate=false) {
      // Record source positions before the draft disappears. Keep the normal
      // unplace order and identify duplicates by tile ID, never by letter.
      const fly=animate&&pend.length&&!watching&&!document.hidden&&!root.hidden&&fxFlair()
      const bounds=fly&&wrap.getBoundingClientRect()
      const from=fly&&new Map(pend.map(p=>[p.id,cells[p.r*N+p.c].getBoundingClientRect()]))
      while(pend.length)unplace(pend.length-1)
      sel=-1;render()
      if(!fly)return
      const paths=[]
      order.forEach((tile,i)=>{
        const start=from.get(tile.id),button=rackEl.children[i]
        if(!start||!button)return
        const dest=button.getBoundingClientRect()
        if(!dest.width||!dest.height)return
        const atX=start.left+start.width/2,atY=start.top+start.height/2
        const x=Math.max(bounds.left+12,Math.min(atX,bounds.right-12))-dest.left-dest.width/2
        const y=Math.max(bounds.top+12,Math.min(atY,bounds.bottom-12))-dest.top-dest.height/2
        paths.push({button,x,y,size:(start.width-2)/dest.width,visible:atX>=bounds.left&&atX<=bounds.right&&atY>=bounds.top&&atY<=bounds.bottom})
      })
      paths.forEach(({button,x,y,size,visible},i)=>{
        const tilt=Math.max(-6,Math.min(6,x/24))
        // The real rack buttons travel home. A rerender naturally clears them.
        button.style.zIndex=String(10+i)
        button.style.pointerEvents='none'
        const anim=button.animate([
          {transform:'translate('+x+'px,'+y+'px) rotate(0deg) scale('+size+')',opacity:visible?1:0,easing:'ease-out'},
          {offset:.19,transform:'translate('+x*.94+'px,'+(y-7)+'px) rotate('+tilt+'deg) scale('+size*1.1+')',opacity:1,easing:'cubic-bezier(.38,.01,.36,1)'},
          {offset:.79,transform:'translate(0,2px) rotate(0deg) scale(1.055,.94)',easing:'ease-out'},
          {offset:.9,transform:'translate(0,-1px) rotate(0deg) scale(.985,1.025)'},
          {transform:'none'}
        ],{duration:375,delay:i*34,fill:'backwards'})
        anim.onfinish=anim.oncancel=()=>{button.style.zIndex='';button.style.pointerEvents=''}
      })
    }

    // Called once by a successful submission, never by reconnect or polling.
    function turnAward(act){
      const last=st.last
      if(act.type!=='play'||!last||last.seat!==act.seat||!Number.isFinite(last.score)||last.pass||last.swap||last.resign||root.hidden||document.hidden||view!=='game')return
      const motion=fxFlair()
      const labels={W2:'Double Word',W3:'Triple Word',L2:'Double Letter',L3:'Triple Letter'}
      const glow={W2:'#ec86b6',W3:'#ff8263',L2:'#53dace',L3:'#77adff'}
      const counts=new Map()
      let k=0
      for(const t of act.tiles){
        const i=t.r*N+t.c,kind=W.PREMIUM[i]
        if(!labels[kind]||t.blank&&kind[0]==='L')continue
        counts.set(kind,(counts.get(kind)||0)+1)
        if(motion&&!st.over)cells[i]?.querySelector('.wgw-tile')?.animate([
          {boxShadow:'inset 0 0 0 0 transparent'},
          {offset:.32,boxShadow:'inset 0 0 0 2px '+glow[kind]+', inset 0 0 9px '+glow[kind]},
          {boxShadow:'inset 0 0 0 0 transparent'}
        ],{duration:640,delay:k++*76,easing:'ease-out'})
      }
      const names=[...counts].map(([key,n])=>(n>1?n+'× ':'')+labels[key])
      if(act.tiles.length===W.RACK)names.push('Bingo')
      const row=el('div','wg-earned'),amount=el('strong','','+'+last.score+' '+(last.score===1?'point':'points'))
      row.dataset.match=String(st.online?st.id:st.seed);row.setAttribute('role','status')
      if(!st.over)prevEl.querySelector('.wg-earned')?.remove()
      if(names.length)row.append(el('span','',names.join(' · ')))
      row.append(amount)
      if(st.over)modal.querySelector('.wgw-mt')?.after(row)
      else if(!pend.length){
        prevEl.append(row)
        // Leave room for the next draft even if the bot replies early.
        setTimeout(()=>row.remove(),2350)
      }
      if(!row.isConnected)return
      if(row.clientWidth<row.scrollWidth&&names.length)row.firstChild.textContent=names.map(n=>n.replace('Double ','2× ').replace('Triple ','3× ')).join(' · ')
      if(!motion)return
      row.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:175,easing:'ease-out'})
      amount.animate([{transform:'scale(.84)'},{transform:'scale(1.1)',offset:.48},{transform:'scale(1)'}],{duration:340,delay:k*65,easing:'ease-out'})
      scoreEls[act.seat]?.animate([{transform:'scale(1)'},{transform:'scale(1.12)',color:'#ffe39b',offset:.4},{transform:'scale(1)'}],{duration:365,delay:k*65+80})
      if(!st.over)row.animate([{opacity:1},{opacity:0}],{duration:230,delay:2080,fill:'forwards'})
    }

    function onSwap() { onRecall(); swapMode = true; swapSel = {}; sel = -1; render(); }
    function onPass() { confirmBox(STR.passQ, function () { submit({ type: 'pass', seat: mySeat() }); }); }
    function onResign() { confirmBox(st.team?'Forfeit this match for your team?':STR.resignQ, function () { submit({ type: 'resign', seat: mySeat() }); }, true); }
    function onPlay() {
      if (st && st.over) { if (st.online) { if(st.team)return teams();view = 'lobby'; chList = null; render(); } else startBot(st.players[1].tier); return; }
      if (swapMode) {
        var letters = order.filter(function (t) { return swapSel[t.id]; }).map(function (t) { return t.L; });
        swapMode = false; swapSel = {};
        submit({ type: 'swap', seat: mySeat(), letters: letters });
        return;
      }
      if(busy||!isMyTurn())return
      // No dictionary lookup while drafting. Do not open a rare-word quiz
      // for a play that already contains an invalid main or crossing word.
      var pv = preview(true)
      const miss=oneGuess()&&pv?.err?.startsWith('word:')
      if(!pv||(!pv.ok&&!miss))return
      submit({ type: 'play', seat: mySeat(), tiles: pend.map(function (p) { return { r: p.r, c: p.c, l: p.l, blank: p.blank }; }) },miss);
    }
    function submit(act,answered) {
      if(activeQuiz||st?.team&&act.type!=='resign'&&!isMyTurn())return
      if(!busy&&!answered&&!st.online&&act.type==='play'&&st.rare?.enabled){
        const miss=preview().words.find(({w})=>{const q=st.quizLog?.[w];return q?.failed||q?.expires&&q.expires<=Date.now()})
        if(miss){onRecall();msg=miss.w+' is blocked for you this game.';msgBad=true;render();return}
      }
      if(!busy&&!answered&&st.online&&act.type==='play'&&onlineQuiz(act,preview().words[0].w))return
      if(!busy&&!answered&&!st.online&&act.type==='play'&&localQuiz(act,preview().words[0].w))return
      if (busy) return;
      if (st.online) {
        busy = true; render();
        const epoch=openEpoch,was=st,exit=boardExit;
        (st.team?teamCall(act.type==='resign'?'resign':'move',st.id,{ply:st.moveNo,move:act}):act.type === 'resign' ? net().resign(st.id) : net().move(st.id, st.moveNo, act)).then(function (v) { if(exit!==boardExit||(was.team&&epoch!==openEpoch))return;busy = false; st = fromView(v); rackFromState(); msg = null; render(); turnAward(act); },
          function (e) {
            if(exit!==boardExit||(was.team&&epoch!==openEpoch))return;busy = false; var code = e && (e.body && e.body.message || e.message) || '';
            var wm = /words:([a-z]+(?::[A-Z]+)?)/.exec(code);
            if (/stale|move_no|not_your_turn/.test(code)) { msg = STR.err.stale; msgBad = false; refreshOnline(); }
            else if (/ab_question_blocked/.test(code)) { onRecall();msg='A word you missed is blocked for this game.';msgBad=true }
            else if (wm) { msg = errText(wm[1]); msgBad = true; }
            else { msg = STR.err.net; msgBad = true; }
            render();
          });
        return;
      }
      var res = judgeWord(W,st,act,d,oneGuess());
      if (!res.ok) { msg = errText(res.err); msgBad = true; render(); return; }
      st = res.state; msg = null; rackFromState(); finishCheck(); save(); render(); maybeBot(); turnAward(act);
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
      var t0 = Date.now(), forState = st, exit = boardExit; root.setAttribute('data-bot-step', 'asked ' + st.moveNo);
      botMove(st, st.players[st.turn].tier).then(function (r) {
        root.setAttribute('data-bot-step', 'answered ' + forState.moveNo);
        var wait = Math.max(0, 700 - (Date.now() - t0));
        setTimeout(function () {
          if(exit!==boardExit)return;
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
        if(exit!==boardExit)return; busy = false; if (st !== forState || st.over) return render();
        var res = W.apply(st, { type: 'pass', seat: st.turn }, d);
        if (res.ok) { st = res.state; root.setAttribute('data-bot-via', 'none'); finishCheck(); save(); }
        render();
      });
    }

    root.addEventListener('keydown', function (e) {
      if (currentNote || activeQuiz || modal.dataset.k==='plays' || modal.dataset.k==='team'||view !== 'game' || !st || (chat && chat.isOpen())) return;
      if (e.key === 'Enter' && !bPlay.disabled) { e.preventDefault(); onPlay(); }
      else if (e.key === 'Escape' && pend.length) { e.preventDefault(); e.stopPropagation(); onRecall(true); }
    });
    /* safety net: if it is the bot's turn and nothing is in flight, ask again */
    function startWatchers() {
      if (!listTimer) listTimer = setInterval(refreshLobby, 10000);
      if (!botTimer) botTimer = setInterval(() => {
        if (root.isConnected && !root.hidden && view === 'game' && st && !st.online && !st.over && !busy && d && st.players[st.turn].kind === 'bot') {
          root.setAttribute('data-bot-nudge', String(st.moveNo));
          maybeBot();
        }
      }, 4000);
    }
    var ro = null;
    try { ro = new ResizeObserver(function () { if (view === 'game' && boardEl) { layout(); } }); ro.observe(root); } catch (e) { }

    var api = {
      el: root, show: show, hide: hide, backFromBoard,
      openTeam: function(me,id,direct) {
        if(uid()!==me||root.hidden||busy||activeQuiz)return
        if(pend.length&&!global.confirm('Leave the current word draft?'))return
        return teams(id,direct)
      },
      state: function () { return st; }, pending: function () { return pend.slice(); }, view: function () { return view; },
      startBot: startBot, openOnline: openOnline, reloadList: function () { chList = null; loadList(); },
      /* WORDSOPEN1: a failed cabinet-list read must not block an explicit Your Turn open. */
      openId: function (id) { var n = net(); if (typeof id !== 'string' || !n || (!global.WBW_WORDS_NET && !(n.available && n.available()))) return Promise.resolve(); var oc = openCapture(); return n.view(id).then(function (v) { if (!oc.current(v, id)) return; onState = true; openOnline(v); }, function (e) { if (!oc.errCurrent()) return; say(why(e), true); view = 'lobby'; render(); }); }
    };
    host.__wgw = api;
    /* Offline players may resume a local game immediately. */
    if (!opts.inviteId && !onOk() && store.game && !store.game.over) { st = store.game; rackFromState(); view = 'game'; ensureDict(); }
    show(opts.inviteId);
    return api;
  }

  global.WBW_WORDS_UI = { open: open, STR: STR, best: function () { var s = lsGet(); return s.best == null ? null : s.best; }, flagOn: flagOn, fromView: fromView };
})(typeof window !== 'undefined' ? window : this);
