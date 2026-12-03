/*
 * arcade.js — WAR BETWEEN WORLDS · THE ARCADE (standalone module)
 *
 * A cabinet of waiting-room mini-games for the board rail's ARCADE tab
 * (FLOW.md, "The board rail & the ARCADE tab", Tom 2026-11-29): PONG,
 * SNAKE, MUSTY'S MAZE, VOID SIEGE and KNIGHT ERRANT, skinned in the
 * ART-BIBLE material language (aged bronze, parchment, ink-navy,
 * Cinzel/Alegreya via the host page's CSS variables). The three 2026-11-30
 * cabinets (Tom's ruling) are original games in classic shapes — a maze
 * chaser, a formation shooter, a knight's side-scroller — drawn entirely
 * in code, no image assets.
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

  var VERSION = '1.1.0';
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

  var BEST_KEYS = ['pong', 'snake', 'maze', 'siege', 'knight'];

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
  function paintPong(ctx, s) {
    var w = s.w, h = s.h, d = s.dims;
    ctx.fillStyle = '#0d1122';
    ctx.fillRect(0, 0, w, h);
    // centre line — a surveyor's dashed bronze rule
    ctx.strokeStyle = 'rgba(138,109,47,0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 10]);
    ctx.beginPath(); ctx.moveTo(w / 2, 6); ctx.lineTo(w / 2, h - 6); ctx.stroke();
    ctx.setLineDash([]);
    // conceded pips (top), score pips (bottom) — little bronze studs
    var i;
    ctx.fillStyle = '#5d4a1e';
    for (i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(w / 2 - 44 + i * 22, 14, 4, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = '#e5484d';
    for (i = 0; i < s.conceded; i++) { ctx.beginPath(); ctx.arc(w / 2 - 44 + i * 22, 14, 4, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = '#5d4a1e';
    for (i = 0; i < 10; i++) { ctx.beginPath(); ctx.arc(w / 2 - 99 + i * 22, h - 14, 4, 0, 6.2832); ctx.fill(); }
    ctx.fillStyle = '#f0c75e';
    for (i = 0; i < s.score; i++) { ctx.beginPath(); ctx.arc(w / 2 - 99 + i * 22, h - 14, 4, 0, 6.2832); ctx.fill(); }
    // paddles
    ctx.fillStyle = '#d4af37';
    ctx.fillRect(d.playerX, s.playerY, d.paddleW, d.paddleH);
    ctx.fillStyle = '#efe6cc';
    ctx.fillRect(d.playerX, s.playerY, 3, d.paddleH);
    ctx.fillStyle = '#8a6d2f';
    ctx.fillRect(d.aiX, s.aiY, d.paddleW, d.paddleH);
    ctx.fillStyle = '#5d4a1e';
    ctx.fillRect(d.aiX + d.paddleW - 3, s.aiY, 3, d.paddleH);
    // ball — a parchment shot
    ctx.fillStyle = '#efe6cc';
    ctx.beginPath(); ctx.arc(s.ball.x, s.ball.y, d.ballR, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(s.ball.x, s.ball.y, d.ballR, 0, 6.2832); ctx.stroke();
  }

  function paintSnake(ctx, s, cell) {
    var w = s.cols * cell, h = s.rows * cell;
    ctx.fillStyle = '#0d1122';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(138,109,47,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var gx = 1; gx < s.cols; gx++) { ctx.moveTo(gx * cell + 0.5, 0); ctx.lineTo(gx * cell + 0.5, h); }
    for (var gy = 1; gy < s.rows; gy++) { ctx.moveTo(0, gy * cell + 0.5); ctx.lineTo(w, gy * cell + 0.5); }
    ctx.stroke();
    if (s.food) {
      ctx.fillStyle = '#f0c75e';
      ctx.beginPath();
      ctx.arc(s.food.x * cell + cell / 2, s.food.y * cell + cell / 2, cell * 0.32, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(s.food.x * cell + cell / 2, s.food.y * cell + cell / 2, cell * 0.32, 0, 6.2832);
      ctx.stroke();
    }
    for (var i = s.snake.length - 1; i >= 0; i--) {
      var seg = s.snake[i];
      ctx.fillStyle = i === 0 ? '#d4af37' : (i % 2 ? '#8a6d2f' : '#a3823f');
      ctx.fillRect(seg.x * cell + 1.5, seg.y * cell + 1.5, cell - 3, cell - 3);
    }
  }

  function paintMaze(ctx, s) {
    var T = s.tile, w = s.cols * T, h = s.rows * T;
    ctx.fillStyle = '#0d1122';
    ctx.fillRect(0, 0, w, h);
    var x, y;
    for (y = 0; y < s.rows; y++) for (x = 0; x < s.cols; x++) {
      if (s.map[y][x] !== '#') continue;
      ctx.fillStyle = '#1a2140';
      ctx.fillRect(x * T + 1, y * T + 1, T - 2, T - 2);
      ctx.strokeStyle = 'rgba(138,109,47,0.6)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x * T + 1.5, y * T + 1.5, T - 3, T - 3);
    }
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
      ctx.fillStyle = '#5f7038';
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.arc(p.x, p.y, 10.5, base + mouth, base + 6.2832 - mouth);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6d2f'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, 10.5, 0, 6.2832); ctx.stroke();
      ctx.fillStyle = '#f0c75e'; // the one gold tooth
      ctx.fillRect(p.x + Math.cos(base) * 6 - 1, p.y + Math.sin(base) * 6 - 1, 2.4, 2.4);
    }
  }

  function paintSiege(ctx, s) {
    ctx.fillStyle = '#070912';
    ctx.fillRect(0, 0, s.w, s.h);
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
    var ROW_COLORS = ['#F22626', '#8E24AA', '#00E0E0', '#4FE33A'];
    for (i = 0; i < s.enemies.length; i++) {
      e = s.enemies[i];
      if (e.state === 'enter' && e.t < 0) continue;
      ctx.fillStyle = ROW_COLORS[e.row % ROW_COLORS.length];
      ctx.beginPath(); ctx.arc(e.x, e.y, 11, 0, 6.2832); ctx.fill();
      ctx.beginPath(); // horns
      ctx.moveTo(e.x - 12, e.y - 6); ctx.lineTo(e.x - 5, e.y - 2); ctx.lineTo(e.x - 12, e.y + 3);
      ctx.moveTo(e.x + 12, e.y - 6); ctx.lineTo(e.x + 5, e.y - 2); ctx.lineTo(e.x + 12, e.y + 3);
      ctx.fill();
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
   *                 'maze' | 'siege' | 'knight')
   *   pause()       halt the running game (host calls this when the
   *                 drawer closes — the war's YOUR TURN overlay must be
   *                 able to sit above the arcade, never inside it)
   *   resume()      unpause a paused game
   *   getBests()    { pong, snake, maze, siege, knight } bests (a copy)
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
    [['pong', 'PONG', 'First to miss five times loses.'],
     ['snake', 'SNAKE', 'Eat to grow. Hitting a wall or your own tail ends the run.'],
     ['maze', "MUSTY'S MAZE", 'Eat the gold. Dodge the hunters. Mind the lantern.'],
     ['siege', 'VOID SIEGE', 'Formations dive out of the black. Hold the lower sky.'],
     ['knight', 'KNIGHT ERRANT', 'Three fields, one gate. Stomp, leap, gather gold.']
    ].forEach(function (def) {
      var btn = el(doc, 'button', 'wbwa-cab');
      btn.setAttribute('type', 'button');
      var left = el(doc, 'span');
      left.appendChild(el(doc, 'span', 'wbwa-cab-name', def[1]));
      left.appendChild(el(doc, 'span', 'wbwa-cab-desc', def[2]));
      btn.appendChild(left);
      var best = el(doc, 'span', 'wbwa-cab-best', '');
      btn.appendChild(best);
      btn.addEventListener('click', function () { openCabinet(def[0]); });
      cabButtons[def[0]] = btn;
      cabBestLabels[def[0]] = best;
      cabList.appendChild(btn);
    });
    picker.appendChild(cabList);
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
    function tbtn(cls, label) {
      var b = el(doc, 'button', 'wbwa-tbtn ' + cls, label);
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

    function refreshPicker() {
      BEST_KEYS.forEach(function (k) {
        if (cabBestLabels[k]) cabBestLabels[k].textContent = 'BEST ' + bests[k];
      });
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
      }
    }

    function draw() {
      if (!ctx || !session) return;
      if (typeof ctx.setTransform === 'function') ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      if (session.cab === 'pong') paintPong(ctx, session.sim);
      else if (session.cab === 'snake') paintSnake(ctx, session.sim, SNAKE_CELL);
      else if (session.cab === 'maze') paintMaze(ctx, session.sim);
      else if (session.cab === 'siege') paintSiege(ctx, session.sim);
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
      } else {
        showOverlay(session.sim.won ? 'THE GATE IS YOURS' : 'THE KNIGHT FALLS',
          (session.sim.won ? 'Three fields crossed. ' : 'The fields keep their gold. ') +
          'You scored ' + score + '.' + (isBest ? ' A new personal best.' : ' Best: ' + bests.knight + '.'),
          'PLAY AGAIN');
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
      if (session.state === 'over') session.sim.reset();
      session.state = 'playing';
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
      }
    };

    function makeSim(cab) {
      if (cab === 'pong') return createPongSim(LOGICAL_W, LOGICAL_H);
      if (cab === 'snake') return createSnakeSim(SNAKE_COLS, SNAKE_ROWS);
      if (cab === 'maze') return createMazeSim();
      if (cab === 'siege') return createSiegeSim();
      return createKnightSim();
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
      touchbar.hidden = !(cab === 'maze' || cab === 'siege' || cab === 'knight');
      padGroup.hidden = cab !== 'maze';
      siegeGroup.hidden = cab !== 'siege';
      knightGroup.hidden = cab !== 'knight';
      if (cab === 'siege') autoBtn.textContent = 'AUTO FIRE: ' + (session.sim.autoFire ? 'ON' : 'OFF');
      updateHud();
      draw();
      showOverlay(info.title, info.body, 'PLAY');
      focusRoot();
    }

    function backToCabinets() {
      stopLoop();
      session = null;
      stage.hidden = true;
      picker.hidden = false;
      refreshPicker();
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
      if (session && session.cab === 'siege' && session.state === 'playing') {
        var p = canvasPosXY(ev.clientX, ev.clientY);
        session.sim.setTarget(p.x, p.y);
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
      if (session.cab === 'snake' && session.touchStart) {
        var dx = t.clientX - session.touchStart.x;
        var dy = t.clientY - session.touchStart.y;
        session.touchStart = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        if (Math.abs(dx) > Math.abs(dy)) session.sim.setDir(dx > 0 ? 1 : -1, 0);
        else session.sim.setDir(0, dy > 0 ? 1 : -1);
        if (ev.preventDefault) ev.preventDefault();
      } else if (session.cab === 'maze') {
        session.mazeAnchor = null;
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
      }
      // Space pauses in the cabinets where it is not an action key.
      if ((k === ' ' || k === 'Spacebar') &&
          (session.cab === 'pong' || session.cab === 'snake' || session.cab === 'maze')) {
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

    function onVisibility() {
      if (typeof document !== 'undefined' && document.hidden) pauseGame();
    }
    if (typeof doc.addEventListener === 'function') doc.addEventListener('visibilitychange', onVisibility);
    function onBlur() { pauseGame(); }
    if (typeof global.addEventListener === 'function') global.addEventListener('blur', onBlur);

    /* ----- instance API ----- */
    var instance = {
      el: root,
      version: VERSION,
      open: function (cab) { if (BEST_KEYS.indexOf(cab) >= 0) openCabinet(cab); },
      pause: function () { pauseGame(); },
      resume: function () { resumeGame(); },
      getBests: function () {
        var out = {};
        BEST_KEYS.forEach(function (k) { out[k] = bests[k]; });
        return out;
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        stopLoop();
        session = null;
        if (typeof doc.removeEventListener === 'function') doc.removeEventListener('visibilitychange', onVisibility);
        if (typeof global.removeEventListener === 'function') global.removeEventListener('blur', onBlur);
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
    _loadBests: loadBests,
    _saveBests: saveBests,
    _normaliseStore: normaliseStore,
    DEFAULT_STORAGE_KEY: DEFAULT_STORAGE_KEY
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WBW_ARCADE = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
