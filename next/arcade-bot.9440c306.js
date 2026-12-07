/* arcade bot worker (FIX100_ARCADE_CHESS / FIX100_ARCADE_CHECKERS): runs a rules engine's botMove off the main thread so
   the board never freezes while the bot thinks. Message in: { id, url, global, state, tier, seed, ms }.
   It loads the engine sidecar named by the page (same origin, content-hashed name) once, then answers
   { id, ok, r: { move, depth, nodes, score, ms } } or { id, ok: false, err }. No network beyond that one engine file. */
'use strict';
self.onmessage = function (e) {
  var d = e.data || {};
  try {
    if (typeof d.url !== 'string' || !/^arcade-(chess|checkers)\.[0-9a-f]{8}\.js$/.test(d.url)) throw new Error('bad engine');
    if (!self[d.global]) importScripts(d.url);
    var api = self[d.global];
    if (!api || typeof api.botMove !== 'function') throw new Error('engine missing');
    var t0 = Date.now();
    // warm-up (sent when a game opens): a small search (40k nodes or 400 ms, whichever comes first) so the first real move is not spent on JIT start-up
    var r = d.warm ? api.botMove(d.state, { tier: 'WARLORD', seed: 1, nodeLimit: 40000, ms: 400, now: function () { return Date.now(); } }) : api.botMove(d.state, { tier: d.tier, seed: d.seed | 0, ms: d.ms, now: function () { return Date.now(); } });
    if (!r) throw new Error('no move');
    self.postMessage({ id: d.id, ok: true, r: { move: r.uci || r.move, depth: r.depth, nodes: r.nodes, score: r.score, ms: Date.now() - t0 } });
  } catch (x) {
    self.postMessage({ id: d.id, ok: false, err: String((x && x.message) || x) });
  }
};
