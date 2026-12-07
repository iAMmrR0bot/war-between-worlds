/*
 * arcade checkers rules + bot (FIX100_ARCADE_CHECKERS). WAR BETWEEN WORLDS · Arcade.
 * Plain JS, no libraries, no DOM. Runs in the page, in a Web Worker (importScripts) and in node (require).
 *
 * RULE SET: American / English draughts (PROPOSED, pending Tom):
 *   8x8 board, 12 men each on the dark squares, Black moves first. Men move one square diagonally forward;
 *   kings one square diagonally either way (no flying kings). Captures are compulsory: when any jump exists the
 *   mover must jump, choosing freely among the jumping moves (no "take the most" rule). A multi-jump must be
 *   completed. A man that reaches the far row is crowned and its move ends there, even mid-jump. A piece cannot be
 *   jumped twice in one move; jumped pieces leave the board when the move completes.
 *   A side with no legal move (or no pieces) loses.
 *   Draws (PROPOSED): the same position with the same side to move for the third time, or 80 plies (40 moves each)
 *   with no capture and no man move.
 * Squares use the standard 1-32 numbering: 1-4 is Black's back row (top of the diagram), 29-32 White's back row.
 *
 * Public state is an immutable plain object: { v, board: 32 chars ('.', b, B, w, W), turn: 'b'|'w', quiet, hist, moves }
 * Moves are strings in standard notation: "11-15" (step) or "15x24x31" (jumps, every landing square listed).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WBW_CHECKERS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RULES = 'checkers-us-1';
  var DRAW_QUIET = 80;    // PROPOSED: plies without a capture or a man move

  /* geometry: idx 0..31, row r = idx>>2 (0 = top), dark squares where (r + f) is odd */
  function rc(i) { var r = i >> 2, f = ((i & 3) << 1) + ((r & 1) ? 0 : 1); return [r, f]; }
  function idxOf(r, f) { if (r < 0 || r > 7 || f < 0 || f > 7 || !((r + f) & 1)) return -1; return r * 4 + (f >> 1); }
  var DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];   // 0,1 = up (toward row 0), 2,3 = down
  var STEP = [], JUMP = [];
  for (var i0 = 0; i0 < 32; i0++) {
    var p0 = rc(i0), st = [], ju = [];
    for (var d0 = 0; d0 < 4; d0++) {
      st.push(idxOf(p0[0] + DIRS[d0][0], p0[1] + DIRS[d0][1]));
      ju.push(idxOf(p0[0] + 2 * DIRS[d0][0], p0[1] + 2 * DIRS[d0][1]));
    }
    STEP.push(st); JUMP.push(ju);
  }
  // pieces: 1 black man, 2 black king, -1 white man, -2 white king. Black moves down (dirs 2,3), white up (0,1).
  function dirsFor(pc) { return pc === 1 ? [2, 3] : pc === -1 ? [0, 1] : [0, 1, 2, 3]; }
  var DIRS_B = [2, 3], DIRS_W = [0, 1], DIRS_K = [0, 1, 2, 3];
  function dirsOf(pc) { return pc === 1 ? DIRS_B : pc === -1 ? DIRS_W : DIRS_K; }
  function crownRow(pc) { return pc === 1 ? 7 : pc === -1 ? 0 : -1; }

  function decode(s) {
    if (typeof s !== 'string' || s.length !== 32 || /[^.bBwW]/.test(s)) throw new Error('checkers: bad board');
    var b = new Int8Array(32);
    for (var i = 0; i < 32; i++) { var c = s.charAt(i); b[i] = c === 'b' ? 1 : c === 'B' ? 2 : c === 'w' ? -1 : c === 'W' ? -2 : 0; }
    return b;
  }
  function encode(b) { var s = ''; for (var i = 0; i < 32; i++) s += b[i] === 1 ? 'b' : b[i] === 2 ? 'B' : b[i] === -1 ? 'w' : b[i] === -2 ? 'W' : '.'; return s; }

  /* move generation on an Int8Array board. A move = { path: [from, ..., to], caps: [idx...] , crown: bool } */
  function jumpsFrom(b, from, pc, out) {
    var path = [from], caps = [];
    b[from] = 0;
    (function rec(at, piece) {
      var ds = dirsOf(piece), found = false;
      for (var k = 0; k < ds.length; k++) {
        var over = STEP[at][ds[k]], land = JUMP[at][ds[k]];
        if (over < 0 || land < 0 || b[land] !== 0) continue;
        var v = b[over];
        if (!v || (v > 0) === (piece > 0) || caps.indexOf(over) >= 0) continue;
        found = true;
        caps.push(over); path.push(land);
        var crowns = (land >> 2) === crownRow(piece);
        if (crowns) out.push({ path: path.slice(), caps: caps.slice(), crown: true });
        else rec(land, piece);
        caps.pop(); path.pop();
      }
      if (!found && caps.length) out.push({ path: path.slice(), caps: caps.slice(), crown: false });
    })(from, pc);
    b[from] = pc;
    return out;
  }

  function genMoves(b, side) {   // side: 1 black, -1 white
    var jumps = [], steps = [], i, k;
    for (i = 0; i < 32; i++) {
      var pc = b[i];
      if (!pc || (pc > 0) !== (side > 0)) continue;
      jumpsFrom(b, i, pc, jumps);
    }
    if (jumps.length) return jumps;
    for (i = 0; i < 32; i++) {
      var pc2 = b[i];
      if (!pc2 || (pc2 > 0) !== (side > 0)) continue;
      var ds = dirsOf(pc2);
      for (k = 0; k < ds.length; k++) {
        var t = STEP[i][ds[k]];
        if (t >= 0 && b[t] === 0) steps.push({ path: [i, t], caps: [], crown: (t >> 2) === crownRow(pc2) });
      }
    }
    return steps;
  }

  function notation(m) { return m.path.map(function (x) { return x + 1; }).join(m.caps.length ? 'x' : '-'); }

  function doMove(b, m) {   // mutates b; returns undo info
    var from = m.path[0], to = m.path[m.path.length - 1], pc = b[from], caps = [];
    for (var i = 0; i < m.caps.length; i++) { caps.push(b[m.caps[i]]); b[m.caps[i]] = 0; }
    b[from] = 0;
    b[to] = m.crown ? (pc > 0 ? 2 : -2) : pc;
    return { pc: pc, caps: caps };
  }
  function undoMove(b, m, u) {
    var from = m.path[0], to = m.path[m.path.length - 1];
    b[to] = 0; b[from] = u.pc;
    for (var i = 0; i < m.caps.length; i++) b[m.caps[i]] = u.caps[i];
  }

  /* ---------- public immutable layer ---------- */
  var START = 'bbbbbbbbbbbb........wwwwwwwwwwww';
  function key(board, turn) { return board + turn; }
  function create(board, turn) {
    var bs = board || START; decode(bs);
    var t = turn === 'w' ? 'w' : 'b';
    return { v: RULES, board: bs, turn: t, quiet: 0, hist: [key(bs, t)], moves: [] };
  }
  function sideOf(t) { return t === 'b' ? 1 : -1; }

  function statusOf(st) {
    var b = decode(st.board), ms = genMoves(b, sideOf(st.turn));
    if (!ms.length) { var w = st.turn === 'b' ? 'w' : 'b'; return { over: true, result: w === 'b' ? 'black' : 'white', reason: 'nomoves', winner: w, turn: st.turn }; }
    var last = st.hist[st.hist.length - 1], n = 0;
    for (var i = 0; i < st.hist.length; i++) if (st.hist[i] === last) n++;
    if (n >= 3) return { over: true, result: 'draw', reason: 'threefold', winner: null, turn: st.turn };
    if (st.quiet >= DRAW_QUIET) return { over: true, result: 'draw', reason: 'quiet', winner: null, turn: st.turn };
    return { over: false, result: null, reason: null, winner: null, turn: st.turn, mustJump: ms[0].caps.length > 0 };
  }

  function legalList(st) { return genMoves(decode(st.board), sideOf(st.turn)); }
  function legalMoves(st) {
    if (statusOf(st).over) return [];
    return legalList(st).map(function (m) { return { move: notation(m), path: m.path.map(function (x) { return x + 1; }), caps: m.caps.map(function (x) { return x + 1; }), crown: m.crown, jump: m.caps.length > 0 }; });
  }
  function isLegal(st, mvs) { if (statusOf(st).over) return false; return legalList(st).some(function (m) { return notation(m) === mvs; }); }

  function apply(st, mvs) {
    if (statusOf(st).over) throw new Error('checkers: game over');
    var b = decode(st.board), list = genMoves(b, sideOf(st.turn)), m = null;
    for (var i = 0; i < list.length; i++) if (notation(list[i]) === mvs) { m = list[i]; break; }
    if (!m) throw new Error('checkers: illegal move ' + mvs);
    var man = Math.abs(b[m.path[0]]) === 1;
    doMove(b, m);
    var nb = encode(b), nt = st.turn === 'b' ? 'w' : 'b';
    var reset = m.caps.length > 0 || man;
    var hist = reset ? [] : st.hist.slice();
    hist.push(key(nb, nt));
    return { v: RULES, board: nb, turn: nt, quiet: reset ? 0 : st.quiet + 1, hist: hist, moves: st.moves.concat([mvs]) };
  }
  function replay(list, board, turn) { var s = create(board, turn); for (var i = 0; i < list.length; i++) s = apply(s, list[i]); return s; }

  function perft(board, turn, depth) {
    var b = decode(board || START);
    function rec(side, d) {
      var ms = genMoves(b, side); if (d === 1) return ms.length;
      var n = 0;
      for (var i = 0; i < ms.length; i++) { var u = doMove(b, ms[i]); n += rec(-side, d - 1); undoMove(b, ms[i], u); }
      return n;
    }
    return depth === 0 ? 1 : rec(sideOf(turn || 'b'), depth);
  }

  /* 8x8 for the renderer: null on light squares, '' empty, else the piece char */
  function board(st) {
    var rows = [];
    for (var r = 0; r < 8; r++) { var row = []; for (var f = 0; f < 8; f++) { var i = idxOf(r, f); row.push(i < 0 ? null : (st.board.charAt(i) === '.' ? '' : st.board.charAt(i))); } rows.push(row); }
    return rows;
  }
  function captured(st) {
    var nb = 0, nw = 0; for (var i = 0; i < 32; i++) { var c = st.board.charAt(i); if (c === 'b' || c === 'B') nb++; else if (c === 'w' || c === 'W') nw++; }
    return { b: Math.max(0, 12 - nb), w: Math.max(0, 12 - nw) };   // pieces each side has lost
  }

  /* ---------- bot ---------- */
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0); }; }
  // man value grows as it advances; kings 175; back-row men guard the crowning squares; centre control
  var CENTER = [0,0,0,0, 0,0,0,0, 0,3,3,0, 0,4,4,0, 0,4,4,0, 0,3,3,0, 0,0,0,0, 0,0,0,0];
  function evaluate(b, side) {
    var s = 0, nb = 0, nw = 0;
    for (var i = 0; i < 32; i++) {
      var pc = b[i]; if (!pc) continue;
      var r = i >> 2, v;
      if (pc === 1) { v = 100 + r * 3 + CENTER[i] + (r === 0 ? 6 : 0); nb++; }
      else if (pc === -1) { v = 100 + (7 - r) * 3 + CENTER[i] + (r === 7 ? 6 : 0); nw++; }
      else { v = 175 + CENTER[i]; if (pc > 0) nb++; else nw++; }
      s += pc > 0 ? v : -v;
    }
    // ahead in material: trade down (more value per remaining piece)
    if (nb !== nw && nb + nw > 0) s += (nb > nw ? 1 : -1) * Math.round(250 / (nb + nw));
    // FIX100_CHECKERS_BOT: endgame, ahead: the stronger side's kings close in on the enemy instead of drifting (draws by 40 quiet moves)
    if (nb !== nw && nb + nw <= 10) {
      var up = nb > nw ? 1 : -1, pen = 0;
      for (var i2 = 0; i2 < 32; i2++) {
        var k2 = b[i2]; if (k2 !== 2 * up) continue;
        var a2 = rc(i2), dmin = 8;
        for (var j2 = 0; j2 < 32; j2++) { var e2 = b[j2]; if (!e2 || (e2 > 0) === (up > 0)) continue; var c2 = rc(j2), dd = Math.max(Math.abs(a2[0] - c2[0]), Math.abs(a2[1] - c2[1])); if (dd < dmin) dmin = dd; }
        pen += dmin;
      }
      s -= up * pen * 3;
    }
    return s * side;
  }
  // FIX100_CHECKERS_BOT (Tom 12-07 "It just makes moves that are illogical"): SQUIRE used to play a uniformly random move
  // 1 time in 5 and let its +-60 noise pick moves up to 1.8 men worse than its best, so it hung pieces for free (it lost every
  // game to a 1-ply greedy player). Now every level searches properly and its variety (noise) stays well under half a man:
  // weaker levels are weaker by depth, never by throwing pieces away. PROPOSED numbers.
  var TIERS = {
    SQUIRE:  { depth: 4, ms: 300,  noise: 12, blunder: 0 },
    KNIGHT:  { depth: 7, ms: 900,  noise: 8, blunder: 0 },
    WARLORD: { depth: 40, ms: 2500, noise: 0, blunder: 0 }
  };
  var WIN = 100000, INF = 1000000, CROWN_NOW = 20;

  function botMove(st, opts) {
    opts = opts || {};
    var T = TIERS[opts.tier] || TIERS.KNIGHT;
    var b = decode(st.board), side = sideOf(st.turn), root = genMoves(b, side);
    if (!root.length) return null;
    var rnd = mulberry32((opts.seed | 0) ^ 0x51ed27);
    var now = opts.now || null, budget = opts.ms != null ? opts.ms : T.ms;
    var deadline = now && budget ? now() + budget : 0, nodeLimit = opts.nodeLimit || 0, nodes = 0, stop = false;
    var seen = {}; for (var h = 0; h < st.hist.length; h++) seen[st.hist[h]] = (seen[st.hist[h]] || 0) + 1;
    function hkey(sd) { return encode(b) + (sd > 0 ? 'b' : 'w'); }
    var tt = new Map();
    function search(sd, depth, alpha, beta, ply, quiet) {
      nodes++;
      if ((nodeLimit && nodes >= nodeLimit) || (deadline && (nodes & 511) === 0 && now() >= deadline)) { stop = true; return 0; }
      var ms = genMoves(b, sd);
      if (!ms.length) return -WIN + ply;
      if (quiet >= DRAW_QUIET) return 0;
      var k = hkey(sd);
      if (ply > 0 && seen[k]) return 0;       // a repeat inside the line scores as a draw
      var forced = ms[0].caps.length > 0;
      if (depth <= 0 && !forced) return evaluate(b, sd);
      var e = tt.get(k), ttBest = e ? e.m : -1;
      if (e && e.d >= depth && ply > 0) { if (e.f === 0) return e.s; if (e.f === 1 && e.s >= beta) return e.s; if (e.f === 2 && e.s <= alpha) return e.s; }
      // ordering: tt move, then more captures, then crowning
      var idx = ms.map(function (m, i) { return i; });
      idx.sort(function (x, y) { var a = ms[x], c = ms[y]; return ((y === ttBest) - (x === ttBest)) || (c.caps.length - a.caps.length) || ((c.crown ? 1 : 0) - (a.crown ? 1 : 0)) || (x - y); });
      var best = -INF, bi = -1, a0 = alpha;
      seen[k] = (seen[k] || 0) + 1;
      for (var j = 0; j < idx.length; j++) {
        var m = ms[idx[j]], man = Math.abs(b[m.path[0]]) === 1;
        var u = doMove(b, m);
        var sc = -search(-sd, forced && depth <= 0 ? 0 : depth - 1, -beta, -alpha, ply + 1, (m.caps.length || man) ? 0 : quiet + 1);
        undoMove(b, m, u);
        if (stop) { seen[k]--; return 0; }
        if (sc > best) { best = sc; bi = idx[j]; }
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) break;
      }
      seen[k]--;
      if (!seen[k]) delete seen[k];
      tt.set(k, { d: depth, s: best, m: bi, f: best >= beta ? 1 : best <= a0 ? 2 : 0 });
      return best;
    }
    var scores = null, bestI = 0, bestS = -INF, done = 0;
    var order = root.map(function (m, i) { return i; });
    for (var d = 1; d <= (opts.depth || T.depth); d++) {
      var alpha = -INF, cur = {}, cb = -1, cs = -INF;
      order.sort(function (x, y) { return ((y === bestI) - (x === bestI)) || (x - y); });
      for (var j = 0; j < order.length; j++) {
        var m = root[order[j]], man = Math.abs(b[m.path[0]]) === 1;
        var u = doMove(b, m);
        var lo = alpha === -INF ? -INF : alpha - 3 * T.noise - CROWN_NOW - 1;   // exact scores for every move the final pick may weigh
        var sc = -search(-side, d - 1, -INF, -lo, 1, (m.caps.length || man) ? 0 : st.quiet + 1);
        undoMove(b, m, u);
        if (stop) break;
        cur[order[j]] = sc; if (sc > cs) { cs = sc; cb = order[j]; } if (sc > alpha) alpha = sc;
      }
      if (stop) { if (d === 1 && cb >= 0) { bestI = cb; bestS = cs; scores = cur; done = 1; } break; }
      bestI = cb; bestS = cs; scores = cur; done = d;
      if (bestS > WIN - 1000 || bestS < -WIN + 1000) break;
      if (root.length === 1) break;
    }
    var pick = bestI;
    // FIX100_CHECKERS_BOT: among moves the search rates (near-)equal, crown now rather than later ("kings when it can")
    if (scores && bestS < WIN - 1000 && bestS > -WIN + 1000) {
      var bn = -Infinity;
      for (var q = 0; q < root.length; q++) {
        if (scores[q] === undefined || scores[q] < bestS - 3 * T.noise - CROWN_NOW) continue;
        var ns = scores[q] + (root[q].crown ? CROWN_NOW : 0) + (T.noise ? Math.floor((rnd() / 4294967296) * (2 * T.noise + 1)) - T.noise : 0);
        if (ns > bn) { bn = ns; pick = q; }
      }
    }
    if (T.blunder && (rnd() / 4294967296) < T.blunder) {
      var cand = []; for (var z = 0; z < root.length; z++) if (!scores || scores[z] === undefined || scores[z] > -WIN + 1000) cand.push(z);
      if (cand.length) pick = cand[Math.floor((rnd() / 4294967296) * cand.length)];
    }
    return { move: notation(root[pick]), depth: done, nodes: nodes, score: bestS };
  }

  return {
    RULES: RULES, START: START, TIERS: TIERS, DRAW_QUIET: DRAW_QUIET,
    create: create, apply: apply, isLegal: isLegal, replay: replay, status: statusOf, legalMoves: legalMoves,
    board: board, captured: captured, perft: perft, botMove: botMove,
    turn: function (st) { return st.turn; },
    lastMove: function (st) { var m = st.moves[st.moves.length - 1]; if (!m) return null; var p = m.split(/[-x]/).map(Number); return { path: p }; },
    rc: function (n) { return rc(n - 1); }, idxOf: function (r, f) { var i = idxOf(r, f); return i < 0 ? -1 : i + 1; }
  };
});
