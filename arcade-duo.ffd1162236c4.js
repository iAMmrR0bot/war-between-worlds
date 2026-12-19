/*
 * arcade-duo.js — WAR BETWEEN WORLDS · Arcade · CONNECT FOUR and HANGMAN (FIX100_ARCADE_DUO).
 * Tom 2026-12-14: "Add connect four and hangman with online and chat".
 * Loaded on the first tap of either cabinet (content-hashed sidecar, same origin). Renders inside #arcade-mount in place
 * of the cabinet list (or in the alert overlay); ARCADE goes back.
 *   vs bot  — three levels (SQUIRE / KNIGHT / WARLORD), kept on this device and resumed. No chat.
 *   online  — the same arcade_* RPCs as chess/checkers (challenge a FELLOW SOLDIER, FIND AN OPPONENT, your games). Moves go
 *             to the arcade-move Edge Function, which checks them with the same rules files. Hangman's word never reaches
 *             the page: the server writes each guess with its result. The shared Arcade chat (arcade-chat.*.js) sits in
 *             the header in online games only.
 * ARCADEFX1 (Tom 2026-12-14 "All"): Connect Four discs fall with gravity and two settling bounces, a light sweeps the winning
 * four while the rest dim; Hangman's gallows pieces draw in like a pen stroke, a wrong key shakes, right letters flip up; the
 * result slides up (gold shimmer on a win). Reduce Motion turns all of it off; the Arcade EFFECTS switch
 * (localStorage wbw_arcade_fx = '0') turns off the shimmer.
 * Rules live in arcade-connect4.*.js and arcade-hangman.*.js. Every on-screen string is functional wording, PROPOSED.
 */
(function (global) {
  'use strict';
  var CFG = global.WBW_DUO_CFG;
  if (!CFG || global.WBW_DUO_UI) return;
  var doc = global.document;

  var T = { /* PROPOSED */
    back: 'ARCADE', botH: 'PLAY THE BOT', levelH: 'LEVEL', start: 'START', resume: 'RESUME', newGame: 'NEW GAME', menu: 'MENU',
    rulesH: 'RULES',
    resumeSub: function (lvl, n, mine) { return 'Against ' + lvl + ' · move ' + n + (mine ? ' · your turn' : ''); },
    record: function (r) { return 'Your record at this level: ' + r.w + ' W · ' + r.l + ' L · ' + r.d + ' D'; },
    yourMove: 'Your turn', thinking: 'Thinking…', theirMove: 'Their turn', sending: 'Sending…',
    youWin: 'You win.', youLose: 'You lose.', drawn: 'Draw.',
    reason: { four: 'Four in a row', full: 'Board full', solved: 'Word finished', hanged: 'Sixth miss', resign: 'Resigned',
      timeout: 'Out of time', agreed: 'Draw agreed', declined: 'Challenge declined', cancelled: 'Challenge cancelled' },
    resign: 'RESIGN', resignAsk: 'Resign this game?', resignYes: 'RESIGN', keep: 'KEEP PLAYING',
    you: 'You', bot: function (lvl) { return 'Bot · ' + lvl; },
    pvpH: 'PLAY A GENERAL', pvpSub: 'Turns are async, like a war. 24 hours per turn.',
    pickBtn: 'CHALLENGE', pickH: 'Choose a fellow soldier', none: 'No fellow soldiers yet. Add them in Online Mode.',
    send: 'SEND CHALLENGE', cancel: 'CANCEL', gamesH: 'YOUR GAMES',
    findH: 'OR PLAY ANY GENERAL', findBtn: 'FIND AN OPPONENT', finding: 'Looking for an opponent…',
    seekingB: 'Looking for a general', seekingS: 'Your game shows here when one joins.', matched: 'Opponent found.',
    st: { yours: 'Your turn', theirs: 'Their turn', invited: 'Wants to play', sent: 'Challenge sent', over: 'Finished', review: 'Under review' },
    accept: 'ACCEPT', decline: 'DECLINE', open: 'OPEN', vs: function (n) { return 'vs ' + n; }, left: function (s) { return s + ' left'; },
    sentOk: 'Challenge sent.', err: 'Could not do that. Check your connection and try again.',
    badMove: 'A move in this game breaks the rules. It is waiting for review.',
    errs: { ab_not_soldier: 'You can only challenge your FELLOW SOLDIERS.', ab_rate: 'Too many new games today. Try again tomorrow.',
      ab_cap: 'You have too many games open. Finish one first.', ab_stale: 'The game moved on. It has been refreshed.',
      ab_not_your_turn: 'It is not your turn.', ab_over: 'This game is over.', ab_illegal: 'That move is not allowed.', ab_kind: 'This game is not online yet.' },
    // Connect Four
    c4: { title: 'CONNECT FOUR', sideH: 'YOU PLAY', side: { b: 'RED', w: 'YELLOW' }, first: 'Red goes first.',
      rules: 'Take turns dropping a disc into a column. Four in a row wins: across, up and down, or diagonal. A full board is a draw.',
      col: function (n) { return 'Column ' + n; } },
    // Hangman
    hm: { title: 'HANGMAN', sideH: 'YOU GO', side: { b: 'FIRST', w: 'SECOND' }, first: 'One word. You take turns.',
      rules: 'Take turns. Guess a letter or the whole word. Finish the word to win. Each miss draws another piece of the knight. Whoever finishes the knight on the sixth miss loses.',
      misses: function (n) { return 'Misses ' + n + ' of 6'; }, solve: 'GUESS WORD', solveH: 'Guess the word', solveGo: 'GUESS',
      solveNote: 'A wrong word counts as a miss.', wordWas: function (w) { return 'The word was ' + w + '.'; },
      lastHit: function (who, c, n) { return who + ' guessed ' + c + ': ' + n + (n === 1 ? ' hit.' : ' hits.'); },
      lastMiss: function (who, c) { return who + ' guessed ' + c + ': miss.'; },
      lastWordMiss: function (who, w) { return who + ' guessed ' + w + ': wrong.'; },
      you: 'You', they: 'They', letters: function (n) { return n + ' letters'; } }
  };
  var LEVELS = ['SQUIRE', 'KNIGHT', 'WARLORD'];
  var LS_KEY = 'wbw_arcade_duo_v1';

  function el(tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function btn(cls, text, fn) { var b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
  function tryv(f, d) { try { var v = f(); return v === undefined ? d : v; } catch (e) { return d; } }
  function uid() {
    var a = tryv(function () { return typeof ACCOUNT_ID !== 'undefined' && ACCOUNT_ID ? String(ACCOUNT_ID) : null; }, null);  // eslint-disable-line no-undef
    if (a) return a;
    return tryv(function () { var u = global.WBW_SB && WBW_SB.getUser && WBW_SB.getUser(); return u && u.id ? String(u.id) : 'local'; }, 'local');
  }
  function lsAll() { try { var o = JSON.parse(global.localStorage.getItem(LS_KEY) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function lsMine() { var a = lsAll(), u = uid(); return a[u] && typeof a[u] === 'object' ? a[u] : {}; }
  function lsSave(mine) { try { var a = lsAll(); a[uid()] = mine; global.localStorage.setItem(LS_KEY, JSON.stringify(a)); } catch (e) { } }
  function hms(ms) { ms = Math.max(0, ms); var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (x < 10 ? '0' : '') + x; }
  function rand32() { try { var a = new Uint32Array(1); global.crypto.getRandomValues(a); return a[0]; } catch (e) { return Math.floor(Math.random() * 4294967296); } }
  function reduced() { return tryv(function () { return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches; }, false); }
  /* ARCADEFX1: one curve for every board-game motion; off with Reduce Motion; gold flourishes off with the EFFECTS switch */
  var FX_EASE = 'cubic-bezier(.2,.8,.2,1)';
  function fxMotion() { return !reduced() && typeof doc.body.animate === 'function'; }
  function fxFlair() { return fxMotion() && tryv(function () { return global.localStorage.getItem('wbw_arcade_fx') !== '0'; }, true); }

  /* ---------- bot: Connect Four runs in a Web Worker (CSP worker-src 'self'); Hangman is cheap and runs on the page ---------- */
  var worker = null, workerBroken = false, reqId = 0, pending = {};
  function botMove(kind, api, st, tier, seed) {
    var budget = (api.TIERS[tier] || api.TIERS.KNIGHT).ms || 300;
    return new Promise(function (resolve, reject) {
      function local() {
        setTimeout(function () {
          try { var r = api.botMove(st, { tier: tier, seed: seed, ms: Math.min(budget, 300) }); if (r) resolve(r); else reject(new Error('no move')); } catch (e) { reject(e); }
        }, 30);
      }
      if (kind !== 'connect4' || workerBroken || typeof global.Worker !== 'function' || !CFG.worker) return local();
      try {
        if (!worker) {
          worker = new Worker(CFG.worker);
          worker.onmessage = function (e) { var d = e.data || {}, p = pending[d.id]; if (!p) return; delete pending[d.id]; if (d.ok) p.res(d.r); else p.rej(new Error(d.err)); };
          worker.onerror = function () { workerBroken = true; Object.keys(pending).forEach(function (k) { var p = pending[k]; delete pending[k]; p.fallback(); }); worker = null; };
        }
        var id = ++reqId;
        pending[id] = { res: resolve, rej: reject, fallback: local };
        worker.postMessage({ id: id, url: CFG.connect4, global: 'WBW_CONNECT4', state: st, tier: tier, seed: seed, ms: budget });
      } catch (e) { workerBroken = true; local(); }
    });
  }

  var CSS = [
    '.wbdu-root{box-sizing:border-box;width:100%;max-width:560px;margin:0 auto;height:100%;display:flex;flex-direction:column;background:var(--ink-navy,#0a0d1d);color:var(--cream,#efe6cc);border:2px solid var(--bronze,#8a6d2f);border-radius:10px;overflow:hidden;font-family:var(--font-body,"Alegreya",Georgia,serif);-webkit-tap-highlight-color:transparent;position:relative}',
    '.wbdu-root *{box-sizing:border-box}',
    '.wbdu-head{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--bronze-dk,#5d4a1e);min-height:52px}',
    '.wbdu-head h2{flex:1 1 auto;margin:0;text-align:center;font-family:var(--font-head,"Cinzel",serif);font-size:19px;letter-spacing:2px;color:var(--gold-hi,#f0c75e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.wbdu-hbtn{font-family:var(--font-head,"Cinzel",serif);font-size:12px;font-weight:700;letter-spacing:1px;background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);border:1px solid var(--bronze,#8a6d2f);border-radius:6px;min-height:40px;min-width:76px;padding:6px 10px;cursor:pointer}',
    '.wbdu-hspace{min-width:76px;display:flex;justify-content:flex-end}',
    '.wbdu-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:12px}',
    '.wbdu-sec{border:1px solid var(--bronze-dk,#5d4a1e);border-radius:8px;padding:12px;background:rgba(36,23,8,.45)}',
    '.wbdu-k{font-family:var(--font-head,"Cinzel",serif);font-size:13px;letter-spacing:1.5px;color:var(--gold-hi,#f0c75e);margin:0 0 8px}',
    '.wbdu-k2{font-size:11px;letter-spacing:1.5px;color:var(--cream-dim,#b3a888);margin:10px 0 6px;font-family:var(--font-head,"Cinzel",serif)}',
    '.wbdu-sub{font-size:13px;color:var(--cream-dim,#b3a888);margin:4px 0 0;line-height:1.35}',
    '.wbdu-rules{font-size:14px;line-height:1.4;margin:0}',
    '.wbdu-seg{display:flex;gap:6px}',
    '.wbdu-seg button{flex:1 1 0;min-height:44px;font-family:var(--font-head,"Cinzel",serif);font-size:13px;font-weight:700;letter-spacing:1px;border-radius:6px;border:2px solid var(--bronze-dk,#5d4a1e);background:#1d1608;color:var(--cream,#efe6cc);cursor:pointer;padding:4px}',
    '.wbdu-seg button[aria-pressed="true"]{background:#54431a;border-color:var(--bronze,#8a6d2f);color:#ffe9a3}',
    '.wbdu-big{display:block;width:100%;min-height:48px;margin-top:12px;font-family:var(--font-head,"Cinzel",serif);font-weight:700;font-size:15px;letter-spacing:2px;background:var(--bronze-dk,#5d4a1e);color:var(--parchment,#e9dcba);border:2px solid var(--gold,#d4af37);border-radius:8px;cursor:pointer}',
    '.wbdu-big.wbdu-alt{background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);border-color:var(--bronze,#8a6d2f)}',
    '.wbdu-big[disabled]{opacity:.5;cursor:default}',
    '.wbdu-row{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--bronze-dk,#5d4a1e);min-height:52px}',
    '.wbdu-row:last-child{border-bottom:0}',
    '.wbdu-who{flex:1 1 auto;min-width:0}',
    '.wbdu-who b{display:block;color:var(--cream,#efe6cc);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}',
    '.wbdu-who span{display:block;font-size:12.5px;color:var(--cream-dim,#b3a888)}',
    '.wbdu-who span.wbdu-hot{color:var(--gold-hi,#f0c75e)}',
    '.wbdu-row button{flex:0 0 auto;min-height:44px;min-width:44px;padding:6px 12px;font-family:var(--font-head,"Cinzel",serif);font-size:12px;font-weight:700;letter-spacing:1px;border-radius:6px;border:1px solid var(--bronze,#8a6d2f);background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);cursor:pointer}',
    '.wbdu-msg{min-height:18px;font-size:13px;color:var(--cream-dim,#b3a888);margin-top:6px}',
    '.wbdu-bad{color:#ff9aa2}',
    /* game */
    '.wbdu-game{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;align-items:center;padding:6px 8px 8px;gap:6px;overflow:hidden}',
    '.wbdu-bar{flex:0 0 auto;width:100%;display:flex;align-items:center;gap:8px;min-height:30px;font-size:14px;border-radius:6px;padding:0 6px;border:1px solid transparent}',
    '.wbdu-bar.wbdu-on{border-color:var(--bronze,#8a6d2f);background:rgba(84,67,26,.35)}',
    '.wbdu-name{flex:1 1 auto;min-width:0;font-family:var(--font-head,"Cinzel",serif);font-size:13px;letter-spacing:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.wbdu-dot{width:14px;height:14px;border-radius:50%;flex:0 0 auto;border:1.5px solid rgba(0,0,0,.5)}',
    '.wbdu-clock{font-variant-numeric:tabular-nums;font-size:13px;color:var(--gold-hi,#f0c75e);flex:0 0 auto}',
    '.wbdu-stage{flex:1 1 auto;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:6px}',
    '.wbdu-status{flex:0 0 auto;width:100%;display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;min-height:44px}',
    '.wbdu-line{flex:1 1 140px;min-width:0;font-size:15px}',
    '.wbdu-line b{color:var(--gold-hi,#f0c75e);font-weight:600}',
    '.wbdu-line small{display:block;font-size:13px;color:var(--cream-dim,#b3a888)}',
    '.wbdu-act{flex:0 0 auto;display:flex;gap:8px;margin-left:auto}',
    '.wbdu-act button{min-height:44px;padding:6px 12px;font-family:var(--font-head,"Cinzel",serif);font-size:12px;font-weight:700;letter-spacing:1px;border-radius:6px;border:1px solid var(--bronze,#8a6d2f);background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);cursor:pointer}',
    '.wbdu-sheet{position:absolute;inset:0;z-index:20;background:rgba(5,7,16,.78);display:flex;align-items:center;justify-content:center;padding:16px}',
    '.wbdu-sheet[hidden]{display:none}',
    '.wbdu-card{width:100%;max-width:340px;background:var(--ink-navy,#0a0d1d);border:2px solid var(--bronze,#8a6d2f);border-radius:10px;padding:16px;text-align:center}',
    '.wbdu-card h3{margin:0 0 8px;font-family:var(--font-head,"Cinzel",serif);font-size:18px;letter-spacing:2px;color:var(--gold-hi,#f0c75e)}',
    '.wbdu-card p{margin:0 0 6px;font-size:15px}',
    '.wbdu-btns{display:flex;gap:10px;margin-top:12px}',
    '.wbdu-btns button{flex:1 1 0;margin-top:0}',
    /* connect four */
    '.wbdu-c4{display:flex;gap:4px;padding:6px;background:#1f3d8a;border:3px solid var(--bronze,#8a6d2f);border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.5);touch-action:manipulation;user-select:none;-webkit-user-select:none}',
    '.wbdu-colb{flex:1 1 0;display:flex;flex-direction:column;gap:4px;border:0;margin:0;padding:2px;background:transparent;border-radius:8px;cursor:pointer;-webkit-tap-highlight-color:transparent;outline:none}',
    '.wbdu-colb:focus-visible{box-shadow:0 0 0 3px #7fb2ff}',
    '.wbdu-colb.wbdu-can:hover,.wbdu-colb.wbdu-can:active{background:rgba(255,255,255,.12)}',
    '.wbdu-colb[disabled]{cursor:default}',
    '.wbdu-cell{position:relative;width:100%;aspect-ratio:1;border-radius:50%;background:#0b1430;box-shadow:inset 0 3px 5px rgba(0,0,0,.6);overflow:visible}',
    '.wbdu-disc{position:absolute;inset:6%;border-radius:50%;z-index:2}',
    '.wbdu-disc.b{background:radial-gradient(circle at 35% 30%,#ff7b6b,#d0281d 55%,#8f150e);box-shadow:inset 0 -3px 0 rgba(0,0,0,.25)}',
    '.wbdu-disc.w{background:radial-gradient(circle at 35% 30%,#fff2a0,#f3c52a 55%,#b2880c);box-shadow:inset 0 -3px 0 rgba(0,0,0,.2)}',
    '.wbdu-disc.wbdu-drop{animation:wbduDrop var(--dt,300ms) linear both}',
    '@keyframes wbduDrop{0%{transform:translateY(calc(var(--dr,1) * -110%));animation-timing-function:cubic-bezier(.55,0,1,.45)}'+
      '64%{transform:translateY(0) scale(1.04,.94);animation-timing-function:cubic-bezier(0,.55,.45,1)}'+
      '78%{transform:translateY(-14%);animation-timing-function:cubic-bezier(.55,0,1,.45)}'+
      '88%{transform:translateY(0) scale(1.02,.97);animation-timing-function:cubic-bezier(0,.55,.45,1)}'+
      '94%{transform:translateY(-4%);animation-timing-function:cubic-bezier(.55,0,1,.45)}'+
      '100%{transform:translateY(0)}}',
    '.wbdu-disc.wbdu-last{box-shadow:0 0 0 3px rgba(255,255,255,.55)}',
    '.wbdu-disc.wbdu-win{box-shadow:0 0 0 4px #fff,0 0 12px 4px rgba(255,255,255,.7)}',
    /* ARCADEFX1 */
    '.wbdu-c4.wbdu-won .wbdu-disc:not(.wbdu-win){opacity:.42;animation:wbduDim .35s ease-out var(--wbdu-dimdl,0s) backwards}',
    '@keyframes wbduDim{from{opacity:1}to{opacity:.42}}',
    '@media (prefers-reduced-motion: reduce){.wbdu-c4.wbdu-won .wbdu-disc{animation:none}}',
    '.wbdu-gal .wbdu-pc{stroke-dasharray:1 0}',
    '.wbdu-line.wbdu-shine{position:relative;overflow:hidden}',
    '.wbdu-line.wbdu-shine::after{content:"";position:absolute;top:0;bottom:0;left:0;width:40%;pointer-events:none;background:linear-gradient(100deg,rgba(240,199,94,0),rgba(255,226,140,.55),rgba(240,199,94,0));animation:wbduShine .6s cubic-bezier(.2,.8,.2,1) .15s both}',
    '@keyframes wbduShine{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}',
    '.wbdu-line b{display:inline-block}',
    '.wbdu-c4dots{display:flex;gap:4px;padding:0 6px;width:100%}',
    '.wbdu-c4dots span{flex:1 1 0;text-align:center;font-size:11px;color:var(--cream-dim,#b3a888);font-variant-numeric:tabular-nums}',
    '@media(prefers-reduced-motion:reduce){.wbdu-gal .wbdu-pc{transition:none!important}}',
    /* hangman */
    '.wbdu-hm{width:100%;flex:1 1 auto;min-height:0;display:flex;flex-direction:column;align-items:center;gap:6px}',
    '.wbdu-root[data-game=connect4] .wbdu-stage{justify-content:center}',
    '.wbdu-gal{flex:1 1 0;min-height:44px;max-height:258px;width:100%;height:auto}',   /* shrinks first on short phones */
    '.wbdu-gal .wbdu-pc{opacity:0;transition:opacity .16s}',
    '.wbdu-gal .wbdu-pc.on{opacity:1}',
    '.wbdu-word{display:flex;flex-wrap:wrap;justify-content:center;gap:5px;max-width:100%}',
    '.wbdu-lt{width:clamp(22px,7vw,34px);height:clamp(30px,9vw,42px);border-bottom:3px solid var(--gold,#d4af37);display:flex;align-items:flex-end;justify-content:center;font-family:var(--font-head,"Cinzel",serif);font-size:clamp(18px,5.5vw,26px);font-weight:700;color:var(--cream,#efe6cc);padding-bottom:2px}',
    '.wbdu-lt.wbdu-new{animation:wbduFlip .34s cubic-bezier(.2,.8,.2,1) var(--fd,0ms) both}',   /* ARCADEFX1 */
    '@keyframes wbduFlip{0%{transform:perspective(160px) rotateX(-90deg);color:#fff4c8}60%{color:#f0c75e}100%{transform:perspective(160px) rotateX(0)}}',
    '.wbdu-lt.wbdu-rev{color:#ff9aa2}',
    '@keyframes wbduPop{0%{transform:scale(1.5);color:#f0c75e}100%{transform:scale(1)}}',
    '.wbdu-miss{font-size:13px;color:var(--cream-dim,#b3a888);text-align:center;min-height:18px}',
    '.wbdu-miss s{color:#ff9aa2;text-decoration-thickness:2px;margin:0 2px}',
    '.wbdu-keys{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;width:100%;max-width:440px}',
    '.wbdu-key{min-height:clamp(34px,6vh,42px);border-radius:6px;border:1px solid var(--bronze,#8a6d2f);background:#1d1608;color:var(--cream,#efe6cc);font-family:var(--font-head,"Cinzel",serif);font-size:16px;font-weight:700;cursor:pointer;padding:0;touch-action:manipulation}',
    '.wbdu-key:active{border-color:var(--gold-hi,#f0c75e)}',
    '.wbdu-key.hit{background:#2f5a2a;border-color:#5f9a55;color:#d9f5cf}',
    '.wbdu-key.miss{background:#3a1616;border-color:#6b2a2a;color:#a77}',
    '.wbdu-key[disabled]{cursor:default}',
    '.wbdu-key.wbdu-solve{grid-column:span 2;font-size:12px;letter-spacing:1px;color:var(--gold-hi,#f0c75e);background:var(--wood,#241708)}',
    '.wbdu-in{width:100%;min-height:48px;margin-top:8px;font-family:var(--font-head,"Cinzel",serif);font-size:22px;letter-spacing:4px;text-align:center;text-transform:uppercase;background:#0d1122;color:var(--cream,#efe6cc);border:1px solid var(--bronze,#8a6d2f);border-radius:8px}'
  ].join('');

  // The six armor pieces follow the shared miss count.
  var GAL = "<svg class=\"wbdu-gal\" viewBox=\"0 0 172 156\" fill=\"none\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\n <g stroke=\"#aa8454\" stroke-width=\"2\">\n  <path pathLength=\"1\" d=\"M9 148H77M15 144L36 142H61L77 145M24 142L37 123L50 142M33 128V9L40 6V142M40 42L66 16H115V9H25V16H33\" fill=\"#4a342b\"/>\n  <path pathLength=\"1\" d=\"M41 33L58 16H40ZM35 102L37 65M43 12H92M102 13H111M29 152H64M20 148H26\" stroke-width=\"1.25\"/>\n  <path pathLength=\"1\" d=\"M95 9V16M99 9V16M97 16V29M95 23L99 21M95 26L99 24\" stroke=\"#e3be80\"/>\n </g>\n <g stroke=\"#ffe5ac\" stroke-width=\"2\" fill=\"#223453\">\n  <g class=\"wbdu-pc\">\n   <path pathLength=\"1\" d=\"M97 34C87 15 62 24 67 46L74 39L73 45Q80 29 96 37Z\" fill=\"#9c3941\" stroke=\"#ffb17c\"/>\n   <path pathLength=\"1\" d=\"M71 37Q77 25 90 32\" stroke=\"#ffd89d\" stroke-width=\"1.3\"/>\n   <path pathLength=\"1\" d=\"M91 34L92 29H101L102 34\" fill=\"#d08c42\"/>\n   <path pathLength=\"1\" d=\"M79 51Q79 33 96 33Q115 33 114 51L112 64L98 70L82 64Z\" fill=\"#436084\"/>\n   <path pathLength=\"1\" d=\"M83 44Q85 37 93 37M100 36L102 44\" stroke=\"#d6edff\" stroke-width=\"2.4\"/>\n   <path pathLength=\"1\" d=\"M77 48L99 44L116 48L113 62L99 69L82 63Z\" fill=\"#263b59\"/>\n   <path pathLength=\"1\" d=\"M83 52L99 49L111 52\" stroke=\"#0a1121\" stroke-width=\"4\"/>\n   <path pathLength=\"1\" d=\"M85 52L92 51M104 51L110 52\" stroke=\"#ffcc70\"/>\n   <path pathLength=\"1\" d=\"M89 57L90 61M94 56L95 63M100 55V65M105 56L104 62M110 57L109 60\" stroke-width=\"1.35\"/>\n  </g>\n  <g class=\"wbdu-pc\">\n   <path pathLength=\"1\" d=\"M83 67Q97 75 111 67L118 73L111 94L116 107L96 111L77 107L82 95L75 73Z\" fill=\"#405877\"/>\n   <path pathLength=\"1\" d=\"M81 73Q97 81 113 73M83 91Q97 96 111 91M81 97H112L113 102H80Z\" fill=\"#6e4130\"/>\n   <path pathLength=\"1\" d=\"M93 96H101V103H93ZM97 78L99 82L104 84L99 86L97 91L95 86L90 84L95 82Z\" fill=\"#ebb858\" stroke-width=\"1.4\"/>\n   <path pathLength=\"1\" d=\"M82 78L86 88M85 80L87 83M103 106L110 105\" stroke=\"#cee5fc\" stroke-width=\"1.3\"/>\n  </g>\n  <g class=\"wbdu-pc\">\n   <path pathLength=\"1\" d=\"M79 69Q65 65 62 80L75 84L82 74ZM65 82L61 94L71 99L76 85Z\" fill=\"#3b587b\"/>\n   <path pathLength=\"1\" d=\"M66 77L73 79M66 86L73 89M65 90L71 93\" stroke-width=\"1.5\"/>\n   <path pathLength=\"1\" d=\"M60 89L46 57L47 47L54 54L65 87Z\" fill=\"#93bed1\"/>\n   <path pathLength=\"1\" d=\"M49 54L62 88\" stroke=\"#eff9ff\" stroke-width=\"1.5\"/>\n   <path pathLength=\"1\" d=\"M53 95L54 91L72 84L75 86M62 89L69 108\" stroke=\"#ffbd58\" stroke-width=\"3.8\"/>\n   <path pathLength=\"1\" d=\"M59 96L66 92L71 99L62 104Z\" fill=\"#547394\"/>\n  </g>\n  <g class=\"wbdu-pc\">\n   <path pathLength=\"1\" d=\"M112 69Q127 64 131 81L117 85L111 77Z\" fill=\"#47668d\"/>\n   <path pathLength=\"1\" d=\"M113 84L131 76L148 83Q148 109 130 118Q113 108 113 84Z\" fill=\"#8b3641\"/>\n   <path pathLength=\"1\" d=\"M118 87L131 81L143 86Q142 104 130 112Q118 103 118 87Z\" stroke-width=\"1.3\"/>\n   <path pathLength=\"1\" d=\"M130 87L133 93L139 95L133 97L130 106L127 97L121 95L127 93Z\" fill=\"#ffd079\" stroke-width=\"1\"/>\n  </g>\n  <g class=\"wbdu-pc\">\n   <path pathLength=\"1\" d=\"M81 109L95 111L91 125L87 136L71 136L76 129L78 119Z\" fill=\"#3a5678\"/>\n   <path pathLength=\"1\" d=\"M77 116L93 119L91 125L76 122ZM76 130L89 133L87 140L66 137Q64 130 76 130Z\"/>\n   <path pathLength=\"1\" d=\"M81 114L83 111M68 134L85 137\" stroke-width=\"1.25\"/>\n  </g>\n  <g class=\"wbdu-pc\">\n   <path pathLength=\"1\" d=\"M99 111L112 108L117 118L119 130L124 134L109 137L104 125Z\" fill=\"#3a5678\"/>\n   <path pathLength=\"1\" d=\"M102 119L117 116L119 122L105 126ZM107 133L119 130Q131 130 131 137L110 140Z\"/>\n   <path pathLength=\"1\" d=\"M107 113L109 115M112 137L129 134\" stroke-width=\"1.25\"/>\n  </g>\n </g>\n</svg>";


  var KINDS = {
    connect4: { glob: 'WBW_CONNECT4', S: T.c4, dot: { b: '#d0281d', w: '#f3c52a' } },
    hangman: { glob: 'WBW_HANGMAN', S: T.hm, dot: { b: '#8a6d2f', w: '#b3a888' } }
  };

  var VIEW = null;
  function close() { if (VIEW) { var v = VIEW; VIEW = null; v.close(); } }

  function open(container, kind, opts) {
    opts = opts || {};
    close();
    try { if (global.WBW_AB_UI) global.WBW_AB_UI.close(); } catch (e) { }
    var K = KINDS[kind]; if (!K) throw new Error('unknown game');
    var api = global[K.glob]; if (!api) throw new Error('engine not loaded');
    var S = K.S;
    var cab = container.querySelector('.wbwa-root');
    var root = el('div', 'wbdu-root'); root.setAttribute('data-game', kind);
    var style = el('style'); style.textContent = CSS; root.appendChild(style);
    var head = el('div', 'wbdu-head');
    var backB = btn('wbdu-hbtn', T.back, function () { onBack(); });
    var rightSlot = el('span', 'wbdu-hspace');
    head.appendChild(backB); head.appendChild(el('h2', '', S.title)); head.appendChild(rightSlot);
    root.appendChild(head);
    var body = el('div'); body.style.cssText = 'flex:1 1 auto;min-height:0;display:flex;flex-direction:column';
    root.appendChild(body);
    var sheet = el('div', 'wbdu-sheet'); sheet.hidden = true; root.appendChild(sheet);
    if (cab) cab.style.display = 'none';
    container.appendChild(root);

    var V = VIEW = { kind: kind, api: api, root: root, body: body, sheet: sheet, screen: 'menu', g: null, timers: [], ro: null, busy: false, dead: false, chat: null, keyFn: null };
    // ARCADECHAT1: online games vs a general only, never against the bot
    if (global.WBW_ARCADE_CHAT) {
      try {
        V.chat = global.WBW_ARCADE_CHAT.create({ host: root, btnClass: 'wbdu-hbtn',
          title: function () { var g = V.g; return g && g.mode === 'pvp' && g.names ? g.names[g.side === 'w' ? 'b' : 'w'] : ''; } });
        rightSlot.appendChild(V.chat.button);
      } catch (e) { V.chat = null; }
    }
    function clearTimers() { V.timers.forEach(function (t) { clearInterval(t); clearTimeout(t); }); V.timers = []; }
    function unkey() { if (V.keyFn) { doc.removeEventListener('keydown', V.keyFn); V.keyFn = null; } }
    function onBack() { if (V.screen === 'game' || V.screen === 'pick') { showMenu(); return; } close(); if (opts.onClose) opts.onClose(); }
    V.close = function () { V.dead = true; clearTimers(); unkey(); if (V.chat) V.chat.destroy(); if (V.ro) try { V.ro.disconnect(); } catch (e) { } if (root.parentNode) root.parentNode.removeChild(root); if (cab) cab.style.display = ''; };

    /* ---------- saved bot game + record + prefs ---------- */
    function saved() { var g = lsMine()[kind]; return g && g.state && !g.over ? g : null; }
    function rec(lvl) { var m = lsMine(); var r = (m.rec && m.rec[kind] && m.rec[kind][lvl]) || {}; return { w: r.w | 0, l: r.l | 0, d: r.d | 0 }; }
    function prefs() { var m = lsMine(); var p = (m.prefs && m.prefs[kind]) || {}; return { lvl: LEVELS.indexOf(p.lvl) >= 0 ? p.lvl : 'KNIGHT', side: p.side === 'w' ? 'w' : 'b' }; }
    function setPrefs(p) { var m = lsMine(); m.prefs = m.prefs || {}; m.prefs[kind] = p; lsSave(m); }
    function seg(label, items, cur, onPick) {
      var s = el('div', 'wbdu-seg'); s.setAttribute('role', 'group'); s.setAttribute('aria-label', label);
      items.forEach(function (it) {
        var b = btn('', it[1], function () { Array.prototype.forEach.call(s.children, function (c) { c.setAttribute('aria-pressed', String(c === b)); }); onPick(it[0]); });
        b.setAttribute('aria-pressed', String(it[0] === cur)); s.appendChild(b);
      });
      return s;
    }

    /* ---------- menu ---------- */
    function showMenu() {
      if (V.chat) V.chat.setGame(null);
      clearTimers(); unkey(); V.screen = 'menu'; V.g = null; V.busy = false; sheet.hidden = true;
      body.innerHTML = '';
      var sc = el('div', 'wbdu-scroll'); body.appendChild(sc);
      var sv = saved();
      if (sv) {
        var rs = el('div', 'wbdu-sec'); rs.appendChild(el('p', 'wbdu-k', T.resume));
        rs.appendChild(el('p', 'wbdu-sub', T.resumeSub(sv.lvl, sv.state.moves.length + 1, api.turn(sv.state) === sv.side)));
        rs.appendChild(btn('wbdu-big', T.resume, function () { startBot(sv); }));
        sc.appendChild(rs);
      }
      var p = prefs();
      var sec = el('div', 'wbdu-sec');
      sec.appendChild(el('p', 'wbdu-k', T.botH));
      sec.appendChild(el('p', 'wbdu-k2', T.levelH));
      var recLine = el('p', 'wbdu-sub', T.record(rec(p.lvl)));
      sec.appendChild(seg(T.levelH, LEVELS.map(function (l) { return [l, l]; }), p.lvl, function (l) { p.lvl = l; setPrefs(p); recLine.textContent = T.record(rec(l)); }));
      sec.appendChild(recLine);
      sec.appendChild(el('p', 'wbdu-k2', S.sideH));
      sec.appendChild(seg(S.sideH, [['b', S.side.b], ['w', S.side.w]], p.side, function (sd) { p.side = sd; setPrefs(p); }));
      sec.appendChild(el('p', 'wbdu-sub', S.first));
      sec.appendChild(btn('wbdu-big' + (sv ? ' wbdu-alt' : ''), sv ? T.newGame : T.start, function () { startBot(newBot(p.lvl, p.side)); }));
      sc.appendChild(sec);
      if (PVP.enabled()) PVP.menu(V, sc);
      var ru = el('div', 'wbdu-sec'); ru.appendChild(el('p', 'wbdu-k', T.rulesH)); ru.appendChild(el('p', 'wbdu-rules', S.rules)); sc.appendChild(ru);
    }
    function newBot(lvl, side) {
      var g = { lvl: lvl, side: side, seed: rand32() & 0x7fffffff, over: false, result: null };
      if (kind === 'hangman') { g.word = api.WORDS[api.pickIndex(rand32())]; g.state = api.create(g.word.length); }
      else g.state = api.create();
      return g;
    }

    /* ---------- game view ---------- */
    function buildGame() {
      if (V.chat) V.chat.setGame(null);
      unkey(); if (V.ro) { try { V.ro.disconnect(); } catch (e) { } V.ro = null; }
      body.innerHTML = '';
      var g = el('div', 'wbdu-game');
      var top = el('div', 'wbdu-bar'), stage = el('div', 'wbdu-stage'), bot = el('div', 'wbdu-bar');
      var status = el('div', 'wbdu-status'), line = el('div', 'wbdu-line'), act = el('div', 'wbdu-act');
      status.appendChild(line); status.appendChild(act);
      g.appendChild(top); g.appendChild(stage); g.appendChild(bot); g.appendChild(status);
      body.appendChild(g);
      V.dom = { top: top, bot: bot, stage: stage, line: line, act: act };
      if (kind === 'connect4') buildC4(stage); else buildHM(stage);
    }
    function buildC4(stage) {
      var board = el('div', 'wbdu-c4'); board.setAttribute('role', 'group'); board.setAttribute('aria-label', S.title);
      var cols = [], cells = [];
      for (var c = 0; c < 7; c++) {
        var cb = el('button', 'wbdu-colb'); cb.type = 'button'; cb.setAttribute('data-c', String(c));
        cb.addEventListener('click', onCol);
        for (var r = 0; r < 6; r++) { var cell = el('div', 'wbdu-cell'); cb.appendChild(cell); cells[r * 7 + c] = cell; }
        board.appendChild(cb); cols.push(cb);
      }
      stage.appendChild(board);
      V.dom.board = board; V.dom.cols = cols; V.dom.cells = cells;
      function fit() {
        var w = stage.clientWidth, h = stage.clientHeight;
        var bw = Math.max(200, Math.min(w, Math.floor((h - 4) * 7 / 6.1), 520));
        board.style.width = bw + 'px';
      }
      fit();
      if (typeof global.ResizeObserver === 'function') { V.ro = new ResizeObserver(fit); V.ro.observe(stage); }
    }
    function buildHM(stage) {
      var w = el('div', 'wbdu-hm');
      var gal = el('div'); gal.innerHTML = GAL; w.appendChild(gal.firstChild);
      var word = el('div', 'wbdu-word'); w.appendChild(word);
      var miss = el('div', 'wbdu-miss'); w.appendChild(miss);
      var keys = el('div', 'wbdu-keys'); keys.setAttribute('role', 'group');
      var kb = {};
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (c) {
        var k = btn('wbdu-key', c, function () { guess(c); }); k.setAttribute('aria-label', c); keys.appendChild(k); kb[c] = k;
      });
      var sv = btn('wbdu-key wbdu-solve', S.solve, function () { askSolve(); }); keys.appendChild(sv);
      w.appendChild(keys);
      stage.appendChild(w);
      V.dom.gal = w.querySelector('.wbdu-gal'); V.dom.word = word; V.dom.miss = miss; V.dom.keys = kb; V.dom.solve = sv;
      V.keyFn = function (e) {
        if (sheet.hidden === false || e.metaKey || e.ctrlKey || e.altKey) return;
        var t = e.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
        if (root.querySelector('.wac-panel:not([hidden])')) return;
        var c = String(e.key || '').toUpperCase(); if (/^[A-Z]$/.test(c)) { e.preventDefault(); guess(c); }
      };
      doc.addEventListener('keydown', V.keyFn);
    }

    function render() {
      if (V.dead || !V.g || !V.dom) return;
      var G = V.g, st = G.state, stt = G.bad ? { over: false } : api.status(st), turn = api.turn(st), me = G.side, op = me === 'w' ? 'b' : 'w';
      var over = !!(stt.over || G.result);
      if (kind === 'connect4') renderC4(G, st, stt, over); else renderHM(G, st, stt, over);
      bar(V.dom.top, G.names[op], op, !over && turn === op, G.clock && !over && turn === op ? G.clock : null);
      bar(V.dom.bot, G.names[me], me, !over && turn === me, G.clock && !over && turn === me ? G.clock : null);
      var txt, small = '';
      if (G.bad) txt = T.badMove;
      else if (over) txt = resultText(G, stt);
      else if (V.busy && G.mode === 'pvp') txt = T.sending;
      else if (turn === me) txt = '<b>' + T.yourMove + '</b>';
      else txt = G.mode === 'bot' ? T.thinking : T.theirMove;
      if (kind === 'hangman') small = lastText(G, st);
      if (kind === 'hangman' && over && (st.word || G.word)) small = S.wordWas(st.word || G.word);
      V.dom.line.innerHTML = txt;
      if (small) { var sm = el('small'); sm.textContent = small; V.dom.line.appendChild(sm); }
      endFx(G, over, stt);   /* ARCADEFX1 */
      V.dom.act.innerHTML = '';
      if (over) {
        if (G.mode === 'bot') V.dom.act.appendChild(btn('', T.newGame, function () { startBot(newBot(G.lvl, G.side)); }));
        else V.dom.act.appendChild(btn('', T.menu, function () { showMenu(); }));
      } else if (!G.bad) V.dom.act.appendChild(btn('', T.resign, function () { askResign(); }));
    }
    /* ARCADEFX1: the result slides up when a game ends on this screen (not when a finished game is opened); a win shimmers gold */
    function endFx(G, over, stt) {
      var gk = G.id || G;
      if (!over) { V.liveKey = gk; return; }
      if (V.endKey === gk) return;
      V.endKey = gk;
      if (V.liveKey !== gk || !fxMotion() || G.bad) return;
      var line = V.dom.line, w = G.result ? G.result.winner : stt.winner, won = !!w && w === G.side;
      var dl = kind === 'connect4' && stt.line ? 640 : 0;   /* after the winning sweep */
      line.animate([{ transform: 'translateY(16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, delay: dl, easing: FX_EASE, fill: 'backwards' });
      var b = line.querySelector('b');
      if (won && b && b.animate) b.animate([{ transform: 'scale(.8)', color: '#fff4c8' }, { transform: 'scale(1.14)', offset: 0.55 }, { transform: 'none' }], { duration: 420, delay: dl, easing: FX_EASE, fill: 'backwards' });
      if (won && fxFlair()) { var t = setTimeout(function () { line.classList.add('wbdu-shine'); V.timers.push(setTimeout(function () { line.classList.remove('wbdu-shine'); }, 900)); }, dl); V.timers.push(t); }
    }
    function lastText(G, st) {
      var L = st.last; if (!L) return S.letters(st.len);
      var who = L.mover === G.side ? S.you : (G.mode === 'bot' ? T.bot(G.lvl) : G.names[L.mover]);
      if (L.kind === 'solve') return L.hit ? '' : S.lastWordMiss(who, L.w);
      var n = 0, m = st.moves[st.moves.length - 1].split(':')[1] || ''; for (var i = 0; i < m.length; i++) if (m.charAt(i) === L.c) n++;
      return L.hit ? S.lastHit(who, L.c, n) : S.lastMiss(who, L.c);
    }
    function bar(b, name, side, on, clock) {
      var h = '<span class="wbdu-dot" style="background:' + K.dot[side] + '"></span><span class="wbdu-name"></span>' +
        (clock ? '<span class="wbdu-clock" data-deadline="' + clock + '">' + hms(clock - Date.now()) + '</span>' : '');
      if (b.__h !== h + '|' + name) { b.__h = h + '|' + name; b.innerHTML = h; b.querySelector('.wbdu-name').textContent = name; }
      b.classList.toggle('wbdu-on', !!on);
    }
    function resultText(G, stt) {
      var w = G.result ? G.result.winner : stt.winner, why = T.reason[(G.result && G.result.reason) || stt.reason] || '';
      return '<b>' + (w ? (w === G.side ? T.youWin : T.youLose) : T.drawn) + '</b>' + (why ? ' ' + why + '.' : '');
    }
    function canMove() {
      var G = V.g; if (!G || G.bad || G.result || V.busy) return false;
      if (api.turn(G.state) !== G.side) return false;
      if (G.mode === 'pvp' && !G.active) return false;
      return !api.status(G.state).over;
    }

    /* Connect Four */
    function renderC4(G, st, stt, over) {
      var d = V.dom, cells = st.cells, last = api.lastCell(st), win = {};
      (stt.line || []).forEach(function (p) { win[p[0] * 7 + p[1]] = 1; });
      var dropAt = V.dropAt; V.dropAt = -1;
      for (var i = 0; i < 42; i++) {
        var ch = cells.charAt(i), cell = d.cells[i], key = ch + (win[i] ? 'W' : '') + (last && last[0] * 7 + last[1] === i ? 'L' : '');
        if (cell.__k === key && i !== dropAt) continue;
        cell.__k = key; cell.innerHTML = '';
        if (ch === '.') continue;
        var disc = el('div', 'wbdu-disc ' + ch + (win[i] ? ' wbdu-win' : (key.indexOf('L') >= 0 ? ' wbdu-last' : '')));
        if (i === dropAt && !reduced()) { var r = (i / 7) | 0; disc.classList.add('wbdu-drop'); disc.style.setProperty('--dr', String(r + 1)); disc.style.setProperty('--dt', (260 + r * 45) + 'ms'); V.dropEnd = performance.now() + 260 + r * 45; }   /* ARCADEFX1 */
        cell.appendChild(disc);
      }
      /* ARCADEFX1: a light runs along the winning four (after the last disc lands) and the other discs dim */
      var line4 = stt.line || [];
      var gk = G.id || G;
      d.board.style.setProperty('--wbdu-dimdl', (line4.length && V.liveKey === gk ? Math.max(0, Math.round((V.dropEnd || 0) - performance.now())) : 0) + 'ms');   // dim once the last disc lands
      d.board.classList.toggle('wbdu-won', line4.length > 0);
      if (line4.length && V.liveKey === gk && V.sweptKey !== gk && fxMotion()) {
        V.sweptKey = gk;
        var base = Math.max(0, (V.dropEnd || 0) - performance.now());
        line4.forEach(function (p, k) {
          var dc = d.cells[p[0] * 7 + p[1]].querySelector('.wbdu-disc'); if (!dc) return;
          dc.animate([{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.16)', filter: 'brightness(1.7)', offset: 0.4 }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 300, delay: base + k * 90, easing: FX_EASE });
        });
      } else if (line4.length) V.sweptKey = gk;
      var can = canMove();
      for (var c = 0; c < 7; c++) {
        var full = cells.charAt(c) !== '.', b = d.cols[c];
        b.disabled = !can || full; b.classList.toggle('wbdu-can', can && !full);
        b.setAttribute('aria-label', S.col(c + 1));
      }
    }
    function onCol(e) {
      var c = +e.currentTarget.getAttribute('data-c');
      if (!canMove()) return;
      play(String(c + 1));
    }

    /* Hangman */
    function renderHM(G, st, stt, over) {
      var d = V.dom, word = st.word || G.word || '', show = over && word;
      var pcs = d.gal.querySelectorAll('.wbdu-pc');
      var gk = G.id || G, live = V.liveKey === gk && V.hmKey === gk && fxMotion(); V.hmKey = gk;   /* ARCADEFX1: no replay when a game opens */
      for (var i = 0; i < pcs.length; i++) {
        var was = pcs[i].classList.contains('on'), on = i < st.misses;
        pcs[i].classList.toggle('on', on);
        if(on && !was && live && pcs[i].animate){
          var strokes=pcs[i].querySelectorAll('path');
          for(var j=0;j<strokes.length;j++){
            strokes[j].animate([
              {strokeDashoffset:1, strokeDasharray:'1 1',fillOpacity:0},
              {strokeDashoffset:0, strokeDasharray:'1 1',fillOpacity:1}
            ],{duration:350,delay:j*26,easing:FX_EASE,fill:'backwards'});
          }
        }
      }
      var key = st.mask + '|' + (show ? word : '');
      if (d.word.__k !== key) {
        var prev = d.word.__mask || '', nNew = 0;
        d.word.innerHTML = '';
        for (var j = 0; j < st.len; j++) {
          var m = st.mask.charAt(j), t = m !== '.' ? m : (show ? word.charAt(j) : '');
          var lt = el('div', 'wbdu-lt' + (m === '.' && show ? ' wbdu-rev' : '') + (m !== '.' && prev && prev.charAt(j) === '.' && !reduced() ? ' wbdu-new' : ''), t);
          if (lt.classList.contains('wbdu-new')) lt.style.setProperty('--fd', (nNew++ * 70) + 'ms');   /* ARCADEFX1: several letters flip in turn */
          d.word.appendChild(lt);
        }
        d.word.__k = key; d.word.__mask = st.mask;
        d.word.setAttribute('aria-label', st.mask.replace(/\./g, '_').split('').join(' '));
      }
      var wrong = [];
      for (var q = 0; q < st.guessed.length; q++) { var c = st.guessed.charAt(q); if (st.mask.indexOf(c) < 0) wrong.push(c); }
      d.miss.innerHTML = '';
      d.miss.appendChild(doc.createTextNode(S.misses(st.misses) + (wrong.length || st.tries.length ? ': ' : '')));
      wrong.concat(st.tries).forEach(function (x) { d.miss.appendChild(el('s', '', x)); });
      var can = canMove();
      Object.keys(d.keys).forEach(function (L) {
        var k = d.keys[L], used = st.guessed.indexOf(L) >= 0;
        var cls = 'wbdu-key' + (used ? (st.mask.indexOf(L) >= 0 ? ' hit' : ' miss') : '');
        if (k.className !== cls) { var shake = live && / miss$/.test(cls) && k.className === 'wbdu-key'; k.className = cls; if (shake && k.animate) k.animate([{ transform: 'none' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(2px)' }, { transform: 'none' }], { duration: 320, easing: 'ease-out' }); }
        k.disabled = !can || used;
      });
      d.solve.disabled = !can;
    }
    function guess(c) { var G = V.g; if (!G || !canMove() || !api.isLegal(G.state, c)) return; play(c); }
    function askSolve() {
      if (!canMove()) return;
      sheet.innerHTML = '';
      var card = el('div', 'wbdu-card');
      card.appendChild(el('h3', '', S.solveH));
      card.appendChild(el('p', 'wbdu-sub', S.letters(V.g.state.len) + '. ' + S.solveNote));
      var inp = el('input', 'wbdu-in'); inp.type = 'text'; inp.maxLength = V.g.state.len; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.setAttribute('autocapitalize', 'characters'); inp.setAttribute('aria-label', S.solveH);
      var msg = el('p', 'wbdu-msg wbdu-bad');
      var row = el('div', 'wbdu-btns');
      var go = btn('wbdu-big', S.solveGo, function () {
        var w = '=' + String(inp.value || '').toUpperCase().replace(/[^A-Z]/g, '');
        if (!api.isLegal(V.g.state, w)) { msg.textContent = S.letters(V.g.state.len) + '.'; return; }
        sheet.hidden = true; play(w);
      });
      row.appendChild(btn('wbdu-big wbdu-alt', T.cancel, function () { sheet.hidden = true; }));
      row.appendChild(go);
      inp.addEventListener('keydown', function (e) { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go.click(); } if (e.key === 'Escape') sheet.hidden = true; });
      card.appendChild(inp); card.appendChild(msg); card.appendChild(row);
      sheet.appendChild(card); sheet.hidden = false;
      setTimeout(function () { try { inp.focus(); } catch (e) { } }, 30);
    }

    /* ---------- a move (mine) ---------- */
    function play(raw) {
      var G = V.g;
      if (G.mode === 'bot') {
        var mv = kind === 'hangman' ? api.annotate(G.state, raw, G.word) : raw;
        var prev = G.state;
        try { G.state = api.apply(prev, mv); } catch (e) { render(); return; }
        if (kind === 'connect4') V.dropAt = dropIndex(prev, raw);
        saveBot(); render(); afterMove();
      } else PVP.move(V, raw);
    }
    function dropIndex(prev, raw) { var c = +raw - 1; for (var r = 5; r >= 0; r--) if (prev.cells.charAt(r * 7 + c) === '.') return r * 7 + c; return -1; }
    V.dropIndex = dropIndex;

    function askResign() {
      sheet.innerHTML = '';
      var card = el('div', 'wbdu-card'); card.appendChild(el('p', '', T.resignAsk));
      var row = el('div', 'wbdu-btns');
      row.appendChild(btn('wbdu-big wbdu-alt', T.keep, function () { sheet.hidden = true; }));
      row.appendChild(btn('wbdu-big', T.resignYes, function () { sheet.hidden = true; resign(); }));
      card.appendChild(row); sheet.appendChild(card); sheet.hidden = false;
    }
    function resign() {
      var G = V.g; if (!G) return;
      if (G.mode === 'bot') { G.result = { winner: G.side === 'w' ? 'b' : 'w', reason: 'resign' }; finishBot(); render(); }
      else PVP.resign(V);
    }

    /* ---------- vs bot ---------- */
    function startBot(sv) {
      clearTimers(); V.screen = 'game'; V.busy = false;
      V.g = { mode: 'bot', lvl: sv.lvl, side: sv.side, seed: sv.seed | 0, state: sv.state, word: sv.word || null, result: sv.result || null, names: {} };
      V.g.names[sv.side] = T.you; V.g.names[sv.side === 'w' ? 'b' : 'w'] = T.bot(sv.lvl);
      buildGame(); saveBot(); render(); afterMove();
    }
    function saveBot() {
      var G = V.g; if (!G || G.mode !== 'bot') return;
      var m = lsMine(); m[kind] = { lvl: G.lvl, side: G.side, seed: G.seed, state: G.state, word: G.word, result: G.result, over: !!G.result || api.status(G.state).over, at: Date.now() };
      lsSave(m);
    }
    function finishBot() {
      var G = V.g; if (G.booked) return; G.booked = true;
      var s = api.status(G.state), w = G.result ? G.result.winner : s.winner;
      var m = lsMine(); m.rec = m.rec || {}; m.rec[kind] = m.rec[kind] || {};
      var r = m.rec[kind][G.lvl] = m.rec[kind][G.lvl] || { w: 0, l: 0, d: 0 };
      if (!w) r.d++; else if (w === G.side) r.w++; else r.l++;
      m[kind] = { lvl: G.lvl, side: G.side, seed: G.seed, state: G.state, word: G.word, result: G.result, over: true, at: Date.now() };
      lsSave(m);
    }
    function afterMove() {
      var G = V.g; if (!G || G.mode !== 'bot') return;
      var s = api.status(G.state);
      if (s.over || G.result) { finishBot(); render(); return; }
      if (api.turn(G.state) === G.side) return;
      V.busy = true; render();
      var t0 = Date.now(), want = G.state, seed = (G.seed + G.state.moves.length * 7919) | 0;
      botMove(kind, api, want, G.lvl, seed).then(function (r) {
        var wait = Math.max(0, (kind === 'hangman' ? 700 : 450) - (Date.now() - t0));
        V.timers.push(setTimeout(function () {
          if (V.dead || V.g !== G || G.state !== want || G.result) return;
          V.busy = false;
          var prev = G.state;
          try { G.state = api.apply(prev, kind === 'hangman' ? api.annotate(prev, r.move, G.word) : r.move); } catch (e) { render(); return; }
          if (kind === 'connect4') V.dropAt = dropIndex(prev, r.move);
          saveBot(); render(); afterMove();
        }, wait));
      }, function () { if (V.g === G) { V.busy = false; render(); } });
    }

    V.render = render; V.buildGame = buildGame; V.showMenu = showMenu; V.clearTimers = clearTimers;
    if (opts.pvpGame) PVP.openGame(V, opts.pvpGame); else showMenu();
    return V;
  }

  /* =====================================================================================
   * ONLINE: the arcade_* RPCs shared with chess/checkers/Words; moves through Edge Function arcade-move.
   * ===================================================================================== */
  var PVP = (function () {
    var on = null, probing = null, list = null, seeking = null, lens = {};
    function SB() { return tryv(function () { return global.WBW_SB && WBW_SB.session && WBW_SB.session() ? WBW_SB : null; }, null); }
    function enabled() { return !!CFG.pvp && on === true; }
    function probe() {
      var api = SB(); if (!CFG.pvp || !api) return Promise.resolve(false);
      if (on !== null) return Promise.resolve(on);
      if (probing) return probing;
      var tok = tryv(function () { return api.session().access_token; }, null); if (!tok) return Promise.resolve(false);
      probing = fetch(api.url + '/rest/v1/rpc/arcade_list', { method: 'POST', headers: { apikey: api.anonKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: '{}' })
        .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } return { s: r.status, j: j }; }); })
        .then(function (r) { probing = null; if (r.s >= 200 && r.s < 300) { on = true; list = norm(r.j); return true; } if (r.s === 404 || (r.j && /^(PGRST202|42883)$/.test(r.j.code || ''))) on = false; return false; },
              function () { probing = null; return false; });
      return probing;
    }
    function call(name, args) { var api = SB(); if (!api) return Promise.reject(new Error('off')); if (name === 'arcade_move') return edge(api, args, false); return Promise.resolve().then(function () { return api.rpc(name, args); }); }
    function edge(api, args, retried) {
      var tok = tryv(function () { return api.session().access_token; }, null);
      if (!tok) return Promise.reject(new Error('signed out'));
      return fetch(api.url + '/functions/v1/arcade-move', { method: 'POST', headers: { apikey: api.anonKey, Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) })
        .then(function (r) { return r.text().then(function (t) { var j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { } return { r: r, j: j }; }); })
        .then(function (x) {
          if (x.r.status === 401 && !retried && api.refresh) return Promise.resolve(api.refresh()).then(function (ok) { if (ok && ok.ok) return edge(api, args, true); throw new Error('signed out'); });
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
    function refresh() { return call('arcade_list', {}).then(function (d) { list = norm(d); return list; }); }
    function say(V, m, bad) { var e = V.root.querySelector('.wbdu-pvpmsg'); if (e) { e.textContent = m || ''; e.classList.toggle('wbdu-bad', !!bad); } }

    function rowFor(V, g) {
      var row = el('div', 'wbdu-row');
      var who = el('div', 'wbdu-who'); who.appendChild(el('b', '', T.vs(String(g.opponent_name || 'General').slice(0, 40))));
      var s = T.st[g.state] || '';
      if ((g.state === 'yours' || g.state === 'theirs') && g.turn_deadline) s += ' · ' + T.left(hms(Date.parse(g.turn_deadline) - Date.now()));
      if (g.state === 'over' && (g.winner || g.reason)) s += ' · ' + (g.winner ? (g.winner === g.my_side ? T.youWin : T.youLose) : T.drawn);
      who.appendChild(el('span', g.state === 'yours' || g.state === 'invited' ? 'wbdu-hot' : '', s)); row.appendChild(who);
      if (g.state === 'invited') {
        row.appendChild(btn('', T.accept, function () { respond(V, g, true); }));
        row.appendChild(btn('', T.decline, function () { respond(V, g, false); }));
      } else if (g.state === 'sent') row.appendChild(btn('', T.cancel, function () { respond(V, g, false); }));
      else row.appendChild(btn('', T.open, function () { openGame(V, g.id); }));
      return row;
    }
    function menu(V, sc) {
      var sec = el('div', 'wbdu-sec'); sec.setAttribute('data-pvp', '1');
      sec.appendChild(el('p', 'wbdu-k', T.pvpH));
      sec.appendChild(el('p', 'wbdu-sub', T.pvpSub));
      sec.appendChild(btn('wbdu-big wbdu-alt', T.pickBtn, function () { pick(V); }));
      var find = el('div'); sec.appendChild(find);
      sec.appendChild(el('p', 'wbdu-msg wbdu-pvpmsg'));
      var games = el('div'); sec.appendChild(games);
      sc.appendChild(sec);
      function paintFind() {
        find.innerHTML = '';
        if (!seeking) return;
        find.appendChild(el('p', 'wbdu-k2', T.findH));
        if (seeking.indexOf(V.kind) < 0) { var fb = btn('wbdu-big', T.findBtn, function () { seek(V, fb, repaint); }); find.appendChild(fb); return; }
        var row = el('div', 'wbdu-row'); row.setAttribute('data-seeking', '1');
        var who = el('div', 'wbdu-who'); who.appendChild(el('b', '', T.seekingB)); who.appendChild(el('span', '', T.seekingS)); row.appendChild(who);
        row.appendChild(btn('', T.cancel, function () { call('arcade_seek_cancel', { p_kind: V.kind }).then(refresh).then(repaint, function (e) { say(V, why(e), true); }); }));
        find.appendChild(row);
      }
      function paint() {
        games.innerHTML = '';
        var mine = (list || []).filter(function (g) { return g.kind === V.kind; });
        if (!mine.length) return;
        games.appendChild(el('p', 'wbdu-k2', T.gamesH));
        mine.forEach(function (g) { games.appendChild(rowFor(V, g)); });
      }
      function repaint() { if (!V.dead && V.screen === 'menu') { paintFind(); paint(); } }
      paintFind(); paint();
      refresh().then(repaint, function () { });
      var tick = 0;
      V.timers.push(setInterval(function () {
        if (V.dead || V.screen !== 'menu') return;
        var looking = !!(seeking && seeking.indexOf(V.kind) >= 0);
        if (!looking && ++tick % 3) return;
        refresh().then(repaint, function () { });
      }, 10000));
    }
    function seek(V, b, repaint) {
      b.disabled = true; say(V, T.finding);
      call('arcade_seek', { p_kind: V.kind }).then(function (d) {
        return refresh().then(function () {
          if (d && d.matched && d.game && typeof d.game.id === 'string') { say(V, T.matched); openGame(V, d.game.id); return; }
          say(V, ''); repaint();
        });
      }, function (e) { b.disabled = false; say(V, why(e), true); });
    }
    function respond(V, g, yes) {
      call('arcade_respond', { p_game: g.id, p_accept: !!yes }).then(refresh).then(function () { if (yes) openGame(V, g.id); else V.showMenu(); }, function (e) { say(V, why(e), true); });
    }
    function pick(V) {
      var S = KINDS[V.kind].S;
      V.clearTimers(); V.screen = 'pick';
      var body = V.body; body.innerHTML = '';
      var sc = el('div', 'wbdu-scroll'); body.appendChild(sc);
      var sec = el('div', 'wbdu-sec'); sc.appendChild(sec);
      sec.appendChild(el('p', 'wbdu-k', T.pickH));
      var box = el('div'); sec.appendChild(box);
      var side = 'b', chosen = null, msg = el('p', 'wbdu-msg');
      var sendB = btn('wbdu-big', T.send, function () {
        if (!chosen) return;
        sendB.disabled = true; msg.textContent = T.sending; msg.classList.remove('wbdu-bad');
        call('arcade_challenge', { p_kind: V.kind, p_opponent: chosen, p_side: side }).then(function () {
          return refresh().then(function () { V.showMenu(); say(V, T.sentOk); });
        }, function (e) { sendB.disabled = false; msg.textContent = why(e); msg.classList.add('wbdu-bad'); });
      });
      sendB.disabled = true;
      call('fs_list', {}).then(function (d) {
        var sol = (d && Array.isArray(d.soldiers) ? d.soldiers : []).filter(function (x) { return x && typeof x.id === 'string'; });
        if (!sol.length) { box.appendChild(el('p', 'wbdu-sub', T.none)); return; }
        sol.forEach(function (x) {
          var r = el('div', 'wbdu-row'), w = el('div', 'wbdu-who'), b = el('b', '', String(x.name || x.username || 'General').slice(0, 40));
          w.appendChild(b); if (x.username) w.appendChild(el('span', '', '@' + String(x.username).slice(0, 40)));
          r.appendChild(w);
          var c = btn('', T.pickBtn, function () {
            chosen = x.id; sendB.disabled = false;
            Array.prototype.forEach.call(box.querySelectorAll('.wbdu-row'), function (rr) { rr.style.background = ''; });
            r.style.background = 'rgba(84,67,26,.55)';
          });
          c.setAttribute('aria-label', T.pickBtn + ' ' + b.textContent);
          r.appendChild(c); box.appendChild(r);
        });
      }, function () { box.appendChild(el('p', 'wbdu-sub wbdu-bad', T.err)); });
      sec.appendChild(el('p', 'wbdu-k2', S.sideH));
      var sg = el('div', 'wbdu-seg');
      [['b', S.side.b], ['w', S.side.w]].forEach(function (it) {
        var b = btn('', it[1], function () { side = it[0]; Array.prototype.forEach.call(sg.children, function (c) { c.setAttribute('aria-pressed', String(c === b)); }); });
        b.setAttribute('aria-pressed', String(it[0] === side)); sg.appendChild(b);
      });
      sec.appendChild(sg);
      sec.appendChild(sendB); sec.appendChild(msg);
    }
    // Hangman needs the word's length before the first guess; the server tells the two players (never the word)
    function lenFor(V, d) {
      if (V.kind !== 'hangman') return Promise.resolve(0);
      var moves = Array.isArray(d.moves) ? d.moves : [];
      var L = moves.length ? V.api.lenOf(moves) : lens[d.id];
      if (L) return Promise.resolve(L);
      return call('arcade_move', { p_game: d.id, p_view: true }).then(function (r) { var n = r && +r.len; if (n >= 4 && n <= 12) lens[d.id] = n; return lens[d.id] || 0; });
    }
    function apply(V, d, L) {
      var api = V.api, moves = Array.isArray(d.moves) ? d.moves : [], bad = false, st;
      try { st = V.kind === 'hangman' ? api.create(L || api.lenOf(moves) || 6) : api.create(); } catch (e) { st = api.create(6); bad = true; }
      for (var i = 0; i < moves.length && !bad; i++) { try { st = api.apply(st, moves[i]); } catch (e) { bad = true; } }
      if (V.kind === 'hangman' && !L && !moves.length) bad = true;
      var me = d.my_side === 'w' ? 'w' : 'b', op = me === 'w' ? 'b' : 'w', names = {};
      names[me] = T.you; names[op] = String(((me === 'w' ? d.black : d.white) || {}).name || 'General').slice(0, 40);
      var prev = V.g && V.g.id === d.id ? V.g.state : null;
      V.g = { mode: 'pvp', id: d.id, side: me, state: st, names: names, bad: bad, active: d.status === 'active',
        result: d.status === 'finished' ? { winner: d.winner || null, reason: d.reason || null } : null,
        clock: d.status === 'active' && d.turn_deadline ? Date.parse(d.turn_deadline) : null };
      if (V.kind === 'connect4' && prev && st.moves.length === prev.moves.length + 1) V.dropAt = V.dropIndex(prev, st.moves[st.moves.length - 1]);
      if (V.chat && typeof d.id === 'string') V.chat.setGame(d.id);
    }
    function load(V, id) {
      return call('arcade_game', { p_game: id }).then(function (d) {
        if (V.dead || V.screen !== 'game' || !d) return;
        return lenFor(V, d).then(function (L) { if (V.dead || V.screen !== 'game') return; apply(V, d, L); V.render(); });
      });
    }
    function openGame(V, id) {
      V.clearTimers(); V.screen = 'game'; V.busy = false; V.g = null; V.buildGame();
      V.pvpReload = function () { return load(V, id); };
      load(V, id).catch(function () { if (V.dom) V.dom.line.textContent = T.err; });
      var tick = 0;
      V.timers.push(setInterval(function () {
        if (V.dead || V.screen !== 'game' || !V.g) return;
        tick++;
        if (tick % 10 === 0 && V.g.active && !V.busy && V.api.turn(V.g.state) !== V.g.side) load(V, id).catch(function () { });
        Array.prototype.forEach.call(V.root.querySelectorAll('.wbdu-clock[data-deadline]'), function (c) { c.textContent = hms(+c.getAttribute('data-deadline') - Date.now()); });
      }, 1000));
    }
    function move(V, raw) {
      var G = V.g, ply = G.state.moves.length, prev = G.state;
      if (V.kind === 'connect4') { try { G.state = V.api.apply(prev, raw); V.dropAt = V.dropIndex(prev, raw); } catch (e) { return; } }
      V.busy = true; V.render();
      call('arcade_move', { p_game: G.id, p_ply: ply, p_move: raw }).then(function (d) {
        V.busy = false; if (V.dead || V.g !== G) return;
        if (d && typeof d === 'object') return lenFor(V, d).then(function (L) { if (!V.dead) { V.dropAt = -1; var keep = V.g.state; apply(V, d, L); if (V.kind === 'connect4' && keep.moves.length === V.g.state.moves.length) V.dropAt = -1; V.render(); } });
        V.render();
      }, function (e) {
        V.busy = false; if (V.dead || V.g !== G) return;
        G.state = prev; V.render(); if (V.dom) V.dom.line.textContent = why(e);
        if (/ab_(stale|not_your_turn|over)/.test(String((e && e.message) || '')) && V.pvpReload) {
          var msg = why(e); V.pvpReload().then(function () { if (V.dom && !V.dead) V.dom.line.textContent = msg; }, function () { });
        }
      });
    }
    function resign(V) {
      call('arcade_resign', { p_game: V.g.id }).then(function (d) {
        if (d && typeof d === 'object') return lenFor(V, d).then(function (L) { apply(V, d, L); V.render(); });
      }).catch(function (e) { if (V.dom) V.dom.line.textContent = why(e); });
    }
    return { enabled: enabled, probe: probe, menu: menu, openGame: openGame, move: move, resign: resign, refresh: refresh };
  })();

  global.WBW_DUO_UI = {
    open: function (container, kind, opts) {
      var go = function () { return open(container, kind, opts); };
      return CFG.pvp ? PVP.probe().then(go, go) : Promise.resolve(go());
    },
    close: close,
    current: function () { return VIEW; },
    pvp: PVP,
    strings: T
  };
})(typeof window !== 'undefined' ? window : this);
