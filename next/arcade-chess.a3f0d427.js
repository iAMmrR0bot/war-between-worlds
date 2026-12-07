/*
 * arcade chess rules + bot (FIX100_ARCADE_CHESS). WAR BETWEEN WORLDS · Arcade.
 * Plain JS, no libraries, no DOM. Runs in the page, in a Web Worker (importScripts) and in node (require).
 *
 * Public state is an immutable plain object (JSON-safe), the same way engine.js treats war state:
 *   { v, fen, hist: [repetition keys since the last pawn move or capture], moves: [uci...] }
 * apply(state, uci) returns a NEW state and never touches the old one. Nothing here reads the clock or Math.random:
 * the rules are a pure function of (state, move). The bot is deterministic for a given (state, tier, seed) when it is
 * given a node budget; with a time budget it stops early on slow devices (it still only ever plays legal moves).
 *
 * Rules: full FIDE move legality (castling through/out of check refused, en passant incl. the pinned-pawn case,
 * promotion to Q/R/B/N), check, checkmate, stalemate.
 * Draws (PROPOSED: applied automatically, no claim button): threefold repetition (same position, side to move,
 * castling rights and legal en-passant square), the 50-move rule (100 half-moves without a pawn move or capture;
 * a mate delivered on that move still wins), and insufficient material (K v K, K+minor v K, K+B v K+B with all
 * bishops on one colour).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WBW_CHESS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RULES = 'chess-1';

  /* ---------- board: 0x88, row 0 = rank 8 (FEN order). White > 0, black < 0. P1 N2 B3 R4 Q5 K6 ---------- */
  var PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
  var FEN_CH = ' pnbrqk';
  var KN = [-33, -31, -18, -14, 14, 18, 31, 33];
  var KG = [-17, -16, -15, -1, 1, 15, 16, 17];
  var BD = [-17, -15, 15, 17];
  var RD = [-16, -1, 1, 16];
  var CW_K = 1, CW_Q = 2, CB_K = 4, CB_Q = 8;
  var F_CAP = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8, F_PROMO = 16;

  function sqName(s) { return 'abcdefgh'.charAt(s & 7) + (8 - (s >> 4)); }
  function sqParse(n) {
    if (typeof n !== 'string' || n.length !== 2) return -1;
    var f = n.charCodeAt(0) - 97, r = 8 - (n.charCodeAt(1) - 48);
    if (f < 0 || f > 7 || r < 0 || r > 7) return -1;
    return r * 16 + f;
  }

  /* ---------- zobrist (fixed seed: deterministic everywhere) ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0);
    };
  }
  var ZR = mulberry32(0x5eed0c4e);
  var ZP_LO = new Int32Array(13 * 128), ZP_HI = new Int32Array(13 * 128);
  for (var zi = 0; zi < 13 * 128; zi++) { ZP_LO[zi] = ZR() | 0; ZP_HI[zi] = ZR() | 0; }
  var ZC_LO = new Int32Array(16), ZC_HI = new Int32Array(16);
  for (zi = 0; zi < 16; zi++) { ZC_LO[zi] = ZR() | 0; ZC_HI[zi] = ZR() | 0; }
  var ZE_LO = new Int32Array(8), ZE_HI = new Int32Array(8);
  for (zi = 0; zi < 8; zi++) { ZE_LO[zi] = ZR() | 0; ZE_HI[zi] = ZR() | 0; }
  var ZT_LO = ZR() | 0, ZT_HI = ZR() | 0;

  /* castle-right mask per square: moving from/to it clears these rights */
  var CMASK = new Int8Array(128);
  for (zi = 0; zi < 128; zi++) CMASK[zi] = 15;
  CMASK[0x74] = 15 & ~(CW_K | CW_Q); CMASK[0x77] = 15 & ~CW_K; CMASK[0x70] = 15 & ~CW_Q;
  CMASK[0x04] = 15 & ~(CB_K | CB_Q); CMASK[0x07] = 15 & ~CB_K; CMASK[0x00] = 15 & ~CB_Q;

  /* ---------- the mutable position (internal; search + perft) ---------- */
  function Pos() {
    this.b = new Int8Array(128);
    this.turn = 1; this.castle = 0; this.ep = -1; this.half = 0; this.full = 1;
    this.kw = -1; this.kb = -1;
    this.hlo = 0; this.hhi = 0;
    this.sc = 0; this.npm = 0; this.bw = 0; this.bb = 0;   // incremental eval: material+PST (white view, kings excluded), non-pawn material, bishops
    this.stack = [];       // undo records
    this.keys = [];        // hlo history (for repetition in search), parallel to irreversible resets
  }

  function rehash(p) {
    var lo = 0, hi = 0;
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var pc = p.b[s];
      if (pc) { lo ^= ZP_LO[(pc + 6) * 128 + s]; hi ^= ZP_HI[(pc + 6) * 128 + s]; }
    }
    lo ^= ZC_LO[p.castle]; hi ^= ZC_HI[p.castle];
    if (p.ep >= 0) { lo ^= ZE_LO[p.ep & 7]; hi ^= ZE_HI[p.ep & 7]; }
    if (p.turn < 0) { lo ^= ZT_LO; hi ^= ZT_HI; }
    p.hlo = lo; p.hhi = hi;
    p.sc = 0; p.npm = 0; p.bw = 0; p.bb = 0;
    for (var s2 = 0; s2 < 128; s2++) { if (s2 & 0x88) { s2 += 7; continue; } if (p.b[s2]) evAdd(p, p.b[s2], s2, 1); }
  }
  /* incremental eval bookkeeping (dir +1 add, -1 remove) */
  function evAdd(p, pc, s, dir) {
    var a = pc > 0 ? pc : -pc;
    if (a === KING) return;
    var i64 = pc > 0 ? ((s >> 4) * 8 + (s & 7)) : ((7 - (s >> 4)) * 8 + (s & 7));
    var v = VAL[a] + PST[a][i64];
    p.sc += (pc > 0 ? v : -v) * dir;
    if (a !== PAWN) p.npm += VAL[a] * dir;
    if (a === BISHOP) { if (pc > 0) p.bw += dir; else p.bb += dir; }
  }

  function parseFEN(fen) {
    if (typeof fen !== 'string') throw new Error('chess: bad fen');
    var parts = fen.trim().split(/\s+/);
    if (parts.length < 4) throw new Error('chess: bad fen');
    var p = new Pos(), rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error('chess: bad fen');
    for (var r = 0; r < 8; r++) {
      var f = 0;
      for (var i = 0; i < rows[r].length; i++) {
        var c = rows[r].charAt(i);
        if (c >= '1' && c <= '8') { f += +c; continue; }
        var t = FEN_CH.indexOf(c.toLowerCase());
        if (t < 1 || f > 7) throw new Error('chess: bad fen');
        var pc = c === c.toLowerCase() ? -t : t;
        p.b[r * 16 + f] = pc;
        if (pc === KING) p.kw = r * 16 + f;
        if (pc === -KING) p.kb = r * 16 + f;
        f++;
      }
      if (f !== 8) throw new Error('chess: bad fen');
    }
    if (p.kw < 0 || p.kb < 0) throw new Error('chess: bad fen (kings)');
    p.turn = parts[1] === 'b' ? -1 : 1;
    var c4 = parts[2] || '-';
    p.castle = (c4.indexOf('K') >= 0 ? CW_K : 0) | (c4.indexOf('Q') >= 0 ? CW_Q : 0) | (c4.indexOf('k') >= 0 ? CB_K : 0) | (c4.indexOf('q') >= 0 ? CB_Q : 0);
    // only keep rights the board can still use
    if (p.b[0x74] !== KING) p.castle &= ~(CW_K | CW_Q);
    if (p.b[0x77] !== ROOK) p.castle &= ~CW_K;
    if (p.b[0x70] !== ROOK) p.castle &= ~CW_Q;
    if (p.b[0x04] !== -KING) p.castle &= ~(CB_K | CB_Q);
    if (p.b[0x07] !== -ROOK) p.castle &= ~CB_K;
    if (p.b[0x00] !== -ROOK) p.castle &= ~CB_Q;
    p.ep = parts[3] && parts[3] !== '-' ? sqParse(parts[3]) : -1;
    p.half = parts[4] ? Math.max(0, parseInt(parts[4], 10) || 0) : 0;
    p.full = parts[5] ? Math.max(1, parseInt(parts[5], 10) || 1) : 1;
    rehash(p);
    return p;
  }

  function toFEN(p) {
    var out = '';
    for (var r = 0; r < 8; r++) {
      var e = 0;
      for (var f = 0; f < 8; f++) {
        var pc = p.b[r * 16 + f];
        if (!pc) { e++; continue; }
        if (e) { out += e; e = 0; }
        var ch = FEN_CH.charAt(Math.abs(pc));
        out += pc > 0 ? ch.toUpperCase() : ch;
      }
      if (e) out += e;
      if (r < 7) out += '/';
    }
    var c = (p.castle & CW_K ? 'K' : '') + (p.castle & CW_Q ? 'Q' : '') + (p.castle & CB_K ? 'k' : '') + (p.castle & CB_Q ? 'q' : '');
    return out + ' ' + (p.turn > 0 ? 'w' : 'b') + ' ' + (c || '-') + ' ' + (p.ep >= 0 ? sqName(p.ep) : '-') + ' ' + p.half + ' ' + p.full;
  }

  /* is square s attacked by side `by` (1 white, -1 black)? */
  function attacked(p, s, by) {
    var b = p.b, t, i, d;
    // pawns: a white pawn attacks s from s+15 / s+17 (it sits one row below)
    if (by > 0) {
      t = s + 15; if (!(t & 0x88) && b[t] === PAWN) return true;
      t = s + 17; if (!(t & 0x88) && b[t] === PAWN) return true;
    } else {
      t = s - 15; if (!(t & 0x88) && b[t] === -PAWN) return true;
      t = s - 17; if (!(t & 0x88) && b[t] === -PAWN) return true;
    }
    var kn = KNIGHT * by, kg = KING * by, bq = BISHOP * by, rq = ROOK * by, qq = QUEEN * by;
    for (i = 0; i < 8; i++) {
      t = s + KN[i]; if (!(t & 0x88) && b[t] === kn) return true;
      t = s + KG[i]; if (!(t & 0x88) && b[t] === kg) return true;
    }
    for (i = 0; i < 4; i++) {
      d = BD[i]; t = s + d;
      while (!(t & 0x88)) { var pc = b[t]; if (pc) { if (pc === bq || pc === qq) return true; break; } t += d; }
      d = RD[i]; t = s + d;
      while (!(t & 0x88)) { var pc2 = b[t]; if (pc2) { if (pc2 === rq || pc2 === qq) return true; break; } t += d; }
    }
    return false;
  }
  function inCheck(p, side) { return attacked(p, side > 0 ? p.kw : p.kb, -side); }

  function mv(from, to, flags, promo) { return from | (to << 7) | ((promo || 0) << 14) | (flags << 17); }
  function mFrom(m) { return m & 127; }
  function mTo(m) { return (m >> 7) & 127; }
  function mPromo(m) { return (m >> 14) & 7; }
  function mFlags(m) { return m >> 17; }

  /* pseudo-legal generation; capturesOnly for quiescence */
  function gen(p, out, capturesOnly) {
    var b = p.b, us = p.turn, s, pc, t, d, i, k;
    for (s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      pc = b[s];
      if (!pc || (pc > 0) !== (us > 0)) continue;
      var a = pc * us;
      if (a === PAWN) {
        var fwd = us > 0 ? -16 : 16, startRow = us > 0 ? 6 : 1, promoRow = us > 0 ? 0 : 7;
        t = s + fwd;
        if (!(t & 0x88) && !b[t]) {
          if ((t >> 4) === promoRow) {
            out.push(mv(s, t, F_PROMO, QUEEN));
            if (!capturesOnly) { out.push(mv(s, t, F_PROMO, KNIGHT)); out.push(mv(s, t, F_PROMO, ROOK)); out.push(mv(s, t, F_PROMO, BISHOP)); }
          } else if (!capturesOnly) {
            out.push(mv(s, t, 0, 0));
            if ((s >> 4) === startRow && !b[t + fwd]) out.push(mv(s, t + fwd, F_DOUBLE, 0));
          }
        }
        for (k = -1; k <= 1; k += 2) {
          t = s + fwd + k;
          if (t & 0x88) continue;
          if (b[t] && (b[t] > 0) !== (us > 0)) {
            if ((t >> 4) === promoRow) {
              out.push(mv(s, t, F_CAP | F_PROMO, QUEEN));
              out.push(mv(s, t, F_CAP | F_PROMO, KNIGHT)); out.push(mv(s, t, F_CAP | F_PROMO, ROOK)); out.push(mv(s, t, F_CAP | F_PROMO, BISHOP));
            } else out.push(mv(s, t, F_CAP, 0));
          } else if (t === p.ep) out.push(mv(s, t, F_CAP | F_EP, 0));
        }
      } else if (a === KNIGHT || a === KING) {
        var D = a === KNIGHT ? KN : KG;
        for (i = 0; i < 8; i++) {
          t = s + D[i];
          if (t & 0x88) continue;
          if (!b[t]) { if (!capturesOnly) out.push(mv(s, t, 0, 0)); }
          else if ((b[t] > 0) !== (us > 0)) out.push(mv(s, t, F_CAP, 0));
        }
        if (a === KING && !capturesOnly) {
          if (us > 0 && s === 0x74) {
            if ((p.castle & CW_K) && !b[0x75] && !b[0x76] && !attacked(p, 0x74, -1) && !attacked(p, 0x75, -1) && !attacked(p, 0x76, -1)) out.push(mv(0x74, 0x76, F_CASTLE, 0));
            if ((p.castle & CW_Q) && !b[0x73] && !b[0x72] && !b[0x71] && !attacked(p, 0x74, -1) && !attacked(p, 0x73, -1) && !attacked(p, 0x72, -1)) out.push(mv(0x74, 0x72, F_CASTLE, 0));
          } else if (us < 0 && s === 0x04) {
            if ((p.castle & CB_K) && !b[0x05] && !b[0x06] && !attacked(p, 0x04, 1) && !attacked(p, 0x05, 1) && !attacked(p, 0x06, 1)) out.push(mv(0x04, 0x06, F_CASTLE, 0));
            if ((p.castle & CB_Q) && !b[0x03] && !b[0x02] && !b[0x01] && !attacked(p, 0x04, 1) && !attacked(p, 0x03, 1) && !attacked(p, 0x02, 1)) out.push(mv(0x04, 0x02, F_CASTLE, 0));
          }
        }
      } else {
        var DS = a === BISHOP ? BD : a === ROOK ? RD : KG;
        for (i = 0; i < DS.length; i++) {
          d = DS[i]; t = s + d;
          while (!(t & 0x88)) {
            if (!b[t]) { if (!capturesOnly) out.push(mv(s, t, 0, 0)); }
            else { if ((b[t] > 0) !== (us > 0)) out.push(mv(s, t, F_CAP, 0)); break; }
            t += d;
          }
        }
      }
    }
    return out;
  }

  function hput(p, pc, s) { var i = (pc + 6) * 128 + s; p.hlo ^= ZP_LO[i]; p.hhi ^= ZP_HI[i]; }

  /* make: returns false (and leaves the position unchanged) when the move leaves the mover's king in check */
  function make(p, m) {
    var b = p.b, from = mFrom(m), to = mTo(m), fl = mFlags(m), us = p.turn;
    var pc = b[from], cap = b[to], capSq = to;
    if (fl & F_EP) { capSq = to + (us > 0 ? 16 : -16); cap = b[capSq]; }
    p.stack.push([m, cap, p.castle, p.ep, p.half, p.hlo, p.hhi, p.full, p.sc, p.npm, p.bw, p.bb]);
    // hash out old castle/ep
    p.hlo ^= ZC_LO[p.castle]; p.hhi ^= ZC_HI[p.castle];
    if (p.ep >= 0) { p.hlo ^= ZE_LO[p.ep & 7]; p.hhi ^= ZE_HI[p.ep & 7]; }
    if (cap) { hput(p, cap, capSq); b[capSq] = 0; evAdd(p, cap, capSq, -1); }
    hput(p, pc, from); b[from] = 0; evAdd(p, pc, from, -1);
    var np = (fl & F_PROMO) ? mPromo(m) * us : pc;
    b[to] = np; hput(p, np, to); evAdd(p, np, to, 1);
    if (fl & F_CASTLE) {
      var rf, rt;
      if (to === 0x76) { rf = 0x77; rt = 0x75; } else if (to === 0x72) { rf = 0x70; rt = 0x73; }
      else if (to === 0x06) { rf = 0x07; rt = 0x05; } else { rf = 0x00; rt = 0x03; }
      var rk = b[rf]; hput(p, rk, rf); b[rf] = 0; b[rt] = rk; hput(p, rk, rt); evAdd(p, rk, rf, -1); evAdd(p, rk, rt, 1);
    }
    if (pc === KING) p.kw = to; else if (pc === -KING) p.kb = to;
    p.castle &= CMASK[from] & CMASK[to];
    p.ep = -1;
    if (fl & F_DOUBLE) {
      var e = (from + to) >> 1;
      // record the ep square only when an enemy pawn stands ready to take (keeps the hash honest)
      var l = to - 1, r = to + 1, ep2 = -us * PAWN;
      if ((!(l & 0x88) && b[l] === ep2) || (!(r & 0x88) && b[r] === ep2)) p.ep = e;
    }
    p.hlo ^= ZC_LO[p.castle]; p.hhi ^= ZC_HI[p.castle];
    if (p.ep >= 0) { p.hlo ^= ZE_LO[p.ep & 7]; p.hhi ^= ZE_HI[p.ep & 7]; }
    p.hlo ^= ZT_LO; p.hhi ^= ZT_HI;
    p.half = (cap || pc * us === PAWN) ? 0 : p.half + 1;
    if (us < 0) p.full++;
    p.turn = -us;
    if (attacked(p, us > 0 ? p.kw : p.kb, -us)) { unmake(p); return false; }
    return true;
  }

  function unmake(p) {
    var u = p.stack.pop(), m = u[0], b = p.b;
    var from = mFrom(m), to = mTo(m), fl = mFlags(m);
    p.turn = -p.turn;
    var us = p.turn;
    var pc = (fl & F_PROMO) ? PAWN * us : b[to];
    b[from] = pc; b[to] = 0;
    if (fl & F_EP) b[to + (us > 0 ? 16 : -16)] = u[1];
    else b[to] = u[1];
    if (fl & F_CASTLE) {
      var rf, rt;
      if (to === 0x76) { rf = 0x77; rt = 0x75; } else if (to === 0x72) { rf = 0x70; rt = 0x73; }
      else if (to === 0x06) { rf = 0x07; rt = 0x05; } else { rf = 0x00; rt = 0x03; }
      b[rf] = b[rt]; b[rt] = 0;
    }
    if (pc === KING) p.kw = from; else if (pc === -KING) p.kb = from;
    p.castle = u[2]; p.ep = u[3]; p.half = u[4]; p.hlo = u[5]; p.hhi = u[6]; p.full = u[7]; p.sc = u[8]; p.npm = u[9]; p.bw = u[10]; p.bb = u[11];
  }

  function legal(p) {
    var ps = gen(p, [], false), out = [];
    for (var i = 0; i < ps.length; i++) if (make(p, ps[i])) { unmake(p); out.push(ps[i]); }
    return out;
  }

  function perftPos(p, depth) {
    if (depth === 0) return 1;
    var ms = gen(p, [], false), n = 0;
    for (var i = 0; i < ms.length; i++) {
      if (!make(p, ms[i])) continue;
      n += depth === 1 ? 1 : perftPos(p, depth - 1);
      unmake(p);
    }
    return n;
  }

  function uci(m) {
    var s = sqName(mFrom(m)) + sqName(mTo(m));
    if (mFlags(m) & F_PROMO) s += ' nbrq'.charAt(mPromo(m) - 1);
    return s;
  }

  /* SAN for the move list (computed against the position BEFORE the move) */
  function san(p, m, all) {
    var from = mFrom(m), to = mTo(m), fl = mFlags(m), pc = Math.abs(p.b[from]), s;
    if (fl & F_CASTLE) s = (to & 7) === 6 ? 'O-O' : 'O-O-O';
    else {
      var L = ' PNBRQK'.charAt(pc);
      if (pc === PAWN) {
        s = (fl & F_CAP) ? 'abcdefgh'.charAt(from & 7) + 'x' + sqName(to) : sqName(to);
        if (fl & F_PROMO) s += '=' + ' PNBRQK'.charAt(mPromo(m));
      } else {
        var amb = false, sameFile = false, sameRank = false;
        for (var i = 0; i < all.length; i++) {
          var o = all[i];
          if (o === m || mTo(o) !== to || mFrom(o) === from || Math.abs(p.b[mFrom(o)]) !== pc) continue;
          amb = true;
          if ((mFrom(o) & 7) === (from & 7)) sameFile = true;
          if ((mFrom(o) >> 4) === (from >> 4)) sameRank = true;
        }
        var dis = '';
        if (amb) dis = !sameFile ? 'abcdefgh'.charAt(from & 7) : !sameRank ? String(8 - (from >> 4)) : sqName(from);
        s = L + dis + ((fl & F_CAP) ? 'x' : '') + sqName(to);
      }
    }
    make(p, m);
    if (inCheck(p, p.turn)) s += legal(p).length ? '+' : '#';
    unmake(p);
    return s;
  }

  /* ---------- public, immutable layer ---------- */
  var START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function repKey(p, moves) {
    // position + side + castling + ep square only when an ep capture is actually legal
    var f = toFEN(p).split(' ');
    var ep = '-';
    if (p.ep >= 0) for (var i = 0; i < moves.length; i++) if (mFlags(moves[i]) & F_EP) { ep = f[3]; break; }
    return f[0] + ' ' + f[1] + ' ' + f[2] + ' ' + ep;
  }

  function create(fen) {
    var p = parseFEN(fen || START);
    var st = { v: RULES, fen: toFEN(p), hist: [repKey(p, legal(p))], moves: [] };
    return st;
  }

  function load(st) { return parseFEN(st.fen); }

  function insufficient(p) {
    var minors = [], other = 0;
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var a = Math.abs(p.b[s]);
      if (!a || a === KING) continue;
      if (a === BISHOP || a === KNIGHT) minors.push([a, ((s >> 4) + (s & 7)) & 1]);
      else other++;
    }
    if (other) return false;
    if (minors.length <= 1) return true;
    for (var i = 0; i < minors.length; i++) if (minors[i][0] !== BISHOP || minors[i][1] !== minors[0][1]) return false;
    return true;   // only bishops, all on one colour
  }

  function statusOf(st) {
    var p = load(st), ms = legal(p), chk = inCheck(p, p.turn);
    var side = p.turn > 0 ? 'w' : 'b';
    if (!ms.length) {
      if (chk) return { over: true, result: side === 'w' ? '0-1' : '1-0', reason: 'checkmate', check: true, turn: side, winner: side === 'w' ? 'b' : 'w' };
      return { over: true, result: '1/2-1/2', reason: 'stalemate', check: false, turn: side, winner: null };
    }
    if (insufficient(p)) return { over: true, result: '1/2-1/2', reason: 'material', check: chk, turn: side, winner: null };
    var last = st.hist[st.hist.length - 1], n = 0;
    for (var i = 0; i < st.hist.length; i++) if (st.hist[i] === last) n++;
    if (n >= 3) return { over: true, result: '1/2-1/2', reason: 'threefold', check: chk, turn: side, winner: null };
    if (p.half >= 100) return { over: true, result: '1/2-1/2', reason: 'fifty', check: chk, turn: side, winner: null };
    return { over: false, result: null, reason: null, check: chk, turn: side, winner: null };
  }

  function findMove(p, u) {
    if (typeof u !== 'string' || !/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(u)) return 0;
    var ms = legal(p);
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (uci(m) === u) return m;
      // a promotion sent without a piece letter is refused (the UI always asks)
    }
    return 0;
  }

  function apply(st, u) {
    if (statusOf(st).over) throw new Error('chess: game over');
    var p = load(st), m = findMove(p, u);
    if (!m) throw new Error('chess: illegal move ' + u);
    var all = legal(p), s = san(p, m, all);
    make(p, m);
    var after = legal(p);
    var irreversible = p.half === 0;
    var hist = irreversible ? [] : st.hist.slice();
    hist.push(repKey(p, after));
    return { v: RULES, fen: toFEN(p), hist: hist, moves: st.moves.concat([u]), sans: (st.sans || []).concat([s]) };
  }

  function isLegal(st, u) { try { var p = load(st); return !statusOf(st).over && !!findMove(p, u); } catch (e) { return false; } }

  /* replay from a move list: the server/runner check and the async client both use this */
  function replay(list, fen) {
    var st = create(fen);
    for (var i = 0; i < list.length; i++) st = apply(st, list[i]);
    return st;
  }

  function legalMoves(st) {
    if (statusOf(st).over) return [];
    var p = load(st), ms = legal(p);
    return ms.map(function (m) {
      var fl = mFlags(m);
      return { uci: uci(m), from: sqName(mFrom(m)), to: sqName(mTo(m)), promo: (fl & F_PROMO) ? ' nbrq'.charAt(mPromo(m) - 1) : null,
               capture: !!(fl & F_CAP), castle: !!(fl & F_CASTLE), ep: !!(fl & F_EP) };
    });
  }

  /* board as an 8x8 array of chars (row 0 = rank 8), for the renderer */
  function board(st) {
    var p = load(st), rows = [];
    for (var r = 0; r < 8; r++) {
      var row = [];
      for (var f = 0; f < 8; f++) {
        var pc = p.b[r * 16 + f];
        row.push(pc ? (pc > 0 ? FEN_CH.charAt(pc).toUpperCase() : FEN_CH.charAt(-pc)) : '');
      }
      rows.push(row);
    }
    return rows;
  }

  /* captured pieces, from the material missing against the starting set (promotions counted as such) */
  function captured(st) {
    var p = load(st), have = { P: 0, N: 0, B: 0, R: 0, Q: 0, p: 0, n: 0, b: 0, r: 0, q: 0 };
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var pc = p.b[s]; if (!pc || Math.abs(pc) === KING) continue;
      var ch = FEN_CH.charAt(Math.abs(pc)); have[pc > 0 ? ch.toUpperCase() : ch]++;
    }
    var full = { P: 8, N: 2, B: 2, R: 2, Q: 1 }, out = { w: [], b: [] }; // out.w = white pieces lost, out.b = black pieces lost
    ['Q', 'R', 'B', 'N', 'P'].forEach(function (k) {
      var lw = full[k] - have[k], lb = full[k] - have[k.toLowerCase()];
      for (var i = 0; i < lw; i++) out.w.push(k);
      for (i = 0; i < lb; i++) out.b.push(k.toLowerCase());
    });
    // promotions can make a count negative: those are simply not listed
    return out;
  }

  function perft(fen, depth) { return perftPos(parseFEN(fen), depth); }

  /* ======================================================================================
   * BOT: iterative-deepening negamax alpha-beta + quiescence, TT, MVV-LVA, killers, history.
   * ====================================================================================== */
  var VAL = [0, 100, 320, 330, 500, 900, 0];
  // piece-square tables from White's view, row 0 = rank 8 (Michniewski's simplified evaluation)
  var PST = [null,
    [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20]
  ];
  var KING_END = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];

  function evaluate(p) {
    var endgame = p.npm <= 1300, kw = p.kw, kb = p.kb;
    var iw = (kw >> 4) * 8 + (kw & 7), ib = (7 - (kb >> 4)) * 8 + (kb & 7);
    var score = p.sc + (endgame ? KING_END[iw] - KING_END[ib] : PST[KING][iw] - PST[KING][ib]);
    if (p.bw >= 2) score += 30;
    if (p.bb >= 2) score -= 30;
    return score * p.turn;
  }

  var MATE = 30000, INF = 32000;
  var TT_BITS = 18, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
  var TT_KEY = new Int32Array(TT_SIZE), TT_MOVE = new Int32Array(TT_SIZE), TT_SCORE = new Int32Array(TT_SIZE);
  var TT_DEPTH = new Int8Array(TT_SIZE), TT_FLAG = new Int8Array(TT_SIZE);

  function Searcher(p, opts) {
    this.p = p; this.nodes = 0; this.stop = false;
    this.deadline = opts.deadline || 0; this.nodeLimit = opts.nodeLimit || 0;
    this.now = opts.now || null;
    this.killers = []; for (var i = 0; i < 64; i++) this.killers.push([0, 0]);
    this.hist = new Int32Array(128 * 128);
    this.path = opts.history ? opts.history.slice() : [];   // hlo keys of game positions since the last irreversible move
  }
  Searcher.prototype.timeUp = function () {
    if (this.nodeLimit && this.nodes >= this.nodeLimit) return true;
    if (this.deadline && this.now && (this.nodes & 1023) === 0 && this.now() >= this.deadline) return true;
    return false;
  };
  function mvvlva(p, m) {
    var fl = mFlags(m), v = 0;
    if (fl & F_CAP) { var c = (fl & F_EP) ? PAWN : Math.abs(p.b[mTo(m)]); v = 10000 + VAL[c] * 10 - VAL[Math.abs(p.b[mFrom(m)])] / 10; }
    if (fl & F_PROMO) v += 9000 + mPromo(m);
    return v;
  }
  Searcher.prototype.order = function (ms, ply, ttm) {
    var p = this.p, sc = new Array(ms.length), k = this.killers[ply] || [0, 0];
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m === ttm) sc[i] = 1e9;
      else {
        var v = mvvlva(p, m);
        if (!v) v = (m === k[0] ? 8000 : m === k[1] ? 7000 : 0) + Math.min(6000, this.hist[mFrom(m) * 128 + mTo(m)]);
        sc[i] = v;
      }
    }
    // insertion sort by score desc (stable: equal scores keep generation order -> deterministic)
    for (i = 1; i < ms.length; i++) {
      var mm = ms[i], ss = sc[i], j = i - 1;
      while (j >= 0 && sc[j] < ss) { ms[j + 1] = ms[j]; sc[j + 1] = sc[j]; j--; }
      ms[j + 1] = mm; sc[j + 1] = ss;
    }
  };
  Searcher.prototype.quiesce = function (alpha, beta, ply) {
    this.nodes++;
    if (this.timeUp()) { this.stop = true; return 0; }
    var stand = evaluate(this.p);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (ply > 60) return stand;
    var ms = gen(this.p, [], true);
    this.order(ms, Math.min(ply, 63), 0);
    for (var i = 0; i < ms.length; i++) {
      if (!make(this.p, ms[i])) continue;
      var sc = -this.quiesce(-beta, -alpha, ply + 1);
      unmake(this.p);
      if (this.stop) return 0;
      if (sc >= beta) return sc;
      if (sc > alpha) alpha = sc;
    }
    return alpha;
  };
  Searcher.prototype.isRep = function () {
    var p = this.p, lo = p.hlo;
    var L = this.path.length;
    for (var i = L - 3; i >= 0 && i >= L - 1 - p.half; i -= 2) if (this.path[i] === lo) return true;
    return false;
  };
  Searcher.prototype.search = function (depth, alpha, beta, ply) {
    var p = this.p;
    if (ply > 0) {
      if (p.half >= 100 || this.isRep()) return 0;
    }
    var chk = inCheck(p, p.turn);
    if (chk) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    this.nodes++;
    if (this.timeUp()) { this.stop = true; return 0; }
    var idx = p.hlo & TT_MASK, ttm = 0;
    if (TT_KEY[idx] === p.hhi) {
      ttm = TT_MOVE[idx];
      if (ply > 0 && TT_DEPTH[idx] >= depth) {
        var ts = TT_SCORE[idx], tf = TT_FLAG[idx];
        if (tf === 0) return ts;
        if (tf === 1 && ts >= beta) return ts;
        if (tf === 2 && ts <= alpha) return ts;
      }
    }
    var ms = gen(p, [], false);
    this.order(ms, Math.min(ply, 63), ttm);
    var best = -INF, bestM = 0, a0 = alpha, legalN = 0;
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (!make(p, m)) continue;
      legalN++;
      this.path.push(p.hlo);
      var sc;
      if (legalN === 1) sc = -this.search(depth - 1, -beta, -alpha, ply + 1);
      else {
        sc = -this.search(depth - 1, -alpha - 1, -alpha, ply + 1);
        if (sc > alpha && sc < beta && !this.stop) sc = -this.search(depth - 1, -beta, -alpha, ply + 1);
      }
      this.path.pop();
      unmake(p);
      if (this.stop) return 0;
      if (sc > best) { best = sc; bestM = m; }
      if (sc > alpha) alpha = sc;
      if (alpha >= beta) {
        if (!(mFlags(m) & F_CAP)) {
          var k = this.killers[Math.min(ply, 63)];
          if (k[0] !== m) { k[1] = k[0]; k[0] = m; }
          this.hist[mFrom(m) * 128 + mTo(m)] += depth * depth;
        }
        break;
      }
    }
    if (!legalN) return chk ? -MATE + ply : 0;
    TT_KEY[idx] = p.hhi; TT_MOVE[idx] = bestM; TT_SCORE[idx] = best; TT_DEPTH[idx] = depth;
    TT_FLAG[idx] = best >= beta ? 1 : best <= a0 ? 2 : 0;
    return best;
  };

  /* Tiers reuse the app's difficulty names (SQUIRE / KNIGHT / WARLORD). Numbers are PROPOSED. */
  var TIERS = {
    SQUIRE:  { depth: 2, ms: 300,  noise: 140, blunder: 0.18 },
    KNIGHT:  { depth: 4, ms: 900,  noise: 30,  blunder: 0 },
    WARLORD: { depth: 40, ms: 2500, noise: 0,  blunder: 0 }
  };

  /* botMove(state, {tier, seed, now, ms, nodeLimit}) -> { uci, depth, nodes, score }
   * seed: any integer (the UI uses the game seed + ply) so a tier's choice among near-equal moves is reproducible. */
  function botMove(st, opts) {
    opts = opts || {};
    var T = TIERS[opts.tier] || TIERS.KNIGHT;
    var p = load(st);
    var root = legal(p);
    if (!root.length) return null;
    TT_KEY.fill(0); TT_MOVE.fill(0); TT_DEPTH.fill(0);   // a fresh table per move: same inputs + node budget -> same move
    var rnd = mulberry32((opts.seed | 0) ^ 0x9e3779b9);
    // the game's own repetition window (st.hist: keys since the last pawn move or capture, current last) as hashes
    var histKeys = [];
    for (var i = 0; i < (st.hist || []).length; i++) {
      try { histKeys.push(parseFEN(st.hist[i] + ' 0 1').hlo); } catch (e) { histKeys = []; }
    }
    var now = opts.now || null;
    var budget = opts.ms != null ? opts.ms : T.ms;
    var S = new Searcher(p, { deadline: now && budget ? now() + budget : 0, now: now, nodeLimit: opts.nodeLimit || 0, history: histKeys });
    var scores = {}, bestM = root[0], bestS = -INF, done = 0;
    var order = root.slice();
    var maxD = opts.depth || T.depth;
    for (var d = 1; d <= maxD; d++) {
      var alpha = -INF, curBest = 0, curS = -INF, curScores = {};
      S.order(order, 0, bestM);
      for (var j = 0; j < order.length; j++) {
        var m = order[j];
        make(p, m); S.path.push(p.hlo);
        // with noise every move near the best needs a true score, so the window opens 3 noise-widths below alpha
        var lo = alpha === -INF ? -INF : alpha - 3 * T.noise - 1;
        var sc = -S.search(d - 1, -INF, -lo, 1);
        S.path.pop(); unmake(p);
        if (S.stop) break;
        curScores[m] = sc;
        if (sc > curS) { curS = sc; curBest = m; }
        if (sc > alpha) alpha = sc;
      }
      if (S.stop && d > 1) break;
      if (S.stop) { if (curBest) { bestM = curBest; bestS = curS; scores = curScores; done = 1; } break; }
      bestM = curBest; bestS = curS; scores = curScores; done = d;
      if (bestS > MATE - 100 || bestS < -MATE + 100) break;   // a forced mate is found: no deeper search needed
    }
    var pick = bestM;
    if (T.noise && done) {
      var bestNoisy = -Infinity;
      for (var k = 0; k < root.length; k++) {
        var mm = root[k]; if (scores[mm] === undefined) continue;
        var ns = scores[mm] + Math.floor((rnd() / 4294967296) * (2 * T.noise + 1)) - T.noise;
        if (scores[mm] < bestS - 3 * T.noise) continue;      // never far below the best line
        if (ns > bestNoisy) { bestNoisy = ns; pick = mm; }
      }
    }
    if (T.blunder && (rnd() / 4294967296) < T.blunder) {
      // a squire sometimes plays any non-losing-at-once legal move
      var cand = root.filter(function (mm) { return scores[mm] === undefined || scores[mm] > -MATE + 100; });
      if (cand.length) pick = cand[Math.floor((rnd() / 4294967296) * cand.length)];
    }
    return { uci: uci(pick), depth: done, nodes: S.nodes, score: bestS };
  }

  return {
    RULES: RULES, START: START, TIERS: TIERS,
    create: create, apply: apply, isLegal: isLegal, replay: replay, status: statusOf, legalMoves: legalMoves,
    board: board, captured: captured, perft: perft, botMove: botMove,
    fen: function (st) { return st.fen; },
    turn: function (st) { return st.fen.split(' ')[1]; },
    lastMove: function (st) { var m = st.moves[st.moves.length - 1]; return m ? { from: m.slice(0, 2), to: m.slice(2, 4) } : null; },
    kingSquare: function (st, side) { var p = load(st); return sqName(side === 'w' ? p.kw : p.kb); },
    _internal: { parseFEN: parseFEN, toFEN: toFEN, legal: legal, make: make, unmake: unmake, uci: uci, evaluate: evaluate }
  };
});
