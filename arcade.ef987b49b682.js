/*
 * arcade.js — WAR BETWEEN WORLDS · THE ARCADE (standalone module)
 *
 * A cabinet of waiting-room mini-games for the board rail's ARCADE tab
 * (FLOW.md, "The board rail & the ARCADE tab", Tom 2026-11-29): PONG,
 * SNAKE, MUSTY'S MAZE, VOID SIEGE, KNIGHT ERRANT, CAMEL DASH,
 * GENERAL'S ASCENT and FLIGHT, skinned in the
 * ART-BIBLE material language (aged bronze, parchment, ink-navy,
 * Cinzel/Alegreya via the host page's CSS variables). The three 2026-11-30
 * cabinets (Tom's ruling) are original games in classic shapes — a maze
 * chaser, a formation shooter, a knight's side-scroller — drawn entirely
 * in code, no image assets. The three 2026-12-15 cabinets (Tom's ruling)
 * are a runner, a vertical jumper and a one-tap flyer in the same classic
 * shapes, drawn the same way.
 *
 * Self-contained: no external assets, no backend, no emoji in the chrome.
 * Exposes window.WBW_ARCADE with a single mount() entry point. Every game
 * simulation is pure logic (no DOM) and is exported for headless tests.
 * Every cabinet plays on touch and on keys: P or Esc pauses anywhere.
 *
 * Gold: arcade play earns NO gold (FLOW.md — open question, default NO).
 * Scores are personal bests only, kept per cabinet.
 */
(function (global) {
  'use strict';

  var VERSION = '1.3.0';
  var DEFAULT_STORAGE_KEY = 'wbw.arcade.bests.v1';

  /* ------------------------------------------------------------------ *
   * Storage — personal bests.
   *
   * Host adapter contract (either shape is accepted):
   *   Storage-like: { getItem(key) -> string|null, setItem(key, string) }
   *   Simple:       { get(key) -> string|null,     set(key, string) }
   * The host can back the adapter with its versioned localStorage bundle
   * (PERSISTENCE.md: the arcade bests live inside the player's device-cache
   * bundle under the key passed as options.storageKey). With no adapter the
   * module uses its own localStorage key, falling back to memory when
   * localStorage is unavailable (private mode, tests).
   * ------------------------------------------------------------------ */
  function memoryStore() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; }
    };
  }

  function defaultStore() {
    try {
      var ls = global.localStorage;
      if (!ls) return memoryStore();
      var probe = '__wbwa_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    } catch (e) {
      return memoryStore();
    }
  }

  function normaliseStore(adapter) {
    if (!adapter) return defaultStore();
    if (typeof adapter.getItem === 'function' && typeof adapter.setItem === 'function') return adapter;
    if (typeof adapter.get === 'function' && typeof adapter.set === 'function') {
      return {
        getItem: function (k) { var v = adapter.get(k); return v == null ? null : String(v); },
        setItem: function (k, v) { adapter.set(k, String(v)); },
        removeItem: function (k) { if (typeof adapter.remove === 'function') adapter.remove(k); }
      };
    }
    return defaultStore();
  }

  var BEST_KEYS = ['pong', 'snake', 'maze', 'siege', 'knight', 'dash', 'leap', 'flyer'];

  function loadBests(store, key) {
    var bests = {};
    BEST_KEYS.forEach(function (k) { bests[k] = 0; });
    try {
      var raw = store.getItem(key);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed) BEST_KEYS.forEach(function (k) {
          if (typeof parsed[k] === 'number' && parsed[k] >= 0) bests[k] = Math.floor(parsed[k]);
        });
      }
    } catch (e) { /* corrupt bests are a default, never a crash (PERSISTENCE.md) */ }
    return bests;
  }

  function saveBests(store, key, bests) {
    try {
      var out = {};
      BEST_KEYS.forEach(function (k) { out[k] = bests[k] || 0; });
      store.setItem(key, JSON.stringify(out));
    } catch (e) {}
  }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  /* ------------------------------------------------------------------ *
   * PONG — pure simulation (no DOM).
   * You are the left paddle. Score by putting the ball past the bronze
   * warden on the right; concede 5 and the match is done. Ball speeds up
   * a touch with every return and every point, and the warden quickens
   * as your score climbs — survival scoring: your points are your score.
   * ------------------------------------------------------------------ */
  function createPongSim(w, h) {
    w = w || 360; h = h || 480;
    var PADDLE_W = 10, PADDLE_H = 64, BALL_R = 6;
    var PLAYER_X = 14, AI_X = w - 14 - PADDLE_W;
    var s = {
      w: w, h: h,
      playerY: h / 2 - PADDLE_H / 2,
      aiY: h / 2 - PADDLE_H / 2,
      playerTarget: null,
      ball: { x: w / 2, y: h / 2, vx: 0, vy: 0 },
      score: 0, conceded: 0, over: false, won: false,
      dims: { paddleW: PADDLE_W, paddleH: PADDLE_H, ballR: BALL_R, playerX: PLAYER_X, aiX: AI_X }
    };

    function serve(dir) {
      var ang = (Math.random() * 0.6 - 0.3);
      var sp = 240;
      s.ball.x = w / 2; s.ball.y = h / 2;
      s.ball.vx = dir * sp * Math.cos(ang);
      s.ball.vy = sp * Math.sin(ang);
    }
    serve(1);

    s.setPlayerTarget = function (y) { s.playerTarget = (typeof y === 'number') ? y : null; };

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      // Player paddle eases toward its target (pointer or keys set it).
      if (s.playerTarget != null) {
        var centre = s.playerY + PADDLE_H / 2;
        var delta = s.playerTarget - centre;
        var maxMove = 560 * dt;
        if (Math.abs(delta) > 1) s.playerY += clamp(delta, -maxMove, maxMove);
      }
      s.playerY = clamp(s.playerY, 0, h - PADDLE_H);
      // The warden tracks the ball, capped; the cap rises with your score.
      var aiSpeed = 148 + s.score * 16;
      var aiCentre = s.aiY + PADDLE_H / 2;
      var aiDelta = s.ball.y - aiCentre;
      if (Math.abs(aiDelta) > 4) s.aiY += clamp(aiDelta, -aiSpeed * dt, aiSpeed * dt);
      s.aiY = clamp(s.aiY, 0, h - PADDLE_H);
      // Ball.
      var b = s.ball;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < BALL_R) { b.y = BALL_R; b.vy = Math.abs(b.vy); }
      if (b.y > h - BALL_R) { b.y = h - BALL_R; b.vy = -Math.abs(b.vy); }
      // Player paddle bounce.
      if (b.vx < 0 && b.x - BALL_R <= PLAYER_X + PADDLE_W && b.x - BALL_R >= PLAYER_X - BALL_R &&
          b.y >= s.playerY - BALL_R && b.y <= s.playerY + PADDLE_H + BALL_R) {
        b.x = PLAYER_X + PADDLE_W + BALL_R;
        var rel = clamp((b.y - (s.playerY + PADDLE_H / 2)) / (PADDLE_H / 2), -1, 1);
        var ang = rel * 1.0;
        var sp = Math.min(580, Math.sqrt(b.vx * b.vx + b.vy * b.vy) * 1.04 + 6);
        b.vx = sp * Math.cos(ang);
        b.vy = sp * Math.sin(ang);
      }
      // Warden paddle bounce.
      if (b.vx > 0 && b.x + BALL_R >= AI_X && b.x + BALL_R <= AI_X + PADDLE_W + BALL_R &&
          b.y >= s.aiY - BALL_R && b.y <= s.aiY + PADDLE_H + BALL_R) {
        b.x = AI_X - BALL_R;
        var rel2 = clamp((b.y - (s.aiY + PADDLE_H / 2)) / (PADDLE_H / 2), -1, 1);
        var ang2 = rel2 * 1.0;
        var sp2 = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        b.vx = -sp2 * Math.cos(ang2);
        b.vy = sp2 * Math.sin(ang2);
      }
      // Scoring.
      if (b.x < -BALL_R) {
        s.conceded += 1;
        if (s.conceded >= 5) { s.over = true; s.won = false; } else { serve(1); }
      } else if (b.x > w + BALL_R) {
        s.score += 1;
        if (s.score >= 10) { s.over = true; s.won = true; } else { serve(-1); }
      }
      return s;
    };

    s.reset = function () {
      s.score = 0; s.conceded = 0; s.over = false; s.won = false;
      s.playerY = h / 2 - PADDLE_H / 2;
      s.aiY = h / 2 - PADDLE_H / 2;
      s.playerTarget = null;
      serve(1);
      return s;
    };
    return s;
  }

  /* ------------------------------------------------------------------ *
   * SNAKE — pure simulation (no DOM). Grid logic, one step per tick.
   * Eat the golden stores, grow, do not eat yourself or the walls.
   * rng is injectable so tests can be deterministic.
   * ------------------------------------------------------------------ */
  function createSnakeSim(cols, rows, rng) {
    cols = cols || 18; rows = rows || 24; rng = rng || Math.random;
    var midY = Math.floor(rows / 2);
    var s = {
      cols: cols, rows: rows,
      snake: [], dir: { x: 1, y: 0 }, pendingDir: { x: 1, y: 0 },
      food: null, score: 0, over: false, won: false, tickMs: 150
    };

    function onSnake(x, y) {
      for (var i = 0; i < s.snake.length; i++) if (s.snake[i].x === x && s.snake[i].y === y) return true;
      return false;
    }
    function placeFood() {
      if (s.snake.length >= cols * rows) { s.food = null; s.won = true; s.over = true; return; }
      var x, y, guard = 0;
      do { x = Math.floor(rng() * cols); y = Math.floor(rng() * rows); guard++; }
      while (onSnake(x, y) && guard < 500);
      s.food = { x: x, y: y };
    }

    s.setDir = function (x, y) {
      // No reversing into your own neck.
      if (s.snake.length > 1 && x === -s.dir.x && y === -s.dir.y) return;
      if (x === s.pendingDir.x && y === s.pendingDir.y) return;
      s.pendingDir = { x: x, y: y };
    };

    s.step = function () {
      if (s.over) return s;
      s.dir = s.pendingDir;
      var head = { x: s.snake[0].x + s.dir.x, y: s.snake[0].y + s.dir.y };
      if (head.x < 0 || head.y < 0 || head.x >= cols || head.y >= rows) { s.over = true; return s; }
      var willEat = !!(s.food && head.x === s.food.x && head.y === s.food.y);
      var body = willEat ? s.snake : s.snake.slice(0, s.snake.length - 1);
      for (var i = 0; i < body.length; i++) {
        if (body[i].x === head.x && body[i].y === head.y) { s.over = true; return s; }
      }
      s.snake.unshift(head);
      if (willEat) {
        s.score += 1;
        s.tickMs = Math.max(80, 150 - s.score * 2);
        placeFood();
      } else {
        s.snake.pop();
      }
      return s;
    };

    s.reset = function () {
      s.snake = [{ x: 5, y: midY }, { x: 4, y: midY }, { x: 3, y: midY }];
      s.dir = { x: 1, y: 0 };
      s.pendingDir = { x: 1, y: 0 };
      s.score = 0; s.over = false; s.won = false; s.tickMs = 150;
      placeFood();
      return s;
    };
    s.reset();
    return s;
  }

  /* ------------------------------------------------------------------ *
   * MUSTY'S MAZE — pure simulation (no DOM). A maze chaser: the Musty
   * Merchant eats every gold dot while four hunters stalk him, each with
   * the classic brain — one chases his tile, one aims ahead of him, one
   * walks a patrol of the corners, one wanders. A mushroom lantern (the
   * power pellet) turns the hunters timid for a few seconds. Movement is
   * pixel-smooth with turns decided at tile centres; the player's wanted
   * direction is queued, exactly as the shape demands. rng injectable.
   * ------------------------------------------------------------------ */
  var MAZE_TILE = 24;
  var MAZE_MAP = [
    '###############',
    '#o....#......o#',
    '#.#.#.#.#####.#',
    '#.#.#...#...#.#',
    '#.#.###.#.#.#.#',
    '#.#.....#.#...#',
    '#.#.#.###.###.#',
    '#...#.....#...#',
    '#.#.#.#HHH#.#.#',
    '#...#.#H###...#',
    '#.#...#...#.#.#',
    '#.#.###.###.#.#',
    '#.#.....#...#.#',
    '#.#.#.#####.#.#',
    '#...#.#...#.#.#',
    '###.#.#.#.#.###',
    '#...#...#.....#',
    '#.#####.P.###.#',
    '#o....#......o#',
    '###############'
  ];
  var MAZE_GHOSTS = [
    { name: 'Biosis', color: '#F22626', brain: 'chase' },
    { name: 'Bob', color: '#00E0E0', brain: 'ambush' },
    { name: 'Gloop', color: '#F5A9C0', brain: 'patrol' },
    { name: 'Tommy', color: '#FF9A1F', brain: 'random' }
  ];
  var MAZE_WAYPOINTS = [{ x: 1, y: 1 }, { x: 13, y: 1 }, { x: 13, y: 18 }, { x: 1, y: 18 }];

  function createMazeSim(rng) {
    rng = rng || Math.random;
    var COLS = MAZE_MAP[0].length, ROWS = MAZE_MAP.length;
    var spawns = [], playerStart = null, fruitTile = { x: 7, y: 10 };
    MAZE_MAP.forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) {
        if (row[x] === 'H') spawns.push({ x: x, y: y });
        if (row[x] === 'P') playerStart = { x: x, y: y };
      }
    });

    function walkable(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false;
      return MAZE_MAP[ty][tx] !== '#';
    }
    function centre(tx, ty) { return { x: tx * MAZE_TILE + MAZE_TILE / 2, y: ty * MAZE_TILE + MAZE_TILE / 2 }; }
    function tileAt(px, py) { return { x: Math.floor(px / MAZE_TILE), y: Math.floor(py / MAZE_TILE) }; }

    var s = {
      cols: COLS, rows: ROWS, tile: MAZE_TILE, map: MAZE_MAP,
      score: 0, lives: 3, level: 1, over: false, won: false,
      dots: [], dotsLeft: 0, dotsEaten: 0,
      player: null, ghosts: [], frightT: 0, chain: 0,
      fruit: null, fruitT: 0, fruitSpawned: false, time: 0
    };

    function buildDots() {
      s.dots = []; s.dotsLeft = 0; s.dotsEaten = 0; s.fruitSpawned = false; s.fruit = null;
      MAZE_MAP.forEach(function (row, y) {
        var line = [];
        for (var x = 0; x < row.length; x++) {
          var v = row[x] === '.' ? 1 : (row[x] === 'o' ? 2 : 0);
          line.push(v);
          if (v) s.dotsLeft++;
        }
        s.dots.push(line);
      });
    }

    function makeEnt(tilePos, dir) {
      var c = centre(tilePos.x, tilePos.y);
      return { x: c.x, y: c.y, dir: { x: dir.x, y: dir.y }, want: { x: dir.x, y: dir.y } };
    }

    function resetPositions() {
      s.player = makeEnt(playerStart, { x: -1, y: 0 });
      s.ghosts = MAZE_GHOSTS.map(function (def, i) {
        var g = makeEnt(spawns[i % spawns.length], { x: 0, y: -1 });
        g.name = def.name; g.color = def.color; g.brain = def.brain;
        g.held = i * 1.6; g.wp = i % MAZE_WAYPOINTS.length;
        return g;
      });
      s.frightT = 0; s.chain = 0; s.fruit = null; s.fruitT = 0;
    }

    /* Decide an entity's direction at a tile centre. For the player this
       applies the queued want; for a hunter it runs its brain. */
    function decidePlayer(p) {
      var t = tileAt(p.x, p.y);
      if (walkable(t.x + p.want.x, t.y + p.want.y)) { p.dir.x = p.want.x; p.dir.y = p.want.y; }
      else if (!walkable(t.x + p.dir.x, t.y + p.dir.y)) { p.dir.x = 0; p.dir.y = 0; }
    }
    function decideGhost(g) {
      var t = tileAt(g.x, g.y);
      var opts = [];
      var DIRS = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];
      DIRS.forEach(function (d) {
        if (!walkable(t.x + d.x, t.y + d.y)) return;
        if (g.dir.x === -d.x && g.dir.y === -d.y && (g.dir.x || g.dir.y)) return; // no reversing
        opts.push(d);
      });
      if (!opts.length) { g.dir.x = -g.dir.x; g.dir.y = -g.dir.y; return; } // dead end: turn around
      var pt = tileAt(s.player.x, s.player.y);
      var target = pt, maximise = false;
      if (s.frightT > 0) { target = pt; maximise = true; }
      else if (g.brain === 'ambush') target = { x: pt.x + s.player.dir.x * 4, y: pt.y + s.player.dir.y * 4 };
      else if (g.brain === 'patrol') {
        var wp = MAZE_WAYPOINTS[g.wp];
        if (Math.abs(t.x - wp.x) + Math.abs(t.y - wp.y) <= 1) { g.wp = (g.wp + 1) % MAZE_WAYPOINTS.length; wp = MAZE_WAYPOINTS[g.wp]; }
        target = wp;
      }
      var pick = opts[0];
      if (g.brain === 'random' && s.frightT <= 0) {
        pick = opts[Math.floor(rng() * opts.length)];
      } else {
        var best = maximise ? -1 : Infinity;
        opts.forEach(function (d) {
          var dx = (t.x + d.x) - target.x, dy = (t.y + d.y) - target.y;
          var dist = dx * dx + dy * dy;
          if (maximise ? dist > best : dist < best) { best = dist; pick = d; }
        });
      }
      g.dir.x = pick.x; g.dir.y = pick.y;
    }

    /* Advance an entity pixel-wise; decisions fire exactly at tile centres,
       so the perpendicular axis is always centred while moving straight. */
    function centreDist(pos, sign) {
      var rel = (pos - MAZE_TILE / 2) % MAZE_TILE;
      if (rel < 0) rel += MAZE_TILE;
      var d = sign > 0 ? (MAZE_TILE - rel) % MAZE_TILE : rel;
      return d === 0 ? MAZE_TILE : d;
    }
    function advance(e, dt, speed, decide) {
      var remaining = speed * dt, guard = 0;
      while (remaining > 0 && guard++ < 5) {
        if (e.dir.x === 0 && e.dir.y === 0) { decide(e); if (e.dir.x === 0 && e.dir.y === 0) return; }
        var dist = e.dir.x !== 0 ? centreDist(e.x, e.dir.x) : centreDist(e.y, e.dir.y);
        if (dist > remaining) { e.x += e.dir.x * remaining; e.y += e.dir.y * remaining; remaining = 0; }
        else { e.x += e.dir.x * dist; e.y += e.dir.y * dist; remaining -= dist; decide(e); }
      }
    }

    s.setDir = function (x, y) {
      if (!s.player) return;
      s.player.want.x = x; s.player.want.y = y;
      // Reversing is instant, as it should be — no waiting for a centre.
      if ((x === -s.player.dir.x && y === -s.player.dir.y) && (x || y)) { s.player.dir.x = x; s.player.dir.y = y; }
    };

    function die() {
      s.lives -= 1;
      if (s.lives <= 0) { s.over = true; return; }
      resetPositions();
    }

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      s.time += dt;
      var lvl = s.level - 1;
      var pSpeed = Math.min(126, 102 + lvl * 4);
      var gSpeed = Math.min(120, 95 + lvl * 4);
      advance(s.player, dt, pSpeed, decidePlayer);
      // Eat what the Merchant stands on.
      var pt = tileAt(s.player.x, s.player.y);
      if (pt.x >= 0 && pt.y >= 0 && pt.x < COLS && pt.y < ROWS) {
        var cell = s.dots[pt.y][pt.x];
        if (cell) {
          s.dots[pt.y][pt.x] = 0; s.dotsLeft--; s.dotsEaten++;
          if (cell === 2) { s.score += 50; s.frightT = Math.max(2.5, 6.5 - lvl * 0.5); s.chain = 0; }
          else s.score += 10;
          if (s.dotsEaten >= 70 && !s.fruitSpawned) { s.fruitSpawned = true; s.fruit = fruitTile; s.fruitT = 9; }
          if (s.dotsLeft <= 0) { s.level++; buildDots(); resetPositions(); return s; }
        }
        if (s.fruit && pt.x === s.fruit.x && pt.y === s.fruit.y) { s.score += 200; s.fruit = null; }
      }
      if (s.fruit) { s.fruitT -= dt; if (s.fruitT <= 0) s.fruit = null; }
      if (s.frightT > 0) s.frightT -= dt;
      for (var i = 0; i < s.ghosts.length; i++) {
        var g = s.ghosts[i];
        if (g.held > 0) { g.held -= dt; continue; }
        advance(g, dt, s.frightT > 0 ? 56 : gSpeed, decideGhost);
        var dx = g.x - s.player.x, dy = g.y - s.player.y;
        if (dx * dx + dy * dy < 13 * 13) {
          if (s.frightT > 0) {
            s.score += 200 * Math.pow(2, Math.min(3, s.chain)); s.chain++;
            var home = centre(spawns[i % spawns.length].x, spawns[i % spawns.length].y);
            g.x = home.x; g.y = home.y; g.held = 1.6; g.dir = { x: 0, y: -1 };
          } else { die(); return s; }
        }
      }
      return s;
    };

    s.reset = function () {
      s.score = 0; s.lives = 3; s.level = 1; s.over = false; s.won = false; s.time = 0;
      buildDots(); resetPositions();
      return s;
    };
    s.reset();
    return s;
  }

  /* ------------------------------------------------------------------ *
   * VOID SIEGE — pure simulation (no DOM). A vertical formation shooter
   * in Outer Reaches colours: the enemy enters in curves, settles into a
   * swaying formation, and takes turns diving at your ship. The cannon
   * fires on its own by default (autoFire) — steering is the game; a
   * manual trigger is there for those who want it. rng injectable.
   * ------------------------------------------------------------------ */
  function createSiegeSim(rng) {
    rng = rng || Math.random;
    var W = 360, H = 480;
    var s = {
      w: W, h: H, score: 0, lives: 3, wave: 1, over: false, won: false, time: 0,
      ship: { x: W / 2, y: 424, r: 10, invuln: 0 },
      target: null, keyX: 0, keyY: 0, autoFire: true, manualFire: false,
      bullets: [], ebullets: [], enemies: [], stars: [],
      fireCd: 0, diveCd: 2.4, waveT: 0
    };
    var i;
    for (i = 0; i < 70; i++) s.stars.push({ x: rng() * W, y: rng() * H, v: 12 + rng() * 38 });

    function slotX(col) { return 52 + col * 64; }
    function slotY(row) { return 66 + row * 30; }
    function spawnWave() {
      s.enemies = []; s.ebullets = []; s.waveT = 0; s.diveCd = 2.4;
      var idx = 0;
      for (var row = 0; row < 4; row++) for (var col = 0; col < 5; col++) {
        var fromLeft = idx % 2 === 0;
        s.enemies.push({
          col: col, row: row, state: 'enter', t: -idx * 0.13, dur: 1.5,
          x: fromLeft ? -30 : W + 30, y: 30, sx: fromLeft ? -30 : W + 30,
          fireCd: 2 + rng() * 3.5, diveT: 0, shotDone: false
        });
        idx++;
      }
    }
    function formPos(e) {
      return {
        x: slotX(e.col) + Math.sin(s.waveT * 0.6) * 16,
        y: slotY(e.row) + Math.min(54, s.waveT * 1.5)
      };
    }
    function bez(p0, p1, p2, t) {
      var u = 1 - t;
      return u * u * p0 + 2 * u * t * p1 + t * t * p2;
    }

    function hitShip() {
      s.lives -= 1;
      s.ebullets = [];
      s.ship.invuln = 2.2;
      if (s.lives <= 0) s.over = true;
    }

    s.setTarget = function (x, y) { s.target = (typeof x === 'number') ? { x: x, y: y } : null; };
    s.setKeys = function (x, y) { s.keyX = x; s.keyY = y; };
    s.setManualFire = function (b) { s.manualFire = !!b; };

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      s.time += dt; s.waveT += dt;
      var j, e, b;
      for (j = 0; j < s.stars.length; j++) { var st = s.stars[j]; st.y += st.v * dt; if (st.y > H) { st.y = 0; st.x = rng() * W; } }
      // Ship: keys add velocity; a pointer target overrides with a fast ease.
      var sh = s.ship;
      if (s.target) {
        var dx = s.target.x - sh.x, dy = s.target.y - sh.y;
        var maxM = 980 * dt;
        var dd = Math.sqrt(dx * dx + dy * dy);
        if (dd > 1) { var m = Math.min(maxM, dd); sh.x += dx / dd * m; sh.y += dy / dd * m; }
      }
      sh.x += s.keyX * 265 * dt; sh.y += s.keyY * 265 * dt;
      sh.x = clamp(sh.x, 14, W - 14); sh.y = clamp(sh.y, 296, H - 26);
      if (sh.invuln > 0) sh.invuln -= dt;
      // Cannon.
      s.fireCd -= dt;
      if ((s.autoFire || s.manualFire) && s.fireCd <= 0) {
        s.bullets.push({ x: sh.x, y: sh.y - 14 });
        s.fireCd = 0.24;
      }
      for (j = s.bullets.length - 1; j >= 0; j--) { b = s.bullets[j]; b.y -= 540 * dt; if (b.y < -12) s.bullets.splice(j, 1); }
      for (j = s.ebullets.length - 1; j >= 0; j--) {
        b = s.ebullets[j]; b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y > H + 12 || b.y < -12 || b.x < -12 || b.x > W + 12) s.ebullets.splice(j, 1);
      }
      // Enemies.
      s.diveCd -= dt;
      if (s.diveCd <= 0) {
        var formed = s.enemies.filter(function (en) { return en.state === 'form'; });
        if (formed.length) {
          e = formed[Math.floor(rng() * formed.length)];
          e.state = 'dive'; e.diveT = 0; e.shotDone = false;
          e.p0 = { x: e.x, y: e.y };
          e.p1 = { x: sh.x, y: e.y + 175 };
          e.p2 = { x: sh.x + (sh.x - e.x) * 0.4, y: H + 34 };
        }
        s.diveCd = Math.max(1.1, 2.6 - s.wave * 0.18) * (0.7 + rng() * 0.6);
      }
      for (j = s.enemies.length - 1; j >= 0; j--) {
        e = s.enemies[j];
        if (e.state === 'enter') {
          e.t += dt;
          if (e.t < 0) continue;
          var tt = Math.min(1, e.t / e.dur);
          var fp = formPos(e);
          e.x = bez(e.sx, (e.sx + fp.x) / 2, fp.x, tt);
          e.y = bez(30, 196, fp.y, tt);
          if (tt >= 1) e.state = 'form';
          continue;
        }
        if (e.state === 'form') { var fp2 = formPos(e); e.x = fp2.x; e.y = fp2.y; }
        else if (e.state === 'dive') {
          e.diveT += dt / 2.4;
          if (!e.shotDone && e.diveT >= 0.4) { e.shotDone = true; enemyShoot(e); }
          if (e.diveT >= 1) { e.state = 'return'; e.t = 0; e.x = e.p2.x; e.y = -22; }
          else { e.x = bez(e.p0.x, e.p1.x, e.p2.x, e.diveT); e.y = bez(e.p0.y, e.p1.y, e.p2.y, e.diveT); }
        } else if (e.state === 'return') {
          e.t += dt / 0.9;
          var fp3 = formPos(e);
          var rt = Math.min(1, e.t);
          e.x += (fp3.x - e.x) * Math.min(1, rt * 1.6);
          e.y += (fp3.y - e.y) * Math.min(1, rt * 1.6);
          if (e.t >= 1) { e.state = 'form'; }
        }
        // Enemy fire (formed and diving only).
        if (e.state === 'form' || e.state === 'dive') {
          e.fireCd -= dt;
          if (e.fireCd <= 0) {
            if (rng() < 0.85) enemyShoot(e);
            e.fireCd = Math.max(1.4, 2.4 + rng() * 3.2 - s.wave * 0.08);
          }
        }
        // Ship collision.
        if (sh.invuln <= 0) {
          var cdx = e.x - sh.x, cdy = e.y - sh.y;
          if (cdx * cdx + cdy * cdy < 18 * 18) { s.enemies.splice(j, 1); hitShip(); if (s.over) return s; continue; }
        }
      }
      function enemyShoot(en) {
        var ddx = sh.x - en.x, ddy = sh.y - en.y;
        var len = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
        var spd = 168 + s.wave * 9;
        var spread = (rng() - 0.5) * 0.35;
        var cos = Math.cos(spread), sin = Math.sin(spread);
        var nx = ddx / len, ny = ddy / len;
        s.ebullets.push({ x: en.x, y: en.y + 8, vx: (nx * cos - ny * sin) * spd, vy: (nx * sin + ny * cos) * spd });
      }
      // Bullets vs enemies.
      for (j = s.bullets.length - 1; j >= 0; j--) {
        b = s.bullets[j];
        var hit = false;
        for (var k = 0; k < s.enemies.length; k++) {
          e = s.enemies[k];
          if (e.state === 'enter' && e.t < 0) continue;
          var bdx = e.x - b.x, bdy = e.y - b.y;
          if (bdx * bdx + bdy * bdy < 15 * 15) {
            s.score += e.state === 'dive' ? 100 : (e.row === 0 ? 80 : 50);
            s.enemies.splice(k, 1); hit = true; break;
          }
        }
        if (hit) s.bullets.splice(j, 1);
      }
      // Enemy bolts vs ship.
      if (sh.invuln <= 0) {
        for (j = s.ebullets.length - 1; j >= 0; j--) {
          b = s.ebullets[j];
          var sdx = b.x - sh.x, sdy = b.y - sh.y;
          if (sdx * sdx + sdy * sdy < 11 * 11) { hitShip(); if (s.over) return s; break; }
        }
      }
      if (!s.enemies.length && !s.over) { s.wave++; spawnWave(); }
      return s;
    };

    s.reset = function () {
      s.score = 0; s.lives = 3; s.wave = 1; s.over = false; s.won = false; s.time = 0;
      s.ship.x = W / 2; s.ship.y = 424; s.ship.invuln = 0;
      s.target = null; s.keyX = 0; s.keyY = 0; s.manualFire = false;
      s.bullets = []; s.fireCd = 0;
      spawnWave();
      return s;
    };
    s.reset();
    return s;
  }

  /* ------------------------------------------------------------------ *
   * KNIGHT ERRANT — pure simulation (no DOM). A side-scroller in Old
   * Kingdoms colours: run, leap, stomp what walks, gather the gold,
   * reach the gate banner. Feel is the spec (Run E: input acknowledged
   * inside a frame, motion eased): ground/air acceleration, variable
   * jump height, 90 ms coyote time, 120 ms jump buffering. Levels are
   * hand-authored strings — '#' stone, 'C' coin, 'S' slime, 'P' the
   * knight's start, 'F' the gate banner, '.' open air.
   * ------------------------------------------------------------------ */
  var KNIGHT_TILE = 30;
  var KNIGHT_LEVELS = [
    [
      '................................................',
      '................................................',
      '................................................',
      '................................................',
      '................................................',
      '................................................',
      '................................................',
      '................................................',
      '..........................................C.....',
      '.........................................###....',
      '..........###.......CCC..............###........',
      '.....CCC...................CC....###............',
      '..P...........S...............S............S..F.',
      '####################...#############...#########',
      '####################...#############...#########',
      '####################...#############...#########'
    ],
    [
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '................................................................',
      '........................................................CCC.....',
      '.................CC.......CCC................CCC.......###......',
      '.................##.......###........##......###................',
      '..P.......S.............S........S.........S...............S..F.',
      '################....################....############...#########',
      '################....################....############...#########',
      '################....################....############...#########'
    ],
    [
      '................................................................................',
      '................................................................................',
      '................................................................................',
      '................................................................................',
      '................................................................................',
      '................................................................................',
      '................................................................................',
      '..........................................................C..C..C..C..C.........',
      '........................................................####################....',
      '................................................................................',
      '........CCC...................CCC.................CCC.........###.CCC...........',
      '........###...................###.................###.............###...........',
      '..P.........S..............S........S...........S........S............S......F..',
      '####################...###################...###############...#################',
      '####################...###################...###############...#################',
      '####################...###################...###############...#################'
    ]
  ];

  function createKnightSim() {
    var T = KNIGHT_TILE;
    var s = {
      score: 0, lives: 3, level: 1, over: false, won: false, time: 0, coins: 0,
      input: { left: false, right: false }, jumpBuf: 0, jumpHeld: false,
      player: null, enemies: [], grid: [], cols: 0, rows: 16,
      flag: null, camX: 0, levelStartScore: 0, taken: {}
    };

    function solid(tx, ty) {
      if (tx < 0 || tx >= s.cols) return true;
      if (ty < 0 || ty >= s.rows) return false;
      return s.grid[ty][tx] === '#';
    }
    function loadLevel(idx) {
      s.level = idx + 1;
      s.grid = KNIGHT_LEVELS[idx];
      s.rows = s.grid.length;
      s.cols = s.grid[0].length;
      s.enemies = []; s.taken = {}; s.coins = 0;
      for (var y = 0; y < s.rows; y++) for (var x = 0; x < s.cols; x++) {
        var ch = s.grid[y][x];
        if (ch === 'P') s.player = { x: x * T + 5, y: y * T + 4, w: 20, h: 26, vx: 0, vy: 0, face: 1, onGround: false, coyote: 0, run: 0 };
        if (ch === 'F') s.flag = { x: x, y: y };
        if (ch === 'S') s.enemies.push({ x: x * T + 3, y: y * T + 14, w: 24, h: 16, dir: -1, speed: 34 + (idx * 7) + (x % 3) * 5, vy: 0, alive: true, onGround: false });
      }
      s.camX = 0;
    }
    function moveBody(b, dt, isPlayer) {
      // Horizontal.
      b.x += b.vx * dt;
      var ty0 = Math.floor(b.y / T), ty1 = Math.floor((b.y + b.h - 1) / T);
      if (b.vx > 0) {
        var txR = Math.floor((b.x + b.w) / T);
        for (var ty = ty0; ty <= ty1; ty++) if (solid(txR, ty)) { b.x = txR * T - b.w - 0.01; b.hitWall = true; b.vx = 0; break; }
      } else if (b.vx < 0) {
        var txL = Math.floor(b.x / T);
        for (var ty2 = ty0; ty2 <= ty1; ty2++) if (solid(txL, ty2)) { b.x = (txL + 1) * T + 0.01; b.hitWall = true; b.vx = 0; break; }
      }
      // Vertical.
      b.y += b.vy * dt;
      b.onGround = false;
      var tx0 = Math.floor(b.x / T), tx1 = Math.floor((b.x + b.w - 1) / T);
      if (b.vy > 0) {
        var tyB = Math.floor((b.y + b.h) / T);
        for (var tx = tx0; tx <= tx1; tx++) if (solid(tx, tyB)) { b.y = tyB * T - b.h; b.vy = 0; b.onGround = true; break; }
      } else if (b.vy < 0) {
        var tyT = Math.floor(b.y / T);
        for (var tx2 = tx0; tx2 <= tx1; tx2++) if (solid(tx2, tyT)) { b.y = (tyT + 1) * T + 0.01; b.vy = 0; break; }
      }
    }
    function die() {
      s.lives -= 1;
      if (s.lives <= 0) { s.over = true; return; }
      s.score = s.levelStartScore;
      loadLevel(s.level - 1);
    }

    s.pressJump = function () { s.jumpBuf = 0.12; s.jumpHeld = true; };
    s.releaseJump = function () {
      s.jumpHeld = false;
      var p = s.player;
      if (p && p.vy < -290) p.vy = -290; // variable height: let go, rise less
    };
    s.setMove = function (dir) { s.input.left = dir < 0; s.input.right = dir > 0; };

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      s.time += dt;
      var p = s.player;
      var want = (s.input.right ? 1 : 0) - (s.input.left ? 1 : 0);
      var accel = p.onGround ? 2600 : 1700;
      if (want !== 0) { p.vx = clamp(p.vx + want * accel * dt, -172, 172); p.face = want; }
      else if (p.onGround) { var f = 3000 * dt; p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f; }
      if (p.onGround) { p.coyote = 0.09; p.run += Math.abs(p.vx) * dt * 0.055; } else p.coyote -= dt;
      if (s.jumpBuf > 0) s.jumpBuf -= dt;
      if (s.jumpBuf > 0 && (p.onGround || p.coyote > 0)) {
        p.vy = -650; p.onGround = false; p.coyote = 0; s.jumpBuf = 0;
      }
      p.vy = Math.min(760, p.vy + 1900 * dt);
      p.hitWall = false;
      moveBody(p, dt, true);
      if (p.y > s.rows * T + 30) { die(); return s; }
      // Slimes: walk, turn at walls and at edges, fall with gravity.
      for (var i = 0; i < s.enemies.length; i++) {
        var e = s.enemies[i];
        if (!e.alive) continue;
        if (e.onGround) {
          var aheadX = e.dir > 0 ? e.x + e.w + 2 : e.x - 2;
          if (!solid(Math.floor(aheadX / T), Math.floor((e.y + e.h + 4) / T))) e.dir = -e.dir;
        }
        e.vx = e.dir * e.speed;
        e.vy = Math.min(700, e.vy + 1900 * dt);
        e.hitWall = false;
        moveBody(e, dt, false);
        if (e.hitWall) e.dir = -e.dir;
        if (e.y > s.rows * T + 60) { e.alive = false; continue; }
        // Meeting the knight.
        if (p.x < e.x + e.w && p.x + p.w > e.x && p.y < e.y + e.h && p.y + p.h > e.y) {
          if (p.vy > 40 && (p.y + p.h) - e.y < 15) {
            e.alive = false; s.score += 100;
            p.vy = s.jumpHeld ? -640 : -430; p.onGround = false;
          } else { die(); return s; }
        }
      }
      // Coins in the tiles the knight overlaps.
      var cx0 = Math.floor(p.x / T), cx1 = Math.floor((p.x + p.w) / T);
      var cy0 = Math.floor(p.y / T), cy1 = Math.floor((p.y + p.h) / T);
      for (var cy = cy0; cy <= cy1; cy++) for (var cx = cx0; cx <= cx1; cx++) {
        if (cx < 0 || cy < 0 || cx >= s.cols || cy >= s.rows) continue;
        if (s.grid[cy][cx] === 'C' && !s.taken[cx + ',' + cy]) {
          s.taken[cx + ',' + cy] = true; s.coins++; s.score += 50;
        }
      }
      // The gate banner.
      if (s.flag && p.x + p.w > s.flag.x * T && p.x < (s.flag.x + 1) * T &&
          p.y + p.h > (s.flag.y - 1) * T && p.y < (s.flag.y + 1) * T) {
        s.score += 250;
        if (s.level >= KNIGHT_LEVELS.length) { s.won = true; s.over = true; }
        else { s.levelStartScore = s.score; loadLevel(s.level); }
        return s;
      }
      s.camX = clamp(p.x + p.w / 2 - 180, 0, Math.max(0, s.cols * T - 360));
      return s;
    };

    s.reset = function () {
      s.score = 0; s.lives = 3; s.over = false; s.won = false; s.time = 0;
      s.levelStartScore = 0; s.jumpBuf = 0; s.jumpHeld = false;
      s.input.left = false; s.input.right = false;
      loadLevel(0);
      return s;
    };
    s.reset();
    return s;
  }

  /* ------------------------------------------------------------------ *
   * CAMEL DASH — pure simulation (no DOM). An endless runner in the
   * classic three-lane shape: Camel Hand flees down the war road with
   * the spoils, the bronze Warden on his heels. Leap troop stacks and
   * warp rifts, duck war banners, pocket the loose spoils. Zones
   * rotate every 400 paces. rng injectable for tests. (Lane module:
   * wbw-arcade-runner/runner.js, folded in 2026-12-15.)
   * ------------------------------------------------------------------ */
  var VIEW = 55;              // paces of road visible ahead
  var CLEAR_H = 0.42;         // jump height that clears a stack / rift
  var DASH_GRAVITY = 8.4;
  var JUMP_VEL = 3.3;
  var SLIDE_TIME = 0.6;
  var ZONES = ['fields', 'wastes', 'marches', 'reaches'];
  var ZONE_LEN = 400;         // paces per country

  function createDashSim(rng) {
    rng = rng || Math.random;
    var s = {
      distance: 0,          // paces run
      speed: 9,             // paces per second, ramps with distance
      lane: 0,              // target lane: -1, 0, 1
      lanePos: 0,           // smoothed lane position (float)
      y: 0,                 // jump height, 0 = ground
      vy: 0,
      sliding: 0,           // seconds of slide remaining
      runPhase: 0,          // gallop cycle, for the painter
      obstacles: [],        // { kind, lane, d, resolved }
      spoils: [],           // { lane, d, h, taken }
      spoilsGot: 0,
      score: 0,
      over: false,
      hitKind: null,        // what ended the run
      zone: 0,              // index into ZONES
      zoneFlash: 0,         // seconds left on the zone-name flash
      nextSpawn: 26,        // paces until the next obstacle spawn
      nextSpoils: 60        // paces until the next ground spoil line
    };

    function spawnObstacle() {
      var roll = rng();
      var d = VIEW + 6 + rng() * 8;
      // Keep spawn rows separable: never drop a new hazard within
      // 8 paces of one already on the road, or two fair rows could
      // stack into an unfair wall.
      s.obstacles.forEach(function (o) {
        if (o.d > d - 8) d = o.d + 8 + rng() * 3;
      });
      if (roll < 0.09) {
        s.obstacles.push({ kind: 'rift', lane: 0, d: d, resolved: false });
      } else if (roll < 0.34) {
        // Two lanes blocked on one row — never all three; the open
        // lane is the road through.
        var open = Math.floor(rng() * 3) - 1;
        [-1, 0, 1].forEach(function (ln) {
          if (ln === open) return;
          s.obstacles.push({
            kind: rng() < 0.45 ? 'banner' : 'stack',
            lane: ln, d: d, resolved: false
          });
        });
        maybeArc(d);
      } else {
        var lane = Math.floor(rng() * 3) - 1;
        var kind = rng() < 0.42 ? 'banner' : 'stack';
        s.obstacles.push({ kind: kind, lane: lane, d: d, resolved: false });
        if (kind === 'stack') maybeArc(d);
      }
      // The faster the run, the more road between hazards.
      s.nextSpawn = (11 + rng() * 6) + s.speed * (0.52 + rng() * 0.3);
    }

    function maybeArc(stackD) {
      if (rng() >= 0.45) return;
      var lane = null;
      s.obstacles.forEach(function (o) { if (o.d === stackD && o.kind === 'stack') lane = o.lane; });
      if (lane == null) return;
      for (var i = 0; i < 4; i++) {
        s.spoils.push({
          lane: lane, d: stackD + 3.2 - i * 2.1,
          h: 0.35 + Math.sin((i / 3) * Math.PI) * 0.55, taken: false
        });
      }
    }

    function spawnSpoilLine() {
      var lane = Math.floor(rng() * 3) - 1;
      var base = VIEW + 4;
      for (var i = 0; i < 4; i++) {
        s.spoils.push({ lane: lane, d: base + i * 1.7, h: 0, taken: false });
      }
      s.nextSpoils = 42 + rng() * 38;
    }

    s.move = function (dir) {
      if (s.over) return;
      s.lane = clamp(s.lane + (dir < 0 ? -1 : 1), -1, 1);
    };

    s.jump = function () {
      if (s.over) return;
      if (s.y <= 0) { s.vy = JUMP_VEL; s.sliding = 0; }
    };

    s.duck = function () {
      if (s.over) return;
      if (s.y > 0) s.vy = Math.min(s.vy, -6); // slam down into the slide
      s.sliding = SLIDE_TIME;
    };

    function myLane() { return Math.round(s.lanePos); }

    function collide(o) {
      if (o.kind === 'rift') {
        if (s.y <= CLEAR_H) { endRun('rift'); }
        return;
      }
      if (Math.abs(s.lanePos - o.lane) >= 0.5) return; // another lane entirely
      if (o.kind === 'stack') {
        if (s.y <= CLEAR_H) endRun('stack');
      } else if (o.kind === 'banner') {
        if (!(s.sliding > 0 && s.y <= 0.05)) endRun('banner');
      }
    }

    function endRun(kind) {
      s.over = true;
      s.hitKind = kind;
    }

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      dt = Math.min(dt, 0.05);
      var prevZone = s.zone;
      s.distance += s.speed * dt;
      s.speed = Math.min(26, 9 + s.distance * 0.011);
      s.zone = Math.floor(s.distance / ZONE_LEN) % ZONES.length;
      if (s.zone !== prevZone) s.zoneFlash = 2.2;
      if (s.zoneFlash > 0) s.zoneFlash -= dt;
      s.runPhase += dt * (6 + s.speed * 0.55);

      // Lane glide — fast, slightly springy.
      var dl = s.lane - s.lanePos;
      if (Math.abs(dl) > 0.001) {
        var stepMax = 7.5 * dt;
        s.lanePos += clamp(dl, -stepMax, stepMax);
      } else {
        s.lanePos = s.lane;
      }

      // Jump / gravity / slide.
      if (s.y > 0 || s.vy > 0) {
        s.y += s.vy * dt;
        s.vy -= DASH_GRAVITY * dt;
        if (s.y <= 0) { s.y = 0; s.vy = 0; }
      }
      if (s.sliding > 0) s.sliding -= dt;

      // Spawning, counted in paces scrolled.
      var scrolled = s.speed * dt;
      s.nextSpawn -= scrolled;
      if (s.nextSpawn <= 0) spawnObstacle();
      s.nextSpoils -= scrolled;
      if (s.nextSpoils <= 0) spawnSpoilLine();

      // Scroll the world; resolve obstacles as they reach the runner.
      var i;
      for (i = s.obstacles.length - 1; i >= 0; i--) {
        var o = s.obstacles[i];
        o.d -= scrolled;
        if (!o.resolved && o.d <= 0.6) {
          o.resolved = true;
          collide(o);
          if (s.over) return s;
        }
        if (o.d < -3) s.obstacles.splice(i, 1);
      }
      for (i = s.spoils.length - 1; i >= 0; i--) {
        var c = s.spoils[i];
        c.d -= scrolled;
        if (!c.taken && c.d <= 0.6 && c.d >= -0.9 &&
            Math.abs(s.lanePos - c.lane) < 0.5 &&
            Math.abs(s.y - c.h) < 0.5) {
          c.taken = true;
          s.spoilsGot += 1;
        }
        if (c.d < -3 || c.taken) s.spoils.splice(i, 1);
      }

      s.score = Math.floor(s.distance) + s.spoilsGot * 15;
      return s;
    };

    s.reset = function () {
      s.distance = 0; s.speed = 9;
      s.lane = 0; s.lanePos = 0;
      s.y = 0; s.vy = 0; s.sliding = 0;
      s.runPhase = 0;
      s.obstacles = []; s.spoils = [];
      s.spoilsGot = 0; s.score = 0;
      s.over = false; s.hitKind = null;
      s.zone = 0; s.zoneFlash = 0;
      s.nextSpawn = 26; s.nextSpoils = 60;
      return s;
    };
    return s;
  }

  /* ------------------------------------------------------------------ *
   * GENERAL'S ASCENT — pure simulation (no DOM). A vertical jumper in
   * the classic bouncing shape: the general falls, lands on a ledge,
   * and is thrown back up; steer him ledge to ledge up through the
   * worlds. Ledges come in three kinds — sound parchment, patrolling
   * (they drift side to side), and cracked (they crumble under his
   * boots and give NO bounce). A bronze spring on a ledge throws him
   * far higher. Gold coins hang above the ledges. The camera only ever
   * climbs; fall past its foot and the run is done. World y grows
   * DOWNWARD: the parade ground sits at y=452 and every metre climbed
   * is 10px of altitude won. rng is injectable for tests.
   * ------------------------------------------------------------------ */
  var LEAP_ZONES = ['THE MARCHES', 'THE FOUNDRY', 'THE THRONES', 'THE REACHES'];
  var LEAP_ZONE_PX = 1500; // altitude per world band, then they cycle

  function createLeapSim(rng) {
    rng = rng || Math.random;
    var W = 360, H = 480;
    var GRAV = 1500, BOUNCE_VY = 835, SPRING_VY = 1430, MAX_FALL = 900;
    var PLAT_W = 64, PLAT_H = 12, GROUND_Y = 452;
    var s = {
      w: W, h: H,
      score: 0, gold: 0, height: 0, over: false, won: false, time: 0,
      camY: 0, topY: 0,
      input: { left: false, right: false },
      targetX: null, tilt: 0, tiltOn: false,
      player: null, platforms: [], coins: [],
      dims: { platW: PLAT_W, platH: PLAT_H, groundY: GROUND_Y, zonePx: LEAP_ZONE_PX }
    };

    function altitude() { return Math.max(0, GROUND_Y - s.topY); }
    function markLanding(pl) {
      if (pl.kind === 'break') { s.chain = 0; s.chainUntil = 0; return; }
      if (pl.y >= s.bestLedgeY) return;
      s.bestLedgeY = pl.y;
      s.chain = s.time < s.chainUntil ? s.chain + 1 : 1;
      s.chainUntil = s.time + 2.5;
      s.bestChain = Math.max(s.bestChain, s.chain);
      if (s.chain === 3 || (s.chain > 3 && s.chain % 3 === 0)) {
        s.bonus += 20;
        s.chainFlash = s.time + 0.8;
      }
    }

    function makePlatform(y, forceKind) {
      var alt = Math.max(0, GROUND_Y - y);
      var kind = forceKind || 'std';
      if (!forceKind) {
        var r = rng();
        var moveP = Math.min(0.30, 0.10 + alt / 26000);
        var breakP = alt < 500 ? 0 : Math.min(0.24, 0.07 + alt / 30000);
        if (r < breakP && s._lastKind !== 'break') kind = 'break';
        else if (r < breakP + moveP) kind = 'move';
      }
      s._lastKind = kind;
      var p = {
        x: Math.floor(rng() * (W - PLAT_W)), y: y, w: PLAT_W, h: PLAT_H,
        kind: kind, baseX: 0, phase: rng() * 6.2832,
        range: 34 + rng() * 30, speed: 0.9 + rng() * 0.7,
        spring: false, springX: 0, broken: false, brokenT: 0, fallVy: 0
      };
      p.baseX = p.x;
      // Springs ride sound and patrolling ledges, never cracked ones.
      if (kind !== 'break' && rng() < 0.13) {
        p.spring = true;
        p.springX = 8 + rng() * (PLAT_W - 26);
      }
      // Gold hangs above some ledges, worth gathering on the way past.
      if (rng() < 0.20) {
        s.coins.push({ x: p.x + PLAT_W / 2 + (rng() * 30 - 15), y: y - 30 - rng() * 14, taken: false });
      }
      return p;
    }

    function generate(upToY) {
      while (s._nextY > upToY) {
        var alt = Math.max(0, GROUND_Y - s._nextY);
        var gap = 64 + Math.min(46, alt / 240) + rng() * 16;
        s._nextY -= gap;
        s.platforms.push(makePlatform(s._nextY));
      }
    }

    s.setTargetX = function (x) { s.targetX = (typeof x === 'number') ? x : null; };
    s.setTilt = function (v) { s.tilt = clamp(v || 0, -1, 1); };

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      s.time += dt;
      var p = s.player;
      // Steering: held keys first, then the tilt (when the player has
      // armed it), then the pointer target — one voice at a time.
      var want = (s.input.right ? 1 : 0) - (s.input.left ? 1 : 0);
      if (want !== 0) {
        p.vx = clamp(p.vx + want * 2800 * dt, -305, 305);
        p.face = want;
      } else if (s.tiltOn && Math.abs(s.tilt) > 0.08) {
        var tiltVx = clamp(s.tilt * 330, -330, 330);
        p.vx += (tiltVx - p.vx) * Math.min(1, 10 * dt);
        p.face = s.tilt > 0 ? 1 : -1;
      } else if (s.targetX != null) {
        var dx = s.targetX - (p.x + p.w / 2);
        var ptrVx = clamp(dx * 5.5, -335, 335);
        p.vx += (ptrVx - p.vx) * Math.min(1, 10 * dt);
        if (Math.abs(dx) > 6) p.face = dx > 0 ? 1 : -1;
      } else {
        var drag = 130 * dt;
        p.vx = Math.abs(p.vx) <= drag ? 0 : p.vx - Math.sign(p.vx) * drag;
      }
      var prevBottom = p.y + p.h;
      p.vy = Math.min(MAX_FALL, p.vy + GRAV * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // The worlds are round: walk off one edge, arrive at the other.
      if (p.x + p.w / 2 < 0) p.x += W + p.w;
      else if (p.x + p.w / 2 > W) p.x -= W + p.w;
      // Patrolling ledges drift on their sine; a cracked ledge, once
      // broken, falls away and is gone.
      var i, pl;
      for (i = 0; i < s.platforms.length; i++) {
        pl = s.platforms[i];
        if (pl.kind === 'move' && !pl.broken) pl.x = pl.baseX + Math.sin(s.time * pl.speed + pl.phase) * pl.range;
        if (pl.broken) { pl.brokenT += dt; pl.fallVy = Math.min(620, pl.fallVy + 1500 * dt); pl.y += pl.fallVy * dt; }
      }
      // Landings: only while falling, only when the boots cross the
      // ledge top this step — rising through a ledge is free.
      if (p.vy > 0) {
        var newBottom = p.y + p.h;
        for (i = 0; i < s.platforms.length; i++) {
          pl = s.platforms[i];
          if (pl.broken) continue;
          if (prevBottom > pl.y + 1 || newBottom < pl.y) continue;
          if (p.x + p.w < pl.x + 3 || p.x > pl.x + pl.w - 3) continue;
          if (pl.kind === 'break') {
            markLanding(pl);
            pl.broken = true; pl.brokenT = 0; pl.fallVy = 30;
            continue; // no bounce — he falls through the wreckage
          }
          markLanding(pl);
          if (pl.spring) {
            var scx = pl.x + pl.springX;
            if (p.x + p.w > scx - 2 && p.x < scx + 18) {
              p.y = pl.y - p.h; p.vy = -SPRING_VY; pl.springT = 0.22;
              break;
            }
          }
          p.y = pl.y - p.h; p.vy = -BOUNCE_VY;
          break;
        }
      }
      for (i = 0; i < s.platforms.length; i++) {
        if (s.platforms[i].springT > 0) s.platforms[i].springT -= dt;
      }
      // Gold: gathered by passing through it, either way.
      for (i = 0; i < s.coins.length; i++) {
        var c = s.coins[i];
        if (c.taken) continue;
        if (p.x < c.x + 9 && p.x + p.w > c.x - 9 && p.y < c.y + 9 && p.y + p.h > c.y - 9) {
          c.taken = true; s.gold += 1;
        }
      }
      // The camera climbs with him and never comes back down.
      var screenY = p.y - s.camY;
      if (screenY < 185) s.camY = p.y - 185;
      if (p.y < s.topY) s.topY = p.y;
      s.height = Math.floor(altitude() / 10);
      if (s.chain && s.time >= s.chainUntil) s.chain = 0;
      s.score = s.height + s.gold * 25 + s.bonus;
      // Keep the sky stocked above, and sweep what is left below.
      generate(s.camY - 90);
      s.platforms = s.platforms.filter(function (q) { return q.y - s.camY < H + 60; });
      s.coins = s.coins.filter(function (q) { return !q.taken && q.y - s.camY < H + 40; });
      // The fall.
      if (p.y - s.camY > H + 14) { s.over = true; }
      return s;
    };

    s.reset = function () {
      s.score = 0; s.gold = 0; s.height = 0; s.over = false; s.won = false;
      s.time = 0; s.camY = 0; s.topY = GROUND_Y - 30;
      s.targetX = null; s.tilt = 0;
      s.input.left = false; s.input.right = false;
      s.platforms = []; s.coins = []; s._lastKind = 'std';
      s.chain = 0; s.bestChain = 0; s.chainUntil = 0; s.chainFlash = 0; s.bonus = 0; s.bestLedgeY = GROUND_Y;
      // The parade ground: one wide sound ledge to open on, then a
      // staircase of sound ledges so the first climb is always fair.
      s.platforms.push({ x: 0, y: GROUND_Y, w: W, h: PLAT_H, kind: 'std', baseX: 0, phase: 0, range: 0, speed: 0, spring: false, springX: 0, broken: false, brokenT: 0, fallVy: 0 });
      var y = GROUND_Y;
      var stairs = [70, 130, 195, 255];
      for (var i = 0; i < stairs.length; i++) {
        y -= 62;
        var sp = { x: stairs[i], y: y, w: PLAT_W, h: PLAT_H, kind: 'std', baseX: stairs[i], phase: 0, range: 0, speed: 0, spring: false, springX: 0, broken: false, brokenT: 0, fallVy: 0 };
        s.platforms.push(sp);
        if (i === 1 || i === 2) s.coins.push({ x: sp.x + PLAT_W / 2, y: y - 32, taken: false });
      }
      s._nextY = y;
      generate(-320);
      s.player = { x: W / 2 - 11, y: GROUND_Y - 30, w: 22, h: 30, vx: 0, vy: -560, face: 1 };
      s.topY = s.player.y;
      return s;
    };
    s.reset();
    return s;
  }

  /* ------------------------------------------------------------------ *
   * FLIGHT — pure simulation (no DOM). One-tap flyer physics.
   *
   * The plane sits at a fixed x; the world scrolls past it. step(dt)
   * integrates in fixed substeps (<= 1/240 s) so the flight is identical
   * at any frame rate — a 30 Hz phone and a 120 Hz desktop fly the same
   * sky. rng is injectable so tests can be deterministic.
   *
   * Scoring: +1 per stack pair threaded (gates), +2 per golden cog.
   * Speed creeps up and the gap narrows slightly as gates accumulate,
   * the same gentle escalation Snake uses.
   * ------------------------------------------------------------------ */
  var FLY_GRAVITY = 1500;        // px/s^2
  var FLAP_VY = -445;        // px/s, upward impulse per flap
  var MAX_FALL = 665;        // px/s terminal velocity
  var PLANE_X = 92;          // the plane's fixed station
  var PLANE_R = 11;          // hitbox radius
  var STACK_W = 54;          // factory stack width
  var SPAWN_EVERY = 218;     // px of travel between stack pairs
  var FLOOR_H = 36;          // factory floor strip height
  var COG_R = 9;             // golden cog radius
  var COG_CHANCE = 0.45;     // chance a gap carries a cog

  function createFlyerSim(w, h, rng) {
    w = w || 360; h = h || 480; rng = rng || Math.random;
    var floorY = h - FLOOR_H;
    var s = {
      w: w, h: h, floorY: floorY,
      y: h / 2, vy: 0,
      started: false, over: false,
      score: 0, gates: 0, cogs: 0,
      distance: 0, stacks: [],
      route: 0, chain: 0, bestChain: 0, dispatches: 0, bonus: 0,
      lastBonus: '', bonusAt: -1000,
      dims: { planeX: PLANE_X, planeR: PLANE_R, stackW: STACK_W, floorH: FLOOR_H, cogR: COG_R }
    };

    function speed() { return Math.min(215, 132 + s.gates * 2.2); }
    function gapH() { return Math.max(112, 136 - s.gates * 1.2); }

    function spawnStack(x) {
      var g = gapH();
      var margin = 46;
      var centre = margin + g / 2 + rng() * Math.max(1, (floorY - 2 * margin) - g);
      var stack = { x: x, gapTop: centre - g / 2, gapBot: centre + g / 2, scored: false, cog: null,
        lined: false, clean: false, dispatch: ++s.route % 4 === 0 };
      if (rng() < COG_CHANCE) {
        stack.cog = { x: x + STACK_W / 2, y: centre, taken: false };
      }
      s.stacks.push(stack);
    }

    s.flap = function () {
      if (s.over) return s;
      s.started = true;
      s.vy = FLAP_VY;
      return s;
    };

    function circleHitsRect(cx, cy, r, rx, ry, rw, rh) {
      var nx = clamp(cx, rx, rx + rw), ny = clamp(cy, ry, ry + rh);
      var dx = cx - nx, dy = cy - ny;
      return dx * dx + dy * dy < r * r;
    }

    function substep(dt) {
      var v = speed();
      s.distance += v * dt;
      // Spawn stacks on travel distance, retire them off the left edge.
      var last = s.stacks[s.stacks.length - 1];
      if (!last) spawnStack(w + 40);
      else if ((w + 40) - last.x >= SPAWN_EVERY) spawnStack(last.x + SPAWN_EVERY);
      for (var i = s.stacks.length - 1; i >= 0; i--) {
        var st = s.stacks[i];
        st.x -= v * dt;
        if (st.cog) st.cog.x -= v * dt;
        if (!st.scored && st.x + STACK_W < PLANE_X - PLANE_R) {
          st.scored = true;
          s.gates += 1;
          s.score += 1;
          s.chain = st.clean ? s.chain + 1 : 0;
          s.bestChain = Math.max(s.bestChain, s.chain);
          var chainBonus = st.clean && s.chain % 3 === 0 ? 3 : 0;
          var dispatchBonus = st.clean && st.dispatch ? 4 : 0;
          if (dispatchBonus) s.dispatches++;
          if (chainBonus || dispatchBonus) {
            s.bonus += chainBonus + dispatchBonus;
            s.score += chainBonus + dispatchBonus;
            s.lastBonus = chainBonus && dispatchBonus ? 'CLEAN CHAIN + DISPATCH  +7' :
              chainBonus ? 'CLEAN CHAIN  +3' : 'DISPATCH  +4';
            s.bonusAt = s.distance;
          }
        }
        if (st.x + STACK_W < -8) s.stacks.splice(i, 1);
      }
      // Gravity and the plane.
      s.vy = Math.min(MAX_FALL, s.vy + FLY_GRAVITY * dt);
      s.y += s.vy * dt;
      if (s.y < PLANE_R) { s.y = PLANE_R; s.vy = Math.max(0, s.vy); } // the ceiling is a rail, not a wall
      // Sample the center line once as it passes the pilot. Points are awarded
      // only when the whole stack is cleared, never from grazing or crashing.
      for (var a = 0; a < s.stacks.length; a++) {
        var gate = s.stacks[a];
        if (!gate.lined && gate.x + STACK_W / 2 <= PLANE_X) {
          gate.lined = true;
          gate.clean = Math.abs(s.y - (gate.gapTop + gate.gapBot) / 2) <= 24;
        }
      }
      // Cogs.
      for (var j = 0; j < s.stacks.length; j++) {
        var c = s.stacks[j].cog;
        if (c && !c.taken) {
          var cdx = c.x - PLANE_X, cdy = c.y - s.y;
          if (cdx * cdx + cdy * cdy < 26 * 26) { c.taken = true; s.cogs += 1; s.score += 2; }
        }
      }
      // Collision: stacks, then the factory floor.
      for (var k = 0; k < s.stacks.length; k++) {
        var q = s.stacks[k];
        if (circleHitsRect(PLANE_X, s.y, PLANE_R - 1, q.x, -64, STACK_W, q.gapTop + 64) ||
            circleHitsRect(PLANE_X, s.y, PLANE_R - 1, q.x, q.gapBot, STACK_W, floorY - q.gapBot)) {
          s.over = true;
          return;
        }
      }
      if (s.y + PLANE_R >= floorY) { s.y = floorY - PLANE_R; s.over = true; }
    }

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      if (!s.started) {
        // On the tarmac rail: a gentle idle bob while the pilot waits.
        s.distance = 0;
        bobT += dt * 1000;
        s.y = h / 2 + Math.sin(bobT / 480) * 4;
        return s;
      }
      var remaining = dt;
      while (remaining > 0 && !s.over) {
        var hstep = Math.min(remaining, 1 / 240);
        substep(hstep);
        remaining -= hstep;
      }
      return s;
    };

    // Idle-bob clock, accumulated from real dt so the bob keeps the
    // same pace at any frame rate.
    var bobT = 0;

    s.reset = function () {
      s.y = h / 2; s.vy = 0;
      s.started = false; s.over = false;
      s.score = 0; s.gates = 0; s.cogs = 0;
      s.distance = 0; s.stacks = [];
      s.route = s.chain = s.bestChain = s.dispatches = s.bonus = 0;
      s.lastBonus = ''; s.bonusAt = -1000;
      bobT = 0;
      return s;
    };
    return s;
  }

  /* ------------------------------------------------------------------ *
   * Presentation — ART-BIBLE skin. Host CSS variables are inherited
   * (--font-display/--font-head/--font-body, --bronze, --gold,
   * --parchment, --ink-navy, ...) with the client's own values as
   * fallbacks, so the cabinet wears the house materials even standalone.
   * ------------------------------------------------------------------ */
  var CSS_TEXT = [
    '.wbwa-root{box-sizing:border-box;width:100%;max-width:560px;margin:0 auto;height:100%;display:flex;flex-direction:column;',
    'background:var(--ink-navy,#0a0d1d);color:var(--cream,#efe6cc);',
    'border:2px solid var(--bronze,#8a6d2f);border-radius:10px;overflow:hidden;',
    'font-family:var(--font-body,\'Alegreya\',Georgia,serif);-webkit-tap-highlight-color:transparent}',
    '.wbwa-root *{box-sizing:border-box}',
    '.wbwa-root:focus{outline:2px solid var(--gold,#d4af37);outline-offset:-2px}',
    '.wbwa-head{padding:14px 14px 10px;text-align:center;border-bottom:1px solid var(--bronze-dk,#5d4a1e)}',
    '.wbwa-title{font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;',
    'font-size:22px;letter-spacing:2px;color:var(--gold-hi,#f0c75e);margin:0}',
    '.wbwa-sub{font-style:italic;color:var(--cream-dim,#b3a888);font-size:13px;margin-top:4px}',
    '.wbwa-cabinets{padding:12px;display:flex;flex-direction:column;gap:10px}',
    '.wbwa-cab{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;',
    'padding:14px;border:2px solid var(--bronze,#8a6d2f);border-radius:8px;cursor:pointer;text-align:left;',
    'background:var(--wood,#241708);color:var(--cream,#efe6cc)}',
    '.wbwa-cab:active{border-color:var(--gold-hi,#f0c75e);background:#2e1e0a}',
    '.wbwa-cab-name{font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;font-size:18px;letter-spacing:2px;color:var(--gold-hi,#f0c75e)}',
    '.wbwa-cab-desc{display:block;font-family:var(--font-body,\'Alegreya\',Georgia,serif);font-weight:400;',
    'font-size:12.5px;letter-spacing:0;color:var(--cream-dim,#b3a888);margin-top:3px}',
    '.wbwa-cab-best{font-family:var(--font-head,\'Cinzel\',serif);font-size:12px;letter-spacing:1px;',
    'color:var(--parchment,#e9dcba);border:1px solid var(--bronze-dk,#5d4a1e);border-radius:6px;padding:5px 8px;white-space:nowrap}',
    '.wbwa-note{padding:0 14px 14px;font-size:12.5px;font-style:italic;color:var(--cream-dim,#b3a888);text-align:center}',
    '.wbwa-picker-view{flex:1 1 auto;min-height:0;overflow-y:auto}',
    '.wbwa-stage-view{display:flex;flex-direction:column;flex:1 1 auto;min-height:0}',
    '.wbwa-stage-view[hidden]{display:none}',
    '.wbwa-hud{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;',
    'padding:8px 10px;border-bottom:1px solid var(--bronze-dk,#5d4a1e)}',
    '.wbwa-hud-btn{font-family:var(--font-head,\'Cinzel\',serif);font-size:12px;font-weight:700;letter-spacing:1px;',
    'background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);border:1px solid var(--bronze,#8a6d2f);',
    'border-radius:6px;padding:7px 10px;cursor:pointer}',
    '.wbwa-cab[data-discover]{position:relative}.wbwa-new-badge{position:absolute;z-index:1;inset:6px auto auto 6px;display:inline-block;line-height:1.1;padding:1px 4px;border:1px solid var(--gold-hi,#f0c75e);border-radius:4px;color:var(--gold-hi,#f0c75e);font:700 9px system-ui,sans-serif;letter-spacing:.04em}',
    '.wbwa-new-note{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px;padding:6px 10px;color:var(--gold-hi,#f0c75e);background:#2b1e0e;border:1px solid #8c733c;border-radius:8px;font-size:13px}',
    '.wbwa-new-note[hidden],.wbwa-new-badge[hidden]{display:none}',
    '.wbwa-new-note button{min-width:44px;min-height:44px;background:none;border:0;color:inherit;font:inherit;cursor:pointer}',
    '.wbwa-hud-btn:active{border-color:var(--gold-hi,#f0c75e)}',
    '.wbwa-hud-score{font-family:var(--font-head,\'Cinzel\',serif);font-size:14px;letter-spacing:1px;',
    'color:var(--cream,#efe6cc);font-variant-numeric:tabular-nums;text-align:center}',
    '.wbwa-hud-score small{display:block;font-size:10.5px;color:var(--cream-dim,#b3a888);letter-spacing:1px}',
    '.wbwa-stagewrap{position:relative;line-height:0;flex:1 1 auto;min-height:0}',
    /* FIT (Tom, 2026-12-01): the canvas fills the space the stage actually
       has and the bitmap letterboxes (object-fit: contain) — no viewport
       arithmetic, so the panel fits any screen and the HUD score above it
       never scrolls out of view. */
    '.wbwa-canvas{display:block;width:100%;height:100%;object-fit:contain;margin:0 auto;touch-action:none;background:#0d1122}',
    '.wbwa-overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;',
    'gap:10px;text-align:center;padding:18px;line-height:1.35;background:rgba(10,13,29,0.82)}',
    '.wbwa-overlay[hidden]{display:none}',
    '.wbwa-ov-title{font-family:var(--font-head,\'Cinzel\',serif);font-size:21px;',
    'letter-spacing:2px;color:var(--gold-hi,#f0c75e);margin:0}',
    '.wbwa-ov-body{font-size:14.5px;color:var(--cream,#efe6cc);margin:0;max-width:290px}',
    '.wbwa-ov-btn{font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;font-size:14px;letter-spacing:2px;',
    'background:var(--bronze-dk,#5d4a1e);color:var(--parchment,#e9dcba);border:2px solid var(--gold,#d4af37);',
    'border-radius:8px;padding:11px 22px;cursor:pointer}',
    '.wbwa-ov-btn:active{background:var(--bronze,#8a6d2f)}',
    '.wbwa-hint{flex:0 0 auto;padding:8px 12px 12px;font-size:12.5px;font-style:italic;color:var(--cream-dim,#b3a888);text-align:center;line-height:1.4}',
    /* Touch controls (2026-11-30 cabinets): every button is a >=48px thumb
       target, touch-action:none so a hold never scrolls or zooms the page. */
    '.wbwa-touchbar{padding:10px 12px 0}',
    '.wbwa-touchbar[hidden]{display:none}',
    '.wbwa-tgroup[hidden]{display:none}',
    '.wbwa-tbtn{font-family:var(--font-head,\'Cinzel\',serif);font-weight:700;letter-spacing:1px;',
    'background:var(--wood,#241708);color:var(--gold-hi,#f0c75e);border:2px solid var(--bronze,#8a6d2f);',
    'border-radius:8px;min-width:48px;min-height:48px;padding:10px 14px;font-size:15px;cursor:pointer;',
    'touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}',
    '.wbwa-tbtn:active{background:#2e1e0a;border-color:var(--gold-hi,#f0c75e)}',
    '.wbwa-pad{display:grid;grid-template-columns:repeat(3,54px);grid-template-rows:repeat(3,54px);gap:4px;justify-content:center}',
    '.wbwa-pad .wbwa-tbtn{padding:0;font-size:17px}',
    '.wbwa-arw{display:block;width:22px;height:22px;margin:auto;overflow:visible;filter:drop-shadow(0 1px 0 #000)}',
    '.wbwa-arw path{fill:currentColor;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round}',
    '.wbwa-pad-up{grid-area:1/2}.wbwa-pad-left{grid-area:2/1}.wbwa-pad-right{grid-area:2/3}.wbwa-pad-down{grid-area:3/2}',
    '.wbwa-firebar,.wbwa-runbar{display:flex;align-items:center;gap:10px}',
    '.wbwa-grow{flex:1}',
    '.wbwa-jump{min-width:104px}',
    '.wbwa-fire{min-width:104px}'
  ].join('');

  function el(doc, tag, className, text) {
    var node = doc.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  /* Canvas painters — bronze/parchment on ink-navy, no neon. */
  /* WBW_CABINET_CRAFT: static war-room materials and two canvas painters.
     One logical-resolution decorative layer per active drawing context. */
  var WBW_CABINET_CRAFT = new WeakMap();
  function craftPolygon(c, color, points) {
    c.fillStyle=color;c.beginPath();c.moveTo(points[0],points[1]);
    for(var i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fill();
  }
  function craftMedal(c,x,y) {
    c.save();c.translate(x,y);
    c.fillStyle='rgba(7,12,22,.54)';c.beginPath();c.ellipse(0,1,48,49,0,0,6.2832);c.fill();
    for(var r=42;r<=46;r+=4){
      c.strokeStyle=r===42?'#4d453a':'#786038';c.lineWidth=1.3;
      c.beginPath();c.ellipse(0,0,r,r,0,0,6.2832);c.stroke();
    }
    // Laurel etching and plate rivets around a divided enamel shield.
    c.fillStyle='#7b6541';c.beginPath();
    for(var d=0;d<24;d++){
      var a=d*Math.PI/12;
      c.rect(Math.cos(a)*44-.6,Math.sin(a)*44-.6,1.2,1.2);
    }
    for(var sign=-1;sign<=1;sign+=2)for(var j=0;j<6;j++){
      var la=.38+j*.21, lx=sign*(Math.sin(la)*28+7),ly=Math.cos(la)*30;
      var tilt=sign*(-1.3+la);c.moveTo(lx+5*Math.cos(tilt),ly+5*Math.sin(tilt));
      c.ellipse(lx,ly,5,1.7,tilt,0,6.2832);
    }
    c.fill();
    craftPolygon(c,'#806441',[-22,-24,0,-28,22,-24,20,0,15,13,0,24,-15,13,-20,0]);
    craftPolygon(c,'#293c55',[-19,-22,0,-25,0,20,-13,11,-17,-1]);
    craftPolygon(c,'#6b443f',[0,-25,19,-22,17,-1,13,11,0,20]);
    craftPolygon(c,'#b09a65',[0,-18,4,-10,2,5,10,5,10,8,2,8,2,14,-2,14,-2,8,-10,8,-10,5,-2,5,-4,-10]);
    c.restore();
  }
  function craftCourt(ctx,w,h,mode,cell) {
    var cache=WBW_CABINET_CRAFT.get(ctx);
    if(!cache||cache.mode!==mode||cache.w!==w||cache.h!==h||cache.cell!==cell){
      var surface=ctx.canvas.ownerDocument.createElement('canvas');
      surface.width=w;surface.height=h;
      var a=surface.getContext('2d'),paper,px,py;
      paper=a.createLinearGradient(0,0,w,h);
      paper.addColorStop(0,'#29334b');paper.addColorStop(.48,'#1b2339');paper.addColorStop(1,'#101a2c');
      a.fillStyle=paper;a.fillRect(0,0,w,h);
      if(mode==='pong'){
        // Ebonized oak rail, linen insert, and hammered brass corner hardware.
        var oak=a.createLinearGradient(0,0,13,0);
        oak.addColorStop(0,'#141017');oak.addColorStop(.32,'#3f2b29');oak.addColorStop(.69,'#5f422d');oak.addColorStop(1,'#201a24');
        a.fillStyle=oak;a.fillRect(0,0,13,h);
        a.save();a.translate(w,0);a.scale(-1,1);a.fillRect(0,0,13,h);a.restore();
        var longRail=a.createLinearGradient(0,0,0,26);
        longRail.addColorStop(0,'#201824');longRail.addColorStop(.2,'#523728');longRail.addColorStop(.75,'#362727');longRail.addColorStop(1,'#1d1721');
        a.fillStyle=longRail;a.fillRect(13,0,w-26,27);
        a.save();a.translate(0,h);a.scale(1,-1);a.fillRect(13,0,w-26,27);a.restore();
        a.strokeStyle='#8e6b40';a.lineWidth=1;a.strokeRect(2.5,2.5,w-5,h-5);
        a.strokeStyle='#65573f';a.strokeRect(13.5,27.5,w-27,h-55);
        a.strokeStyle='#111521';a.strokeRect(15.5,29.5,w-31,h-59);
        for(py=31;py<h-29;py+=48){a.fillStyle='rgba(127,157,185,.034)';a.fillRect(16,py,w-32,23);}
        a.strokeStyle='rgba(171,152,111,.14)';a.beginPath();
        for(py=37;py<h-30;py+=12){a.moveTo(17,py+.5);a.lineTo(w-17,py+.5);}
        a.stroke();
        // Rule worn into the linen, leaving the central shield uncluttered.
        a.strokeStyle='#7d6d55';a.setLineDash([4,8]);a.beginPath();
        a.moveTo(w/2+.5,33);a.lineTo(w/2+.5,h/2-49);a.moveTo(w/2+.5,h/2+49);a.lineTo(w/2+.5,h-33);a.stroke();a.setLineDash([]);
        craftMedal(a,w/2,h/2);
        craftStudSockets(a,5,w/2-44,14);
        craftStudSockets(a,10,w/2-99,h-14);
        for(var c=0;c<4;c++){
          a.save();a.translate(c%2?w:0,c>1?h:0);a.scale(c%2?-1:1,c>1?-1:1);
          craftPolygon(a,'#4a352f',[0,0,32,0,29,6,17,8,10,16,7,28,0,33]);
          craftPolygon(a,'#957046',[1,1,31,1,26,5,15,7,8,15,5,25,1,30]);
          craftPolygon(a,'#d1a563',[1,1,31,1,27,3,13,4,4,13,4,26,1,30]);
          a.fillStyle='#221d22';a.beginPath();a.rect(5,5,4,4);a.rect(19,2.5,3,3);a.rect(2.5,19,3,3);a.fill();
          a.fillStyle='#ceab73';a.beginPath();a.rect(5.6,5.6,2.4,1);a.rect(19.6,2.9,1.6,.6);a.rect(2.9,19.6,.6,1.6);a.fill();
          a.restore();
        }
      }else{
        // Individually toned lapis tiles, a midnight lattice and a coffer's beaded brass lip.
        var tiles=['rgba(115,149,176,.07)','rgba(4,10,25,.14)','rgba(7,14,29,.25)','rgba(99,134,171,.03)'];
        for(py=0;py<h/cell;py++)for(px=0;px<w/cell;px++){
          var x=px*cell,y=py*cell,shade=(px*13+py*19+px*py)%4;
          a.fillStyle=tiles[shade];a.fillRect(x+1,y+1,cell-2,cell-2);
          a.fillStyle='rgba(154,174,191,.11)';a.fillRect(x+1,y+1,cell-2,1);
          a.fillStyle='rgba(7,12,26,.64)';a.fillRect(x+1,y+cell-1,cell-1,1);
          if((px+py*2)%7===0){
            a.fillStyle='rgba(222,187,116,.12)';a.fillRect(x+5,y+7,8,1);a.fillRect(x+7,y+9,9,1);
          }
        }
        a.strokeStyle='rgba(151,112,61,.29)';a.lineWidth=1;a.beginPath();
        for(px=cell;px<w;px+=cell){a.moveTo(px+.5,0);a.lineTo(px+.5,h);}
        for(py=cell;py<h;py+=cell){a.moveTo(0,py+.5);a.lineTo(w,py+.5);}
        a.stroke();
        a.strokeStyle='#937442';a.strokeRect(1.5,1.5,w-3,h-3);
        a.strokeStyle='#252632';a.strokeRect(3.5,3.5,w-7,h-7);
        a.fillStyle='#a78347';a.beginPath();
        for(px=6;px<w-5;px+=12){a.rect(px,1,1,1);a.rect(px,h-2,1,1);}
        for(py=6;py<h-5;py+=12){a.rect(1,py,1,1);a.rect(w-2,py,1,1);}a.fill();
        for(var k=0;k<4;k++){
          a.save();a.translate(k%2?w:0,k>1?h:0);a.scale(k%2?-1:1,k>1?-1:1);
          craftPolygon(a,'#7f6036',[1,1,16,1,11,4,7,4,4,8,4,12,1,16]);
          craftPolygon(a,'#c6a164',[2,2,15,2,11,3,5,3,3,6,3,12,2,15]);
          a.restore();
        }
      }
      cache={mode:mode,w:w,h:h,cell:cell,surface:surface};WBW_CABINET_CRAFT.set(ctx,cache);
    }
    ctx.drawImage(cache.surface,0,0);
  }

  function craftStudSockets(ctx,count,x,y){
    ctx.fillStyle='#201920';ctx.beginPath();
    for(var j=0;j<count;j++){var a=x+j*22;ctx.moveTo(a+5,y);ctx.arc(a,y,5,0,6.2832);}
    ctx.fill();ctx.strokeStyle='#8d6c46';ctx.lineWidth=1;ctx.stroke();
  }
  function craftStuds(ctx,x,y,tint,active){
    if(!active)return;
    ctx.fillStyle=tint;ctx.beginPath();
    for(var i=0;i<active;i++){var b=x+i*22;ctx.moveTo(b+3.7,y);ctx.arc(b,y,3.7,0,6.2832);}
    ctx.fill();
  }
  function craftPaddle(ctx,x,y,w,h,metal,edge,shadow){
    ctx.fillStyle='#1e1a22';ctx.fillRect(x,y,w,h);
    ctx.fillStyle=metal;ctx.fillRect(x+1,y+2,w-2,h-4);
    ctx.fillStyle=shadow;ctx.fillRect(x+w-3,y+4,2,h-8);
    ctx.fillStyle=edge;ctx.fillRect(x+1,y+1,2,h-2);
    ctx.fillRect(x+1,y+1,w-2,3);ctx.fillRect(x+1,y+h-4,w-2,3);
    ctx.fillStyle='#543c33';ctx.fillRect(x+w*.55,y+4,2,2);ctx.fillRect(x+w*.55,y+h-6,2,2);
  }
  function paintPong(ctx,s){
    var w=s.w,h=s.h,d=s.dims;
    craftCourt(ctx,w,h,'pong',0);
    craftStuds(ctx,w/2-44,14,'#e98266',s.conceded);
    craftStuds(ctx,w/2-99,h-14,'#f0c75e',s.score);
    craftPaddle(ctx,d.playerX,s.playerY,d.paddleW,d.paddleH,'#d1a04f','#ffedb6','#a66d39');
    craftPaddle(ctx,d.aiX,s.aiY,d.paddleW,d.paddleH,'#a35f47','#ffc29a','#763a35');
    var r=d.ballR,x=s.ball.x,y=s.ball.y;
    ctx.fillStyle='#fef1c8';ctx.beginPath();ctx.arc(x,y,r,0,6.2832);ctx.fill();
    ctx.strokeStyle='#a6723d';ctx.lineWidth=1;ctx.stroke();
    ctx.fillStyle='#ac7646';ctx.fillRect(x-r*.23,y+r*.42,r*.51,1);
    ctx.fillStyle='#fffbea';ctx.fillRect(x-r*.38,y-r*.44,r*.42,1.5);
  }

  function paintSnake(ctx,s,cell){
    var w=s.cols*cell,h=s.rows*cell;
    craftCourt(ctx,w,h,'snake',cell);
    var mid=cell/2,i,p;
    if(s.food){
      var x=s.food.x*cell+mid,y=s.food.y*cell+mid,r=cell*.41;
      // Ruby set in bright prongs: angular, crimson, never confused with a scale.
      craftPolygon(ctx,'#f1b675',[x,y-r,x+r,y,x,y+r,x-r,y]);
      craftPolygon(ctx,'#a43b45',[x,y-r+1.4,x+r-1.4,y,x,y+r-1.4,x-r+1.4,y]);
      craftPolygon(ctx,'#f28a68',[x,y-r+2,x+r*.52,y-1,x,y+1,x-r*.60,y]);
      craftPolygon(ctx,'#752a3c',[x+r-1.8,y,x,y+r-1.9,x,y+1]);
      ctx.fillStyle='#ffedba';ctx.fillRect(x-2,y-r*.42,2,1.6);
    }
    if(!s.snake.length)return;
    // The subtle outer shadow and metal colors are aligned to the same grid centerline.
    ctx.save();ctx.beginPath();
    for(i=s.snake.length-1;i>=0;i--){
      p=s.snake[i];var px=p.x*cell+mid,py=p.y*cell+mid;
      if(i===s.snake.length-1)ctx.moveTo(px,py);else ctx.lineTo(px,py);
    }
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle='#221b28';ctx.lineWidth=cell*.89;ctx.stroke();
    ctx.strokeStyle='#86592e';ctx.lineWidth=cell*.77;ctx.stroke();
    ctx.strokeStyle='#c18b45';ctx.lineWidth=cell*.58;ctx.stroke();
    // Overlapping directional lozenge scales; one fill per material for the whole body.
    for(var pass=0;pass<2;pass++){
      ctx.fillStyle=pass?'#f1c67d':'#ad7340';ctx.beginPath();
      for(i=1;i<s.snake.length;i++){
        p=s.snake[i];var lead=s.snake[i-1],dx=lead.x-p.x,dy=lead.y-p.y;
        var cx=p.x*cell+mid,cy=p.y*cell+mid,length=cell*(i===s.snake.length-1?.21:.26);
        var f=pass?.45:1,half=cell*.25*f,len=length*f,back=pass?cell*.1:0;
        ctx.moveTo(cx+dx*(len-back),cy+dy*(len-back));
        ctx.lineTo(cx-dy*half-dx*back,cy+dx*half-dy*back);
        ctx.lineTo(cx-dx*(len+back),cy-dy*(len+back));
        ctx.lineTo(cx+dy*half-dx*back,cy-dx*half-dy*back);ctx.closePath();
      }
      ctx.fill();
    }
    var head=s.snake[0];
    ctx.translate(head.x*cell+mid,head.y*cell+mid);ctx.rotate(Math.atan2(s.dir.y,s.dir.x));
    craftPolygon(ctx,'#59402f',[-9,-5,-4,-8,3,-8,8,-5,9,-1,9,1,8,5,3,8,-4,8,-9,5]);
    craftPolygon(ctx,'#d69e52',[-8,-4,-4,-7,3,-7,7,-4,8,-1,8,1,7,4,3,7,-4,7,-8,4]);
    craftPolygon(ctx,'#f1c77a',[-6,-2,-3,-6,3,-6,6,-3,4,0,-1,2]);
    ctx.fillStyle='#243047';ctx.beginPath();ctx.rect(2,-4.5,2.6,2.1);ctx.rect(2,2.4,2.6,2.1);ctx.rect(6,-2,1,1);ctx.rect(6,1,1,1);ctx.fill();
    ctx.fillStyle='#fff0b5';ctx.fillRect(2.5,-4.1,1,1);ctx.fillRect(2.5,2.8,1,1);
    ctx.restore();
  }

  var mazeArt = new WeakMap();
  function paintMaze(ctx, s) {
    var T = s.tile, w = s.cols * T, h = s.rows * T;
    // Static crypt masonry is rasterized once per map, not once per frame.
    var stone = mazeArt.get(s.map);
    if (!stone) {
      stone = ctx.canvas.ownerDocument.createElement('canvas'); stone.width = w * 2; stone.height = h * 2;
      var b = stone.getContext('2d'); b.scale(2, 2);
      b.fillStyle = '#101527'; b.fillRect(0, 0, w, h);
      for (var yy = 0; yy < s.rows; yy++) for (var xx = 0; xx < s.cols; xx++) {
        var bx = xx * T, by = yy * T;
        if (s.map[yy][xx] !== '#') {
          b.fillStyle = (xx + yy) % 2 ? '#161d31' : '#131a2d';
          b.fillRect(bx + 1, by + 1, T - 2, T - 2); continue;
        }
        b.fillStyle = '#0b0e1d'; b.fillRect(bx, by, T, T);
        b.fillStyle = (xx + yy) % 2 ? '#29364c' : '#243148';
        b.fillRect(bx + 1, by + 1, T - 2, T - 2);
        b.fillStyle = '#8b7048'; b.fillRect(bx + 2, by + 2, T - 4, 1);
        b.fillStyle = '#111a2c'; b.fillRect(bx + 2, by + T - 5, T - 4, 3);
        b.fillRect(bx + (yy % 2 ? 7 : T - 8), by + 4, 1, T - 9);
        var mx = bx + T / 2, sy = by + 4;
        if ((xx * 3 + yy * 5) % 7 === 0) {
          // Recessed pointed arch: dim amber flame over a bronze sconce.
          b.fillStyle = '#101321'; b.strokeStyle = '#8d6b44'; b.lineWidth = .7;
          b.beginPath(); b.moveTo(mx - 6, sy + 14); b.lineTo(mx - 6, sy + 6);
          b.quadraticCurveTo(mx - 6, sy + 3, mx, sy);
          b.quadraticCurveTo(mx + 6, sy + 3, mx + 6, sy + 6);
          b.lineTo(mx + 6, sy + 14); b.closePath(); b.fill(); b.stroke();
          b.fillStyle = '#906041'; b.fillRect(mx - 3, sy + 10, 6, 1);
          b.fillRect(mx - 1, sy + 10, 2, 3);
          b.fillStyle = '#a97741'; b.beginPath();
          b.moveTo(mx - 2.4, sy + 9.5); b.quadraticCurveTo(mx - 3, sy + 6, mx + .4, sy + 3.3);
          b.quadraticCurveTo(mx + .4, sy + 6, mx + 2.3, sy + 7);
          b.quadraticCurveTo(mx + 3.1, sy + 9.1, mx, sy + 9.6); b.fill();
        } else if ((xx + 2 * yy) % 13 === 0) {
          b.strokeStyle = '#6b6254'; b.lineWidth = .6;
          b.beginPath(); b.moveTo(mx - 4, sy + 3); b.lineTo(mx + 4, sy + 3);
          b.lineTo(mx + 3, sy + 9); b.lineTo(mx, sy + 12); b.lineTo(mx - 3, sy + 9); b.closePath(); b.stroke();
          b.beginPath(); b.moveTo(mx - 2, sy + 8); b.lineTo(mx + 2, sy + 5); b.stroke();
        }
      }
      mazeArt.set(s.map, stone);
    }
    ctx.drawImage(stone, 0, 0, w, h);
    var x, y;
    for (y = 0; y < s.rows; y++) for (x = 0; x < s.cols; x++) {
      var cell = s.dots[y][x];
      if (cell === 1) {
        ctx.fillStyle = '#d4af37';
        ctx.beginPath(); ctx.arc(x * T + T / 2, y * T + T / 2, 3, 0, 6.2832); ctx.fill();
      } else if (cell === 2) {
        // the mushroom lantern — a ringed glow that breathes
        var pulse = 6.5 + Math.sin(s.time * 6) * 1.6;
        ctx.fillStyle = '#8fe3ff';
        ctx.beginPath(); ctx.arc(x * T + T / 2, y * T + T / 2, pulse + 3.5, 0, 6.2832); ctx.fill();
        ctx.fillStyle = '#efe6cc';
        ctx.beginPath(); ctx.arc(x * T + T / 2, y * T + T / 2, pulse, 0, 6.2832); ctx.fill();
        ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(x * T + T / 2, y * T + T / 2, pulse + 3.5, 0, 6.2832); ctx.stroke();
      }
    }
    if (s.fruit) {
      // the tiny globe bonus
      var fx = s.fruit.x * T + T / 2, fy = s.fruit.y * T + T / 2;
      ctx.fillStyle = '#00E0E0';
      ctx.beginPath(); ctx.arc(fx, fy, 7, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#178A3C';
      ctx.beginPath(); ctx.arc(fx - 2, fy - 2, 3, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(fx + 3, fy + 3, 2.2, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#efe6cc'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(fx, fy, 7, 0, 6.2832); ctx.stroke();
    }
    // The hunters.
    s.ghosts.forEach(function (g) {
      if (g.held > 1.2) return; // still mustering in the home rows
      var fright = s.frightT > 0;
      var blink = fright && s.frightT < 1.6 && Math.floor(s.time * 6) % 2 === 0;
      ctx.fillStyle = fright ? (blink ? '#efe6cc' : '#5b6fb8') : g.color;
      ctx.beginPath();
      ctx.arc(g.x, g.y, 10, Math.PI, 0);
      ctx.lineTo(g.x + 10, g.y + 9);
      ctx.lineTo(g.x + 5, g.y + 6);
      ctx.lineTo(g.x, g.y + 9);
      ctx.lineTo(g.x - 5, g.y + 6);
      ctx.lineTo(g.x - 10, g.y + 9);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = fright ? '#e5484d' : '#efe6cc';
      var ex = g.dir.x * 2.5, ey = g.dir.y * 2.5;
      ctx.beginPath(); ctx.arc(g.x - 4 + ex, g.y - 2 + ey, 2.6, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(g.x + 4 + ex, g.y - 2 + ey, 2.6, 0, 6.2832); ctx.fill();
    });
    // The Musty Merchant — a swamp-green hood with a working jaw.
    var p = s.player;
    if (p) {
      var mouth = (Math.floor(s.time * 9) % 2 === 0) ? 0.32 : 0.06;
      var base = Math.atan2(p.dir.y, p.dir.x);
      if (p.dir.x === 0 && p.dir.y === 0) base = Math.PI; // at rest he faces his first want: left
      ctx.fillStyle = '#7d904b';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, 10.5, base + mouth, base + 6.2832 - mouth);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 10.5, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = '#253321';
      ctx.fillRect(p.x - Math.sin(base) * 4 + Math.cos(base) * 3 - 1, p.y + Math.cos(base) * 4 + Math.sin(base) * 3 - 1, 2.2, 2.2);
      ctx.fillStyle = '#f0c75e'; // the one gold tooth
      ctx.fillRect(p.x + Math.cos(base) * 6 - 1, p.y + Math.sin(base) * 6 - 1, 2.4, 2.4);
    }
  }

  var siegeArt = new WeakMap();
  function paintSiege(ctx, s) {
    // A cached chart, not live geometry: the horizon, map rings and compass never move.
    var plate = siegeArt.get(ctx);
    if (!plate || plate.w !== s.w || plate.h !== s.h) {
      var canvas = ctx.canvas.ownerDocument.createElement('canvas');
      canvas.width = s.w * 2; canvas.height = s.h * 2;
      var chart = canvas.getContext('2d'); chart.scale(2, 2);
      var w = s.w, h = s.h, sky = chart.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#111a30'); sky.addColorStop(.54, '#152745'); sky.addColorStop(1, '#0a1425');
      chart.fillStyle = sky; chart.fillRect(0, 0, w, h);
      var px = w * .76, py = h * .95;
      var horizon = chart.createRadialGradient(px, py, 42, px, py, 208);
      horizon.addColorStop(0, '#26374c'); horizon.addColorStop(.8, '#15263e');
      horizon.addColorStop(.92, '#243d5e'); horizon.addColorStop(1, 'rgba(56,96,127,0)');
      chart.fillStyle = horizon; chart.fillRect(0, h * .47, w, h * .53);
      chart.strokeStyle = '#7c6b4b'; chart.globalAlpha = .38; chart.lineWidth = .75;
      chart.beginPath(); chart.arc(px, py + 6, 166, -2.83, -.29); chart.stroke();
      chart.save(); chart.translate(w * .52, h * .33); chart.rotate(-.29);
      chart.beginPath();
      chart.ellipse(0, 0, 143, 58, 0, 0, 6.2832);
      chart.ellipse(0, 0, 114, 45, 0, 0, 6.2832);
      chart.moveTo(-145, 0); chart.lineTo(145, 0);
      chart.moveTo(0, -67); chart.lineTo(0, 67); chart.stroke();
      chart.beginPath();
      for (var i = 0; i < 24; i++) {
        var a = i * Math.PI / 12, q = i % 3 === 0 ? 8 : 4;
        chart.moveTo(Math.cos(a) * 143, Math.sin(a) * 58);
        chart.lineTo(Math.cos(a) * (143 + q), Math.sin(a) * (58 + q));
      }
      chart.stroke(); chart.restore();
      chart.globalAlpha = .44; chart.fillStyle = '#ae9771';
      chart.font = '8px Cinzel, serif'; chart.textAlign = 'right';
      chart.fillText('VOID CHART / 04', w - 12, 17);
      chart.textAlign = 'left'; chart.fillText('OUTER WATCH', 12, h - 14);
      plate = { canvas: canvas, w: w, h: h }; siegeArt.set(ctx, plate);
    }
    ctx.drawImage(plate.canvas, 0, 0, s.w, s.h);
    var i, e;
    ctx.fillStyle = '#efe6cc';
    for (i = 0; i < s.stars.length; i++) {
      var st = s.stars[i];
      ctx.globalAlpha = 0.35 + (st.v / 50) * 0.6;
      ctx.fillRect(st.x, st.y, st.v > 38 ? 2.2 : 1.4, st.v > 38 ? 2.2 : 1.4);
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < s.bullets.length; i++) {
      ctx.fillStyle = '#f0c75e';
      ctx.fillRect(s.bullets[i].x - 1.8, s.bullets[i].y - 6, 3.6, 11);
    }
    ctx.fillStyle = '#e5484d';
    for (i = 0; i < s.ebullets.length; i++) {
      ctx.beginPath(); ctx.arc(s.ebullets[i].x, s.ebullets[i].y, 3, 0, 6.2832); ctx.fill();
    }
    var ROW_COLORS = ['#be514d', '#9367ae', '#57a6ba', '#7c9d5a'];
    for (i = 0; i < s.enemies.length; i++) {
      e = s.enemies[i];
      if (e.state === 'enter' && e.t < 0) continue;
      ctx.fillStyle = ROW_COLORS[e.row % ROW_COLORS.length];
      ctx.beginPath();
      ctx.moveTo(e.x - 11, e.y - 8); ctx.lineTo(e.x - 6, e.y - 5);
      ctx.lineTo(e.x - 4, e.y - 10); ctx.lineTo(e.x + 4, e.y - 10);
      ctx.lineTo(e.x + 6, e.y - 5); ctx.lineTo(e.x + 11, e.y - 8);
      ctx.lineTo(e.x + 10, e.y + 4); ctx.lineTo(e.x + 5, e.y + 9);
      ctx.lineTo(e.x - 5, e.y + 9); ctx.lineTo(e.x - 10, e.y + 4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e1bc72'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#0d1122';
      ctx.beginPath(); ctx.arc(e.x - 4, e.y - 1, 2.2, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(e.x + 4, e.y - 1, 2.2, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#f0c75e';
      ctx.beginPath(); ctx.arc(e.x, e.y + 4.5, 1.8, 0, 6.2832); ctx.fill();
    }
    // Your ship — a bronze-and-gold dart with a living flame.
    var sh = s.ship;
    if (!(sh.invuln > 0 && Math.floor(s.time * 12) % 2 === 0)) {
      ctx.fillStyle = '#d4af37';
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y - 14);
      ctx.lineTo(sh.x + 10, sh.y + 9);
      ctx.lineTo(sh.x + 4, sh.y + 5);
      ctx.lineTo(sh.x - 4, sh.y + 5);
      ctx.lineTo(sh.x - 10, sh.y + 9);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#856235';
      ctx.beginPath(); ctx.moveTo(sh.x, sh.y - 13); ctx.lineTo(sh.x, sh.y + 5); ctx.lineTo(sh.x - 10, sh.y + 9); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#efe6cc';
      ctx.beginPath(); ctx.arc(sh.x, sh.y - 3, 3, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#FF9A1F';
      var fl = 5 + Math.sin(s.time * 31) * 2;
      ctx.beginPath();
      ctx.moveTo(sh.x - 3, sh.y + 8); ctx.lineTo(sh.x, sh.y + 8 + fl); ctx.lineTo(sh.x + 3, sh.y + 8);
      ctx.closePath(); ctx.fill();
    }
  }

  function paintKnight(ctx, s) {
    var T = 30, cam = s.camX;
    // Sky and far country — parallax shapes, no assets.
    ctx.fillStyle = '#0d1122';
    ctx.fillRect(0, 0, 360, 480);
    ctx.fillStyle = '#141b38';
    ctx.beginPath();
    ctx.moveTo(0, 300);
    for (var hx = 0; hx <= 360; hx += 60) {
      var off = (hx - (cam * 0.3) % 120 + 120) % 120 - 60;
      ctx.lineTo(hx + off * 0.2, 236 + (hx * 7) % 38);
      ctx.lineTo(hx + 30 + off * 0.2, 300);
    }
    ctx.lineTo(360, 480); ctx.lineTo(0, 480); ctx.closePath(); ctx.fill();
    // A far castle keeps the gate company.
    var cx0 = 268 - (cam * 0.55) % 460;
    ctx.fillStyle = '#1a2140';
    ctx.fillRect(cx0, 196, 66, 104);
    ctx.fillRect(cx0 - 8, 168, 18, 132);
    ctx.fillRect(cx0 + 56, 168, 18, 132);
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(cx0 + 27, 236, 12, 24);
    // Stone and earth.
    var tx0 = Math.floor(cam / T), tx1 = Math.floor((cam + 360) / T);
    for (var ty = 0; ty < s.rows; ty++) for (var tx = tx0; tx <= tx1 && tx < s.cols; tx++) {
      if (s.grid[ty][tx] !== '#') continue;
      var px = tx * T - cam, py = ty * T;
      ctx.fillStyle = (tx + ty) % 2 ? '#3a3f52' : '#434a61';
      ctx.fillRect(px, py, T, T);
      ctx.strokeStyle = 'rgba(138,109,47,0.5)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, T - 1, T - 1);
      if (!s.grid[ty - 1] || s.grid[ty - 1][tx] !== '#') { ctx.fillStyle = '#8a6d2f'; ctx.fillRect(px, py, T, 3); }
    }
    // Coins.
    for (var cy = 0; cy < s.rows; cy++) for (var cx2 = tx0; cx2 <= tx1 && cx2 < s.cols; cx2++) {
      if (s.grid[cy][cx2] !== 'C' || s.taken[cx2 + ',' + cy]) continue;
      var gx = cx2 * T - cam + T / 2, gy = cy * T + T / 2 + Math.sin(s.time * 3 + cx2) * 1.6;
      ctx.fillStyle = '#f0c75e';
      ctx.beginPath(); ctx.arc(gx, gy, 7.5, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(gx, gy, 7.5, 0, 6.2832); ctx.stroke();
      ctx.beginPath(); ctx.arc(gx, gy, 4, 0, 6.2832); ctx.stroke();
    }
    // The gate banner.
    if (s.flag) {
      var fx = s.flag.x * T - cam, ftop = (s.flag.y - 1) * T;
      ctx.fillStyle = '#8a6d2f';
      ctx.fillRect(fx + T / 2 - 2, ftop, 4, T * 2);
      ctx.fillStyle = '#d4af37';
      ctx.beginPath();
      ctx.moveTo(fx + T / 2 + 2, ftop + 2);
      ctx.lineTo(fx + T / 2 + 24, ftop + 9 + Math.sin(s.time * 4) * 1.5);
      ctx.lineTo(fx + T / 2 + 2, ftop + 17);
      ctx.closePath(); ctx.fill();
    }
    // Slimes — Mr Ick's green, wobbling as they walk.
    s.enemies.forEach(function (e) {
      if (!e.alive) return;
      var ex = e.x - cam, wob = Math.sin(s.time * 9 + e.x * 0.1) * 1.4;
      ctx.fillStyle = '#178A3C';
      ctx.beginPath();
      ctx.arc(ex + e.w / 2, e.y + e.h, e.w / 2, Math.PI, 0);
      ctx.lineTo(ex + e.w, e.y + e.h);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#efe6cc';
      ctx.beginPath(); ctx.arc(ex + e.w / 2 - 4.5, e.y + e.h - 8 + wob * 0.3, 2.4, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + e.w / 2 + 4.5, e.y + e.h - 8 + wob * 0.3, 2.4, 0, 6.2832); ctx.fill();
    });
    // The knight — steel, gold plume, a run in his legs when he has ground.
    var p = s.player;
    if (p) {
      var kx = p.x - cam, ky = p.y, f = p.face;
      var legSwing = p.onGround && Math.abs(p.vx) > 12 ? Math.sin(p.run * 6) * 5 : 0;
      ctx.strokeStyle = '#8f9bb0'; ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(kx + p.w / 2, ky + 17); ctx.lineTo(kx + p.w / 2 + legSwing, ky + p.h);
      ctx.moveTo(kx + p.w / 2, ky + 17); ctx.lineTo(kx + p.w / 2 - legSwing, ky + p.h);
      ctx.stroke();
      ctx.fillStyle = '#b8c0cc'; // breastplate
      ctx.fillRect(kx + 3, ky + 7, p.w - 6, 12);
      ctx.fillStyle = '#d4af37'; // the cross on it
      ctx.fillRect(kx + p.w / 2 - 1.2, ky + 8.5, 2.4, 9);
      ctx.fillRect(kx + p.w / 2 - 4, ky + 11.5, 8, 2.4);
      ctx.fillStyle = '#cdd5e0'; // helm
      ctx.fillRect(kx + 4, ky, p.w - 8, 8);
      ctx.fillStyle = '#0d1122';
      ctx.fillRect(kx + (f > 0 ? p.w - 9 : 5), ky + 4.4, 4.4, 1.8); // visor slit
      ctx.strokeStyle = '#FF9A1F'; ctx.lineWidth = 2.6; // plume
      ctx.beginPath();
      ctx.moveTo(kx + p.w / 2, ky + 1);
      ctx.quadraticCurveTo(kx + p.w / 2 - f * 6, ky - 4.5, kx + p.w / 2 - f * 10, ky + 1.5);
      ctx.stroke();
      ctx.strokeStyle = '#d8dee9'; ctx.lineWidth = 2.4; // sword, ahead
      ctx.beginPath();
      ctx.moveTo(kx + p.w / 2 + f * 8, ky + 12);
      ctx.lineTo(kx + p.w / 2 + f * 16, ky + 7);
      ctx.stroke();
    }
  }

  /* ----- the painter: bronze/parchment on ink-navy, all in code ----- */
  var DASH_W = 360, DASH_H = 480, HORIZON = 168, GROUND_Y = 492;

  var ZONE_ART = [
    { name: 'THE HOME FIELDS', skyTop: '#101c30', skyBot: '#46603c', ground: '#47632f', groundDk: '#3a5227', road: '#8a7a52', accent: '#6f9a4a' },
    { name: 'THE CAMEL WASTES', skyTop: '#1c1626', skyBot: '#8a5a30', ground: '#9c7a44', groundDk: '#86662f', road: '#b08d55', accent: '#c96f2e' },
    { name: 'THE ROSE MARCHES', skyTop: '#1a1226', skyBot: '#5f3040', ground: '#503a30', groundDk: '#42302a', road: '#7a5a48', accent: '#c25b74' },
    { name: 'THE BELT REACHES', skyTop: '#04060f', skyBot: '#1d2c4e', ground: '#232c47', groundDk: '#1b2338', road: '#39466b', accent: '#4ff0e0' }
  ];

  function proj(d) {
    var t = clamp(1 - d / VIEW, 0, 1);
    return t * t;
  }
  function laneX(lane, p) { return DASH_W / 2 + lane * (8 + 96 * p); }
  function depthY(p) { return HORIZON + (GROUND_Y - HORIZON) * p; }

  function drawSideFeature(ctx, zone, side, d, seed) {
    var p = proj(d);
    if (p <= 0.01) return;
    var y = depthY(p);
    var roadHalf = 14 + 156 * p;
    var off = roadHalf + (10 + (seed % 5) * 9) * (0.25 + p);
    var x = DASH_W / 2 + side * off;
    if (x < -30 || x > DASH_W + 30) return;
    var s = 0.15 + 1.05 * p;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (zone === 0) {            // a field pine
      ctx.fillStyle = '#3d2c17';
      ctx.fillRect(-1.5, -10, 3, 10);
      ctx.fillStyle = '#2f5226';
      ctx.beginPath();
      ctx.moveTo(0, -34); ctx.lineTo(10, -12); ctx.lineTo(4, -12); ctx.lineTo(12, 0); ctx.lineTo(-12, 0); ctx.lineTo(-4, -12); ctx.lineTo(-10, -12);
      ctx.closePath(); ctx.fill();
    } else if (zone === 1) {     // a waste cactus
      ctx.strokeStyle = '#5d7038';
      ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(0, -26);
      ctx.moveTo(0, -16); ctx.lineTo(-8, -16); ctx.lineTo(-8, -23);
      ctx.moveTo(0, -12); ctx.lineTo(8, -12); ctx.lineTo(8, -20);
      ctx.stroke();
    } else if (zone === 2) {     // a marches thorn
      ctx.strokeStyle = '#38251f';
      ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-3, -18); ctx.lineTo(-9, -27);
      ctx.moveTo(-3, -18); ctx.lineTo(5, -25);
      ctx.moveTo(0, 0); ctx.lineTo(6, -14);
      ctx.stroke();
      ctx.fillStyle = ZONE_ART[2].accent;
      ctx.beginPath(); ctx.arc(-9, -28, 3.2, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(5, -26, 2.6, 0, 6.2832); ctx.fill();
    } else {                     // a Belt hex pillar
      ctx.strokeStyle = '#4ff0e0';
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3 + 0.5;
        var px = Math.cos(a) * 8, py = -16 + Math.sin(a) * 10;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#39466b';
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(0, 0); ctx.stroke();
    }
    ctx.restore();
  }

  function drawStack(ctx, x, groundY, s) {
    // A troop stack: three bronze-rimmed shields and a spear.
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(s, s);
    ctx.strokeStyle = '#5d4a1e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(16, -64); ctx.lineTo(22, -34); ctx.stroke();
    ctx.fillStyle = '#efe6cc';
    ctx.beginPath(); ctx.moveTo(16, -70); ctx.lineTo(21, -60); ctx.lineTo(11, -60); ctx.closePath(); ctx.fill();
    function shield(cx, cy) {
      ctx.fillStyle = '#8a6d2f';
      ctx.beginPath(); ctx.arc(cx, cy, 13, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#a3823f';
      ctx.beginPath(); ctx.arc(cx, cy, 9.5, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#d4af37';
      ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, 6.2832); ctx.fill();
    }
    shield(-11, -13); shield(11, -13); shield(0, -33);
    ctx.restore();
  }

  function drawBanner(ctx, x, groundY, s) {
    // A war banner slung across the lane at head height — duck it.
    ctx.save();
    ctx.translate(x, groundY);
    ctx.scale(s, s);
    ctx.fillStyle = '#3d2c17';
    ctx.fillRect(-30, -118, 4, 118);
    ctx.fillRect(26, -118, 4, 118);
    ctx.fillStyle = '#d4af37';
    ctx.beginPath(); ctx.arc(-28, -118, 3.4, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(28, -118, 3.4, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#7e2434';
    ctx.fillRect(-28, -116, 56, 44);
    ctx.fillStyle = '#932c3e';
    ctx.fillRect(-28, -116, 56, 7);
    ctx.fillStyle = '#f0c75e';
    ctx.beginPath(); ctx.arc(0, -94, 7.5, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#7e2434';
    ctx.beginPath(); ctx.arc(0, -94, 4, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  function drawRift(ctx, p, wobble) {
    var y = depthY(p);
    var half = 14 + 160 * p;
    var s = 0.15 + 1.05 * p;
    ctx.save();
    ctx.translate(DASH_W / 2, y);
    ctx.scale(1, Math.max(0.3, s));
    var grad = ctx.createRadialGradient(0, 0, 2, 0, 0, half);
    grad.addColorStop(0, '#05030d');
    grad.addColorStop(0.75, '#0d0724');
    grad.addColorStop(1, 'rgba(13,7,36,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(0, 0, half, 15, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#a678ff';
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(wobble * 6);
    ctx.lineWidth = 2 / Math.max(0.3, s);
    ctx.beginPath(); ctx.ellipse(0, 0, half * 0.92, 12, 0, 0, 6.2832); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawSpoil(ctx, x, y, s, bob) {
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(s, s);
    ctx.fillStyle = '#f0c75e';
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#8a6d2f';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, 6.2832); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, 6.2832); ctx.stroke();
    ctx.restore();
  }

  function drawCamel(ctx, x, feetY, sim) {
    var ducking = sim.sliding > 0 && sim.y <= 0.05;
    var air = sim.y > 0;
    var ph = sim.runPhase;
    ctx.save();
    ctx.translate(x, feetY);
    // Ground shadow stays on the road while the camel is airborne.
    ctx.fillStyle = 'rgba(5,6,12,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 4, air ? 26 : 32, 6, 0, 0, 6.2832);
    ctx.fill();
    ctx.translate(0, -sim.y * 105);
    if (ducking) { ctx.translate(0, 13); ctx.scale(1.06, 0.78); }
    // Legs — a gallop cycle.
    ctx.strokeStyle = '#8a6a3c';
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    var lp = air ? 0.9 : Math.sin(ph);
    var lp2 = air ? -0.7 : Math.sin(ph + Math.PI);
    function leg(hx, swing) {
      ctx.beginPath();
      ctx.moveTo(hx, -26);
      ctx.lineTo(hx + swing * 11, -12);
      ctx.lineTo(hx + swing * 15, 1);
      ctx.stroke();
    }
    leg(-16, lp2); leg(15, lp); leg(-9, lp); leg(8, lp2);
    // Body.
    ctx.fillStyle = '#c8a165';
    ctx.beginPath(); ctx.ellipse(0, -38, 34, 17, 0, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#8a6a3c'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -38, 34, 17, 0, 0, 6.2832); ctx.stroke();
    // Two humps, and the spoils sack bouncing between them.
    ctx.fillStyle = '#bb9054';
    ctx.beginPath(); ctx.ellipse(-12, -52, 10, 8, 0, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(13, -52, 10, 8, 0, 0, 6.2832); ctx.fill();
    var bounce = air ? 0 : Math.abs(Math.sin(ph)) * 3;
    ctx.fillStyle = '#8a6d2f';
    ctx.beginPath(); ctx.ellipse(0, -56 - bounce, 8.5, 6.5, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#f0c75e';
    ctx.beginPath(); ctx.arc(0, -59 - bounce, 2.6, 0, 6.2832); ctx.fill();
    // The general's blue sash (Camel Hand's colour) and gold star.
    ctx.fillStyle = '#3a6bd8';
    ctx.fillRect(-4, -54, 9, 30);
    ctx.fillStyle = '#f0c75e';
    ctx.beginPath(); ctx.arc(0.5, -40, 3.2, 0, 6.2832); ctx.fill();
    // Neck and head, seen from behind.
    ctx.strokeStyle = '#c8a165';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(2, -48); ctx.quadraticCurveTo(4, -66, 1, -76); ctx.stroke();
    ctx.fillStyle = '#c8a165';
    ctx.beginPath(); ctx.ellipse(0, -80, 8.5, 7, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#bb9054';
    ctx.beginPath(); ctx.ellipse(-8, -86, 3, 5, -0.5, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8, -86, 3, 5, 0.5, 0, 6.2832); ctx.fill();
    // Tail.
    ctx.strokeStyle = '#8a6a3c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-33, -44);
    ctx.quadraticCurveTo(-40, -32, -36 + Math.sin(ph * 0.7) * 4, -20);
    ctx.stroke();
    ctx.restore();
  }

  function drawWarden(ctx, sim, caught) {
    // The bronze warden, forever a half-step behind at the left edge.
    var bob = Math.abs(Math.sin(sim.runPhase * 0.9)) * 3;
    var x = caught ? 96 : 30;
    var y = 452 - (caught ? 0 : bob * 0.4);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = caught ? 0.95 : 0.55;
    ctx.fillStyle = '#241708';
    ctx.beginPath(); ctx.ellipse(0, -26, 17, 30, 0, 0, 6.2832); ctx.fill();
    ctx.fillStyle = '#8a6d2f';
    ctx.beginPath(); ctx.ellipse(0, -58, 13, 10, 0, 0, 6.2832); ctx.fill();
    ctx.fillRect(-13, -58, 26, 4);
    ctx.fillStyle = '#5d4a1e';
    ctx.beginPath();
    ctx.moveTo(0, -78); ctx.lineTo(4, -62); ctx.lineTo(-4, -62);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function paintDash(ctx, s) {
    var art = ZONE_ART[s.zone];
    // Sky.
    var sky = ctx.createLinearGradient(0, 0, 0, HORIZON + 30);
    sky.addColorStop(0, art.skyTop);
    sky.addColorStop(1, art.skyBot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, DASH_W, HORIZON + 30);
    if (s.zone === 3) { // Belt stars
      ctx.fillStyle = 'rgba(239,230,204,0.8)';
      for (var st = 0; st < 26; st++) {
        var sx = (st * 67.3) % DASH_W, sy = (st * 41.7) % 120;
        ctx.fillRect(sx, sy, 1.6, 1.6);
      }
    }
    // Ground.
    ctx.fillStyle = art.ground;
    ctx.fillRect(0, HORIZON, DASH_W, DASH_H - HORIZON);
    // The road — a trapezoid running to the vanishing point.
    ctx.fillStyle = art.road;
    ctx.beginPath();
    ctx.moveTo(DASH_W / 2 - 14, HORIZON);
    ctx.lineTo(DASH_W / 2 + 14, HORIZON);
    ctx.lineTo(DASH_W / 2 + 174, DASH_H);
    ctx.lineTo(DASH_W / 2 - 174, DASH_H);
    ctx.closePath(); ctx.fill();
    // Lane rules.
    ctx.strokeStyle = 'rgba(240,199,94,0.4)';
    ctx.lineWidth = 2;
    [-0.5, 0.5].forEach(function (edge) {
      ctx.beginPath();
      ctx.moveTo(DASH_W / 2 + edge * 16, HORIZON);
      ctx.lineTo(DASH_W / 2 + edge * 208, DASH_H);
      ctx.stroke();
    });
    // Road rungs, scrolling with distance.
    ctx.strokeStyle = art.groundDk;
    ctx.lineWidth = 2;
    for (var ri = 0; ri < 15; ri++) {
      var rd = ri * 4 - (s.distance % 4);
      if (rd < 0.4) continue;
      var rp = proj(rd);
      var ry = depthY(rp);
      var rh = 14 + 160 * rp;
      ctx.globalAlpha = 0.25 + rp * 0.5;
      ctx.beginPath(); ctx.moveTo(DASH_W / 2 - rh, ry); ctx.lineTo(DASH_W / 2 + rh, ry); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Side features, on a 6-pace rhythm, deterministic per segment.
    for (var fi = 0; fi < 12; fi++) {
      var seg = Math.floor(s.distance / 6) + fi;
      var fd = fi * 6 - (s.distance % 6) + 3;
      if (fd < 1) continue;
      var h1 = Math.sin(seg * 127.1) * 43758.5;
      var h2 = Math.sin(seg * 311.7) * 12543.8;
      if ((h1 - Math.floor(h1)) < 0.75) drawSideFeature(ctx, s.zone, -1, fd, seg);
      if ((h2 - Math.floor(h2)) < 0.75) drawSideFeature(ctx, s.zone, 1, fd + 2, seg * 3);
    }
    // Rifts sit on the road itself — draw before lane pieces.
    var i, o, p, x, gy, sc;
    for (i = 0; i < s.obstacles.length; i++) {
      o = s.obstacles[i];
      if (o.kind !== 'rift' || o.d > VIEW) continue;
      drawRift(ctx, proj(o.d), s.runPhase);
    }
    // Spoils.
    for (i = 0; i < s.spoils.length; i++) {
      var c = s.spoils[i];
      if (c.d > VIEW) continue;
      p = proj(c.d);
      x = laneX(c.lane, p);
      gy = depthY(p);
      sc = 0.15 + 1.05 * p;
      drawSpoil(ctx, x, gy - (10 + c.h * 95) * sc, sc, Math.sin(s.runPhase * 2 + c.d) * 1.5 * sc);
    }
    // Lane obstacles, far to near (list is spawn-ordered; sort a copy
    // by distance descending so near pieces paint over far ones).
    var obs = s.obstacles.slice().sort(function (a, b) { return b.d - a.d; });
    for (i = 0; i < obs.length; i++) {
      o = obs[i];
      if (o.kind === 'rift' || o.d > VIEW) continue;
      p = proj(o.d);
      x = laneX(o.lane, p);
      gy = depthY(p);
      sc = 0.15 + 1.05 * p;
      if (o.kind === 'stack') drawStack(ctx, x, gy, sc);
      else drawBanner(ctx, x, gy, sc);
    }
    // The chase, and the runner.
    drawWarden(ctx, s, s.over);
    drawCamel(ctx, laneX(s.lanePos, 1), 452, s);
    // Zone flash.
    if (s.zoneFlash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, s.zoneFlash);
      ctx.fillStyle = '#f0c75e';
      ctx.font = '700 17px Cinzel, serif';
      ctx.textAlign = 'center';
      ctx.fillText(art.name, DASH_W / 2, 44);
      ctx.restore();
    }
    if (s.over) {
      ctx.fillStyle = 'rgba(10,13,29,0.35)';
      ctx.fillRect(0, 0, DASH_W, DASH_H);
    }
  }

  var leapSkyCache = new WeakMap();
  function paintLeap(ctx, s) {
    var W = s.w, H = s.h, cam = s.camY;
    var climb = Math.max(0, -cam);
    var zone = Math.floor(climb / s.dims.zonePx) % 4;
    // The sky of the world he is passing through.
    var skies = ['#131f36', '#241708', '#2b1220', '#070a18'];
    var far = ['#1d2c4a', '#3a2410', '#421a2c', '#101730'];
    var sky = leapSkyCache.get(ctx);
    if (!sky || sky.zone !== zone || sky.h !== H) {
      var dusk = ['#334c65', '#69432c', '#60324e', '#233357'];
      var shade = ['#10172c', '#201510', '#1b1221', '#080b1a'];
      var ramp = ctx.createLinearGradient(0, 0, 0, H);
      ramp.addColorStop(0, shade[zone]);
      ramp.addColorStop(.58, dusk[zone]);
      ramp.addColorStop(1, skies[zone]);
      sky = { zone: zone, h: H, ramp: ramp }; leapSkyCache.set(ctx, sky);
    }
    ctx.fillStyle = sky.ramp;
    ctx.fillRect(0, 0, W, H);
    // Far country, parallax at a third of the climb.
    ctx.fillStyle = far[zone];
    var par = cam * 0.32;
    var k;
    if (zone === 3) {
      // The Reaches: stars pinned to the far sky, and one great planet.
      for (k = 0; k < 42; k++) {
        var sx = (k * 83 + 29) % W;
        var sy = ((k * 137 + 51) % 420) - ((par * (0.5 + (k % 3) * 0.3)) % 420);
        if (sy < -8) sy += 428;
        ctx.fillStyle = k % 5 ? 'rgba(233,220,186,0.55)' : 'rgba(240,199,94,0.8)';
        ctx.fillRect(sx, sy, k % 5 ? 1.6 : 2.4, k % 5 ? 1.6 : 2.4);
      }
      ctx.fillStyle = '#1c2a52';
      ctx.beginPath(); ctx.arc(292, 92 - (par * 0.14) % 60, 44, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = 'rgba(138,109,47,0.65)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(292, 92 - (par * 0.14) % 60, 62, 13, -0.32, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = far[zone];
    } else {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (var hx = 0; hx <= W; hx += 45) {
        var wy = 330 + ((hx * 37) % 60) - ((par + hx * 2) % 90) * 0.22;
        ctx.lineTo(hx, wy);
        ctx.lineTo(hx + 22, wy + 34);
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      if (zone === 1) {
        // The Foundry: great gear wheels turning in the murk.
        for (k = 0; k < 3; k++) {
          var gx = 60 + k * 130, gy = 120 + ((k * 89) % 160) - (par * 0.2) % 120;
          if (gy < -50) gy += 200;
          ctx.strokeStyle = 'rgba(163,130,63,0.5)'; ctx.lineWidth = 7;
          ctx.beginPath(); ctx.arc(gx, gy, 26, 0, 6.2832); ctx.stroke();
          ctx.lineWidth = 5;
          for (var sp = 0; sp < 4; sp++) {
            var a = s.time * 0.25 * (k % 2 ? -1 : 1) + sp * 1.5708;
            ctx.beginPath();
            ctx.moveTo(gx - Math.cos(a) * 26, gy - Math.sin(a) * 26);
            ctx.lineTo(gx + Math.cos(a) * 26, gy + Math.sin(a) * 26);
            ctx.stroke();
          }
        }
        ctx.fillStyle = far[zone];
      }
      if (zone === 2) {
        // The Thrones: rose silhouettes nodding on long stems.
        ctx.strokeStyle = 'rgba(120,44,64,0.8)'; ctx.lineWidth = 2.4;
        for (k = 0; k < 5; k++) {
          var rx = 30 + k * 78, ry = 400 - ((par * 0.5 + k * 47) % 130);
          ctx.beginPath(); ctx.moveTo(rx, H); ctx.quadraticCurveTo(rx + 7, ry + 60, rx, ry); ctx.stroke();
          ctx.fillStyle = '#8e2f47';
          ctx.beginPath(); ctx.arc(rx, ry, 8.5, 0, 6.2832); ctx.fill();
          ctx.fillStyle = '#c2516d';
          ctx.beginPath(); ctx.arc(rx - 2.5, ry - 2.5, 4, 0, 6.2832); ctx.fill();
        }
        ctx.fillStyle = far[zone];
      }
    }
    if (zone === 0) {
      // Two cheap batched silhouettes: signal towers close, their ramparts behind.
      ctx.fillStyle = '#18283c';
      ctx.beginPath();
      for (k = 0; k < 6; k++) {
        var tx = k * 68 - 20, ty = 320 + (k * 41 % 73) - (par % 120) * .16;
        ctx.rect(tx, ty + 24, 70, H - ty);
        ctx.rect(tx + 18, ty + 3, 30, H - ty);
        ctx.rect(tx + 17, ty, 7, 6); ctx.rect(tx + 29, ty, 7, 6); ctx.rect(tx + 42, ty, 7, 6);
      }
      ctx.fill();
      ctx.fillStyle = '#bc9456';
      for (k = 0; k < 6; k++) {
        ctx.fillRect(k * 68 + 10, 330 + (k * 41 % 73) - (par % 120) * .16, 3, 7);
      }
    }
    if (s.chainFlash > s.time) {
      ctx.fillStyle = 'rgba(22,15,12,.88)'; ctx.fillRect(W - 112, 21, 99, 25);
      ctx.strokeStyle = '#d5a64c'; ctx.strokeRect(W - 112, 21, 99, 25);
      ctx.fillStyle = '#f7db94'; ctx.textAlign = 'center'; ctx.font = '700 12px Cinzel, serif';
      ctx.fillText('STREAK +20', W - 62, 38);
    }
    // The surveyor's staff: a bronze altitude rule up the left edge,
    // a labelled line every 25 metres of world height.
    ctx.strokeStyle = 'rgba(138,109,47,0.4)'; ctx.lineWidth = 1;
    ctx.fillStyle = 'rgba(233,220,186,0.6)';
    ctx.font = '10px Cinzel, serif';
    ctx.textAlign = 'left';
    var firstMark = Math.ceil((s.dims.groundY - (cam + H)) / 250);
    var lastMark = Math.floor((s.dims.groundY - cam) / 250);
    for (var m = firstMark; m <= lastMark; m++) {
      if (m <= 0) continue;
      var my = s.dims.groundY - m * 250 - cam;
      ctx.beginPath(); ctx.moveTo(0, my + 0.5); ctx.lineTo(16, my + 0.5); ctx.stroke();
      ctx.fillText((m * 25) + 'm', 20, my + 3.5);
    }
    // The name of each world, writ large where its sky begins — it
    // scrolls past once, on the way up.
    ctx.textAlign = 'center';
    for (var z = 0; z < 4; z++) {
      for (var rep = 0; rep < 3; rep++) {
        var baseAlt = (z + rep * 4) * s.dims.zonePx;
        var zy = s.dims.groundY - baseAlt - 330 - cam;
        if (zy < -30 || zy > H + 30) continue;
        ctx.font = '700 25px "Cinzel Decorative", Cinzel, serif';
        ctx.fillStyle = 'rgba(240,199,94,0.20)';
        ctx.fillText(LEAP_ZONES[z], W / 2, zy);
      }
    }
    // Gold.
    s.coins.forEach(function (c) {
      var cy = c.y - cam + Math.sin(s.time * 3 + c.x) * 1.6;
      if (cy < -14 || cy > H + 14) return;
      ctx.fillStyle = '#f0c75e';
      ctx.beginPath(); ctx.arc(c.x, cy, 7.5, 0, 6.2832); ctx.fill();
      ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(c.x, cy, 7.5, 0, 6.2832); ctx.stroke();
      ctx.beginPath(); ctx.arc(c.x, cy, 4, 0, 6.2832); ctx.stroke();
    });
    // Ledges.
    s.platforms.forEach(function (pl) {
      var px = pl.x, py = pl.y - cam;
      if (py < -30 || py > H + 30) return;
      var alpha = pl.broken ? Math.max(0, 1 - pl.brokenT * 1.7) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      if (pl.kind === 'break') {
        ctx.fillStyle = '#6d4c26';
        ctx.fillRect(px, py, pl.w, pl.h);
        ctx.fillStyle = '#84643a';
        ctx.fillRect(px, py, pl.w, 3.5);
        ctx.strokeStyle = 'rgba(20,12,4,0.75)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px + pl.w * 0.3, py + 1); ctx.lineTo(px + pl.w * 0.42, py + pl.h - 2);
        ctx.moveTo(px + pl.w * 0.62, py + 2); ctx.lineTo(px + pl.w * 0.55, py + pl.h - 1);
        ctx.stroke();
      } else {
        ctx.fillStyle = pl.kind === 'move' ? '#2c3a5e' : '#3a3f52';
        ctx.fillRect(px, py, pl.w, pl.h);
        ctx.fillStyle = '#e9dcba';
        ctx.fillRect(px, py, pl.w, 4);
        ctx.fillStyle = '#8a6d2f';
        ctx.fillRect(px, py + pl.h - 3, pl.w, 3);
        ctx.fillStyle = 'rgba(13,17,25,.45)';
        for (var stone = 12; stone < pl.w - 4; stone += 14) ctx.fillRect(px + stone, py + 4, 1, pl.h - 7);
        if (pl.kind === 'move') {
          ctx.fillStyle = '#d4af37';
          ctx.beginPath();
          ctx.moveTo(px + pl.w / 2 - 6, py + pl.h + 2.5);
          ctx.lineTo(px + pl.w / 2 + 6, py + pl.h + 2.5);
          ctx.lineTo(px + pl.w / 2, py + pl.h + 8);
          ctx.closePath(); ctx.fill();
        }
      }
      if (pl.spring && !pl.broken) {
        var sx2 = px + pl.springX, sq = pl.springT > 0 ? 0.45 : 1;
        ctx.strokeStyle = '#a3823f'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx2 + 2, py);
        ctx.lineTo(sx2 + 13, py - 3.4 * sq);
        ctx.lineTo(sx2 + 2, py - 6.8 * sq);
        ctx.lineTo(sx2 + 13, py - 10.2 * sq);
        ctx.stroke();
        ctx.fillStyle = '#f0c75e';
        ctx.fillRect(sx2 - 1, py - 13.5 * sq, 17, 3.4);
      }
      ctx.restore();
    });
    // The general — cap, star and cape, legs scissoring as he climbs.
    var p = s.player;
    if (p) {
      var gx2 = p.x, gy2 = p.y - cam, f = p.face;
      var stretch = clamp(1 + Math.abs(p.vy) * 0.00012, 1, 1.13);
      var cxp = gx2 + p.w / 2, by = gy2 + p.h;
      ctx.save();
      ctx.translate(cxp, by);
      ctx.scale(2 - stretch > 0 ? 1 / Math.sqrt(stretch) : 1, stretch);
      ctx.translate(-cxp, -by);
      // cape, streaming behind against the way he faces
      ctx.fillStyle = '#7a1f1f';
      ctx.beginPath();
      ctx.moveTo(cxp - f * 2, gy2 + 12);
      ctx.quadraticCurveTo(cxp - f * 13, gy2 + 18 + Math.sin(s.time * 7) * 1.6, cxp - f * 10, gy2 + 27);
      ctx.lineTo(cxp + f * 3, gy2 + 25);
      ctx.closePath(); ctx.fill();
      // legs — scissor while rising, tucked while falling
      ctx.strokeStyle = '#2c2f3a'; ctx.lineWidth = 3.4;
      var kick = p.vy < 0 ? Math.sin(s.time * 16) * 4.4 : 2.2;
      ctx.beginPath();
      ctx.moveTo(cxp - 3, gy2 + 21); ctx.lineTo(cxp - 3 + kick, gy2 + p.h);
      ctx.moveTo(cxp + 3, gy2 + 21); ctx.lineTo(cxp + 3 - kick, gy2 + p.h);
      ctx.stroke();
      // tunic, with the gold star of his rank
      ctx.fillStyle = '#3f5a36';
      ctx.fillRect(gx2 + 3, gy2 + 10, p.w - 6, 12);
      ctx.fillStyle = '#243929'; ctx.fillRect(gx2 + 3, gy2 + 19, p.w - 6, 3);
      ctx.fillStyle = '#b78b47'; ctx.fillRect(gx2 + 4, gy2 + 10, 4, 2);
      ctx.fillRect(gx2 + p.w - 8, gy2 + 10, 4, 2);
      ctx.fillStyle = '#f0c75e';
      ctx.beginPath(); ctx.arc(cxp, gy2 + 15.5, 2.6, 0, 6.2832); ctx.fill();
      // head and the general's cap
      ctx.fillStyle = '#e8c39a';
      ctx.beginPath(); ctx.arc(cxp, gy2 + 6.4, 5.6, 0, 6.2832); ctx.fill();
      ctx.fillStyle = '#20242e';
      ctx.fillRect(cxp - 6, gy2 - 1.6, 12, 4.6);
      ctx.fillRect(cxp + (f > 0 ? 1 : -9), gy2 + 2.2, 8, 1.8);
      ctx.fillStyle = '#d4af37';
      ctx.fillRect(cxp - 6, gy2 + 1.4, 12, 1.3);
      ctx.restore();
    }
    ctx.textAlign = 'left';
  }

  /* Canvas painter — bronze/parchment on ink-navy, no neon.
   * MERGE: paintFlyer(ctx, s) beside paintPong/paintSnake. */
  // Cache gradients for this canvas size, not on the animation hot path.
  var FLY_SKIES = new WeakMap();
  function paintFlightSky(ctx, w, h, floorY, distance) {
    var p = FLY_SKIES.get(ctx);
    if (!p || p.w !== w || p.h !== h) {
      var sky = ctx.createLinearGradient(0, 0, 0, floorY);
      sky.addColorStop(0, '#080e23'); sky.addColorStop(0.66, '#21304c');
      sky.addColorStop(1, '#554350');
      var mx = w * .74, my = h * .26;
      var halo = ctx.createRadialGradient(mx, my, 18, mx, my, 68);
      halo.addColorStop(0, 'rgba(244,213,160,.19)'); halo.addColorStop(1, 'rgba(244,213,160,0)');
      p = {w:w,h:h,sky:sky,halo:halo,mx:mx,my:my};
      FLY_SKIES.set(ctx, p);
    }
    ctx.fillStyle = p.sky; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = p.halo; ctx.fillRect(p.mx-68,p.my-68,136,136);
    ctx.fillStyle = '#e8cf9d'; ctx.beginPath(); ctx.arc(p.mx,p.my,26,0,6.2832);ctx.fill();
    ctx.fillStyle = '#d0ad82'; ctx.fillRect(p.mx-16,p.my+2,31,2);ctx.fillRect(p.mx-9,p.my+8,21,2);
    var travel = distance*.08;
    ctx.fillStyle = '#b9b7bf';
    for (var i = -1; i < 7; i++) {
      var x = i*79 - travel%79;
      ctx.fillRect(x+18,38+(i+1)%3*31,1,1);
      ctx.fillRect(x+55,67+(i+2)%4*29,1,1);
    }
    // Two budgeted silhouettes: cold workshops behind dark rail sheds.
    ctx.fillStyle='#27304a'; ctx.beginPath();
    for (var a=-1;a<6;a++) {
      var bx=a*88-distance*.16%88, by=floorY-58-(a+1)%3*15;
      ctx.moveTo(bx,floorY);ctx.lineTo(bx,by);ctx.lineTo(bx+20,by);
      ctx.lineTo(bx+35,by-14);ctx.lineTo(bx+49,by);ctx.lineTo(bx+75,by);ctx.lineTo(bx+75,floorY);ctx.closePath();
      ctx.rect(bx+11,by-19,6,19);
    }
    ctx.fill();
    ctx.fillStyle='#10192b';ctx.beginPath();
    for (var j=-1;j<6;j++) {
      var x2=j*102-distance*.29%102, y2=floorY-33-(j+1)%2*14;
      ctx.moveTo(x2,floorY);ctx.lineTo(x2,y2);ctx.lineTo(x2+18,y2-9);
      ctx.lineTo(x2+61,y2-9);ctx.lineTo(x2+76,y2);ctx.lineTo(x2+76,floorY);ctx.closePath();
      ctx.rect(x2+51,y2-22,6,18);
    }
    ctx.fill();
    ctx.fillStyle='#aa7956';
    for (var q=-1;q<6;q++) {
      var xx=q*102-distance*.29%102, yy=floorY-33-(q+1)%2*14;
      ctx.fillRect(xx+18,yy+5,9,3);ctx.fillRect(xx+35,yy+5,9,3);ctx.fillRect(xx+52,yy+5,9,3);
    }
  }

  function paintFlyer(ctx, s) {
    var w = s.w, h = s.h, d = s.dims, floorY = s.floorY;
    paintFlightSky(ctx,w,h,floorY,s.distance);
    // Factory stacks — bronze-banded chimneys above and below the corridor.
    for (var i = 0; i < s.stacks.length; i++) {
      var st = s.stacks[i];
      paintStack(ctx, st.x, -6, st.gapTop + 6, true, s.distance, st.dispatch);
      paintStack(ctx, st.x, st.gapBot, floorY - st.gapBot, false, s.distance, st.dispatch);
      var mid = (st.gapTop + st.gapBot) / 2;
      ctx.fillStyle = st.dispatch ? '#9ce4eb' : 'rgba(239,230,204,.33)';
      ctx.fillRect(st.x+4,mid-1,7,2);ctx.fillRect(st.x+STACK_W-11,mid-1,7,2);
      if (st.cog && !st.cog.taken) paintCog(ctx, st.cog.x, st.cog.y, d.cogR);
    }
    // Factory floor — dark planking with a scrolling bronze survey rule.
    ctx.fillStyle = '#1c130a';
    ctx.fillRect(0, floorY, w, d.floorH);
    ctx.fillStyle = '#241708';
    ctx.fillRect(0, floorY, w, 3);
    ctx.strokeStyle = 'rgba(212,175,55,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 12]);
    ctx.lineDashOffset = -(s.distance % 26);
    ctx.beginPath(); ctx.moveTo(0, floorY + 9); ctx.lineTo(w, floorY + 9); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(138,109,47,0.35)';
    ctx.lineWidth = 1;
    var plankOff = s.distance % 46;
    ctx.beginPath();
    for (var fx = -plankOff; fx < w; fx += 46) { ctx.moveTo(fx, floorY + 16); ctx.lineTo(fx, h); }
    ctx.stroke();
    // The plane.
    if (s.started && !s.over && s.distance > 1) {
      ctx.strokeStyle='rgba(238,183,108,.42)';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(d.planeX-18,s.y+3);
      ctx.quadraticCurveTo(d.planeX-32,s.y+4 + s.vy*.016,d.planeX-52,s.y+9 + s.vy*.023);ctx.stroke();
    }
    paintPlane(ctx, d.planeX, s.y, s.vy, s.distance, s.over);
    // Score — a big parchment tally riding the top centre, arcade-style.
    if (s.started && !s.over) {
      ctx.font = '700 34px Cinzel, Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,13,29,0.55)';
      ctx.fillText(String(s.score), w / 2 + 2, 54);
      ctx.fillStyle = '#efe6cc';
      ctx.fillText(String(s.score), w / 2, 52);
      if (s.lastBonus && s.distance - s.bonusAt < 170) {
        ctx.font = '700 14px Cinzel, Georgia, serif';ctx.fillStyle='#0c1224';
        ctx.fillRect(w/2-122,61,244,23);
        ctx.fillStyle='#f0c75e';ctx.fillText(s.lastBonus,w/2,77);
      }
      ctx.textAlign = 'left';
    }
  }

  function paintStack(ctx, x, y, len, isTop, distance, dispatch) {
    if (len <= 0) return;
    var wdt = STACK_W;
    // Body — aged bronze plating with a darker seam every 46 px.
    ctx.fillStyle = '#544633';
    ctx.fillRect(x, y, wdt, len);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x + wdt - 9, y, 9, len);
    ctx.fillStyle = 'rgba(255,240,200,0.10)';
    ctx.fillRect(x + 3, y, 5, len);
    ctx.strokeStyle = 'rgba(38,28,10,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    var seamStart = Math.ceil((y - (distance % 46)) / 46) * 46;
    for (var sy = seamStart; sy < y + len; sy += 46) { ctx.moveTo(x + 1, sy + 0.5); ctx.lineTo(x + wdt - 1, sy + 0.5); }
    ctx.stroke();
    // Rivets.
    ctx.fillStyle = 'rgba(240,199,94,0.55)';
    ctx.beginPath();
    for (var ry = y + 10; ry < y + len - 4; ry += 23) {
      ctx.rect(x+6,ry,2,2);ctx.rect(x+wdt-8,ry,2,2);
    }
    ctx.fill();
    // Lip — the wider bronze mouth at the corridor edge.
    var lipH = 13, lipY = isTop ? y + len - lipH : y;
    ctx.fillStyle = '#8a6d2f';
    ctx.fillRect(x - 4, lipY, wdt + 8, lipH);
    ctx.fillStyle = dispatch ? '#93dce3' : '#e8ad56';
    ctx.fillRect(x - 4, isTop ? lipY + lipH - 3 : lipY, wdt + 8, 3);
    if (dispatch) {ctx.fillRect(x+8,lipY+6,8,2);ctx.fillRect(x+wdt-16,lipY+6,8,2);}
    ctx.strokeStyle = '#3a2c10';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 4 + 0.5, lipY + 0.5, wdt + 7, lipH - 1);
  }

  function paintCog(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#f0c75e';
    for (var t = 0; t < 8; t++) {
      ctx.save();
      ctx.rotate(t * 0.7854);
      ctx.fillRect(-2.4, -r - 2.6, 4.8, 5.4);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.2832); ctx.stroke();
    ctx.fillStyle = '#0d1122';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  function paintPlane(ctx, x, y, vy, distance, over) {
    var tilt = vy < 0
      ? clamp(vy / 445, -1, 0) * 0.30   // nose up on the climb
      : clamp(vy / 665, 0, 1) * 0.42;   // nose down as she falls
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    // Tail fin.
    ctx.fillStyle = '#8a6d2f';
    ctx.beginPath();
    ctx.moveTo(-13, -2); ctx.lineTo(-20, -10); ctx.lineTo(-16, 1); ctx.lineTo(-20, 8); ctx.lineTo(-12, 5);
    ctx.closePath(); ctx.fill();
    // Fuselage — a parchment dart with a bronze spine.
    ctx.fillStyle = '#efe6cc';
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.quadraticCurveTo(10, -6.5, -4, -6);
    ctx.lineTo(-15, -2.5);
    ctx.quadraticCurveTo(-17, 0, -15, 2.5);
    ctx.lineTo(-4, 6);
    ctx.quadraticCurveTo(10, 6.5, 17, 0);
    ctx.fill();
    ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.4;
    ctx.stroke();
    // Airframe seam and rivets retain contrast against bright stack lips.
    ctx.fillStyle='#a37342';ctx.fillRect(-12,1,23,1);
    ctx.fillStyle='#af522e';ctx.fillRect(-10,-1,4,5);
    // Wing — gold, swept under the body.
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.moveTo(3, 2); ctx.lineTo(-7, 13); ctx.lineTo(-1, 14); ctx.lineTo(9, 3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5d4a1e'; ctx.lineWidth = 1;
    ctx.stroke();
    // Cockpit — a little ink porthole with the pilot's scarf-tick.
    ctx.fillStyle = '#0d1122';
    ctx.beginPath(); ctx.arc(2, -4.6, 3.1, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#f0c75e'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(2, -4.6, 3.1, 0, 6.2832); ctx.stroke();
    // Propeller — a parchment blur line that spins with travel.
    var spin = Math.sin(distance * 0.9) * 9;
    ctx.strokeStyle = 'rgba(239,230,204,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(18.5, -spin); ctx.lineTo(18.5, spin); ctx.stroke();
    ctx.fillStyle = '#f0c75e';
    ctx.beginPath(); ctx.arc(18, 0, 2.6, 0, 6.2832); ctx.fill();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ *
   * Mount — builds the cabinet UI inside a host container.
   *
   * WBW_ARCADE.mount(container, options?) -> instance
   *   options.storage    host storage adapter (contract above)
   *   options.storageKey key for the bests payload (default
   *                      'wbw.arcade.bests.v1') — the host can point this
   *                      inside its versioned localStorage bundle.
   * Instance:
   *   el            the root element
   *   open(cab)     jump straight to a cabinet ('pong' | 'snake' |
   *                 'maze' | 'siege' | 'knight' | 'dash' | 'leap' | 'flyer')
   *   pause()       halt the running game (host calls this when the
   *                 drawer closes — the war's YOUR TURN overlay must be
   *                 able to sit above the arcade, never inside it)
   *   resume()      unpause a paused game
   *   getBests()    { pong, snake, maze, siege, knight, dash, leap, flyer } bests (a copy)
   *   destroy()     stop everything and empty the container
   * Keyboard input is bound to the root element only: the arcade hears
   * keys solely while focus is inside it, and never touches global keys.
   * ------------------------------------------------------------------ */
  var LOGICAL_W = 360, LOGICAL_H = 480;
  var SNAKE_COLS = 18, SNAKE_ROWS = 24, SNAKE_CELL = LOGICAL_W / SNAKE_COLS;

  function mount(container, options) {
    if (!container || typeof document === 'undefined') {
      throw new Error('WBW_ARCADE.mount requires a DOM container element.');
    }
    options = options || {};
    var doc = document;
    var store = normaliseStore(options.storage);
    var storageKey = options.storageKey || DEFAULT_STORAGE_KEY;
    var bests = loadBests(store, storageKey);
    var discoveryKey = storageKey + ':discover-v2', discovered = {}, noticeSeen = false;
    function readDiscovery() {
      try {
        var latest=JSON.parse(store.getItem(discoveryKey)||'{}')||{};
        noticeSeen=noticeSeen||latest.noticeSeen===true;
        BEST_KEYS.concat(['dash2','groovin-glute','astroknight']).forEach(function(k){if(latest.played&&latest.played[k]===true)discovered[k]=true;});
      } catch (e) {}
    }
    readDiscovery();
    function saveDiscovery() {
      readDiscovery();
      try { store.setItem(discoveryKey, JSON.stringify({ played: discovered, noticeSeen: noticeSeen })); } catch (e) {}
    }
    function markPlayed(cab) {
      if (discovered[cab]) return;
      discovered[cab] = true;
      saveDiscovery();
      refreshPicker();
    }
    var raf = typeof global.requestAnimationFrame === 'function'
      ? function (cb) { return global.requestAnimationFrame(cb); }
      : function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
    var caf = typeof global.cancelAnimationFrame === 'function'
      ? function (id) { global.cancelAnimationFrame(id); }
      : function (id) { clearTimeout(id); };

    /* ----- build the DOM ----- */
    var root = el(doc, 'div', 'wbwa-root');
    root.setAttribute('tabindex', '0');
    var style = el(doc, 'style');
    style.textContent = CSS_TEXT;
    root.appendChild(style);

    var picker = el(doc, 'div', 'wbwa-picker-view');
    var cabList = el(doc, 'div', 'wbwa-cabinets');
    var cabButtons = {};
    var cabBestLabels = {};
    var cabNewBadges = {};
    var notice = el(doc, 'div', 'wbwa-new-note');
    notice.setAttribute('role','status');
    var noticeCopy=el(doc, 'span', '', options.camelDash2===true ? 'New in the Arcade: Camel Dash 2 demo.' : 'Try a game marked NEW.');
    notice.appendChild(noticeCopy);
    var noticeClose = el(doc, 'button', '', 'Dismiss');
    noticeClose.type = 'button';
    noticeClose.addEventListener('click', function () {
      noticeSeen = true; saveDiscovery(); notice.hidden = true;
      var next=options.camelDash2===true?d2Btn:cabList.querySelector('button');
      if(next)next.focus({preventScroll:true});
    });
    notice.appendChild(noticeClose);
    picker.appendChild(notice);
    [['pong', 'PONG', 'First to miss five times loses.'],
     ['snake', 'SNAKE', 'Eat to grow. Hitting a wall or your own tail ends the run.'],
     ['maze', "MUSTY'S MAZE", 'Eat the gold. Dodge the hunters. Mind the lantern.'],
     ['siege', 'VOID SIEGE', 'Formations dive out of the black. Hold the lower sky.'],
     ['dash', 'CAMEL DASH', 'Outrun the warden. Leap the stacks, duck the banners.'],
     ['leap', "GENERAL'S ASCENT", 'Bounce up through the worlds. Mind the cracked ledges.'],
     ['flyer', 'FLIGHT', 'Fly the Invention plane. Thread the factory stacks, pocket the golden cogs.']
    ].forEach(function (def) {
      var btn = el(doc, 'button', 'wbwa-cab');
      btn.setAttribute('type', 'button');
      var left = el(doc, 'span');
      var name = el(doc, 'span', 'wbwa-cab-name', def[1]);
      btn.dataset.discover=def[0];
      cabNewBadges[def[0]] = el(doc, 'span', 'wbwa-new-badge', 'NEW');
      name.appendChild(cabNewBadges[def[0]]);
      left.appendChild(name);
      left.appendChild(el(doc, 'span', 'wbwa-cab-desc', def[2]));
      btn.appendChild(left);
      var best = el(doc, 'span', 'wbwa-cab-best', '');
      btn.appendChild(best);
      btn.addEventListener('click', function () { openCabinet(def[0]); });
      cabButtons[def[0]] = btn;
      cabBestLabels[def[0]] = best;
      cabList.appendChild(btn);
    });

    // Chapter One has checkpoints and no score. Preserve Knight Errant and its bests.
    var astroBtn=el(doc,'button','wbwa-cab'),astroBadge=el(doc,'span','wbwa-new-badge','NEW');
    var astroLabel=el(doc,'span','wbwa-cab-name','ASTROKNIGHT');
    var chapterOwner=null,chapterSent=false;
    function signedKnight(){
      try{return global.WBW_SB.session().user.id||null}catch(e){return null}
    }
    function bookKnight(owner){
      if(!owner||owner!==signedKnight())return;
      var key='wbw_ak_pending_1~'+owner;
      try{localStorage.setItem(key,'1')}catch(e){}
      Promise.resolve().then(function(){
        if(owner!==signedKnight())return;
        return global.WBW_SB.rpc('econ_book_astroknight',{p_summary:{chapter:'chapter-1',won:true,score:0,timeMs:chapterTime}});
      }).then(function(r){
        if(r&&(r.booked||r.already))try{localStorage.removeItem(key)}catch(e){}
      }).catch(function(){});
    }
    var chapterTime=0;
    var astroWrap=el(doc,'span'),astroDialog=null,astroFrame=null;
    astroBtn.type='button';astroBtn.dataset.cab='astroknight';astroBtn.dataset.discover='astroknight';astroLabel.appendChild(astroBadge);
    astroWrap.appendChild(astroLabel);astroWrap.appendChild(el(doc,'span','wbwa-cab-desc','Chapter 1 · The Empty Sea'));
    var icon=el(doc,'span','mf1-ico');
    icon.setAttribute('aria-hidden','true');
    icon.innerHTML="<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"-26 -26 52 52\" role=\"img\" aria-label=\"Astroknight\">\n<path fill=\"#f7db94\" fill-rule=\"evenodd\" d=\"M-13 -3Q-17 -7 -16 -14Q-14 -24 0 -24Q16 -24 18 -13Q20 -5 13 0L10 2L14 9L9 13L10 17L16 18Q20 23 15 23H4L1 16H-2L-5 23H-17Q-18 18 -11 16L-10 12L-16 10L-15 4L-25 5L-22 0L-25 -5L-15 -2ZM-6 -13Q-2 -18 11 -16Q17 -15 15 -9Q14 -4 4 -5Q-7 -5 -6 -13ZM-1 -12V-9H1V-12ZM8 -12V-9H10V-12ZM-9 0L5 2L7 5L-9 3Z\"/>\n</svg>";
    astroBtn.append(icon,astroWrap);
    cabList.insertBefore(astroBtn,cabList.firstChild);
    astroBtn.addEventListener('click',openAstro);
    function closeAstro(){
      if(!astroDialog)return;
      global.removeEventListener('message',astroMessage);
      astroDialog.close();astroDialog.remove();astroDialog=astroFrame=null;
      if(!destroyed){refreshPicker();astroBtn.focus({preventScroll:true});try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', null); } catch (e) { }}
    }
    function astroMessage(event){
      if(!astroFrame||event.source!==astroFrame.contentWindow||event.origin!==global.location.origin)return;
      var data=event.data;
      if(data&&data.type==='wbw-astroknight-chapter-complete'&&data.chapter==='chapter-1'&&data.won===true&&!chapterSent&&chapterOwner&&chapterOwner===signedKnight()){
        chapterSent=true;chapterTime=Math.max(0,Math.min(2147483647,Number(data.summary&&data.summary.timeMs)||0))|0;
        bookKnight(chapterOwner);
      }
      if(data==='outpost-exit')closeAstro();
      if(data==='outpost-play')markPlayed('astroknight');
    }
    function openAstro(){
      if(astroDialog||destroyed)return;
      closeGg(false);closeD2(false);backToCabinets();
      chapterOwner=signedKnight();chapterSent=false;chapterTime=0;
      try{if(chapterOwner&&localStorage.getItem('wbw_ak_pending_1~'+chapterOwner)==='1')bookKnight(chapterOwner)}catch(e){}
      astroDialog=el(doc,'dialog');astroDialog.setAttribute('aria-label','Astroknight');
      astroDialog.style.cssText='padding:0;margin:0;max-width:none;max-height:none;width:100%;height:100%;border:0;background:#0c1020';
      astroFrame=el(doc,'iframe');astroFrame.title='Astroknight';
      astroFrame.style.cssText='display:block;width:100%;height:100%;border:none';
      var leave=el(doc,'button','','‹ Arcade');
      leave.style.cssText='position:absolute;left:10px;top:12px;background:#171a31;color:#fff;border-radius:14px;padding:10px';
      leave.onclick=closeAstro;
      var astroPath=(global.location.pathname.startsWith('/next/')?'/next':'')+'/arcade/astroknight/index.html';
      if(typeof astroDialog.showModal!=='function'){astroDialog=astroFrame=null;global.location.assign(astroPath);return;}
      astroFrame.src=astroPath+'?v=b94113eb09ff#cabinet=0';
      astroFrame.onload=function(){
        if(astroFrame!==this)return;
        var child=this.contentDocument;
        if(child&&child.querySelector('.leave')&&child.getElementById('frame')?.dataset.opening){
          leave.hidden=true;this.focus();
        }else{
          leave.textContent='Chapter unavailable · Back to Arcade';
          if(!astroDialog.querySelector('.hb-try')){
            const retry=el(doc,'button','hb-try','Retry');
            retry.type='button';retry.style.cssText=leave.style.cssText+';top:72px';
            retry.onclick=()=>{closeAstro();openAstro();};
            astroDialog.appendChild(retry);
          }
        }
      };
      astroDialog.addEventListener('cancel',function(e){e.preventDefault();closeAstro()});
      global.addEventListener('message',astroMessage);doc.body.appendChild(astroDialog);
      astroDialog.append(astroFrame,leave);astroDialog.showModal();
      try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', 'astroknight'); } catch (e) { }
    }
    var d2Frame=null,d2Stage=null,d2Back=null,d2Open=false,d2Suspended=false,d2Btn=null;
    var d2Source='/arcade/camel-dash-2/index.html?v=ab87dde7e1c6';
    // Home reparents #page-arcade on every close, which reloads nested frames.
    // Anchor the browsing context to body and track a placeholder in the cabinet.
    var d2Slot=null,d2Size=null,d2Toggle=null,d2Wide=true;
    function placeD2(){
      if(!d2Frame||!d2Slot)return;
      var r=d2Slot.getBoundingClientRect(),s=d2Frame.style;
      if(d2Suspended||!r.width||!r.height){s.visibility=d2Toggle.style.visibility='hidden';return;}
      var mobile=global.innerWidth<=600;
      d2Toggle.style.visibility=mobile?'visible':'hidden';
      d2Toggle.style.top=d2Wide?'calc(env(safe-area-inset-top,0px) + 68px)':(r.top-44)+'px';
      d2Toggle.style.left=d2Wide?'13px':(r.right-48)+'px';
      d2Back.tabIndex=mobile&&d2Wide?-1:0;
      if(mobile&&d2Wide){
        s.left='0';s.top='env(safe-area-inset-top,0px)';s.width='100%';
        s.height='calc(100% - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px))';
        s.visibility='visible';return;
      }
      s.left=r.left+'px';s.top=r.top+'px';s.width=r.width+'px';s.height=r.height+'px';s.visibility='visible';
    }
    function d2Call(method) {
      if(!d2Frame)return;
      try {var api=d2Frame.contentWindow.WBW_DASH2_HOST;if(api&&typeof api[method]==='function')api[method]();}catch(_){}
    }
    if(options.camelDash2===true){
      d2Btn=el(doc,'button','wbwa-cab');
      d2Btn.type='button';d2Btn.dataset.cab='camel-dash-2';d2Btn.dataset.discover='dash2';
      var d2Caption=el(doc,'span');
      var d2Name=el(doc,'span','wbwa-cab-name','CAMEL DASH 2: THE HEAT (DEMO)');
      cabNewBadges.dash2=el(doc,'span','wbwa-new-badge','NEW');
      d2Name.appendChild(cabNewBadges.dash2);
      d2Caption.appendChild(d2Name);
      d2Caption.appendChild(el(doc,'span','wbwa-cab-desc','The Broken Front. Run the siege road.'));
      d2Btn.appendChild(d2Caption);d2Btn.addEventListener('click',openD2);
      cabList.insertBefore(d2Btn,cabButtons.dash.nextSibling);
    }
    function d2Started(e){
      if(!d2Open||!d2Frame||e.source!==d2Frame.contentWindow||e.origin!==global.location.origin||e.data!=='wbw-dash2-run-started')return;
      markPlayed('dash2');
    }
    // Bind one cabinet to the account that opened it. Only monotonic display
    // milestones go through Auth. No credentials or inventory grants in the frame.
    function dashProgress(){
      const sb=global.WBW_SB;
      const user=()=>sb?.session?.()?.user;
      const current=user(),id=current?.id,scope=options.dashProfile||'';
      const online=!!id&&!!scope&&String(current.email||'').toLowerCase()===scope;
      const key=online?'player.'+id:scope?'local.'+encodeURIComponent(scope):'guest';
      const fields=['scarab','moon','vessel','key','sun','crown','king','ch2','ch3','ch4','ch5','ch6'];
      const same=()=>user()?.id===id;
      async function sync(marks){
        if(!online||!same())throw Error('profile changed');
        const data={};
        fields.forEach((k,i)=>{if(marks&(1<<i))data['cd2_'+k]=true;});
        const record=await sb.dashMilestones(id,data);
        if(!same()||record?.id!==id)throw Error('profile changed');
        return fields.reduce((n,k,i)=>record.user_metadata?.['cd2_'+k]===true?n|(1<<i):n,0);
      }
      return {key,sync:online?sync:null};
    }
    function openD2(){
      if(!d2Btn||destroyed||d2Open)return;
      stopLoop();session=null;d2Open=true;d2Suspended=false;picker.hidden=true;stage.hidden=true;
      d2Stage=el(doc,'section','wbwa-d2-stage');
      d2Stage.style.cssText='display:flex;flex-direction:column;min-height:0;height:100%;flex:1 1 auto;overflow:hidden';
      d2Back=el(doc,'button','wbwa-hud-btn','‹ ARCADE');d2Back.type='button';
      d2Back.style.cssText='min-height:44px;align-self:flex-start;flex:0 0 44px';
      d2Back.addEventListener('click',function(){closeD2(true);});
      d2Stage.appendChild(d2Back);
      d2Frame=el(doc,'iframe');d2Frame.title='CAMEL DASH 2: THE HEAT (DEMO)';
      d2Frame.style.cssText='position:fixed;visibility:hidden;display:block;z-index:86;border:0;overflow:hidden;background:#141721';
      d2Frame.addEventListener('load',function(){if(d2Suspended)d2Call('pause');});
      d2Slot=el(doc,'div');d2Slot.style.cssText='flex:1 1 auto;min-height:0';
      d2Stage.appendChild(d2Slot);root.appendChild(d2Stage);
      d2Wide=true;
      d2Toggle=el(doc,'button','wbwa-d2-view','‹');
      d2Toggle.setAttribute('aria-label','Show Arcade controls');
      d2Toggle.type='button';
      d2Toggle.style.cssText='position:fixed;visibility:hidden;z-index:87;padding:0;display:grid;place-items:center;width:44px;height:44px;border-radius:50%;color:#ffdfab;background:#10171ebd;border:1px solid #dfba765e;font:30px Georgia;touch-action:manipulation';
      d2Toggle.addEventListener('click',function(){
        d2Wide=!d2Wide;
        d2Toggle.textContent=d2Wide?'‹':'+';
        d2Toggle.setAttribute('aria-label',d2Wide?'Show Arcade controls':'Expand game');
        placeD2();
      });
      d2Frame.dashProgress=dashProgress();d2Frame.src=d2Source;doc.body.appendChild(d2Frame);doc.body.appendChild(d2Toggle);
      if(global.ResizeObserver){d2Size=new global.ResizeObserver(placeD2);d2Size.observe(d2Slot);}
      global.addEventListener('resize',placeD2);
      global.addEventListener('message',d2Started);
      doc.addEventListener('transitionend',placeD2,true);
      placeD2();
      (global.innerWidth<=600?d2Toggle:d2Back).focus({preventScroll:true});
      try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', 'camel-dash-2'); } catch (e) { }
    }
    function closeD2(restore){
      if(!d2Open)return;
      d2Call('pause');
      if(d2Size)d2Size.disconnect();
      global.removeEventListener('resize',placeD2);
      global.removeEventListener('message',d2Started);
      doc.removeEventListener('transitionend',placeD2,true);
      d2Size=null;d2Slot=null;d2Toggle.remove();d2Toggle=null;d2Frame.remove();d2Stage.remove();d2Stage=null;d2Frame=null;d2Open=false;
      if(restore){picker.hidden=false;d2Btn.focus({preventScroll:true});try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', null); } catch (e) { }}
    }
    function activateD2(){if(d2Open){d2Suspended=false;placeD2();d2Call('resume');}}

    var ggDialog=null,ggFrame=null;
    var ggSource='/arcade/groovin-glute/';
    var ggButton=el(doc,'button','wbwa-cab');ggButton.type='button';
    ggButton.dataset.cab='groovin-glute';ggButton.dataset.ab='groovin-glute';
    ggButton.dataset.discover='groovin-glute';
    var ggCaption=el(doc,'span'),ggName=el(doc,'span','wbwa-cab-name','GROOVIN’ GLUTE');
    cabNewBadges['groovin-glute']=el(doc,'span','wbwa-new-badge','NEW');
    ggName.appendChild(cabNewBadges['groovin-glute']);ggCaption.appendChild(ggName);
    ggCaption.appendChild(el(doc,'span','wbwa-cab-desc','Hit the beat. Win the room.'));
    ggButton.appendChild(ggCaption);ggButton.addEventListener('click',openGg);cabList.appendChild(ggButton);
    function ggStarted(e){
      if(ggFrame&&e.origin===global.location.origin&&e.source===ggFrame.contentWindow&&e.data==='wbw-gg-run-started')markPlayed('groovin-glute');
    }
    function closeGg(restore){
      if(!ggDialog)return;
      var d=ggDialog,f=ggFrame;ggDialog=ggFrame=null;
      global.removeEventListener('message',ggStarted);
      if(f)f.remove();
      if(d.open)d.close();d.remove();
      if(restore){try{ggButton.focus({preventScroll:true});}catch(_){}try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', null); } catch (e) { }}
    }
    function openGg(){
      if(destroyed||ggDialog)return;
      var d=el(doc,'dialog','wbwa-gg-venue'),f=el(doc,'iframe'),back=el(doc,'button','wbwa-hud-btn','×');
      if(typeof d.showModal!=='function'){global.location.assign(ggSource);return;}
      closeD2(true);pauseGame();
      ggDialog=d;ggFrame=f;d.setAttribute('aria-label','Groovin’ Glute');
      d.style.cssText='position:fixed;inset:0;margin:0;border:0;padding:0;width:100%;height:100%;max-width:none;max-height:none;overflow:hidden;background:#0a070e;color:#ffeac3';
      f.title='Groovin’ Glute';f.style.cssText='width:100%;height:100%;display:block;border:0';
      back.type='button';back.setAttribute('aria-label','Back to Arcade');
      back.style.cssText='position:absolute;top:max(4px,env(safe-area-inset-top,0px));right:max(4px,env(safe-area-inset-right,0px));width:44px;height:44px;min-width:44px;margin:0;padding:0;font:800 25px/1 system-ui;background:#16101d;color:#ffeacf;border:1px solid #dbaa76;border-radius:8px;touch-action:manipulation';
      back.addEventListener('click',function(){closeGg(true);});
      d.addEventListener('cancel',function(e){e.preventDefault();closeGg(true);});
      d.addEventListener('close',function(){if(ggDialog===d)closeGg(true);});
      global.addEventListener('message',ggStarted);
      f.src=ggSource;d.appendChild(f);d.appendChild(back);doc.body.appendChild(d);
      try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', 'groovin-glute'); } catch (e) { }
      try {d.showModal();back.focus({preventScroll:true});}
      catch(_){closeGg(false);global.location.assign(ggSource);}
    }

    picker.appendChild(cabList);
    // Tournament UI is fetched on first entry. No subscriptions in a running game.
    const cupEntry=el(doc,'button','ac-entry')
    cupEntry.type='button'
    cupEntry.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 44" aria-hidden="true" shape-rendering="crispEdges"><g fill="#f7b74b"><path d="M12 13H3v3h3v3h6zm1 9H6v3h3v3h6zm2 9h-5v2h3v3h6zM52 13h9v3h-3v3h-6zm-1 9h7v3h-3v3h-6zm-2 9h5v2h-3v3h-6z"/></g><path fill="#96572f" d="M13 6h38v20h-3v6h-4v4h-5v4h-5v3h-4v-3h-5v-4h-5v-4h-4v-6h-3z"/><path fill="#ffe299" d="M13 4h38v20h-3v6h-4v4h-5v4h-5v3h-4v-3h-5v-4h-5v-4h-4v-6h-3z"/><path fill="#122039" d="M16 7h32v16h-3v5h-4v4h-4v3h-4v2h-2v-2h-4v-3h-4v-4h-4v-5h-3z"/><path fill="#263e68" d="M16 7h16v30h-1v-2h-4v-3h-4v-4h-4v-5h-3z"/><path fill="none" stroke="#ffd15f" stroke-width="2.5" d="M20 11h6v11h-6m24-11h-6v11h6M26 17h12m-6 0v10"/><path fill="#fffce1" d="M18 9h5v5h-5zm23 0h5v5h-5zM18 20h5v5h-5zm23 0h5v5h-5z"/><path fill="#ffce5e" d="M30 24h4v2h2v4h-2v2h-4v-2h-2v-4h2z"/><path fill="#fc8356" d="M30 26h4v4h-4z"/></svg>Tournament Mode'
    picker.insertBefore(cupEntry,cabList)
    let closeCup=null,cupEpoch=0
    function dismissCup(){cupEpoch++;if(closeCup){closeCup();closeCup=null}cupEntry.disabled=false}
    cupEntry.onclick=async()=>{
      const epoch=++cupEpoch
      cupEntry.disabled=true
      try{
        if(!global.WBW_ARCADE_CUPS){
          if(!global.WBW_CUP_LOAD)global.WBW_CUP_LOAD=new Promise((ok,fail)=>{
            const js=doc.createElement('script');js.src='arcade-tournaments.dda76262ac09.js';js.onload=ok;js.onerror=fail;doc.head.append(js)
          })
          await global.WBW_CUP_LOAD
        }
        if(epoch!==cupEpoch||!root.isConnected||!cupEntry.getClientRects().length)return
        closeCup=global.WBW_ARCADE_CUPS(root,picker,cupEntry)
      }catch(e){global.WBW_CUP_LOAD=null;if(epoch===cupEpoch)cupEntry.lastChild.textContent='Retry tournaments'}
      finally{cupEntry.disabled=false}
    }
    style.textContent+=".ac-entry,.ac-pane{--acgold:#ffd477;--acline:#896431;--accream:#f9efd3;--acdim:#c0b9a4;--acfont:var(--font-head,Georgia,serif);font-family:var(--font-body,Georgia,serif);color:var(--accream);box-sizing:border-box}\nbutton.ac-entry{display:flex;align-items:center;justify-content:space-between;width:calc(100% - 24px);margin:11px 12px;padding:8px 14px 8px 6px;min-height:56px;background:linear-gradient(110deg,#513516,#281b14 60%,#342010);border:1px solid #bf9044;box-shadow:inset 0 0 0 3px #21170e;border-radius:9px;cursor:pointer;color:var(--acgold);font:700 16px var(--acfont);letter-spacing:.04em;text-transform:uppercase}\n.ac-entry svg{width:71px;margin-left:-7px}.ac-entry:after{content:\"\";width:9px;height:9px;border:solid currentColor;border-width:2px 2px 0 0;transform:rotate(45deg)}\n";

    picker.appendChild(el(doc, 'div', 'wbwa-note',
      'Arcade scores earn no gold. Close the arcade to return to your war.'));
    root.appendChild(picker);

    var stage = el(doc, 'div', 'wbwa-stage-view');
    stage.hidden = true;
    var hud = el(doc, 'div', 'wbwa-hud');
    var backBtn = el(doc, 'button', 'wbwa-hud-btn', 'ARCADE');
    backBtn.setAttribute('type', 'button');
    var scoreBox = el(doc, 'div', 'wbwa-hud-score');
    var scoreMain = el(doc, 'span', '', '');
    var scoreSub = el(doc, 'small', '', '');
    scoreBox.appendChild(scoreMain);
    scoreBox.appendChild(scoreSub);
    var pauseBtn = el(doc, 'button', 'wbwa-hud-btn', 'PAUSE');
    pauseBtn.setAttribute('type', 'button');
    hud.appendChild(backBtn);
    hud.appendChild(scoreBox);
    hud.appendChild(pauseBtn);
    stage.appendChild(hud);
    var stageWrap = el(doc, 'div', 'wbwa-stagewrap');
    var canvas = el(doc, 'canvas', 'wbwa-canvas');
    // Backing store scales with the device pixel ratio, capped at 2 — the
    // painters draw in logical 360x480 coordinates and draw() sets the
    // transform, so retina phones get crisp cabinets at no extra cost.
    var DPR = Math.min(2, (typeof global.devicePixelRatio === 'number' && global.devicePixelRatio > 0) ? global.devicePixelRatio : 1);
    canvas.width = LOGICAL_W * DPR;
    canvas.height = LOGICAL_H * DPR;
    stageWrap.appendChild(canvas);
    var overlay = el(doc, 'div', 'wbwa-overlay');
    var ovTitle = el(doc, 'p', 'wbwa-ov-title', '');
    var ovBody = el(doc, 'p', 'wbwa-ov-body', '');
    var ovBtn = el(doc, 'button', 'wbwa-ov-btn', 'PLAY');
    ovBtn.setAttribute('type', 'button');
    overlay.appendChild(ovTitle);
    overlay.appendChild(ovBody);
    overlay.appendChild(ovBtn);
    stageWrap.appendChild(overlay);
    stage.appendChild(stageWrap);

    /* Touch controls — one group per cabinet that needs them, shown only
       while that cabinet is open. Pong steers on the field itself and
       Snake by swipe, so they get no bar. */
    var touchbar = el(doc, 'div', 'wbwa-touchbar');
    touchbar.hidden = true;
    var ARW = { '\u25B2': 0, '\u25B6': 90, '\u25BC': 180, '\u25C0': 270 }, ARWN = { '\u25B2': 'Up', '\u25B6': 'Right', '\u25BC': 'Down', '\u25C0': 'Left' };
    function tbtn(cls, label) {
      var b = el(doc, 'button', 'wbwa-tbtn ' + cls, ARW.hasOwnProperty(label) ? '' : label);
      if (ARW.hasOwnProperty(label)) { b.innerHTML = '<svg class="wbwa-arw" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M3.2 16.2 10 3.8 16.8 16.2z" transform="rotate(' + ARW[label] + ' 10 10)"/></svg>'; b.setAttribute('aria-label', ARWN[label]); } /* NOEMOJI1 */
      b.setAttribute('type', 'button');
      return b;
    }
    // Maze: a thumb d-pad (swipe on the field works too).
    var padGroup = el(doc, 'div', 'wbwa-tgroup wbwa-pad');
    var padUp = tbtn('wbwa-pad-up', '▲'), padLeft = tbtn('wbwa-pad-left', '◀'),
        padRight = tbtn('wbwa-pad-right', '▶'), padDown = tbtn('wbwa-pad-down', '▼');
    padGroup.appendChild(padUp); padGroup.appendChild(padLeft);
    padGroup.appendChild(padRight); padGroup.appendChild(padDown);
    touchbar.appendChild(padGroup);
    // Siege: hold to fire by hand + the auto-fire toggle.
    var siegeGroup = el(doc, 'div', 'wbwa-tgroup wbwa-firebar');
    var autoBtn = tbtn('', 'AUTO FIRE: ON');
    var growA = el(doc, 'span', 'wbwa-grow');
    var fireBtn = tbtn('wbwa-fire', 'FIRE');
    siegeGroup.appendChild(autoBtn); siegeGroup.appendChild(growA); siegeGroup.appendChild(fireBtn);
    touchbar.appendChild(siegeGroup);
    // Knight: run left/right, and a big jump.
    var knightGroup = el(doc, 'div', 'wbwa-tgroup wbwa-runbar');
    var runLeft = tbtn('', '◀'), runRight = tbtn('', '▶');
    var growB = el(doc, 'span', 'wbwa-grow');
    var jumpBtn = tbtn('wbwa-jump', 'JUMP');
    knightGroup.appendChild(runLeft); knightGroup.appendChild(runRight);
    knightGroup.appendChild(growB); knightGroup.appendChild(jumpBtn);
    touchbar.appendChild(knightGroup);
    // Dash: run left/right, duck, and a big leap.
    var dashGroup = el(doc, 'div', 'wbwa-tgroup wbwa-runbar');
    var dashLeft = tbtn('', '◀'), dashRight = tbtn('', '▶');
    var growD = el(doc, 'span', 'wbwa-grow');
    var dashDuck = tbtn('', 'DUCK');
    var dashLeap = tbtn('wbwa-jump', 'LEAP');
    dashGroup.appendChild(dashLeft); dashGroup.appendChild(dashRight);
    dashGroup.appendChild(growD); dashGroup.appendChild(dashDuck); dashGroup.appendChild(dashLeap);
    touchbar.appendChild(dashGroup);
    // Ascent: steer left/right, and a toggle that arms the phone's tilt.
    var leapGroup = el(doc, 'div', 'wbwa-tgroup wbwa-runbar');
    var leapLeft = tbtn('', '◀'), leapRight = tbtn('', '▶');
    var growC = el(doc, 'span', 'wbwa-grow');
    var tiltBtn = tbtn('', 'TILT: OFF');
    leapGroup.appendChild(leapLeft); leapGroup.appendChild(leapRight);
    leapGroup.appendChild(growC); leapGroup.appendChild(tiltBtn);
    touchbar.appendChild(leapGroup);
    stage.appendChild(touchbar);

    var hint = el(doc, 'div', 'wbwa-hint', '');
    stage.appendChild(hint);
    root.appendChild(stage);
    container.appendChild(root);

    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }

    /* ----- session state ----- */
    var session = null; // { cab, sim, rafId, lastTs, acc, state: ready|playing|paused|over, pongKeyDir }
    var destroyed = false;
    var tiltOn = false; // GENERAL'S ASCENT phone-tilt steering, armed by its TILT button

    function refreshPicker() {
      astroBadge.hidden=!!discovered.astroknight;
      Object.keys(cabBestLabels).forEach(function (k) {
        if (cabBestLabels[k]) cabBestLabels[k].textContent = 'BEST ' + bests[k];
        cabNewBadges[k].hidden = !!discovered[k] || bests[k] > 0;
      });
      cabNewBadges['groovin-glute'].hidden=!!discovered['groovin-glute'];
      if(cabNewBadges.dash2)cabNewBadges.dash2.hidden=!!discovered.dash2;
      notice.hidden = noticeSeen || (cabNewBadges.dash2 ? !!discovered.dash2 : Object.keys(cabBestLabels).every(function (k) { return cabNewBadges[k].hidden; }));
    }
    refreshPicker();

    function showOverlay(title, body, btnText) {
      ovTitle.textContent = title;
      ovBody.textContent = body;
      ovBtn.textContent = btnText;
      overlay.hidden = false;
    }
    function hideOverlay() { overlay.hidden = true; }

    function updateHud() {
      if (!session) return;
      var s = session.sim, cab = session.cab;
      if (cab === 'pong') {
        scoreMain.textContent = 'SCORE ' + s.score + ' · WARDEN ' + s.conceded;
        scoreSub.textContent = 'BEST ' + bests.pong;
      } else if (cab === 'snake') {
        scoreMain.textContent = 'SCORE ' + s.score;
        scoreSub.textContent = 'BEST ' + bests.snake;
      } else if (cab === 'maze') {
        scoreMain.textContent = 'SCORE ' + s.score + ' · LIVES ' + Math.max(0, s.lives);
        scoreSub.textContent = 'LEVEL ' + s.level + ' · BEST ' + bests.maze;
      } else if (cab === 'siege') {
        scoreMain.textContent = 'SCORE ' + s.score + ' · LIVES ' + Math.max(0, s.lives);
        scoreSub.textContent = 'WAVE ' + s.wave + ' · BEST ' + bests.siege;
      } else if (cab === 'knight') {
        scoreMain.textContent = 'SCORE ' + s.score + ' · LIVES ' + Math.max(0, s.lives);
        scoreSub.textContent = 'FIELD ' + s.level + ' OF 3 · BEST ' + bests.knight;
      } else if (cab === 'dash') {
        scoreMain.textContent = 'SCORE ' + s.score;
        scoreSub.textContent = 'SPOILS ' + s.spoilsGot + ' · BEST ' + bests.dash;
      } else if (cab === 'leap') {
        scoreMain.textContent = 'HEIGHT ' + s.height + 'M · GOLD ' + s.gold;
        scoreSub.textContent = 'SCORE ' + s.score + (s.chain >= 2 ? ' · STREAK ' + s.chain : ' · BEST ' + bests.leap);
      } else if (cab === 'flyer') {
        scoreMain.textContent = 'SCORE ' + s.score;
        scoreSub.textContent = 'CHAIN ' + s.chain + ' · COGS ' + s.cogs + ' · BEST ' + bests.flyer;
      }
    }

    function draw() {
      if (!ctx || !session) return;
      if (typeof ctx.setTransform === 'function') ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (session.cab === 'pong') paintPong(ctx, session.sim);
      else if (session.cab === 'snake') paintSnake(ctx, session.sim, SNAKE_CELL);
      else if (session.cab === 'maze') paintMaze(ctx, session.sim);
      else if (session.cab === 'siege') paintSiege(ctx, session.sim);
      else if (session.cab === 'dash') paintDash(ctx, session.sim);
      else if (session.cab === 'leap') paintLeap(ctx, session.sim);
      else if (session.cab === 'flyer') paintFlyer(ctx, session.sim);
      else paintKnight(ctx, session.sim);
    }

    function stopLoop() {
      if (session && session.rafId != null) { caf(session.rafId); session.rafId = null; }
    }

    function finishGame() {
      var cab = session.cab, score = session.sim.score;
      session.state = 'over';
      stopLoop();
      var isBest = score > bests[cab];
      if (isBest) { bests[cab] = score; saveBests(store, storageKey, bests); refreshPicker(); }
      updateHud();
      if (cab === 'pong') {
        showOverlay(session.sim.won ? 'YOU WIN' : 'YOU LOSE',
          'You scored ' + score + '.' + (isBest ? ' A new personal best.' : ' Best: ' + bests.pong + '.'),
          'PLAY AGAIN');
      } else if (cab === 'snake') {
        showOverlay(session.sim.won ? 'YOU WIN' : 'YOU LOSE',
          'You ate ' + score + '.' + (isBest ? ' A new personal best.' : ' Best: ' + bests.snake + '.'),
          'PLAY AGAIN');
      } else if (cab === 'maze') {
        showOverlay('CAUGHT IN THE MAZE',
          'The hunters got their merchant on level ' + session.sim.level + '. You scored ' + score + '.' +
          (isBest ? ' A new personal best.' : ' Best: ' + bests.maze + '.'),
          'PLAY AGAIN');
      } else if (cab === 'siege') {
        showOverlay('THE SIEGE BREAKS',
          'You held through wave ' + session.sim.wave + ' and scored ' + score + '.' +
          (isBest ? ' A new personal best.' : ' Best: ' + bests.siege + '.'),
          'PLAY AGAIN');
      } else if (cab === 'knight') {
        showOverlay(session.sim.won ? 'THE GATE IS YOURS' : 'THE KNIGHT FALLS',
          (session.sim.won ? 'Three fields crossed. ' : 'The fields keep their gold. ') +
          'You scored ' + score + '.' + (isBest ? ' A new personal best.' : ' Best: ' + bests.knight + '.'),
          'PLAY AGAIN');
      } else if (cab === 'dash') {
        var fate = session.sim.hitKind === 'banner' ? 'The banner took you at full gallop.'
          : session.sim.hitKind === 'rift' ? 'The rift swallowed the road beneath you.'
          : 'A troop stack stood its ground.';
        showOverlay('RUN DOWN',
          fate + ' You ran ' + Math.floor(session.sim.distance) + ' paces and pocketed ' +
          session.sim.spoilsGot + ' spoils. Score ' + score + '.' +
          (isBest ? ' A new personal best.' : ' Best: ' + bests.dash + '.'),
          'RUN AGAIN');
      } else if (cab === 'leap') {
        showOverlay('THE FALL',
          'The general climbed ' + session.sim.height + ' metres through the worlds and gathered ' +
          session.sim.gold + ' gold. Longest streak: ' + session.sim.bestChain + '. Score ' + score + '.' +
          (isBest ? ' A new personal best.' : ' Best: ' + bests.leap + '.'),
          'PLAY AGAIN');
      } else {
        showOverlay('THE PLANE IS DOWN',
          'You threaded ' + session.sim.gates + (session.sim.gates === 1 ? ' stack' : ' stacks') +
          ' and pocketed ' + session.sim.cogs + (session.sim.cogs === 1 ? ' golden cog' : ' golden cogs') +
          ' for a score of ' + score + '. Best clean chain: ' + session.sim.bestChain + '.' + (isBest ? ' A new personal best.' : ' Best: ' + bests.flyer + '.'),
          'FLY AGAIN');
      }
    }

    function stepGame(dt) {
      var s = session.sim;
      if (session.cab === 'pong') {
        if (session.pongKeyDir) {
          var centre = s.playerY + s.dims.paddleH / 2;
          s.setPlayerTarget(centre + session.pongKeyDir * 10000);
        }
        s.step(dt);
      } else if (session.cab === 'snake') {
        session.acc += dt * 1000;
        while (session.acc >= s.tickMs && !s.over) { s.step(); session.acc -= s.tickMs; }
      } else {
        s.step(dt);
      }
      updateHud();
      if (s.over && session.state === 'playing') finishGame();
    }

    function loop(ts) {
      if (!session || session.state !== 'playing') return;
      var dt = session.lastTs ? Math.min(0.033, (ts - session.lastTs) / 1000) : 0.016;
      session.lastTs = ts;
      stepGame(dt);
      draw();
      if (session && session.state === 'playing') session.rafId = raf(loop);
    }

    function startPlay() {
      if (!session) return;
      if (session.state === 'ready') markPlayed(session.cab);
      if (session.state === 'over') session.sim.reset();
      session.state = 'playing';
      if (session.cab === 'flyer') session.sim.flap(); // TAKE OFF launches: the start press is the first flap
      session.lastTs = 0;
      session.acc = 0;
      hideOverlay();
      // DESKTOP FOCUS (the Snake blocker): the click that started play sat on
      // the overlay's PLAY button; hiding the overlay drops that button out of
      // the render tree and the browser returns focus to <body> — the root's
      // keydown listener never hears another key until the canvas is clicked.
      // Every path that hides the overlay hands focus back to the root, so
      // arrows/WASD/space work immediately, no canvas click required.
      focusRoot();
      updateHud();
      draw();
      stopLoop();
      session.rafId = raf(loop);
    }

    function pauseGame() {
      if(astroFrame){astroFrame.contentWindow.postMessage("outpost-pause",global.location.origin);return;}
      if(ggDialog){closeGg(false);return;}
      if(d2Open){d2Suspended=true;placeD2();d2Call('pause');return;}
      if (!session || session.state !== 'playing') return;
      session.state = 'paused';
      stopLoop();
      showOverlay('PAUSED', '', 'RESUME');
    }

    function resumeGame() {
      if (!session || session.state !== 'paused') return;
      session.state = 'playing';
      session.lastTs = 0;
      hideOverlay();
      focusRoot(); // same focus hand-back as startPlay — RESUME was clicked
      stopLoop();
      session.rafId = raf(loop);
    }

    var CAB_INFO = {
      pong: {
        title: 'PONG',
        body: '',
        hint: 'Drag on the field, move the mouse, or hold the up and down arrow keys to work your paddle.'
      },
      snake: {
        title: 'SNAKE',
        body: '',
        hint: 'Swipe on the field, or use the arrow keys and WASD.'
      },
      maze: {
        title: "MUSTY'S MAZE",
        body: 'Eat every gold dot. Four hunters stalk you — the red one chases, the cyan one cuts ahead. A mushroom lantern turns them timid, briefly.',
        hint: 'Swipe on the field or tap the pad to turn — arrow keys and WASD work too. Turns queue, so steer early.'
      },
      siege: {
        title: 'VOID SIEGE',
        body: 'Hold the lower sky. Their formations settle, sway, and dive at you in turns — a diver is worth double. Your cannon fires on its own; steer.',
        hint: 'Drag on the field to steer — the cannon fires on its own. Arrow keys and WASD steer too; hold SPACE or FIRE to shoot by hand.'
      },
      knight: {
        title: 'KNIGHT ERRANT',
        body: 'Cross three fields to the gate banner. Stomp what walks, gather the gold, and do not trust the gaps in the ground.',
        hint: 'Hold the on-screen arrows to run — or A and D. JUMP with the big button, W, or SPACE. Let go early to hop short.'
      },
      dash: {
        title: 'CAMEL DASH',
        body: 'Camel Hand has the war spoils, and the bronze warden wants them back. Leap the troop stacks and the warp rifts. Duck the war banners. Pocket the loose spoils.',
        hint: 'Swipe on the field — sideways to change lane, up to leap, down to duck — or tap a third of the road. Arrow keys and WASD work too.',
        btn: 'RUN'
      },
      leap: {
        title: "GENERAL'S ASCENT",
        body: 'The general bounces ever upward, ledge to ledge, through the worlds of the war. Pale ledges hold, blue ledges wander, cracked ledges crumble under his boots and give nothing back. Bronze springs throw him skyward. Gather gold. Land three higher ledges in quick succession for a +20 streak bonus.',
        hint: 'Steer with the arrow keys or A and D, drag on the field, or hold the on-screen arrows. Tap TILT to lean-steer. Three quick higher landings earn +20.'
      },
      flyer: {
        title: 'FLIGHT',
        body: 'Fly the Invention plane through the factory stacks. One point a stack, two per golden cog. Stay centered for three clean gates (+3). Thread a blue Dispatch gate dead center for +4.',
        hint: 'Tap the field, click, or press space to flap. P or the PAUSE button holds the flight.',
        btn: 'TAKE OFF'
      }
    };

    function makeSim(cab) {
      if (cab === 'pong') return createPongSim(LOGICAL_W, LOGICAL_H);
      if (cab === 'snake') return createSnakeSim(SNAKE_COLS, SNAKE_ROWS);
      if (cab === 'maze') return createMazeSim();
      if (cab === 'siege') return createSiegeSim();
      if (cab === 'dash') return createDashSim();
      if (cab === 'leap') return createLeapSim();
      if (cab === 'flyer') return createFlyerSim(LOGICAL_W, LOGICAL_H);
      throw new Error('Unknown arcade game');
    }

    function openCabinet(cab) {
      stopLoop();
      session = {
        cab: cab, sim: makeSim(cab),
        rafId: null, lastTs: 0, acc: 0, state: 'ready', pongKeyDir: 0,
        touchStart: null, mazeAnchor: null, keysDown: {}
      };
      picker.hidden = true;
      stage.hidden = false;
      var info = CAB_INFO[cab];
      hint.textContent = info.hint;
      touchbar.hidden = !(cab === 'maze' || cab === 'siege' || cab === 'knight' || cab === 'dash' || cab === 'leap');
      padGroup.hidden = cab !== 'maze';
      siegeGroup.hidden = cab !== 'siege';
      knightGroup.hidden = cab !== 'knight';
      dashGroup.hidden = cab !== 'dash';
      leapGroup.hidden = cab !== 'leap';
      tiltBtn.textContent = 'TILT: ' + (tiltOn ? 'ON' : 'OFF');
      if (cab === 'siege') autoBtn.textContent = 'AUTO FIRE: ' + (session.sim.autoFire ? 'ON' : 'OFF');
      updateHud();
      draw();
      showOverlay(info.title, info.body, info.btn || 'PLAY');
      focusRoot();
      try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', cab); } catch (e) { }
    }

    function backToCabinets() {
      stopLoop();
      session = null;
      stage.hidden = true;
      picker.hidden = false;
      refreshPicker();
      try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', null); } catch (e) { }
    }

    function focusRoot() {
      if (typeof root.focus === 'function') {
        try { root.focus({ preventScroll: true }); } catch (e) { try { root.focus(); } catch (e2) {} }
      }
    }

    /* ----- input ----- */
    backBtn.addEventListener('click', backToCabinets);
    pauseBtn.addEventListener('click', function () {
      if (!session) return;
      if (session.state === 'playing') pauseGame();
      else if (session.state === 'paused') resumeGame();
    });
    ovBtn.addEventListener('click', function () {
      if (!session) return;
      if (session.state === 'paused') resumeGame();
      else startPlay();
    });
    canvas.addEventListener('mousedown', function (ev) {
      focusRoot();
      if (session && session.state === 'playing') {
        var p = canvasPosXY(ev.clientX, ev.clientY);
        if (session.cab === 'siege') session.sim.setTarget(p.x, p.y);
        else if (session.cab === 'leap') session.sim.setTargetX(p.x);
        else if (session.cab === 'flyer') session.sim.flap();
      }
    });

    function canvasPos(clientY) {
      var rect = typeof canvas.getBoundingClientRect === 'function'
        ? canvas.getBoundingClientRect() : { top: 0, height: LOGICAL_H, width: LOGICAL_W };
      // FIT (2026-12-01): the canvas element fills its wrap and the bitmap
      // is letterboxed (object-fit: contain) — pointer Y maps through the
      // DRAWN rect (centred in the element box), not the element box.
      var drawnH = rect.width ? Math.min(rect.height, rect.width * (LOGICAL_H / LOGICAL_W)) : rect.height;
      var offY = rect.top + Math.max(0, (rect.height - drawnH) / 2);
      var scale = drawnH ? LOGICAL_H / drawnH : 1;
      return (clientY - offY) * scale;
    }

    function canvasPosXY(clientX, clientY) {
      var rect = typeof canvas.getBoundingClientRect === 'function'
        ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: LOGICAL_W, height: LOGICAL_H };
      // FIT (2026-12-01), both axes: the bitmap letterboxes (object-fit:
      // contain) inside the element box — pointer coords map through the
      // DRAWN rect, centred in the box, exactly as canvasPos does for Y.
      var drawnW = rect.height ? Math.min(rect.width, rect.height * (LOGICAL_W / LOGICAL_H)) : rect.width;
      var drawnH = rect.width ? Math.min(rect.height, rect.width * (LOGICAL_H / LOGICAL_W)) : rect.height;
      var offX = rect.left + Math.max(0, (rect.width - drawnW) / 2);
      var offY = rect.top + Math.max(0, (rect.height - drawnH) / 2);
      return {
        x: drawnW ? (clientX - offX) * LOGICAL_W / drawnW : 0,
        y: drawnH ? (clientY - offY) * LOGICAL_H / drawnH : 0
      };
    }
    canvas.addEventListener('mousemove', function (ev) {
      if (!session || session.state !== 'playing') return;
      if (session.cab === 'pong') session.sim.setPlayerTarget(canvasPos(ev.clientY));
      else if (session.cab === 'siege') {
        var p = canvasPosXY(ev.clientX, ev.clientY);
        session.sim.setTarget(p.x, p.y);
      }
      else if (session.cab === 'leap' && ev.buttons) {
        // Dragging on the field steers him toward the pointer; a plain
        // hover does not, so the mouse can rest anywhere between plays.
        session.sim.setTargetX(canvasPosXY(ev.clientX, ev.clientY).x);
      }
    });
    canvas.addEventListener('touchstart', function (ev) {
      focusRoot();
      if (!session || session.state !== 'playing') return;
      var t = ev.touches && ev.touches[0];
      if (!t) return;
      if (session.cab === 'pong') session.sim.setPlayerTarget(canvasPos(t.clientY));
      else if (session.cab === 'siege') {
        var p = canvasPosXY(t.clientX, t.clientY);
        session.sim.setTarget(p.x, p.y);
      }
      else if (session.cab === 'leap') session.sim.setTargetX(canvasPosXY(t.clientX, t.clientY).x);
      else if (session.cab === 'flyer') session.sim.flap();
      else if (session.cab === 'maze') session.mazeAnchor = { x: t.clientX, y: t.clientY };
      else session.touchStart = { x: t.clientX, y: t.clientY };
      if (ev.preventDefault) ev.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', function (ev) {
      if (!session || session.state !== 'playing') return;
      var t = ev.touches && ev.touches[0];
      if (!t) return;
      if (session.cab === 'pong') session.sim.setPlayerTarget(canvasPos(t.clientY));
      else if (session.cab === 'siege') {
        var p = canvasPosXY(t.clientX, t.clientY);
        session.sim.setTarget(p.x, p.y);
      } else if (session.cab === 'leap') {
        session.sim.setTargetX(canvasPosXY(t.clientX, t.clientY).x);
      } else if (session.cab === 'maze' && session.mazeAnchor) {
        // Continuous swipe steering: each 22px of travel queues the next
        // turn, so one long drag can steer a whole corridor run.
        var dx = t.clientX - session.mazeAnchor.x;
        var dy = t.clientY - session.mazeAnchor.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) >= 22) {
          if (Math.abs(dx) > Math.abs(dy)) session.sim.setDir(dx > 0 ? 1 : -1, 0);
          else session.sim.setDir(0, dy > 0 ? 1 : -1);
          session.mazeAnchor = { x: t.clientX, y: t.clientY };
        }
      } else return;
      if (ev.preventDefault) ev.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', function (ev) {
      if (!session || session.state !== 'playing') return;
      var t = ev.changedTouches && ev.changedTouches[0];
      if (!t) return;
      if (session.cab === 'dash' && session.touchStart) {
        var ddx = t.clientX - session.touchStart.x;
        var ddy = t.clientY - session.touchStart.y;
        session.touchStart = null;
        if (Math.max(Math.abs(ddx), Math.abs(ddy)) >= 24) {
          if (Math.abs(ddx) > Math.abs(ddy)) session.sim.move(ddx > 0 ? 1 : -1);
          else if (ddy < 0) session.sim.jump(); else session.sim.duck();
        } else {
          // A tap: left / right third steers, the middle third leaps.
          var frac = canvasPosXY(t.clientX, t.clientY).x / LOGICAL_W;
          if (frac < 0.36) session.sim.move(-1);
          else if (frac > 0.64) session.sim.move(1);
          else session.sim.jump();
        }
        if (ev.preventDefault) ev.preventDefault();
      } else if (session.cab === 'snake' && session.touchStart) {
        var dx = t.clientX - session.touchStart.x;
        var dy = t.clientY - session.touchStart.y;
        session.touchStart = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        if (Math.abs(dx) > Math.abs(dy)) session.sim.setDir(dx > 0 ? 1 : -1, 0);
        else session.sim.setDir(0, dy > 0 ? 1 : -1);
        if (ev.preventDefault) ev.preventDefault();
      } else if (session.cab === 'maze') {
        session.mazeAnchor = null;
      } else if (session.cab === 'leap') {
        session.sim.setTargetX(null);
      }
    }, { passive: false });

    // Keyboard: bound to the root element, so keys are heard only while
    // focus is inside the arcade. Nothing is ever bound to window/document.
    function dirKey(k) {
      if (k === 'ArrowUp' || k === 'w' || k === 'W') return { x: 0, y: -1 };
      if (k === 'ArrowDown' || k === 's' || k === 'S') return { x: 0, y: 1 };
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') return { x: -1, y: 0 };
      if (k === 'ArrowRight' || k === 'd' || k === 'D') return { x: 1, y: 0 };
      return null;
    }
    function applyHeldKeys() {
      if (!session) return;
      var kd = session.keysDown || {};
      var x = ((kd.ArrowRight || kd.d || kd.D) ? 1 : 0) - ((kd.ArrowLeft || kd.a || kd.A) ? 1 : 0);
      var y = ((kd.ArrowDown || kd.s || kd.S) ? 1 : 0) - ((kd.ArrowUp || kd.w || kd.W) ? 1 : 0);
      if (session.cab === 'siege') session.sim.setKeys(x, y);
      else if (session.cab === 'knight') { session.sim.input.left = x < 0; session.sim.input.right = x > 0; }
      else if (session.cab === 'leap') { session.sim.input.left = x < 0; session.sim.input.right = x > 0; }
    }
    root.addEventListener('keydown', function (ev) {
      if (!session || stage.hidden) return;
      var k = ev.key, s = session.sim;
      // P or Esc pauses in every cabinet (and resumes from pause).
      if (k === 'p' || k === 'P' || k === 'Escape') {
        if (session.state === 'playing') pauseGame();
        else if (session.state === 'paused') resumeGame();
        else return;
        if (ev.preventDefault) ev.preventDefault();
        return;
      }
      if (session.state !== 'playing') {
        // On a title, pause or game-over card, Space / Enter starts.
        if (k === ' ' || k === 'Spacebar' || k === 'Enter') {
          if (session.state === 'paused') resumeGame(); else startPlay();
          if (ev.preventDefault) ev.preventDefault();
        }
        return;
      }
      var handled = true;
      var d = dirKey(k);
      if (session.cab === 'snake') {
        if (d) s.setDir(d.x, d.y); else handled = false;
      } else if (session.cab === 'pong') {
        if (d && d.y !== 0) session.pongKeyDir = d.y; else handled = false;
      } else if (session.cab === 'maze') {
        if (d) s.setDir(d.x, d.y); else handled = false;
      } else if (session.cab === 'siege') {
        if (d) { session.keysDown[k] = true; applyHeldKeys(); }
        else if (k === ' ' || k === 'Spacebar') s.setManualFire(true);
        else handled = false;
      } else if (session.cab === 'knight') {
        if (d && d.x !== 0) { session.keysDown[k] = true; applyHeldKeys(); }
        else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ' || k === 'Spacebar') {
          if (!ev.repeat) s.pressJump();
        }
        else if (k === 'ArrowDown' || k === 's' || k === 'S') { /* no crouch — just keep the page still */ }
        else handled = false;
      } else if (session.cab === 'dash') {
        if (d && d.x !== 0) s.move(d.x);
        else if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ' || k === 'Spacebar') s.jump();
        else if (k === 'ArrowDown' || k === 's' || k === 'S') s.duck();
        else handled = false;
      } else if (session.cab === 'leap') {
        if (d && d.x !== 0) { session.keysDown[k] = true; applyHeldKeys(); }
        else if (d && d.y !== 0) { /* up/down mean nothing on the ascent — keep the page still */ }
        else handled = false;
      } else if (session.cab === 'flyer') {
        if (k === ' ' || k === 'Spacebar' || k === 'ArrowUp' || k === 'w' || k === 'W') { if (!ev.repeat) s.flap(); }
        else handled = false;
      }
      // Space pauses in the cabinets where it is not an action key.
      if ((k === ' ' || k === 'Spacebar') &&
          (session.cab === 'pong' || session.cab === 'snake' || session.cab === 'maze' || session.cab === 'leap')) {
        pauseGame();
        handled = true;
      }
      if (handled && ev.preventDefault) ev.preventDefault();
    });
    root.addEventListener('keyup', function (ev) {
      if (!session) return;
      var k = ev.key;
      if (session.cab === 'pong') {
        if ((k === 'ArrowUp' || k === 'w' || k === 'W') && session.pongKeyDir === -1) session.pongKeyDir = 0;
        if ((k === 'ArrowDown' || k === 's' || k === 'S') && session.pongKeyDir === 1) session.pongKeyDir = 0;
      } else if (session.cab === 'siege') {
        if (session.keysDown) { delete session.keysDown[k]; applyHeldKeys(); }
        if (k === ' ' || k === 'Spacebar') session.sim.setManualFire(false);
      } else if (session.cab === 'knight') {
        if (session.keysDown) { delete session.keysDown[k]; applyHeldKeys(); }
        if (k === 'ArrowUp' || k === 'w' || k === 'W' || k === ' ' || k === 'Spacebar') session.sim.releaseJump();
      } else if (session.cab === 'leap') {
        if (session.keysDown) { delete session.keysDown[k]; applyHeldKeys(); }
      }
    });

    /* Hold/tap bindings for the touch bar. Pointer Events where they
       exist, touch+mouse otherwise; either way the press is claimed
       (preventDefault) so a hold never scrolls, zooms, or double-fires,
       and focus returns to the root on release so the keys stay live. */
    function bindHold(node, down, up) {
      var active = false;
      function on(e) {
        if (active) return;
        active = true;
        if (e && e.preventDefault) e.preventDefault();
        down();
      }
      function off(e) {
        if (!active) return;
        active = false;
        if (e && e.preventDefault) e.preventDefault();
        if (up) up();
        focusRoot();
      }
      if (typeof global.PointerEvent === 'function') {
        node.addEventListener('pointerdown', on);
        node.addEventListener('pointerup', off);
        node.addEventListener('pointercancel', off);
        node.addEventListener('pointerleave', off);
      } else {
        node.addEventListener('touchstart', on, { passive: false });
        node.addEventListener('touchend', off);
        node.addEventListener('touchcancel', off);
        node.addEventListener('mousedown', on);
        node.addEventListener('mouseup', off);
        node.addEventListener('mouseleave', off);
      }
    }
    function mazeDir(x, y) {
      return function () { if (session && session.cab === 'maze') session.sim.setDir(x, y); };
    }
    bindHold(padUp, mazeDir(0, -1));
    bindHold(padDown, mazeDir(0, 1));
    bindHold(padLeft, mazeDir(-1, 0));
    bindHold(padRight, mazeDir(1, 0));
    bindHold(fireBtn,
      function () { if (session && session.cab === 'siege') session.sim.setManualFire(true); },
      function () { if (session && session.cab === 'siege') session.sim.setManualFire(false); });
    autoBtn.addEventListener('click', function () {
      if (session && session.cab === 'siege') {
        session.sim.autoFire = !session.sim.autoFire;
        autoBtn.textContent = 'AUTO FIRE: ' + (session.sim.autoFire ? 'ON' : 'OFF');
      }
      focusRoot();
    });
    bindHold(runLeft,
      function () { if (session && session.cab === 'knight') session.sim.input.left = true; },
      function () { if (session && session.cab === 'knight') session.sim.input.left = false; });
    bindHold(runRight,
      function () { if (session && session.cab === 'knight') session.sim.input.right = true; },
      function () { if (session && session.cab === 'knight') session.sim.input.right = false; });
    bindHold(jumpBtn,
      function () { if (session && session.cab === 'knight') session.sim.pressJump(); },
      function () { if (session && session.cab === 'knight') session.sim.releaseJump(); });
    bindHold(dashLeft, function () { if (session && session.cab === 'dash') session.sim.move(-1); });
    bindHold(dashRight, function () { if (session && session.cab === 'dash') session.sim.move(1); });
    bindHold(dashDuck, function () { if (session && session.cab === 'dash') session.sim.duck(); });
    bindHold(dashLeap, function () { if (session && session.cab === 'dash') session.sim.jump(); });
    bindHold(leapLeft,
      function () { if (session && session.cab === 'leap') session.sim.input.left = true; },
      function () { if (session && session.cab === 'leap') session.sim.input.left = false; });
    bindHold(leapRight,
      function () { if (session && session.cab === 'leap') session.sim.input.right = true; },
      function () { if (session && session.cab === 'leap') session.sim.input.right = false; });
    canvas.addEventListener('mouseup', function () {
      if (session && session.cab === 'leap') session.sim.setTargetX(null);
    });

    /* Tilt steering for the ascent. The sensor is only ever read while
       the leap cabinet is open AND the player has armed it with the
       TILT button; iOS asks its motion permission on that tap, inside
       the user gesture, as it requires. Portrait phones steer on the
       left-right lean (gamma); nothing is read at any other time. */
    function setTilt(on) {
      tiltOn = !!on;
      tiltBtn.textContent = 'TILT: ' + (tiltOn ? 'ON' : 'OFF');
      if (session && session.cab === 'leap') {
        session.sim.tiltOn = tiltOn;
        if (!tiltOn) session.sim.setTilt(0);
      }
    }
    tiltBtn.addEventListener('click', function () {
      if (tiltOn) { setTilt(false); focusRoot(); return; }
      var DOE = global.DeviceOrientationEvent;
      if (DOE && typeof DOE.requestPermission === 'function') {
        try {
          DOE.requestPermission().then(function (res) {
            if (res === 'granted') setTilt(true);
            focusRoot();
          }, function () { focusRoot(); });
        } catch (e) { focusRoot(); }
      } else {
        setTilt(true);
        focusRoot();
      }
    });
    function onTilt(ev) {
      if (!tiltOn || !session || session.cab !== 'leap') return;
      if (ev && typeof ev.gamma === 'number') session.sim.setTilt(ev.gamma / 40);
    }
    if (typeof global.addEventListener === 'function') global.addEventListener('deviceorientation', onTilt);

    function onVisibility() {
      if (!d2Open && !ggDialog && typeof document !== 'undefined' && document.hidden) pauseGame();
    }
    if (typeof doc.addEventListener === 'function') doc.addEventListener('visibilitychange', onVisibility);
    function onBlur() { if(!astroFrame&&!d2Open&&!ggDialog)pauseGame(); }
    if (typeof global.addEventListener === 'function') global.addEventListener('blur', onBlur);

    /* ----- instance API ----- */
    var instance = {
      el: root,
      version: VERSION,
      open: function (cab) { dismissCup();if(cab==='astroknight'){openAstro();return;}closeAstro();if(cab==='dash2'||cab==='camel-dash-2'){openD2();return;} if(cab==='groovin-glute'){openGg();return;} if (Object.prototype.hasOwnProperty.call(cabBestLabels,cab)){closeD2(false);openCabinet(cab);} },
      activate:function(){readDiscovery();refreshPicker();activateD2();try { if (global.WBW_ROUTE) { if (astroDialog) global.WBW_ROUTE.place('arcade', 'astroknight'); else if (ggDialog) global.WBW_ROUTE.place('arcade', 'groovin-glute'); else if (d2Open) global.WBW_ROUTE.place('arcade', 'camel-dash-2'); else if (session && session.cab) global.WBW_ROUTE.place('arcade', session.cab); else global.WBW_ROUTE.place('arcade', null); } } catch (e) { }},
      pause: function () { dismissCup();pauseGame(); },
      resume: function () { resumeGame(); },
      pausedCabinet: function () { return !destroyed && session && session.state==='paused' ? session.cab : null; },
      getBests: function () {
        var out = {};
        BEST_KEYS.forEach(function (k) { out[k] = bests[k]; });
        return out;
      },
      destroy: function () {
        if (destroyed) return;
        dismissCup();destroyed = true;
        closeAstro();closeGg(false);
        closeD2(false);
        stopLoop();
        session = null;
        if (typeof doc.removeEventListener === 'function') doc.removeEventListener('visibilitychange', onVisibility);
        if (typeof global.removeEventListener === 'function') {
          global.removeEventListener('blur', onBlur);
          global.removeEventListener('deviceorientation', onTilt);
        }
        container.innerHTML = '';
      }
    };
    return instance;
  }

  var api = {
    version: VERSION,
    mount: mount,
    createPongSim: createPongSim,
    createSnakeSim: createSnakeSim,
    createMazeSim: createMazeSim,
    createSiegeSim: createSiegeSim,
    createKnightSim: createKnightSim,
    createDashSim: createDashSim,
    createLeapSim: createLeapSim,
    createFlyerSim: createFlyerSim,
    _loadBests: loadBests,
    _saveBests: saveBests,
    _normaliseStore: normaliseStore,
    DEFAULT_STORAGE_KEY: DEFAULT_STORAGE_KEY
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WBW_ARCADE = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
