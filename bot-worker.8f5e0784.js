/*! BOTOFFMAIN1 bot worker for warbetweenworlds.com: the engine script and the bot brain below are byte-for-byte copies of the ones in index.html (BOTOFFMAIN1 build script); this worker serves the page only when the copies in the page hash to BOTOFF_FP, so a stale copy is never used. */
"use strict";
(function (root, factory) {
var api = factory();
if (typeof module !== "undefined" && module.exports) {
module.exports = api;
}
if (root) {
root.LOB_ENGINE = api;
}
})(typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : null), function () {
var NEUTRAL_ID = "neutral";
var NEUTRAL_UNITS = 2;
var SETUP_UNITS = 3;
var WILD = "W";
var RULES_REV = 13;
var TRUCE_REV = 4;
var TRUCE_MAX_ROUNDS = 50;
var TRUCE_EVENTS = { truceOffer: 1, truceAccept: 1, truceDecline: 1, truceEndAgree: 1, truceEnd: 1, oathbreak: 1 };
var ROSES_ELIM_REV = 11; /* FIX100_ROSESELIM: a Roses player with no land is out, rev >= 11 wars only */
var INVENTION_CAPITAL_REV = 13; /* FIX178_INVCAP: Invention capital rule (Tom 2026-12-12: capital falls, you're out), rev >= 13 wars on an Invention map only */
var INVENTION_ASSIMILATION = 0.6; /* FIX178_INVCAP: the captured Invention payload's capital_assimilation 60 (invention-extracted.md) */
var CC_PARITY_REV = 9; /* FIX100_CCPARITY: WarGear Colossal Crusade rules, rev >= 9 wars carrying ccParity on the Crusade chart only */
var TEAM_PLAY_REV = 12; /* TEAMMODES (Tom 2026-12-07): teammate placement + friendly fire with warning, rev >= 12 teamplay wars only */
var ROSES_PARITY_REV = 8; /* FIX99_ROSESPARITY: WarGear War Of The Roses rules, rev >= 8 wars on a Roses map only */
var FORTIFY_BACK_REV = 3; /* FIX99_FORTIFYBACK: from rev 3, FORTIFY -> ATTACK until the turn's first fortify move */
function truceKindFor(settings) {
var t = settings && !settings.teamplay && settings.treaties;
return t === "handshake" ? "soft" : t === "formal" ? "strict" : null;
}
function trucesOn(state) {
return !!(state && state.settings && truceKindFor(state.settings) && rulesRev(state) >= TRUCE_REV && state.players.length > 2);
}
function aliveCount(state) {
var n = 0;
for (var i = 0; i < state.players.length; i++) if (state.players[i].alive) n++;
return n;
}
function truceById(state, id) {
var ts = state.truces || [];
for (var i = 0; i < ts.length; i++) if (ts[i].id === id) return ts[i];
return null;
}
function truceParty(t, pid) { return t.a === pid || t.b === pid; }
function truceBetween(state, x, y) {
var ts = state.truces || [];
for (var i = 0; i < ts.length; i++) {
if ((ts[i].a === x && ts[i].b === y) || (ts[i].a === y && ts[i].b === x)) return ts[i];
}
return null;
}
function truceActive(state, x, y) {
if (state.settings && state.settings.teamplay) return null;
var t = truceBetween(state, x, y);
return t && t.on ? t : null;
}
function copyTruce(t) {
var c = { id: t.id, a: t.a, b: t.b, kind: t.kind, rounds: t.rounds, left: t.left, on: t.on,
scope: t.scope ? { a: t.scope.a, b: t.scope.b } : null,
endAgree: { a: !!(t.endAgree && t.endAgree.a), b: !!(t.endAgree && t.endAgree.b) } };
if (t.turns) { c.turns = { a: t.turns.a, b: t.turns.b }; c.sk = t.sk === undefined ? null : t.sk; } /* TRUCETURNS */
return c;
}
function contName(map, id) {
var cs = (map && map.continents) || [];
for (var i = 0; i < cs.length; i++) if (cs[i].id === id) return cs[i].name || cs[i].id;
return null;
}
function contIdsOf(map, terrId) {
var out = [];
var cs = (map && map.continents) || [];
for (var i = 0; i < cs.length; i++) if ((cs[i].territories || []).indexOf(terrId) >= 0) out.push(cs[i].id);
return out;
}
function truceCovers(state, t, fromId, toId) {
if (!t || !t.scope) return true;
var fc = contIdsOf(state.map, fromId), tc = contIdsOf(state.map, toId);
return (fc.indexOf(t.scope.a) >= 0 && tc.indexOf(t.scope.b) >= 0) ||
(fc.indexOf(t.scope.b) >= 0 && tc.indexOf(t.scope.a) >= 0);
}
function truceBorderName(state, t) {
return contName(state.map, t.scope.a) + " ↔ " + contName(state.map, t.scope.b);
}
function truceCheck(state, action) {
if (gameOver(state)) return fail("game is over");
if (!trucesOn(state)) return fail("truces are off in this war");
var me = playerById(state, action.player);
if (!me || !me.alive) return fail("no such general");
if (aliveCount(state) <= 2) return fail("truces are off in this war");
var t;
switch (action.type) {
case "truceOffer": {
var to = typeof action.to === "string" ? playerById(state, action.to) : null;
if (!to || to.id === me.id || !to.alive) return fail("no such general");
var kind = truceKindFor(state.settings);
if (action.kind !== undefined && action.kind !== kind) return fail("this war allows only " + kind + " truces");
if (!Number.isInteger(action.rounds) || action.rounds < 1 || action.rounds > TRUCE_MAX_ROUNDS) {
return fail("rounds must be 1 to " + TRUCE_MAX_ROUNDS);
}
if (action.scope !== undefined && action.scope !== null) {
var sc = action.scope;
if (typeof sc !== "object" || typeof sc.a !== "string" || typeof sc.b !== "string" || sc.a === sc.b ||
!contName(state.map, sc.a) || !contName(state.map, sc.b)) return fail("no such border for a truce");
}
if (truceBetween(state, me.id, to.id)) return fail("a truce or offer already stands with this general");
return OK;
}
case "truceAccept":
t = truceById(state, action.id);
if (!t || t.on || t.b !== me.id) return fail("no such truce offer");
return OK;
case "truceDecline":
t = truceById(state, action.id);
if (!t || t.on || !truceParty(t, me.id)) return fail("no such truce offer");
return OK;
case "truceEndAgree":
t = truceById(state, action.id);
if (!t || !t.on || t.kind !== "strict" || !truceParty(t, me.id)) return fail("no such strict truce");
if (t.endAgree[t.a === me.id ? "a" : "b"]) return fail("already agreed to end this truce");
return OK;
}
return fail("unknown action type: " + action.type);
}
function isTruceAction(action) {
return !!action && (action.type === "truceOffer" || action.type === "truceAccept" ||
action.type === "truceDecline" || action.type === "truceEndAgree");
}
function applyTruce(state, action) {
var chk = truceCheck(state, action);
if (!chk.ok) return { state: state, events: [{ type: "error", reason: chk.reason, action: action.type }] };
var ns = cloneState(state);
if (!ns.truces) ns.truces = [];
var events = [], t, i;
var me = action.player;
if (action.type === "truceOffer") {
t = { id: "T" + ns.log.length, a: me, b: action.to, kind: truceKindFor(ns.settings), rounds: action.rounds,
left: null, on: false, endAgree: { a: false, b: false },
scope: action.scope ? { a: action.scope.a, b: action.scope.b } : null };
ns.truces.push(t);
events.push({ type: "truceOffer", id: t.id, player: me, partner: t.b, kind: t.kind, rounds: t.rounds, scope: t.scope ? { a: t.scope.a, b: t.scope.b } : null });
} else if (action.type === "truceAccept") {
t = truceById(ns, action.id);
t.on = true; t.left = t.rounds;
if (ns.settings.truceTurns === true) { var tcp = ns.players[ns.turnIdx]; t.turns = { a: t.rounds, b: t.rounds }; t.sk = tcp && truceParty(t, tcp.id) ? tcp.id : null; } /* TRUCETURNS */
events.push({ type: "truceAccept", id: t.id, player: me, partner: t.a, kind: t.kind, rounds: t.rounds, scope: t.scope ? { a: t.scope.a, b: t.scope.b } : null });
} else if (action.type === "truceDecline") {
t = truceById(ns, action.id);
for (i = 0; i < ns.truces.length; i++) if (ns.truces[i].id === t.id) ns.truces.splice(i, 1);
events.push({ type: "truceDecline", id: t.id, player: me, partner: t.a === me ? t.b : t.a });
} else {
t = truceById(ns, action.id);
t.endAgree[t.a === me ? "a" : "b"] = true;
events.push({ type: "truceEndAgree", id: t.id, player: me, partner: t.a === me ? t.b : t.a });
if (t.endAgree.a && t.endAgree.b) {
for (i = 0; i < ns.truces.length; i++) if (ns.truces[i].id === t.id) ns.truces.splice(i, 1);
events.push({ type: "truceEnd", id: t.id, player: t.a, partner: t.b, reason: "agreed" });
}
}
ns.log = ns.log.concat(events);
return { state: ns, events: events };
}
function truceTurnTick(ns, pid, events) { /* TRUCETURNS: a truce covers each general's next N turns from acceptance (Tom 2026-12-13); the turn in progress at acceptance does not count; a fallen general's side counts as spent */
var keep = [];
for (var i = 0; i < ns.truces.length; i++) {
var t = ns.truces[i];
if (t.on && t.turns) {
if (truceParty(t, pid)) { if (t.sk === pid) t.sk = null; else t.turns[t.a === pid ? "a" : "b"] -= 1; }
var pa = playerById(ns, t.a), pb = playerById(ns, t.b);
var ra = pa && pa.alive ? t.turns.a : 0, rb = pb && pb.alive ? t.turns.b : 0;
if (ra <= 0 && rb <= 0) { events.push({ type: "truceEnd", id: t.id, player: t.a, partner: t.b, reason: "expired" }); continue; }
t.left = Math.max(ra, rb);
}
keep.push(t);
}
ns.truces = keep;
}
function truceRoundTick(ns, events) {
if (ns.settings.truceTurns === true) return; /* TRUCETURNS */
var keep = [];
for (var i = 0; i < ns.truces.length; i++) {
var t = ns.truces[i];
if (t.on) {
t.left -= 1;
if (t.left <= 0) { events.push({ type: "truceEnd", id: t.id, player: t.a, partner: t.b, reason: "expired" }); continue; }
}
keep.push(t);
}
ns.truces = keep;
}
function trucesLastTwo(st) {
if (st && st.truces && st.truces.length && aliveCount(st) <= 2) st.truces = [];
}
function rulesRev(state) {
var r = state && state.settings && state.settings.rulesRev;
return (typeof r === "number" && isFinite(r)) ? r : 1;
}
function replaySettings(settings) {
var out = {};
var k;
if (settings) for (k in settings) out[k] = settings[k];
if (typeof out.rulesRev !== "number") out.rulesRev = 1;
return out;
}
var DEFAULT_SETTINGS = {
incomeDivisor: 3,
incomeMin: 5,
cardValues: [5],
handLimit: 5,
elimBonus: 10,
cardCapture: true,
reserveCapture: true,
fortifyCount: 3,
fortifyType: "bordered",
backToAttack: true,
seatBonus: 3,
fog: "medium",
deckSuits: 3,
deckPerSuit: 14,
wilds: 2,
maxReserves: 15
};
function rngStep(s) {
s = (s + 0x6D2B79F5) >>> 0;
var t = s;
t = Math.imul(t ^ (t >>> 15), t | 1);
t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
return [s, ((t ^ (t >>> 14)) >>> 0) / 4294967296];
}
function makeRng(seedState) {
return {
s: seedState >>> 0,
next: function () {
var r = rngStep(this.s);
this.s = r[0];
return r[1];
},
int: function (n) { return Math.floor(this.next() * n); },
shuffle: function (arr) {
for (var i = arr.length - 1; i > 0; i--) {
var j = this.int(i + 1);
var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
}
return arr;
}
};
}
var adjCache = (typeof WeakMap !== "undefined") ? new WeakMap() : null;
function adjacency(map) {
if (adjCache && adjCache.has(map)) return adjCache.get(map);
var adj = {};
var i, j, t, b;
for (i = 0; i < map.territories.length; i++) {
t = map.territories[i];
adj[t.id] = {};
var borders = t.borders || [];
for (j = 0; j < borders.length; j++) adj[t.id][borders[j]] = true;
}
for (i = 0; i < map.territories.length; i++) {
t = map.territories[i];
var bs = t.borders || [];
for (j = 0; j < bs.length; j++) {
if (adj[bs[j]]) adj[bs[j]][t.id] = true;
}
}
var extra = (map.attackBorders || []).concat(map.oneWayBorders || []);
for (i = 0; i < extra.length; i++) {
var e = extra[i];
if (adj[e[0]] && adj[e[1]]) { adj[e[0]][e[1]] = true; adj[e[1]][e[0]] = true; }
}
if (adjCache) adjCache.set(map, adj);
return adj;
}
function areAdjacent(map, a, b) {
var adj = adjacency(map);
return !!(adj[a] && adj[a][b]);
}
var defCache = (typeof WeakMap !== "undefined") ? new WeakMap() : null;
function terrDefs(map) {
if (defCache && defCache.has(map)) return defCache.get(map);
var defs = {};
for (var i = 0; i < map.territories.length; i++) defs[map.territories[i].id] = map.territories[i];
if (defCache) defCache.set(map, defs);
return defs;
}
function ceilingMap(map) {
return !!(map && map.scenario && Array.isArray(map.scenario.seats));
}
var dirCache = (typeof WeakMap !== "undefined") ? new WeakMap() : null;
function directedEdges(map) {
if (dirCache && dirCache.has(map)) return dirCache.get(map);
var atk = {}, fort = {}, art = {}, artOnly = {}, view = {}, i, j, t;
function add(set, a, b) { (set[a] = set[a] || {})[b] = true; }
for (i = 0; i < map.territories.length; i++) {
t = map.territories[i];
var bs = t.borders || [];
for (j = 0; j < bs.length; j++) { add(atk, t.id, bs[j]); add(atk, bs[j], t.id); add(fort, t.id, bs[j]); add(fort, bs[j], t.id); }
}
var ow = map.oneWayBorders || [];
for (i = 0; i < ow.length; i++) { add(atk, ow[i][0], ow[i][1]); add(fort, ow[i][0], ow[i][1]); }
var ab = map.attackBorders || [];
for (i = 0; i < ab.length; i++) { add(atk, ab[i][0], ab[i][1]); }
var fb = map.fortifyBorders || [];
for (i = 0; i < fb.length; i++) { add(fort, fb[i][0], fb[i][1]); }
var rb = map.artilleryBorders || [];
for (i = 0; i < rb.length; i++) { add(art, rb[i][0], rb[i][1]); add(atk, rb[i][0], rb[i][1]); }
for (var a in art) {
for (var b in art[a]) {
if (!hasOrdinaryAttack(map, a, b)) add(artOnly, a, b);
}
}
var vb = map.viewBorders || [];
for (i = 0; i < vb.length; i++) { add(view, vb[i][0], vb[i][1]); }
var out = { atk: atk, fort: fort, art: art, artOnly: artOnly, view: view };
if (dirCache) dirCache.set(map, out);
return out;
}
function hasOrdinaryAttack(map, a, b) {
var defs = terrDefs(map);
var ta = defs[a];
if (ta && (ta.borders || []).indexOf(b) >= 0) return true;
var tb = defs[b];
if (tb && (tb.borders || []).indexOf(a) >= 0) return true;
var ow = map.oneWayBorders || [];
for (var i = 0; i < ow.length; i++) if (ow[i][0] === a && ow[i][1] === b) return true;
var ab = map.attackBorders || [];
for (i = 0; i < ab.length; i++) if (ab[i][0] === a && ab[i][1] === b) return true;
return false;
}
function canAttack(map, a, b) {
var d = directedEdges(map);
return !!(d.atk[a] && d.atk[a][b]);
}
function canFortify(map, a, b) {
var d = directedEdges(map);
return !!(d.fort[a] && d.fort[a][b]);
}
function isArtilleryOnly(map, a, b) {
var d = directedEdges(map);
return !!(d.artOnly[a] && d.artOnly[a][b]);
}
function borderDiceMods(map, fromId, toId) {
var bm = map && map.borderMods;
if (!bm) return null;
return bm[fromId + ">" + toId] || null;
}
function defenseDiceMod(map, fromId, toId) {
var def = terrDefs(map)[toId];
var m = (def && typeof def.defDiceMod === "number") ? def.defDiceMod : 0;
var b = borderDiceMods(map, fromId, toId);
if (b && typeof b.def === "number") m += b.def;
return m;
}
function attackDiceMod(map, fromId, toId) {
var defs = terrDefs(map);
var f = defs[fromId], t = defs[toId];
var m = 0;
if (f && typeof f.atkDiceMod === "number" && !(f.seaLane && t && t.seaLane)) m = f.atkDiceMod;
var b = borderDiceMods(map, fromId, toId);
if (b && typeof b.atk === "number") m += b.atk;
return m;
}
function isInventionChart(map) {
return !!(map && (map.id === "invention-wg9617" || map.id === "invention-barbarians-wg9620" ||
  map.id === "invention-duel-wg9621"));
}
function usesInventionDiceFaces(map, settings) {
return !!(settings && settings.inventionDiceFaces === true && isInventionChart(map));
}
function battleDice(map, fromId, toId, settings) {
var am = attackDiceMod(map, fromId, toId), dm = defenseDiceMod(map, fromId, toId);
if ((map && map.borderModSides === true) || usesInventionDiceFaces(map, settings)) return { atkSides: Math.max(1, 6 + am), defSides: Math.max(1, 6 + dm), atkMod: 0, defMod: 0 };
return { atkSides: 6, defSides: 6, atkMod: am, defMod: dm };
}
/* FIX100_LUCK: the luck dial. settings.luckBlend 1..100 = percent of each battle's losses blended from the dice toward the
   exact expected result (W/N: defender losses summed over all N die-face combinations). Absent/0 = pure dice, untouched. */
var LUCK100_W = {};
function luck100Of(settings) {
var b = settings && settings.luckBlend;
if (typeof b !== "number" || !(b > 0)) return 0;
b = Math.round(b);
return b > 100 ? 100 : b;
}
function luck100Wins(nA, nD, sA, sD, am, dm) {
var key = nA + "," + nD + "," + sA + "," + sD + "," + am + "," + dm;
if (LUCK100_W[key]) return LUCK100_W[key];
var N = Math.pow(sA, nA) * Math.pow(sD, nD), W = 0, pairs = Math.min(nA, nD), a = [], d = [], n, m, i, as, ds;
var desc = function (x, y) { return y - x; };
for (n = 0; n < N; n++) {
m = n;
for (i = 0; i < nA; i++) { a[i] = 1 + m % sA; m = Math.floor(m / sA); }
for (i = 0; i < nD; i++) { d[i] = 1 + m % sD; m = Math.floor(m / sD); }
as = a.slice(0, nA).sort(desc); ds = d.slice(0, nD).sort(desc);
for (i = 0; i < pairs; i++) if (as[i] + am > ds[i] + dm) W++;
}
LUCK100_W[key] = { W: W, N: N };
return LUCK100_W[key];
}
function playerById(state, pid) {
for (var i = 0; i < state.players.length; i++) {
if (state.players[i].id === pid) return state.players[i];
}
return null;
}
function currentPlayer(state) {
return state.players[state.turnIdx] || null;
}
function territoriesOf(state, pid) {
var out = [];
for (var id in state.terr) {
if (state.terr[id].owner === pid) out.push(id);
}
return out;
}
function cloneState(state) {
var terr = {};
for (var id in state.terr) {
terr[id] = { owner: state.terr[id].owner, units: state.terr[id].units };
}
var out = {
map: state.map,
settings: state.settings,
players: state.players.map(function (p) {
var q = {
id: p.id, name: p.name, color: p.color,
cards: p.cards.slice(), reserves: p.reserves, alive: p.alive
};
if (p.team !== undefined) q.team = p.team;
q.roses = p.roses || 0; q.roseKills = p.roseKills || 0; /* FIX103_ROSES */
return q;
}),
terr: terr,
deck: state.deck.slice(),
discard: state.discard.slice(),
turnIdx: state.turnIdx,
phase: state.phase,
toPlace: state.toPlace,
tradesUsed: state.tradesUsed,
capturedThisTurn: state.capturedThisTurn,
placedThisTurn: !!state.placedThisTurn,
fortifiesUsed: state.fortifiesUsed || 0,
lastCapture: state.lastCapture
? { from: state.lastCapture.from, to: state.lastCapture.to }
: null,
winner: state.winner,
rngState: state.rngState,
log: state.log.slice()
};
if (state.winnerTeam !== undefined) out.winnerTeam = state.winnerTeam;
if (state.truces !== undefined) out.truces = state.truces.map(copyTruce);
if (state.contracts !== undefined) { out.contracts = {}; for (var ck in state.contracts) out.contracts[ck] = state.contracts[ck]; }
if (state.capitals !== undefined) { out.capitals = {}; for (var cpk in state.capitals) out.capitals[cpk] = state.capitals[cpk]; }
if (state.delivered !== undefined) { out.delivered = {}; for (var dlk in state.delivered) out.delivered[dlk] = state.delivered[dlk].slice(); } /* FIX100_SANTA_ENG */
if (state.pairs !== undefined) { out.pairs = {}; for (var ppk in state.pairs) out.pairs[ppk] = state.pairs[ppk]; } /* FIX100_PARTNERS_ENG */
if (state.winnerPair !== undefined) out.winnerPair = state.winnerPair.slice();
if (state.hz !== undefined) out.hz = { order: state.hz.order.slice(), round: state.hz.round, mult: state.hz.mult, from: state.hz.from }; /* FIX100_HOTZONE_ENG */
if (state.aidConsent !== undefined) { out.aidConsent = {}; for (var llk in state.aidConsent) out.aidConsent[llk] = state.aidConsent[llk].slice(); out.aidUsed = !!state.aidUsed; } /* FIX100_LENDLEASE_ENG */
if (state.snd !== undefined) out.snd = sndClone(state.snd); /* FIX100_SND_ENG */
if (state.dom !== undefined) out.dom = domClone(state.dom); /* FIX100_DOM_ENG */
if (state.attackedThisTurn) out.attackedThisTurn = true; /* CARDS1 */
if (state.atkSeen !== undefined) { out.atkSeen = {}; for (var ask in state.atkSeen) { out.atkSeen[ask] = {}; for (var ast in state.atkSeen[ask]) out.atkSeen[ask][ast] = true; } } /* FIX107_FOGREVEAL */
return out;
}
function gameOver(state) {
return !!state.winner || state.winnerTeam !== undefined;
}
/* FIX100_CCPARITY helpers: pure functions of (settings, map, state) */
var CC_FINGERPRINT = ["taymyr", "hawaii", "central-siberia"];
var ccMapCache = (typeof WeakMap !== "undefined") ? new WeakMap() : null;
function ccCrusadeMap(map) {
if (!map || typeof map !== "object" || !Array.isArray(map.territories)) return false;
if (ccMapCache && ccMapCache.has(map)) return ccMapCache.get(map);
var ids = {};
map.territories.forEach(function (t) { if (t && typeof t.id === "string") ids[t.id] = true; });
var r = map.territories.length === 131 && CC_FINGERPRINT.every(function (id) { return ids[id] === true; });
if (ccMapCache) ccMapCache.set(map, r);
return r;
}
function ccWG(state) {
return !!(state && state.settings && rulesRev(state) >= CC_PARITY_REV && state.settings.ccParity === true && ccCrusadeMap(state.map));
}
function mustTradeNow(state) {
if (!ccWG(state) || !Array.isArray(state.players) || gameOver(state)) return false;
var lim = state.settings.handLimit;
if (lim === null || lim === undefined) return false;
if (!(state.phase === "attack" || (state.phase === "place" && !state.placedThisTurn))) return false;
var cur = state.players[state.turnIdx];
if (!cur || !cur.alive || !Array.isArray(cur.cards) || cur.cards.length < lim) return false;
return !!findTrade(cur.cards);
}
function ccBankRoom(state, player) {
var cap = state.settings.maxReserves;
if (cap === null || cap === undefined) return Infinity;
return Math.max(0, cap - ((player && player.reserves) || 0));
}
function ccTeamMate(state, ownerId) {
if (!ccWG(state) || !teamModeActive(state)) return false;
var cur = state.players[state.turnIdx];
if (!cur || !ownerId || ownerId === cur.id || ownerId === NEUTRAL_ID) return false;
var o = playerById(state, ownerId);
return !!(o && o.alive && o.team != null && o.team === cur.team);
}
/* TEAMMODES: teamPlayOn = teamplay actually in force (teams assigned) on a
   rev >= TEAM_PLAY_REV war. teamMateOf mirrors ccTeamMate without the
   Colossal-Crusade-parity gate: any board, any team war at the new rev. */
function teamPlayOn(state) {
return teamModeActive(state) && rulesRev(state) >= TEAM_PLAY_REV;
}
function teamMateOf(state, ownerId) {
if (!teamPlayOn(state)) return false;
var cur = state.players[state.turnIdx];
if (!cur || !ownerId || ownerId === cur.id || ownerId === NEUTRAL_ID) return false;
var o = playerById(state, ownerId);
return !!(o && o.alive && o.team != null && o.team === cur.team);
}
/* FIX100_RUBBLE_ENG: Rubble (PROPOSED). settings.rubble few/some/many = about 5/10/15 % of the board starts as neutral rubble on
   RUBBLE_UNITS (PROPOSED 12). Own RNG stream: the deal, deck and dice are those of the same seed without rubble. */
var RUBBLE_UNITS = 12;
var RUBBLE_SHARE = { few: 0.05, some: 0.10, many: 0.15 };
/* FIX100_SANTA_ENG: Present Run (name PROPOSED). settings.presents only; a war without the key never reaches this code. */
function prsOn(settings) {
var p = settings && settings.presents;
if (!p || typeof p !== "object" || !Array.isArray(p.targets) || p.targets.length < 1 || p.targets.length > 40) return false;
if (settings.teamplay) return false;
return typeof p.need === "number" && p.need === Math.floor(p.need) && p.need >= 0 && p.need <= p.targets.length;
}
function prsGarrison(settings) {
var g = settings.presents.garrison;
return (typeof g === "number" && g === Math.floor(g) && g >= 1 && g <= 30) ? g : 4;
}
function prsTurnStart(ns, np, events) {
var P = ns.settings.presents, got = ns.delivered[np.id] || (ns.delivered[np.id] = []);
for (var i = 0; i < P.targets.length; i++) {
var id = P.targets[i], c = ns.terr[id];
if (c && c.owner === np.id && got.indexOf(id) < 0) got.push(id);
}
if (P.need > 0 && got.length >= P.need) {
ns.winner = np.id;
events.push({ type: "win", player: np.id, presents: got.length });
return true;
}
return false;
}
function rubblePick(map, dealable, level, nPlayers, seed) {
if (typeof level !== "string" || !Object.prototype.hasOwnProperty.call(RUBBLE_SHARE, level)) return null;
var defs = terrDefs(map), adj = adjacency(map), all = map.territories.map(function (t) { return t.id; });
var want = Math.max(1, Math.round(all.length * RUBBLE_SHARE[level]));
want = Math.min(want, dealable.length - Math.max(1, nPlayers));
if (want <= 0) return [];
var regionSize = {}, regionsOf = {};
(map.continents || []).forEach(function (c) {
var ts = (c && c.territories) || [];
ts.forEach(function (id) { (regionsOf[id] = regionsOf[id] || []).push(ts.length); });
});
var dealOk = {};
dealable.forEach(function (id) { dealOk[id] = true; });
var cand = all.filter(function (id) {
var d = defs[id];
if (!dealOk[id] || !d) return false;
if (d.seaLane || d.placementDisabled || d.noPlacement || typeof d.maxUnits === "number" || typeof d.capitalSeat === "number") return false;
return !(regionsOf[id] || []).some(function (n) { return n <= 1; });
});
var comp = {}, nComp = 0;
all.forEach(function (id) {
if (comp[id] !== undefined) return;
var q = [id]; comp[id] = nComp;
while (q.length) { var x = q.pop(); for (var y in adj[x]) if (comp[y] === undefined && defs[y]) { comp[y] = nComp; q.push(y); } }
nComp++;
});
var rng = makeRng(((seed >>> 0) ^ 0x52554242) >>> 0);
rng.shuffle(cand);
var chosen = {}, out = [];
function stillJoined(c) {
var cc = comp[c], left = [], seen = {}, n = 0;
all.forEach(function (id) { if (comp[id] === cc && !chosen[id] && id !== c) left.push(id); });
if (!left.length) return false;
var q = [left[0]]; seen[left[0]] = true;
while (q.length) { var x = q.pop(); n++; for (var y in adj[x]) if (!seen[y] && defs[y] && !chosen[y] && y !== c) { seen[y] = true; q.push(y); } }
return n === left.length;
}
for (var i = 0; i < cand.length && out.length < want; i++) {
var c = cand[i], touch = false;
for (var nb in adj[c]) if (chosen[nb]) { touch = true; break; }
if (touch || !stillJoined(c)) continue;
chosen[c] = true; out.push(c);
}
return out;
}
function inventionDuelFirstTurn(state, playerId) {
return state.settings.inventionDuelOpening === true && state.players.length === 2 &&
  state.map.id === "invention-duel-wg9621" && !state.log.some(function (event) {
    return event.type === "income" && event.player === playerId;
  });
}
// Revision 14 only affects new deals on the two small Earth boards.
// The original Warfare payload predates board IDs.
var SPLIT_CONTINENTS_REV = 14;
function splitContinentsMap(map) {
  return map && (map.id === "micromission-wg1986" || map.id === "micromission" ||
    map.id === "warfare" || (!map.id && map.territories.length === 42 && /^Warfare\b/.test(map.name)));
}
function splitOpening(map, ids, per, count, seed) {
  if (per < 2 || count < 2) return;
  var bonuses = map.continents.filter(function(c) {
    return !c.factory && c.bonus > 0 && c.territories.length > 0 && c.territories.length <= per;
  });
  if (!bonuses.length) return;
  // Preserve the deck, neutral count, and subsequent random stream. Keeping
  // the daily seed unchanged also preserves date lookup on resume.
  var rng = makeRng((seed ^ 0x434f4e54) >>> 0);
  var seats = Object.create(null);
  for (var attempt = 0; attempt < 256; attempt++) {
    if (attempt) rng.shuffle(ids);
    for (var i = 0; i < ids.length; i++) seats[ids[i]] = Math.floor(i / per);
    var complete = bonuses.some(function(c) {
      var seat = seats[c.territories[0]];
      return seat < count && c.territories.every(function(id) { return seats[id] === seat; });
    });
    if (!complete) return;
  }
  throw new Error("No valid opening deal. Please try again.");
}
function createGame(map, players, settings, seed) {
var st = {};
var k;
for (k in DEFAULT_SETTINGS) st[k] = DEFAULT_SETTINGS[k];
if (settings) for (k in settings) st[k] = settings[k];
st.cardValues = (st.cardValues || [5]).slice();
if (typeof st.rulesRev !== "number" && truceKindFor(st) && st.truceTurns === undefined) st.truceTurns = true; /* TRUCETURNS: new truce wars only; replays (explicit rulesRev) and live wars keep round-wrap expiry */
if (typeof st.rulesRev !== "number" && st.tradeTillAttack === undefined) st.tradeTillAttack = true; /* CARDS1: new wars only; replays (explicit rulesRev) and live wars keep the turn-start window */
if (typeof st.rulesRev !== "number") st.rulesRev = splitContinentsMap(map) ? SPLIT_CONTINENTS_REV : RULES_REV;
if (map && map.deck) {
if (!settings || typeof settings.deckSuits !== "number") st.deckSuits = map.deck.suits;
if (!settings || typeof settings.deckPerSuit !== "number") st.deckPerSuit = map.deck.perSuit;
if (!settings || typeof settings.wilds !== "number") st.wilds = map.deck.wilds;
}
var rng = makeRng(seed === undefined ? 0x9E3779B9 : seed);
var deck = [];
var s, i;
for (s = 0; s < st.deckSuits; s++) {
var suit = String.fromCharCode(65 + s);
for (i = 0; i < st.deckPerSuit; i++) deck.push(suit);
}
for (i = 0; i < st.wilds; i++) deck.push(WILD);
rng.shuffle(deck);
var presetUnits = {};
map.territories.forEach(function (t) {
if (typeof t.presetNeutral === "number") presetUnits[t.id] = t.presetNeutral;
});
var scen = map.scenario || null;
var scenUnits = {};
var scenSeatOf = {};
if (scen && Array.isArray(scen.seats)) {
scen.seats.forEach(function (seat, si) {
for (var stid in seat.territories) {
if (si < players.length) {
scenUnits[stid] = seat.territories[stid];
scenSeatOf[stid] = si;
} else {
presetUnits[stid] = seat.territories[stid];
}
}
});
}
var dealUnits = (scen && typeof scen.dealUnits === "number") ? scen.dealUnits : SETUP_UNITS;
var setupUnits = (map && typeof map.setupUnits === "number") ? map.setupUnits : SETUP_UNITS;
var ids = map.territories.map(function (t) { return t.id; });
rng.shuffle(ids);
var rCtx = rosesCtx(map);
var rosesHeld = {};
if (rCtx) {
Object.keys(rCtx.suitors).forEach(function (seatNo) {
var sIdx = parseInt(seatNo, 10) - 1;
if (sIdx >= 0 && sIdx < players.length) {
rosesHeld[rCtx.suitors[seatNo]] = { owner: players[sIdx].id, units: 1 };
} else {
rosesHeld[rCtx.suitors[seatNo]] = { owner: NEUTRAL_ID, units: 0 };
}
});
if (rCtx.mercId && !(rCtx.mercId in presetUnits)) {
var mDef = rCtx.defs[rCtx.mercId];
if (mDef && typeof mDef.allocatedSeat === "number" && mDef.allocatedSeat >= 1 && mDef.allocatedSeat <= players.length) {
rosesHeld[rCtx.mercId] = { owner: players[mDef.allocatedSeat - 1].id, units: mDef.allocatedUnits || 0 };
} else {
rosesHeld[rCtx.mercId] = { owner: NEUTRAL_ID, units: 0 };
}
}
}
if (prsOn(st)) { var prsIds = {}; map.territories.forEach(function (t) { prsIds[t.id] = true; }); st.presents.targets.forEach(function (id) { if (prsIds[id] && !(id in scenUnits) && !(id in rosesHeld)) presetUnits[id] = prsGarrison(st); }); } /* FIX100_SANTA_ENG */
var dealable = ids.filter(function (id) { return !(id in presetUnits) && !(id in scenUnits) && !(id in rosesHeld); });
var rubbleIds = rubblePick(map, dealable, st.rubble, players.length, seed === undefined ? 0x9E3779B9 : seed); /* FIX100_RUBBLE_ENG */
if (rubbleIds) { var rubbleSet = {}; rubbleIds.forEach(function (id) { rubbleSet[id] = true; }); dealable = dealable.filter(function (id) { return !rubbleSet[id]; }); }
var per = players.length ? Math.floor(dealable.length / (players.length + ((rCtx && st.rulesRev >= ROSES_PARITY_REV && Object.prototype.hasOwnProperty.call(ROSES_WG_NEUTRAL_SHARES, map.id)) ? ROSES_WG_NEUTRAL_SHARES[map.id] : 0))) : 0; /* FIX99_ROSESPARITY */
var ccDeal = ccWG({ settings: st, map: map }); /* FIX100_CCPARITY */
if (ccDeal && players.length) per = Math.min(Math.ceil(dealable.length / (players.length + 1)), Math.floor(dealable.length / players.length)); /* FIX100_CCPARITY: WarGear Neutral count Low */
if (st.rulesRev >= SPLIT_CONTINENTS_REV && splitContinentsMap(map)) {
  splitOpening(map, dealable, per, players.length, seed === undefined ? 0x9E3779B9 : seed);
}
var terr = {};
var dealt = {};
var idx = 0;
players.forEach(function (p, pi) {
dealt[p.id] = [];
if (scen) {
for (var ctid in scenUnits) {
if (scenSeatOf[ctid] === pi) {
terr[ctid] = { owner: p.id, units: scenUnits[ctid] };
dealt[p.id].push(ctid);
}
}
}
for (var n = 0; n < per; n++) {
terr[dealable[idx]] = { owner: p.id, units: (scen && typeof scen.dealUnits === "number") ? dealUnits : setupUnits };
dealt[p.id].push(dealable[idx]);
idx++;
}
});
while (idx < dealable.length) {
terr[dealable[idx++]] = { owner: NEUTRAL_ID, units: ccDeal ? 3 : NEUTRAL_UNITS }; /* FIX100_CCPARITY: Tom "Do three neutral" */
}
for (var pk in presetUnits) terr[pk] = { owner: NEUTRAL_ID, units: presetUnits[pk] };
if (rubbleIds) rubbleIds.forEach(function (id) { terr[id] = { owner: NEUTRAL_ID, units: RUBBLE_UNITS }; }); /* FIX100_RUBBLE_ENG */
Object.keys(rosesHeld).forEach(function (id) { terr[id] = rosesHeld[id]; });
if (!ceilingMap(map) && players.length === 2 && st.seatBonus > 0) {
players.forEach(function (p, i) {
var extra = st.seatBonus * i, mine = dealt[p.id];
for (var n = 0; n < extra && mine.length; n++) {
terr[mine[n % mine.length]].units += 1;
}
});
}
var capPicks = null;
if (st.gameMode === "capitals" && players.length >= 2 && !st.teamplay) {
capPicks = {};
var capDefs = terrDefs(map);
players.forEach(function (p) {
var capOwn = (dealt[p.id] || []).filter(function (id) { return terr[id] && terr[id].owner === p.id; });
var capC = capOwn.filter(function (id) { var cd = capDefs[id]; return !(cd && (cd.seaLane || cd.placementDisabled || cd.noPlacement)); });
if (!capC.length) capC = capOwn;
if (capC.length) {
var capT = capC[rng.int(capC.length)];
capPicks[p.id] = capT;
var capCell = terr[capT], capD = capDefs[capT], capU = capCell.units + 2;
if (capD && typeof capD.maxUnits === "number" && ceilingMap(map)) capU = Math.min(capU, capD.maxUnits);
terr[capT] = { owner: capCell.owner, units: Math.max(capCell.units, capU) };
}
});
}
var asnContracts = null;
if (st.gameMode === "assassin" && players.length >= 3 && !st.teamplay) {
var asnOrder = players.map(function (p) { return p.id; });
rng.shuffle(asnOrder);
asnContracts = {};
for (var asi = 0; asi < asnOrder.length; asi++) asnContracts[asnOrder[asi]] = asnOrder[(asi + 1) % asnOrder.length];
}
var state = {
map: map,
settings: st,
players: players.map(function (p) {
var q = { id: p.id, name: p.name, color: p.color, cards: [], reserves: 0, alive: true, roses: 0, roseKills: 0 }; /* FIX103_ROSES */
if (p.team !== undefined) q.team = p.team;
return q;
}),
terr: terr,
deck: deck,
discard: [],
turnIdx: 0,
phase: "place",
toPlace: 0,
tradesUsed: 0,
capturedThisTurn: false,
placedThisTurn: false,
fortifiesUsed: 0,
lastCapture: null,
winner: null,
rngState: rng.s,
log: []
};
if (asnContracts) state.contracts = asnContracts;
if (capPicks) state.capitals = capPicks;
if (prsOn(st)) { state.delivered = {}; players.forEach(function (p) { state.delivered[p.id] = []; }); } /* FIX100_SANTA_ENG */
if (st.lendLease === true && st.partners === true) throw new Error("lendLease cannot be combined with partners (Blood Pact)"); /* FIX100_LENDLEASE_ENG */
if (llOn(st, players)) { state.aidConsent = {}; state.aidUsed = false; } /* FIX100_LENDLEASE_ENG */
if (ptnOn(st, players)) state.pairs = ptnDeal(players, rng.s); /* FIX100_PARTNERS_ENG: separate stream, main rng untouched */
if (hzOn(st)) state.hz = hzDeal(map, rng.s, st); /* FIX100_HOTZONE_ENG: separate stream, main rng untouched */
var sndDeal = sndOn(st, players, map); /* FIX100_SND_ENG */
if (domOn(st, map)) state.dom = domDeal(map, players, st); /* FIX100_DOM_ENG: no rng */
if (state.players.length) {
var first = state.players[0];
state.log.push({ type: "start", first: first.id });
var fEvts = [];
rosesTurnStart(state, first, fEvts);
fEvts.forEach(function (e) { state.log.push(e); });
var duelOpening = inventionDuelFirstTurn(state, first.id);
var inc = duelOpening ? 5 : incomeFor(state, first.id);
state.toPlace = inc;
state.log.push({ type: "income", player: first.id, amount: inc, reservesConverted: 0 });
var fev0 = [];
if (!duelOpening) {
applyFactoryDeposits(state, first.id, fev0);
}
applyIndicatorFlips(state, fev0);
if (fev0.length) state.log = state.log.concat(fev0);
}
if (sndDeal) sndInit(state); /* FIX100_SND_ENG: round 1 setup over the deal; the rng state is the deal's */
return state;
}
/* FIX99_ROSESPARITY helpers (pure functions of the map; cached per map object) */
var ROSES_WG_NEUTRAL_SHARES = { "roses-wg7168": 1 }; /* WarGear 7168 (2p) "Neutral count: Low": one neutral share in the deal */
var rosesMapCache = (typeof WeakMap !== "undefined") ? new WeakMap() : null;
function rosesMapE(map) {
if (!map || typeof map !== "object") return null;
if (rosesMapCache && rosesMapCache.has(map)) return rosesMapCache.get(map);
var ctx = rosesCtx(map);
if (rosesMapCache) rosesMapCache.set(map, ctx);
return ctx;
}
function rosesWG(state) { return rulesRev(state) >= ROSES_PARITY_REV && !!rosesMapE(state.map); }
function rosesCapsOn(state) { return rosesWG(state); }
function rosesCrownRegrows(map, crownId) {
return (map.continents || []).some(function (c) { return c.factory && typeof c.factory === "object" && c.factory.type === "Universal+N" && c.factory.territory === crownId; });
}
function rosesTurnStartWG(ns, player, events, ctx) {
var pid = player.id, add = {}, order = [], capt = {};
ns.map.continents.forEach(function (c) {
var f = c.factory;
if (!f || typeof f !== "object" || f.type === "Universal+N" || !c.territories.length) return;
var fid = f.territory, ft = ns.terr[fid];
if (!ft) return;
var held = c.territories.every(function (tid) { return ns.terr[tid] && ns.terr[tid].owner === pid; });
if (!held) return;
if (f.type === "AutoCapture") {
if (ft.owner !== pid) {
ft.owner = pid;
if (fid === ctx.mercId) events.push({ type: "mercenaries", player: pid, terr: fid, units: ft.units });
else { ft.units = 0; capt[fid] = c.id; }
}
} else if (f.type !== "Standard" || ft.owner !== pid) return;
if (!(fid in add)) { add[fid] = 0; order.push(fid); }
add[fid] += (typeof c.bonus === "number" ? c.bonus : 0);
});
order.forEach(function (fid) {
var ft = ns.terr[fid], d = ctx.defs[fid], before = ft.units;
var cap = d && typeof d.maxUnits === "number" ? d.maxUnits : Infinity;
if (ft.units < cap) ft.units = Math.min(cap, ft.units + add[fid]);
var mc = ctx.markers[fid] ? ctx.markers[fid].id : null;
if (fid in capt) events.push({ type: "markerCapture", player: pid, terr: fid, continent: capt[fid], units: ft.units });
else if (ft.units !== before && fid !== ctx.mercId) events.push({ type: "markerRefill", player: pid, terr: fid, continent: mc, units: ft.units });
});
}
function rosesCtx(map) {
if (!map || !map.territories || !map.continents) return null;
var hasFactory = false;
map.continents.forEach(function (c) { if (c.factory) hasFactory = true; });
if (!hasFactory) return null;
var defs = terrDefs(map);
var suitors = {};
map.territories.forEach(function (t) {
if (typeof t.capitalSeat === "number") suitors[t.capitalSeat] = t.id;
});
if (!Object.keys(suitors).length) return null;
var markers = {};
var crownId = null;
var mercId = null;
map.continents.forEach(function (c) {
if (!c.factory) return;
var f = c.factory;
if (f.type === "Universal+N") { crownId = f.territory; return; }
if (f.type !== "AutoCapture") return;
var memberIsSuitor = c.territories.some(function (tid) {
return defs[tid] && typeof defs[tid].capitalSeat === "number";
});
if (memberIsSuitor) mercId = f.territory;
else markers[f.territory] = c;
});
if (!crownId) {
var tally = {};
(map.oneWayBorders || []).forEach(function (e) {
if (markers[e[0]]) tally[e[1]] = (tally[e[1]] || 0) + 1;
});
Object.keys(tally).forEach(function (tid) { if (tally[tid] >= 20) crownId = tid; });
}
if (!crownId) return null;
if (!mercId) {
(map.oneWayBorders || []).forEach(function (e) {
if (e[1] !== crownId || markers[e[0]]) return;
var d = defs[e[0]];
if (!d || typeof d.capitalSeat !== "number") mercId = e[0];
});
}
return { suitors: suitors, markers: markers, crownId: crownId, mercId: mercId, defs: defs };
}
function rosesTurnStart(ns, player, events) { /* FIX103_CROWNWON: holding the Crown when your turn comes back around wins the war */ var ctxW = rosesCtx(ns.map); if (ctxW && rosesWG(ns) && !gameOver(ns) && !ns.winner && !ns.winnerTeam && ns.terr[ctxW.crownId] && ns.terr[ctxW.crownId].owner === player.id) { ns.winner = player.id; events.push({ type: "win", player: player.id, crown: true }); return; }
var ctx = rosesCtx(ns.map);
if (!ctx) return;
if (rulesRev(ns) >= ROSES_PARITY_REV) { rosesTurnStartWG(ns, player, events, ctx); return; } /* FIX99_ROSESPARITY */
var pid = player.id;
if (ctx.mercId) {
var seat = ns.players.indexOf(player) + 1;
var rose = ctx.suitors[seat];
if (rose && ns.terr[rose] && ns.terr[rose].owner === pid) {
var merc = ns.terr[ctx.mercId];
if (merc && merc.owner !== pid) {
merc.owner = pid;
events.push({ type: "mercenaries", player: pid, terr: ctx.mercId, units: merc.units });
}
}
}
Object.keys(ctx.markers).forEach(function (mid) {
var c = ctx.markers[mid];
var m = ns.terr[mid];
if (!m) return;
var stock = typeof ctx.defs[mid].maxUnits === "number" ? ctx.defs[mid].maxUnits : c.bonus;
var holdsAll = c.territories.every(function (tid) {
return ns.terr[tid] && ns.terr[tid].owner === pid;
});
if (holdsAll && m.owner !== pid) {
m.owner = pid;
m.units = stock;
events.push({ type: "markerCapture", player: pid, terr: mid, continent: c.id, units: m.units });
} else if (m.owner === pid && m.units !== stock) {
m.units = stock;
events.push({ type: "markerRefill", player: pid, terr: mid, continent: c.id, units: m.units });
}
});
}
function rosesCrownReset(ns, events) {
var ctx = rosesCtx(ns.map);
if (!ctx) return;
if (rulesRev(ns) >= ROSES_PARITY_REV) return; /* FIX103_ROSESCROWN: at parity rev the Crown never regrows on any Roses chart (Tom 2026-12-08: damage persists) */ /* FIX99_ROSESPARITY */
var c = ns.terr[ctx.crownId];
if (!c || c.owner !== NEUTRAL_ID) return;
var def = ctx.defs[ctx.crownId];
var full = def && typeof def.presetNeutral === "number" ? def.presetNeutral : null;
if (full === null || c.units >= full) return;
c.units = full;
events.push({ type: "crownReset", terr: ctx.crownId, units: full });
}
/* FIX100_ROSESELIM: a Roses player with no land is out (rev >= 11 only) */
function rosesElimOn(ns) { return rulesRev(ns) >= ROSES_ELIM_REV && !!rosesMapE(ns.map); }
function inventionCtxE(map) { /* FIX178_INVCAP */
if (!map || !isInventionChart(map)) return null;
var caps = {}, i;
for (i = 0; i < map.territories.length; i++) if (map.territories[i].capital) caps[map.territories[i].id] = true;
var seatCaps = [];
var scen = map.scenario || null;
if (scen && Array.isArray(scen.seats)) {
scen.seats.forEach(function (seat) {
var list = [];
if (typeof seat.capital === "string") list.push(seat.capital);
if (Array.isArray(seat.capitals)) for (var j = 0; j < seat.capitals.length; j++) list.push(seat.capitals[j]);
seatCaps.push(list);
});
}
return { capitals: caps, seatCapitals: seatCaps };
}
function inventionCapitalOn(ns) { return rulesRev(ns) >= INVENTION_CAPITAL_REV && !!inventionCtxE(ns.map); }
/* FIX178_INVCAP: the printed-capital fall. Runs inside the capture branch
   BEFORE checkElimination: if the victim is left holding none of their
   capitals (seat capitals in Default/Duel; held capitals in Barbarians,
   whose capitals start neutral), their remaining land turns neutral at
   unchanged strength and checkElimination then runs the standard spoils
   flow. Assimilation: floor(60%) of the garrison destroyed in the
   capturing attack joins the capturer on the capital, capped at the
   capital's printed maxUnits. Returns true when the fall fired. */
function inventionCapitalFall(ns, victimId, killer, events, terrId, garrison) {
var ctx = inventionCtxE(ns.map);
if (!ctx) return false;
var victim = playerById(ns, victimId);
if (!victim || !victim.alive) return false;
var seatList = ctx.seatCapitals[ns.players.indexOf(victim)] || [];
var i, tid;
if (seatList.length) {
for (i = 0; i < seatList.length; i++) { tid = seatList[i]; if (ns.terr[tid] && ns.terr[tid].owner === victimId) return false; }
} else {
for (tid in ns.terr) { if (ctx.capitals[tid] && ns.terr[tid].owner === victimId) return false; }
}
var assim = Math.floor(garrison * INVENTION_ASSIMILATION);
if (assim > 0) {
var ct = ns.terr[terrId];
var cdef = terrDefs(ns.map)[terrId];
ct.units += assim;
if (cdef && typeof cdef.maxUnits === "number" && ct.units > cdef.maxUnits) ct.units = cdef.maxUnits;
}
var capN = 0;
for (tid in ns.terr) { var c = ns.terr[tid]; if (c.owner === victimId) { c.owner = NEUTRAL_ID; capN++; } }
events.push({ type: "capitalFall", mode: "printed", player: victimId, by: killer.id, terr: terrId, assimilated: assim, neutral: capN });
return true;
}
function rosesLandOf(ns, pid) {
var ctx = rosesMapE(ns.map), n = 0, id, d;
if (!ctx) return -1;
for (id in ns.terr) {
if (ns.terr[id].owner !== pid) continue;
d = ctx.defs[id];
if (id === ctx.crownId || id === ctx.mercId || ctx.markers[id] || (d && typeof d.capitalSeat === "number")) continue;
n++;
}
return n;
}
function rosesLandlessElim(ns, victimId, killer, events) {
if (killer) {
if (!rosesRoseKill(ns, victimId, killer, events)) return false;
events[events.length - 1].landless = true;
return true;
}
var victim = playerById(ns, victimId);
var ctx = rosesMapE(ns.map);
if (!victim || !victim.alive || !ctx) return false;
Object.keys(ns.terr).forEach(function (id) {
if (ns.terr[id].owner !== victimId) return;
if (ctx.markers[id]) ns.terr[id] = { owner: NEUTRAL_ID, units: 0 };
else ns.terr[id].owner = NEUTRAL_ID;
});
for (var i = 0; i < victim.cards.length; i++) ns.discard.push(victim.cards[i]);
victim.cards = [];
victim.alive = false;
events.push({ type: "elimination", player: victimId, by: null, via: "rose", landless: true, bonus: 0, reservesCaptured: 0, reservesLost: victim.reserves || 0, cardsCaptured: 0 });
return true;
}
function rosesLandlessSweep(ns, events) {
for (var i = 0; i < ns.players.length; i++) {
var p = ns.players[i];
if (!p.alive || rosesLandOf(ns, p.id) !== 0) continue;
if (ns.players.filter(function (q) { return q.alive; }).length <= 1) break;
rosesLandlessElim(ns, p.id, null, events);
}
checkWinner(ns, events);
}
function rosesGrantRoses(ns, victim, killer, events) { if (!killer || !victim || !rosesWG(ns)) return; var gain = (victim.roseKills || 0) + 1; killer.roses = (killer.roses || 0) + gain; killer.roseKills = (killer.roseKills || 0) + 1; events.push({ type: "roses", player: killer.id, gained: gain, total: killer.roses, from: victim.id }); } /* FIX103_ROSES: roses come only from eliminations — the victim's rose-kills plus one for the suitor */
function rosesRoseKill(ns, victimId, killer, events) {
var ctx = rosesCtx(ns.map);
if (!ctx) return false;
var victim = playerById(ns, victimId);
if (!victim || !victim.alive) return false;
rosesGrantRoses(ns, victim, killer, events); /* FIX103_ROSES */
var s = ns.settings;
Object.keys(ns.terr).forEach(function (id) {
if (ns.terr[id].owner !== victimId) return;
if (ctx.markers[id]) ns.terr[id] = { owner: NEUTRAL_ID, units: 0 };
else ns.terr[id].owner = NEUTRAL_ID;
});
var reservesCaptured = 0, reservesLost = 0;
if (s.reserveCapture) {
reservesCaptured = victim.reserves || 0;
killer.reserves = (killer.reserves || 0) + reservesCaptured;
victim.reserves = 0;
} else {
reservesLost = victim.reserves || 0;
}
var bonus = s.elimBonus || 0;
var bonusCredited = bonus;
var cap = (s.maxReserves === undefined ? null : s.maxReserves);
if (cap !== null) {
var room = Math.max(0, cap - (killer.reserves || 0));
bonusCredited = Math.min(bonus, room);
}
killer.reserves = (killer.reserves || 0) + bonusCredited;
var cardsCaptured = 0;
if (s.cardCapture) {
cardsCaptured = victim.cards.length;
killer.cards = killer.cards.concat(victim.cards);
}
victim.cards = [];
victim.alive = false;
events.push({ type: "elimination", player: victimId, by: killer.id, via: "rose", bonus: bonusCredited, reservesCaptured: reservesCaptured, reservesLost: reservesLost, cardsCaptured: cardsCaptured });
return true;
}
function incomeFor(state, playerId) {
if (!playerById(state, playerId)) return 0;
if (state.snd) return 0; /* FIX100_SND_ENG: no reinforcements */
var defs = terrDefs(state.map);
var count = territoriesOf(state, playerId).filter(function (tid) {
return !(defs[tid] && defs[tid].seaLane && state.map.seaLaneIncome !== true);
}).length;
var inc = Math.max(
state.settings.incomeMin,
Math.floor(count / state.settings.incomeDivisor)
);
state.map.continents.forEach(function (c) {
if (!c.territories.length) return;
if (c.factory) return;
var held = c.territories.every(function (tid) {
return state.terr[tid] && state.terr[tid].owner === playerId;
});
if (held && !c.factory) inc += state.hz ? hzBonus(state, c) : c.bonus; /* FIX100_HOTZONE_ENG */
});
return inc;
}
/* R1 TIMEOUT (Tom 12-04, WarGear Turn-Timer): can the current player put even one unit anywhere right now?
   The engine's own place rule (placementDisabled, noPlacement, ceilings, phase). Read only by a clock-timeout endTurn. */
function anyPlaceableNow(state, playerId) {
for (var id in state.terr) {
if (state.terr[id].owner !== playerId) continue;
if (checkLegal(state, { type: "place", terr: id, n: 1 }).ok) return true;
}
return false;
}
function anyLegalPlacement(state, playerId) {
var defs = terrDefs(state.map);
for (var id in state.terr) {
var t = state.terr[id];
if (t.owner !== playerId) continue;
var d = defs[id];
if (d && d.noPlacement) continue;
if (d && typeof d.maxUnits === "number" && (ceilingMap(state.map) || rosesCapsOn(state)) && t.units >= d.maxUnits) continue; /* FIX99_ROSESPARITY */
return true;
}
return false;
}
function applyFactoryDeposits(ns, playerId, events) {
var defs = terrDefs(ns.map);
ns.map.continents.forEach(function (c) {
if (!c.factory || !c.territories.length) return;
var held = c.territories.every(function (tid) {
return ns.terr[tid] && ns.terr[tid].owner === playerId;
});
if (!held) return;
var f = ns.terr[c.factory];
if (!f || f.owner !== playerId) return;
var amount = c.bonus;
var def = defs[c.factory];
if (def && typeof def.maxUnits === "number" && ceilingMap(ns.map)) {
amount = Math.min(amount, Math.max(0, def.maxUnits - f.units));
}
if (amount <= 0) return;
f.units += amount;
events.push({ type: "factory", player: playerId, terr: c.factory, amount: amount, continent: c.id });
});
}
function applyIndicatorFlips(ns, events) {
var defs = terrDefs(ns.map);
ns.map.continents.forEach(function (c) {
if (!c.factory || c.factoryType !== "AutoCapture") return;
var def = defs[c.factory];
if (!def || def.maxUnits !== 1 || c.territories.length !== 1) return;
var holder = ns.terr[c.territories[0]] && ns.terr[c.territories[0]].owner;
if (!holder) return;
var ind = ns.terr[c.factory];
if (ind && ind.owner !== holder) {
ind.owner = holder;
ind.units = 1;
events.push({ type: "indicator", terr: c.factory, owner: holder });
}
});
}
function tradeValue(state) {
var vals = state.settings.cardValues;
var used = state.tradesUsed || 0;
var resetAt = state.map && state.map.cardResetAt;
if (typeof resetAt === "number" && vals.length > 1) {
var step0 = vals[1] - vals[0];
if (step0 > 0 && resetAt >= vals[0] && (resetAt - vals[0]) % step0 === 0) {
var cycle = (resetAt - vals[0]) / step0 + 1;
var pos = used % cycle;
return pos < vals.length ? vals[pos]
: vals[vals.length - 1] + step0 * (pos - vals.length + 1);
}
}
if (used < vals.length) return vals[used];
var step = vals.length > 1 ? vals[vals.length - 1] - vals[vals.length - 2] : 0;
return vals[vals.length - 1] + step * (used - vals.length + 1);
}
function findTrade(cards) {
if (!cards || cards.length < 3) return null;
var counts = {};
var wilds = 0;
var i, c;
for (i = 0; i < cards.length; i++) {
c = cards[i];
if (c === WILD) wilds++;
else counts[c] = (counts[c] || 0) + 1;
}
var suits = Object.keys(counts);
for (i = 0; i < suits.length; i++) {
if (counts[suits[i]] >= 3) return [suits[i], suits[i], suits[i]];
}
if (suits.length >= 3) return [suits[0], suits[1], suits[2]];
if (wilds > 0) {
var others = cards.filter(function (x) { return x !== WILD; });
if (others.length >= 2) return [others[0], others[1], WILD];
if (wilds >= 2 && others.length >= 1) return [others[0], WILD, WILD];
if (wilds >= 3) return [WILD, WILD, WILD];
}
return null;
}
function isCardTriple(cards) {
if (!Array.isArray(cards) || cards.length !== 3) return false;
for (var i = 0; i < 3; i++) if (typeof cards[i] !== "string") return false;
return true;
}
function isValidSet(cards, hand) {
if (!isCardTriple(cards) || !Array.isArray(hand)) return false;
var pool = hand.slice();
for (var i = 0; i < 3; i++) {
var j = pool.indexOf(cards[i]);
if (j < 0) return false;
pool.splice(j, 1);
}
if (cards.indexOf(WILD) >= 0) return true;
if (cards[0] === cards[1] && cards[1] === cards[2]) return true;
return cards[0] !== cards[1] && cards[1] !== cards[2] && cards[0] !== cards[2];
}
function removeCards(hand, set) {
var out = hand.slice();
set.forEach(function (v) {
var i = out.indexOf(v);
if (i >= 0) out.splice(i, 1);
});
return out;
}
function fail(reason) { return { ok: false, reason: reason }; }
var OK = { ok: true };
function checkLegal(state, action) {
if (!action || typeof action.type !== "string") return fail("missing action type");
if (gameOver(state)) return fail("game is over");
var cur = currentPlayer(state);
if (!cur || !cur.alive) return fail("no active player");
var s = state.settings;
var t;
var terrId = action.terr, fromId = action.from, toId = action.to;
if (terrId != null || fromId != null || toId != null) {
  if ((terrId != null && typeof terrId !== "string") ||
      (fromId != null && typeof fromId !== "string") ||
      (toId != null && typeof toId !== "string")) return fail("unknown territory");
  // Look up only the IDs this action supplied, without rebuilding a territory index.
  var territories = state.map.territories;
  for (var ti = 0; ti < territories.length; ti++) {
    var mapId = territories[ti].id;
    if (typeof mapId !== "string") {
      if (typeof mapId === "symbol") continue;
      mapId = String(mapId);
    }
    if (terrId === mapId) terrId = null;
    if (fromId === mapId) fromId = null;
    if (toId === mapId) toId = null;
    if (terrId == null && fromId == null && toId == null) break;
  }
  if (terrId != null || fromId != null || toId != null) return fail("unknown territory");
}
if (action.type !== "trade" && action.type !== "moveIn" && mustTradeNow(state)) return fail("hand at the card limit: trade a set first"); /* FIX100_CCPARITY */
if (state.snd) { var sndL = sndLegal(state, action, cur); if (sndL) return sndL; } /* FIX100_SND_ENG */
switch (action.type) {
case "place":
if (state.phase !== "place" && state.phase !== "attack") {
return fail("can only place during place/attack phase");
}
if (state.toPlace <= 0) return fail("no units to place");
t = state.terr[action.terr];
if (!t) return fail("unknown territory");
if (t.owner !== cur.id && !ccTeamMate(state, t.owner) && !teamMateOf(state, t.owner)) return fail("territory not owned by current player"); /* FIX100_CCPARITY: teamTransfer */
var tDefP = terrDefs(state.map)[action.terr];
if (tDefP && tDefP.placementDisabled) return fail("placement is disabled on this territory");
if (!Number.isInteger(action.n) || action.n < 1) return fail("n must be a positive integer");
if (action.n > state.toPlace) return fail("n exceeds units to place");
if (state.dom && state.dom.spawn > 0 && !domInZone(state, cur.id, action.terr) && action.n > state.toPlace - Math.min(state.dom.spawn, state.toPlace)) return fail("spawn units go on or next to your secured objectives"); /* FIX100_DOM_ENG PROPOSED */
var pdef = terrDefs(state.map)[action.terr];
if (pdef && pdef.noPlacement) return fail("reinforcements cannot be placed on this territory");
if (pdef && typeof pdef.maxUnits === "number" && (ceilingMap(state.map) || rosesCapsOn(state)) && t.units + action.n > pdef.maxUnits) { /* FIX99_ROSESPARITY */
return fail("territory unit ceiling reached");
}
return OK;
case "bank": /* FIX100_CCPARITY: keep unplaced units in reserve (WarGear max reserve units) */
if (!ccWG(state)) return fail("unknown action type: " + action.type);
if (state.phase !== "place" && state.phase !== "attack") return fail("can only keep reserves while placing");
if (state.toPlace <= 0) return fail("no units to place");
if (state.toPlace > ccBankRoom(state, cur)) return fail("over the reserve cap: place more units first");
if (state.dom && state.dom.spawn > 0) return fail("place your spawn units first"); /* FIX100_DOM_ENG PROPOSED */
return OK;
case "attack":
if (state.phase !== "attack") return fail("not in attack phase");
if (state.toPlace > 0) return fail("must place pending units before attacking");
var from = state.terr[action.from];
var to = state.terr[action.to];
if (!from || !to) return fail("unknown territory");
if (from.owner !== cur.id) return fail("attacking territory not owned by current player");
if (to.owner === cur.id) return fail("cannot attack own territory");
if (teamModeActive(state) && rulesRev(state) < TEAM_PLAY_REV) {
var targetOwner = playerById(state, to.owner);
if (targetOwner && targetOwner.team != null && targetOwner.team === cur.team) {
return fail("cannot attack a teammate");
}
}
if (state.truces) { var stt = truceActive(state, cur.id, to.owner); if (stt && stt.kind === "strict" && truceCovers(state, stt, action.from, action.to)) return fail(stt.scope ? "a strict truce covers the " + truceBorderName(state, stt) + " border" : "a strict truce is in force with this general"); }
if (!canAttack(state.map, action.from, action.to)) return fail("territories are not adjacent");
if (rosesWG(state)) { var rCtxL = rosesMapE(state.map); if (rCtxL && action.to === rCtxL.crownId && action.from !== rCtxL.mercId && !rCtxL.markers[action.from]) { var hmL = null; Object.keys(rCtxL.markers).forEach(function (mid) { if (rCtxL.markers[mid].territories.indexOf(action.from) >= 0) hmL = mid; }); if (!hmL) return fail("only a house marker, the Mercenaries, or a territory of one of your houses may attack the Crown"); if (state.terr[hmL].owner !== cur.id) return fail("attacking the Crown from a normal territory requires your house's marker"); if (!((cur.roses || 0) >= 1)) return fail("attacking the Crown from a normal territory costs 1 rose"); } } /* FIX103_ROSES */
if (from.units < 2) return fail("need at least 2 units to attack");
if (action.dice !== undefined && action.dice !== null) {
if (!Number.isInteger(action.dice) || action.dice < 1 || action.dice > 3) {
return fail("dice must be 1, 2 or 3");
}
if (action.dice > from.units - 1) return fail("dice exceeds attacking units");
}
return OK;
case "moveIn":
var lc = state.lastCapture;
if (!lc) return fail("no recent capture to reinforce");
var lf = state.terr[lc.from];
var lt = state.terr[lc.to];
if (!lf || !lt) return fail("capture territories missing");
if (lf.owner !== cur.id || lt.owner !== cur.id) return fail("capture no longer held");
if (!Number.isInteger(action.n) || action.n < 1) return fail("n must be a positive integer");
if (lf.units - action.n < 1) return fail("must leave at least 1 unit behind");
var mdef = terrDefs(state.map)[lc.to];
if (mdef && typeof mdef.maxUnits === "number" && (ceilingMap(state.map) || rosesCapsOn(state)) && lt.units + action.n > mdef.maxUnits) { /* FIX99_ROSESPARITY */
return fail("territory unit ceiling reached");
}
return OK;
case "fortify":
if (state.phase !== "fortify") return fail("not in fortify phase");
if (state.fortifiesUsed >= s.fortifyCount) return fail("fortify limit reached");
var ff = state.terr[action.from];
var ft = state.terr[action.to];
if (!ff || !ft) return fail("unknown territory");
if (action.from === action.to) return fail("from and to must differ");
if (ff.owner !== cur.id || (ft.owner !== cur.id && !ccTeamMate(state, ft.owner))) return fail("both territories must be owned by current player"); /* FIX100_CCPARITY: teamTransfer */
if (!Number.isInteger(action.n) || action.n < 1) return fail("n must be a positive integer");
if (ff.units - action.n < 1) return fail("must leave at least 1 unit behind");
var fdef = terrDefs(state.map)[action.to];
if (fdef && typeof fdef.maxUnits === "number" && (ceilingMap(state.map) || rosesCapsOn(state)) && ft.units + action.n > fdef.maxUnits) { /* FIX99_ROSESPARITY */
return fail("territory unit ceiling reached");
}
if (!canFortify(state.map, action.from, action.to)) {
return fail("fortify requires adjacent territories");
}
return OK;
case "trade":
if (state.phase !== "place" && state.phase !== "attack") {
return fail("can only trade during place/attack phase");
}
if (rulesRev(state) < 2) {
if (action.cards) {
if (!isValidSet(action.cards, cur.cards)) return fail("not a valid card set");
} else if (!findTrade(cur.cards)) return fail("no valid card set to trade");
return OK;
}
var overLimit = state.settings.handLimit !== null && state.settings.handLimit !== undefined
&& (cur.cards.length > state.settings.handLimit || (ccWG(state) && cur.cards.length >= state.settings.handLimit)); /* FIX100_CCPARITY: the window opens AT the limit */
var turnStartWindow = state.phase === "place" && !state.placedThisTurn;
var tillAttack = state.settings.tradeTillAttack === true; /* CARDS1 */
if (tillAttack) turnStartWindow = (state.phase === "place" || state.phase === "attack") && !state.attackedThisTurn;
if (!overLimit && !turnStartWindow) {
return fail(tillAttack ? "card sets may be traded only before your first attack or while over the hand limit" : "card sets may be traded only at turn start (before placing) or while over the hand limit");
}
if (action.cards) {
if (!isValidSet(action.cards, cur.cards)) return fail("not a valid card set");
} else if (!findTrade(cur.cards)) return fail("no valid card set to trade");
return OK;
case "endPhase":
if (state.phase === "place") {
if (state.toPlace > 0 && anyLegalPlacement(state, cur.id)) return fail("must place all units before ending place phase");
return OK;
}
if (state.phase === "attack") {
if (state.toPlace > 0 && anyLegalPlacement(state, cur.id)) return fail("must place pending units first");
return OK;
}
if (state.phase === "fortify") {
if (!s.backToAttack && !(rulesRev(state) >= FORTIFY_BACK_REV && !state.fortifiesUsed)) return fail("fortify is the last phase; use endTurn"); /* FIX99_FORTIFYBACK */
return OK;
}
return fail("unknown phase");
case "endTurn":
if (state.toPlace > 0 && anyLegalPlacement(state, cur.id) && !(action.reason === "timeout" && !anyPlaceableNow(state, cur.id))) return fail("must place all units before ending turn"); // R1 TIMEOUT: the clock discards units nowhere can take
return OK;
case "aid": case "aidConsent": return llCheck(state, action, cur); /* FIX100_LENDLEASE_ENG */
default:
return fail("unknown action type: " + action.type);
}
}
function isLegal(state, action) {
if (action && (action.type === "boot" || action.type === "abandon" || action.type === "surrender")) {
var p = playerById(state, action.player);
return !!p && p.alive && !state.winner && !state.winnerTeam;
}
if (isTruceAction(action)) return truceCheck(state, action).ok;
return checkLegal(state, action).ok;
}
function performTrade(ns, player, events, forced, chosen) {
var set = (chosen && isValidSet(chosen, player.cards)) ? chosen.slice() : findTrade(player.cards);
if (!set) return false;
var value = tradeValue(ns);
player.cards = removeCards(player.cards, set);
for (var i = 0; i < set.length; i++) ns.discard.push(set[i]);
ns.tradesUsed += 1;
ns.toPlace += value;
events.push({ type: "trade", player: player.id, cards: set.slice(), value: value, forced: !!forced });
return true;
}
function teamModeActive(ns) {
if (!ns.settings.teamplay) return false;
var seen = [];
for (var i = 0; i < ns.players.length; i++) {
var t = ns.players[i].team;
if (t === undefined || t === null) return false;
if (seen.indexOf(t) < 0) seen.push(t);
}
return seen.length >= 2;
}
/* FIX100_PARTNERS_ENG: Secret Partners (settings.partners === true only; a war without the key never reaches this code). */
var PTN_SALT = 0x9A12C0DE;
function ptnOn(settings, players) { return !!(settings && settings.partners === true && !settings.teamplay && players.length >= 4 && players.length <= 10 && players.length % 2 === 0 && players.every(function (p) { return p.team === undefined || p.team === null; })); }
function ptnDeal(players, rngState) {
var prng = makeRng((rngState ^ PTN_SALT) >>> 0);
var ids = prng.shuffle(players.map(function (p) { return p.id; }));
var out = {};
for (var i = 0; i + 1 < ids.length; i += 2) { out[ids[i]] = ids[i + 1]; out[ids[i + 1]] = ids[i]; }
return out;
}
function ptnCheck(st, evts) {
if (!st.pairs || st.players.length < 2) return false;
var alive = st.players.filter(function (p) { return p.alive; });
if (!alive.length) return false;
var a0 = alive[0].id, mate = st.pairs[a0];
if (mate === undefined) return false;
for (var i = 1; i < alive.length; i++) if (alive[i].id !== mate) return false;
var pair = st.players.filter(function (p) { return p.id === a0 || p.id === mate; }).map(function (p) { return p.id; });
var mover = st.players[st.turnIdx];
var w = mover && mover.alive && (mover.id === a0 || mover.id === mate) ? mover.id : a0;
st.winner = w;
st.winnerPair = pair;
evts.push({ type: "win", player: w, pair: pair.slice(), members: pair.slice() });
return true;
}
/* FIX100_DOM_ENG: Domination. settings.domination === 'score' on a map with map.objectives only; a war without the key never
   reaches this code. Observed, secured and scored at the start of each general's turn. No new event type. */
var DOM_TARGET_TEAM = 15, DOM_TARGET_FFA = 10, DOM_SPAWN = 2; /* Tom 12-07 "15 points dom" (team target) */
function domIds(map) {
var o = map && map.objectives;
if (!Array.isArray(o) || !o.length) return null;
var defs = terrDefs(map), seen = {}, out = [];
for (var i = 0; i < o.length; i++) {
var id = o[i] && typeof o[i] === "object" ? o[i].id : o[i];
if (typeof id !== "string" || !defs[id] || seen[id]) return null;
seen[id] = true; out.push(id);
}
return out;
}
function domOn(settings, map) {
if (!settings || settings.domination !== "score" || settings.partners === true) return false;
return map === undefined || !!domIds(map);
}
function domTeamsOf(settings, players) {
if (!settings || !settings.teamplay || !players || players.length < 2) return false;
var seen = [];
for (var i = 0; i < players.length; i++) { var t = players[i].team; if (t === undefined || t === null) return false; if (seen.indexOf(t) < 0) seen.push(t); }
return seen.length >= 2;
}
function domTarget(settings, teams) {
var t = settings && settings.domTarget;
if (typeof t === "number" && isFinite(t) && t === Math.floor(t) && t >= 1 && t <= 999) return t;
return teams ? DOM_TARGET_TEAM : DOM_TARGET_FFA;
}
function domDeal(map, players, settings) {
var teams = domTeamsOf(settings, players), ids = domIds(map);
var d = { v: "score", ids: ids, teams: teams, target: domTarget(settings, teams), score: {}, hold: {}, sec: {}, spawn: 0 };
players.forEach(function (p) { d.score[teams ? "team:" + p.team : p.id] = 0; });
ids.forEach(function (id) { d.hold[id] = null; d.sec[id] = false; });
return d;
}
function domClone(d) {
var o = { v: d.v, ids: d.ids.slice(), teams: d.teams, target: d.target, score: {}, hold: {}, sec: {}, spawn: d.spawn }, k;
for (k in d.score) o.score[k] = d.score[k];
for (k in d.hold) o.hold[k] = d.hold[k];
for (k in d.sec) o.sec[k] = d.sec[k];
return o;
}
function domKey(state, pid) {
var p = playerById(state, pid);
return (state.dom && state.dom.teams && p && p.team !== undefined && p.team !== null) ? "team:" + p.team : pid;
}
function domSide(state, pid) {
var p = playerById(state, pid);
if (!(state.dom && state.dom.teams) || !p) return [pid];
return state.players.filter(function (q) { return q.team === p.team; }).map(function (q) { return q.id; });
}
function domInZone(state, pid, tid) {
var d = state.dom; if (!d || !d.ids) return false;
var adj = null;
for (var i = 0; i < d.ids.length; i++) {
var id = d.ids[i];
if (!(d.sec[id] === true && d.hold[id] === pid && state.terr[id] && state.terr[id].owner === pid)) continue;
if (tid === id) return true;
if (!adj) adj = adjacency(state.map);
if (adj[id] && adj[id][tid]) return true;
}
return false;
}
function domTurnStart(ns, np, events) {
var d = ns.dom;
if (!d || !d.ids || gameOver(ns)) return false;
var i, id, o, inSide = {}, mine = 0, full = true;
domSide(ns, np.id).forEach(function (x) { inSide[x] = true; });
for (i = 0; i < d.ids.length; i++) {
id = d.ids[i]; o = ns.terr[id].owner;
if (d.hold[id] !== o) { d.hold[id] = o; d.sec[id] = false; }
else if (o === np.id && d.sec[id] !== true) d.sec[id] = true; /* seen held by np at an earlier turn start and still held */
}
for (i = 0; i < d.ids.length; i++) {
id = d.ids[i];
if (!(d.sec[id] === true && inSide[d.hold[id]] === true)) full = false;
if (d.sec[id] === true && d.hold[id] === np.id) mine++;
}
var key = domKey(ns, np.id);
d.score[key] = (d.score[key] || 0) + mine * (full ? 2 : 1);
d.spawn = DOM_SPAWN * mine;
if (d.score[key] < d.target) return false;
d.spawn = 0;
if (d.teams) {
ns.winnerTeam = np.team;
events.push({ type: "win", team: np.team, players: ns.players.filter(function (q) { return q.alive && q.team === np.team; }).map(function (q) { return q.id; }), objectives: true });
} else {
ns.winner = np.id;
events.push({ type: "win", player: np.id, objectives: true });
}
return true;
}
/* FIX100_SND_ENG: Search and Destroy (PROPOSED). settings.snd === true on a map with an snd block only; a war without the key never reaches this code. */
var SND_ROUNDS = 5, SND_CYCLES = 8;
function sndInt(v, lo, hi, dflt) { return (typeof v === "number" && isFinite(v) && Math.floor(v) === v && v >= lo && v <= hi) ? v : dflt; }
function sndOn(settings, players, map) {
if (!settings || settings.snd !== true || !settings.teamplay || !map || !map.snd || typeof map.snd !== "object") return false;
var c = map.snd, n = players.length;
if (!c.sites || !Array.isArray(c.atkSpawn) || !Array.isArray(c.defSpawn) || n < 2 || n > 10 || n % 2) return false;
var t0 = players[0].team, t1 = null, n0 = 0, n1 = 0;
for (var i = 0; i < n; i++) {
var t = players[i].team;
if (t === undefined || t === null) return false;
if (t === t0) n0++; else if (t1 === null || t === t1) { t1 = t; n1++; } else return false;
}
var mx = sndInt(c.maxTeam, 1, 5, 5);
return t1 !== null && n0 === n1 && n0 <= mx && n0 <= c.atkSpawn.length && n0 <= c.defSpawn.length;
}
function sndSiteOf(map, id) {
var s = map && map.snd && map.snd.sites;
if (!s || id == null) return null;
for (var k in s) if (s[k] === id) return k;
return null;
}
function sndClone(s) { return JSON.parse(JSON.stringify(s)); }
function sndTeamIs(st, p, ti) { return !!p && p.team === st.snd.teams[ti]; }
function sndInit(state) {
var P = state.players, st = state.settings, c = state.map.snd, t1 = null, i;
for (i = 0; i < P.length; i++) if (P[i].team !== P[0].team) { t1 = P[i].team; break; }
var tsz = P.filter(function (p) { return p.team === P[0].team; }).length;
var R = sndInt(st.sndRounds, 1, 9, sndInt(c.roundsBySize ? c.roundsBySize[tsz - 1] : undefined, 1, 9, sndInt(c.rounds, 1, 9, SND_ROUNDS))); /* best of R by team size (map), unless the war sets sndRounds */
if (R % 2 === 0) R++;
state.deck = []; state.discard = [];
P.forEach(function (p) { p.cards = []; p.reserves = 0; });
state.snd = { round: 0, rounds: R, need: (R + 1) / 2, cycles: sndInt(st.sndCycles, 2, 30, sndInt(c.cycles, 2, 30, SND_CYCLES)),
teams: [P[0].team, t1], wins: [0, 0], atk: 0, order: [], cyc: 0, bomb: { st: "none", at: null }, plant: null, over: null, out: {} };
var ev = [];
sndRoundStart(state, ev, false);
state.log = [{ type: "start", first: state.players[state.turnIdx].id }].concat(ev);
}
function sndRoundStart(ns, ev, handoff) {
var s = ns.snd, c = ns.map.snd, defs = terrDefs(ns.map);
s.round += 1;
s.key = ((ns.rngState >>> 0) ^ Math.imul(s.round, 0x9E3779B1)) >>> 0; /* per-round nonce for the attacking bots' site pick (attackers only; no draw from the rng) */
s.atk = s.round <= Math.max(1, Math.floor(s.rounds / 2)) ? 0 : 1;
var terr = {};
ns.map.territories.forEach(function (t) {
var g = c.garrison && typeof c.garrison[t.id] === "number" ? c.garrison[t.id] : (typeof c.neutral === "number" ? c.neutral : 1);
terr[t.id] = { owner: NEUTRAL_ID, units: Math.max(1, g) };
});
var teamSize = ns.players.length / 2;
var mem = [[], []];
ns.players.forEach(function (p, i) {
p.alive = !s.out[p.id]; p.cards = []; p.reserves = 0;
for (var ti = 0; ti < 2; ti++) if (p.team === s.teams[ti] && !s.out[p.id]) mem[ti].push(i);
});
[[s.atk, c.atkSpawn, c.atkUnits], [1 - s.atk, c.defSpawn, c.defUnits]].forEach(function (sd) {
var m = mem[sd[0]], tiles = sd[1].filter(function (id) { return !!defs[id]; }), k = m.length;
if (!k || !tiles.length) return;
var tot = Array.isArray(sd[2]) ? sd[2][Math.min(sd[2].length, teamSize) - 1] : sd[2]; /* a budget per team size, or one number */
var T = typeof tot === "number" && tot > 0 ? tot : 30; /* the team's budget, shared seat by seat (the first T % teamSize seats get one more) */
var cut = [0]; for (var cj = 0; cj < k; cj++) cut.push(cut[cj] + Math.floor(tiles.length / k) + (cj < tiles.length % k ? 1 : 0));
m.forEach(function (pi, j) {
var mine = tiles.slice(cut[j], cut[j + 1]);
if (!mine.length) return;
var per = Math.max(mine.length, Math.floor(T / teamSize) + (j < T % teamSize ? 1 : 0));
mine.forEach(function (id, q) { terr[id] = { owner: ns.players[pi].id, units: Math.floor(per / mine.length) + (q < per % mine.length ? 1 : 0) }; });
});
});
ns.terr = terr;
var order = [], A = mem[s.atk], D = mem[1 - s.atk];
for (var oi = 0; oi < Math.max(A.length, D.length); oi++) { if (oi < A.length) order.push(A[oi]); if (oi < D.length) order.push(D[oi]); }
s.order = order; s.cyc = 0; s.plant = null; s.over = null; s.bomb = { st: "none", at: null };
ns.turnIdx = order.length ? order[0] : 0;
ns.phase = "attack"; ns.toPlace = 0; ns.fortifiesUsed = 0; ns.lastCapture = null; ns.capturedThisTurn = false; ns.placedThisTurn = false; delete ns.attackedThisTurn; /* CARDS1 */
ev.push({ type: "sndRound", round: s.round, rounds: s.rounds, atkTeam: s.teams[s.atk], defTeam: s.teams[1 - s.atk] });
var np = ns.players[ns.turnIdx];
if (handoff) ev.push({ type: "turn", player: np.id });
ev.push({ type: "income", player: np.id, amount: 0, reservesConverted: 0 });
}
function sndBombSync(ns, ev) {
var s = ns.snd, b = s.bomb;
if (b.st !== "carried" && b.st !== "dropped") return;
var o = playerById(ns, ns.terr[b.at] && ns.terr[b.at].owner), atk = sndTeamIs(ns, o, s.atk);
if (b.st === "carried" && !atk) { b.st = "dropped"; ev.push({ type: "sndDrop", terr: b.at }); }
else if (b.st === "dropped" && atk) { b.st = "carried"; ev.push({ type: "sndPickup", team: s.teams[s.atk], terr: b.at, player: o.id }); }
}
function sndCheck(ns, ev) {
var s = ns.snd;
if (s.over) return;
for (var ti = 0; ti < 2; ti++) {
if (!ns.players.some(function (p) { return p.team === s.teams[ti] && !s.out[p.id]; })) { s.over = { win: 1 - ti, how: "forfeit" }; return; }
}
sndBombSync(ns, ev);
if (s.plant) {
var o = playerById(ns, ns.terr[s.plant.terr].owner);
if (sndTeamIs(ns, o, 1 - s.atk)) { s.over = { win: 1 - s.atk, how: "defuse", by: o.id }; return; }
}
var aliveA = ns.players.some(function (p) { return p.alive && p.team === s.teams[s.atk]; });
var aliveD = ns.players.some(function (p) { return p.alive && p.team === s.teams[1 - s.atk]; });
if (!aliveD) { s.over = { win: s.atk, how: "elim" }; return; }
if (!aliveA && !s.plant) s.over = { win: 1 - s.atk, how: "elim" };
}
function sndAutoDesignate(ns, cur, ev) {
var best = null;
ns.map.territories.forEach(function (t) { var c = ns.terr[t.id]; if (c && c.owner === cur.id && (!best || c.units > ns.terr[best].units)) best = t.id; });
if (!best) return;
ns.snd.bomb = { st: "carried", at: best };
ev.push({ type: "sndDesignate", team: ns.snd.teams[ns.snd.atk], terr: best, player: cur.id, auto: true });
}
function sndAdvance(ns, ev) {
var s = ns.snd;
if (s.over) return;
var cur = ns.players[ns.turnIdx];
if (s.bomb.st === "none" && sndTeamIs(ns, cur, s.atk) && cur.alive) sndAutoDesignate(ns, cur, ev);
var L = s.order.length, pos = s.order.indexOf(ns.turnIdx);
if (pos < 0) pos = 0;
for (var step = 1; step <= L; step++) {
var p = (pos + step) % L;
if (p === 0) { s.cyc++; if (ns.truces) truceRoundTick(ns, ev); /* TRUCEFIX1: a Search & Destroy cycle is a round for truces */ if (!s.plant && s.cyc >= s.cycles) { s.over = { win: 1 - s.atk, how: "clock" }; return; } }
if (s.plant && p === s.plant.pos) { s.over = { win: s.atk, how: "detonate" }; return; }
var pl = ns.players[s.order[p]];
if (pl && pl.alive && !s.out[pl.id]) {
ns.turnIdx = s.order[p]; ns.phase = "attack"; ns.fortifiesUsed = 0; ns.toPlace = 0; pl.reserves = 0;
ev.push({ type: "turn", player: pl.id });
ev.push({ type: "income", player: pl.id, amount: 0, reservesConverted: 0 });
return;
}
}
s.over = { win: 1 - s.atk, how: "elim" };
}
function sndRoundEnd(ns, ev) {
var s = ns.snd, o = s.over;
if (!o || gameOver(ns)) return;
s.over = null;
s.wins[o.win]++;
var e = { type: "sndRoundEnd", round: s.round, team: s.teams[o.win], side: o.win === s.atk ? "atk" : "def", how: o.how, atkTeam: s.teams[s.atk], wins: s.wins.slice() };
if (s.plant) { e.site = s.plant.site; e.terr = s.plant.terr; }
ev.push(e);
if (o.how === "forfeit" || s.wins[o.win] >= s.need) {
var wt = s.teams[o.win];
ns.winnerTeam = wt;
ev.push({ type: "win", team: wt,
players: ns.players.filter(function (p) { return p.team === wt && !s.out[p.id]; }).map(function (p) { return p.id; }),
members: ns.players.filter(function (p) { return p.team === wt; }).map(function (p) { return p.id; }) });
return;
}
sndRoundStart(ns, ev, true);
}
function sndLegal(state, action, cur) {
var s = state.snd, b = s.bomb, isAtk = sndTeamIs(state, cur, s.atk);
if (action.type === "designate") {
if (!isAtk) return fail("only the attacking team carries the bomb");
if (b.st !== "none") return fail("the bomb already has a carrier");
if (state.phase !== "attack" && state.phase !== "fortify") return fail("not now");
var t = state.terr[action.terr];
if (!t || t.owner !== cur.id) return fail("choose one of your own stacks");
return OK;
}
if (action.type === "plant") {
if (!isAtk || b.st !== "carried" || !state.terr[b.at] || state.terr[b.at].owner !== cur.id) return fail("you are not carrying the bomb");
if (!sndSiteOf(state.map, b.at)) return fail("the bomb must be on a bomb site");
if (state.phase !== "attack" && state.phase !== "fortify") return fail("not now");
return OK;
}
if (action.type === "fortify" && state.phase === "fortify" && state.terr[action.to] && state.terr[action.from] && state.terr[action.from].owner === cur.id) { /* team transfer: units may join a living teammate's stack */
var tmo = playerById(state, state.terr[action.to].owner);
if (tmo && tmo.id !== cur.id && tmo.alive && tmo.team === cur.team) {
var sbm = sndBombCheck(state, action, cur, isAtk, b); if (sbm) return sbm;
if (state.fortifiesUsed >= state.settings.fortifyCount) return fail("fortify limit reached");
if (action.from === action.to) return fail("from and to must differ");
if (!Number.isInteger(action.n) || action.n < 1) return fail("n must be a positive integer");
if (state.terr[action.from].units - action.n < 1) return fail("must leave at least 1 unit behind");
if (!canFortify(state.map, action.from, action.to)) return fail("fortify requires adjacent territories");
return OK;
}
}
return sndBombCheck(state, action, cur, isAtk, b);
}
function sndBombCheck(state, action, cur, isAtk, b) {
if (action.bomb !== undefined && action.bomb !== null && action.bomb !== false) {
if (action.bomb !== true) return fail("bomb must be true or false");
if (action.type !== "attack" && action.type !== "fortify" && action.type !== "moveIn") return fail("the bomb moves only with an attack, a move-in or a fortify");
if (!isAtk || b.st !== "carried") return fail("you are not carrying the bomb");
var src = action.type === "moveIn" ? (state.lastCapture && state.lastCapture.from) : action.from;
if (src !== b.at) return fail("the bomb is not on that stack");
}
return null;
}
function sndApply(ns, action, cur, ev) {
var s = ns.snd;
if (action.type === "designate") {
s.bomb = { st: "carried", at: action.terr };
ns.lastCapture = null;
ev.push({ type: "sndDesignate", team: s.teams[s.atk], terr: action.terr, player: cur.id });
return;
}
var site = sndSiteOf(ns.map, s.bomb.at);
s.plant = { site: site, terr: s.bomb.at, pos: s.order.indexOf(ns.turnIdx), by: cur.id };
s.bomb = { st: "planted", at: s.plant.terr };
ns.lastCapture = null;
ev.push({ type: "sndPlant", site: site, terr: s.plant.terr, player: cur.id });
}
function sndAfter(ns, action, cur, ev) {
var s = ns.snd, b = s.bomb;
if (action.bomb === true && !s.over && !gameOver(ns) && b.st === "carried") {
var from = null, to = null, lc = ns.lastCapture;
if (action.type === "attack") { if (lc && lc.from === action.from && lc.to === action.to) { from = action.from; to = action.to; } }
else if (action.type === "moveIn") { if (lc) { from = lc.from; to = lc.to; } }
else if (action.type === "fortify") { from = action.from; to = action.to; }
if (from !== null && b.at === from) { b.at = to; ev.push({ type: "sndBomb", team: s.teams[s.atk], from: from, to: to, player: cur.id }); }
}
if (s.over) sndRoundEnd(ns, ev);
}
function sndView(copy, state, pid) {
var s = copy.snd, p = pid != null ? playerById(state, pid) : null;
if (state.settings.sndScore === false) { /* score between rounds turned off at war creation: no running score in any seat's view until the war ends */
delete s.wins;
copy.log = copy.log.map(function (e) { if (!e || e.type !== "sndRoundEnd" || e.wins === undefined) return e; var o = {}; for (var k in e) if (k !== "wins") o[k] = e[k]; return o; });
}
if (p && p.team === s.teams[s.atk]) return;
if (s.bomb.st === "carried" || s.bomb.st === "none") s.bomb = { st: "hidden", at: null };
delete s.key;
var vt = p ? p.team : undefined;
copy.log = copy.log.filter(function (e) { return !(e && (e.type === "sndBomb" || e.type === "sndDesignate" || e.type === "sndPickup") && (vt === undefined || e.team !== vt)); });
}
/* FIX100_LENDLEASE_ENG: Lend-Lease (settings.lendLease === true only; a war without the key never reaches this code). */
var LL_CAP_DIV = 2; /* PROPOSED: a gift is at most half the giver's current income */
function llOn(settings, players) { return !!(settings && settings.lendLease === true && settings.partners !== true && !settings.teamplay && players.length >= 3 && players.length <= 10 && players.every(function (p) { return p.team === undefined || p.team === null; })); }
function llCap(state, pid) { return state && state.aidConsent ? Math.floor(incomeFor(state, pid) / LL_CAP_DIV) : 0; }
function llCheck(state, action, cur) {
if (!state.aidConsent) return fail("unknown action type: " + action.type);
var i;
if (action.type === "aidConsent") {
var ds = action.donors;
if (!Array.isArray(ds) || ds.length > state.players.length - 1) return fail("donors must be a list of generals");
var seen = {};
for (i = 0; i < ds.length; i++) {
var dp = typeof ds[i] === "string" ? playerById(state, ds[i]) : null;
if (!dp || dp.id === cur.id) return fail("donors must be other generals");
if (seen[dp.id]) return fail("a general is listed twice");
seen[dp.id] = true;
}
return OK;
}
if (state.phase !== "fortify") return fail("aid is sent in the fortify phase");
if (state.aidUsed) return fail("aid already sent this turn");
var f = state.terr[action.from], t = state.terr[action.to];
if (!f || !t) return fail("unknown territory");
if (f.owner !== cur.id) return fail("aid must come from your own territory");
var rp = playerById(state, t.owner);
if (!rp || rp.id === cur.id || !rp.alive) return fail("aid goes to another general's territory");
if ((state.aidConsent[rp.id] || []).indexOf(cur.id) < 0) return fail("that general does not accept aid from you");
if (!Number.isInteger(action.n) || action.n < 1) return fail("n must be a positive integer");
if (f.units - action.n < 1) return fail("must leave at least 1 unit behind");
if (action.n > llCap(state, cur.id)) return fail("over the aid limit this turn");
var ldef = terrDefs(state.map)[action.to];
if (ldef && typeof ldef.maxUnits === "number" && (ceilingMap(state.map) || rosesCapsOn(state)) && t.units + action.n > ldef.maxUnits) return fail("territory unit ceiling reached");
if (!canFortify(state.map, action.from, action.to)) return fail("aid goes to a bordering territory");
return OK;
}
function llApply(ns, action, cur, events) {
if (action.type === "aidConsent") {
var want = {}; action.donors.forEach(function (d) { want[d] = true; });
var list = ns.players.filter(function (p) { return want[p.id]; }).map(function (p) { return p.id; });
ns.aidConsent[cur.id] = list;
events.push({ type: "aidConsent", player: cur.id, donors: list.slice() });
return;
}
var f = ns.terr[action.from], t = ns.terr[action.to];
var rid = t.owner;
f.units -= action.n;
t.units += action.n;
ns.aidUsed = true;
ns.lastCapture = null;
events.push({ type: "aid", player: cur.id, recipient: rid, from: action.from, to: action.to, n: action.n });
}
/* FIX100_HOTZONE_ENG: Hot Zone. settings.hotZone (the multiplier) only; a war without the key never reaches this code.
   One continent per round pays its bonus x mult, from a public schedule dealt on a side stream. */
var HZ_SALT = 0x407A0E5E;
var HZ_FROM_DEFAULT = 2; /* Tom 12-07 ruling: the schedule starts at round 2, so round 1 (the dealt board) pays nothing extra */
function hzOn(settings) { var m = settings && settings.hotZone; return typeof m === "number" && isFinite(m) && m === Math.floor(m) && m >= 2 && m <= 10; }
function hzDeal(map, rngState, settings) {
var hrng = makeRng((rngState ^ HZ_SALT) >>> 0);
var idx = [];
map.continents.forEach(function (c, ci) { if (c.territories.length && !c.factory && typeof c.bonus === "number" && c.bonus > 0) idx.push(ci); });
hrng.shuffle(idx);
var f = settings.hotZoneFrom;
var from = (typeof f === "number" && isFinite(f) && f === Math.floor(f) && f >= 1 && f <= 50) ? f : HZ_FROM_DEFAULT;
return { order: idx, round: 1, mult: settings.hotZone, from: from };
}
function hzContinent(state, round) {
var h = state && state.hz; if (!h || !h.order || !h.order.length) return -1;
var r = (typeof round === "number") ? round : h.round;
if (r < h.from) return -1;
return h.order[(r - h.from) % h.order.length];
}
function hzBonus(state, c) {
var hi = hzContinent(state);
return (hi >= 0 && state.map.continents[hi] === c) ? c.bonus * state.hz.mult : c.bonus;
}
function checkWinner(ns, events) {
if (gameOver(ns)) return;
if (ns.snd) { sndCheck(ns, events); return; } /* FIX100_SND_ENG */
if (ns.contracts) {
for (var cwi = 0; cwi < events.length; cwi++) {
var cwe = events[cwi];
if (cwe && cwe.type === "elimination" && cwe.by && ns.contracts[cwe.by] === cwe.player) {
ns.winner = cwe.by;
events.push({ type: "win", player: cwe.by, contract: cwe.player });
return;
}
}
}
if (ns.pairs && ptnCheck(ns, events)) return; /* FIX100_PARTNERS_ENG */
var alive = ns.players.filter(function (p) { return p.alive; });
if (teamModeActive(ns)) {
if (ns.players.length > 1 && alive.length > 0) {
var wt = alive[0].team;
var one = alive.every(function (p) { return p.team === wt; });
if (one) {
ns.winnerTeam = wt;
events.push({
type: "win", team: wt,
players: alive.map(function (p) { return p.id; }),
members: ns.players.filter(function (p) { return p.team === wt; })
.map(function (p) { return p.id; })
});
}
}
return;
}
if (alive.length === 1 && ns.players.length > 1) {
ns.winner = alive[0].id;
events.push({ type: "win", player: ns.winner });
}
}
function checkElimination(ns, victimId, killer, events) {
var victim = playerById(ns, victimId);
if (!victim || !victim.alive) return;
if (territoriesOf(ns, victimId).length > 0) return;
rosesGrantRoses(ns, victim, killer, events); /* FIX103_ROSES */
victim.alive = false;
var reservesCaptured = 0;
var reservesLost = 0;
var cap = ns.settings.maxReserves;
var capped = !(cap === null || cap === undefined);
if (ns.settings.reserveCapture) {
var room = capped ? Math.max(0, cap - killer.reserves) : victim.reserves;
reservesCaptured = Math.min(victim.reserves, room);
reservesLost = victim.reserves - reservesCaptured;
killer.reserves += reservesCaptured;
victim.reserves = 0;
}
var cardsCaptured = 0;
if (ns.settings.cardCapture) {
cardsCaptured = victim.cards.length;
killer.cards = killer.cards.concat(victim.cards);
victim.cards = [];
}
var bonusCredited = ns.settings.elimBonus;
var bonusLost = 0;
if (capped) {
var bonusRoom = Math.max(0, cap - killer.reserves);
bonusCredited = Math.min(bonusCredited, bonusRoom);
bonusLost = ns.settings.elimBonus - bonusCredited;
}
killer.reserves += bonusCredited;
events.push({
type: "elimination", player: victimId, by: killer.id,
bonus: bonusCredited,
reservesCaptured: reservesCaptured,
reservesLost: reservesLost,
cardsCaptured: cardsCaptured
});
var ccOver = ccWG(ns) ? reservesLost + bonusLost : 0; /* FIX100_CCPARITY: over the reserve cap -> placed now, never lost */
if (ccOver > 0) {
ns.toPlace += ccOver;
events[events.length - 1].placeNow = ccOver;
events.push({ type: "reservesToPlace", player: killer.id, amount: ccOver, maxReserves: ns.settings.maxReserves });
} else if (reservesLost + bonusLost > 0) {
events.push({
type: "reservesOverflow", player: killer.id,
amount: reservesLost + bonusLost, maxReserves: ns.settings.maxReserves
});
}
applyIndicatorFlips(ns, events);
}
function applyExit(state, action, kind) {
var flag = kind === "abandon" ? "abandoned" : kind === "surrender" ? "surrendered" : "booted";
var pid = action.player;
function err(reason) { return { state: state, events: [{ type: "error", reason: reason, action: kind }] }; }
var idx = -1, i;
for (i = 0; i < state.players.length; i++) if (state.players[i].id === pid) idx = i;
if (idx < 0) return err(kind + ": no such player " + JSON.stringify(pid));
if (!state.players[idx].alive) return err(kind + ": player " + pid + " is not alive");
if (state.winner || state.winnerTeam) return err(kind + ": game is over");
var clone = JSON.parse(JSON.stringify(state, function (k, v) { return k === "map" ? undefined : v; }));
clone.map = state.map;
var p = clone.players[idx];
var terrCount = 0;
for (var id in clone.terr) {
if (clone.terr[id].owner === pid) { clone.terr[id].owner = "neutral"; terrCount++; }
}
var cardsRemoved = p.cards.length;
p.cards = [];
var events = [{ type: kind, player: pid, territories: terrCount, cardsRemoved: cardsRemoved }];
if (clone.snd) clone.snd.out[pid] = true; /* FIX100_SND_ENG: gone for the match, never revived at a round reset */
function mirrorCheckWinner(st, evts) {
if (st.winner || st.winnerTeam) return;
if (st.snd) { sndCheck(st, evts); sndRoundEnd(st, evts); return; } /* FIX100_SND_ENG */
if (st.pairs && ptnCheck(st, evts)) return; /* FIX100_PARTNERS_ENG */
var alive = st.players.filter(function (pl) { return pl.alive; });
var teamMode = !!st.settings.teamplay && st.players.length > 1 &&
st.players.every(function (pl) { return pl.team !== undefined && pl.team !== null; }) &&
new Set(st.players.map(function (pl) { return pl.team; })).size >= 2;
if (teamMode) {
if (alive.length > 0 && alive.every(function (pl) { return pl.team === alive[0].team; })) {
var wt = alive[0].team;
st.winnerTeam = wt;
evts.push({
type: "win", team: wt,
players: alive.map(function (pl) { return pl.id; }),
members: st.players.filter(function (pl) { return pl.team === wt; }).map(function (pl) { return pl.id; })
});
}
} else if (alive.length === 1 && st.players.length > 1) {
st.winner = alive[0].id;
evts.push({ type: "win", player: st.winner });
}
}
if (state.turnIdx === idx) {
clone.toPlace = 0;
clone.capturedThisTurn = false;
var r = applyActionRaw(clone, { type: "endTurn" });
if ((r.events || []).some(function (e) { return e && e.type === "error"; })) {
return err(kind + ": turn advance failed: " + JSON.stringify(r.events));
}
var out = r.state;
var op = null;
for (i = 0; i < out.players.length; i++) if (out.players[i].id === pid) op = out.players[i];
op.alive = false;
op[flag] = true;
var allEvents = events.concat(r.events);
mirrorCheckWinner(out, allEvents);
var winTail = allEvents.slice(1 + r.events.length);
out.log = clone.log.concat([events[0]], r.events, winTail);
return { state: out, events: allEvents };
}
p.alive = false;
p[flag] = true;
mirrorCheckWinner(clone, events);
for (i = 0; i < events.length; i++) clone.log.push(events[i]);
return { state: clone, events: events };
}
function applyActionRaw(state, action) {
var chk = checkLegal(state, action);
if (!chk.ok) {
return {
state: state,
events: [{ type: "error", reason: chk.reason, action: action && action.type }]
};
}
var ns = cloneState(state);
var events = [];
var cur = ns.players[ns.turnIdx];
var rng = makeRng(ns.rngState);
var i;
function finishTurn() {
rosesCrownReset(ns, events);
var lim = ns.settings.handLimit;
var underLimit = (lim === null || lim === undefined) || cur.cards.length < lim;
if (ns.capturedThisTurn && underLimit) {
if (ns.deck.length === 0 && ns.discard.length > 0) {
ns.deck = rng.shuffle(ns.discard.slice());
ns.discard = [];
events.push({ type: "reshuffle", player: cur.id, count: ns.deck.length });
}
if (ns.deck.length > 0) {
var card = ns.deck.pop();
cur.cards.push(card);
events.push({ type: "draw", player: cur.id, card: card });
}
}
ns.capturedThisTurn = false;
ns.placedThisTurn = false; delete ns.attackedThisTurn; /* CARDS1 */
ns.lastCapture = null;
checkWinner(ns, events);
if (!gameOver(ns) && rosesElimOn(ns)) rosesLandlessSweep(ns, events); /* FIX100_ROSESELIM */
if (ns.truces && ns.truces.length && ns.settings.truceTurns === true && !gameOver(ns)) truceTurnTick(ns, cur.id, events); /* TRUCETURNS */
if (ns.snd && !gameOver(ns)) sndAdvance(ns, events); /* FIX100_SND_ENG: round order, round clock, fuse */
else if (!gameOver(ns)) {
var next = ns.turnIdx;
do { next = (next + 1) % ns.players.length; } while (!ns.players[next].alive);
if (ns.truces && next <= ns.turnIdx) truceRoundTick(ns, events);
if (ns.hz && next <= ns.turnIdx) ns.hz.round += 1; /* FIX100_HOTZONE_ENG: the order wrapped = a new round */
ns.turnIdx = next;
ns.phase = "place";
ns.fortifiesUsed = 0;
var np = ns.players[next];
if (ns.aidConsent) ns.aidUsed = false; /* FIX100_LENDLEASE_ENG */
if (ns.dom && domTurnStart(ns, np, events)) { ns.toPlace = 0; return; } /* FIX100_DOM_ENG: observe, secure, score at the start of the turn, before income */
if (ns.delivered && prsOn(ns.settings) && prsTurnStart(ns, np, events)) return; /* FIX100_SANTA_ENG: deliveries as the turn starts */
rosesTurnStart(ns, np, events);
var duelOpening = inventionDuelFirstTurn(ns, np.id);
var inc = duelOpening ? 5 : incomeFor(ns, np.id);
if (!duelOpening) applyFactoryDeposits(ns, np.id, events);
applyIndicatorFlips(ns, events);
var converted = np.reserves;
np.reserves = 0;
var seatBonusGiven = 0;
var sbK = ns.settings.seatBonus || 0;
if (sbK > 0 && ns.players.length > 2) {
var begun = ns.log.some(function (e) { return e.type === "income" && e.player === np.id; });
if (!begun) seatBonusGiven = sbK;
}
ns.toPlace = inc + converted + seatBonusGiven;
events.push({ type: "turn", player: np.id });
var incEvent = { type: "income", player: np.id, amount: inc, reservesConverted: converted };
if (seatBonusGiven > 0) incEvent.seatBonus = seatBonusGiven;
if (ns.dom && ns.dom.spawn > 0) { ns.toPlace += ns.dom.spawn; incEvent.domSpawn = ns.dom.spawn; } /* FIX100_DOM_ENG: spawn at secured objectives */
events.push(incEvent);
}
}
switch (action.type) {
case "place": {
var t = ns.terr[action.terr];
t.units += action.n;
ns.toPlace -= action.n;
if (ns.dom && ns.dom.spawn > 0) { if (domInZone(ns, cur.id, action.terr)) ns.dom.spawn = Math.max(0, ns.dom.spawn - action.n); if (ns.dom.spawn > ns.toPlace) ns.dom.spawn = ns.toPlace; } /* FIX100_DOM_ENG */
ns.placedThisTurn = true;
ns.lastCapture = null;
events.push({ type: "place", player: cur.id, terr: action.terr, n: action.n });
break;
}
case "attack": {
var fromT = ns.terr[action.from];
var toT = ns.terr[action.to];
var defenderId = toT.owner;
if (ns.settings.tradeTillAttack === true) ns.attackedThisTurn = true; /* CARDS1: the first attack closes the trade window */
var toGarrisonBefore = toT.units; /* FIX178_INVCAP: the target's garrison when this attack began (the assimilation base if a capital falls) */
if (ns.truces) {
var sbt = truceActive(ns, cur.id, defenderId);
if (sbt && sbt.kind === "soft" && truceCovers(ns, sbt, action.from, action.to)) {
ns.truces = ns.truces.filter(function (x) { return x.id !== sbt.id; });
events.push({ type: "oathbreak", id: sbt.id, player: cur.id, partner: defenderId });
}
}
if (!ns.atkSeen) ns.atkSeen = {};
if (!ns.atkSeen[cur.id]) ns.atkSeen[cur.id] = {};
ns.atkSeen[cur.id][action.to] = true; /* FIX107_FOGREVEAL: fighting a territory reveals its strength to the attacker */
var rCtxAtk = rosesWG(ns) ? rosesMapE(ns.map) : null; /* FIX103_ROSES */if (rCtxAtk && action.to === rCtxAtk.crownId && action.from !== rCtxAtk.mercId && !rCtxAtk.markers[action.from]) { cur.roses = Math.max(0, (cur.roses || 0) - 1); events.push({ type: "roseSpent", player: cur.id, terr: action.from, left: cur.roses }); } /* FIX103_ROSES */
var atkDice = (action.dice === undefined || action.dice === null)
? Math.min(3, fromT.units - 1)
: action.dice;
var defDice = Math.min(2, toT.units);
var atkRolls = [];
var defRolls = [];
var bd = battleDice(ns.map, action.from, action.to, ns.settings);
for (i = 0; i < atkDice; i++) atkRolls.push(1 + rng.int(bd.atkSides));
for (i = 0; i < defDice; i++) defRolls.push(1 + rng.int(bd.defSides));
atkRolls.sort(function (a, b) { return b - a; });
defRolls.sort(function (a, b) { return b - a; });
var atkLoss = 0;
var defLoss = 0;
var atkMod = bd.atkMod;
var defMod = bd.defMod;
var pairs = Math.min(atkDice, defDice);
for (i = 0; i < pairs; i++) {
if (atkRolls[i] + atkMod > defRolls[i] + defMod) defLoss++;
else atkLoss++;
}
var lk100 = luck100Of(ns.settings), lk100Dice = null; /* FIX100_LUCK: blend, then weighted-random rounding on the war's RNG */
if (lk100 > 0 && pairs > 0) {
var lk100W = luck100Wins(atkDice, defDice, bd.atkSides, bd.defSides, atkMod, defMod);
var lk100D = 100 * lk100W.N, lk100X = (100 - lk100) * defLoss * lk100W.N + lk100 * lk100W.W;
var lk100Q = Math.floor(lk100X / lk100D), lk100R = lk100X - lk100Q * lk100D;
if (lk100R < 0) { lk100Q--; lk100R += lk100D; } else if (lk100R >= lk100D) { lk100Q++; lk100R -= lk100D; }
lk100Dice = { blend: lk100, atkLoss: atkLoss, defLoss: defLoss };
defLoss = lk100Q + (rng.int(lk100D) < lk100R ? 1 : 0);
atkLoss = pairs - defLoss;
}
var bomb = isArtilleryOnly(ns.map, action.from, action.to);
if (bomb && defLoss > 0) defLoss = Math.min(defLoss, Math.max(0, toT.units - 1));
fromT.units -= atkLoss;
toT.units -= defLoss;
var captured = toT.units <= 0;
var battleEvent = {
type: "battle", player: cur.id, from: action.from, to: action.to,
atkRolls: atkRolls, defRolls: defRolls,
atkLoss: atkLoss, defLoss: defLoss, captured: captured
};
if (atkMod) battleEvent.atkMod = atkMod;
if (defMod) battleEvent.defMod = defMod;
if (bd.atkSides !== 6) battleEvent.atkSides = bd.atkSides;
if (bd.defSides !== 6) battleEvent.defSides = bd.defSides;
if (bomb) battleEvent.bombardment = true;
if (lk100Dice) battleEvent.luck = lk100Dice; /* FIX100_LUCK */
events.push(battleEvent);
if (captured) {
var moveInN = atkDice;
var toDef = terrDefs(ns.map)[action.to];
if (toDef && typeof toDef.maxUnits === "number" && (ceilingMap(ns.map) || rosesCapsOn(ns)) && moveInN > toDef.maxUnits) moveInN = toDef.maxUnits; /* FIX99_ROSESPARITY */
toT.owner = cur.id;
toT.units = moveInN;
fromT.units -= moveInN;
ns.capturedThisTurn = true;
ns.lastCapture = { from: action.from, to: action.to };
events.push({
type: "capture", player: cur.id,
from: action.from, to: action.to, moveIn: moveInN
});
var rCtxA = rosesCtx(ns.map);
if (rCtxA && action.to === rCtxA.crownId) events.push({ type: "crownTaken", player: cur.id, terr: action.to });
if (defenderId !== NEUTRAL_ID) {
var hidCapFall = false; /* FIX178_INVCAP: the Hidden Capitals fall, when it fires, owns this capture */
if (ns.capitals && ns.capitals[defenderId] === action.to) {
hidCapFall = true;
var capN = 0;
for (var cfid in ns.terr) { var cfc = ns.terr[cfid]; if (cfc.owner === defenderId) { cfc.owner = NEUTRAL_ID; cfc.units = Math.ceil(cfc.units / 2); capN++; } }
events.push({ type: "capitalFall", mode: "hidden", player: defenderId, by: cur.id, terr: action.to, neutral: capN });
}
var roseKill = false;
if (rCtxA) {
var toDefA = rCtxA.defs[action.to];
if (toDefA && typeof toDefA.capitalSeat === "number") roseKill = rosesRoseKill(ns, defenderId, cur, events);
}
if (!roseKill && rCtxA && rosesElimOn(ns) && rosesLandOf(ns, defenderId) === 0) roseKill = rosesLandlessElim(ns, defenderId, cur, events); /* FIX100_ROSESELIM */
if (!roseKill && !hidCapFall && inventionCapitalOn(ns)) { var invCtxF = inventionCtxE(ns.map); if (invCtxF && invCtxF.capitals[action.to]) inventionCapitalFall(ns, defenderId, cur, events, action.to, toGarrisonBefore); } /* FIX178_INVCAP */
if (!roseKill) checkElimination(ns, defenderId, cur, events);
}
checkWinner(ns, events);
} else {
ns.lastCapture = null;
}
break;
}
case "moveIn": {
var lc = ns.lastCapture;
var mf = ns.terr[lc.from];
var mt = ns.terr[lc.to];
mf.units -= action.n;
mt.units += action.n;
events.push({ type: "moveIn", player: cur.id, from: lc.from, to: lc.to, n: action.n });
break;
}
case "fortify": {
var ff = ns.terr[action.from];
var ft = ns.terr[action.to];
ff.units -= action.n;
ft.units += action.n;
ns.fortifiesUsed += 1;
ns.lastCapture = null;
events.push({ type: "fortify", player: cur.id, from: action.from, to: action.to, n: action.n });
if (ns.settings.fortifyCount > 0 && ns.fortifiesUsed >= ns.settings.fortifyCount && !ns.settings.backToAttack) { /* FIX103_ROSES: back-to-attack boards keep the turn after the last fortify */
finishTurn();
}
break;
}
case "trade": {
performTrade(ns, cur, events, false, action.cards);
break;
}
case "bank": { /* FIX100_CCPARITY */
var kept = ns.toPlace;
cur.reserves = (cur.reserves || 0) + kept;
ns.toPlace = 0;
ns.lastCapture = null;
events.push({ type: "bank", player: cur.id, n: kept });
if (ns.phase === "place") {
ns.phase = "attack";
events.push({ type: "phase", player: cur.id, phase: "attack" });
}
break;
}
case "endPhase": {
ns.lastCapture = null;
if (ns.toPlace > 0) {
events.push({ type: "unplaced", player: cur.id, amount: ns.toPlace });
ns.toPlace = 0;
if (ns.dom) ns.dom.spawn = 0; /* FIX100_DOM_ENG */
}
if (ns.phase === "place") {
ns.phase = "attack";
events.push({ type: "phase", player: cur.id, phase: "attack" });
} else if (ns.phase === "attack") {
ns.phase = "fortify";
if (rulesRev(ns) < 2) ns.fortifiesUsed = 0;
events.push({ type: "phase", player: cur.id, phase: "fortify" });
} else if (ns.phase === "fortify") {
ns.phase = "attack";
events.push({ type: "phase", player: cur.id, phase: "attack" });
}
break;
}
case "designate": case "plant": { sndApply(ns, action, cur, events); break; } /* FIX100_SND_ENG (checkLegal admits these only in an S&D war) */
case "aid": case "aidConsent": { llApply(ns, action, cur, events); break; } /* FIX100_LENDLEASE_ENG */
case "endTurn": {
if (ns.toPlace > 0) {
events.push({ type: "unplaced", player: cur.id, amount: ns.toPlace });
}
finishTurn();
break;
}
}
if (ns.snd) sndAfter(ns, action, cur, events); /* FIX100_SND_ENG: the bomb rides with the move; a decided round is scored and reset */
ns.rngState = rng.s;
ns.log = ns.log.concat(events);
return { state: ns, events: events };
}
function applyAction(state, action) {
var res;
if (action && action.type === "boot") res = applyExit(state, action, "boot");
else if (action && action.type === "abandon") res = applyExit(state, action, "abandon");
else if (action && action.type === "surrender") res = applyExit(state, action, "surrender");
else res = isTruceAction(action) ? applyTruce(state, action) : applyActionRaw(state, action);
if (res.state !== state) trucesLastTwo(res.state);
return res;
}
function viewFor(state, playerId) {
var copy = cloneState(state);
if (copy.truces) {
copy.truces = copy.truces.filter(function (t) { return truceParty(t, playerId); });
copy.log = copy.log.filter(function (e) { return !TRUCE_EVENTS[e.type] || (playerId != null && (e.player === playerId || e.partner === playerId)); });
}
if (copy.contracts && !gameOver(state)) { var asnOwn = {}; if (playerId != null && copy.contracts[playerId] !== undefined) asnOwn[playerId] = copy.contracts[playerId]; copy.contracts = asnOwn; }
if (copy.delivered && !gameOver(state)) { var dlvOwn = {}; if (playerId != null && copy.delivered[playerId]) dlvOwn[playerId] = copy.delivered[playerId].slice(); copy.delivered = dlvOwn; } /* FIX100_SANTA_ENG: own deliveries only until the war ends */
if (copy.capitals && !gameOver(state)) { var capOwnV = {}; if (playerId != null && copy.capitals[playerId] !== undefined) capOwnV[playerId] = copy.capitals[playerId]; copy.capitals = capOwnV; }
if (copy.pairs && !gameOver(state)) { var ptnOwn = {}, ptnM = playerId != null ? copy.pairs[playerId] : undefined; if (ptnM !== undefined) { ptnOwn[playerId] = ptnM; ptnOwn[ptnM] = playerId; } copy.pairs = ptnOwn; } /* FIX100_PARTNERS_ENG: own pair only until the war ends */
if (copy.aidConsent && !gameOver(state)) { var llV = {}; for (var llR in copy.aidConsent) { var llL = copy.aidConsent[llR]; if (llR === playerId) llV[llR] = llL.slice(); else if (playerId != null && llL.indexOf(playerId) >= 0) llV[llR] = [playerId]; } copy.aidConsent = llV; copy.log = copy.log.filter(function (e) { return !(e && e.type === "aidConsent" && e.player !== playerId); }); } /* FIX100_LENDLEASE_ENG: consent is private to the two generals */
if (copy.dom && !gameOver(state)) { var domK = playerId != null ? domKey(state, playerId) : null, domS = {}, domAll = state.settings.domOpen === true && copy.dom.teams === true; for (var domX in copy.dom.score) if (domAll || domX === domK) domS[domX] = copy.dom.score[domX]; copy.dom.score = domS; var domCur = state.players[state.turnIdx]; if (state.settings.domOpen !== true && !(domCur && domCur.id === playerId)) copy.dom.spawn = 0; } /* FIX100_DOM_ENG: own side's points only until the war ends; with domOpen in a team war, the team totals */
if (copy.snd && !gameOver(state)) sndView(copy, state, playerId); /* FIX100_SND_ENG: carrier identity and the attackers' bomb events */
var fog = state.settings.fog;
if (fog === "none") return copy;
var adj = adjacency(state.map);
var ring = {};
var id;
for (id in state.terr) {
if (state.terr[id].owner === playerId) {
var nbs = adj[id] || {};
for (var nb in nbs) ring[nb] = true;
}
}
// View Only borders reveal both fields for the current holder, even through Total fog.
var exactView = state.settings.inventionViewOnly === true && isInventionChart(state.map) &&
  playerId != null && playerId !== NEUTRAL_ID && playerId !== "unknown" ? Object.create(null) : null;
var xlists = [state.map.viewBorders || [], state.map.fortifyBorders || []];
if (xlists[0].length || xlists[1].length) {
for (var li = 0; li < xlists.length; li++) {
for (var ei = 0; ei < xlists[li].length; ei++) {
var xe = xlists[li][ei];
if (state.terr[xe[0]] && state.terr[xe[0]].owner === playerId) {
  ring[xe[1]] = true;
  if (li === 0 && exactView) exactView[xe[1]] = true;
}
}
}
}
for (id in copy.terr) {
var t = copy.terr[id];
if (t.owner === playerId || (exactView && exactView[id])) continue;
if (fog === "total") { t.owner = "unknown"; t.units = -1; continue; }
if (ring[id]) {
if (fog === "heavy") t.units = -1;
continue;
}
if (fog === "heavy" || fog === "medium") t.owner = "unknown";
t.units = -1;
}
if (playerId != null && state.atkSeen && state.atkSeen[playerId]) { var seen107 = state.atkSeen[playerId]; for (id in copy.terr) { if (seen107[id] && copy.terr[id].owner !== playerId) copy.terr[id].units = state.terr[id].units; } } /* FIX107_FOGREVEAL: a territory you have attacked shows its army size to you, and only to you */
var domV = copy.dom ? copy.dom.ids : (state.settings && state.settings.domOpen === true && state.map && domOn(state.settings, state.map) ? domIds(state.map) : null); if (domV && !gameOver(state)) { for (var domI = 0; domI < domV.length; domI++) { var domT = domV[domI]; if (!copy.terr[domT] || !state.terr[domT]) continue; if (state.settings.domOpen === true) { copy.terr[domT].owner = state.terr[domT].owner; copy.terr[domT].units = state.terr[domT].units; } else if (copy.dom && copy.terr[domT].owner === "unknown") { copy.dom.hold[domT] = "unknown"; copy.dom.sec[domT] = null; } } } /* FIX100_DOM_ENG: domOpen shows the objectives through fog (also to a bare territory view without state.dom, as the bot brain asks); otherwise a hidden objective hides its holder */
return copy;
}
return {
createGame: createGame, splitContinentsMap: splitContinentsMap,
incomeFor: incomeFor,
tradeValue: tradeValue,
findTrade: findTrade,
mustTradeNow: mustTradeNow, ccParityOn: ccWG, ccBankRoom: ccBankRoom, ccTeamMate: ccTeamMate, teamPlayOn: teamPlayOn, /* FIX100_CCPARITY */
isValidSet: isValidSet,
applyAction: applyAction,
viewFor: viewFor,
isLegal: isLegal,
canAttack: canAttack,
canFortify: canFortify,
attackDiceMod: attackDiceMod,
defenseDiceMod: defenseDiceMod,
battleDice: battleDice, usesInventionDiceFaces: usesInventionDiceFaces,
replaySettings: replaySettings,
aidCap: llCap, /* FIX100_LENDLEASE_ENG */
rubblePick: rubblePick, RUBBLE_UNITS: RUBBLE_UNITS, /* FIX100_RUBBLE_ENG */
presentsOn: prsOn, /* FIX100_SANTA_ENG */
domOn: domOn, domTarget: domTarget, domInZone: domInZone, domKey: domKey, DOM_SPAWN: DOM_SPAWN, /* FIX100_DOM_ENG */
sndOn: sndOn, sndSiteOf: sndSiteOf, /* FIX100_SND_ENG */
hzContinent: hzContinent, hzOn: hzOn, /* FIX100_HOTZONE_ENG */
rulesRev: rulesRev,
RULES_REV: RULES_REV,
TRUCE_REV: TRUCE_REV, TRUCE_EVENTS: TRUCE_EVENTS, trucesOn: trucesOn, truceCheck: truceCheck, truceActive: truceActive, trucesLastTwo: trucesLastTwo, truceCovers: truceCovers, contName: contName, contIdsOf: contIdsOf,
DEFAULT_SETTINGS: DEFAULT_SETTINGS,
NEUTRAL_ID: NEUTRAL_ID,
WILD: WILD
};
});

;
(function(root,factory){var api=factory();if(typeof module==="object"&&module.exports)module.exports=api;else root.WBW_BOT_BRAIN=api})(typeof self!=="undefined"?self:this,(function(){"use strict";var ROUND={};var K96D={ep:{maxT:30,pMin:.45,boost:8},flatMid:1};var K100D={cap:1,capWhy:0,capPow:1.5,capV:1,capFog:1,asn:1,asnNeed:.45,asnSoft:6,asnStage:8,asnStageFrac:.5,asnHunt:1.25};/*! FIX100_BOTMODES */ /*! FIX96_BOTBRAIN */function roundDist(ad,dd,md){var key=ad+":"+dd+":"+md;if(ROUND[key])return ROUND[key];if(typeof md==="string"&&md.charAt(0)==="K"){/*! FIX100_LUCK */
var kx=md.indexOf("~"),kb=+md.slice(1,kx)/100,kin=md.slice(kx+1),kbase=roundDist(ad,dd,/^-?\d+$/.test(kin)?+kin:kin);var kE=0,kp=Math.min(ad,dd),kacc={},kout=[],kk,kv,kq,kr;for(kk=0;kk<kbase.length;kk++)kE+=kbase[kk].p*kbase[kk].dl;for(kk=0;kk<kbase.length;kk++){kv=(1-kb)*kbase[kk].dl+kb*kE;kq=Math.floor(kv+1e-9);kr=kv-kq;if(kr<1e-9)kr=0;kacc[kq]=(kacc[kq]||0)+kbase[kk].p*(1-kr);if(kr>0)kacc[kq+1]=(kacc[kq+1]||0)+kbase[kk].p*kr}for(kk in kacc)if(kacc[kk]>0)kout.push({al:kp-+kk,dl:+kk,p:kacc[kk]});return ROUND[key]=kout}var sa=6,sd=6;if(typeof md==="string"){var sp=md.slice(1).split("_");sa=+sp[0];sd=+sp[1];md=0}var counts={},total=0,n,i,m,combos=Math.pow(sa,ad)*Math.pow(sd,dd),a=[],d=[];for(n=0;n<combos;n++){m=n;for(i=0;i<ad;i++){a[i]=m%sa+1;m=Math.floor(m/sa)}for(i=0;i<dd;i++){d[i]=m%sd+1;m=Math.floor(m/sd)}var as=a.slice(0,ad).sort((function(x,y){return y-x})),ds=d.slice(0,dd).sort((function(x,y){return y-x}));var al=0,dl=0,pairs=Math.min(ad,dd);for(i=0;i<pairs;i++){if(as[i]+md>ds[i])dl++;else al++}counts[al+","+dl]=(counts[al+","+dl]||0)+1;total++}var out=[];for(var k in counts){var p=k.split(",");out.push({al:+p[0],dl:+p[1],p:counts[k]/total})}return ROUND[key]=out}var MEMO=new Map;var CAPM=new Map,LAST_EK=null;/*! FIX100_BOTELIM */function capDist(h,d,md){/*! FIX100_BOTELIM */
md=md||0;var sur=0;if(h>100){sur=h-100;h=100}var key=h+":"+d+":"+md,r=CAPM.get(key),i;if(!r){if(CAPM.size>2e4)CAPM.clear();r=new Array(h+1);for(i=0;i<=h;i++)r[i]=0;if(d<=0)r[h]=1;else if(h>=2){var W=d+1,mass=new Float64Array((h+1)*W),s,u,dd,m,dist,o,nu,nv;mass[h*W+d]=1;for(s=h+d;s>=3;s--){for(u=Math.min(h,s-1);u>=2;u--){dd=s-u;if(dd<1||dd>d)continue;m=mass[u*W+dd];if(!m)continue;dist=roundDist(Math.min(3,u-1),Math.min(2,dd),md);for(i=0;i<dist.length;i++){o=dist[i];nu=u-o.al;nv=dd-o.dl;if(nv<=0)r[nu]+=m*o.p;else if(nu>=2)mass[nu*W+nv]+=m*o.p}}}}CAPM.set(key,r)}if(!sur)return r;var x=new Array(r.length+sur);for(i=0;i<x.length;i++)x[i]=0;for(i=0;i<r.length;i++)x[i+sur]=r[i];return x}function ekFor(S,cid){return LAST_EK&&LAST_EK.S===S&&LAST_EK.cid===cid?LAST_EK.v:null}/*! FIX100_BOTELIM */function assault(u,d,md){md=md||0;if(d<=0)return{pCap:1,eLoss:0,eKill:0};if(u<=1)return{pCap:0,eLoss:0,eKill:0};if(u>80||d>80){var sc=80/Math.max(u,d),r0=assault(Math.max(2,Math.round(u*sc)),Math.max(1,Math.round(d*sc)),md);return{pCap:r0.pCap,eLoss:r0.eLoss/sc,eKill:r0.eKill/sc}}var key=typeof md==="string"?u+":"+d+":"+md:(u*128+d)*16+(md+8);var hit=MEMO.get(key);if(hit)return hit;var dist=roundDist(Math.min(3,u-1),Math.min(2,d),md),pCap=0,eLoss=0,eKill=0;for(var i=0;i<dist.length;i++){var o=dist[i],nd=d-o.dl,nu=u-o.al,sub;if(nd<=0)sub={pCap:1,eLoss:0,eKill:0};else if(nu<=1)sub={pCap:0,eLoss:0,eKill:0};else sub=assault(nu,nd,md);pCap+=o.p*sub.pCap;eLoss+=o.p*(o.al+sub.eLoss);eKill+=o.p*(o.dl+sub.eKill)}var res={pCap,eLoss,eKill};MEMO.set(key,res);return res}var PERSONAS={turtle:{defK:1.15,defFrac:.55,evThr:1.1,pMin:.62,cardW:1,denyW:1.6,contW:1.15,elimW:.9,lossW:1.2,horizon:3.5,chainW:.7,mara:1.3,screen:0,kLead:.7,kOther:.45,leadG:0,leadDeny:1.3,weakE:1,fortK:1.1,walkW:.4,guardAll:true},opportunist:{defK:.9,defFrac:.35,evThr:.55,pMin:.5,cardW:1,denyW:2.2,contW:1,elimW:1.1,lossW:1,horizon:3,chainW:1,mara:1,screen:.5,kLead:.7,kOther:.45,leadG:0,leadDeny:1.3,weakE:1,fortK:1.1,walkW:.4,guardAll:false},aggressor:{defK:.65,defFrac:.2,evThr:.2,pMin:.42,cardW:1.3,denyW:1.8,contW:.9,elimW:1.5,lossW:.85,horizon:2.5,chainW:1.3,mara:.6,screen:1,kLead:.7,kOther:.45,leadG:0,leadDeny:1.3,weakE:1,fortK:1.1,walkW:.4,guardAll:false}};var PERSONA_BY_COLOR={"#4FE33A":"opportunist","#3B5BFF":"turtle","#00E0E0":"turtle","#F22626":"aggressor","#8E24AA":"opportunist","#178A3C":"turtle","#F5A9C0":"opportunist","#FF9A1F":"aggressor","#3A3A3A":"aggressor","#F7E017":"opportunist"};var ORDER=["turtle","opportunist","aggressor"];function personaFor(player){var c=player&&player.color?String(player.color).toUpperCase():"";if(PERSONA_BY_COLOR[c])return PERSONA_BY_COLOR[c];var s=player&&(player.color||player.id||player.name)||"",h=7;for(var i=0;i<s.length;i++)h=h*31+s.charCodeAt(i)>>>0;return ORDER[h%3]}var STYLES={aggressor:{defK:.85,defFrac:.3,evThr:.45,pMin:.48,cardW:1.2,denyW:1.9,contW:1,elimW:1.3,lossW:.95,horizon:3,chainW:1.3,mara:.7,screen:1,kLead:.7,kOther:.45,leadG:0,leadDeny:1.3,weakE:1.5,fortK:1.05,walkW:.8,guardAll:false},turtle:{defK:1.1,defFrac:.35,evThr:.5,pMin:.52,cardW:1,denyW:1.8,contW:1.2,elimW:1,lossW:1.05,horizon:3.4,chainW:.85,mara:.9,screen:0,kLead:.7,kOther:.45,leadG:0,leadDeny:1.3,weakE:1,fortK:1.3,walkW:.25,guardAll:true},cardhunter:{defK:.9,defFrac:.4,evThr:.4,pMin:.5,cardW:1.6,denyW:2,contW:1.1,elimW:1.2,lossW:1,horizon:3,chainW:1,mara:.8,screen:.5,kLead:.7,kOther:.45,leadG:0,leadDeny:1.3,weakE:1,fortK:1.1,walkW:.45,guardAll:false,holdTo:5,holdSafe:4,cardPush:.85},grabber:{defK:.95,defFrac:.35,evThr:.55,pMin:.52,cardW:.9,denyW:1.7,contW:1.3,elimW:.9,lossW:1,horizon:3.4,chainW:1.1,mara:1,screen:.5,kLead:.7,kOther:.45,leadG:0,leadDeny:1.3,weakE:1,fortK:1.1,walkW:.4,guardAll:false},kingslayer:{defK:.9,defFrac:.35,evThr:.4,pMin:.5,cardW:1,denyW:1.6,contW:1,elimW:1.1,lossW:.9,horizon:3,chainW:1,mara:.75,screen:.5,kLead:.8,kOther:.45,leadG:.5,leadDeny:1.6,weakE:.7,fortK:1.1,walkW:.5,guardAll:false}};var STYLE_BY_COLOR={"#F22626":"aggressor","#8E24AA":"aggressor","#F5A9C0":"aggressor","#3A3A3A":"kingslayer","#178A3C":"kingslayer","#FF9A1F":"cardhunter","#4FE33A":"cardhunter","#3B5BFF":"turtle","#00E0E0":"turtle","#F7E017":"grabber"};var STYLE_ORDER=["aggressor","turtle","cardhunter","grabber","kingslayer"];var GEN96={/*! FIX96_BOTSTYLE */
"#4FE33A":{m:{contW:1.4,defK:1.25,fortK:1.3,walkW:.6},a:{evThr:.05},s:{giftK:1.25}},"#3B5BFF":{m:{chainW:1.6},a:{evThr:.1},s:{pushK:20,walkW:1.2,guardAll:false}},"#00E0E0":{m:{cardW:1.4},a:{pMin:-.03},s:{cardPush:.9,pileW:.25,guardAll:false}},"#F22626":{m:{contW:1.05,denyW:.85,lossW:1.05},a:{evThr:.1},s:{focusW:.25},held:{m:{defK:1.2}}},"#8E24AA":{m:{denyW:1.7,leadDeny:1.5,contW:.9,kLead:1.3},s:{leadG:.8}},"#178A3C":{m:{chainW:1.6,mara:.4,elimW:1.5},s:{quietTr:1.5,holdTo:4,holdSafe:4},quiet:{s:{mara:1.5,chainW:.8}}},"#FF9A1F":{s:{holdTo:0},ahead:{a:{pMin:-.02,evThr:-.2},m:{mara:.85}}},"#000000":{s:{grudgeG:1.5,outpost:.15,boxDoors:2},boxed:{a:{pMin:-.12,evThr:-1}}},"#FAFF2E":{m:{mara:.9,defK:.75,cardW:1.3},a:{evThr:-.25,defFrac:-.15}}};GEN96["#3A3A3A"]=GEN96["#000000"];GEN96["#F7E017"]=GEN96["#FAFF2E"];STYLE_BY_COLOR["#000000"]="kingslayer";STYLE_BY_COLOR["#FAFF2E"]="grabber";function gen96(player){var c=player&&player.color?String(player.color).toUpperCase():"";return GEN96.hasOwnProperty(c)?GEN96[c]:null}function apply96(P,g){var o={},k;for(k in P)o[k]=P[k];for(k in g.m||{})o[k]=(o[k]||0)*g.m[k];for(k in g.a||{})o[k]=(o[k]||0)+g.a[k];for(k in g.s||{})o[k]=g.s[k];return o}function styleFor(player){var c=player&&player.color?String(player.color).toUpperCase():"";if(STYLE_BY_COLOR[c])return STYLE_BY_COLOR[c];var s=player&&(player.color||player.id||player.name)||"",h=7;for(var i=0;i<s.length;i++)h=h*31+s.charCodeAt(i)>>>0;return STYLE_ORDER[h%5]}function teamStyleFor(players,me,teamplay){var base=styleFor(me);if(!teamplay||!me||me.team==null||!players)return base;var used={},i,k,p,s,j;for(i=0;i<players.length;i++){p=players[i];if(!p||p.team!==me.team)continue;s=styleFor(p);if(used[s]){j=STYLE_ORDER.indexOf(s);for(k=1;k<STYLE_ORDER.length;k++)if(!used[STYLE_ORDER[(j+k)%STYLE_ORDER.length]]){s=STYLE_ORDER[(j+k)%STYLE_ORDER.length];break}}used[s]=1;if(p.id===me.id)return s}return base}var DIFF={SQUIRE:{thr:1.6,def:.6,smart:false},KNIGHT:{thr:0,def:1,smart:true},GENERAL:{thr:-.15,def:1,smart:true,flatMax:4,flat:{pMul:.8,p:{m:{mara:.3}}}},WARLORD:{thr:-.3,def:1.05,smart:true,flatMax:4,flat:{thr:-.2,def:.8,pMul:.75,p:{m:{mara:.3,defK:.75,chainW:1.4},a:{defFrac:-.15},s:{holdTo:0}}}}};/*! FIX100_BOTBRAIN */var BOARD=typeof WeakMap==="function"?new WeakMap:null;function board(map,ENGINE){var b=BOARD&&BOARD.get(map);if(b)return b;var byId={},ids=[],i;for(i=0;i<map.territories.length;i++){byId[map.territories[i].id]=map.territories[i];ids.push(map.territories[i].id)}var dirOut=function(list,id){var o=[];(list||[]).forEach((function(e){if(e[0]===id)o.push(e[1])}));return o};var uniq=function(a){var s={},o=[];a.forEach((function(x){if(!s[x]&&byId[x]){s[x]=1;o.push(x)}}));return o};var atkOut={},fortOut={},atkIn={};ids.forEach((function(id){var cand=uniq((byId[id].borders||[]).concat(dirOut(map.attackBorders,id),dirOut(map.oneWayBorders,id)));atkOut[id]=ENGINE.canAttack?cand.filter((function(x){return ENGINE.canAttack(map,id,x)})):cand;var fc=uniq((byId[id].borders||[]).concat(dirOut(map.oneWayBorders,id)));fortOut[id]=ENGINE.canFortify?fc.filter((function(x){return ENGINE.canFortify(map,id,x)})):fc}));ids.forEach((function(id){atkIn[id]=[]}));ids.forEach((function(id){atkOut[id].forEach((function(x){atkIn[x].push(id)}))}));var visAdj={};ids.forEach((function(id){visAdj[id]={}}));ids.forEach((function(id){(byId[id].borders||[]).forEach((function(x){if(visAdj[x]){visAdj[id][x]=1;visAdj[x][id]=1}}))}));(map.attackBorders||[]).concat(map.oneWayBorders||[]).forEach((function(e){if(visAdj[e[0]]&&visAdj[e[1]]){visAdj[e[0]][e[1]]=1;visAdj[e[1]][e[0]]=1}}));ids.forEach((function(id){visAdj[id]=Object.keys(visAdj[id]).sort()}));var conts=[],contsOf={};ids.forEach((function(id){contsOf[id]=[]}));(map.continents||[]).forEach((function(c){if(!c||!(c.bonus>0)||!c.territories||!c.territories.length)return;var set={};c.territories.forEach((function(t){set[t]=1}));var terrs=c.territories.filter((function(t){return byId[t]}));var doors=terrs.filter((function(t){return atkIn[t].some((function(x){return!set[x]}))}));var ci=conts.length;conts.push({id:c.id,bonus:c.bonus,terrs,set,doors});terrs.forEach((function(t){contsOf[t].push(ci)}))}));var mods={};var md=function(f,t,settings){var invSides=ENGINE.usesInventionDiceFaces&&ENGINE.usesInventionDiceFaces(map,settings);var sidesOn=!!(map.borderMods&&(map.borderModSides===true||settings&&settings.borderModSides===true));var k=f+">"+t+(invSides?"#i":sidesOn?"#s":"");if(mods[k]===undefined){if(invSides){var bd=ENGINE.battleDice(map,f,t,settings);mods[k]=bd.atkSides===6&&bd.defSides===6?0:"s"+bd.atkSides+"_"+bd.defSides;return mods[k]}var a=ENGINE.attackDiceMod?ENGINE.attackDiceMod(map,f,t,settings):0,d=ENGINE.defenseDiceMod?ENGINE.defenseDiceMod(map,f,t,settings):0;var shift=Math.max(-5,Math.min(5,(a||0)-(d||0)));var sd=sidesOn&&ENGINE.diceSides?ENGINE.diceSides(map,f,t,settings):null;mods[k]=sd&&(sd.atk!==6||sd.def!==6)?shift?shift:"s"+Math.min(12,sd.atk)+"_"+Math.min(12,sd.def):shift}return mods[k]};var noPl={},maxU={},rawN={};ids.forEach((function(id){var d=byId[id];if(d.placementDisabled||d.noPlacement)noPl[id]=1;if(typeof d.maxUnits==="number")maxU[id]=d.maxUnits;rawN[id]=uniq((d.borders||[]).concat(dirOut(map.attackBorders,id),dirOut(map.oneWayBorders,id)))}));var ceil=!!(map.scenario&&Array.isArray(map.scenario.seats));b={ids,atkOut,atkIn,fortOut,visAdj,conts,contsOf,md,noPl,maxU,ceil,rawN,scenario:!!map.scenario};if(BOARD)BOARD.set(map,b);return b}var EST=3;var INVC181=typeof WeakMap==="function"?new WeakMap:{};/*! FIX181_INVBOTS */var PRESETS={human:{maraStages:[2.5,2,0],spread:true,screen:true,closer:true}};function choose(S,cid,ENGINE,opts){opts=opts||{};if(opts.preset&&PRESETS[opts.preset]){var po={},pk;for(pk in PRESETS[opts.preset])po[pk]=PRESETS[opts.preset][pk];for(pk in opts)po[pk]=opts[pk];opts=po}var map=opts.map||S.map;var B=board(map,ENGINE);var LK100=function(s){var b=s&&s.luckBlend;if(typeof b!=="number"||!(b>0))return 0;b=Math.round(b);return b>100?100:b}(S.settings);/*! FIX100_LUCK */if(LK100>0){var B100=B;B=Object.create(B100);B.md=function(f,t,st){return"K"+LK100+"~"+B100.md(f,t,st)}}var FIX93_BOTS=map&&typeof map.id==="string"&&map.id.indexOf("roses-wg")===0?"r":map&&map.id==="invention-wg9617"&&S.players.length===2?"i":"";var R93=FIX93_BOTS==="r",I93=FIX93_BOTS==="i";var rpFit=function(a,to){/*! FIX99_ROSESPARITY */
if(!(R93||INV181)||!a||!B.maxU||B.maxU[to]===undefined||!ENGINE.isLegal)return a;var ok=true;try{ok=ENGINE.isLegal(S,a)}catch(e){ok=true}if(ok)return a;var m=Math.min(a.n,B.maxU[to]-S.terr[to].units);if(m<1)return null;var c={},k;for(k in a)c[k]=a[k];c.n=m;return c};var me=null,i;for(i=0;i<S.players.length;i++)if(S.players[i].id===cid)me=S.players[i];var P=S.settings&&S.settings.botStyle===1?STYLES[opts.style||teamStyleFor(S.players,me,S.settings.teamplay)]||STYLES.cardhunter:PERSONAS[opts.persona||personaFor(me)]||PERSONAS.opportunist;var G96=S.settings&&S.settings.botStyle===1&&!opts.style&&teamStyleFor(S.players,me,S.settings.teamplay)===styleFor(me)?gen96(me):null;/*! FIX96_BOTSTYLE */if(G96)P=apply96(P,G96);var D=DIFF[opts.diff]||DIFF.KNIGHT;if(D.flat&&!B.scenario&&(!D.flatMax||S.players.length<=D.flatMax)&&function(){try{var st0=S.settings||{},t0=S.tradesUsed||0,v0=ENGINE.tradeValue({settings:st0,tradesUsed:t0,map});return v0===ENGINE.tradeValue({settings:st0,tradesUsed:t0+1,map})&&v0===ENGINE.tradeValue({settings:st0,tradesUsed:t0+4,map})}catch(e){return false}}()){var Df={},dk;for(dk in D)if(dk!=="flat")Df[dk]=D[dk];for(dk in D.flat)Df[dk]=D.flat[dk];D=Df}/*! FIX100_BOTBRAIN */if(D.p)P=apply96(P,D.p);/*! FIX100_BOTBRAIN */var K96=opts.k96||K96D;/*! FIX96_BOTBRAIN */var NEUTRAL=ENGINE.NEUTRAL_ID||"neutral";var settings=S.settings||{};var fogOn=settings.fog&&settings.fog!=="none";var T=S.terr;if(fogOn&&!opts.isView&&ENGINE.viewFor){var grant=function(pid){try{return ENGINE.viewFor({map:S.map,settings,terr:S.terr,players:[],deck:[],discard:[],log:[],turnIdx:0,phase:S.phase},pid).terr}catch(e){return ENGINE.viewFor(S,pid).terr}};T=grant(cid);if(settings.teamplay&&me&&me.team!=null){var merged={},tid;for(tid in T)merged[tid]={owner:T[tid].owner,units:T[tid].units};S.players.forEach((function(p){if(p.id===cid||p.team==null||p.team!==me.team)return;var mt=grant(p.id);for(var id2 in merged){var c=mt[id2];if(!c)continue;if(merged[id2].units===-1&&c.units!==-1){merged[id2].units=c.units;merged[id2].owner=c.owner}else if(merged[id2].owner==="unknown"&&c.owner!=="unknown")merged[id2].owner=c.owner}}));T=merged}}var cards=me&&me.cards||[];var holdSet=function(){if(!P.holdTo)return false;if(cards.length>=(settings.handLimit==null?P.holdTo:Math.min(P.holdTo,settings.handLimit)))return false;var tvNow=0,tvNext=0;try{tvNow=ENGINE.tradeValue(S);tvNext=ENGINE.tradeValue({settings,tradesUsed:(S.tradesUsed||0)+1,map})}catch(e){return false}if(!(tvNext>tvNow))return false;var n=0;for(var hid in T)if(T[hid]&&T[hid].owner===cid)n++;return n>P.holdSafe};if(ENGINE.mustTradeNow&&ENGINE.mustTradeNow(S)&&ENGINE.findTrade(cards))return{type:"trade"};/*! FIX100_CCPARITY */var overLim=settings.botStyle===1&&settings.handLimit===null?false:cards.length>settings.handLimit;if(ENGINE.findTrade(cards)&&(overLim||S.phase==="place"&&!S.placedThisTurn&&!holdSet()))return{type:"trade"};var teamOf={},alive={};S.players.forEach((function(p){teamOf[p.id]=p.team;alive[p.id]=p.alive!==false}));var myTeam=me?me.team:undefined;var friend=function(o){return o===cid||myTeam!=null&&teamOf[o]===myTeam};var isPlayer=function(o){return o&&o!==NEUTRAL&&o!=="unknown"&&teamOf.hasOwnProperty(o)};var foePlayer=function(o){return isPlayer(o)&&!friend(o)};var own=function(id){return T[id]&&T[id].owner===cid};var units=function(id){var t=T[id];return!t||t.units==null||t.units<0?EST:t.units};/*! FIX181_INVBOTS: Invention capitals hold up to their printed cap; a hidden one is planned at that cap, not at the 3 used for unseen land */var INV181=!R93&&!!map&&typeof map.id==="string"&&map.id.indexOf("invention-")===0,CAPX181={};if(INV181&&D.smart){map.territories.forEach((function(t){if(t.capital)CAPX181[t.id]=typeof t.maxUnits==="number"?t.maxUnits:35}));var units0181=units;units=function(id){var t=T[id];if(CAPX181[id]!==undefined&&t&&t.owner!==cid&&(t.units==null||t.units<0))return CAPX181[id];return units0181(id)}}var attackable=function(id){var t=T[id];return t&&!friend(t.owner)};/*! FIX121_ROSES_BOT_CROWN */
var crownAttackView = null;
function canPlanCrownAttack(from, to) {
  if (!R93 || to !== "crown" || S.phase !== "attack" || S.toPlace > 0 || !ENGINE.isLegal) {
    return true;
  }
  // Use the bot's own fog projection and the existing Crown rules.
  if (!crownAttackView) crownAttackView = Object.assign({}, S, {terr: T});
  return ENGINE.isLegal(crownAttackView, {type: "attack", from: from, to: to});
}
var mine=B.ids.filter(own);var tc={};B.ids.forEach((function(id){var o=T[id]&&T[id].owner;if(o)tc[o]=(tc[o]||0)+1}));var leader=null,lead=0;for(var o in tc)if(foePlayer(o)&&tc[o]>lead){lead=tc[o];leader=o}var CP=null;/*! FIX100_ROSESELIM */if(R93)(function(){var inC={},cr=null,mc=null,rg=false,capS={},k0;(map.oneWayBorders||[]).forEach((function(e){inC[e[1]]=(inC[e[1]]||0)+1}));for(k0 in inC)if(inC[k0]>=20&&(!cr||inC[k0]>inC[cr]||inC[k0]===inC[cr]&&k0<cr))cr=k0;if(!cr||!T[cr]||!B.atkOut[cr])return;map.territories.forEach((function(t){if(typeof t.capitalSeat==="number")capS[t.id]=t.capitalSeat}));(map.continents||[]).forEach((function(c){var f=c.factory;if(!f||typeof f!=="object")return;if(f.type==="Universal+N"&&f.territory===cr)rg=true;if(f.type==="AutoCapture"&&(c.territories||[]).some((function(x){return capS[x]!==undefined})))mc=f.territory}));var cu=function(){var t=T[cr];return!t||t.units==null||t.units<0?50:t.units};var rivals=0;map.territories.forEach((function(t){if(capS[t.id]===undefined)return;var p=S.players[capS[t.id]-1];if(p&&p.id!==cid&&!friend(p.id)&&!own(t.id)&&(tc[p.id]||fogOn&&settings.fog!=="light"))rivals++}));var stacksOf=function(who,extra){var a=[];B.ids.forEach((function(id){var t=T[id];if(!t||t.owner!==who||id===cr||B.atkOut[id].indexOf(cr)<0)return;var u=units(id)+(id===mc?extra:0);if(u>=2&&(who!==cid||canPlanCrownAttack(id,cr)))a.push({id,u})}));return a};var odds=function(extra){if(own(cr)||!rivals)return null;var st=stacksOf(cid,extra||0);if(!st.length)return null;var sum=0,big=0;st.forEach((function(s){sum+=s.u-1;if(s.u>big)big=s.u}));var a=assault(sum+1,cu(),0);return{p:a.pCap,left:Math.min(big-1,sum+1-a.eLoss,50),sum,st}};var go=function(o){return!!o&&o.p>=.6&&o.left>=2*rivals+3};var first=function(st){var b=null,s=null;st.forEach((function(x){if(!b||x.u>b.u||x.u===b.u&&x.id<b.id)b=x}));st.forEach((function(x){if(x.id===mc)s=x}));if(!s)st.forEach((function(x){if(x!==b&&(!s||x.u<s.u||x.u===s.u&&x.id<s.id))s=x}));return{type:"attack",from:(s||b).id,to:cr}};CP={cr,place:function(){var X=S.toPlace||0;if(!mc||!own(mc)||X<1||go(odds(0))||!go(odds(X)))return null;return legalAt(mc,X)},attack:function(){var o=odds(0);return go(o)?first(o.st):null},spare:function(){if(own(cr)||!rivals)return null;if(mc&&own(mc)&&units(mc)>=2&&canPlanCrownAttack(mc,cr))return{type:"attack",from:mc,to:cr};if(rg)return null;var o=odds(0);if(!o)return null;var top=0,seen={};B.ids.forEach((function(id){var t=T[id];if(t&&foePlayer(t.owner)&&!seen[t.owner]){seen[t.owner]=1;var r=0;stacksOf(t.owner,0).forEach((function(s){r+=s.u-1}));if(r>top)top=r}}));return o.sum>top?first(o.st):null}}})();/*! FIX181_INVBOTS: Invention plan. A seat capital falling knocks its player out, so the bots stage on the capital's doorstep, bombard it from Assassination, strike only with real odds, and walk idle stacks (flask, airlift, interior) toward that doorstep */var IP181=null;if(INV181&&D.smart)(function(){var X181=INVC181.get?INVC181.get(map):null;if(!X181){var artIn={},artOut={},fo={};(map.artilleryBorders||[]).forEach((function(e){if(!B.atkOut[e[0]]||!B.atkOut[e[1]])return;if(ENGINE.canAttack&&!ENGINE.canAttack(map,e[0],e[1]))return;(artOut[e[0]]=artOut[e[0]]||[]).push(e[1]);(artIn[e[1]]=artIn[e[1]]||[]).push(e[0])}));B.ids.forEach((function(id){fo[id]=B.fortOut[id].slice()}));(map.fortifyBorders||[]).forEach((function(e){if(!fo[e[0]]||!fo[e[1]]||fo[e[0]].indexOf(e[1])>=0)return;if(ENGINE.canFortify&&!ENGINE.canFortify(map,e[0],e[1]))return;fo[e[0]].push(e[1])}));var fi={};B.ids.forEach((function(id){fi[id]=[]}));B.ids.forEach((function(id){fo[id].forEach((function(x){fi[x].push(id)}))}));X181={artIn:artIn,artOut:artOut,fo:fo,fi:fi};if(INVC181.set)INVC181.set(map,X181)}var artIn=X181.artIn,artOut=X181.artOut,fo=X181.fo,fi=X181.fi;var seatOf={},seats=map.scenario&&Array.isArray(map.scenario.seats)?map.scenario.seats:null;if(seats)seats.forEach((function(st,i){var p=S.players[i];if(!p||p.alive===false)return;var l=[];if(typeof st.capital==="string")l.push(st.capital);if(Array.isArray(st.capitals))l=l.concat(st.capitals);l.forEach((function(c){seatOf[c]=p.id}))}));var targets=[];Object.keys(CAPX181).forEach((function(c){var t=T[c];if(!t||!B.atkIn[c])return;var o=t.owner;if(o==="unknown"&&seatOf[c])o=seatOf[c];if(!o||o===cid||!foePlayer(o))return;targets.push({c:c,o:o})}));var lg=function(a){if(!a||!ENGINE.isLegal)return a;try{return ENGINE.isLegal(S,a)?a:null}catch(e){return null}};var md=function(f,c){return B.md(f,c,settings)};var known=function(c){var t=T[c];return!!t&&t.units!=null&&t.units>=0};var gSrc=function(c){return B.atkIn[c].filter((function(f){return own(f)}))};var bSrc=function(c){return(artIn[c]||[]).filter((function(f){return own(f)}))};var bombKill=function(c){var d=units(c),k=0;bSrc(c).forEach((function(f){var u=units(f);if(u<2||d-k<=1)return;k+=Math.min(d-k-1,assault(u,d-k,md(f,c)).eKill)}));return k};var NEED={};var need=function(d,m){var key=d+"|"+m;if(NEED[key]!==undefined)return NEED[key];var u=2;while(u<160&&assault(u,d,m).pCap<.65)u+=u<40?1:4;return NEED[key]=u};var tWeak=function(o){return tc[o]?12/(1+tc[o]):0};var doorOf={};targets.forEach((function(t){B.atkIn[t.c].forEach((function(f){if(!own(f))doorOf[f]=Math.max(doorOf[f]||0,1)}))}));var capOwner={};targets.forEach((function(t){capOwner[t.c]=t.o}));IP181={gainB:function(g,ow){if(capOwner[g]&&capOwner[g]===ow)return 30;if(doorOf[g]&&foePlayer(ow))return 6;return 0},place:function(){var X=S.toPlace||0;if(X<1||!targets.length)return null;var best=null;targets.forEach((function(t){var dB=Math.max(1,Math.round(units(t.c)-bombKill(t.c)));gSrc(t.c).forEach((function(f){if(room(f)<1)return;var gap=need(dB,md(f,t.c))-units(f);if(gap<=0||gap>Math.max(X*2.5,X+12))return;var sc=tWeak(t.o)-gap;if(!best||sc>best.sc||(sc===best.sc&&f<best.f))best={f:f,sc:sc}}))}));return best?legalAt(best.f,X):null},attack:function(){if(!targets.length)return null;var best=null;targets.forEach((function(t){var c=t.c;if(own(c))return;var dB=Math.max(1,units(c)-bombKill(c));gSrc(c).forEach((function(f){var u=units(f);if(u<2)return;var m=md(f,c),pNow=assault(u,units(c),m).pCap,pB=assault(u,dB,m).pCap;if(!best||pB>best.pB||(pB===best.pB&&f<best.f))best={c:c,f:f,pNow:pNow,pB:pB}}))}));if(best){if(best.pB>=.45&&units(best.c)>1){var bs=null;bSrc(best.c).forEach((function(f){if(units(f)>=2&&(!bs||units(f)>units(bs)))bs=f}));var ba1=bs?lg({type:"attack",from:bs,to:best.c}):null;if(ba1)return ba1}if(!known(best.c)){var pr=null;gSrc(best.c).forEach((function(f){if(units(f)>=5&&(!pr||units(f)>units(pr)))pr=f}));var pa1=pr?lg({type:"attack",from:pr,to:best.c}):null;if(pa1)return pa1}if(best.pNow>=(known(best.c)?.5:.62)){var ga1=lg({type:"attack",from:best.f,to:best.c});if(ga1)return ga1}}var sb=null;mine.forEach((function(f){var u=units(f);if(u-keep(f)<6||!artOut[f])return;artOut[f].forEach((function(g){var t=T[g];if(!t||!foePlayer(t.owner)||!known(g)||t.units<2)return;if(t.units<4)return;var h=B.atkIn[g].some((function(x){return own(x)&&units(x)>=2*t.units+2}));if(!h&&!capOwner[g])return;var sc=t.units+(capOwner[g]?50:0);if(!sb||sc>sb.sc||(sc===sb.sc&&f+g<sb.k))sb={sc:sc,k:f+g,a:{type:"attack",from:f,to:g}}}))}));return sb?lg(sb.a):null},fortify:function(){var goalC={},goalF={},any=false;targets.forEach((function(t){gSrc(t.c).concat(bSrc(t.c)).forEach((function(f){goalC[f]=1;any=true}))}));mine.forEach((function(id){if(B.atkOut[id].some(attackable)||artOut[id]&&artOut[id].some(attackable))goalF[id]=1}));var bfs=function(goal){var d={},q=[];for(var g in goal){d[g]=0;q.push(g)}for(var i=0;i<q.length;i++){var x=q[i];fi[x].forEach((function(y){if(own(y)&&d[y]===undefined){d[y]=d[x]+1;q.push(y)}}))}return d};var dC=any?bfs(goalC):{},dF=bfs(goalF);var cand=[];mine.forEach((function(s){var u=units(s);if(u<6||goalC[s])return;var inner=!goalF[s];var useC=dC[s]!==undefined&&dC[s]<=4;if(!inner&&!useC)return;var dd=useC?dC:dF;if(dd[s]===undefined)return;var n=inner?u-1:u-Math.max(1,keep(s));if(n<5)return;fo[s].forEach((function(d){if(!own(d)||dd[d]===undefined||dd[d]>=dd[s])return;var m=n;if(B.maxU&&B.maxU[d]!==undefined)m=Math.min(m,B.maxU[d]-units(d));if(m<1)return;cand.push({sc:m*(useC?2:1)/(1+dd[d]),k:s+">"+d,a:{type:"fortify",from:s,to:d,n:m}})}))}));cand.sort((function(a,b){return b.sc-a.sc||(a.k<b.k?-1:a.k>b.k?1:0)}));for(var i=0;i<cand.length&&i<6;i++){var a=lg(cand[i].a);if(a)return a}return null}}})();var K100=opts.k100||K100D,M100=null;/*! FIX100_BOTMODES */if(!R93&&settings.gameMode==="assassin"&&K100.asn&&S.contracts&&S.contracts[cid]&&S.contracts[cid]!==cid&&foePlayer(S.contracts[cid])&&(tc[S.contracts[cid]]||fogOn))M100={asn:S.contracts[cid]};else if(!R93&&settings.gameMode==="capitals"&&K100.cap&&S.capitals)M100={capM:true};if(M100&&M100.asn)(function(){var fs100=[];for(var o100 in tc)if(foePlayer(o100)&&tc[o100])fs100.push(o100);if(fs100.length===2&&fs100.indexOf(M100.asn)>=0)M100.hunt=fs100[0]===M100.asn?fs100[1]:fs100[0];M100.soft=function(){return(tc[M100.asn]||0)>0&&tc[M100.asn]<=K100.asnSoft}})();if(M100&&M100.capM)(function(){var huntC={};M100.hunt100=function(g,o){if(!huntC[o]){var W=0,n=0;B.ids.forEach((function(id){if(T[id]&&T[id].owner===o){W+=Math.pow(units(id),K100.capPow);n++}}));if(fogOn)W+=K100.capFog*W;huntC[o]={W,V:K100.capV*(4+(settings.elimBonus||0)+(settings.cardCapture!==false?handOf(o)*TV/3:0)+.5*(tc[o]||0))}}var h=huntC[o];return h.W>0?Math.pow(units(g),K100.capPow)/h.W*h.V:0}})();var GRUDGE96=null;if(G96){if(G96.quiet&&(S.tradesUsed||0)<P.quietTr*S.players.length)P=apply96(P,G96.quiet);if(G96.ahead&&(tc[cid]||0)>lead)P=apply96(P,G96.ahead);if(G96.held&&B.conts.some((function(c){return c.terrs.every(own)})))P=apply96(P,G96.held);if(G96.boxed){var door96=0;mine.forEach((function(id){if(B.atkOut[id].some(attackable))door96++}));if(mine.length&&door96<=P.boxDoors)P=apply96(P,G96.boxed)}if(P.grudgeG){var pr96={},pv96=0;mine.forEach((function(id){B.atkIn[id].forEach((function(x){var t=T[x];if(t&&foePlayer(t.owner))pr96[t.owner]=(pr96[t.owner]||0)+units(x)}))}));for(var o96 in pr96)if(pr96[o96]>pv96||pr96[o96]===pv96&&o96<GRUDGE96){pv96=pr96[o96];GRUDGE96=o96}}}var thrC={};var thr=function(id,skip){if(!skip&&thrC[id]!==undefined)return thrC[id];var m=0;B.atkIn[id].forEach((function(x){var t=T[x];if(x!==skip&&t&&foePlayer(t.owner))m=Math.max(m,(units(x)-1+2)*(M100&&M100.hunt===t.owner?K100.asnHunt:1))}));/*! FIX100_BOTMODES */if(!skip)thrC[id]=m;return m};var CI=B.conts.map((function(c){var mineN=0,holder=null,whole=true,missing=[],cost=0;c.terrs.forEach((function(t){var x=T[t],ow=x&&x.owner;if(ow===cid)mineN++;else{missing.push(t);cost+=units(t)}if(holder===null)holder=ow;else if(holder!==ow)whole=false}));return{c,mineN,missing,cost,heldByMe:mineN===c.terrs.length,heldBy:whole&&foePlayer(holder)?holder:null}}));var impC={};var imp=function(id){if(impC[id]!==undefined)return impC[id];var v=1;B.contsOf[id].forEach((function(ci){var k=CI[ci];if(k.heldByMe&&k.c.doors.indexOf(id)>=0)v+=k.c.bonus;var others=k.c.terrs.length-k.mineN;if(k.mineN===1&&others>=2){var owners={};k.c.terrs.forEach((function(t){if(!own(t))owners[T[t]&&T[t].owner]=1}));var ks=Object.keys(owners);if(ks.length===1&&foePlayer(ks[0]))v+=k.c.bonus*.8}}));return impC[id]=v};var holdQ=function(k){var exposed=0,pressure=0;k.c.doors.forEach((function(d){var m=0;B.atkIn[d].forEach((function(x){if(!k.c.set[x]){var t=T[x];if(t&&foePlayer(t.owner))m=Math.max(m,units(x));else if(t&&t.owner==="unknown")m=Math.max(m,EST)}}));if(m>0){exposed++;pressure+=m}}));return 1/(1+.3*exposed+pressure/(6+2*k.c.bonus))};var HQ=CI.map(holdQ);var focus=-1,focusV=0;CI.forEach((function(k,ci){if(k.heldByMe||!k.missing.length)return;var touch=k.missing.some((function(t){return B.atkIn[t].some(own)}));if(!touch)return;var v=k.c.bonus*P.horizon*HQ[ci]*P.contW/(k.cost+1.5*k.missing.length+2);if(v>focusV){focusV=v;focus=ci}}));var cardVal=function(){if(S.capturedThisTurn)return 0;var tv=5;try{if(ENGINE.tradeValue)tv=ENGINE.tradeValue(S)}catch(e){tv=5}return Math.min(8,tv/3+.5)*P.cardW};var CARD=cardVal();var gainC={},purpose={},bk={};var gain=function(g){if(gainC[g]!==undefined)return gainC[g];var t=T[g],ow=t.owner,v=(duel&&foePlayer(ow)?1.8:1)+CARD,why=false;B.contsOf[g].forEach((function(ci){var k=CI[ci],b=k.c.bonus;if(!k.heldByMe&&k.missing.length===1&&k.missing[0]===g){v+=b*P.horizon*HQ[ci]*P.contW;why=true}else if(!k.heldByMe)v+=b*P.horizon*HQ[ci]*P.contW*(ci===focus?.6:.3)/k.missing.length;if(k.heldBy&&k.heldBy===ow){v+=b*P.denyW*(ow===leader?P.leadDeny:1)*(D.smart?1:.4);why=true;bk[g]=true}else if(D.smart&&foePlayer(ow)&&!k.heldBy){var rival=0;k.c.terrs.forEach((function(x){if(T[x]&&T[x].owner===ow)rival++}));if(rival>=k.c.terrs.length-1&&k.c.terrs.length>=2){v+=b*.6*P.denyW;why=true}}}));/*! FIX181_INVBOTS */if(IP181)v+=IP181.gainB(g,ow);if(M100&&M100.capM&&foePlayer(ow)){var hv100=M100.hunt100(g,ow);v+=hv100;if(K100.capWhy&&hv100>=K100.capWhy)why=true}/*! FIX100_BOTMODES */if(P.leadG&&ow===leader&&D.smart)v+=P.leadG;if(P.grudgeG&&ow===GRUDGE96&&D.smart)v+=P.grudgeG;if(P.focusW&&focus>=0&&!CI[focus].heldByMe&&B.contsOf[g].indexOf(focus)>=0)v+=CI[focus].c.bonus*P.horizon*HQ[focus]*P.contW*P.focusW/CI[focus].missing.length;if(ow===victim){v+=victimV;if(CLOSE||!opts.tempoVictim)why=true;bk[g]=true}if(foePlayer(ow)&&tc[ow]===1&&!fogOn)bk[g]=true;if(!why&&opts.doorPurpose&&foePlayer(ow))B.atkOut[g].forEach((function(x){if(own(x))B.contsOf[x].forEach((function(ci){if(CI[ci].heldByMe&&CI[ci].c.doors.indexOf(x)>=0)why=true}))}));purpose[g]=why;return gainC[g]=v};var keep=function(id,skip){var th=thr(id,skip);if(!th)return 1;var im=imp(id);if(im>1)return Math.max(1,Math.ceil(th*P.defK*D.def));return 1};var uc={},aliveN=0;B.ids.forEach((function(id){var t=T[id];if(t&&t.units>0)uc[t.owner]=(uc[t.owner]||0)+t.units}));if(!fogOn)S.players.forEach((function(p){if(p.alive!==false)aliveN++}));else{aliveN=1;for(var vo in tc)if(foePlayer(vo))aliveN++}var duel=aliveN<=2;var foeU=0;for(var ou in uc)if(foePlayer(ou))foeU+=uc[ou];var handOf=function(pid){var h=0;S.players.forEach((function(p){if(p.id===pid)h=p.cards&&p.cards.length?fogOn?0:p.cards.length:p.cardCount||0}));return h};var TV=5;try{if(ENGINE.tradeValue)TV=ENGINE.tradeValue(S)}catch(e){TV=5}var CLOSE=opts.closer===true&&(S.tradesUsed||0)>=(opts.closeAt||4)*S.players.length;var victim=null,victimV=0,closeLow=Infinity;if(D.smart)for(var vp in tc){if(!foePlayer(vp)||!tc[vp])continue;var mob=S.toPlace||0,touch=false;mine.forEach((function(f){if(B.atkOut[f].some((function(g){return T[g]&&T[g].owner===vp}))){touch=true;mob+=units(f)-1}}));if(P.giftK)mob=mob/P.giftK;if(!touch||!CLOSE&&mob<1.4*(uc[vp]||0)+2*tc[vp])continue;var vv=(3+(settings.elimBonus||0)+handOf(vp)*TV/3)*P.elimW*(fogOn?.5:1);if(CLOSE){var low=(uc[vp]||0)+tc[vp];if(low<closeLow||low===closeLow&&vp<victim){closeLow=low;victim=vp;victimV=vv/Math.sqrt(tc[vp])+CARD}continue}var tcw=P.weakE===1?tc[vp]:Math.pow(tc[vp],P.weakE);if(vv/tcw>victimV){victimV=vv/tcw;victim=vp}}var pat=Math.min(1,(S.tradesUsed||0)/(4*Math.max(2,aliveN)));var EPV=null,EPL=null;/*! FIX96_BOTBRAIN */if(K96.ep&&D.smart&&(!fogOn||settings.fog==="light"))(function(){var hl=settings.handLimit==null?Infinity:settings.handLimit,bestV=0;for(var ep in tc){if(!foePlayer(ep)||!tc[ep]||tc[ep]>K96.ep.maxT)continue;var R=B.ids.filter((function(id){return T[id]&&T[id].owner===ep})),plan=null;mine.forEach((function(L){if(!B.atkOut[L].some((function(g){return T[g]&&T[g].owner===ep})))return;var add=(S.toPlace||0)>0&&!B.noPl[L]?B.ceil&&B.maxU[L]!==undefined?Math.max(0,Math.min(S.toPlace,B.maxU[L]-units(L))):S.toPlace:0;var u=units(L)+add,pos=L,left=R.slice(),p=1,used={};used[L]=1;while(left.length&&p>0){var nx=null;left.forEach((function(r){if(B.atkOut[pos].indexOf(r)>=0&&(!nx||units(r)<units(nx)||units(r)===units(nx)&&r<nx))nx=r}));if(nx){var a=assault(Math.min(u,80),units(nx),B.md(pos,nx,settings));p*=a.pCap;u=Math.floor(u-a.eLoss-1);pos=nx;left.splice(left.indexOf(nx),1);if(u<2&&left.length)p=0;continue}var hb=null;left.forEach((function(r){B.atkIn[r].forEach((function(s){if(!own(s)||used[s])return;var sp=units(s)-keep(s)+1;if(sp<2)return;var pc=assault(Math.min(sp,80),units(r),B.md(s,r,settings)).pCap;if(!hb||pc>hb.p||pc===hb.p&&s+r<hb.k)hb={p:pc,s,r,k:s+r}}))}));if(!hb||hb.p<.5){p=0;break}p*=hb.p;used[hb.s]=1;left.splice(left.indexOf(hb.r),1)}if(p>0&&(!plan||p>plan.p||p===plan.p&&L<plan.L))plan={p,L}}));if(!plan||plan.p<K96.ep.pMin)continue;var hc=handOf(ep),v=plan.p*(1+(settings.elimBonus||0)/5+(settings.cardCapture!==false?hc*TV/9:0)+(cards.length+hc>hl?TV/3:0));if(v>bestV||v===bestV&&ep<EPV){bestV=v;EPV=ep;EPL=plan.L}}})();if(EPV){victim=EPV;victimV=Math.max(victimV,K96.ep.boost||6)}var EK=null,EKskip=false;/*! FIX100_BOTELIM */var ekPad=0,EKown=function(id){var t=T[id];return(!t||t.units==null||t.units<0?4:t.units)+ekPad};var EKreach=function(s,left){var out=[],seen={},q=[s],qi,c,nx;seen[s]=1;for(qi=0;qi<q.length;qi++){c=q[qi];nx=[];B.atkOut[c].forEach((function(x){if(left[x]&&!seen[x]){seen[x]=1;nx.push(x)}}));nx.sort((function(a,b){return EKown(b)-EKown(a)||(a<b?-1:1)}));nx.forEach((function(x){out.push({t:x,from:c});q.push(x)}))}return out};var EKchain=function(h0,steps){var dist={},k,lost=0,i,j;dist[h0]=1;for(i=0;i<steps.length;i++){var d=EKown(steps[i].t),md=B.md(steps[i].from,steps[i].t,settings),nd={},any=false;for(k in dist){var h=+k,m=dist[k];if(h<2){lost+=m*(h-1);continue}var cd=capDist(h,d,md),won=0;for(j=2;j<cd.length;j++)if(cd[j]>1e-9){won+=cd[j];lost+=m*cd[j]*(h-j);var key=j-1;nd[key]=(nd[key]||0)+m*cd[j];any=true}lost+=m*(1-won)*(h-1)}dist=nd;if(!any)return{p:0,lost}}var p=0;for(k in dist)p+=dist[k];return{p,lost}};var EKsplit=function(lc,left){var dist=function(s){var d={},q=[s],qi;d[s]=0;for(qi=0;qi<q.length;qi++)B.atkOut[q[qi]].forEach((function(x){if(left[x]&&d[x]===undefined){d[x]=d[q[qi]]+1;q.push(x)}}));return d};var dT=dist(lc.to),dF=dist(lc.from),nt=2,nf=2,k,f=units(lc.from),t=units(lc.to),M;for(k in left){if(dF[k]!==undefined&&(dT[k]===undefined||dF[k]<dT[k]))nf+=EKown(k)*1.3+1;else if(dT[k]!==undefined)nt+=EKown(k)*1.3+1}if(nf<=2)return f-1;nf=Math.ceil(nf);nt=Math.ceil(nt);M=f-1+t;return Math.max(0,Math.min(f-1,f-1-(M>=nt+nf?nf:Math.round(M*nf/(nt+nf)))))};if(!R93&&S.phase!=="fortify"&&opts.botElim!==false&&(!fogOn||settings.fog==="light"||settings.fog==="medium")&&mine.length)EK=function(){var X=S.toPlace||0,lc0=S.lastCapture,best=null;var thrP=D.smart?.7+.25*D.thr:.85;thrP-=((P.elimW||1)-1)*.1;thrP=Math.max(.55,Math.min(.9,thrP));var hl=settings.handLimit==null?Infinity:settings.handLimit;var roomE=function(id){if(!own(id)||B.noPl[id])return 0;return Math.min(X,B.ceil&&B.maxU[id]!==undefined?Math.max(0,B.maxU[id]-units(id)):X)};var foesAlive=S.players.filter((function(p){return p.alive!==false&&foePlayer(p.id)}));for(var vp in tc){ekPad=0;if(!foePlayer(vp)||!tc[vp]||tc[vp]>40||!D.smart&&tc[vp]>2)continue;var Rv=B.ids.filter((function(id){return T[id]&&T[id].owner===vp})),left0={},dSum=0,bad=false;Rv.forEach((function(r){left0[r]=1;dSum+=EKown(r)+1;if(EKown(r)>80)bad=true}));if(bad)continue;var encl=!(fogOn&&settings.fog==="medium"&&Rv.some((function(r){return B.visAdj[r].some((function(x){return!T[x]||T[x].owner==="unknown"}))})));if(!encl&&Rv.length>8)continue;ekPad=encl?0:2;var srcs=mine.filter((function(s){return B.atkOut[s].some((function(g){return left0[g]}))}));if(lc0&&own(lc0.from)&&own(lc0.to)&&srcs.indexOf(lc0.to)>=0&&srcs.indexOf(lc0.from)<0)srcs.push(lc0.from);if(!srcs.length)continue;var bound=X;srcs.forEach((function(s){bound+=units(s)-1}));if(bound<dSum)continue;var plan=function(Lst,mv){var uu=function(x){return mv?x===mv.to?units(mv.to)+mv.n:x===mv.from?units(mv.from)-mv.n:units(x):units(x)};var left={},k0,pieces=[],used={},p=1,lost=0;for(k0 in left0)left[k0]=1;var take=function(s,extra){var r=EKreach(s,left);if(!r.length)return;r.forEach((function(x){delete left[x.t]}));used[s]=1;pieces.push({s,h:uu(s)+extra,steps:r})};if(Lst)take(Lst,roomE(Lst));srcs.slice().sort((function(a,b){return uu(b)-uu(a)||(a<b?-1:1)})).forEach((function(s){if(!used[s]&&uu(s)>=2&&Object.keys(left).length)take(s,0)}));if(Object.keys(left).length)return null;for(var pi=0;pi<pieces.length&&p>0;pi++){var c=EKchain(pieces[pi].h,pieces[pi].steps);p*=c.p;lost+=c.lost}return{p,lost,pieces,L:Lst,mvN:mv?mv.n:undefined}};var pl=null;if(X>=1)srcs.forEach((function(s){if(roomE(s)<1)return;var q=plan(s,null);if(q&&(!pl||q.p>pl.p+1e-9||Math.abs(q.p-pl.p)<=1e-9&&q.lost<pl.lost))pl=q}));if(!pl)pl=plan(null,null);if(X<1&&lc0&&own(lc0.from)&&own(lc0.to)&&units(lc0.from)>=2){var fm=units(lc0.from)-1,cands=[0,fm,EKsplit(lc0,left0),Math.round(fm/4),Math.round(fm/2),Math.round(3*fm/4)],pm0=null,pmB=null;if(B.ceil&&B.maxU[lc0.to]!==undefined)cands=cands.map((function(c){return Math.max(0,Math.min(c,B.maxU[lc0.to]-units(lc0.to)))}));cands.forEach((function(c){if(c<0||c>fm)return;var q=plan(null,{to:lc0.to,from:lc0.from,n:c});if(!q)return;if(c===0)pm0=q;if(!pmB||q.p>pmB.p+1e-9)pmB=q}));if(pm0&&pmB&&pm0.p>=pmB.p-.01)pmB=pm0;pl=pmB}if(!pl||!pl.p)continue;var fin=foesAlive.length===1&&foesAlive[0].id===vp||!!(S.contracts&&S.contracts[cid]===vp);var mid=!S.capturedThisTurn?0:lc0&&own(lc0.to)&&B.atkOut[lc0.to].some((function(g){return left0[g]}))?.45:.55;ekPad=0;var need=mid&&encl?Math.min(thrP,mid):thrP-(fin?.08:0);if(M100&&M100.asn===vp)need=Math.min(need,K100.asnNeed);/*! FIX100_BOTMODES */if(pl.p<need)continue;var hc=handOf(vp),vP=null;S.players.forEach((function(p){if(p.id===vp)vP=p}));var V=4+(settings.elimBonus||0)+(settings.cardCapture!==false?hc*TV/3+(cards.length+hc>hl?TV:0):0)+(settings.reserveCapture&&!fogOn&&vP?vP.reserves||0:0)+1.5*Rv.length;if(fogOn&&settings.fog==="medium")V*=.6;if(!fin&&Rv.length>3&&pl.p*V<.3*pl.lost*(P.lossW||1))continue;var sc=(fin?1e3:0)+pl.p*V-.3*pl.lost;if(!best||sc>best.sc||sc===best.sc&&vp<best.v)best={v:vp,p:pl.p,L:pl.L,pieces:pl.pieces,sc,left:left0,mvN:pl.mvN}}ekPad=0;return best}();LAST_EK={S,cid,v:EK?EK.v:null};var EKattack=function(){for(var pi=0;pi<EK.pieces.length;pi++){var pc=EK.pieces[pi],s=pc.s,best=null,bestR=-1;if(!own(s)||units(s)<2)continue;pc.steps.forEach((function(st){if(st.from!==s||!attackable(st.t))return;var rest={},k;for(k in EK.left)if(k!==st.t&&T[k]&&T[k].owner===EK.v)rest[k]=1;var rr=EKreach(st.t,rest).length;var sc=EKown(st.t)*4+rr;if(sc>bestR||sc===bestR&&st.t<best){bestR=sc;best=st.t}}));if(best)return{type:"attack",from:s,to:best}}return null};var EKmove=function(lc){if(!EK||!lc||EK.mvN===undefined||!own(lc.from)||!own(lc.to))return null;EKskip=true;if(EK.mvN<1)return null;var mv={type:"moveIn",n:EK.mvN};if(ENGINE.isLegal){try{if(!ENGINE.isLegal(S,mv))return null}catch(e){return null}}return mv};var killW=function(ow){var k=killW0(ow);return foePlayer(ow)?k+(1-k)*pat*.8:k};var killW0=function(ow){if(!foePlayer(ow))return.15;if(ow===victim)return 1;if(aliveN<=2)return(uc[cid]||0)>1.3*(uc[ow]||0)?1:.85;if((uc[cid]||0)>=.8*foeU)return 1;return ow===leader?P.kLead:P.kOther};var evalAttack=function(f,g,extra){var u=units(f)+(extra||0);if(u<2||!attackable(g)||!canPlanCrownAttack(f,g))return null;if(M100&&M100.asn&&T[g].owner===M100.asn&&M100.soft()&&!(EK&&EK.v===M100.asn))return null;/*! FIX100_BOTMODES */var uEff=u-keep(f,g)+1;if(uEff<2)return null;var a=FIX93_BOTS&&uEff>80&&units(g)<=60?assault(80,units(g),B.md(f,g,settings)):assault(uEff,units(g),B.md(f,g,settings));if(a.pCap<P.pMin*(D.pMul||(D.smart?1:1.2))*(/*! FIX100_BOTBRAIN */duel?.85:1)*(P.cardPush&&!S.capturedThisTurn?P.cardPush:1))return null;var ev=a.pCap*gain(g)-P.lossW*a.eLoss+killW(T[g].owner)*a.eKill;if(MAR&&S.capturedThisTurn&&!purpose[g])ev-=MARGIN;return{from:f,to:g,pCap:a.pCap,u,ev}};var bestAttack=function(){var best=null;mine.forEach((function(f){B.atkOut[f].forEach((function(g){var e=evalAttack(f,g,0);if(e&&(!best||e.ev>best.ev||e.ev===best.ev&&e.u>best.u))best=e}))}));return best};var THR=P.evThr+D.thr-(duel?.3:0);var MAR=opts.marathon!==false;var trades=S.tradesUsed||0,stage=trades<aliveN?0:trades<3*aliveN?1:2;var MARGIN=P.mara*(opts.maraStages||[2.5,1,0])[stage];if(CLOSE)MARGIN=Math.max(MARGIN,P.mara*(opts.closeMargin==null?1:opts.closeMargin));var SCR=!CLOSE&&opts.screen===true&&P.screen>0&&settings.fog==="medium"&&settings.backToAttack!==false&&D.smart;if(K96.flatMid!=null&&stage===1&&!CLOSE&&!B.scenario){/*! FIX96_BOTBRAIN */
var tvA96=TV,tvB96=TV;try{tvA96=ENGINE.tradeValue({settings,tradesUsed:trades+1,map});tvB96=ENGINE.tradeValue({settings,tradesUsed:trades+4,map})}catch(e){tvA96=TV+1}if(tvA96===TV&&tvB96===TV)MARGIN=Math.min(MARGIN,P.mara*K96.flatMid)}var fcap=settings.fortifyCount==null?12:settings.fortifyCount;if(opts.fortifyCap!=null&&fcap>opts.fortifyCap)fcap=opts.fortifyCap;var fortLeft=(S.fortifiesUsed||0)<fcap;var hidden=function(id){return!B.visAdj[id].some((function(x){var t=T[x];return!t||foePlayer(t.owner)||t.owner==="unknown"}))};var stageFor=function(f){var best=null;mine.forEach((function(s){if(s!==f&&hidden(s)&&B.fortOut[s].indexOf(f)>=0&&(!best||units(s)>units(best)||units(s)===units(best)&&s<best))best=s}));return best};var strike=function(){if(!SCR||!fortLeft)return null;var best=null;mine.forEach((function(s){if(!hidden(s)||units(s)<3)return;B.fortOut[s].forEach((function(f){if(!own(f)||hidden(f))return;var e=bestAttackFrom(f,units(s)-1);if(e&&e.ev>=THR&&bk[e.to]&&(!best||e.ev>best.e.ev))best={from:s,to:f,n:units(s)-1,e}}))}));return best};if((S.toPlace||0)>0){if(!mine.length)return{type:"endTurn"};var room=function(id){if(!own(id)||B.noPl[id])return 0;var r=B.ceil&&B.maxU[id]!==undefined?Math.max(0,B.maxU[id]-units(id)):S.toPlace;return Math.min(r,S.toPlace)};var legalAt=function(id,n){n=Math.min(n,room(id));if(n<1)return null;var a={type:"place",terr:id,n};if(ENGINE.isLegal){try{if(!ENGINE.isLegal(S,a))return null}catch(e){}}return a};var placeable=mine.filter((function(id){return room(id)>=1}));if(!placeable.length)return{type:"endPhase"};if(CP){var cpm=CP.place();if(cpm)return cpm}/*! FIX181_INVBOTS */if(IP181){var ipm181=IP181.place();if(ipm181)return ipm181}/*! FIX100_ROSESELIM */if(B.scenario&&opts.scenarioGuard!==false){var isB=function(id){return B.rawN[id].some((function(x){return T[x]&&T[x].owner!==cid}))};var mineK=Object.keys(T).filter((function(id){return own(id)&&B.rawN[id]}));var pool=mineK.filter(isB);if(!pool.length)pool=mineK;var lowAdj=function(id){var m=Infinity;B.rawN[id].forEach((function(x){var v=T[x]?units(x):99;if(v<m)m=v}));return m};pool.sort((function(a,b){return lowAdj(a)-lowAdj(b)||units(b)-units(a)}));for(var pi=0;pi<pool.length;pi++){var sa=legalAt(pool[pi],S.toPlace);if(sa)return sa}for(pi=0;pi<placeable.length;pi++){sa=legalAt(placeable[pi],S.toPlace);if(sa)return sa}return{type:"endPhase"}}var X=S.toPlace;var placeTo=function(id,n){var a=legalAt(id,n);if(a)return a;for(var q=0;q<placeable.length;q++){a=legalAt(placeable[q],n);if(a)return a}return{type:"endPhase"}};if(EK&&EK.L&&room(EK.L)>=1)return placeTo(EK.L,X);/*! FIX100_BOTELIM */if(EPV&&EPL&&room(EPL)>=1)return placeTo(EPL,X);/*! FIX96_BOTBRAIN */var needs=[];placeable.forEach((function(id){var th=thr(id);if(!th)return;var im=imp(id);if(im<=1&&!P.guardAll)return;var need=Math.ceil(th*P.defK*D.def*(im>1?1:.6))-units(id);if(need>0)needs.push({id,need,w:need*im})}));needs.sort((function(a,b){return b.w-a.w||(a.id<b.id?-1:1)}));var sumNeed=needs.reduce((function(s,n){return s+n.need}),0);var defBudget=Math.min(sumNeed,Math.ceil(X*P.defFrac*D.def*(duel?.6:1)));if(S.phase==="place"&&S.placedThisTurn)defBudget=0;var SPR=!CLOSE&&opts.spread===true&&S.phase==="place";var covers=[];if(SPR)placeable.forEach((function(id){var th=thr(id);if(!th)return;var door=imp(id)>1;if(!door&&(th<(opts.spreadWide?2:4)||opts.spreadDoorsOnly))return;var def=Math.ceil(th*(door?.6:opts.spreadWide?.5:.35)*P.defK*D.def)-units(id);if(def>0)covers.push({id,n:def,w:def*imp(id)})}));covers.sort((function(a,b){return b.w-a.w||(a.id<b.id?-1:1)}));if(SPR&&S.placedThisTurn&&covers.length&&!opts.spreadNoLate){var fund=bestAttack();if(fund&&fund.ev>=THR){var c0=covers[0];return placeTo(c0.id,Math.min(c0.n,X))}}if(defBudget>0&&needs.length)return placeTo(needs[0].id,Math.max(1,Math.min(defBudget,needs[0].need,X)));if(P.outpost&&!CLOSE&&X>=2&&mine.length>=8){var big96=null;mine.forEach((function(id){if(!big96||units(id)>units(big96)||units(id)===units(big96)&&id<big96)big96=id}));var d96={},q96=[big96];d96[big96]=0;for(var qi96=0;qi96<q96.length;qi96++){var c96=q96[qi96];B.fortOut[c96].forEach((function(x){if(own(x)&&d96[x]===undefined){d96[x]=d96[c96]+1;q96.push(x)}}))}var op96=null,od96=1;mine.forEach((function(id){if(!B.atkOut[id].some(attackable))return;var dd=d96[id]===undefined?1e9:d96[id];if(dd>od96||dd===od96&&op96!==null&&id<op96){od96=dd;op96=id}}));if(op96&&room(op96)>=1&&units(op96)<4)return placeTo(op96,Math.min(4-units(op96),Math.max(1,Math.ceil(X*P.outpost))))}if(M100&&M100.asn&&!EK&&!S.placedThisTurn&&X>=2&&(tc[M100.asn]||0)>0&&tc[M100.asn]<=K100.asnStage){/*! FIX100_BOTMODES */
var stg100=null,sv100=-Infinity;placeable.forEach((function(f){var lo=Infinity;B.atkOut[f].forEach((function(g){if(T[g]&&T[g].owner===M100.asn)lo=Math.min(lo,units(g))}));if(lo===Infinity)return;var sv=units(f)-lo;if(sv>sv100||sv===sv100&&f<stg100){sv100=sv;stg100=f}}));if(stg100)return placeTo(stg100,Math.max(1,Math.round(X*K100.asnStageFrac)))}var pad=null,padEv=-Infinity;placeable.forEach((function(f){if(!B.atkOut[f].some(attackable))return;var ba=bestAttackFrom(f,room(f));if(ba&&P.pileW)ba={from:ba.from,to:ba.to,pCap:ba.pCap,u:ba.u,ev:ba.ev-P.pileW*units(f)};if(ba&&(ba.ev>padEv||ba.ev===padEv&&units(f)>units(pad))){padEv=ba.ev;pad=f}}));if(pad&&padEv>=THR){var padA=bestAttackFrom(pad,room(pad));if(SCR&&fortLeft&&imp(pad)<=1&&!hidden(pad)&&padA&&bk[padA.to]){var stg=stageFor(pad);if(stg&&room(stg)>=1&&(P.screen>=1||units(stg)>=3))return placeTo(stg,X)}if(SPR&&!S.placedThisTurn&&X>=4){var cdef=0;covers.forEach((function(c){if(c.id!==pad)cdef+=c.n}));var hold=Math.min(cdef,Math.floor(X*(opts.spreadHold==null?.3:opts.spreadHold)));if(hold>0)return placeTo(pad,X-hold)}return placeTo(pad,X)}var fb=null,fbS=-Infinity;placeable.forEach((function(id){var th=thr(id),border=B.atkOut[id].some(attackable)||th>0;if(!border)return;var s=th>0?th*imp(id)/(units(id)+1):-100+units(id)*.01;if(s>fbS){fbS=s;fb=id}}));return placeTo(fb||placeable[0],X)}function bestAttackFrom(f,extra){var best=null;B.atkOut[f].forEach((function(g){var e=evalAttack(f,g,extra);if(e&&(!best||e.ev>best.ev))best=e}));return best}if(S.phase==="place")return{type:"endPhase"};if(S.phase==="attack"){var foeS93={},nS93=0;if(R93)map.territories.forEach((function(t){if(typeof t.capitalSeat!=="number")return;var p93=S.players[t.capitalSeat-1];if(p93&&p93.id!==cid&&(tc[p93.id]||fogOn&&settings.fog!=="light")&&!friend(p93.id)&&!own(t.id)){foeS93[t.id]=1;nS93++}/*! FIX98_ROSEALIVE */}));var rose93=function(){var best=null;mine.forEach((function(f){if(units(f)<2)return;B.atkOut[f].forEach((function(g){if(!foeS93[g]||!attackable(g)||!canPlanCrownAttack(f,g))return;if(!best||units(f)>best.u||units(f)===best.u&&f<best.from)best={u:units(f),from:f,to:g}}))}));if(best)return{type:"attack",from:best.from,to:best.to};mine.forEach((function(f){var u=units(f);if(u<2)return;B.atkOut[f].forEach((function(c){if(foeS93[c]||!attackable(c)||!canPlanCrownAttack(f,c))return;var k=0;B.atkOut[c].forEach((function(x){if(foeS93[x])k++}));if(!k)return;if(assault(Math.min(u,80),units(c)+3*k+4,B.md(f,c,settings)).pCap<.85)return;if(!best||u>best.u||u===best.u&&f<best.from)best={u,from:f,to:c}}))}));return best?{type:"attack",from:best.from,to:best.to}:null};var lc=S.lastCapture;var ekm=EK&&lc?EKmove(lc):null;if(ekm)return ekm;/*! FIX100_BOTELIM */if(lc&&own(lc.from)&&own(lc.to)&&!EKskip){if(R93&&nS93){var k93=0;B.atkOut[lc.to].forEach((function(x){if(foeS93[x])k93++}));var want93=Math.min(CP&&lc.to===CP.cr?Infinity:4*k93+18,B.maxU[lc.to]!==undefined?B.maxU[lc.to]:Infinity);/*! FIX100_ROSESELIM */var n93=Math.min(units(lc.from)-1,want93-units(lc.to));if(k93&&n93>=1){var mv93={type:"moveIn",n:n93};var ok93=true;if(ENGINE.isLegal){try{ok93=ENGINE.isLegal(S,mv93)}catch(e){ok93=false}}if(ok93)return mv93}}var f0=lc.from,t0=lc.to;var contV=function(id,skip){var m=0;B.atkOut[id].forEach((function(g){if(g!==skip&&attackable(g))m=Math.max(m,gain(g))}));return m};var wTo=thr(t0)*imp(t0)+contV(t0)*P.chainW;var wFrom=thr(f0)*imp(f0)+contV(f0,t0)*.6;if(P.pushK){wFrom=wFrom/P.pushK;if(wTo<=0)wTo=.01}var avail=units(f0)+units(t0)-Math.max(1,keep(f0))-1;var n=0;if(avail>=1&&wTo>0)n=1+(wFrom<=0?avail:Math.floor(avail*wTo/(wTo+wFrom)))-units(t0);n=Math.min(n,units(f0)-1);if(EPV&&B.atkOut[t0].some((function(g){return T[g]&&T[g].owner===EPV}))&&!B.atkOut[f0].some((function(g){return g!==t0&&T[g]&&T[g].owner===EPV&&B.atkOut[t0].indexOf(g)<0})))n=Math.max(n,units(f0)-Math.max(1,keep(f0)));/*! FIX96_BOTBRAIN */if(n>=1){var mvF=rpFit({type:"moveIn",n},t0);if(mvF)return mvF}/*! FIX99_ROSESPARITY */}if(CP){var cpa=CP.attack();if(cpa)return cpa}/*! FIX181_INVBOTS */if(IP181){var ipa181=IP181.attack();if(ipa181)return ipa181}/*! FIX100_ROSESELIM */if(R93&&nS93){var rk93=rose93();if(rk93)return rk93}if(EK){var eka=EKattack();if(eka)return eka}/*! FIX100_BOTELIM */var ba=bestAttack();if(ba&&ba.ev>=THR)return{type:"attack",from:ba.from,to:ba.to};if(CP){var cps=CP.spare();if(cps)return cps}/*! FIX100_ROSESELIM */return{type:"endPhase"}}if(S.phase==="fortify"){/*! FIX121_ROSES_FORTIFY_RETURN */
function rosesKnownCounterattack(from, reinforcement) {
  var best = null;
  var source = T[from];
  if (!source || source.owner !== cid || source.units + reinforcement < 2) return null;
  var phaseState = Object.assign({}, S, {phase: "attack", terr: Object.create(T)});
  phaseState.terr[from] = Object.assign({}, source, {units: source.units + reinforcement});
  B.atkOut[from].forEach(function (to) {
    var target = T[to];
    if (to === "crown" || !target || !foePlayer(target.owner) || !(target.units >= 1)) return;
    var score = evalAttack(from, to, reinforcement);
    if (!score || score.pCap < .8 || score.ev < THR) return;
    if (reinforcement > 0) {
      var current = evalAttack(from, to, 0);
      if (current && current.pCap >= .8 && current.ev >= THR) return;
    }
    if (!ENGINE.isLegal(phaseState, {type: "attack", from: from, to: to})) return;
    if (!best || score.ev > best.ev) best = score;
  });
  return best;
}
function rosesFortifyReturn() {
  if (!R93 || settings.backToAttack !== true || !ENGINE.isLegal || S.toPlace > 0) return null;
  var resume = {type: "endPhase"};
  var trail = S.log || [];
  var last = trail[trail.length - 1];

  // Only a just-committed own fortification authorizes this extra attack phase.
  // Returning to Fortify appends a phase event, so no action-free loop is possible.
  if (last && last.type === "fortify" && last.player === cid &&
      rosesKnownCounterattack(last.to, 0) && ENGINE.isLegal(S, resume)) {
    return resume;
  }
  if (!(S.fortifiesUsed < fcap)) return null;

  var best = null;
  mine.forEach(function (from) {
    var preserve = Math.max(keep(from), Math.ceil(thr(from) * P.defK * P.fortK));
    var available = units(from) - preserve;
    if (available < 1) return;
    B.fortOut[from].forEach(function (to) {
      if (!own(to) || to === "crown") return;
      var ceiling = B.maxU[to];
      var n = ceiling === undefined ? available : Math.min(available, ceiling - units(to));
      if (n < 1) return;
      var move = {type: "fortify", from: from, to: to, n: n};
      if (!ENGINE.isLegal(S, move)) return;
      var next = rosesKnownCounterattack(to, n);
      if (next && (!best || next.ev > best.ev)) best = {move: move, ev: next.ev};
    });
  });
  return best ? best.move : null;
}
var rosesForward = rosesFortifyReturn();
if (rosesForward) return rosesForward;
if(SCR){var sk=strike();if(sk){var skF=rpFit({type:"fortify",from:sk.from,to:sk.to,n:sk.n},sk.to);if(skF)return skF}/*! FIX99_ROSESPARITY */var bb=bestAttack();if(bb&&bb.ev>=THR)return{type:"endPhase"}}var cap=fcap;if(!(S.fortifiesUsed<cap))return{type:"endTurn"};/*! FIX181_INVBOTS */if(IP181){var ipf181=IP181.fortify();if(ipf181)return ipf181}var dist={},q=[];mine.forEach((function(id){if(thr(id)>0){dist[id]=0;q.push(id)}}));if(!q.length)mine.forEach((function(id){if(B.atkOut[id].some(attackable)){dist[id]=0;q.push(id)}}));for(var qi=0;qi<q.length;qi++){var cur=q[qi];B.atkIn[cur].forEach((function(x){if(own(x)&&dist[x]===undefined&&B.fortOut[x].indexOf(cur)>=0){dist[x]=dist[cur]+1;q.push(x)}}))}/*! MAELSTROM_CURRENT_RESERVE */
var currentReserve=function(gate){
  if(!B.contsOf[gate].some(function(i){
    return CI[i].heldByMe&&CI[i].c.doors.indexOf(gate)>=0;
  }))return 0;
  var reserve=0;
  B.atkIn[gate].forEach(function(upstream){
    var edge=T[upstream];
    if(!edge||!foePlayer(edge.owner)||B.atkOut[gate].indexOf(upstream)>=0)return;
    B.atkIn[upstream].forEach(function(feeder){
      if(T[feeder]&&T[feeder].owner===edge.owner&&B.fortOut[feeder].indexOf(upstream)>=0){
        reserve=Math.max(reserve,units(feeder)-1);
      }
    });
  });
  return reserve;
};
var bestF=null,bestS=0;mine.forEach((function(s){var sur=units(s)-keep(s);if(sur<1)return;B.fortOut[s].forEach((function(d){if(!own(d))return;var sc=0,n=sur,th=thr(d);if(th>0){var deficit=Math.max(0,Math.ceil(th*P.defK*P.fortK)-units(d));if(thr(s)>0&&deficit<=0)return;if(thr(s)>0){n=Math.min(n,units(s)-Math.max(keep(s),Math.ceil(thr(s)*P.defK*P.fortK)));if(n<1)return}sc=(Math.min(n,deficit+2)+.1*(I93?Math.min(n,40):n))*imp(d)+.5}else if(dist[d]!==undefined&&(dist[s]===undefined||dist[d]<dist[s])){sc=P.walkW*(I93?Math.min(n,40):n)/(1+dist[d])}if(sc>bestS||sc===bestS&&bestF&&(n>bestF.n||
        (n===bestF.n&&map.id==="maelstrom-wbw1"&&D.smart&&
         currentReserve(d)>currentReserve(bestF.to)))){bestS=sc;bestF={type:"fortify",from:s,to:d,n}}}))}));if(SCR)mine.forEach((function(f){var n=units(f)-1;if(hidden(f)||imp(f)>1||n<3)return;if(!B.atkOut[f].some((function(g){if(!attackable(g))return false;gain(g);return!!bk[g]})))return;B.fortOut[f].forEach((function(s){if(!own(s)||!hidden(s)||B.fortOut[s].indexOf(f)<0)return;var sc=(.6+.05*n)*P.screen;if(sc>bestS){bestS=sc;bestF={type:"fortify",from:f,to:s,n}}}))}));if(bestF&&bestS>.3){var bfF=rpFit(bestF,bestF.to);if(bfF)return bfF}/*! FIX99_ROSESPARITY */return{type:"endTurn"}}return{type:"endTurn"}}return{choose,personaFor,assault,PERSONAS,VERSION:"bots-2",styleFor,teamStyleFor,STYLES,ekFor,MODES100:1,STYLE_REV:1};/*! FIX100_BOTMODES */ /*! FIX100_BOTELIM */}))
;
var BOTOFF_FP="5201f826.982229e4.164116",BOTOFF_WFP="5a284784.1651f837.328";
/*! BOTOFFMAIN1 worker side: checks the page's copy of its sources ({t:"src"}), then answers {t:"ask"} with WBW_BOT_BRAIN.choose on its own copy of the map and log. */
(function(){var E=self.LOB_ENGINE,B=self.WBW_BOT_BRAIN,M={},L=[],ok=false;function hash(s){var h1=0xdeadbeef,h2=0x41c6ce57,i,ch;for(i=0;i<s.length;i++){ch=s.charCodeAt(i);h1=Math.imul(h1^ch,2654435761);h2=Math.imul(h2^ch,1597334677)}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return(h2>>>0).toString(16)+"."+(h1>>>0).toString(16)+"."+s.length}self.onmessage=function(ev){var m=ev.data;if(!m)return;if(m.t==="src"){ok=typeof m.src==="string"&&hash(m.src)===BOTOFF_FP;self.postMessage({t:"hi",ok:ok,wfp:BOTOFF_WFP});return}if(!ok)return;if(m.t==="map"){M={};M[m.id]=m.map;L=[];return}if(m.t!=="ask")return;var r;try{if(m.lf)L=m.lv;else for(var i=0;i<m.lv.length;i++)L.push(m.lv[i]);var s=m.s;s.map=M[m.mid];s.log=L.slice();var o=m.o;o.map=s.map;var a=B.choose(s,m.cid,E,o);r={t:"ans",id:m.id,a:a,ek:B.ekFor?B.ekFor(s,m.cid):undefined}}catch(e){r={t:"ans",id:m.id,err:String(e&&e.message||e)}}self.postMessage(r)}})();
