/*
 * words-core.js — WAR BETWEEN WORLDS · Arcade · Words with Generals (name: Tom 2026-12-07) — rules engine + bot.
 * PROPOSED (lane wg189, FIX100_ARCADE_WORDS). Original crossword-tile game: board, premium pattern, tile counts, letter
 * values, rack size and full-rack bonus are this lane's own design, derived in SPEC.md (tools/design.py).
 *
 * Pure logic, no DOM. Deterministic: the tile bag is shuffled with mulberry32 (the same PRNG as engine.js) from the game
 * seed, and the RNG state rides in the game state, so a game is a seed plus an action log and replays byte-identically.
 * Exposed as WBW_WORDS (window / worker global) and module.exports under Node.
 * When this file is loaded as a dedicated Web Worker it answers bot-move requests (see the bottom of the file).
 */
(function (global) {
  'use strict';

  var RULES_REV = 1;
  var SIZE = 13, CENTER = 6, RACK = 7, BINGO = 40, SCORELESS_END = 6, SWAP_MIN_BAG = 7;
  var A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  /* PROPOSED letter values + tile counts (tools/design.py; SPEC.md §2). '?' = blank (2 tiles, 0 points). */
  var VALUES = { A: 1, B: 4, C: 4, D: 3, E: 1, F: 4, G: 4, H: 3, I: 1, J: 9, K: 6, L: 2, M: 4, N: 2, O: 2, P: 4, Q: 10, R: 2,
    S: 1, T: 1, U: 3, V: 7, W: 5, X: 8, Y: 4, Z: 9, '?': 0 };
  var COUNTS = { A: 6, B: 1, C: 3, D: 3, E: 10, F: 1, G: 2, H: 3, I: 6, J: 1, K: 1, L: 4, M: 2, N: 5, O: 6, P: 2, Q: 1, R: 5,
    S: 4, T: 6, U: 2, V: 1, W: 1, X: 1, Y: 2, Z: 1, '?': 2 };
  /* PROPOSED premium pattern (SPEC.md §1): one octant keyed by sorted |offset from centre|, mirrored 8 ways. */
  var OCTANT = { '3,6': 'W3', '4,4': 'W2', '0,5': 'W2', '1,3': 'W2', '6,6': 'L3', '2,4': 'L3', '1,1': 'L2', '0,3': 'L2',
    '3,5': 'L2', '1,6': 'L2' };
  var PREMIUM = [];
  (function () {
    for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) {
      var a = Math.abs(r - CENTER), b = Math.abs(c - CENTER), k = Math.min(a, b) + ',' + Math.max(a, b);
      PREMIUM.push(OCTANT[k] || null);
    }
  })();
  function lm(i) { var p = PREMIUM[i]; return p === 'L2' ? 2 : p === 'L3' ? 3 : 1; }
  function wm(i) { var p = PREMIUM[i]; return p === 'W2' ? 2 : p === 'W3' ? 3 : 1; }

  /* ---------------- RNG (mulberry32, as engine.js) ---------------- */
  function mulberry(state) {
    var t = (state + 0x6D2B79F5) >>> 0;
    var x = t;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return { state: t, value: ((x ^ (x >>> 14)) >>> 0) / 4294967296 };
  }
  function shuffleWith(arr, rngState) {
    var a = arr.slice(), s = rngState >>> 0;
    for (var i = a.length - 1; i > 0; i--) {
      var o = mulberry(s); s = o.state;
      var j = Math.floor(o.value * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return { arr: a, state: s };
  }
  function fullBag() {
    var b = [];
    Object.keys(COUNTS).sort().forEach(function (L) { for (var i = 0; i < COUNTS[L]; i++) b.push(L); });
    return b;
  }

  /* ---------------- dictionary (DAWG sidecar, tools/build-dict.py) ---------------- */
  function Dict(buf) {
    var u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (u8.length < 16 || u8[0] !== 87 || u8[1] !== 71 || u8[2] !== 68 || u8[3] !== 49) throw new Error('words: bad dictionary');
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var n = dv.getUint32(4, true);
    this.words = dv.getUint32(8, true);
    var e = new Uint32Array(n);
    for (var i = 0; i < n; i++) e[i] = dv.getUint32(16 + 4 * i, true);
    this.e = e;
  }
  /* edge index for letter code k (0..25) out of the node whose edges start at idx, or -1 */
  Dict.prototype.edge = function (idx, k) {
    var e = this.e;
    if (!idx) return -1;
    for (;;) {
      var v = e[idx], l = v & 31;
      if (l === k) return idx;
      if (l > k || (v & 64)) return -1;
      idx++;
    }
  };
  Dict.prototype.has = function (word) {
    var w = String(word).toLowerCase(), idx = 1, ed = -1;
    if (w.length < 2) return false;
    for (var i = 0; i < w.length; i++) {
      var k = w.charCodeAt(i) - 97;
      if (k < 0 || k > 25) return false;
      ed = this.edge(idx, k); if (ed < 0) return false;
      idx = this.e[ed] >>> 7;
    }
    return !!(this.e[ed] & 32);
  };
  function dictFromBytes(bytes) { return new Dict(bytes); }
  /* browser: fetch + native gunzip (DecompressionStream). Node tests pass bytes through dictFromBytes(zlib.gunzipSync(..)). */
  function loadDict(url) {
    return fetch(url, { credentials: 'same-origin' }).then(function (r) {
      if (!r.ok) throw new Error('words: dictionary HTTP ' + r.status);
      if (typeof DecompressionStream !== 'function') throw new Error('words: no DecompressionStream');
      return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    }).then(function (ab) { return new Dict(ab); });
  }

  /* ---------------- state ---------------- */
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  /* players: [{ id, name, kind: 'human'|'bot', tier? }] (2 seats). seed: uint32. */
  function newGame(opts) {
    var seed = (opts.seed >>> 0) || 1;
    var sh = shuffleWith(fullBag(), seed);
    var st = {
      v: 1, rulesRev: RULES_REV, seed: seed, rng: sh.state, bag: sh.arr,
      board: new Array(SIZE * SIZE).fill(null),
      players: clone(opts.players), racks: [[], []], scores: [0, 0],
      turn: 0, moveNo: 0, scoreless: 0, over: false, winner: null, endReason: null, log: [], last: null
    };
    for (var s = 0; s < 2; s++) st.racks[s] = st.bag.splice(0, RACK);
    return st;
  }
  function isEmptyBoard(board) { for (var i = 0; i < board.length; i++) if (board[i]) return false; return true; }

  /* ---------------- placement analysis + scoring ---------------- */
  /* tiles: [{ r, c, l (A-Z), blank: bool }]. Returns { ok, err, score, words: [{ w, s }], bingo, dir }.
     err codes: empty, offboard, occupied, dup, line, gap, start, island, one, word:<WORD>, letter */
  function analyze(board, tiles, dict) {
    if (!tiles || !tiles.length) return { ok: false, err: 'empty' };
    var seen = {}, i;
    for (i = 0; i < tiles.length; i++) {
      var t = tiles[i];
      if (!(t.r >= 0 && t.r < SIZE && t.c >= 0 && t.c < SIZE) || t.r !== (t.r | 0) || t.c !== (t.c | 0)) return { ok: false, err: 'offboard' };
      if (typeof t.l !== 'string' || t.l.length !== 1 || A.indexOf(t.l) < 0) return { ok: false, err: 'letter' };
      var id = t.r * SIZE + t.c;
      if (board[id]) return { ok: false, err: 'occupied' };
      if (seen[id]) return { ok: false, err: 'dup' };
      seen[id] = t;
    }
    var rows = {}, cols = {};
    tiles.forEach(function (t) { rows[t.r] = 1; cols[t.c] = 1; });
    var nr = Object.keys(rows).length, nc = Object.keys(cols).length;
    if (nr > 1 && nc > 1) return { ok: false, err: 'line' };
    var first = isEmptyBoard(board);
    var at = function (r, c) { if (r < 0 || c < 0 || r >= SIZE || c >= SIZE) return null; var id = r * SIZE + c; return seen[id] ? seen[id].l : (board[id] ? board[id].l : null); };
    /* direction: across if one row and (more than one tile, or a horizontal neighbour) */
    var dir;
    if (tiles.length > 1) dir = nr === 1 ? 'H' : 'V';
    else {
      var t0 = tiles[0];
      dir = (at(t0.r, t0.c - 1) || at(t0.r, t0.c + 1)) ? 'H' : 'V';
    }
    var dr = dir === 'H' ? 0 : 1, dc = dir === 'H' ? 1 : 0;
    /* contiguity: from min to max along the line every square is filled (new or old) */
    var sorted = tiles.slice().sort(function (a, b) { return dir === 'H' ? a.c - b.c : a.r - b.r; });
    var s0 = sorted[0], sN = sorted[sorted.length - 1];
    for (var r = s0.r, c = s0.c; r <= sN.r && c <= sN.c; r += dr, c += dc) if (!at(r, c)) return { ok: false, err: 'gap' };
    if (first) {
      if (!seen[CENTER * SIZE + CENTER]) return { ok: false, err: 'start' };
      if (tiles.length < 2) return { ok: false, err: 'one' };
    } else {
      var touches = false;
      tiles.forEach(function (t) {
        [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(function (d) {
          var rr = t.r + d[0], cc = t.c + d[1];
          if (rr >= 0 && cc >= 0 && rr < SIZE && cc < SIZE && board[rr * SIZE + cc]) touches = true;
        });
      });
      if (!touches) return { ok: false, err: 'island' };
    }
    function wordAt(r, c, wr, wc) {
      while (at(r - wr, c - wc)) { r -= wr; c -= wc; }
      var w = '', sum = 0, mul = 1, cells = [];
      while (at(r, c)) {
        var id = r * SIZE + c, nt = seen[id], v;
        if (nt) { v = nt.blank ? 0 : VALUES[nt.l]; sum += v * lm(id); mul *= wm(id); }
        else { v = board[id].b ? 0 : VALUES[board[id].l]; sum += v; }
        w += at(r, c); cells.push(id); r += wr; c += wc;
      }
      return { w: w, s: sum * mul, cells: cells };
    }
    var words = [];
    var main = wordAt(s0.r, s0.c, dr, dc);
    if (main.w.length >= 2) words.push(main);
    tiles.forEach(function (t) {
      var x = wordAt(t.r, t.c, dc, dr);
      if (x.w.length >= 2) words.push(x);
    });
    if (!words.length) return { ok: false, err: 'one' };
    var total = 0, bad = null;
    words.forEach(function (w) { total += w.s; if (dict && !bad && !dict.has(w.w)) bad = w.w; });
    var bingo = tiles.length === RACK;
    if (bingo) total += BINGO;
    var res = { ok: !bad, score: total, words: words.map(function (w) { return { w: w.w, s: w.s, cells: w.cells }; }), bingo: bingo, dir: dir };
    if (bad) res.err = 'word:' + bad;
    return res;
  }

  function rackValue(rack) { var s = 0; rack.forEach(function (L) { s += VALUES[L] || 0; }); return s; }
  /* remove letters from rack (blank tiles are '?'); returns new rack or null if not held */
  function takeFromRack(rack, letters) {
    var r = rack.slice();
    for (var i = 0; i < letters.length; i++) {
      var j = r.indexOf(letters[i]); if (j < 0) return null; r.splice(j, 1);
    }
    return r;
  }

  function finish(st, reason, outSeat) {
    st.over = true; st.endReason = reason;
    var left = [rackValue(st.racks[0]), rackValue(st.racks[1])];
    st.final = { racks: clone(st.racks), deduct: left.slice() };
    if (reason === 'out') {
      var o = 1 - outSeat;
      st.scores[o] -= left[o]; st.scores[outSeat] += left[o];
    } else if (reason === 'scoreless') {
      st.scores[0] -= left[0]; st.scores[1] -= left[1];
    }
    if (reason === 'resign') st.winner = 1 - outSeat;
    else st.winner = st.scores[0] === st.scores[1] ? -1 : (st.scores[0] > st.scores[1] ? 0 : 1);
  }

  /* apply(state, action, dict) -> { ok, state, err, result }. Never mutates the input. Actions:
       { type: 'play', seat, tiles: [{ r, c, l, blank }] }
       { type: 'swap', seat, letters: ['A', '?', ...] }
       { type: 'pass', seat }      { type: 'resign', seat } */
  function apply(st0, act, dict) {
    if (!st0 || st0.over) return { ok: false, err: 'over' };
    if (!act || (act.seat !== 0 && act.seat !== 1)) return { ok: false, err: 'seat' };
    if (act.type !== 'resign' && act.seat !== st0.turn) return { ok: false, err: 'turn' };
    var st = clone(st0), seat = act.seat, entry = { n: st.moveNo, seat: seat, type: act.type };
    if (act.type === 'play') {
      var tiles = (act.tiles || []).map(function (t) { return { r: t.r, c: t.c, l: String(t.l || '').toUpperCase(), blank: !!t.blank }; });
      if (tiles.length > RACK) return { ok: false, err: 'count' };
      var rack2 = takeFromRack(st.racks[seat], tiles.map(function (t) { return t.blank ? '?' : t.l; }));
      if (!rack2) return { ok: false, err: 'rack' };
      var an = analyze(st.board, tiles, dict);
      if (!an.ok) return { ok: false, err: an.err, result: an };
      tiles.forEach(function (t) { st.board[t.r * SIZE + t.c] = { l: t.l, b: t.blank ? 1 : 0, s: seat, n: st.moveNo }; });
      st.scores[seat] += an.score;
      var need = RACK - rack2.length, drawn = st.bag.splice(0, need);
      st.racks[seat] = rack2.concat(drawn);
      st.scoreless = an.score > 0 ? 0 : st.scoreless + 1;
      entry.tiles = tiles; entry.score = an.score; entry.words = an.words.map(function (w) { return w.w; }); entry.bingo = an.bingo;
      st.last = { seat: seat, cells: tiles.map(function (t) { return t.r * SIZE + t.c; }), score: an.score, words: entry.words };
      st.log.push(entry); st.moveNo++;
      if (st.racks[seat].length === 0 && st.bag.length === 0) finish(st, 'out', seat);
      else if (st.scoreless >= SCORELESS_END) finish(st, 'scoreless', seat);
      else st.turn = 1 - seat;
      return { ok: true, state: st, result: an };
    }
    if (act.type === 'swap') {
      var letters = (act.letters || []).map(function (L) { return String(L).toUpperCase(); });
      if (!letters.length || letters.length > RACK) return { ok: false, err: 'count' };
      if (st.bag.length < SWAP_MIN_BAG) return { ok: false, err: 'bag' };
      var r2 = takeFromRack(st.racks[seat], letters);
      if (!r2) return { ok: false, err: 'rack' };
      var got = st.bag.splice(0, letters.length);
      var sh = shuffleWith(st.bag.concat(letters), st.rng);
      st.bag = sh.arr; st.rng = sh.state;
      st.racks[seat] = r2.concat(got);
      st.scoreless++; entry.count = letters.length;
      st.last = { seat: seat, cells: [], score: 0, swap: letters.length };
      st.log.push(entry); st.moveNo++;
      if (st.scoreless >= SCORELESS_END) finish(st, 'scoreless', seat); else st.turn = 1 - seat;
      return { ok: true, state: st };
    }
    if (act.type === 'pass') {
      st.scoreless++;
      st.last = { seat: seat, cells: [], score: 0, pass: true };
      st.log.push(entry); st.moveNo++;
      if (st.scoreless >= SCORELESS_END) finish(st, 'scoreless', seat); else st.turn = 1 - seat;
      return { ok: true, state: st };
    }
    if (act.type === 'resign') {
      st.log.push(entry); st.moveNo++;
      st.last = { seat: seat, cells: [], score: 0, resign: true };
      finish(st, 'resign', seat);
      return { ok: true, state: st };
    }
    return { ok: false, err: 'type' };
  }

  /* the view one seat may see: no opponent rack, no bag order (bag count only), no rng state */
  function redact(st, seat) {
    var v = clone(st);
    v.bagCount = st.bag.length; delete v.bag; delete v.rng; delete v.seed;
    v.rackCounts = [st.racks[0].length, st.racks[1].length];
    v.racks = [seat === 0 ? st.racks[0] : null, seat === 1 ? st.racks[1] : null];
    if (st.over && st.final) v.racks = clone(st.final.racks); /* racks are shown at the end (final deduction) */
    v.log = st.log.map(function (e) { var x = clone(e); return x; });
    return v;
  }

  /* ---------------- move generator (anchor / cross-check, Appel & Jacobson 1988) ---------------- */
  var ALL = (1 << 26) - 1;
  function code(L) { return L.charCodeAt(0) - 65; }
  /* board -> grid of letter codes (-1 empty) and blank flags, optionally transposed */
  function grids(board, tr) {
    var g = new Int8Array(SIZE * SIZE), bl = new Uint8Array(SIZE * SIZE);
    for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) {
      var src = tr ? c * SIZE + r : r * SIZE + c, cell = board[src], dst = r * SIZE + c;
      g[dst] = cell ? code(cell.l) : -1; bl[dst] = cell && cell.b ? 1 : 0;
    }
    return { g: g, bl: bl };
  }
  /* generate every legal play for `rack` (array of 'A'..'Z' / '?'); returns [{ tiles, score, words? }] */
  function generate(board, rack, dict, opts) {
    opts = opts || {};
    var out = [], seenKey = {};
    var first = isEmptyBoard(board);
    var cnt = new Int8Array(27);
    rack.forEach(function (L) { cnt[L === '?' ? 26 : code(L)]++; });
    var E = dict.e;
    for (var pass = 0; pass < 2; pass++) {
      var tr = pass === 1, G = grids(board, tr), g = G.g, bl = G.bl;
      var valAt = function (id) { return bl[id] ? 0 : VALUES[A[g[id]]]; };
      /* cross-checks for across plays on this orientation: vertical neighbours */
      var cross = new Int32Array(SIZE * SIZE), crossSum = new Int32Array(SIZE * SIZE), hasCross = new Uint8Array(SIZE * SIZE), anchor = new Uint8Array(SIZE * SIZE);
      for (var r = 0; r < SIZE; r++) for (var c = 0; c < SIZE; c++) {
        var id = r * SIZE + c;
        if (g[id] >= 0) continue;
        var up = r > 0 && g[id - SIZE] >= 0, dn = r < SIZE - 1 && g[id + SIZE] >= 0;
        var lf = c > 0 && g[id - 1] >= 0, rt = c < SIZE - 1 && g[id + 1] >= 0;
        if (up || dn || lf || rt) anchor[id] = 1;
        if (!up && !dn) { cross[id] = ALL; continue; }
        hasCross[id] = 1;
        var rr = r, pre = [], suf = [], sum = 0;
        while (rr > 0 && g[(rr - 1) * SIZE + c] >= 0) rr--;
        for (; rr < r; rr++) { pre.push(g[rr * SIZE + c]); sum += valAt(rr * SIZE + c); }
        rr = r + 1;
        while (rr < SIZE && g[rr * SIZE + c] >= 0) { suf.push(g[rr * SIZE + c]); sum += valAt(rr * SIZE + c); rr++; }
        crossSum[id] = sum;
        var mask = 0, node = 1, ok = true;
        for (var i = 0; i < pre.length && ok; i++) { var ed = dict.edge(node, pre[i]); if (ed < 0) ok = false; else node = E[ed] >>> 7; }
        if (ok) {
          for (var k = 0; k < 26; k++) {
            var e1 = dict.edge(node, k); if (e1 < 0) continue;
            var n2 = E[e1] >>> 7, okk = true, last = e1;
            for (var j = 0; j < suf.length; j++) { var e2 = dict.edge(n2, suf[j]); if (e2 < 0) { okk = false; break; } last = e2; n2 = E[e2] >>> 7; }
            if (okk && (E[last] & 32)) mask |= (1 << k);
          }
        }
        cross[id] = mask;
      }
      if (first) {
        if (tr) break; /* the opening is symmetric: across plays through the centre cover it once deduped below */
        anchor[CENTER * SIZE + CENTER] = 1;
      }
      for (var row = 0; row < SIZE; row++) {
        var base = row * SIZE;
        for (var col = 0; col < SIZE; col++) {
          if (!anchor[base + col]) continue;
          var placed = []; /* [{ c, k, blank }] */
          var record = function (endCol) {
            if (!placed.length) return;
            if (first && placed.length < 2) return;
            /* score */
            var start = endCol, sum = 0, mul = 1, xs = 0;
            while (start > 0 && (g[base + start - 1] >= 0 || placedAt(start - 1))) start--;
            for (var cc = start; cc < endCol; cc++) {
              var p = placedAt(cc);
              if (p) {
                var v = p.blank ? 0 : VALUES[A[p.k]], id2 = tr ? cc * SIZE + row : base + cc;
                sum += v * lm(id2); mul *= wm(id2);
                if (hasCross[base + cc]) xs += (crossSum[base + cc] + v * lm(id2)) * wm(id2);
              } else sum += valAt(base + cc);
            }
            var score = sum * mul + xs + (placed.length === RACK ? BINGO : 0);
            if (endCol - start < 2 && !xs && !placed.some(function (p) { return hasCross[base + p.c]; })) return;
            var tiles = placed.map(function (p) {
              return tr ? { r: p.c, c: row, l: A[p.k], blank: !!p.blank } : { r: row, c: p.c, l: A[p.k], blank: !!p.blank };
            }).sort(function (a, b) { return a.r - b.r || a.c - b.c; });
            var key = tiles.map(function (t) { return t.r + '.' + t.c + t.l + (t.blank ? '*' : ''); }).join(',');
            if (seenKey[key]) return; seenKey[key] = 1;
            var w = '';
            for (var c3 = start; c3 < endCol; c3++) { var p3 = placedAt(c3); w += A[p3 ? p3.k : g[base + c3]]; }
            out.push({ tiles: tiles, score: score, main: w, start: start });
          };
          var placedAt = function (cc) { for (var q = 0; q < placed.length; q++) if (placed[q].c === cc) return placed[q]; return null; };
          var extend = function (cc, node, eow) {
            if (cc >= SIZE || g[base + cc] < 0) {
              if (eow && cc > col) record(cc);
              if (cc >= SIZE || !node) return;
              var ci = base + cc, m = cross[ci];
              for (var ed = node; ; ed++) {
                var v = E[ed], k = v & 31;
                if (m & (1 << k)) {
                  if (cnt[k] > 0) { cnt[k]--; placed.push({ c: cc, k: k }); extend(cc + 1, v >>> 7, !!(v & 32)); placed.pop(); cnt[k]++; }
                  if (cnt[26] > 0) { cnt[26]--; placed.push({ c: cc, k: k, blank: 1 }); extend(cc + 1, v >>> 7, !!(v & 32)); placed.pop(); cnt[26]++; }
                }
                if (v & 64) break;
              }
            } else {
              if (!node) return;
              var e3 = dict.edge(node, g[base + cc]);
              if (e3 >= 0) extend(cc + 1, E[e3] >>> 7, !!(E[e3] & 32));
            }
          };
          if (col > 0 && g[base + col - 1] >= 0) {
            /* left part is the tiles already on the board */
            var s = col; while (s > 0 && g[base + s - 1] >= 0) s--;
            var nd = 1, okp = true;
            for (var q = s; q < col; q++) { var e4 = dict.edge(nd, g[base + q]); if (e4 < 0) { okp = false; break; } nd = E[e4] >>> 7; }
            if (okp && nd) extend(col, nd, false);
          } else {
            var limit = 0, cl = col - 1;
            while (cl >= 0 && g[base + cl] < 0 && !anchor[base + cl]) { limit++; cl--; }
            if (first) limit = Math.min(limit, RACK - 1);
            var left = function (node, lim) {
              /* left part occupies col - placedLeft .. col - 1 */
              extend(col, node, false);
              if (lim <= 0 || !node) return;
              for (var ed = node; ; ed++) {
                var v = E[ed], k = v & 31;
                var tryOne = function (isBlank) {
                  placed.forEach(function (p) { p.c--; });
                  placed.push({ c: col - 1, k: k, blank: isBlank ? 1 : 0 });
                  left(v >>> 7, lim - 1);
                  placed.pop();
                  placed.forEach(function (p) { p.c++; });
                };
                if (cnt[k] > 0) { cnt[k]--; tryOne(false); cnt[k]++; }
                if (cnt[26] > 0) { cnt[26]--; tryOne(true); cnt[26]++; }
                if (v & 64) break;
              }
            };
            left(1, limit);
          }
        }
      }
    }
    return out;
  }

  /* ---------------- bot ---------------- */
  /* PROPOSED tier names reuse the war bots' SQUIRE / KNIGHT / WARLORD (the war's difficulty row). */
  var TIERS = ['SQUIRE', 'KNIGHT', 'WARLORD'];
  /* words the bot never plays (players may): FNV-1a 32 hashes of lowercase words, so the list itself ships no slurs.
     Source list: tools/avoid.txt (not shipped). */
  var AVOID = {};
  function fnv(s) { var h = 0x811c9dc5; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
  function setAvoid(list) { AVOID = {}; (list || []).forEach(function (h) { AVOID[h >>> 0] = 1; }); }
  /* rack leave value (WARLORD): PROPOSED heuristic */
  var LEAVE = { '?': 9, S: 4, E: 1.5, A: 0.5, R: 1, T: 0.5, N: 0.5, L: 0.3, I: -0.5, O: -0.8, U: -2.5, D: 0, C: -0.5, H: 0.3,
    M: -0.3, P: -0.5, G: -1.5, B: -2, F: -2, W: -2.5, Y: -1, K: -2, V: -4.5, X: 1, Z: 1, J: -2, Q: -7 };
  function leaveValue(rest) {
    var v = 0, seen = {}, vow = 0;
    rest.forEach(function (L) {
      v += LEAVE[L] || 0;
      if (seen[L] && L !== '?') v -= (L === 'S' ? 2 : 3);
      seen[L] = 1;
      if ('AEIOU'.indexOf(L) >= 0) vow++;
    });
    if (rest.length) {
      var cons = rest.filter(function (L) { return L !== '?'; }).length - vow;
      v -= Math.max(0, Math.abs(vow - cons) - 1) * 1.5;
    }
    if (rest.indexOf('Q') >= 0 && rest.indexOf('U') >= 0) v += 4;
    return v;
  }
  function restAfter(rack, tiles) {
    return takeFromRack(rack, tiles.map(function (t) { return t.blank ? '?' : t.l; })) || [];
  }
  /* choose a move for st.turn. rand: [0,1) generator. Returns { action, considered, ms } */
  function botMove(st, dict, tier, rand) {
    var t0 = Date.now(), seat = st.turn, rack = st.racks[seat];
    rand = rand || Math.random;
    var all = generate(st.board, rack, dict);
    var moves = all.filter(function (m) {
      var an = analyze(st.board, m.tiles, null);
      return !an.words.some(function (w) { return AVOID[fnv(w.w.toLowerCase())]; });
    });
    var pick = null;
    if (moves.length) {
      if (tier === 'WARLORD') {
        var bagN = st.bag ? st.bag.length : (st.bagCount || 0);
        moves.forEach(function (m) { m.eq = m.score + (bagN > 0 ? leaveValue(restAfter(rack, m.tiles)) : -rackValue(restAfter(rack, m.tiles)) * 1.5); });
        moves.sort(function (a, b) { return b.eq - a.eq || b.score - a.score; });
        pick = moves[0];
      } else if (tier === 'KNIGHT') {
        /* plays well but not perfectly: a random pick from the top 8%, weighted toward the top; no rack-leave sense */
        moves.sort(function (a, b) { return b.score - a.score; });
        var top = Math.max(1, Math.ceil(moves.length * 0.08));
        pick = moves[Math.floor(top * rand() * rand())];
      } else {
        /* SQUIRE: short words (main word up to 6 letters, up to 4 tiles), a random pick from the upper third */
        var short = moves.filter(function (m) { return m.main.length <= 6 && m.tiles.length <= 4; });
        if (!short.length) short = moves;
        short.sort(function (a, b) { return b.score - a.score; });
        var hi = Math.max(1, Math.ceil(short.length * 0.33));
        pick = short[Math.floor(rand() * hi)];
      }
    }
    var bagLeft = st.bag ? st.bag.length : (st.bagCount || 0);
    var action;
    if (pick && !(tier === 'WARLORD' && pick.score < 6 && bagLeft >= SWAP_MIN_BAG && leaveValue(rack) < -6)) {
      action = { type: 'play', seat: seat, tiles: pick.tiles };
    } else if (bagLeft >= SWAP_MIN_BAG && tier !== 'SQUIRE') {
      /* swap the worst tiles: keep the best leave of up to 3 */
      var keepScore = function (L) { return LEAVE[L] || 0; };
      var sorted = rack.slice().sort(function (a, b) { return keepScore(b) - keepScore(a); });
      var keep = [], give = [];
      sorted.forEach(function (L) { if (keep.length < 3 && keepScore(L) > 0 && keep.indexOf(L) < 0) keep.push(L); else give.push(L); });
      if (!give.length) give = [sorted[sorted.length - 1]];
      action = { type: 'swap', seat: seat, letters: give };
    } else if (pick) {
      action = { type: 'play', seat: seat, tiles: pick.tiles };
    } else action = { type: 'pass', seat: seat };
    return { action: action, considered: all.length, ms: Date.now() - t0 };
  }

  /* the shipped avoid-list (tools/build-site.sh inlines tools/avoid.json here) */
  setAvoid([43985913,114692382,202693842,330935988,336914794,393612970,568910705,639918541,733356672,758687567,762350406,919192496,1195073980,1481757223,1557011004,1656725544,1671257126,1797542478,1912252788,1918037595,2113294878,2140127597,2186151943,2235558830,2285825857,2302005146,2302036345,2491417249,2505785029,2542039190,2694860007,2758825305,2782351731,2894716270,2985822365,3027855589,3052073563,3083059607,3145298922,3168946342,3362514178,3388438485,3421350764,3467210561,3567499394,3587415776,3656079069,3667375780,3668165108,3685394958,3691556361,3907107651,3981247034,4064161250,4090811509,4137990222,4146676842,4183830597,4253324943]);

  var api = {
    RULES_REV: RULES_REV, SIZE: SIZE, CENTER: CENTER, RACK: RACK, BINGO: BINGO, SCORELESS_END: SCORELESS_END,
    SWAP_MIN_BAG: SWAP_MIN_BAG, VALUES: VALUES, COUNTS: COUNTS, PREMIUM: PREMIUM, TIERS: TIERS,
    mulberry: mulberry, shuffleWith: shuffleWith, fullBag: fullBag,
    Dict: Dict, dictFromBytes: dictFromBytes, loadDict: loadDict,
    newGame: newGame, analyze: analyze, apply: apply, redact: redact, rackValue: rackValue,
    generate: generate, botMove: botMove, leaveValue: leaveValue, fnv: fnv, setAvoid: setAvoid
  };
  global.WBW_WORDS = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  /* ---------------- Web Worker entry ----------------
     new Worker('words-core.<hash>.js'); post { type: 'init', dict: url, avoid: [hashes] } then
     { type: 'move', id, state, tier, seed } -> { type: 'move', id, action, considered, ms } (or { type: 'error', id, err }) */
  var isWorker = typeof importScripts === 'function' && typeof document === 'undefined' && typeof global.postMessage === 'function';
  if (isWorker) {
    var dictP = null;
    global.onmessage = function (ev) {
      var m = ev.data || {};
      if (m.type === 'init') {
        if (m.avoid) setAvoid(m.avoid);
        dictP = loadDict(m.dict);
        dictP.then(function (d) { global.postMessage({ type: 'ready', words: d.words }); }, function (e) { global.postMessage({ type: 'error', err: String(e && e.message || e) }); });
        return;
      }
      if (m.type === 'move') {
        if (!dictP) { global.postMessage({ type: 'error', id: m.id, err: 'not initialised' }); return; }
        dictP.then(function (d) {
          var s = (m.seed >>> 0) || 1;
          var rand = function () { var o = mulberry(s); s = o.state; return o.value; };
          var r = botMove(m.state, d, m.tier, rand);
          global.postMessage({ type: 'move', id: m.id, action: r.action, considered: r.considered, ms: r.ms });
        }).catch(function (e) { global.postMessage({ type: 'error', id: m.id, err: String(e && e.message || e) }); });
      }
    };
  }
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
