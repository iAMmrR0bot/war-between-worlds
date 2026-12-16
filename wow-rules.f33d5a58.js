/*
 * WAR OVER WORLDS rules (Arcade). WAR BETWEEN WORLDS · Arcade.
 * Plain JS, no libraries, no DOM. Runs in the page, in a Web Worker and in node/Deno (server rules check).
 * Design: "War Over Worlds: design" (Claude Doc, names ruled by Tom Dec 14 2026).
 *
 * 3 or 4 players only (Tom, Dec 14). In Arcade, bots fill empty seats.
 * The Belt: 25 hex Sectors in a bent strip with a dead core at the bend.
 * Resources: F Fuel, A Alloys, C Crystals, P Plasma. Each Sector produces one and carries a number token 2-12.
 * Roll two dice and add them: every Sector with that number produces for everyone built on it (Tom, Dec 14).
 * A roll of 7 makes nothing (Tom, Dec 15). First every player holding 8 or more resource cards, roller included,
 * discards half, rounded down, to The Bank. Then the roller moves the Black Hole to another Sector and takes 1 random
 * card from a player with a building beside it. No Sector carries a 7; doubles do nothing.
 * Games started under 'wow-1' keep the old rule: 7 tokens exist and doubles move the Black Hole.
 * Outpost 1 point (1 resource per woken Sector), Stronghold 2 points (2). Warp lanes link your buildings.
 * Tactics deck (hidden): GS Astroknight, SD Supply Drop, HJ Hyperjump, VM Victory Medal.
 * Awards: Warp Lord (longest continuous chain of warp lanes, at least 7; a rival building on a corner ends a chain there, Tom Dec 15), Fleet Command (most Astroknights played, at least 2, Tom Dec 14). 2 points each.
 * Trading: the Exchange (posts, escrow, fills only on the filler's own turn), The Bank (base 4 for 1, Docking Ports,
 * moving market price), direct offers with counters (answered only on the receiver's own turn).
 * First to 10 points on their own turn wins (12 with 4 players, Tom Dec 14).
 *
 * State is a plain JSON object; apply() never mutates its input. Randomness is a seeded mulberry32 kept in st.rng,
 * so the same seed and the same actions always give the same game (replay is the audit).
 * Actions are plain objects { t: ... }. The acting player is st.turn, except cancel, which names its owner in p.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.WBW_WOW = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var RULES = 'wow-2';               // wow-2 (Tom, Dec 15): 7 moves the Black Hole, no 7 tokens. wow-1: doubles did.
  var RES = ['F', 'A', 'C', 'P'];
  var NAMES = { F: 'Fuel', A: 'Alloys', C: 'Crystals', P: 'Plasma' };
  var COST = {
    lane: { F: 1, A: 1, C: 0, P: 0 },
    outpost: { F: 1, A: 1, C: 1, P: 1 },
    stronghold: { F: 0, A: 2, C: 2, P: 0 },
    tactic: { F: 1, A: 0, C: 1, P: 1 }
  };
  var LIMITS = { lane: 15, outpost: 5, stronghold: 4 };
  var DECK = { GS: 12, SD: 3, HJ: 2, VM: 3 };          // 20 cards
  var WIN = 10, WIN4 = 12, HOLD = 8, HOLD_PER_SH = 2; // points to win: 10 at 3 players, 12 at 4 (Tom, Dec 14)
  var POSTS_MAX = 3, POST_HELD_MAX = 8, POST_RATE_MAX = 3, POST_ROUNDS = 2, OFFERS_MAX = 2;
  var LORD_MIN = 7, FLEET_MIN = 2, AWARD_PTS = 2;
  var BASE_RATE = 4, PRICE_MIN = 2, PRICE_MAX = 6, PRICE_HOME = 4;
  var DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

  /* ---------- rng ---------- */
  function rngNext(st) {
    var a = (st.rng + 0x6D2B79F5) >>> 0; st.rng = a;
    var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function rint(st, n) { return Math.floor(rngNext(st) * n); }
  function shuffle(st, arr) { for (var i = arr.length - 1; i > 0; i--) { var j = rint(st, i + 1), x = arr[i]; arr[i] = arr[j]; arr[j] = x; } return arr; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  // the board never changes after the deal, so copies share it; everything else is copied
  function copyState(st) {
    var b = st.board; st.board = null;
    var s = JSON.parse(JSON.stringify(st)); st.board = b; s.board = b; return s;
  }

  /* ---------- board geometry ---------- */
  function shapeCells() {
    var cells = [[0, 0]], k, j;
    for (k = 1; k <= 4; k++) for (j = -1; j <= 1; j++) cells.push([-k, j]);
    for (k = 1; k <= 4; k++) for (j = -1; j <= 1; j++) cells.push([k, -k + j]);
    return cells;
  }
  function key(q, r) { return q + ',' + r; }
  function buildGeometry(n) {
    var cells = shapeCells(), at = {}, i, d;
    for (i = 0; i < cells.length; i++) at[key(cells[i][0], cells[i][1])] = i;
    var cornerIdx = {}, corners = [], edgeIdx = {}, edges = [], hexCorners = [], hexAdj = [];
    function cornerOf(q, r, i) {
      var a = [q, r], b = [q + DIRS[i][0], r + DIRS[i][1]], c = [q + DIRS[(i + 1) % 6][0], r + DIRS[(i + 1) % 6][1]];
      var ks = [key(a[0], a[1]), key(b[0], b[1]), key(c[0], c[1])].sort(), k = ks.join('|');
      if (cornerIdx[k] === undefined) {
        var hx = []; for (var z = 0; z < 3; z++) if (at[ks[z]] !== undefined) hx.push(at[ks[z]]);
        hx.sort(function (x, y) { return x - y; });
        cornerIdx[k] = corners.length; corners.push({ hexes: hx, adj: [], edges: [] });
      }
      return cornerIdx[k];
    }
    for (i = 0; i < cells.length; i++) {
      var q = cells[i][0], r = cells[i][1], hc = [];
      for (d = 0; d < 6; d++) hc.push(cornerOf(q, r, d));
      hexCorners.push(hc);
      var adj = [];
      for (d = 0; d < 6; d++) {
        var nk = key(q + DIRS[d][0], r + DIRS[d][1]);
        if (at[nk] !== undefined) adj.push(at[nk]);
        var ek = [key(q, r), nk].sort().join('|');
        if (edgeIdx[ek] === undefined) {
          var c1 = hc[(d + 5) % 6], c2 = hc[d];
          edgeIdx[ek] = edges.length; edges.push({ c: c1 < c2 ? [c1, c2] : [c2, c1] });
          corners[c1].edges.push(edgeIdx[ek]); corners[c2].edges.push(edgeIdx[ek]);
          corners[c1].adj.push(c2); corners[c2].adj.push(c1);
        }
      }
      hexAdj.push(adj.sort(function (x, y) { return x - y; }));
    }
    return { cells: cells, corners: corners, edges: edges, hexCorners: hexCorners, hexAdj: hexAdj };
  }

  /* ---------- deal ---------- */
  // number tokens 2-12 for the 24 producing Sectors (two dice summed); pips = ways to roll it out of 36
  var TOKENS = { 2: 1, 3: 2, 4: 3, 5: 3, 6: 3, 8: 3, 9: 3, 10: 3, 11: 2, 12: 1 };          // wow-2: no 7
  var TOKENS1 = { 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 2, 8: 3, 9: 3, 10: 2, 11: 2, 12: 1 }; // wow-1
  function sevenRule(st) { return st.v !== 'wow-1'; }
  var LEDGER = 2;                                      // current public-ledger policy (see track/trackLower)
  function ledgerV(st) { return st.ledger === 2 ? 2 : 1; }   // states minted before the stamp read as policy 1
  var XCHG = 2;                                        // current Exchange policy (see matchPost/cancelProduced)
  function xchgV(st) { return st.xchg === 1 ? 1 : 2; }   // policy 1: posts rest for a manual fill, production never cancels
  var DISCARD_AT = 8;                                  // on a 7, 8+ resource cards discard half, rounded down
  function discardDue(st) { var o = []; if (st.phase === 'discard' && st.disc) st.disc.forEach(function (n, i) { if (n > 0) o.push(i); }); return o; }
  function pips(v) { return v ? 6 - Math.abs(7 - v) : 0; }
  var HOT = { 6: 1, 7: 1, 8: 1 };
  function dealNumbers(st, g, res) {
    // no two equal numbers side by side, no two of 6/7/8 side by side, each resource's numbers all differ,
    // and every resource gets a fair share of the odds (18-26 pips; 88 in all under wow-1, 82 under wow-2). Shuffle, then swap until it fits.
    var bag = [], v, i, tk = sevenRule(st) ? TOKENS : TOKENS1; for (v in tk) for (i = 0; i < tk[v]; i++) bag.push(+v);
    shuffle(st, bag);
    var nc = g.cells.length, num = [0].concat(bag);
    function badAt(c) {
      var b = 0, x = num[c];
      for (var a = 0; a < g.hexAdj[c].length; a++) { var y = num[g.hexAdj[c][a]]; if (y === x || (HOT[x] && HOT[y])) b++; }
      for (var d = 1; d < nc; d++) if (d !== c && res[d] === res[c] && num[d] === x) b++;
      return b;
    }
    function shareBad() {
      var sh = { F: 0, A: 0, C: 0, P: 0 }, b = 0; for (var c = 1; c < nc; c++) sh[res[c]] += pips(num[c]);
      for (var k in sh) b += Math.max(0, 18 - sh[k]) + Math.max(0, sh[k] - 26); return b;
    }
    function total() { var t = 0; for (var c = 1; c < nc; c++) t += badAt(c); return t + shareBad(); }
    var cur = total();
    for (var it = 0; it < 4000 && cur > 0; it++) {
      var x = 1 + rint(st, nc - 1), y = 1 + rint(st, nc - 1); if (x === y || num[x] === num[y]) continue;
      var t = num[x]; num[x] = num[y]; num[y] = t;
      var nx = total();
      if (nx <= cur) cur = nx; else { t = num[x]; num[x] = num[y]; num[y] = t; }
    }
    return cur === 0 ? num : null;
  }
  function dealPorts(st, g, n) {
    var want = 7, i;
    var cand = []; for (i = 0; i < g.corners.length; i++) {
      var c = g.corners[i]; if (c.hexes.length === 3) continue;
      var prod = false; for (var h = 0; h < c.hexes.length; h++) if (c.hexes[h] !== 0) prod = true;
      if (prod) cand.push(i);
    }
    shuffle(st, cand);
    var picked = [], near = {};
    for (i = 0; i < cand.length && picked.length < want; i++) {
      var ci = cand[i]; if (near[ci]) continue;
      picked.push(ci); near[ci] = true;
      g.corners[ci].adj.forEach(function (a) { near[a] = true; g.corners[a].adj.forEach(function (b) { near[b] = true; }); });
    }
    var kinds = ['F', 'A', 'C', 'P', RES[rint(st, 4)], '*', '*'];
    shuffle(st, kinds);
    var ports = {};
    for (i = 0; i < picked.length; i++) ports[picked[i]] = kinds[i];
    return ports;
  }

  function create(opts) {
    opts = opts || {};
    var n = opts.players | 0; if (n !== 3 && n !== 4) throw new Error('3 or 4 players');
    var seed = (opts.seed >>> 0) || 1;
    var st = { v: opts.rules === 'wow-1' ? 'wow-1' : RULES, ledger: opts.ledger === 1 ? 1 : LEDGER, xchg: opts.xchg === 1 ? 1 : XCHG, n: n, seed: seed, rng: seed };
    var g = buildGeometry(n);
    var num = null, res = null, tries = 0;
    while (!num && tries++ < 400) {
      var per = 6; res = [null];
      RES.forEach(function (k) { for (var z = 0; z < per; z++) res.push(k); });
      var tail = shuffle(st, res.slice(1)); res = [null].concat(tail);
      num = dealNumbers(st, g, res);
    }
    if (!num) throw new Error('deal failed');
    var ports = dealPorts(st, g, n);
    st.board = {
      cells: g.cells.map(function (c, i) { return { q: c[0], r: c[1], res: res[i], num: num[i] || 0 }; }),
      hexCorners: g.hexCorners, hexAdj: g.hexAdj,
      corners: g.corners.map(function (c, i) { return { hexes: c.hexes, adj: c.adj, edges: c.edges, port: ports[i] || null }; }),
      edges: g.edges
    };
    var nc = g.corners.length, ne = g.edges.length, i;
    st.co = []; st.cl = []; for (i = 0; i < nc; i++) { st.co.push(-1); st.cl.push(0); }
    st.eo = []; for (i = 0; i < ne; i++) st.eo.push(-1);
    st.bh = 0;
    st.hands = []; st.tac = []; st.newTac = []; st.gs = []; st.lanes = [];
    for (i = 0; i < n; i++) { st.hands.push({ F: 0, A: 0, C: 0, P: 0 }); st.tac.push([]); st.newTac.push([]); st.gs.push(0); st.lanes.push(0); }
    st.seen = []; for (i = 0; i < n; i++) st.seen.push({ F: 0, A: 0, C: 0, P: 0, u: 0 });
    var deck = []; Object.keys(DECK).forEach(function (k) { for (var z = 0; z < DECK[k]; z++) deck.push(k); });
    st.deck = shuffle(st, deck);
    st.market = { F: PRICE_HOME, A: PRICE_HOME, C: PRICE_HOME, P: PRICE_HOME };
    st.posts = []; st.offers = []; st.nextId = 1;
    st.lord = -1; st.fleet = -1;
    var order = []; for (i = 0; i < n; i++) order.push(i); for (i = n - 1; i >= 0; i--) order.push(i);
    st.setup = { order: order, i: 0 };
    st.phase = 'setup'; st.turn = 0; st.round = 0; st.dice = null; st.tacUsed = false; st.ret = null;
    st.winner = -1; st.ply = 0; st.last = null;
    return st;
  }

  /* ---------- helpers ---------- */
  function sum(h) { return (h.F | 0) + (h.A | 0) + (h.C | 0) + (h.P | 0); }
  function has(h, need) { for (var k in need) if ((need[k] | 0) > (h[k] | 0)) return false; return true; }
  function sub(h, need) { for (var k in need) h[k] -= need[k] | 0; }
  function add(h, got) { for (var k in got) h[k] += got[k] | 0; }
  function isRes(k) { return k === 'F' || k === 'A' || k === 'C' || k === 'P'; }
  function bag(x) {
    // a {F,A,C,P} map of whole numbers >= 0 with only resource keys; returns a normalised copy or null
    if (!x || typeof x !== 'object') return null;
    var out = { F: 0, A: 0, C: 0, P: 0 };
    for (var k in x) { if (!isRes(k)) return null; var v = x[k]; if (typeof v !== 'number' || v < 0 || v !== Math.floor(v) || v > 99) return null; out[k] = v; }
    return out;
  }
  function count(st, p, kind) { var c = 0; for (var i = 0; i < st.co.length; i++) if (st.co[i] === p && st.cl[i] === kind) c++; return c; }
  function holdLimit(st, p) { return HOLD + HOLD_PER_SH * count(st, p, 2); }
  function heldOnBoard(st, p) { var c = 0; st.posts.forEach(function (x) { if (x.p === p) c += x.give.n * x.lots; }); return c; }
  function medals(st, p) { var c = 0; st.tac[p].concat(st.newTac[p]).forEach(function (k) { if (k === 'VM') c++; }); return c; }
  function winAt(st) { return st.n === 4 ? WIN4 : WIN; }
  function points(st, p, hidden) {
    var v = count(st, p, 1) + 2 * count(st, p, 2);
    if (st.lord === p) v += AWARD_PTS; if (st.fleet === p) v += AWARD_PTS;
    if (hidden) v += medals(st, p);
    return v;
  }
  function cornerTouchesLane(st, c, p) { var es = st.board.corners[c].edges; for (var i = 0; i < es.length; i++) if (st.eo[es[i]] === p) return true; return false; }
  function outpostSpot(st, c) {
    if (c < 0 || c >= st.co.length || st.co[c] !== -1) return false;
    var adj = st.board.corners[c].adj; for (var i = 0; i < adj.length; i++) if (st.co[adj[i]] !== -1) return false;
    return true;
  }
  function canOutpost(st, p, c) { return outpostSpot(st, c) && cornerTouchesLane(st, c, p); }
  function canLane(st, p, e) {
    if (e < 0 || e >= st.eo.length || st.eo[e] !== -1) return false;
    var ends = st.board.edges[e].c;
    for (var i = 0; i < 2; i++) {
      var c = ends[i];
      if (st.co[c] === p) return true;
      if (st.co[c] === -1) { var es = st.board.corners[c].edges; for (var j = 0; j < es.length; j++) if (es[j] !== e && st.eo[es[j]] === p) return true; }
    }
    return false;
  }
  function laneSpots(st, p) { var out = []; for (var e = 0; e < st.eo.length; e++) if (canLane(st, p, e)) out.push(e); return out; }
  function outpostSpots(st, p) { var out = []; for (var c = 0; c < st.co.length; c++) if (canOutpost(st, p, c)) out.push(c); return out; }
  function setupSpots(st) { var out = []; for (var c = 0; c < st.co.length; c++) if (outpostSpot(st, c)) out.push(c); return out; }
  function strongholdSpots(st, p) { var out = []; for (var c = 0; c < st.co.length; c++) if (st.co[c] === p && st.cl[c] === 1) out.push(c); return out; }
  function portRate(st, p, give) {
    var best = BASE_RATE;
    for (var c = 0; c < st.co.length; c++) {
      if (st.co[c] !== p) continue; var port = st.board.corners[c].port; if (!port) continue;
      if (port === give) best = Math.min(best, 2); else if (port === '*') best = Math.min(best, 3);
    }
    return best;
  }
  // PORTS1 (Tom Dec 15: "Posts in the belt should only be flipped when setup next to" / "Otherwise they are ?s"):
  // a Docking Port is face down until anyone builds on its corner; then everyone sees its rate
  function portOpen(st, c) { return st.co[c] !== -1; }
  function bankCost(st, p, give, get) { return Math.min(portRate(st, p, give), st.market[get]); }
  function rateOk(a, b) { return a >= 1 && b >= 1 && a <= POST_RATE_MAX * b && b <= POST_RATE_MAX * a; }

  // an award moves only to a player strictly ahead of everyone else; the holder keeps it on a tie
  function award(st, field, counts, min, p) {
    if (st[field] === p || counts[p] < min) return;
    for (var o = 0; o < st.n; o++) if (o !== p && counts[o] >= counts[p]) return;
    st[field] = p;
  }
  function updateFleet(st, p) { award(st, 'fleet', st.gs, FLEET_MIN, p); }

  // Warp Lord counts the longest CONTINUOUS chain of a player's warp lanes
  // (Tom, Dec 15 2026 — the Catan Longest Road standard): one unbroken route,
  // no lane counted twice, branches never added together (only the longest
  // route through a fork counts), and a rival's building on a corner ends a
  // route there — that corner can be an endpoint, never a crossing. Your own
  // buildings never break your route. st.lanes stays the piece-supply count;
  // this is the award count. A player never owns more than LIMITS.lane lanes,
  // so the route search runs on a bitmask over their own lanes.
  function laneChain(st, p) {
    var mine = [], adj = {}, touch = {}, bit = {}, barred = {}, e, i, c, ends;
    for (e = 0; e < st.eo.length; e++) if (st.eo[e] === p) mine.push(e);
    if (!mine.length) return 0;
    mine.forEach(function (id, ix) {
      bit[id] = 1 << ix; ends = st.board.edges[id].c;
      (adj[ends[0]] = adj[ends[0]] || []).push([id, ends[1]]);
      (adj[ends[1]] = adj[ends[1]] || []).push([id, ends[0]]);
      touch[ends[0]] = (touch[ends[0]] || 0) | bit[id];
      touch[ends[1]] = (touch[ends[1]] || 0) | bit[id];
    });
    for (c = 0; c < st.co.length; c++) if (st.co[c] !== -1 && st.co[c] !== p) barred[c] = 1;
    var best = 0;
    Object.keys(adj).forEach(function (start) {
      var seen = {};
      (function dfs(at, used, len, closed) {
        if (len > best) best = len;
        if (closed) return;
        var key = at + ':' + used;
        if (seen[key] !== undefined && seen[key] >= len) return;
        seen[key] = len;
        var list = adj[at] || [];
        for (var j = 0; j < list.length; j++) {
          var id = list[j][0], to = list[j][1], b = bit[id];
          if (used & b) continue;
          if (barred[to] && (used & (touch[to] || 0))) continue;
          dfs(to, used | b, len + 1, !!barred[to]);
        }
      })(start, 0, 0, false);
    });
    return best;
  }
  function chainCounts(st) { var a = []; for (var p = 0; p < st.n; p++) a.push(laneChain(st, p)); return a; }

  // Warp Lord is re-derived after any build that can change a chain (a lane,
  // or a building, which can cut a rival's route). The strictly longest chain
  // of at least LORD_MIN holds it; the holder keeps it on a tie, but if the
  // holder's own chain was cut down to the tie, nobody holds it (Tom, Dec 15).
  function settleLord(prev, st) {
    var counts = chainCounts(st), best = 0, leaders = [], i;
    for (i = 0; i < st.n; i++) if (counts[i] > best) best = counts[i];
    if (best < LORD_MIN) { st.lord = -1; return; }
    for (i = 0; i < st.n; i++) if (counts[i] === best) leaders.push(i);
    if (leaders.length === 1) { st.lord = leaders[0]; return; }
    var h = prev ? prev.lord : -1;
    st.lord = (h >= 0 && leaders.indexOf(h) >= 0 && (!prev.chains || counts[h] >= prev.chains[h])) ? h : -1;
  }
  // Per-decision memos, keyed by the edge-array object itself (validated by
  // the corner array's identity where corners matter), so the many look-ahead
  // clones a decision makes share one analysis whenever they share the board
  // arrays. States are treated as immutable during evaluation (apply()
  // deep-copies), and every clone that changes the board changes an array.
  var chainMemo = new WeakMap();
  function chainsOf(st) {
    var hit = chainMemo.get(st.eo);
    if (hit && hit.co === st.co) return hit.chains;
    var chains = chainCounts(st);
    chainMemo.set(st.eo, { co: st.co, chains: chains });
    return chains;
  }
  // p's lane network analysis (components + longest trail from every corner),
  // memoised per state object and validated by the edge array's identity,
  // like chainsOf. trailFrom is laneChain's own search, recorded per start
  // corner instead of collapsed to the maximum, so its maximum IS laneChain.
  var compMemo = new WeakMap();
  function compOf(st, p) {
    var per = compMemo.get(st.eo);
    if (!per) { per = { byP: {} }; compMemo.set(st.eo, per); }
    if (per.byP[p]) return per.byP[p];
    var parent = {}, csize = {}, adj = {}, touch = {}, bit = {}, e, ends;
    function root(x) {
      if (parent[x] === undefined) { parent[x] = x; csize[x] = 0; }
      while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
      return x;
    }
    var mine = [];
    for (e = 0; e < st.eo.length; e++) if (st.eo[e] === p) {
      mine.push(e);
      var en = st.board.edges[e].c, r1 = root(en[0]), r2 = root(en[1]);
      if (r1 === r2) csize[r1]++;
      else { parent[r2] = r1; csize[r1] += csize[r2] + 1; }
    }
    mine.forEach(function (id, ix) {
      bit[id] = 1 << ix; ends = st.board.edges[id].c;
      (adj[ends[0]] = adj[ends[0]] || []).push([id, ends[1]]);
      (adj[ends[1]] = adj[ends[1]] || []).push([id, ends[0]]);
      touch[ends[0]] = (touch[ends[0]] || 0) | bit[id];
      touch[ends[1]] = (touch[ends[1]] || 0) | bit[id];
    });
    var entry = { parent: parent, csize: csize, root: root, adj: adj, touch: touch, bit: bit, barred: null, barredCo: null, from: null, chain: 0 };
    per.byP[p] = entry;
    return entry;
  }
  function trailFrom(st, p, comp) {
    if (comp.from && comp.barredCo === st.co) return comp.from;
    var barred = {}, c;
    for (c = 0; c < st.co.length; c++) if (st.co[c] !== -1 && st.co[c] !== p) barred[c] = 1;
    comp.barred = barred;
    var from = {}, chain = 0;
    Object.keys(comp.adj).forEach(function (start) {
      var seen = {}, best = 0;
      (function dfs(at, used, len, closed) {
        if (len > best) best = len;
        if (closed) return;
        var key = at + ':' + used;
        if (seen[key] !== undefined && seen[key] >= len) return;
        seen[key] = len;
        var list = comp.adj[at] || [];
        for (var j = 0; j < list.length; j++) {
          var id = list[j][0], to = list[j][1], b = comp.bit[id];
          if (used & b) continue;
          if (comp.barred[to] && (used & (comp.touch[to] || 0))) continue;
          dfs(to, used | b, len + 1, !!comp.barred[to]);
        }
      })(start, 0, 0, false);
      from[start] = best;
      if (best > chain) chain = best;
    });
    comp.from = from; comp.chain = chain; comp.barredCo = st.co;
    return from;
  }
  // The first engine-legal lane that actually takes Warp Lord for p, or null.
  // One added lane changes only p's own chain, so the other seats' captured
  // chains stay valid and settlement reduces to settleLord's unique-leader
  // case: p's new chain must reach LORD_MIN and strictly beat every rival
  // (a tie never takes the award, and the holder case is rejected up front).
  // The chain a candidate makes is exact without re-settling: a trail through
  // the new lane joins the trails ending at its two endpoints, and when the
  // endpoints sit in different components those trails are edge-disjoint, so
  // they simply add (an opponent-held endpoint contributes nothing past the
  // lane itself: a chain may end there, never pass through). Only a lane
  // inside one component still needs the direct probe, and only when its
  // component-size bound leaves a gain possible.
  function awardLane(st, p) {
    if (st.lord === p || st.lanes[p] >= LIMITS.lane) return null;
    if (st.lanes[p] + 1 < LORD_MIN) return null;
    var comp = compOf(st, p), sizes = [], x;
    for (x in comp.parent) if (comp.parent[x] === +x) sizes.push(comp.csize[x]);
    sizes.sort(function (a, b) { return b - a; });
    if ((sizes[0] || 0) + (sizes[1] || 0) + 1 < LORD_MIN) return null;
    var from = trailFrom(st, p, comp), chain = comp.chain, spots = laneSpots(st, p), vals = [], best = 0, i;
    for (i = 0; i < spots.length; i++) {
      var ends = st.board.edges[spots[i]].c, a = ends[0], b = ends[1];
      var ca = comp.adj[a] ? comp.root(a) : -1 - a, cb = comp.adj[b] ? comp.root(b) : -1 - b, v;
      if (ca !== cb) v = (comp.barred[a] ? 0 : (from[a] || 0)) + 1 + (comp.barred[b] ? 0 : (from[b] || 0));
      else if (comp.csize[ca] + 1 >= LORD_MIN) {
        var eo = st.eo.slice(); eo[spots[i]] = p;
        v = laneChain({ eo: eo, co: st.co, board: st.board }, p);
      } else v = chain;
      if (v < chain) v = chain;
      vals.push(v);
      if (v > best) best = v;
    }
    if (best < LORD_MIN) return null;
    var counts = chainsOf(st), top = 0;
    for (i = 0; i < st.n; i++) if (i !== p) top = Math.max(top, counts[i]);
    for (i = 0; i < spots.length; i++) if (vals[i] >= LORD_MIN && vals[i] > top) return spots[i];
    return null;
  }

  function produce(st, number) {
    var got = []; for (var p = 0; p < st.n; p++) got.push({ F: 0, A: 0, C: 0, P: 0 });
    var cells = st.board.cells;
    for (var h = 1; h < cells.length; h++) {
      if (cells[h].num !== number || h === st.bh || !cells[h].res) continue;
      var cs = st.board.hexCorners[h];
      for (var i = 0; i < 6; i++) { var o = st.co[cs[i]]; if (o >= 0) got[o][cells[h].res] += st.cl[cs[i]]; }
    }
    for (p = 0; p < st.n; p++) add(st.hands[p], got[p]);
    return got;
  }

  function victims(st, p, h) {
    var out = [], cs = st.board.hexCorners[h];
    for (var i = 0; i < 6; i++) { var o = st.co[cs[i]]; if (o >= 0 && o !== p && out.indexOf(o) < 0 && sum(st.hands[o]) > 0) out.push(o); }
    return out.sort();
  }

  function refundOffer(st, o) { add(st.hands[o.from], o.give); }
  function startTurn(st) {
    var p = st.turn;
    // a maker's direct offers end when the maker's next turn starts
    st.offers = st.offers.filter(function (o) { if (o.from === p) { refundOffer(st, o); return false; } return true; });
    // posts come down after 2 full rounds
    st.posts = st.posts.filter(function (x) {
      if (x.p === p && st.round >= x.round + POST_ROUNDS) { st.hands[x.p][x.give.k] += x.give.n * x.lots; return false; }
      return true;
    });
    st.phase = 'roll'; st.dice = null; st.tacUsed = false; st.ret = null;
  }
  function nextTurn(st) {
    var p = st.turn;
    st.tac[p] = st.tac[p].concat(st.newTac[p]); st.newTac[p] = [];
    st.turn = (p + 1) % st.n;
    if (st.turn === 0) {
      st.round++;
      RES.forEach(function (k) { if (st.market[k] > PRICE_HOME) st.market[k]--; else if (st.market[k] < PRICE_HOME) st.market[k]++; });
    }
    startTurn(st);
  }
  function checkWin(st) {
    var p = st.turn;
    if (st.phase !== 'setup' && points(st, p, true) >= winAt(st)) { st.phase = 'over'; st.winner = p; }
  }


  // AUTOMATCH1 (Tom, Dec 15): a post that crosses a resting Exchange order settles
  // against it at once, at the RESTING order's terms. Async game: nobody is on turn
  // together, so the book cannot wait for a manual fill. Whole lots, book order,
  // never your own post. A bundle of m resting lots against n crossing lots is
  // feasible when the crossing lots cover the resting ask (n * cg >= m * rk) and the
  // resting lots cover the crossing ask (m * rg >= n * ck). Settlement pays the
  // resting side exactly its stated amounts; the crossing side's unused escrow for
  // the matched lots is refunded, so any price improvement lands with the crossing
  // poster, never the resting one. The match is recorded on st.last so the resting
  // poster can see the fill on their next view.
  function matchPost(st, np) {
    var fills = null;
    for (var i = 0; i < st.posts.length && np.lots > 0; i++) {
      var R = st.posts[i];
      if (R.p === np.p) continue;
      if (R.give.k !== np.get.k || R.get.k !== np.give.k) continue;
      var rg = R.give.n, rk = R.get.n, cg = np.give.n, ck = np.get.n;
      while (np.lots > 0 && R.lots > 0) {
        var m = 0, n = 0;
        for (var mm = R.lots; mm >= 1; mm--) {
          var nn = Math.ceil(mm * rk / cg);
          if (nn <= np.lots && mm * rg >= nn * ck) { m = mm; n = nn; break; }
        }
        if (!m) break;
        st.hands[np.p][R.give.k] += m * rg;
        st.hands[R.p][R.get.k] += m * rk;
        if (n * cg > m * rk) st.hands[np.p][np.give.k] += n * cg - m * rk;
        R.lots -= m; np.lots -= n;
        if (!fills) fills = [];
        fills.push({ p: R.p, give: { k: R.give.k, n: m * rg }, get: { k: R.get.k, n: m * rk } });
        if (!R.lots) { st.posts.splice(i, 1); i--; }
      }
    }
    if (fills) st.last = { t: 'xmatch', by: np.p, fills: fills };
    return fills;
  }
  // AUTOCANCEL1 (Mike Basile's rule, endorsed by Tom, Dec 15): a resting Exchange
  // order exists to get a resource the poster lacks. If dice production hands the
  // poster any of the resource the order asks for, the need is gone: the order
  // cancels at once and its escrowed give side returns to the poster, before
  // anything later in the ply can fill or cross it. Dice production only: Bank
  // trades, fills, offers and Supply Drops never trigger it. Recorded on
  // st.last.cx so the poster can see the cancellation on their next view.
  function cancelProduced(st, got) {
    var cx = null;
    st.posts = st.posts.filter(function (x) {
      if (!x.gtc && got[x.p][x.get.k] > 0) {
        st.hands[x.p][x.give.k] += x.give.n * x.lots;
        if (!cx) cx = [];
        cx.push({ p: x.p, give: { k: x.give.k, n: x.give.n * x.lots }, get: { k: x.get.k, n: x.get.n } });
        return false;
      }
      return true;
    });
    return cx;
  }
  // AUTOMATCH1 guard: a bot never posts an order whose automatic match would feed a
  // resting poster anything fillMove would have declined to fill by hand. Same tests,
  // same order as fillMove: near-win, trade risk (incl. the bank-line win), the
  // win/award threat, and the WARLORD clear-leader rule. Human posts are unguarded,
  // exactly like human manual fills.
  function crossRisk(st, p, cfg, pa) {
    var before = {}; st.posts.forEach(function (x) { before[x.id] = x.lots; });
    var after;
    try { after = apply(clone(st), pa); } catch (e) { return true; }
    var left = {}; after.posts.forEach(function (x) { left[x.id] = x.lots; });
    for (var j = 0; j < st.posts.length; j++) {
      var R = st.posts[j], used = before[R.id] - (left[R.id] || 0);
      if (!used || R.p === p) continue;
      var o = R.p;
      if (nearWin(st, o, { guard: true })) return true;
      var gain = { F: 0, A: 0, C: 0, P: 0 }; gain[R.get.k] = R.get.n * used;
      var esc = { F: 0, A: 0, C: 0, P: 0 }; esc[R.give.k] = R.give.n * used;
      if (tradeRisk(st, p, o, gain, null, cfg, esc)) return true;
      var th = threat(st, p, o, gain, null, esc); if (th === 'win' || th === 'award') return true;
      if (cfg.guard && points(st, o, false) >= points(st, p, true) + 2) return true;
    }
    return false;
  }

  /* ---------- the move function ---------- */
  function step(st, a) {
    // returns an error string, or '' when applied (st is a private copy)
    if (!a || typeof a !== 'object' || typeof a.t !== 'string') return 'bad action';
    if (st.phase === 'over') return 'game over';
    var p = st.turn, h = st.hands[p], t = a.t, i;

    if (t === 'cancel') {
      var owner = a.p === undefined ? p : a.p;
      for (i = 0; i < st.posts.length; i++) if (st.posts[i].id === a.id) break;
      if (i < st.posts.length) {
        var post = st.posts[i]; if (post.p !== owner) return 'not your post';
        st.hands[owner][post.give.k] += post.give.n * post.lots; st.posts.splice(i, 1); return '';
      }
      for (i = 0; i < st.offers.length; i++) if (st.offers[i].id === a.id) break;
      if (i < st.offers.length) { var of = st.offers[i]; if (of.from !== owner) return 'not your offer'; refundOffer(st, of); st.offers.splice(i, 1); return ''; }
      return 'no such post';
    }

    if (st.phase === 'setup') {
      if (t !== 'place') return 'place an Outpost and a warp lane';
      var c = a.c, e = a.e;
      if (typeof c !== 'number' || typeof e !== 'number') return 'bad spot';
      if (!outpostSpot(st, c)) return 'bad Outpost spot';
      if (e < 0 || e >= st.eo.length || st.eo[e] !== -1) return 'bad lane';
      var ends = st.board.edges[e].c; if (ends[0] !== c && ends[1] !== c) return 'lane must touch the Outpost';
      st.co[c] = p; st.cl[c] = 1; st.eo[e] = p; st.lanes[p]++;
      if (st.setup.i >= st.n) {
        var hx = st.board.corners[c].hexes;
        for (i = 0; i < hx.length; i++) { var cell = st.board.cells[hx[i]]; if (cell.res) h[cell.res]++; }
      }
      st.setup.i++;
      if (st.setup.i >= st.setup.order.length) { st.round = 1; st.turn = 0; st.setup = null; startTurn(st); }
      else st.turn = st.setup.order[st.setup.i];
      return '';
    }

    if (st.phase === 'discard') {
      // any owing player may answer, in any order; the Black Hole moves once all have
      if (t !== 'discard') return 'waiting on discards';
      var o = a.p;
      if (typeof o !== 'number' || o < 0 || o >= st.n || !st.disc || !(st.disc[o] > 0)) return 'nothing to discard';
      var dr = bag(a.drop); if (!dr || sum(dr) !== st.disc[o] || !has(st.hands[o], dr)) return 'discard ' + st.disc[o];
      sub(st.hands[o], dr); st.disc[o] = 0;
      st.last = { t: 'discarded', p: o, drop: dr };
      if (!st.disc.some(function (n) { return n > 0; })) { st.disc = null; st.phase = 'blackhole'; }
      return '';
    }

    if (st.phase === 'blackhole') {
      if (t !== 'hole') return 'move the Black Hole';
      var cellIx = a.cell;
      if (typeof cellIx !== 'number' || cellIx < 0 || cellIx >= st.board.cells.length || cellIx === st.bh) return 'pick another Sector';
      var vs = victims(st, p, cellIx);
      if (vs.length) { if (vs.indexOf(a.victim) < 0) return 'pick who to take from'; }
      else if (a.victim !== undefined && a.victim !== null && a.victim !== -1) return 'nobody to take from';
      st.bh = cellIx;
      if (vs.length) {
        var vh = st.hands[a.victim], pool = [];
        RES.forEach(function (k) { for (var z = 0; z < vh[k]; z++) pool.push(k); });
        var took = pool[rint(st, pool.length)]; vh[took]--; h[took]++;
        st.last = { t: 'stole', from: a.victim, k: took };
      }
      st.phase = st.ret || 'main'; st.ret = null;
      return '';
    }

    if (t === 'tactic') {
      if (st.phase !== 'roll' && st.phase !== 'main') return 'not now';
      if (st.tacUsed) return 'one Tactic per turn';
      var card = a.card, ix = st.tac[p].indexOf(card);
      if (card === 'VM' || ix < 0) return 'no such Tactic';
      if (card === 'SD') {
        var take = bag(a.take); if (!take || sum(take) !== 2) return 'take 2 resources';
        add(h, take);
      } else if (card === 'HJ') {
        var lanes = a.lanes; if (!Array.isArray(lanes) || lanes.length > 2) return 'pick up to 2 lanes';
        var room = LIMITS.lane - st.lanes[p];
        for (i = 0; i < lanes.length; i++) {
          if (i >= room || !canLane(st, p, lanes[i])) return 'bad lane';
          st.eo[lanes[i]] = p; st.lanes[p]++;
        }
        if (lanes.length < 2 && Math.min(2, room) > lanes.length && laneSpots(st, p).length) return 'place both lanes';
      }
      st.tac[p].splice(ix, 1); st.tacUsed = true;
      if (card === 'GS') { st.gs[p]++; updateFleet(st, p); st.ret = st.phase; st.phase = 'blackhole'; }
      return '';
    }

    if (st.phase === 'roll') {
      if (t !== 'roll') return 'roll first';
      var d1 = 1 + rint(st, 6), d2 = 1 + rint(st, 6);
      st.dice = [d1, d2];
      var got = produce(st, d1 + d2);
      var cx = xchgV(st) === 2 ? cancelProduced(st, got) : null;
      st.last = { t: 'rolled', dice: [d1, d2], got: got };
      if (cx) st.last.cx = cx;
      if (sevenRule(st) ? d1 + d2 === 7 : d1 === d2) {
        st.ret = 'main'; st.phase = 'blackhole';
        if (sevenRule(st)) {
          var disc = st.hands.map(function (x) { var n = sum(x); return n >= DISCARD_AT ? Math.floor(n / 2) : 0; });
          if (disc.some(function (n) { return n > 0; })) { st.disc = disc; st.phase = 'discard'; }
        }
      } else st.phase = 'main';
      return '';
    }

    // main phase
    if (st.phase !== 'main') return 'not now';
    if (t === 'build') {
      var k = a.k;
      if (k === 'lane') {
        if (st.lanes[p] >= LIMITS.lane) return 'no lanes left';
        if (!has(h, COST.lane)) return 'not enough';
        if (!canLane(st, p, a.e)) return 'bad lane';
        sub(h, COST.lane); st.eo[a.e] = p; st.lanes[p]++; return '';
      }
      if (k === 'outpost') {
        if (count(st, p, 1) >= LIMITS.outpost) return 'no Outposts left';
        if (!has(h, COST.outpost)) return 'not enough';
        if (!canOutpost(st, p, a.c)) return 'bad Outpost spot';
        sub(h, COST.outpost); st.co[a.c] = p; st.cl[a.c] = 1; return '';
      }
      if (k === 'stronghold') {
        if (count(st, p, 2) >= LIMITS.stronghold) return 'no Strongholds left';
        if (!has(h, COST.stronghold)) return 'not enough';
        if (typeof a.c !== 'number' || st.co[a.c] !== p || st.cl[a.c] !== 1) return 'upgrade one of your Outposts';
        sub(h, COST.stronghold); st.cl[a.c] = 2; return '';
      }
      if (k === 'tactic') {
        if (!st.deck.length) return 'deck is empty';
        if (!has(h, COST.tactic)) return 'not enough';
        sub(h, COST.tactic); st.newTac[p].push(st.deck.shift()); return '';
      }
      return 'bad build';
    }
    if (t === 'bank') {
      if (!isRes(a.give) || !isRes(a.get) || a.give === a.get) return 'bad trade';
      var cost = bankCost(st, p, a.give, a.get);
      if (h[a.give] < cost) return 'not enough';
      h[a.give] -= cost; h[a.get] += 1;
      st.market[a.get] = Math.min(PRICE_MAX, st.market[a.get] + 1);
      st.market[a.give] = Math.max(PRICE_MIN, st.market[a.give] - 1);
      return '';
    }
    if (t === 'post') {
      var gv = a.give, gt = a.get, lots = a.lots;
      if (!gv || !gt || !isRes(gv.k) || !isRes(gt.k) || gv.k === gt.k) return 'bad post';
      if (typeof gv.n !== 'number' || typeof gt.n !== 'number' || gv.n !== Math.floor(gv.n) || gt.n !== Math.floor(gt.n)) return 'bad post';
      if (!rateOk(gv.n, gt.n)) return 'rate out of range';
      if (typeof lots !== 'number' || lots < 1 || lots !== Math.floor(lots)) return 'bad lots';
      var mine = 0; st.posts.forEach(function (x) { if (x.p === p) mine++; });
      if (mine >= POSTS_MAX) return 'too many posts';
      if (heldOnBoard(st, p) + gv.n * lots > POST_HELD_MAX) return 'too much held';
      if (h[gv.k] < gv.n * lots) return 'not enough';
      h[gv.k] -= gv.n * lots;
      var np = { id: st.nextId++, p: p, give: { k: gv.k, n: gv.n }, get: { k: gt.k, n: gt.n }, lots: lots, round: st.round };
      if (a.gtc === true) np.gtc = true;   // GOOD TIL CANCELLED: opts out of AUTOCANCEL1
      if (xchgV(st) === 2) matchPost(st, np);
      if (np.lots > 0) st.posts.push(np);
      return '';
    }
    if (t === 'fill') {
      for (i = 0; i < st.posts.length; i++) if (st.posts[i].id === a.id) break;
      if (i >= st.posts.length) return 'no such post';
      var ps = st.posts[i], fl = a.lots;
      if (ps.p === p) return "can't fill your own post";
      if (typeof fl !== 'number' || fl < 1 || fl !== Math.floor(fl) || fl > ps.lots) return 'bad lots';
      if (h[ps.get.k] < ps.get.n * fl) return 'not enough';
      h[ps.get.k] -= ps.get.n * fl; st.hands[ps.p][ps.get.k] += ps.get.n * fl;
      h[ps.give.k] += ps.give.n * fl;
      ps.lots -= fl; if (!ps.lots) st.posts.splice(i, 1);
      return '';
    }
    if (t === 'offer' || t === 'counter') {
      var to = a.to, src = null;
      if (t === 'counter') {
        for (i = 0; i < st.offers.length; i++) if (st.offers[i].id === a.id) break;
        if (i >= st.offers.length || st.offers[i].to !== p) return 'no such offer';
        src = st.offers[i]; to = src.from;
      }
      var og = bag(a.give), ot = bag(a.get);
      if (!og || !ot || !sum(og) || !sum(ot)) return 'bad offer';
      if (typeof to !== 'number' || to < 0 || to >= st.n || to === p) return 'bad player';
      var open = 0; st.offers.forEach(function (x) { if (x.from === p) open++; });
      if (open >= OFFERS_MAX) return 'too many offers';
      if (!has(h, og)) return 'not enough';
      if (src) { refundOffer(st, src); st.offers.splice(st.offers.indexOf(src), 1); }
      sub(h, og);
      st.offers.push({ id: st.nextId++, from: p, to: to, give: og, get: ot });
      return '';
    }
    if (t === 'accept' || t === 'decline') {
      for (i = 0; i < st.offers.length; i++) if (st.offers[i].id === a.id) break;
      if (i >= st.offers.length || st.offers[i].to !== p) return 'no such offer';
      var off = st.offers[i];
      if (t === 'decline') { refundOffer(st, off); st.offers.splice(i, 1); return ''; }
      if (!has(h, off.get)) return 'not enough';
      sub(h, off.get); add(st.hands[off.from], off.get); add(h, off.give);
      st.offers.splice(i, 1);
      return '';
    }
    if (t === 'end') {
      var over = sum(h) - holdLimit(st, p);
      if (over > 0) {
        var drop = bag(a.drop); if (!drop || sum(drop) !== over || !has(h, drop)) return 'drop ' + over;
        sub(h, drop);
      } else if (a.drop && sum(bag(a.drop) || { F: 1 }) !== 0) return 'nothing to drop';
      nextTurn(st);
      return '';
    }
    return 'bad action';
  }

  function check(st, a) { var s = copyState(st); return step(s, a); }
  function isLegal(st, a) { return check(st, a) === ''; }
  function apply(st, a) {
    var s = copyState(st), before = s.hands.map(function (h) { return { F: h.F, A: h.A, C: h.C, P: h.P }; }),
      lordPrev = (a && (a.t === 'build' || a.t === 'place' || (a.t === 'tactic' && a.card === 'HJ'))) ? { lord: s.lord, chains: chainCounts(s) } : null,
      err = step(s, a);
    if (err) throw new Error(err);
    if (lordPrev) settleLord(lordPrev, s);
    track(s, before, a);
    s.ply++;
    if (a.t !== 'cancel') checkWin(s);
    return s;
  }
  /* What the table can see of each hand. Everything that moves cards is public (production, builds, bank
   * and Dock trades, Exchange orders, offers, Supply Drops, drops over the hold limit) except the card a Black Hole takes:
   * the table sees one card change hands, not which. seen[o] holds the cards known by kind plus u, the
   * cards whose kind nobody else knows. Bots judge other players only from this, never from their hands.
   * Ledger policy is stamped on the state at creation (st.ledger, see ledgerV): policy 1 is the original
   * tracker below, which guesses when a hidden card leaves a hand and can claim a kind the hand no longer
   * holds; policy 2 (trackLower) never claims more of a kind than the table can prove. A game keeps the
   * policy it was created under to the end, so no in-flight game's ledger or replay hash ever changes. */
  function track(s, before, a) {
    if (!s.seen) { s.seen = before.map(function (h) { return { F: h.F, A: h.A, C: h.C, P: h.P, u: 0 }; }); }
    if (ledgerV(s) === 2) { trackLower(s, before, a); return; }
    var hid = a && a.t === 'hole' && s.last && s.last.t === 'stole' && s.last.k ? s.last : null;
    for (var o = 0; o < s.n; o++) {
      var sn = s.seen[o], d = {}, k, x;
      RES.forEach(function (y) { d[y] = s.hands[o][y] - before[o][y]; });
      if (hid && o === hid.from) { d[hid.k]++; dropOne(sn, null); }
      else if (hid && o === s.turn) { d[hid.k]--; sn.u++; }
      for (k = 0; k < RES.length; k++) { x = RES[k]; if (d[x] > 0) sn[x] += d[x]; }
      for (k = 0; k < RES.length; k++) {
        x = RES[k]; if (d[x] >= 0) continue;
        var m = -d[x], fromK = Math.min(sn[x], m); sn[x] -= fromK; m -= fromK;
        while (m-- > 0) dropOne(sn, x);   // paid with cards the table had put elsewhere: the earlier guess was off
      }
      // counts are always public: keep the total right without looking at the kinds
      var tot = sum(s.hands[o]), have = sum(sn) + sn.u;
      if (have < tot) sn.u += tot - have;
      while (sum(sn) + sn.u > tot) dropOne(sn, null);
    }
  }
  /* Ledger policy 2: the lower-bound tracker. seen[o][k] counts only cards the table can prove are
   * still in the hand, so it never overstates a kind; everything it cannot prove sits in u. Public
   * gains add to their kind and public payments come out of their kind first and then out of u (a
   * payment of kind k proves the payer held k, so the shortfall was unknown cards, never another
   * kind's proven pile). The one hidden move, a Black Hole steal, degrades certainty instead of
   * guessing: every positive proven pile of the victim drops by one and the freed certainty becomes
   * unknown, because the stolen card could have come from any pile; the thief's new card is unknown.
   * A steal is detected from the hand deltas themselves (victim -1 card, thief +1 on a hole action),
   * never from s.last: last is not rewritten by a hole move that takes nothing, so after an Astroknight
   * into a victimless hole move a stale 'stole' record would otherwise fake a second steal. */
  function trackLower(s, before, a) {
    var steal = -1, o, k, x;
    if (a && a.t === 'hole' && sum(s.hands[s.turn]) - sum(before[s.turn]) === 1)
      for (o = 0; o < s.n; o++) if (o !== s.turn && sum(before[o]) - sum(s.hands[o]) === 1) steal = o;
    for (o = 0; o < s.n; o++) {
      var sn = s.seen[o], d = {};
      RES.forEach(function (y) { d[y] = s.hands[o][y] - before[o][y]; });
      if (steal >= 0) {
        if (o === steal) {
          for (k = 0; k < RES.length; k++) { x = RES[k]; if (sn[x] > 0) { sn[x]--; sn.u++; } }
          sn.u--;   // the stolen card itself is gone; what moved was certainty, not the total
        } else if (o === s.turn) sn.u++;
        continue;
      }
      for (k = 0; k < RES.length; k++) { x = RES[k]; if (d[x] > 0) sn[x] += d[x]; }
      for (k = 0; k < RES.length; k++) {
        x = RES[k]; if (d[x] >= 0) continue;
        var m = -d[x], fromK = Math.min(sn[x], m); sn[x] -= fromK; sn.u -= m - fromK;
      }
    }
  }
  // one card left a hand and the table cannot say which: an unknown card if any, else the largest known pile
  function dropOne(sn, not) {
    if (sn.u > 0) { sn.u--; return; }
    var big = null; RES.forEach(function (y) { if (y !== not && sn[y] > 0 && (!big || sn[y] > sn[big])) big = y; });
    if (big) sn[big]--;
  }
  // the hand of player o as player p can know it: p's own hand exactly, anyone else's from the table
  function known(st, p, o) {
    if (o === p || !st.seen) { var h = st.hands[o]; return { F: h.F, A: h.A, C: h.C, P: h.P, u: 0 }; }
    var sn = st.seen[o]; return { F: sn.F, A: sn.A, C: sn.C, P: sn.P, u: sn.u };
  }
  // can a hand with u unknown cards pay cost, counting every unknown as whatever is missing (assume the worst)
  function couldPay(h, cost) { var miss = 0; RES.forEach(function (x) { miss += Math.max(0, ((cost && cost[x]) | 0) - (h[x] | 0)); }); return miss <= (h.u | 0); }

  function replay(opts, list) { var s = create(opts); for (var i = 0; i < (list || []).length; i++) s = apply(s, list[i]); return s; }
  function status(st) {
    return { over: st.phase === 'over', winner: st.winner, turn: st.turn, phase: st.phase, round: st.round };
  }
  // what player p may see: no rng, no deck order, no one else's Tactics or Victory Medals
  function view(st, p) {
    var s = clone(st); delete s.rng; s.deck = s.deck.length;
    if (st.phase !== 'over') s.board.corners.forEach(function (k, c) { if (k.port && !portOpen(st, c)) k.port = '?'; });
    for (var o = 0; o < s.n; o++) if (o !== p) { s.tac[o] = s.tac[o].length; s.newTac[o] = s.newTac[o].length; }
    s.points = []; for (o = 0; o < s.n; o++) s.points.push(points(st, o, o === p || st.phase === 'over'));
    return s;
  }
  function hash(st) {
    var str = JSON.stringify(st), h1 = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h1 ^= str.charCodeAt(i); h1 = Math.imul(h1, 16777619) >>> 0; }
    return ('00000000' + h1.toString(16)).slice(-8);
  }


  /* ================= bots =================
   * Three levels with the Arcade names. A bot returns one action for the seat whose turn it is; call it again
   * until the turn passes. Same state + same seed gives the same action. The bot never touches st.rng.
   * SQUIRE: rough spot sense, builds what it can, little trading. KNIGHT: plans a target build, trades with
   * The Bank and the Exchange to reach it, hits whoever earns most with the Black Hole. WARLORD: also weighs
   * the scores, blocks the leader, chases Warp Lord and Fleet Command, and never feeds a player near 10.
   */
  /* Each level has one plan a player can see (Tom Dec 14: "understand what is going on and have a strategy"):
   * SQUIRE "Builder": knows good numbers, builds whatever it can afford, uses The Bank only to finish a build,
   *   never gives anyone a win.
   * KNIGHT "Expander": spreads to new resources and Docking Ports, plans each build, trades on purpose (Bank,
   *   Exchange, offers), turns down trades that hand someone a win or an award, hits the biggest earner.
   * WARLORD "Racer": goes for Strongholds and both awards, reads the score, blocks and starves the leader,
   *   counts its own hidden Victory Medals, takes a winning build the moment it can.
   * Every trade a bot makes or accepts must cut what its own build still needs; it is checked from the other
   * side too (what the cards let that player build) and refused when it would win them the game, hand them an
   * award, or feed a player close to winning. Bot actions carry a why code (ignored by the rules) for the log. */
  var TIERS = {
    SQUIRE: { noise: 0.9, plan: false, pipsSense: true, trade: 0.5, bankOnly: true, lead: 0, awards: false, guard: false, tactics: 0.4 },
    KNIGHT: { noise: 0.2, plan: true, trade: 1, lead: 0.5, awards: false, guard: false, tactics: 1, offers: true, finisher: true },
    // WARLORD tuned on summed dice (Dec 14): opens on Alloys and Crystals, races for Warp Lord, buys more Tactics, offers swaps.
    // 900 games vs 2 KNIGHT: wins 52%, finishes ahead of each KNIGHT 65%; at 4 seats 37% / 61%.
    WARLORD: { noise: 0.02, plan: true, trade: 1, lead: 1, awards: true, guard: true, tactics: 1, offers: true, tacVal: 2.5, lordK: 2, finisher: true, starve: true, laneDecay: 0.7,
      bias: { F: 0.7, A: 1.6, C: 1.6, P: 0.7 }, mainBias: { F: 0.9, A: 1.2, C: 1.2, P: 0.9 } }
  };
  function botRng(seed) { var s = seed >>> 0; return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function income(st, p) {
    var inc = { F: 0, A: 0, C: 0, P: 0 }, cells = st.board.cells;
    for (var c = 0; c < st.co.length; c++) {
      if (st.co[c] !== p) continue; var hx = st.board.corners[c].hexes;
      for (var i = 0; i < hx.length; i++) if (hx[i] !== st.bh && cells[hx[i]].res) inc[cells[hx[i]].res] += st.cl[c] * pips(cells[hx[i]].num);
    }
    return inc;
  }
  function resWeights(st, p, cfg) {
    var inc = income(st, p), w = { F: 1, A: 1, C: 1, P: 1 };
    if (!cfg.plan) return w;
    RES.forEach(function (k) { if (!inc[k]) w[k] += 0.6; else if (inc[k] < 5) w[k] += 0.25; });
    if (count(st, p, 1) > 0) { w.A += 0.15; w.C += 0.15; }
    if (cfg.mainBias) RES.forEach(function (k) { w[k] *= cfg.mainBias[k] || 1; });
    return w;
  }
  function spotValue(st, p, c, w, cfg) {
    var hx = st.board.corners[c].hexes, cells = st.board.cells, v = 0, kinds = {};
    for (var i = 0; i < hx.length; i++) {
      var cell = cells[hx[i]]; if (!cell.res) continue;
      v += w[cell.res] * (hx[i] === st.bh ? 0.3 : 1) * (cfg.plan || cfg.pipsSense ? pips(cell.num) / 3.6 : 1);
      if (!kinds[cell.res]) { kinds[cell.res] = 1; v += cfg.plan ? 0.15 : 0; }
    }
    var port = st.board.corners[c].port;
    if (port && cfg.plan) {   // PORTS1: a port no one has built on is still face down, so a bot values it blind
      if (!portOpen(st, c)) v += 0.3;
      else { var inc = income(st, p); v += port === '*' ? 0.35 : 0.2 + 0.04 * (inc[port] + (kinds[port] ? 4 : 0)); }
    }
    return v;
  }

  // shortest lane paths from p's network to every corner (lanes needed, first edge to build)
  function reach(st, p) {
    var nc = st.co.length, dist = [], first = [], q = [], c, i;
    for (c = 0; c < nc; c++) { dist.push(-1); first.push(-1); }
    for (c = 0; c < nc; c++) if (st.co[c] === p || (st.co[c] === -1 && cornerTouchesLane(st, c, p))) { dist[c] = 0; q.push(c); }
    // 0-1 BFS: own lanes cost 0, free edges cost 1
    var head = 0;
    while (head < q.length) {
      var u = q[head++]; if (st.co[u] !== -1 && st.co[u] !== p) continue;
      var es = st.board.corners[u].edges;
      for (i = 0; i < es.length; i++) {
        var e = es[i], ends = st.board.edges[e].c, v = ends[0] === u ? ends[1] : ends[0], o = st.eo[e];
        if (o !== -1 && o !== p) continue;
        var d = dist[u] + (o === p ? 0 : 1);
        if (dist[v] === -1 || d < dist[v]) {
          dist[v] = d; first[v] = (o === -1 && dist[u] === 0) ? e : first[u];
          if (o === p) q.splice(head, 0, v); else q.push(v);
        }
      }
    }
    return { dist: dist, first: first };
  }

  function need(h, cost) { var m = 0; for (var k in cost) m += Math.max(0, cost[k] - h[k]); return m; }
  // bank trades that cover what the cost lacks, paid from what the cost does not use
  function bankPlan(st, p, cost) {
    var h = { F: st.hands[p].F, A: st.hands[p].A, C: st.hands[p].C, P: st.hands[p].P }, mk = clone(st.market), out = [];
    for (var guard = 0; guard < 6; guard++) {
      var lack = null; RES.forEach(function (k) { if (!lack && h[k] < (cost[k] | 0)) lack = k; });
      if (!lack) return out;
      var best = null, bc = 99;
      RES.forEach(function (k) {
        if (k === lack) return; var spare = h[k] - (cost[k] | 0), price = Math.min(portRate(st, p, k), mk[lack]);
        if (spare >= price && price < bc) { bc = price; best = k; }
      });
      if (!best) return null;
      out.push({ t: 'bank', give: best, get: lack });
      h[best] -= bc; h[lack]++; mk[lack] = Math.min(PRICE_MAX, mk[lack] + 1); mk[best] = Math.max(PRICE_MIN, mk[best] - 1);
    }
    return null;
  }

  function leaderInfo(st, p) {
    var best = -1, bp = -1;
    for (var o = 0; o < st.n; o++) if (o !== p) { var v = points(st, o, false); if (v > bp) { bp = v; best = o; } }
    return { who: best, pts: bp };
  }

  // the build the bot is working toward, with its cost and the action that makes it
  function pickTarget(st, p, cfg, r, hand) {
    var w = resWeights(st, p, cfg), R = reach(st, p), list = [], c, h = hand || st.hands[p];
    var VP = 3, shB = cfg.shBonus || 0, decay = cfg.laneDecay === undefined ? 0.9 : cfg.laneDecay, missK = cfg.missK === undefined ? 0.8 : cfg.missK;
    if (count(st, p, 2) < LIMITS.stronghold) for (c = 0; c < st.co.length; c++) if (st.co[c] === p && st.cl[c] === 1)
      list.push({ k: 'stronghold', cost: COST.stronghold, val: VP + shB + spotValue(st, p, c, w, cfg) * 0.9, act: { t: 'build', k: 'stronghold', c: c } });
    var lanesLeft = LIMITS.lane - st.lanes[p], outLeft = LIMITS.outpost - count(st, p, 1);
    if (outLeft > 0) for (c = 0; c < st.co.length; c++) {
      if (R.dist[c] < 0 || !outpostSpot(st, c)) continue;
      var d = R.dist[c], sv = spotValue(st, p, c, w, cfg);
      if (d === 0) { if (canOutpost(st, p, c)) list.push({ k: 'outpost', cost: COST.outpost, val: VP + sv, act: { t: 'build', k: 'outpost', c: c } }); }
      else if (d <= 4 && d <= lanesLeft && R.first[c] >= 0)
        list.push({ k: 'lane', cost: COST.lane, val: (VP + sv) / (1 + d * decay), act: { t: 'build', k: 'lane', e: R.first[c] }, spot: c, d: d });
    }
    if (cfg.awards && lanesLeft > 0 && st.lord !== p && laneChain(st, p) >= (cfg.lordFrom === undefined ? 4 : cfg.lordFrom)) {
      var top = 0; for (var o = 0; o < st.n; o++) if (o !== p) top = Math.max(top, laneChain(st, o));
      var gap = Math.max(LORD_MIN, top + 1) - laneChain(st, p), ls = laneSpots(st, p);
      if (gap > 0 && gap <= (cfg.lordGap || 3) && ls.length) list.push({ k: 'lane', cost: COST.lane, val: (cfg.lordK || 1) * (2 * VP) / (1 + gap), act: { t: 'build', k: 'lane', e: ls[0] } });
    }
    if (st.deck.length) list.push({ k: 'tactic', cost: COST.tactic, val: cfg.tacVal !== undefined ? cfg.tacVal : (cfg.plan ? 1.5 : 2), act: { t: 'build', k: 'tactic' } });
    if (!list.length) return null;
    var best = null, bs = -1e9;
    for (var i = 0; i < list.length; i++) {
      var t = list[i], miss = need(h, t.cost);
      var sc = t.val / (1 + miss * missK) + (r() - 0.5) * cfg.noise * 2;
      if (sc > bs) { bs = sc; best = t; }
    }
    return best;
  }

  function spare(st, p, cost) { var h = st.hands[p], o = {}; RES.forEach(function (k) { o[k] = Math.max(0, h[k] - ((cost && cost[k]) | 0)); }); return o; }

  function dropFor(st, p, tgt) {
    var h = st.hands[p], over = sum(h) - holdLimit(st, p), drop = { F: 0, A: 0, C: 0, P: 0 };
    if (over <= 0) return null;
    var keep = tgt ? tgt.cost : {}, cur = { F: h.F, A: h.A, C: h.C, P: h.P };
    while (over > 0) {
      var pick = null, best = -1;
      RES.forEach(function (k) { var extra = cur[k] - ((keep[k] | 0)); if (cur[k] > 0 && extra > best) { best = extra; pick = k; } });
      cur[pick]--; drop[pick]++; over--;
    }
    return drop;
  }

  // on a 7: keep what goes toward the build closest to done, drop the rest from the biggest piles
  function discardFor(st, p) {
    var h = st.hands[p], n = st.disc && st.disc[p] ? st.disc[p] : 0, best = null, bs = -1;
    [COST.stronghold, COST.outpost, COST.tactic, COST.lane].forEach(function (c) {
      var need = 0, got = 0; RES.forEach(function (k) { need += c[k]; got += Math.min(h[k], c[k]); });
      var sc = got / need + need * 0.01; if (sc > bs) { bs = sc; best = c; }
    });
    var cur = { F: h.F, A: h.A, C: h.C, P: h.P }, drop = { F: 0, A: 0, C: 0, P: 0 };
    while (n > 0) {
      var pick = null, ex = -1e9;
      RES.forEach(function (k) { var e = cur[k] - (best[k] | 0); if (cur[k] > 0 && e > ex) { ex = e; pick = k; } });
      cur[pick]--; drop[pick]++; n--;
    }
    return drop;
  }

  function holeMove(st, p, cfg, r) {
    var best = null, bs = -1e9, cells = st.board.cells;
    var lead = leaderInfo(st, p);
    for (var h = 0; h < cells.length; h++) {
      if (h === st.bh) continue;
      var sc = 0, cs = st.board.hexCorners[h];
      if (cells[h].res) for (var i = 0; i < 6; i++) {
        var o = st.co[cs[i]]; if (o < 0) continue;
        var pw = cfg.plan ? pips(cells[h].num) / 3.6 : 1;
        if (o === p) sc -= 2.5 * st.cl[cs[i]] * pw;
        else sc += st.cl[cs[i]] * pw * (1 + (cfg.lead ? cfg.lead * (points(st, o, false) / 4 + (o === lead.who ? 0.5 : 0) + (cfg.plan && points(st, o, false) >= winAt(st) - 2 ? 2 : 0)) : 0));
      }
      var vs = victims(st, p, h); if (vs.length) sc += 0.3;
      sc += (r() - 0.5) * cfg.noise * 4;
      if (sc > bs) { bs = sc; best = h; }
    }
    var vs2 = victims(st, p, best), victim = -1;
    if (vs2.length) {
      if (cfg.noise > 0.5) victim = vs2[Math.floor(r() * vs2.length)];
      else { var vb = -1; vs2.forEach(function (o) { var v = sum(st.hands[o]) + (cfg.lead ? 2 * cfg.lead * points(st, o, false) : 0); if (v > vb) { vb = v; victim = o; } }); }
    }
    // why: who this hurts most
    var hurt = -1, hw = 0, cs2 = st.board.hexCorners[best];
    for (var j = 0; j < 6; j++) { var oo = st.co[cs2[j]]; if (oo >= 0 && oo !== p) { var ww = points(st, oo, false) * 10 + st.cl[cs2[j]]; if (ww > hw) { hw = ww; hurt = oo; } } }
    var why = hurt < 0 ? { k: 'hole' } : (cfg.lead && hurt === lead.who ? { k: 'block', o: hurt } : { k: 'earner', o: hurt });
    return { t: 'hole', cell: best, victim: victim, why: why };
  }

  function setupMove(st, p, cfg, r) {
    var spots = setupSpots(st), w = { F: 1, A: 1, C: 1, P: 1 };
    var mine = st.co.indexOf(p);
    if (mine >= 0 && cfg.plan) { // second Outpost: favour what the first one lacks
      st.board.corners[mine].hexes.forEach(function (h) { var k = st.board.cells[h].res; if (k) w[k] -= 0.3; });
      RES.forEach(function (k) { if (w[k] === 1) w[k] = 1.3; });
    }
    if (cfg.bias) RES.forEach(function (k) { w[k] *= cfg.bias[k] || 1; });
    var best = -1, bs = -1e9;
    spots.forEach(function (c) { var v = spotValue(st, p, c, w, cfg) + (r() - 0.5) * cfg.noise * 2; if (v > bs) { bs = v; best = c; } });
    // lane toward the best free spot two steps out
    var es = st.board.corners[best].edges.filter(function (e) { return st.eo[e] === -1; }), be = es[0], bv = -1e9;
    es.forEach(function (e) {
      var ends = st.board.edges[e].c, v = ends[0] === best ? ends[1] : ends[0], val = 0;
      st.board.corners[v].adj.forEach(function (x) { if (x !== best && outpostSpot(st, x)) val = Math.max(val, spotValue(st, p, x, w, cfg)); });
      val += (r() - 0.5) * cfg.noise;
      if (val > bv) { bv = val; be = e; }
    });
    return { t: 'place', c: best, e: be };
  }

  function tacticMove(st, p, cfg, r, tgt) {
    if (st.tacUsed || r() > cfg.tactics) return null;
    var tac = st.tac[p], lead = leaderInfo(st, p);
    if (tac.indexOf('GS') >= 0) {
      var hurt = false, hs = st.board.hexCorners[st.bh];
      if (st.board.cells[st.bh].res) for (var i = 0; i < 6; i++) if (st.co[hs[i]] === p) hurt = true;
      var fleet = cfg.awards && st.fleet !== p && st.gs[p] + 1 >= FLEET_MIN;
      var block = cfg.lead && lead.pts >= winAt(st) - 3;
      if (hurt || fleet || block || !cfg.plan) return { t: 'tactic', card: 'GS' };
    }
    if (st.phase !== 'main') return null;
    if (tac.indexOf('SD') >= 0 && tgt) {
      var h = st.hands[p], take = { F: 0, A: 0, C: 0, P: 0 }, n = 0;
      RES.forEach(function (k) { var m = Math.max(0, (tgt.cost[k] | 0) - h[k]); while (m-- > 0 && n < 2) { take[k]++; n++; } });
      if (n > 0 || sum(h) < 3) { while (n < 2) { var lo = 'F'; RES.forEach(function (k) { if (h[k] + take[k] < h[lo] + take[lo]) lo = k; }); take[lo]++; n++; } return { t: 'tactic', card: 'SD', take: take }; }
    }
    if (tac.indexOf('HJ') >= 0 && st.lanes[p] < LIMITS.lane) {
      var R = reach(st, p), want = null, bv = -1, w = resWeights(st, p, cfg);
      for (var c = 0; c < st.co.length; c++) if (R.dist[c] >= 1 && R.dist[c] <= 2 && outpostSpot(st, c) && R.first[c] >= 0) { var v = spotValue(st, p, c, w, cfg); if (v > bv) { bv = v; want = c; } }
      if (want !== null) {
        var e1 = R.first[want], t2 = copyState(st); t2.eo[e1] = p; t2.lanes[p]++;
        var lanes = [e1];
        if (LIMITS.lane - st.lanes[p] >= 2) {
          var R2 = reach(t2, p), e2 = R2.dist[want] >= 1 ? R2.first[want] : -1;
          if (e2 < 0) { var ls = laneSpots(t2, p); e2 = ls.length ? ls[0] : -1; }
          if (e2 >= 0) lanes.push(e2);
        }
        return { t: 'tactic', card: 'HJ', lanes: lanes };
      }
    }
    return null;
  }

  // offer a player one spare card for one the target lacks, where their own plan says they would take it
  function offerMove(st, p, cfg, tgt) {
    var h = st.hands[p], open = 0, asked = {};
    st.offers.forEach(function (x) { if (x.from === p) { open++; asked[x.to] = 1; } });
    if (open >= OFFERS_MAX) return null;
    var sp = spare(st, p, tgt.cost), lacks = RES.filter(function (k) { return (tgt.cost[k] | 0) > h[k]; });
    if (!lacks.length) return null;
    var best = null, bv = 0;
    for (var o = 0; o < st.n; o++) {
      if (o === p || asked[o] || nearWin(st, o, { guard: true })) continue;
      if (cfg.guard && points(st, o, false) >= points(st, p, true) + 2) continue;   // no deals with a clear leader
      var ho = known(st, p, o), to = pickTarget(st, o, TIERS.KNIGHT, botRng(1), ho);   // their hand as the table knows it
      if (!to) continue;
      lacks.forEach(function (k) {
        if (ho[k] < 1 || (to.cost[k] | 0) >= ho[k]) return; // they keep what their own build needs
        RES.forEach(function (g) {
          if (g === k || sp[g] < 1) return;
          var hh = clone(ho); hh[k]--; hh[g]++;
          if (need(hh, to.cost) >= need(ho, to.cost)) return;
          if (tradeRisk(st, p, o, bagOf(g), bagOf(k), cfg)) return;               // it would help them too much
          var v = 1 + sp[g] * 0.1 - points(st, o, false) * 0.05;
          if (v > bv) { bv = v; best = { t: 'offer', to: o, give: bagOf(g), get: bagOf(k), why: { k: 'for', b: kindOf(tgt) } }; }
        });
      });
    }
    return best;
  }
  function bagOf(k) { var b = { F: 0, A: 0, C: 0, P: 0 }; b[k] = 1; return b; }

  function nearWin(st, o, cfg) { return cfg.guard && points(st, o, false) >= winAt(st) - 2; }
  // the most points player o could add with one build from this hand (Stronghold over an Outpost nets 1;
  // a lane that takes Warp Lord is 2)
  function bestGain(st, o, hand) {
    var g = 0;
    if (couldPay(hand, COST.stronghold) && count(st, o, 2) < LIMITS.stronghold && strongholdSpots(st, o).length) g = 1;
    if (couldPay(hand, COST.outpost) && count(st, o, 1) < LIMITS.outpost && outpostSpots(st, o).length) g = 1;
    if (couldPay(hand, COST.lane) && awardLane(st, o) !== null) g = 2;
    return g;
  }
  // Bounded opponent look-ahead. Branch only on public board geometry and inferred cards.
  function twoBuildGain(st, o, hand) {
    var best = bestGain(st, o, hand), twoPrev = { lord: st.lord, chains: chainCounts(st) };
    function play(k, i) {
      if (!couldPay(hand, COST[k])) return;
      var h = clone(hand), next = Object.assign({}, st), gain = 1;
      RES.forEach(function (x) { var n = COST[k][x] | 0, f = Math.min(h[x], n); h[x] -= f; h.u -= n - f; });
      if (k === 'lane') {
        next.eo = st.eo.slice(); next.eo[i] = o;
        next.lanes = st.lanes.slice(); next.lanes[o]++; settleLord(twoPrev, next);
        gain = next.lord === o && st.lord !== o ? 2 : 0;
      } else {
        next.co = st.co.slice(); next.cl = st.cl.slice(); next.co[i] = o; next.cl[i] = k === 'outpost' ? 1 : 2;
      }
      best = Math.max(best, gain + bestGain(next, o, h));
    }
    if (couldPay(hand, COST.stronghold) && count(st, o, 2) < LIMITS.stronghold) {
      var ss = strongholdSpots(st, o); if (ss.length) play('stronghold', ss[0]);
    }
    if (couldPay(hand, COST.outpost) && count(st, o, 1) < LIMITS.outpost) outpostSpots(st, o).forEach(function (i) { play('outpost', i); });
    if (couldPay(hand, COST.lane) && st.lanes[o] < LIMITS.lane) laneSpots(st, o).forEach(function (i) { play('lane', i); });
    return best;
  }
  // Can a single public Bank conversion enable a legal winning build?
  // Charge the combined cost once so unknown cards cannot fund both actions.
  function bankWin(st, o, h, toWin) {
    if (toWin <= 0 || toWin > 2) return false;
    var costs = [], top = 0, rate = {};
    if (toWin === 1) {
      if (count(st, o, 2) < LIMITS.stronghold && strongholdSpots(st, o).length) costs.push(COST.stronghold);
      if (count(st, o, 1) < LIMITS.outpost && outpostSpots(st, o).length) costs.push(COST.outpost);
    }
    if (awardLane(st, o) !== null) costs.push(COST.lane);
    if (!costs.length) return false;
    for (var j = 0; j < RES.length; j++) rate[RES[j]] = portRate(st, o, RES[j]); // only the opponent's built, publicly open docks
    return costs.some(function (cost) {
      return RES.some(function (get) {
        if (!(cost[get] > 0)) return false;
        return RES.some(function (give) {
          if (give === get) return false;
          var price = Math.min(rate[give], st.market[get]);
          if (sum(h) + (h.u | 0) < sum(cost) + price - 1) return false;
          var combined = clone(cost); combined[get]--; combined[give] = (combined[give] | 0) + price;
          return couldPay(h, combined);
        });
      });
    });
  }
  // Can two public Bank conversions enable a legal winning build?
  // Charge the combined cost once, repricing the market after the first
  // conversion exactly as bankPlan does, so unknown cards cannot fund both.
  function bankWin2(st, o, h, toWin) {
    if (toWin <= 0 || toWin > 2) return false;
    var costs = [], top = 0, rate = {};
    if (toWin === 1) {
      if (count(st, o, 2) < LIMITS.stronghold && strongholdSpots(st, o).length) costs.push(COST.stronghold);
      if (count(st, o, 1) < LIMITS.outpost && outpostSpots(st, o).length) costs.push(COST.outpost);
    }
    if (awardLane(st, o) !== null) costs.push(COST.lane);
    if (!costs.length) return false;
    for (var j = 0; j < RES.length; j++) rate[RES[j]] = portRate(st, o, RES[j]); // only the opponent's built, publicly open docks
    return costs.some(function (cost) {
      var miss = 0;
      RES.forEach(function (k) { miss += Math.max(0, (cost[k] | 0) - (h[k] | 0)); });
      if (miss - (h.u | 0) > 2) return false;   // two conversions add at most two missing units
      var kinds = [];
      RES.forEach(function (k) { if ((cost[k] | 0) > 0) kinds.push(k); });
      for (var a = 0; a < kinds.length; a++) for (var b = 0; b < kinds.length; b++) {
        var get1 = kinds[a], get2 = kinds[b];
        if ((cost[get2] | 0) - (get2 === get1 ? 1 : 0) < 1) continue;   // the second unit must still be needed (a single missing unit is bankWin's case)
        for (var g1 = 0; g1 < RES.length; g1++) for (var g2 = 0; g2 < RES.length; g2++) {
          var give1 = RES[g1], give2 = RES[g2];
          if (give1 === get1 || give2 === get2) continue;
          var price1 = Math.min(rate[give1], st.market[get1]);
          var up = Math.min(PRICE_MAX, st.market[get1] + 1), dn = Math.max(PRICE_MIN, st.market[give1] - 1);
          var mk2 = get2 === get1 ? up : (get2 === give1 ? dn : st.market[get2]);
          var price2 = Math.min(rate[give2], mk2);
          if (sum(h) + (h.u | 0) < sum(cost) + price1 + price2 - 2) continue;
          var combined = { F: cost.F | 0, A: cost.A | 0, C: cost.C | 0, P: cost.P | 0 };
          combined[get1]--; combined[get2]--;
          combined[give1] += price1;
          combined[give2] += price2;
          if (couldPay(h, combined)) return true;
        }
      }
      return false;
    });
  }
  // what o gets from a trade where o receives gain and pays cost: '' (nothing new), 'build', 'award' or 'win'
  // judged by p from what the table knows of o's hand; unknown cards count as whatever o is missing
  function threat(st, p, o, gain, cost, escrow) {
    var h = st.seen && st.seen[o] ? known(st, p, o) : { F: 0, A: 0, C: 0, P: 0, u: sum(st.hands[o]) }, hh = { F: h.F, A: h.A, C: h.C, P: h.P, u: h.u };
    if (cost) RES.forEach(function (x) { var c = (cost[x] | 0), f = Math.min(hh[x], c); hh[x] -= f; hh.u -= c - f; });
    if (hh.u < 0) return '';
    add(hh, gain);
    var pts = points(st, o, false), toWin = winAt(st) - pts;
    // Escrow is already outside the public hand; the alternative is recovering it, not paying again.
    if (escrow) add(h, escrow);
    if (toWin <= 4 && twoBuildGain(st, o, hh) >= toWin) return 'win';
    if (toWin <= 2 && bankWin(st, o, hh, toWin) && bestGain(st, o, h) < toWin && !bankWin(st, o, h, toWin)) return 'win';
    if (toWin <= 2 && bankWin2(st, o, hh, toWin) && bestGain(st, o, h) < toWin && !bankWin2(st, o, h, toWin)) return 'win';
    var g0 = bestGain(st, o, h), g1 = bestGain(st, o, hh);
    if (g1 <= g0) return '';
    if (points(st, o, false) + g1 >= winAt(st)) return 'win';
    return g1 >= 2 ? 'award' : 'build';
  }
  // may p trade with o, p handing over give and taking get? Judged from o's side: what it lets o do
  function tradeRisk(st, p, o, give, get, cfg, escrow) {
    var th = threat(st, p, o, give, get, escrow);
    if (th === 'win') return { k: 'win', o: o };                                   // every level: never hand over a win
    if (!cfg.plan) return null;
    if (th === 'award') return { k: 'award', o: o };
    if (nearWin(st, o, { guard: true }) && (cfg.guard || th)) return { k: 'near', o: o };
    if (cfg.guard && th) {
      var me = points(st, p, true), them = points(st, o, false);
      if (them >= me + 2) return { k: 'lead', o: o };
    }
    return null;
  }
  function kindOf(tgt) { return tgt ? tgt.k : ''; }
  // fill an order that gives what the target build lacks (or 2-for-1 of a card it is short on), paid from cards the build does not use;
  // never fill for a player close to winning or when it would hand them a win or an award
  function fillMove(st, p, cfg, tgt) {
    var h = st.hands[p], sp = spare(st, p, tgt.cost), best = null, bv = 0;
    for (var i = 0; i < st.posts.length; i++) {
      var x = st.posts[i]; if (x.p === p || nearWin(st, x.p, { guard: true })) continue;
      if (sp[x.get.k] < x.get.n || x.get.n > x.give.n + 1) continue;
      var gb0 = { F: 0, A: 0, C: 0, P: 0 }; gb0[x.get.k] = x.get.n;
      var es = bagOf(x.give.k); es[x.give.k] = x.give.n;
      if (tradeRisk(st, p, x.p, gb0, null, cfg, es)) continue;                    // filling it would help them too much
      var th = threat(st, p, x.p, gb0, null, es); if (th === 'win' || th === 'award') continue;   // every level: no win or award handed over
      if (cfg.guard && points(st, x.p, false) >= points(st, p, true) + 2) continue;             // WARLORD: no fills for a clear leader
      var hh = clone(h); hh[x.get.k] -= x.get.n; hh[x.give.k] += x.give.n;
      var helps = need(hh, tgt.cost) < need(h, tgt.cost);
      // or a plain good deal: more cards back than paid, of a kind it is short on, without going over the hold limit
      var deal = !helps && x.give.n > x.get.n && h[x.give.k] <= 1 && sum(hh) <= holdLimit(st, p);
      if (!helps && !deal) continue;
      var v = (helps ? 2 : 0) + x.give.n - x.get.n * 0.5 + sp[x.get.k] * 0.05;
      if (!best || v > bv) { best = x; bv = v; }
    }
    return best ? { t: 'fill', id: best.id, lots: 1, why: { k: 'for', b: kindOf(tgt) } } : null;
  }
  // a build that wins the game now, or after at most 2 bank trades
  function winMove(st, p) {
    var need0 = winAt(st) - points(st, p, true), h = st.hands[p], opts = [], c;
    if (need0 > 2) return null;
    if (need0 <= 2) {
      var winLane = awardLane(st, p);
      if (winLane !== null) opts.push({ cost: COST.lane, act: { t: 'build', k: 'lane', e: winLane } });
    }
    if (need0 <= 1) {
      var ss = strongholdSpots(st, p); if (ss.length && count(st, p, 2) < LIMITS.stronghold) opts.push({ cost: COST.stronghold, act: { t: 'build', k: 'stronghold', c: ss[0] } });
      var os = outpostSpots(st, p); if (os.length && count(st, p, 1) < LIMITS.outpost) opts.push({ cost: COST.outpost, act: { t: 'build', k: 'outpost', c: os[0] } });
    }
    for (c = 0; c < opts.length; c++) if (has(h, opts[c].cost)) { opts[c].act.why = { k: 'winning' }; return opts[c].act; }
    for (c = 0; c < opts.length; c++) { var bp = bankPlan(st, p, opts[c].cost); if (bp && bp.length && bp.length <= 2) { bp[0].why = { k: 'winning' }; return bp[0]; } }
    return null;
  }

  function mainMove(st, p, cfg, r) {
    var h = st.hands[p], i;
    // answer direct offers made to this seat
    for (i = 0; i < st.offers.length; i++) {
      var of = st.offers[i]; if (of.to !== p) continue;
      var tg0 = pickTarget(st, p, cfg, botRng(1)), why = null;
      if (!has(h, of.get)) why = { k: 'short' };
      if (!why) why = tradeRisk(st, p, of.from, of.get, null, cfg, of.give);
      if (!why) {
        var hh = clone(h); sub(hh, of.get); add(hh, of.give);
        if (tg0 && ((need(hh, tg0.cost) < need(h, tg0.cost) && sum(of.give) >= sum(of.get) - (cfg.plan ? 1 : 0)) || (cfg.plan && need(hh, tg0.cost) === need(h, tg0.cost) && sum(of.give) > sum(of.get) && sum(hh) <= holdLimit(st, p)))) return { t: 'accept', id: of.id, why: { k: 'for', b: kindOf(tg0) } };
        why = { k: 'need' };
      }
      return { t: 'decline', id: of.id, why: why };
    }
    if (cfg.finisher) { var wm = winMove(st, p); if (wm) return wm; }
    var tgt = pickTarget(st, p, cfg, r);
    var tm = tacticMove(st, p, cfg, r, tgt); if (tm) return tm;
    if (tgt && has(h, tgt.cost)) return tgt.act;
    if (!cfg.plan) { // SQUIRE: build anything it can afford
      var opts = [];
      var ss = strongholdSpots(st, p); if (ss.length && has(h, COST.stronghold) && count(st, p, 2) < LIMITS.stronghold) opts.push({ t: 'build', k: 'stronghold', c: ss[0] });
      var os = outpostSpots(st, p); if (os.length && has(h, COST.outpost) && count(st, p, 1) < LIMITS.outpost) opts.push({ t: 'build', k: 'outpost', c: os[Math.floor(r() * os.length)] });
      var ls = laneSpots(st, p); if (ls.length && has(h, COST.lane) && st.lanes[p] < LIMITS.lane && r() < 0.5) opts.push({ t: 'build', k: 'lane', e: ls[Math.floor(r() * ls.length)] });
      if (opts.length) return opts[0];
    }
    // fill an Exchange order before offering or using The Bank: a posted order is the cheapest trade on the table
    if (tgt && !cfg.bankOnly) { var fm = fillMove(st, p, cfg, tgt); if (fm) return fm; }
    if (tgt && cfg.offers) { var om = offerMove(st, p, cfg, tgt); if (om) return om; }
    if (tgt && r() < cfg.trade) {
      var bp = bankPlan(st, p, tgt.cost), forT = { k: 'for', b: kindOf(tgt) };
      if (bp && bp.length && bp.length <= (cfg.bankOnly ? 1 : 2)) { bp[0].why = forT; return bp[0]; }
      if (cfg.bankOnly) return { t: 'end', drop: dropFor(st, p, tgt) || undefined };
      var sp = spare(st, p, tgt.cost);
      // post spare for what is missing, one post at a time
      var mine = 0; st.posts.forEach(function (x) { if (x.p === p) mine++; });
      // post an order only when The Bank cannot finish the build cheaply and nobody near a win could fill it
      var danger = false; for (var o2 = 0; o2 < st.n; o2++) if (o2 !== p && points(st, o2, false) >= winAt(st) - 2) danger = true;
      if (!mine && heldOnBoard(st, p) === 0 && !danger && !(bp && bp.length === 1)) {
        var lack = null; RES.forEach(function (k) { if (!lack && (tgt.cost[k] | 0) > h[k]) lack = k; });
        var give = null, gb = 0; RES.forEach(function (k) { if (k !== lack && sp[k] > gb) { gb = sp[k]; give = k; } });
        if (lack && give && gb >= 2) {
          var gn = gb >= 3 ? 2 : 1, after = clone(h); after[give] -= gn; after[lack]++;
          if (need(after, tgt.cost) === 0) {
            var pa2 = { t: 'post', give: { k: give, n: gn }, get: { k: lack, n: 1 }, lots: 1, why: forT };   // only an order that finishes the build
            if (!crossRisk(st, p, cfg, pa2)) return pa2;   // AUTOMATCH1: never post into a guarded cross
          }
        }
      }
      if (bp && bp.length && bp.length <= 3) { bp[0].why = forT; return bp[0]; }
    }
    // over the hold limit: try to turn the surplus into something before dropping it
    if (sum(h) > holdLimit(st, p) && cfg.plan) {
      var anyTgt = [COST.tactic, COST.stronghold, COST.outpost, COST.lane];
      for (i = 0; i < anyTgt.length; i++) { var b2 = bankPlan(st, p, anyTgt[i]); if (b2 && b2.length === 1) { b2[0].why = { k: 'over' }; return b2[0]; } }
    }
    return { t: 'end', drop: dropFor(st, p, tgt) || undefined };
  }

  function botMove(st, opts) {
    opts = opts || {};
    var cfg = TIERS[opts.tier] || TIERS.KNIGHT, p = st.turn;
    var r = botRng(((opts.seed >>> 0) ^ Math.imul(st.ply + 1, 2654435761)) >>> 0);
    if (st.phase === 'over') return null;
    if (st.phase === 'setup') return setupMove(st, p, cfg, r);
    if (st.phase === 'discard') {
      var due = discardDue(st), q = (opts.p !== undefined && due.indexOf(opts.p) >= 0) ? opts.p : due[0];
      return q === undefined ? null : { t: 'discard', p: q, drop: discardFor(st, q) };
    }
    if (st.phase === 'blackhole') return holeMove(st, p, cfg, r);
    if (st.phase === 'roll') { var tm = tacticMove(st, p, cfg, r, null); return tm || { t: 'roll' }; }
    var a = mainMove(st, p, cfg, r);
    if (a.t !== 'end' && !isLegal(st, a)) return { t: 'end', drop: dropFor(st, p, null) || undefined };
    if (a.t === 'end' && !a.drop) delete a.drop;
    return a;
  }

  return {
    RULES: RULES, sevenRule: sevenRule, LEDGER: LEDGER, ledgerV: ledgerV, XCHG: XCHG, xchgV: xchgV, discardDue: discardDue, discardFor: discardFor, DISCARD_AT: DISCARD_AT, TIERS: TIERS, TOKENS: TOKENS, pips: pips, botMove: botMove, income: income, reach: reach, RES: RES, NAMES: NAMES, COST: COST, LIMITS: LIMITS, DECK: DECK, WIN: WIN, WIN4: WIN4, winAt: winAt,
    create: create, apply: apply, check: check, isLegal: isLegal, replay: replay, status: status, view: view, hash: hash,
    points: points, holdLimit: holdLimit, bankCost: bankCost, portRate: portRate, portOpen: portOpen, victims: victims,
    laneSpots: laneSpots, outpostSpots: outpostSpots, setupSpots: setupSpots, strongholdSpots: strongholdSpots,
    canLane: canLane, canOutpost: canOutpost, sum: sum, has: has, count: count, heldOnBoard: heldOnBoard, laneChain: laneChain, chainCounts: chainCounts,
    turn: function (st) { return st.turn; }
  };
});
