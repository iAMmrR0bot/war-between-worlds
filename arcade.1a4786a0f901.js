/*
 * arcade.js — WAR BETWEEN WORLDS · THE ARCADE (standalone module)
 *
 * A cabinet of waiting-room mini-games for the board rail's ARCADE tab
 * (FLOW.md, "The board rail & the ARCADE tab", Tom 2026-11-29): PONG,
 * SNAKE, MUSTY'S MAZE, STARFALL PATROL, KNIGHT ERRANT, CAMEL DASH,
 * CHEEK BOUNCE and FLIGHT, skinned in the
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

  var BEST_KEYS = ['delivery','pong', 'snake', 'maze', 'siege', 'knight', 'dash', 'leap', 'flyer'];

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

  // Rows are authored at the same 15 × 20 scale as the original vault.
  // H = hunter, P = Musty, o = lantern, @ = paired arch, $ = treasure.
  const vaults=[
    {name:'Moss Hall',map:[
      '###############',
      '#o.....#.....o#',
      '#.####.#.####.#',
      '#.####.#.####.#',
      '#.............#',
      '###.#######.###',
      '###.#.....#.###',
      '#.....###.....#',
      '#.###.HHH.###.#',
      '#.###.###.###.#',
      '#......$......#',
      '###.#######.###',
      '###.#.....#.###',
      '#.....###.....#',
      '#.###.###.###.#',
      '#.###.###.###.#',
      '#......P......#',
      '#.####.#.####.#',
      '#o.....#.....o#',
      '###############'
    ]},
    {name:'Moon Wells',map:[
      '###############',
      '#o...........o#',
      '#.###.###.###.#',
      '#...#..$..#...#',
      '###.#.###.#.###',
      '#...#.....#...#',
      '#.#####.#####.#',
      '#.....#.#.....#',
      '###.#.HHH.#.###',
      '#...###H###...#',
      '#.#.........#.#',
      '#.#.###.###.#.#',
      '#@..#.....#..@#',
      '###.#.###.#.###',
      '#.....###.....#',
      '#.###.###.###.#',
      '#...#..P..#...#',
      '#.#.###.###.#.#',
      '#o...........o#',
      '###############'
    ]},
    {name:'Ember Forge',map:[
      '###############',
      '#o...#...#...o#',
      '#.##.#.#.#.##.#',
      '#.#....#....#.#',
      '#.#.#######.#.#',
      '#...#..$..#...#',
      '###.#.###.#.###',
      '#@....HHH.....#',
      '###.###H###.#.#',
      '#.....#.#...#.#',
      '#.###.....###.#',
      '#...###.###...#',
      '#.#.........#.#',
      '#...###.###.#.#',
      '###.#.....#..@#',
      '#...#.###.#.###',
      '#.#....P......#',
      '#.#####.#####.#',
      '#o...........o#',
      '###############'
    ]},
    {name:'Royal Mint',map:MAZE_MAP.map((row,y)=>({7:'#@..#.....#..@#',10:'#.#...#$....#.#',12:'#.#.........#.#',15:'###.#.#.#.#.#.#',17:'#.###.#.P.###.#'})[y]||row)}
  ]
  function createMazeSim(rng) {
    rng = rng || Math.random;
    var COLS = MAZE_MAP[0].length, ROWS = MAZE_MAP.length;
    let spawns,playerStart,fruitTile
    function chooseVault(){
      const season=typeof window!=='undefined'&&window.__WBW_XMAS
      s.festive=!!(season?.season&&season.day>='2026-12-20'&&season.day<='2027-01-01')
      s.vault=(s.level-1)%vaults.length
      const room=vaults[s.vault]
      s.map=room.map;s.room=room.name;s.arches=[];spawns=[]
      s.map.forEach((row,y)=>{
        for(let x=0;x<row.length;x++){
          const tile={x,y}
          if(row[x]==='H')spawns.push(tile)
          if(row[x]==='P')playerStart=tile
          if(row[x]==='$')fruitTile=tile
          if(row[x]==='@')s.arches.push(tile)
        }
      })
      s.effects=[];s.notice=null
      s.wait=.78
    }
    function sound(name,n=0){if(s.audio)s.audio(name,n)}
    function flash(p,color,text=''){
      if(s.effects.length>=14)s.effects.shift()
      s.effects.push({x:p.x,y:p.y,color,text,at:s.time})
    }
    function notice(text){s.notice={text,until:s.time+1.2}}
    function walkable(tx, ty) {
      if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return false;
      return s.map[ty][tx] !== '#';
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
      chooseVault()
      s.dots = []; s.dotsLeft = 0; s.dotsEaten = 0; s.fruitSpawned = false; s.fruit = null;
      s.map.forEach(function (row, y) {
        var line = [];
        for (var x = 0; x < row.length; x++) {
          var v = row[x] === '.' ? 1 : (row[x] === 'o' ? 2 : 0);
          line.push(v);
          if (v) s.dotsLeft++;
        }
        s.dots.push(line);
      });
      s.threshold=Math.ceil(s.dotsLeft*.40)
    }

    function makeEnt(tilePos, dir) {
      var c = centre(tilePos.x, tilePos.y);
      return { x: c.x, y: c.y, dir: { x: dir.x, y: dir.y }, want: { x: dir.x, y: dir.y } };
    }

    function resetPositions() {
      s.player = makeEnt(playerStart, { x: -1, y: 0 });
      s.ghosts = MAZE_GHOSTS.slice(0,spawns.length).map(function (def, i) {
        var g = makeEnt(spawns[i % spawns.length], { x: 0, y: -1 });
        g.name = def.name; g.color = def.color; g.brain = def.brain;
        if(!walkable(spawns[i].x,spawns[i].y-1))g.dir={x:0,y:0}
        g.held = i * 2; g.wp = i % MAZE_WAYPOINTS.length;
        return g;
      });
      s.frightT = 0; s.chain = 0; s.guard=1.1;s.shield=false
      if(!s.fruit)s.fruitT=0
    }

    /* Decide an entity's direction at a tile centre. For the player this
       applies the queued want; for a hunter it runs its brain. */
    function decidePlayer(p) {
      var t = tileAt(p.x, p.y);
      if(s.map[t.y][t.x]==='@'&&(p.dir.x||p.dir.y)){
        const dest=s.arches.find(a=>a.x!==t.x||a.y!==t.y)
        flash(p,'#93f8ff')
        Object.assign(p,centre(dest.x,dest.y))
        p.dir={x:dest.x===1?1:-1,y:0};p.want={...p.dir}
        flash(p,'#a4faff');sound('arch');s.guard=Math.max(s.guard,.7)
        return
      }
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
        if (dist > remaining + 1e-7) { e.x += e.dir.x * remaining; e.y += e.dir.y * remaining; remaining = 0; }
        else { e.x += e.dir.x * dist; e.y += e.dir.y * dist; remaining -= dist; decide(e); }
      }
    }

    s.setDir = function (x, y) {
      if (!s.player) return;
      if(Math.abs(x)+Math.abs(y)!==1)return
      const p=s.player
      p.want.x=x;p.want.y=y
      // Accept a perpendicular turn just after a junction. Limit the catch to
      // five pixels along the incoming corridor so it cannot cut through a wall.
      const t=tileAt(p.x,p.y),mid=centre(t.x,t.y)
      const late=(p.x-mid.x)*p.dir.x+(p.y-mid.y)*p.dir.y
      if(late===0&&!walkable(t.x+x,t.y+y))return
      if(p.dir.x*x+p.dir.y*y===0&&late>=0&&late<=5&&walkable(t.x+x,t.y+y)){
        Object.assign(p,mid);p.dir={x,y};return
      }
      // Reversing is instant, as it should be — no waiting for a centre.
      if ((x === -s.player.dir.x && y === -s.player.dir.y) && (x || y)) { s.player.dir.x = x; s.player.dir.y = y; }
    };

    function die() {
      sound('caught');s.lives--
      if(s.lives<=0){s.over=true;return}
      resetPositions();s.wait=.72;s.effects=[];s.notice=null
    }

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      s.time += dt;
      if(s.wait>0){s.wait-=dt;return s}
      s.guard=Math.max(0,s.guard-dt)
      while(s.effects.length&&s.time-s.effects[0].at>.5)s.effects.shift()
      var lvl = s.level - 1;
      var pSpeed = Math.min(126, 102 + lvl * 4);
      var gSpeed = Math.min(113, 81 + lvl * 5);
      advance(s.player, dt, pSpeed, decidePlayer);
      // Eat what the Merchant stands on.
      var pt = tileAt(s.player.x, s.player.y);
      if (pt.x >= 0 && pt.y >= 0 && pt.x < COLS && pt.y < ROWS) {
        var cell = s.dots[pt.y][pt.x];
        if (cell) {
          s.dots[pt.y][pt.x] = 0; s.dotsLeft--; s.dotsEaten++;
          if(cell===2){
            s.score+=50;s.frightT=Math.max(3.6,6.5-lvl*.4);s.chain=0
            flash(centre(pt.x,pt.y),'#73ffe8','+50');sound('lantern')
          }else {
            s.score+=10;sound('gold',s.dotsEaten)
            flash(centre(pt.x,pt.y),'#ffd982')
          }
          if(s.dotsEaten>=s.threshold&&!s.fruitSpawned){
            s.fruitSpawned=true;s.fruit=fruitTile;s.fruitT=13
            notice(s.festive?'Gift ready':'Chest open');sound('open')
          }
          if(!s.dotsLeft){
            s.level++;buildDots();resetPositions()
            sound('clear');s.wait=1.12
            return s
          }
        }
        if(s.fruit&&pt.x===s.fruit.x&&pt.y===s.fruit.y){
          s.score+=250;s.fruit=null;s.fruitT=0;s.shield=true
          flash(s.player,'#ffe375','+250');sound('shield');notice('Shield ready')
        }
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
            const points=200*Math.pow(2,Math.min(3,s.chain))
            s.score+=points;flash(g,'#9effec','+'+points);sound('tag',s.chain++);
            var home = centre(spawns[i % spawns.length].x, spawns[i % spawns.length].y);
            g.x = home.x; g.y = home.y; g.held = 1.6; g.dir = { x: 0, y: 0 };
          }else if(s.guard<=0){
            if(!s.shield){die();return s}
            s.shield=false;s.guard=2;flash(s.player,'#ffdb85','Block')
            g.dir=g.x%24===12&&g.y%24===12?{x:0,y:0}:{x:-g.dir.x,y:-g.dir.y};sound('block')
          }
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
   * STARFALL PATROL — pure simulation (no DOM). A vertical formation shooter
   * in Outer Reaches colours: the enemy enters in curves, settles into a
   * swaying formation, and takes turns diving at your ship. The cannon
   * fires on its own by default (autoFire) — steering is the game; a
   * manual trigger is there for those who want it. rng injectable.
   * ------------------------------------------------------------------ */
  const NOVA_COST=34
  const patrolDurations=[5,0,5,4]
  function patrolMultiplier(s){
    const cap=s.wave===1?1:s.wave<4?2:s.wave<6?3:s.wave<9?4:5
    return Math.min(cap,1+Math.floor(s.chain/5))
  }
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
      s.enemies = []; s.ebullets = []; s.waveT = 0; s.diveCd = s.wave===1?6:s.wave===2?4:2.8;
      s.waveKills=0;s.waveDrops=0;s.nextShot=0
      s.cannon=1+Math.min(3,Math.floor((s.wave-1)/3))
      const rows=s.wave===1?2:s.wave<=3?3:4
      s.formation=['Ranks','Arrow','Escort','Tide','Orbit','Escort'][(s.wave-1)%6]
      var idx = 0;
      for (var row = 0; row < rows; row++) for (var col = 0; col < 5; col++) {
        var fromLeft = idx % 2 === 0;
        s.enemies.push({
          flagship:s.wave%3===0&&row===0&&col===2,hp:s.wave%3===0&&row===0&&col===2?6+Math.floor(s.wave/3):1,col: col, row: row, state: 'enter', t: -idx * 0.13, dur: 1.5,
          x: fromLeft ? -30 : W + 30, y: 30, sx: fromLeft ? -30 : W + 30,
          fireCd: 2 + rng() * 3.5, diveT: 0, shotDone: false
        });
        idx++;
      }
    }
    function formPos(e) {
      const t=s.waveT,side=e.col-2,r=e.row
      const drift=Math.sin(t*.6)*16,descend=Math.min(48,t*1.5)
      switch(s.formation){
        case 'Arrow':
          return {x:180+side*(57+4*Math.sin(t*.7))+drift,y:63+r*32+(2-Math.abs(side))*17+descend}
        case 'Escort':
          return {x:180+side*(51+r*4+6*Math.sin(.8*t))+drift,
            y:58+Math.abs(side)*14+r*33+(r?10:0)+descend*.75}
        case 'Tide':
          return {x:slotX(e.col)+drift,y:86+r*33+20*Math.sin(t*1.2+side*1.26)+descend*.8}
        case 'Orbit':{
          const outer=r<2
          const angle=((r%2)*5+e.col)*Math.PI/5+(outer?.24:-.36)*t
          return {x:180+drift*.55+(outer?144:80)*Math.cos(angle),
            y:138+descend*.6+(outer?84:50)*Math.sin(angle)}
        }
        default:return {x:slotX(e.col)+drift,y:slotY(r)+Math.min(54,t*1.5)}
      }
    }
    function bez(p0, p1, p2, t) {
      var u = 1 - t;
      return u * u * p0 + 2 * u * t * p1 + t * t * p2;
    }

    function burst(p,color,size=22,label=''){
      if(s.fx.length>=36)s.fx.shift()
      s.fx.push({x:p.x,y:p.y,color,size,label,age:0})
    }
    function alertPilot(text,color='#ffe5a2'){
      s.banner={text,color,t:1.32}
    }
    function cue(name,n){if(s.audio)s.audio(name,n)}
    function destroy(e,index,blast=false){
      s.enemies.splice(index,1)
      s.kills++
      if(!blast){
        s.chain++;s.chainTime=2.25;s.waveKills++
        s.longest=Math.max(s.chain,s.longest)
      }
      const mult=blast?1:patrolMultiplier(s)
      const award=(e.flagship?550:e.state==='dive'?100:e.row===0?80:50)*mult
      s.score+=award
      burst(e,e.flagship?'#ffd366':['#ff905b','#e5a2ff','#7afffc','#e5ff83'][e.row],e.flagship?56:blast?15:22,blast?'':'+'+award)
      // Nova clears danger, but cannot fund another Nova, trigger drops or build a streak.
      if(blast)return
      cue('kill',s.chain)
      const last=s.charge
      const energy=e.flagship?3:s.wave>=3&&e.state==='dive'?2:1
      s.charge=Math.min(NOVA_COST,last+energy)
      if(s.charge===NOVA_COST&&last<NOVA_COST){alertPilot('Nova ready','#80fbff');cue('ready')}
      // Teach one relic at a time. Later patrols may carry a second, spaced-out supply.
      const w=s.wave
      if(w===1||s.waveDrops>=(w<7?1:2)||s.waveKills<(s.waveDrops?14:6))return
      if(s.time<s.nextSupply||s.drops.length||s.prism||s.plasma||s.warp)return
      const kind=w<=6?[null,null,1,0,s.shield?0:1,2,3][w]:[0,1,2,3][s.dropIndex++%4]
      const reward=kind===1&&s.shield?0:kind
      s.drops.push({kind:reward,x:clamp(e.x,18,W-18),y:Math.min(e.y,295)})
      s.waveDrops++;s.nextSupply=s.time+7
    }
    s.nova=function(){
      if(s.over||s.charge<NOVA_COST)return false
      s.charge=0;s.ebullets.length=0;s.blast=.58
      s.ship.invuln=Math.max(s.ship.invuln,.7)
      let count=0
      for(let i=s.enemies.length-1;i>=0;i--){
        const e=s.enemies[i]
        if(e.x<0||e.x>W||e.y<0||e.y>H)continue
        if((e.hp-=4)<=0){destroy(e,i,true);count++}
      }
      cue('nova');alertPilot(count?'Supernova  ·  '+count+' down':'Supernova','#91ffff')
      return true
    }
    function advance(dt){
      s.chainTime=Math.max(0,s.chainTime-dt)
      if(!s.chainTime)s.chain=0
      for(const k of ['blast','prism','plasma','warp'])s[k]=Math.max(0,s[k]-dt)
      if(s.banner)s.banner.t-=dt
      for(let i=s.fx.length-1;i>=0;i--)if((s.fx[i].age+=dt)>.62)s.fx.splice(i,1)
      for(let i=s.drops.length-1;i>=0;i--){
        const p=s.drops[i]
        p.y+=dt*108
        if(p.y>H+16){s.drops.splice(i,1);continue}
        if(Math.hypot(p.x-s.ship.x,p.y-s.ship.y)<29){
          s.drops.splice(i,1)
          if(p.kind===1)s.shield=true
          else s[['prism','','plasma','warp'][p.kind]]=patrolDurations[p.kind]
          const col=lootColors[p.kind]
          alertPilot(lootNames[p.kind],col);cue('loot',p.kind);burst(p,col,36)
        }
      }
    }
    function hitShip(){
      burst(s.ship,s.shield?'#66ffff':'#ff7544',45)
      if(s.shield){s.shield=false;s.ship.invuln=1.25;alertPilot('Shield broken');cue('loot',3);return}
      s.chainTime=0;s.chain=0;cue('hit')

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
      advance(dt)
      const slow=s.warp>0?dt*.46:dt
      s.time += dt; s.waveT += slow;
      var j, e, b;
      for (j = 0; j < s.stars.length; j++) { var st = s.stars[j]; st.y += st.v * dt; if (st.y > H) { st.y = 0; st.x = rng() * W; } }
      // Ship: keys add velocity; a pointer target overrides with a fast ease.
      var sh = s.ship;
      const bank=clamp(s.target?(s.target.x-sh.x)/65:s.keyX,-1,1)
      s.roll+=(bank*.23-s.roll)*(1-Math.exp(-11*dt))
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
        for(const vx of s.prism>0?[-130,0,130]:[0])s.bullets.push({ x:sh.x,y:sh.y-14,vx,beam:s.plasma>0 })
        s.fireCd = s.plasma>0?.15:[0,.28,.245,.21,.18][s.cannon];cue('shot')
      }
      for (j = s.bullets.length - 1; j >= 0; j--) { b = s.bullets[j]; b.x+=b.vx*dt;b.y -= 540 * dt; if (b.y < -12) s.bullets.splice(j, 1); }
      for (j = s.ebullets.length - 1; j >= 0; j--) {
        b = s.ebullets[j]; b.x += b.vx * slow; b.y += b.vy * slow;
        if (b.y > H + 12 || b.y < -12 || b.x < -12 || b.x > W + 12) s.ebullets.splice(j, 1);
      }
      // Enemies.
      s.diveCd -= slow;
      if (s.diveCd <= 0) {
        var formed = s.enemies.filter(function (en) { return en.state === 'form'; });
        if (formed.length) {
          e = formed[Math.floor(rng() * formed.length)];
          e.state='warn';e.warnT=.5;e.diveT=0;e.shotDone=false
          e.p0 = { x: e.x, y: e.y };
          e.p1 = { x: sh.x, y: e.y + 175 };
          e.p2 = { x: sh.x + (sh.x - e.x) * 0.4, y: H + 34 };
        }
        s.diveCd = Math.max(1.2, 4.2 - s.wave * .35) * (0.7 + rng() * 0.6);
      }
      for (j = s.enemies.length - 1; j >= 0; j--) {
        e = s.enemies[j];
        if (e.state === 'enter') {
          e.t += slow;
          if (e.t < 0) continue;
          var tt = Math.min(1, e.t / e.dur);
          var fp = formPos(e);
          e.x = bez(e.sx, (e.sx + fp.x) / 2, fp.x, tt);
          e.y = bez(30, 196, fp.y, tt);
          if (tt >= 1) e.state = 'form';
          continue;
        }
        if (e.state === 'form') { var fp2 = formPos(e); e.x = fp2.x; e.y = fp2.y; }
        else if(e.state==='warn'){
          e.warnT-=slow
          if(e.warnT<=0)e.state='dive'
        }
        else if (e.state === 'dive') {
          e.diveT += slow / 2.4;
          if (!e.shotDone && e.diveT >= 0.4) { e.shotDone = true; enemyShoot(e); }
          if (e.diveT >= 1) { e.state = 'return'; e.t = 0; e.x = e.p2.x; e.y = -22; }
          else { e.x = bez(e.p0.x, e.p1.x, e.p2.x, e.diveT); e.y = bez(e.p0.y, e.p1.y, e.p2.y, e.diveT); }
        } else if (e.state === 'return') {
          e.t += slow / 0.9;
          var fp3 = formPos(e);
          var rt = Math.min(1, e.t);
          e.x += (fp3.x - e.x) * Math.min(1, rt * 1.6);
          e.y += (fp3.y - e.y) * Math.min(1, rt * 1.6);
          if (e.t >= 1) { e.state = 'form'; }
        }
        // Enemy fire (formed and diving only).
        if (e.state === 'form' || e.state === 'dive') {
          e.fireCd -= slow;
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
        if(s.ebullets.length>=Math.min(12,1+s.wave)||s.waveT<s.nextShot)return
        s.nextShot=s.waveT+Math.max(.09,.64-.1*s.wave)
        var ddx = sh.x - en.x, ddy = sh.y - en.y;
        var len = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
        var spd = Math.min(270,130 + s.wave * 12);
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
          if (bdx*bdx+bdy*bdy < (e.flagship?625:b.beam?400:225)&&(!b.beam||b.last!==e)){
            if(b.beam)b.last=e
            if((e.hp-=b.beam?2:1)<=0)destroy(e,k)
            else burst(e,'#ff906a',11)
            hit=!b.beam;break;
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
      if (!s.enemies.length && !s.over) { const before=s.cannon;s.wave++;spawnWave()
        alertPilot(s.cannon>before?'Cannon Mk '+['','I','II','III','IV'][s.cannon]:s.wave%3===0?'Flagship inbound':'Wave '+s.wave)
        cue('wave') }
      return s;
    };

    s.reset = function () {
      s.score = 0; s.lives = 3; s.wave = 1; s.over = false; s.won = false; s.time = 0;
      s.ship.x = W / 2; s.ship.y = 424; s.ship.invuln = 0;
      s.target = null; s.keyX = 0; s.keyY = 0; s.manualFire = false;
      s.bullets = []; s.fireCd = 0;
      Object.assign(s,{fx:[],drops:[],blast:0,chain:0,chainTime:0,longest:0,charge:0,kills:0,shield:false,prism:0,plasma:0,warp:0,dropIndex:0,nextSupply:0,banner:null,roll:0})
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
   * CHEEK BOUNCE — pure simulation (no DOM). A vertical jumper in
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

  // The sideways component of gravity stays continuous even when gamma
  // wraps at the vertical. Project it onto the current screen's right edge.
  function createLean(){
    const rad=Math.PI/180
    let axis,neutral,started,previous,filtered
    function reset(){axis=neutral=null;filtered=0}
    function sample(ev,angle,now){
      const orientation=((angle%360)+360)%360
      const side=orientation===90||orientation===270
      if(!Number.isFinite(side?ev.beta:ev.gamma)){reset();return 0}
      const pitch=(Number.isFinite(ev.beta)?ev.beta:0)*rad
      const gravity=side?Math.sin(pitch):Math.cos(pitch)*Math.sin(ev.gamma*rad)
      const lean=(orientation===180||orientation===270?-1:1)*Math.asin(clamp(gravity,-1,1))/rad
      if(axis!==orientation||neutral==null){
        axis=orientation;neutral=lean;previous=started=now;filtered=0
        return 0
      }
      const dt=Math.max(1,now-previous)
      previous=now
      // Settle briefly after the Play tap. Never learn a sustained turn as neutral.
      if(now-started<85){
        neutral+=(lean-neutral)*(1-Math.exp(-dt/31))
        return 0
      }
      const raw=lean-neutral
      const reversing=filtered*raw<0||Math.abs(raw)<Math.abs(filtered)
      filtered+=(raw-filtered)*(1-Math.exp(-dt/(reversing?10:21)))
      if(Math.abs(raw)<1.25){filtered=0;return 0}
      const u=clamp((Math.abs(filtered)-1.25)/12.75,0,1)
      return Math.sign(filtered)*u*(.62+.38*u)
    }
    reset()
    return {reset,sample}
  }

  function createLeapSim(rng) {
    rng = rng || Math.random;
    var W = 360, H = 480;
    var GRAV = 870, BOUNCE_VY = 540, SPRING_VY = 800, MAX_FALL = 398;
    var PLAT_W = 86, PLAT_H = 12, GROUND_Y = 452;
    var s = {
      w: W, h: H,
      score: 0, gold: 0, height: 0, over: false, won: false, time: 0,
      camY: 0, topY: 0,
      input: { left: false, right: false },
      targetX: null, tilt: 0, tiltOn: false,
      player: null, platforms: [], coins: [],
      dims: { platW: PLAT_W, platH: PLAT_H, groundY: GROUND_Y, zonePx: LEAP_ZONE_PX }
    };

    function trace(kind,x,y,color,n){
      s.traces.push({kind,x,y,color,time:s.time})
      if(s.audio)s.audio(kind,n||0)
    }
    function announce(text){s.message={text,until:s.time+1.13}}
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
        var breakP = alt < 780 ? 0 : Math.min(0.15, 0.06 + alt / 40000);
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
        var gap = 68 + Math.min(25, alt / 330) + rng() * 12;
        s._nextY -= gap;
        // Always leave a safe route within one ordinary jump of the previous safe ledge.
        const prev=s.platforms.at(-1),safe=prev.kind==='break'?s.platforms.at(-2):prev
        const pick=makePlatform(s._nextY,prev.kind==='break'?'std':null)
        if(pick.kind==='break'&&alt>2300&&rng()<.4)pick.kind='std'
        const travel=prev.kind==='break'?61:117,anchor=safe.baseX
        if(pick.kind==='break')pick.y=s._nextY+=19
        if(prev.kind==='break')pick.y=s._nextY=Math.max(s._nextY,safe.y-132)
        const pos=clamp(pick.x,anchor-travel,anchor+travel)
        const coin=s.coins.at(-1)
        if(coin&&coin.y<=s._nextY&&coin.y>s._nextY-65){
          coin.x+=pos-pick.x;coin.platform=pick;coin.dx=coin.x-pos
        }
        pick.baseX=pick.x=pos;pick.range=Math.min(28,pick.range)
        s.platforms.push(pick);populate(pick)
      }
    }

    // Supplies on sound ledges. Flanking patrols leave an open route up the middle.
    function populate(pl){
      if(pl.kind==='break')return
      const k=s.row++%18
      if([0,5,10,15].includes(k)){
        const kind=['crown','rapid','heart','crown','rapid','heart'][s.supplies++%6]
        s.coins=s.coins.filter(c=>c.platform!==pl)
        s.orbs.push({kind,pl,x:pl.x+43,y:pl.y-32})
      }
      if(![3,4,7,9,12,13,17].includes(k))return
      const x=pl.x>137?69:291
      s.foes.push({x,home:x,y:pl.y-32,base:pl.y-32,phase:s.row*1.82,wide:k===7||k===17})
    }
    function nearest(x,y,range){
      let target=null
      for(const e of s.foes){
        if(e.dead||e.y<s.camY-10||e.y>y+12)continue
        const d=Math.hypot(e.x-x,e.y-y)
        if(d<range){target=e;range=d}
      }
      return target
    }
    s.fire=function(ax,ay){
      if(s.over||s.cool>s.time)return false
      const x=s.player.x+14,y=s.player.y+8
      const aim=Number.isFinite(ax)&&ay+s.camY<y-15
      const enemy=aim?null:nearest(x,y,425)
      const a=Math.atan2(aim?ax-x:enemy?enemy.x-x:0,aim?y-ay-s.camY:enemy?Math.max(12,y-enemy.y):100)
      s.shots.push({x,y,vx:Math.sin(a)*625,vy:-Math.cos(a)*625,until:s.time+.92})
      s.cool=s.time+(s.rapidUntil>s.time?.145:.33)
      if(s.audio)s.audio('shot')
      return true
    }
    s.deploy=function(kind){
      if(s.over||!s.charges[kind])return false
      if(kind==='rapid'){
        if(s.rapidUntil>s.time)return false
        s.rapidUntil=s.time+6;s.cool=0
        announce('Rapid Fire')
      }else if(kind==='crown'){
        if(s.spinner)return false
        s.spinner={x:s.player.x+14,y:s.player.y,hits:0}
        announce('Twin Strike')
      }else return false
      s.charges[kind]--
      trace('equip',s.player.x+14,s.player.y,'#fff5ab')
      return true
    }
    function combat(dt,feet){
      const p=s.player,x=p.x+14,y=p.y+18,t=s.time
      for(const o of s.orbs){
        o.x=o.pl.x+43
        if(Math.abs(x-o.x)>31||Math.abs(y-o.y)>32)continue
        o.used=true
        const heart=o.kind==='heart'
        if(heart)s.lives++
        else s.charges[o.kind]++
        trace('pickup',o.x,o.y,heart?'#ffa4af':o.kind==='rapid'?'#76ffff':'#ffdc74')
        announce(heart?'Extra Life':o.kind==='rapid'?'Rapid Fire ready':'Crown ready')
      }
      s.orbs=s.orbs.filter(o=>!o.used&&o.y<s.camY+H+30)
      for(const e of s.foes){
        e.x=e.home+Math.sin(t*(e.wide?1.85:1.42)+e.phase)*(e.wide?55:29)
        e.y=e.base+Math.sin(t*3+e.phase)*7
      }
      function pop(e,kind,points){
        e.dead=true;s.bonus+=points;s.defeated++
        trace(kind,e.x,e.y,'#ffba94')
      }
      if(t<s.rapidUntil)s.fire()
      for(const q of s.shots){
        q.x+=q.vx*dt;q.y+=q.vy*dt
        for(const e of s.foes)if(!e.dead&&Math.hypot(q.x-e.x,q.y-e.y)<21){
          pop(e,'hit',30);q.until=0;break
        }
      }
      s.shots=s.shots.filter(q=>q.until>t&&q.y>=s.camY-20&&q.x>=-10&&q.x<=W+10)
      const b=s.spinner
      if(b){
        // Hover by Glute until the next visible sentry, even between patrols.
        const target=nearest(b.x,s.camY+H-10,900)
        const dx=(target?target.x:x+Math.sin(t*5)*23)-b.x,dy=(target?target.y:y-35)-b.y
        const d=Math.hypot(dx,dy),step=Math.min(1,675*dt/(d||1))
        b.x+=dx*step;b.y+=dy*step
        if(target&&d<24){
          pop(target,'spin',45)
          if(++b.hits===2){s.spinner=null;announce('Twin Strike  +90')}
        }
      }
      for(const e of s.foes){
        if(e.dead||Math.abs(x-e.x)>25)continue
        if(p.vy>0&&feet<=e.y-8&&p.y+p.h>=e.y-11){
          pop(e,'stomp',50);p.vy=-652;s.landed=t;announce('Stomp  +50')
        }else if(Math.abs(e.y-y)<24&&s.invuln<=t){
          if(s.boost>t)pop(e,'hit',30)
          else{
            s.invuln=t+1.22;s.centers=0;s.chain=0;e.dead=true
            p.vy=Math.max(-510,Math.min(-307,p.vy))
            trace('crack',x,y,'#ff9b86');announce('Chain broken')
          }
        }
      }
      s.foes=s.foes.filter(e=>!e.dead&&e.y<s.camY+H+25)
    }
    s.setTargetX = function (x) { s.targetX = (typeof x === 'number') ? x : null; };
    s.setTilt = function (v) { s.tilt = clamp(v || 0, -1, 1); };

    s.step = function (dt) {
      if (s.over || !(dt > 0)) return s;
      if(dt>1/90){
        const n=Math.ceil(Math.min(dt,.12)*120)
        for(let j=0;j<n&&!s.over;j++)s.step(Math.min(dt,.12)/n)
        return s
      }
      s.time+=dt
      while(s.traces.length&&s.time-s.traces[0].time>.54)s.traces.shift()
      var p = s.player;
      // Follow displacement, independent of where a drag began. Stop without overshoot.
      const want=Number(s.input.right)-Number(s.input.left)
      if(want){
        p.vx+=clamp(want*265-p.vx,-4080*dt,4080*dt);p.face=want
      }else if(s.targetX!=null){
        const dx=s.targetX-(p.x+p.w/2)
        p.vx=clamp(dx*19,-370,370)
        if(Math.abs(dx)>3)p.face=Math.sign(dx)
      }else if(s.tiltOn&&s.tilt!==0){
        const target=284*s.tilt
        const braking=target*p.vx<0||Math.abs(target)<Math.abs(p.vx)
        p.vx+=(target-p.vx)*(1-Math.exp(-(braking?60:34)*dt))
        if(Math.abs(target)>8)p.face=Math.sign(target)
      }else p.vx-=clamp(p.vx,-5800*dt,5800*dt)
      var prevBottom = p.y + p.h;
      p.vy = Math.min(MAX_FALL, p.vy + GRAV * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // The worlds are round: walk off one edge, arrive at the other.
      if (p.x + p.w / 2 < 0) p.x += W;
      else if (p.x + p.w / 2 > W) p.x -= W;
      // Patrolling ledges drift on their sine; a cracked ledge, once
      // broken, falls away and is gone.
      var i, pl;
      for (i = 0; i < s.platforms.length; i++) {
        pl = s.platforms[i];
        if(pl.kind==='move'&&!pl.broken)pl.x=clamp(pl.baseX+Math.sin(s.time*pl.speed+pl.phase)*pl.range,0,W-pl.w);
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
            markLanding(pl);s.centers=0
            trace('crack',pl.x+pl.w/2,pl.y,'#ffa086')
            pl.broken = true; pl.brokenT = 0; pl.fallVy = 30;
            continue; // no bounce — he falls through the wreckage
          }
          const higher=pl.y<s.bestLedgeY
          const centre=higher&&Math.abs(p.x+p.w/2-pl.x-pl.w/2)<17
          pl.impact=s.landed=s.time
          markLanding(pl)
          if(higher)s.centers=centre?s.centers+1:0
          const royal=s.centers===3
          if(centre)s.bonus+=10
          if(royal){s.centers=0;s.bonus+=55;announce('Crown Rush  +55');s.boost=s.time+.87
            s.chimes=[90,188,275,351,411].map((d,j)=>({y:pl.y-d,x:clamp(p.x+p.w/2+Math.sin(j*1.55)*39,30,W-30),j}))
          }
          if (pl.spring&&!royal) {
            var scx = pl.x + pl.springX;
            if (p.x + p.w > scx - 2 && p.x < scx + 18) {
              p.y = pl.y - p.h; p.vy = -SPRING_VY; pl.springT = 0.22;s.boost=s.time+.64
              trace('spring',p.x+p.w/2,pl.y,'#ffdd80')
              break;
            }
          }
          p.y=pl.y-p.h;p.vy=royal?-916:centre?-624:-BOUNCE_VY
          trace(royal?'royal':centre?'centre':'bounce',p.x+p.w/2,pl.y,centre?'#fff687':'#fff6cb',s.chain)
          break;
        }
      }
      for (i = 0; i < s.platforms.length; i++) {
        if (s.platforms[i].springT > 0) s.platforms[i].springT -= dt;
      }
      // Gold: gathered by passing through it, either way.
      for (i = 0; i < s.coins.length; i++) {
        var c = s.coins[i];
        if(c.platform)c.x=c.platform.x+c.dx
        if (c.taken) continue;
        if (p.x < c.x + 9 && p.x + p.w > c.x - 9 && p.y < c.y + 9 && p.y + p.h > c.y - 9) {
          c.taken=true;s.gold++
          trace('coin',c.x,c.y,'#ffdb64',s.gold)
          if(s.gold%5===0&&!s.rescue){s.rescue=true;announce('Rescue ready')}
        }
      }
      combat(dt,prevBottom)
      if(s.chimes.length){
        for(const bell of s.chimes){
          if(!bell.at&&p.y+p.h/2<=bell.y){
            bell.at=s.time
            trace('chime',bell.x,bell.y,'#ffe588',bell.j)
          }
        }
        if(s.time>s.boost+.45)s.chimes.length=0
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
      if(p.y+p.h-s.camY>=H-2&&(s.rescue||s.lives>0)&&p.vy>0){
        if(s.rescue)s.rescue=false;else s.lives--;
        p.y=s.camY+H-2-p.h;p.vy=-820;s.landed=s.time;s.boost=s.time+.55
        trace('rescue',p.x+p.w/2,p.y+p.h,'#88fbff');announce('Saved!')
      }else if(p.y-s.camY>H+14)s.over=true
      return s;
    };

    s.reset = function () {
      s.score = 0; s.gold = 0; s.height = 0; s.over = false; s.won = false;
      s.time = 0; s.camY = 0; s.topY = GROUND_Y - 30;
      s.targetX = null; s.tilt = 0;
      s.input.left = false; s.input.right = false;
      s.platforms = []; s.coins = []; s._lastKind = 'std';
      Object.assign(s,{centers:0,rescue:false,traces:[],chimes:[],row:0,supplies:0,
        charges:{rapid:0,crown:0},cool:0,rapidUntil:0,lives:0,invuln:0,
        foes:[],orbs:[],shots:[],spinner:null,defeated:0,boost:0,landed:-1,message:null})
      s.chain = 0; s.bestChain = 0; s.chainUntil = 0; s.chainFlash = 0; s.bonus = 0; s.bestLedgeY = GROUND_Y;
      // The parade ground: one wide sound ledge to open on, then a
      // staircase of sound ledges so the first climb is always fair.
      s.platforms.push({ x: 0, y: GROUND_Y, w: W, h: PLAT_H, kind: 'std', baseX: 0, phase: 0, range: 0, speed: 0, spring: false, springX: 0, broken: false, brokenT: 0, fallVy: 0 });
      var y = GROUND_Y;
      var stairs = [137, 207, 126, 52];
      for (var i = 0; i < stairs.length; i++) {
        y -= 72;
        var sp = { x: stairs[i], y: y, w: PLAT_W, h: PLAT_H, kind: 'std', baseX: stairs[i], phase: 0, range: 0, speed: 0, spring: false, springX: 0, broken: false, brokenT: 0, fallVy: 0 };
        s.platforms.push(sp);
        if (i === 1 || i === 2) s.coins.push({ x: sp.x + PLAT_W / 2, y: y - 32, taken: false });
      }
      s._nextY = y;
      generate(-320);
      s.player = { x: W / 2 - 14, y: GROUND_Y - 37, w: 28, h: 37, vx: 0, vy: -452, face: 1 };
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
  const supplyRoutes=[[["Texas", 113, 392], ["Egypt", 507, 423], ["Beijing", 809, 345]], [["Ontario", 171, 294], ["London", 395, 284], ["Queensland", 898, 580]], [["Peru", 157, 542], ["Congo", 491, 534], ["Siberia", 655, 238]], [["Quebec", 255, 290], ["Egypt", 507, 423], ["North India", 657, 371]], [["DC", 230, 384], ["Kenya", 537, 533], ["Honshu", 878, 355]], [["Bolivia", 209, 570], ["Libya", 447, 422], ["South China", 783, 385]]]
  const DZmap={y:286,h:194,top:106,span:585}
  function createDropSim(w=360,h=480){
    const s={w,h,started:false,over:false,won:false,time:0,mode:'delivery',flap,step,reset,drop}
    function notify(text,duration=1.2){s.label=text;s.until=s.time+duration}
    function sound(name,n){if(s.audio)s.audio(name,n)}
    function startRoute(){
      s.x=-9;s.y=146;s.vy=0;s.wait=0;s.onBoard=0;s.pass=0;s.ready=false;s.miss=false
      s.cruise=24+Math.min(14,(s.round-1)*2)
      s.margin=s.round<3?27:s.round<6?23:19
      const route=supplyRoutes[(s.round-1)%supplyRoutes.length]
      s.stops=route.map(([name,x,y])=>({name,x:x*w/1000,y:DZmap.y+(y-DZmap.top)*DZmap.h/DZmap.span,status:'ahead'}))
      s.next=s.stops[0]
      s.slow=false;s.throttle=1;s.warning=false
      // Keep the sweep entirely between two drop windows.
      const [a,b,c]=s.stops
      const mid=(b.x-a.x>c.x-b.x?a.x+b.x:b.x+c.x)/2
      s.radar=s.round>1?{x:mid,half:17,lock:0,done:false}:null
      notify('Round '+s.round+'  ·  Supply three fronts',1.45)
    }
    function reset(){
      Object.assign(s,{over:false,won:false,started:false,time:0,score:0,lives:3,delivered:0,chain:0,bestChain:0,round:1,drops:[],distance:0,grace:0})
      startRoute();return s
    }
    function flap(){
      if(s.over||s.wait)return s
      s.started=true;s.vy=-177;return s
    }
    function drop(){
      if(!s.started||s.over||s.wait||!s.next)return false
      const t=s.next,error=Math.abs(t.x-s.x)
      if(error>s.margin){notify('Wait for the gold line',.75);return false}
      t.status='falling';s.ready=false;s.pass++
      const direct=error<=8
      s.drops.push({t,direct,start:s.time,fromX:s.x,fromY:s.y+8,span:1.35+(t.y-s.y)*.002})
      s.next=s.stops.find(q=>q.status==='ahead')
      sound('spring');notify(direct?'Right on target':'Chute away',.72)
      return true
    }
    function substep(dt){
      s.time+=dt
      if(s.wait){
        if(s.time>=s.wait){s.round++;startRoute()}
        return
      }
      s.throttle+=((s.slow?.48:1)-s.throttle)*(1-Math.exp(-10*dt))
      s.x+=s.cruise*dt*s.throttle;s.distance+=dt*92*s.throttle
      const r=s.radar
      if(r&&!r.done){
        const dx=r.x-s.x
        if(!s.warning&&dx<r.half+s.cruise*1.5){s.warning=true;sound('radar')}
        if(Math.abs(dx)<=r.half){
          r.lock=clamp(r.lock+dt*(s.throttle>.65?1:-2),0,.42)
        }
        if(r.lock>=.42||dx< -r.half){
          r.done=true;s.warning=false
          if(r.lock>=.42){
            s.lives--;s.grace=s.time+1.4;s.chain=0
            notify('Detected  ·  −1 hull',1.18);sound('crack')
          }else{
            s.score+=75;notify('Undetected  +75',1.2);sound('coin',4)
          }
        }
      }
      s.vy=Math.min(188,s.vy+372*dt)
      s.y+=s.vy*dt
      if(s.y<37){s.y=37;s.vy=Math.max(0,s.vy)}
      if(s.y>252){
        s.y=252;s.vy=-267
        if(s.x<=w&&s.time>s.grace){
          s.lives--;s.grace=s.time+1.5
          sound('crack');notify(s.lives?'Too low  ·  Pull up':'Out of altitude')
        }
      }
      if(s.next){
        const target=s.next
        if(s.x>target.x+s.margin){
          target.status='missed';s.chain=0;s.ready=false;s.pass++
          s.next=s.stops.find(q=>q.status==='ahead')
          notify('Missed '+target.name,.94);sound('crack')
        }else if(!s.ready&&Math.abs(target.x-s.x)<=s.margin){
          s.ready=true;s.until=0;sound('centre',2)
        }
      }
      for(const d of s.drops){
        if(d.t.status!=='falling'||s.time-d.start<d.span)continue
        s.delivered++;s.onBoard++;s.chain++
        s.bestChain=Math.max(s.bestChain,s.chain)
        const points=(d.direct?100:65)+Math.min(s.chain-1,6)*5
        s.score+=points;d.t.status='held';d.t.landed=s.time;d.t.points=points
        sound('coin',s.chain)
      }
      s.drops=s.drops.filter(d=>s.time-d.start<d.span+.38)
      if(s.x>w+30||(s.pass===3&&!s.drops.length&&s.x>w-10)){
        if(!s.drops.length){
          if(s.onBoard<2){s.lives--;notify('Route short  ·  −1 hull',1.7)}
          else if(s.onBoard===3){
            s.lives=Math.min(3,s.lives+1);s.score+=100
            notify('Perfect route  ·  +100',1.75);sound('royal')
          }else{notify('Route secured',1.75);sound('centre',4)}
          s.wait=s.time+1.95
        }
      }
      if(s.lives<=0){s.lives=0;s.over=true}
    }
    function step(dt){
      if(!s.started||s.over||!(dt>0))return s
      for(let n=Math.min(dt,.15);n>0&&!s.over;n-=1/120)substep(Math.min(n,1/120))
      return s
    }
    return reset()
  }
  var FLY_GRAVITY = 1050;        // px/s^2
  var FLAP_VY = -350;        // px/s, upward impulse per flap
  var MAX_FALL = 500;        // px/s terminal velocity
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

    function speed() { return Math.min(204, 126 + s.gates * 2.1); }
    function gapH() { return Math.max(118, 146 - s.gates * 1.2); }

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
  // Hand-drawn silhouettes in the logical 360 x 480 playfield. Reuse paths
  // and paint the landscape once on demand, with no external artwork load.
  const inkPaths=new Map(), outline='#15142c', tau=Math.PI*2;
  function ink(c,d,fill,stroke=outline,weight=1.4){
    let p=inkPaths.get(d);
    if(!p){p=new Path2D(d);inkPaths.set(d,p)}
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=weight;c.lineJoin='round';c.lineCap='round';c.stroke(p)}
  }
  function oval(c,x,y,r,ry,color,edge,weight=1){
    c.beginPath();c.ellipse(x,y,r,ry,0,0,tau);c.fillStyle=color;c.fill();
    if(edge){c.strokeStyle=edge;c.lineWidth=weight;c.stroke()}
  }
  function ramp(c,x,y,u,v,colors){
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g
  }
  function glow(c,x,y,r,col){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  function plateFor(ctx,w,h,paint){
    const canvas=ctx.canvas.ownerDocument.createElement('canvas');
    canvas.width=w*2;canvas.height=h*2;
    const c=canvas.getContext('2d');c.scale(2,2);paint(c);return canvas
  }
  function firmament(c,night){
    c.fillStyle=ramp(c,0,0,0,night?480:377,night?
      ['#0b1029','#21214a','#402d60','#9d556d','#251837']:
      ['#151934','#344874','#6876a0','#e7958e','#ffcf91']);
    c.fillRect(0,0,360,480);
    for(let i=0;i<114;i++){
      const x=(i*143+13)%360,y=(i*i*29+19*i+3)% (night?335:176);
      c.fillStyle=i%4?'#ffeed694':'#fff9cc';c.fillRect(x,y,1,1)
      if(i%15===0){c.fillRect(x-1.5,y,4,.8);c.fillRect(x,y-2,.8,5)}
    }
    c.save();c.translate(night?86:240,night?248:121);c.rotate(-.32)
    glow(c,0,0,124,night?'#c388db4d':'#fff2c35c')
    const r=night?66:53;
    c.strokeStyle=night?'#db8ecd75':'#ffdfaa';c.lineWidth=2;
    c.beginPath();c.ellipse(0,0,r*1.72,10,0,Math.PI,tau);c.stroke()
    c.save();c.beginPath();c.arc(0,0,r,0,tau);c.clip()
    c.fillStyle=ramp(c,0,-r,0,r,night?['#d392aa','#784e8a','#422967','#241e49']:['#fffbd1','#a5e1cf','#5995b3','#32487a'])
    c.fillRect(-r,-r,2*r,2*r)
    for(const y of [-39,-30,-20,-15,12,23,32,41]){
      c.fillStyle=y%2?'#21204933':'#fff7cc2b';c.fillRect(-r,y,2*r,Math.abs(y%7)+1)
    }
    c.restore();c.beginPath();c.ellipse(0,0,r*1.72,10,0,0,Math.PI);c.stroke()
    c.restore()
    if(night){
      for(let i=0;i<4;i++){
        c.save();c.translate(0,306+i*33);
        c.fillStyle=['#583968','#392953','#272146','#151832'][i]
        c.beginPath();c.moveTo(-5,195)
        for(let j=0;j<17;j++)c.lineTo(j*24-4,Math.sin(j*3.7+i*4)*17+Math.cos(j+i*2)*14)
        c.lineTo(390,195);c.fill();c.restore()
      }
      c.fillStyle=ramp(c,0,0,0,480,['#100e2930','#0a122d65','#12102c99']);c.fillRect(0,0,360,480)
      return
    }
    for(const [x,y,k] of [[-20,125,.8],[48,193,1],[216,224,.65],[5,250,.6],[265,166,.54]]){
      c.save();c.translate(x,y);c.scale(k,k)
      ink(c,'M0 0Q12 -4 35 -4Q38 -13 50 -11Q63 -34 87 -15Q99 -18 110 -7Q127 -8 131 -3L178 0L114 2L71 0Z','#ffe5c953',null)
      ink(c,'M31 7L127 6L60 10Z','#fff1c14d',null);c.restore()
    }
    ink(c,'M0 279L24 254L50 244L87 300L119 268L139 279L199 212L215 208L253 272L270 261L288 289L341 236L360 257V450H0Z','#766081',null)
    ink(c,'M113 305L203 209L215 208L229 234L208 224L183 258L181 248Z M311 267L341 236L361 257L340 248L328 262L327 254Z','#f0aba09c',null)
    ink(c,'M0 292L32 271L54 278L76 314L138 295L204 334L273 287L308 309L360 276V450H0Z','#4a486f',null)
    c.fillStyle=ramp(c,0,302,0,445,['#ffb69100','#ec9c8a','#584870']);c.fillRect(0,302,360,143)
  }
  const vaultStone=[
    ['#101827','#214655','#35606b','#386570','#72a795','#69a067','#b3d27d'],
    ['#0e132b','#293066','#394d82','#45538a','#70aac4','#77accb','#a4e9f6'],
    ['#1b1022','#512633','#763f43','#794741','#bf7053','#df7946','#ffc46d'],
    ['#180f29','#362650','#513765','#553c71','#aa77a9','#ce9a52','#ffe6a1']
  ]
  function paintMaze(c,s){
    const T=s.tile,w=s.cols*T,h=s.rows*T
    let stone=mazeArt.get(s.map)
    if(!stone){
      const v=vaultStone[s.vault]
      stone=plateFor(c,w,h,b=>{
        b.fillStyle=v[0];b.fillRect(0,0,w,h)
        const wall=(x,y)=>s.map[y]&&s.map[y][x]==='#'
        for(let y=0;y<s.rows;y++)for(let x=0;x<s.cols;x++){
          if(!wall(x,y)) continue
          const k=(x*41+y*73+x*y*5)%97
          b.save();b.translate(x*T,y*T)
          b.fillStyle=v[1];b.fillRect(0,0,T,T)
          ink(b,'M1 5L4 1H20L23 4V18L19 22H4L1 18Z',k%3?v[2]:v[3],'#193249',1.1)
          ink(b,'M1 5L5 1H20L23 4L7 4L1 9Z',v[4],null)
          ink(b,'M2 16L7 19H18L23 12V21L18 23H5Z','#20374c',null)
          if(!wall(x,y+1)){b.fillStyle='#112535';b.fillRect(0,20,24,4)}
          if(!wall(x,y-1)){
            ink(b,'M0 1L5 0L14 1L19 0L24 2L20 5L15 4L10 8L9 4L3 6Z',v[5],null)
            ink(b,'M3 2L11 2L6 4Z M14 3L22 2L17 4Z',v[6],null)
          }
          if(k%11===0){
            ink(b,'M4 19V10Q4 4 12 2Q20 5 20 10V19Z','#142432','#7eab94',1)
            glow(b,12,12,12,'#ffa64caa')
            ink(b,'M8 16H16L14 20H10Z','#c98043')
            ink(b,'M12 16Q7 14 10 9L11 11L13 5Q20 14 12 16Z','#ff9c43',null)
            oval(b,12,13,1.8,2.8,'#fff6b3')
          }else if(k%4===1)ink(b,'M16 3L12 8L14 11L9 15M13 9L9 8',null,'#1f4554',1.1)
          else if(k%5===2){
            ink(b,'M8 20L9 12H12L13 20Z','#e0c88e',null)
            ink(b,'M4 14Q4 4 11 5Q16 5 18 12Z','#e2724e',outline,1)
            oval(b,9,9,1.5,1.5,'#ffeabc')
          }
          b.restore()
        }
      })
      mazeArt.set(s.map,stone)
    }
    c.drawImage(stone,0,0,w,h)
    for(let y=0;y<s.rows;y++)for(let x=0;x<s.cols;x++){
      const cell=s.dots[y][x];if(!cell)continue
      const X=x*T+T/2,Y=y*T+T/2
      if(cell===1){
        oval(c,X,Y,3,3.4,'#e79946','#704232',.7)
        oval(c,X-.5,Y-.8,1.9,1.9,'#ffe496')
      }else if(cell===2){
        c.save();c.translate(X,Y);oval(c,0,0,10+Math.sin(s.time*5),10,'#57ffdb37')
        ink(c,'M-3 7L-2 -1H2L3 7Z','#ffefca')
        ink(c,'M-8 0Q-7 -9 0 -9Q7 -9 8 0Q0 4 -8 0Z','#48dcc8','#c7fff5',1.4)
        oval(c,1,-5,2,2,'#efffff');oval(c,-4,-3,1.2,1.2,'#efffff');c.restore()
      }
    }
    for(const a of s.arches){
      c.save();c.translate((a.x+.5)*T,(a.y+.5)*T)
      glow(c,0,0,22,'#2aa8ffc4')
      ink(c,'M-10 10V-2Q-10 -12 0 -12Q10 -12 10 -2V10Z','#142b4d','#61bbff',2)
      ink(c,'M-6 8V-1Q-6 -8 0 -8Q6 -8 6 -1V8',null,'#82e8ff',1.3)
      c.scale(a.x===1?-1:1,1);c.translate(1.5*Math.sin(s.time*5),1)
      ink(c,'M-2 -3L2 0L-2 3',null,'#fff9ca',2)
      c.restore()
    }
    if(s.fruit){
      const x=(s.fruit.x+.5)*T,y=(s.fruit.y+.5)*T
      c.save();c.translate(x,y+Math.sin(s.time*4)*1.3)
      glow(c,0,0,24,'#ffd25ac6')
      if(s.festive){
        ink(c,'M-9 -5H9V9H-9Z','#cc2842','#56122b',1.2)
        ink(c,'M-10 -7H10V-2H-10Z','#ed465c','#56122b',1.1)
        ink(c,'M-2 -7H2V9H-2Z','#ffe57c',null)
        ink(c,'M0 -7Q-4 -15 -7 -11Q-9 -7 0 -7Q9 -7 7 -11Q4 -15 0 -7',null,'#ffde77',2)
      }else{
      ink(c,'M-10 8V-5Q-10 -10 -4 -10H4Q10 -10 10 -5V8Z','#be5833','#ffdb81',1.6)
      ink(c,'M-9 -2H9M-6 -9V7M6 -9V7',null,'#ffd889',2)
      ink(c,'M-3 -3H3V1L0 5L-3 1Z','#68dce2','#28183b',1)
      }
      c.beginPath();c.arc(0,0,14,-Math.PI*.5,Math.PI*(2*s.fruitT/13-.5))
      c.lineWidth=2;c.strokeStyle=s.fruitT<4?'#ff987a':'#ffe79b';c.stroke()
      c.restore()
    }
    for(const g of s.ghosts){
      if(g.held>1.2)continue
      const scared=s.frightT>0,blink=scared&&s.frightT<1.6&&Math.floor(s.time*6)%2===0
      c.save();c.translate(g.x,g.y+Math.sin(s.time*7+g.x/18))
      ink(c,'M-10 9L-9 -2Q-7 -11 0 -11Q9 -9 9 -1L11 8L6 6L2 10L-3 7L-7 9Z',scared?(blink?'#fff8d5':'#6381f6'):g.color)
      ink(c,'M-7 -2Q0 -9 7 -2L6 4Q0 7 -6 4Z','#261932')
      ink(c,'M-5 -6Q-2 -10 3 -8',null,'#ffefbfbb',1.1)
      c.translate(g.dir.x*1.4,g.dir.y*1.4)
      for(const side of [-3,3])oval(c,side,0,1.5,2.4,scared?'#ff8984':'#fff7b7')
      c.restore()
    }
    const p=s.player
    if(p){
      if(s.shield||s.guard>0){
        const color=s.shield?'#ffdf79':'#96eaf8'
        oval(c,p.x,p.y,13,13,color+'20',color,1.35)
        if(s.shield)oval(c,p.x+13*Math.cos(s.time*3),p.y+13*Math.sin(s.time*3),2,2,'#fffbe3')
      }
      c.save();c.translate(p.x,p.y);if(p.dir.x<0)c.scale(-1,1)
      c.rotate(p.dir.y*.28)
      oval(c,0,0,11,11,'#8cb858','#ffdb82',1.4)
      ink(c,'M-6 -2L-13 -6L-10 2L-5 5Z','#b2d06b')
      ink(c,'M-8 -5Q-5 -14 5 -11L10 -6L0 -5Z','#996044')
      for(const i of [-2,6]){
        oval(c,i,-4,4,4,'#ffc267',outline,1.1)
        oval(c,i+.3,-4,2.6,2.7,'#1f5159');oval(c,i+1,-5,1,1,'#c3ffff')
      }
      ink(c,'M3 -1L10 2L3 3Z','#c3d373',outline,.7)
      c.save();c.translate(2,4);c.scale(1,.7+Math.sin(s.time*15)*.24)
      ink(c,'M-7 -2Q-1 2 6 0Q2 11 -7 -2Z','#31182c',outline,.9)
      c.fillStyle='#ffdc64';c.fillRect(1,1,2,2);c.restore()
      c.restore()
    }
    c.save();c.textAlign='center'
    for(const f of s.effects){
      const u=(s.time-f.at)/.5
      c.globalAlpha=Math.max(0,1-u)
      for(let i=0;i<4;i++){
        const angle=1.57*i+.55+u
        const r=4+u*(f.text?21:10)
        oval(c,f.x+Math.sin(angle)*r,f.y+Math.cos(angle)*r-u*9,1.6,1.6,f.color)
      }
      if(f.text){
        c.font='bold 14px Georgia,serif';c.lineWidth=3;c.strokeStyle='#161729';c.fillStyle=f.color
        c.strokeText(f.text,f.x,f.y-10-17*u);c.fillText(f.text,f.x,f.y-10-17*u)
      }
    }
    if(s.time>0&&(s.wait>0||s.notice?.until>s.time)){
      const large=s.wait>0
      const msg=large?s.room:s.notice.text
      c.globalAlpha=large?Math.min(1,s.wait*5):Math.min(1,(s.notice.until-s.time)*4)
      c.font=large?'bold 21px Georgia,serif':'bold 14px Georgia,serif'
      const r=Math.ceil(c.measureText(msg).width/2)+14,y=large?224:12,h=large?20:11
      c.fillStyle='#0b1629f2';c.strokeStyle='#d8af62';c.lineWidth=1.2
      c.beginPath();c.roundRect(180-r,y-h,r*2,h*2,h);c.fill();c.stroke()
      c.fillStyle='#ffde96';c.fillText(msg,180,y+(large?7:5))
    }
    c.restore()
  }
  const lootColors=['#ffb75b','#68f5ff','#ff84d9','#b69aff']
  const lootNames=['Trident','Aegis','Sun lance','Time rift']
  const badges=['M-7 5L-6 -4L-3 4L0 -8L3 4L6 -4L7 5Z','M0 -7L7 -4Q8 3 0 8Q-8 3 -7 -4Z','M1 -8L-6 2H-1L-3 8L6 -2H2L5 -8Z','M-6 -7H6L2 0L6 7H-6L-2 0Z']
  function effectsPatrol(c,s){
    c.save()
    c.textAlign='center'
    c.font='bold 13px Georgia,serif'
    const ship=s.ship
    for(const p of s.drops){
      const col=lootColors[p.kind]
      glow(c,p.x,p.y,25,col+'98')
      c.save();c.translate(p.x,p.y)
      oval(c,0,0,12,12,'#10152d',col,2)
      ink(c,badges[p.kind],col,null)
      c.rotate(s.time*3);oval(c,15,0,2,2,'#fff8bc');oval(c,-15,0,2,2,col);c.restore()
    }
    if(s.shield)oval(c,ship.x,ship.y,21,21,'#80ffff24','#85ffff',1.8)
    if(s.blast>0){
      const t=s.blast/.58,r=4+(1-t)*550
      c.globalAlpha=t;oval(c,ship.x,ship.y,r,r,'#55dfff29','#80ffff',9)
      oval(c,ship.x,ship.y,r*.88,r*.88,'#76faff11','#ecffff',3);c.globalAlpha=1
    }
    for(const f of s.fx){
      const t=f.age/.62,r=f.size*Math.sqrt(t)
      c.globalAlpha=Math.min(1,2-2*t)
      if(t<.55){
        oval(c,f.x,f.y,r,r,f.color+'33',f.color,2)
        glow(c,f.x,f.y,r+4,'#fffbba')
      }
      for(let i=0;i<9;i++){
        const a=i*2.4,dist=r*(1.4+Math.cos(i)*.4)
        c.fillStyle=i%2?f.color:'#fff5d2'
        c.fillRect(f.x+Math.cos(a)*dist,f.y+Math.sin(a)*dist+12*t,3,3)
      }
      c.fillStyle='#fff6bc';c.fillText(f.label,f.x,f.y-18-20*t)
    }
    c.globalAlpha=1
    const bar=(x,y,w,p,col)=>{c.fillStyle='#080921bb';c.fillRect(x,y,w,4);c.fillStyle=col;c.fillRect(x,y,w*p,4)}
    c.fillStyle='#fff1bc'
    c.fillText(s.chain>=2?s.chain+' streak'+(patrolMultiplier(s)>1?'  ×'+patrolMultiplier(s):''):'Wave '+s.wave,61,20)
    bar(12,26,98,s.chainTime/2.25,'#ffe38f')
    for(const [i,k] of ['prism','shield','plasma','warp'].entries()){
      if(!s[k])continue
      c.save();c.translate(242+i*29,17);ink(c,badges[i],lootColors[i],outline,1)
      if(i!==1)bar(-11,9,22,s[k]/patrolDurations[i],lootColors[i])
      c.restore()
    }
    if(s.banner?.t>0){
      const {text,t,color}=s.banner
      c.globalAlpha=Math.min(1,t*4)
      c.font='bold 16px Georgia,serif'
      c.shadowBlur=5;c.shadowColor='#071129'
      c.fillStyle=color;c.fillText(text,180,54)
    }
    c.restore()
  }
  function patrolAudio(name,n){
    if(typeof sfxOn!=='function'||!sfxOn()||typeof ensureAudio!=='function')return
    const a=ensureAudio()
    if(!a||a.state!=='running')return
    const t=a.currentTime
    function tone(from,to,len,vol,delay=0,type='sine'){
      const o=a.createOscillator(),g=a.createGain(),start=t+delay
      o.type=type;o.frequency.setValueAtTime(from,start);o.frequency.exponentialRampToValueAtTime(to,start+len)
      g.gain.setValueAtTime(.0001,start);g.gain.linearRampToValueAtTime(vol,start+.007);g.gain.exponentialRampToValueAtTime(.0001,start+len)
      o.connect(g).connect(sfxOut(a));o.start(start);o.stop(start+len+.01)
    }
    if(name==='gold'){
      const f=392*2**([0,4,7,9,7,4][n%6]/12)
      tone(f,f*1.015,.104,.018);tone(f*2,f*1.98,.066,.006,.008)
    }
    if(name==='lantern')tone(220,880,.32,.052,0,'triangle')
    if(name==='arch'){tone(330,985,.135,.04);tone(987,494,.18,.025,.095)}
    if(name==='tag')tone(330*2**(Math.min(4,n)/4),988,.16,.055,0,'triangle')
    if(name==='block'||name==='caught')tone(310,name==='caught'?62:180,.31,.077,0,'triangle')
    const chord={open:[7,12],shield:[4,7,16],clear:[0,4,7,12,16]}[name]
    chord?.forEach((step,i)=>{const f=294*2**(step/12);tone(f,f,.29,.036,i*.085,'triangle')})
    if(name==='shot')tone(375,112,.086,.012,0,'triangle')
    if(name==='hit'||name==='nova'){tone(155,32,.63,.14,0,'triangle');tone(88,36,.51,.098)}
    if(name==='kill'){
      const f=330*2**([0,3,5,7,10,12,15,17][(n-1)%8]/12)
      tone(116,40,.14,.045);tone(f*.95,f,.19,.028,.014,'triangle')
    }
    const notes=name==='loot'?[[0,7,12],[12,7,12,19],[0,3,10,15],[19,15,12,7]][n]:name==='ready'?[7,12,19]:name==='nova'?[0,7,10,12,19,22]:name==='wave'?[0,3,7,12]:null
    notes?.forEach((v,i)=>{const f=220*2**(v/12);tone(f,f*1.01,.32,.051,i*.059,'triangle')})
  }
  const siegeArt = new WeakMap();
  function drawRaider(c,e,s){
    const colors=['#ff795a','#c783f5','#66ddda','#b9d968']


      const col=colors[e.row%4]
      c.save();c.translate(e.x,e.y)
      if(e.state==='warn'){
        c.save()
        c.translate(0,e.flagship?20:12)
        c.rotate(-Math.atan2(e.p1.x-e.x,175))
        c.translate(0,4+(.5-e.warnT)*11)
        ink(c,'M-7 -4L0 0L7 -4L0 5Z','#ffdf89',outline,1.2)
        c.restore()
      }
      if(e.flagship){
        const hp=e.hp/(6+Math.floor(s.wave/3))
        c.fillStyle='#140e21';c.fillRect(-17,-30,34,5)
        c.fillStyle='#ffcf69';c.fillRect(-16,-29,32*hp,3)
        c.scale(1.72,1.72);glow(c,0,0,23,'#ff7d6a99')
        ink(c,'M-5 -5L-16 -11L-15 1L-10 5L-12 -4L0 2L12 -4L10 5L15 1L16 -11L5 -5Z','#ffd580',outline,1)
      }
      if(e.state==='dive'){c.rotate(Math.sin(e.diveT*7)*.5);ink(c,'M-6 -3L0 -28L6 -3Z','#ff9b6755',null)}
      const flap=Math.sin(s.time*9+e.row)*.32
      for(let j=-1;j<=1;j+=2){
        c.save();c.scale(j,1);c.rotate(flap)
        ink(c,'M4 -3L13 -8L11 3L7 7L5 0Z',col)
        ink(c,'M8 0L11 -3L9 3Z','#341e53',null);c.restore()
      }
      ink(c,'M-8 2Q-9 -8 0 -10Q9 -8 8 2L4 9L0 6L-4 9Z',col)
      ink(c,'M-6 -2Q0 -4 6 -2L5 3L0 5L-5 3Z','#181531',outline,.8)
      ink(c,'M-5 -1L-1 0L-2 2L-4 2Z M5 -1L1 0L2 2L4 2Z','#fff5b8',null)
      ink(c,'M-5 -5Q0 -9 4 -6',null,'#ffffffaa',1)
      if(e.row===0)ink(c,'M-6 -7L-5 -12L-2 -9L0 -13L2 -9L6 -11L5 -6Z','#ffc761',outline,1)
      c.restore()
    }
  function drawPatrolShip(c,ship,s){
      c.save();c.translate(ship.x,ship.y);c.rotate(s.roll||0)
      if(s.cannon>1)for(const side of [-1,1]){
        c.save();c.scale(side,1)
        ink(c,'M8 4L11 -7L14 7Z',['','','#fbc778','#8ddfde','#f8e3ff'][s.cannon],outline,1.1)
        if(s.cannon>2)oval(c,12,9,1.2,s.cannon===4?5:3,'#94f8ff')
        c.restore()
      }
      c.save();c.scale(1,.82+Math.sin(s.time*32)*.17)
      ink(c,'M-4 5Q-6 12 0 22Q6 13 4 5Z','#ff7750',null)
      ink(c,'M-2 5L0 17L2 5Z','#fffab7',null);c.restore()
      ink(c,'M-13 10L-10 -2L-5 -5L0 -15L6 -4L11 0L13 10L5 7L0 10L-5 7Z','#ffb257')
      ink(c,'M-12 8L-8 -1L-4 -3L-6 5Z M12 8L8 -1L4 -3L6 5Z','#df594e',null)
      ink(c,'M-6 4Q-7 -6 0 -14Q7 -6 6 4L4 8H-4Z','#ffe1a1')
      oval(c,0,-1,3.8,5,'#36aac5',outline,1.5);oval(c,-1,-2.8,1.4,2,'#c5fff9')
      c.restore()
    }
  function illustrate(c,cab,s){
    c.scale(2,2);c.lineJoin=c.lineCap='round'
    const put=(x,y,k,rot,fn)=>{c.save();c.translate(x,y);c.rotate(rot);c.scale(k,k);fn();c.restore()}
    const zoom=(x,y,k,fromX,fromY,draw)=>put(x,y,k,0,()=>{c.translate(-fromX,-fromY);draw()})
    const bright=cab==='flyer'||cab==='leap'||cab==='dash'
    firmament(c,!bright)
    if(cab==='siege'){
      for(let i=0;i<15;i++){
        let x=i*161%362,y=25+i*93%433
        ink(c,'M'+x+' '+y+'l-24 35 26 -34Z','#ffe8c354',null)
      }
      for(const [x,y,k,row] of [[99,225,1.49,2],[133,190,1.23,1],[180,178,1.27,3],[227,190,1.23,1],[261,225,1.49,0]]){
        put(x,y,k,(x-180)*.002,()=>drawRaider(c,{x:0,y:0,row},s))
      }
      put(180,310,4.18,.35,()=>{
        glow(c,0,0,26,'#97fbff7a')
        for(const x of [-10,10]){
          ink(c,'M'+x+' 5l-1 28 3 -28Z','#f77d4a',null)
          ink(c,'M'+x+' 5l.5 21 1 -20Z','#fff2a7',null)
        }
        drawPatrolShip(c,{x:0,y:0},s)
        ink(c,'M-11 6L-9 1L-7 0L-8 4ZM8 4L7 0L10 2L11 7Z','#ffdf89',null)
        ink(c,'M-4 5Q0 8 4 5L3 7L0 8L-3 7Z','#df724b',null)
        ink(c,'M-2 -7L0 -12L1 -8Z','#fff8d1',null)
        for(const x of [-7.8,7.8])oval(c,x,5.8,.55,.55,'#522747')
        ink(c,'M-2 -4Q1 -6 2 -3L-2 2Z','#befff48e',null)
      })
      for(const [x,y] of [[207,241],[230,187],[267,265],[145,225]]){
        put(x,y,1,.35,()=>{glow(c,0,0,21,'#72f7ffb0');oval(c,0,0,3,19,'#76ffff');oval(c,0,0,1.7,15,'#fffcf0')})
      }
    }else if(cab==='flyer'){
      for(const [x,y,k] of [[105,189,14],[253,220,18],[92,340,21],[245,368,14]]){
        glow(c,x,y,k*1.8,'#fff2af99');paintCog(c,x,y,k)
      }
      put(190,249,3.75,-.15,()=>paintPlane(c,0,0,-198,7,false))
      chute(c,156,372,1.85,-.18,1)
      chute(c,217,347,1.16,.17,1,'#68cbd4')
    }else if(cab==='maze'){
      const p=s.player
      zoom(178,277,4.45,p.x,p.y,()=>paintMaze(c,s))
    }else if(cab==='leap'){
      bounceSky(c,s,true)
      glow(c,180,265,122,'#fff8c76e')
      for(const [x,y,k] of [[109,214,6],[98,276,7],[259,336,9]]){
        oval(c,x,y,k*.86,k,'#ffa543','#623245',1.7)
        oval(c,x-1,y-1,k*.66,k*.72,'#ffe392');oval(c,x-3,y-3,1.4,2.7,'#ffffde')
      }
      c.save();c.translate(180,369);c.scale(1.86,1.64)
      cushion(c,-40,0,80,{kind:'std'},1);c.restore()
      nunray(c,177,341,3.23,-.13,.016,1,true)
    }else if(cab==='dash'){
      for(let i=0;i<4;i++)drawSpoil(c,92+58*i,211-14*Math.sin(i),1,0)
      put(180,374,2.14,0,()=>drawCamel(c,0,0,s))
    }else if(cab==='pong'){
      glow(c,180,274,150,'#ffcf7f75')
      put(180,275,2.24,-.36,()=>{
        craftPaddle(c,-41,-29,8,36,'#d1a04f','#ffedb6','#a66d39')
        craftPaddle(c,33,-6,8,36,'#a35f47','#ffc29a','#763a35')
        ink(c,'M-30 -12L10 -3L6 8Z','#fea353',null)
        ink(c,'M-24 -11L10 -1L5 5Z','#fff2ac',null)
        oval(c,12,3,7,7,'#ffecb5','#ae6937',1);oval(c,14,1,3,3,'#fff')
      })
    }else{
      const body=[]
      for(const [x,y] of [[11,12],[12,12],[13,12],[14,12],[14,13],[14,14],[13,14],[12,14],[11,14],[10,14],[9,14],[9,15],[9,16],[10,16],[11,16],[12,16],[13,16],[14,16],[15,16],[16,16]])body.push({x,y})
      zoom(180,284,1.7,12*SNAKE_CELL,14*SNAKE_CELL,()=>paintSnake(c,{...s,snake:body,dir:{x:-1,y:0},food:{x:9,y:12}},SNAKE_CELL))
    }
  }
  function paintSiege(c,s){
    let plate=siegeArt.get(c)
    if(!plate){
      plate=plateFor(c,360,480,b=>{
        firmament(b,true)
        for(let i=0;i<10;i++){
          b.save();b.translate(i*43-10,462+Math.cos(i*2)*9)
          ink(b,'M-24 5L-3 -6L19 3L28 0L28 32H-25Z','#10132a',null)
          if(i%3===0){
            ink(b,'M-11 8V-10L0 -17L10 -10V10Z','#171733')
            ink(b,'M-15 -8L0 -27L14 -8Z','#2d4861')
            b.fillStyle='#ce865c';b.fillRect(-3,-5,2,6);b.fillRect(1,-5,2,6)
          }
          b.restore()
        }
      });siegeArt.set(c,plate)
    }
    c.drawImage(plate,0,0,s.w,s.h)
    c.fillStyle='#e8fff697'
    for(const st of s.stars)c.fillRect(st.x,st.y,1,st.v>38?3:1.2)
    for(let i=0;i<10;i+=3){
      const light=9+Math.sin(s.time*1.8+i)*2
      glow(c,i*43-10,461+Math.cos(i*2)*9,light,'#ffad5452')
    }
    const fuel=s.prism>0?'#ff9c6180':s.plasma>0?'#ff74d476':'#ff914c5c'
    glow(c,s.ship.x-3*s.roll,s.ship.y+15,19+Math.sin(s.time*28)*2,fuel)
    for(const e of s.enemies)if(e.state!=='enter'||e.t>=0)drawRaider(c,e,s)
    if(!(s.ship.invuln>0&&Math.floor(s.time*12)%2===0))drawPatrolShip(c,s.ship,s)
    for(const b of s.bullets){
      if(b.beam){oval(c,b.x,b.y,5,26,'#ff85f5ad');oval(c,b.x,b.y,2,22,'#ffe5f7');continue}
      oval(c,b.x,b.y,2.8,7,'#5efaef87');oval(c,b.x,b.y,1.4,5.5,'#edffef')
    }
    for(const b of s.ebullets){
      oval(c,b.x,b.y,6,6,'#ff382e66');oval(c,b.x,b.y,3.7,3.7,'#ff443f','#320e27',1)
      oval(c,b.x,b.y,2,2,'#fffacd')
    }
    effectsPatrol(c,s)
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

  // Glute Nunray looks back over his shoulder. The crown and the embroidered
  // trousers settle at different rates after a landing.
  function nunray(c,x,y,k,lean,squash,t,boost=false,wobble=0){
    c.save();c.translate(x,y);c.scale(k,k);c.rotate(lean)
    c.lineCap=c.lineJoin='round'
    const gilt='#ffce66',rim='#311c36',leaf='#a7d36a'
    c.scale(1+squash,1-squash)
    c.translate(0,-11)
    if(boost)glow(c,0,-13,45,'#ffe063ac')
    // Mantle and shoulders.
    ink(c,'M-14 -3Q-19 -18 -6 -21Q4 -28 12 -16Q17 -9 12 0Z','#922e48',rim,1.6)
    ink(c,'M-15 -8Q-19 -14 -15 -18L-9 -19L-8 -13L-13 -9Z',gilt,rim,1.1)
    ink(c,'M4 -17Q13 -21 15 -10L10 -8Z','#f1a349',rim)
    ink(c,'M-6 -18L3 -24L11 -22L7 -12Z','#d95652',rim)
    ink(c,'M0 -19L10 -22',null,gilt,1.2)
    c.save();c.translate(-5,-24+Math.sin(t*3)*.42);c.rotate(-.11+lean*.4)
    // Ears and face.
    ink(c,'M-9 2L-15 -4L-8 -3M8 1L18 -5Q16 2 8 4',leaf,rim,1.45)
    ink(c,'M10 0L15 -2L11 1Z','#85605b',null)
    ink(c,'M-10 -3Q-9 -10 3 -8Q11 -7 10 1Q9 6 2 9Q-7 15 -9 6L-11 2Z',ramp(c,0,-5,0,11,['#e1f198','#9bc864','#608d52']),rim,1.65)
    ink(c,'M-8 6Q-4 8 3 4Q-1 11 -8 6Z','#402235',null)
    ink(c,'M-6 6.8Q-3 7 1 5.3L-1 7Z','#fff2bc',null)
    for(const [u,v,r] of [[-8,-1,2.95],[1,-.6,4.55]]){
      const blink=t%3.7>3.56
      oval(c,u,v,r,blink?.4:r*.87,'#fff3b3',rim,1.1)
      if(!blink){
        oval(c,u-1,v+.1,1.45,1.7,rim)
        oval(c,u-.6,v-.6,.48,.54,'#fff')
      }
    }
    ink(c,'M-5 -1L-9 3L-5 4L-3 2',leaf,rim,.94)
    ink(c,'M-10 -5L-5 -3M-2 -3Q3 -8 7 -4',null,rim,1.35)
    // Gold points and a single cut ruby.
    c.save();c.translate(0,-7);c.rotate(lean*.32+Math.sin(t*4)*.034)
    ink(c,'M-10 1L-13 -10L-6 -6L-5 -12L0 -6L4 -15L7 -6L13 -10L10 2Q0 -1 -10 1Z',gilt,rim,1.4)
    ink(c,'M-9 -1L-10 -6L-5 -3L-4 -8L0 -3L4 -10L6 -3L10 -6L9 0Z','#a7394c',null)
    ink(c,'M-10 1Q1 -2 10 2L11 5Q1 1 -11 4Z','#f6ac4c',rim,1.15)
    ink(c,'M-2 1L1 -2L4 1L1 4Z','#f34a6b',rim,.74)
    for(const [a,b] of [[-13,-10],[-5,-12],[4,-15],[13,-10]])oval(c,a,b,1.35,1.35,'#ffdf77',rim,.72)
    c.restore();c.restore()
    // Two independently sprung cushions in the royal uniform.
    for(const side of [-1,1]){
      c.save();c.scale(side,1)
      c.translate(0,side*(lean*4+Math.sin(t*5)*.22+wobble*1.85))
      c.scale(1+wobble*.054*side,1-wobble*.07*side)
      ink(c,'M0 -8Q8 -15 16 -8Q25 0 17 8Q10 15 0 9Q1 0 0 -8Z',ramp(c,0,-12,0,12,['#fb8960','#c64a4e','#7f253e','#481d38']),rim,1.8)
      ink(c,'M8 -10Q19 -4 12 10',null,'#6e263e',4.6)
      ink(c,'M8 -10Q19 -4 12 10',null,'#f9bd57',2.7)
      ink(c,'M6 -8Q11 -6 10 -2',null,'#ffb084',1.3)
      for(let j=0;j<4;j++)oval(c,14.6-.22*(j-2)**2,-4+j*3.5,.67,.65,'#9d4532')
      c.restore()
    }
    ink(c,'M-9 -10Q-4 -12 0 -8Q5 -12 10 -10Q3 -6 0 2Q-3 -6 -9 -10Z','#c94a4c',null)
    ink(c,'M0 8Q1 1 0 -4',null,rim,1.2)
    ink(c,'M-13 -11Q-12 -3 -17 -3Q-22 -5 -20 -9Q-20 -14 -13 -11Z',leaf,rim,1.3)
    ink(c,'M-18 -9L-19 -7M-16 -8L-17 -6',null,'#527041',.8)
    c.restore()
  }

  const calmCheeks=!!global.matchMedia?.('(prefers-reduced-motion:reduce)').matches
  const cheekArt=new WeakMap()
  const bouncePalettes=[
    ['#0b1e49','#416499','#fa9e8e','#ffdc9d','#655279'],
    ['#121231','#653276','#ce5766','#ffba63','#562749'],
    ['#132859','#116780','#72d1c2','#f4e2ab','#24587a'],
    ['#0c1035','#37286b','#8c69b5','#e2a0b3','#352958']
  ]
  function royalSky(c,zone){
    const pal=bouncePalettes[zone]
    c.fillStyle=ramp(c,0,0,0,480,pal.slice(0,4));c.fillRect(0,0,360,480)
    for(let i=0;i<96;i++){
      const x=(i*169)%360,y=(i*i*37+7*i)%263
      c.fillStyle='#fff1ca91';c.fillRect(x,y,1,1)
      if(i%11===0){c.fillRect(x-2,y,5,.9);c.fillRect(x,y-2,.9,5)}
    }
    c.save();c.translate(zone%2?101:247,154);c.rotate(-.32)
    glow(c,0,0,114,pal[3]+'7a')
    oval(c,0,0,50,50,ramp(c,0,-50,0,50,['#fff7cd',pal[3],pal[2]]))
    c.save();c.clip()
    for(let i=0;i<13;i++)oval(c,23*Math.cos(i*7),-40+i*7,13+i*3,2+i%3,'#ffe9c147')
    c.restore()
    ink(c,'M-87 -7C-117 14 118 12 87 -6C120 19 -120 18 -87 -7Z','#ffeec0af',null)
    c.restore()
    for(let j=0;j<3;j++){
      c.fillStyle=pal[4];c.globalAlpha=.23+j*.12
      for(let i=0;i<18;i++){
        const x=i*24-10,y=260+42*j+30*Math.cos(i*7.6+j)+Math.sin(i*31)*18
        c.beginPath();c.moveTo(x-56,480);c.lineTo(x-11,y+23);c.lineTo(x,y);c.lineTo(x+13,y+34);c.lineTo(x+62,480);c.fill()
      }
    }
    c.globalAlpha=1
    for(let j=0;j<7;j++){
      const y=364+j*20
      oval(c,180,y,300,7,ramp(c,0,y-5,0,y+5,[pal[2]+'09',pal[3]+'38']))
    }
  }
  function skyKeep(c,x,y,k){
    c.save();c.translate(x,y);c.scale(k,k)
    ink(c,'M-41 -3L-13 32L-4 23L4 41L11 13L23 17L39 -3Z','#383052','#31223f',1.3)
    ink(c,'M-31 0L-11 24L-17 0L7 -3L4 32L17 -4Z','#644767',null)
    oval(c,0,-4,41,8,'#f4bc8d','#42233e',1.5)
    for(const [u,h] of [[-21,20],[0,35],[21,19]]){
      c.fillStyle='#564265';c.fillRect(u-9,-h-4,18,h)
      c.fillStyle='#362952';c.fillRect(u+3,-h-4,6,h)
      c.fillStyle='#ffdc85';c.fillRect(u-4,-h+2,3,6)
      c.save();c.translate(u,-h-4)
      ink(c,'M-14 0Q-4 -6 0 -23Q3 -7 14 0Z','#277082','#302143',1.7)
      ink(c,'M-14 0L13 0',null,'#ffcb77',2)
      oval(c,0,-23,1.8,1.8,'#ffce71')
      if(h===35)ink(c,'M0 -22V-38Q9 -42 18 -35L10 -32L0 -33Z','#db5166','#402340',1)
      c.restore()
    }
    c.restore()
  }
  function bounceSky(c,s,title){
    const top=-s.camY,z=Math.floor(top/LEAP_ZONE_PX)%4
    let layers=cheekArt.get(c)
    if(!layers){layers=[];cheekArt.set(c,layers)}
    function plate(z){
      if(!layers[z])layers[z]=plateFor(c,360,480,b=>royalSky(b,z))
      c.drawImage(layers[z],0,0,360,480)
    }
    plate(z)
    const fade=(top%LEAP_ZONE_PX)/LEAP_ZONE_PX
    if(fade>.81){c.globalAlpha=(fade-.81)/.19;plate((z+1)%4);c.globalAlpha=1}
    const t=s.time
    for(let i=0;i<14;i++){
      const x=((i*193+t*(3+i%4))%550)-95,y=(i*37+top*.055)%480
      oval(c,x,y,33+i*3,3+i%5,'#fff4d52d')
      oval(c,x+11,y-4,16+i,6+i%4,'#fff4d520')
    }
    for(let j=0;j<3;j++){
      const x=[62,302,160][j],y=([347,255,463][j]+top*.16+3*Math.sin(1.4*t+j))%660-64
      c.globalAlpha=title?.95:.6;skyKeep(c,x,y,[.86,.57,.38][j]);c.globalAlpha=1
    }
  }

  function cushion(c,x,y,w,p,t){
    const crack=p.kind==='break',blue=p.kind==='move',age=t-(p.impact??-10)
    const pulse=age<.35?Math.sin(age*24)*Math.exp(-age*9):0
    c.save();c.translate(x+w/2,y+6*pulse)
    if(p.broken){c.globalAlpha=Math.max(0,1-p.brokenT*3);c.rotate(p.brokenT*2)}
    c.scale(w/80,1-pulse*.4)
    const col=crack?'#e58676':blue?'#56d4df':'#ffda86'
    ink(c,'M-39 6Q-7 2 39 6L28 16L10 16L0 23L-9 16H-28Z',blue?'#275184':'#733e54',outline,2)
    ink(c,'M-36 0Q-41 0 -41 6Q-40 12 -34 11H34Q42 11 41 5Q40 0 35 0Z',ramp(c,0,0,0,11,[col,blue?'#338dbb':crack?'#a34d55':'#c57b4c']),outline,1.7)
    ink(c,'M-35 2H34',null,'#fff4c0',1.4)
    if(crack)ink(c,'M-12 0L-3 5L-8 10L0 17M16 0L12 6L17 11',null,'#562239',2.6)
    else{
      ink(c,'M-10 1H10L6 10H-6Z','#fff4ca',null)
      ink(c,'M0 4L4 7L0 11L-4 7Z','#a24764',null)
      if(blue)ink(c,'M-28 6L-21 2V10ZM28 6L21 2V10Z','#174369',null)
    }
    c.restore()
    if(p.spring){
      c.save();c.translate(x+p.springX+8,y+1);c.scale(1,p.springT>0?.5:1)
      ink(c,'M-7 0L6 -3L-6 -7L7 -11',null,'#4b2531',4)
      ink(c,'M-7 0L6 -3L-6 -7L7 -11',null,'#ffdb7b',1.9)
      ink(c,'M-11 -14Q0 -22 11 -14V-10H-11Z','#ec496e',outline,1.5);c.restore()
    }
  }
  function paintLeap(c,s){
    bounceSky(c,s,false)
    const t=s.time,p=s.player,y=p.y+p.h-s.camY,x=p.x+p.w/2
    c.save();c.lineJoin=c.lineCap='round'
    for(const ledge of s.platforms){
      const ly=ledge.y-s.camY
      if(ly<-26||ly>515)continue
      if(ledge.w===s.w){
        c.fillStyle='#332854';c.fillRect(0,ly,360,40)
        c.fillStyle='#f9c16a';c.fillRect(0,ly,360,5)
        for(let u=0;u<360;u+=36)oval(c,u,ly+17,4,4,'#bf8659')
      }else cushion(c,ledge.x,ly,ledge.w,ledge,t)
    }
    for(const coin of s.coins){
      const cy=coin.y-s.camY,w=2+Math.abs(Math.cos(t*4+coin.y))*5
      glow(c,coin.x,cy,15,'#ffca5096')
      oval(c,coin.x,cy,w,8,'#e2993f','#6d3441',1.3)
      oval(c,coin.x,cy-1,w*.74,6,'#ffe07d')
      oval(c,coin.x,cy-2,w*.22,3,'#fffae1')
    }
    for(const bell of s.chimes){
      const u=bell.at?t-bell.at:0
      if(u>.32)continue
      c.save();c.translate(bell.x,bell.y-s.camY)
      c.globalAlpha=1-u/.32
      c.rotate(Math.sin(u*32)*.43)
      glow(c,0,0,17+u*98,'#ffc65dba')
      oval(c,0,5,2,3,'#ffc156',outline,1)
      ink(c,'M-8 4Q-5 1 -5 -3Q-5 -9 0 -9Q5 -9 5 -3Q5 1 8 4Z','#ffca66',outline,1.35)
      ink(c,'M-2 -6Q-4 -4 -3 1',null,'#fff9c7',1.6)
      c.restore()
    }
    function coronet(){
      ink(c,'M-10 -6L-5 -2L0 -9L5 -2L10 -6L8 5H-8Z','#ffc550',outline,1.5)
      ink(c,'M-8 2H8',null,'#fff7b5',2)
      oval(c,0,-2,1.7,2,'#be395b')
    }
    for(const o of s.orbs){
      c.save();c.translate(o.x,o.y-s.camY+Math.sin(t*4)*2)
      const col=o.kind==='heart'?'#ff8796':o.kind==='crown'?'#ffdf85':'#7efdef'
      glow(c,0,0,24,col+'88');oval(c,0,0,14,14,'#292545',col,1.7)
      if(o.kind==='heart')ink(c,'M0 8Q-13 -1 -7 -6Q-4 -9 0 -5Q4 -9 7 -6Q13 -1 0 8Z',col)
      else if(o.kind==='crown')coronet()
      else ink(c,'M0 -10L-7 2H-1L-3 10L7 -3H1L5 -10Z',col)
      c.restore()
    }
    for(const e of s.foes){
      c.save();c.translate(e.x,e.y-s.camY)
      for(const side of [-1,1]){
        c.save();c.scale(side,1);c.rotate(Math.sin(t*14+e.phase)*.34)
        ink(c,'M6 -4Q13 -13 23 -10L18 0L14 -1L12 6L6 5Z',e.wide?'#ea8464':'#9575c1')
        ink(c,'M10 -2L18 -7',null,'#ffdbb4',1);c.restore()
      }
      oval(c,0,0,12,11,'#4d365e',outline,1.8)
      ink(c,'M-11 -4Q-5 -10 0 -4Q5 -10 11 -4L8 4L0 8L-8 4Z','#261e3e')
      for(const dir of [-1,1])oval(c,dir*4,0,2,3,'#ffb866')
      ink(c,'M-3 3L0 7L3 3Z','#ef7853')
      c.restore()
    }
    for(const q of s.shots){
      c.save();c.translate(q.x,q.y-s.camY);c.rotate(Math.atan2(q.vx,-q.vy))
      glow(c,0,0,14,'#9dfffdd9');oval(c,0,0,3,7,'#fff7bb','#176980',1.4);c.restore()
    }
    if(s.spinner){
      const b=s.spinner
      c.save();c.translate(b.x,b.y-s.camY);c.rotate(t*13)
      glow(c,0,0,26,'#ffdd78bf')
      ink(c,'M-15 2Q-16 -11 -3 -15M15 -2Q16 11 3 15',null,'#fffaba',2)
      coronet();c.restore()
    }
    if(t<s.invuln)oval(c,x,y-17,23,26,'#fff1ab20','#fff1ab99',1.4)
    for(const f of s.traces){
      const u=(t-f.time)/.53,fy=f.y-s.camY
      c.globalAlpha=Math.max(0,1-u)
      if(f.kind!=='crack')oval(c,f.x,fy,10+u*34,3+u*6,'#fff7cc19',f.color,1.8)
      for(let i=0;i<7;i++){
        const dx=(i-3)*13*u,dy=-Math.sin(i*7.1+2)*12*u-60*u+u*u*85
        oval(c,f.x+dx,fy+dy,2.4-u,2.6-u,f.color)
      }
    }
    c.globalAlpha=1
    const dt=t-s.landed,lit=s.boost>t
    if(lit){
      glow(c,x,y,46,'#ffdd7c9e')
      for(let i=0;i<9;i++){
        const u=(t*2+i*.29)%1
        oval(c,x+Math.cos(i*41)*14,y+u*84,2.7*(1-u),6*(1-u),'#fff49ccc')
      }
    }
    const squish=dt<.31?.43*Math.cos(dt*23)*Math.exp(-dt*8):-Math.min(.1,Math.abs(p.vy)*.00016)
    const lean=p.vx*.00056+Math.sin(t*4)*.024
    const wobble=dt<.57&&!calmCheeks?Math.sin(dt*36)*Math.exp(-dt*6.7)*(lit?1.62:1):0
    nunray(c,x,y,.84,lean,squish,t,lit,wobble)
    if(s.rescue)oval(c,x,y+3,15,3,'#73edff55','#b7ffff',1.3)
    if(x<17||x>343)nunray(c,x+(x<17?360:-360),y,.84,lean,squish,t,lit)
    if(s.message?.until>t){
      c.font='bold 16px Georgia,serif';c.textAlign='center';c.fillStyle='#fff1c0'
      c.shadowColor='#10102a';c.shadowBlur=5;c.fillText(s.message.text,180,42)
    }
    c.restore()
  }

  function cheekAudio(kind,n){
    if(typeof sfxOn!=='function'||!sfxOn()||typeof ensureAudio!=='function')return
    const ac=ensureAudio()
    if(!ac||ac.state!=='running')return
    const play=(from,to,duration,vol,delay=0,wave='sine')=>{
      const start=ac.currentTime+delay,o=ac.createOscillator(),gain=ac.createGain()
      o.type=wave;o.frequency.setValueAtTime(from,start)
      o.frequency.exponentialRampToValueAtTime(to,start+duration)
      gain.gain.setValueAtTime(.0001,start)
      gain.gain.linearRampToValueAtTime(vol,start+.009)
      gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
      o.connect(gain).connect(sfxOut(ac));o.start(start);o.stop(start+duration+.01)
    }
    if(kind==='radar'){play(650,630,.18,.049);play(650,630,.16,.039,.21);return}
    if(kind==='shot'){play(760,295,.098,.029,0,'triangle');return}
    if(kind==='hit'||kind==='spin'||kind==='stomp'){
      play(325,76,.185,.094,0,'triangle');play(kind==='spin'?987:655,438,.15,.05,.021);return
    }
    if(kind==='equip'||kind==='pickup'){
      const base=kind==='equip'?440:587
      ;[1,1.25,1.5].forEach((m,i)=>play(base*m*.97,base*m,.26,.058,.053*i));return
    }
    if(kind==='chime'){
      const f=293.66*2**([4,7,12,14,19][n]/12)
      play(f,f,.38,.036);play(f*2.01,f*2,.21,.011);return
    }
    if(kind==='crack'){play(180,53,.12,.042,0,'triangle');return}
    const note=220*2**([0,2,4,7,9,12,14,16][(n||0)%8]/12)
    if(kind==='coin'){play(note*2,note*2,.185,.032);play(note*3,note*3,.13,.015,.057);return}
    play(214,86,.135,.125)
    play(258,kind==='centre'?620:470,.139,.088,.01,'triangle')
    play(note*.67,note,.225,.042,.024,'triangle')
    if(kind==='centre')play(note*1.5,note*2,.27,.03,.064)
    if(['spring','rescue','royal'].includes(kind)){
      const notes=kind==='royal'?[0]:[0,7,12]
      notes.forEach((v,i)=>{const f=293.66*2**(v/12);play(f*.985,f,.32,.038,i*.055,'triangle')})
    }
  }

  /* Canvas painter — bronze/parchment on ink-navy, no neon.
   * MERGE: paintFlyer(ctx, s) beside paintPong/paintSnake. */
  // Cache gradients for this canvas size, not on the animation hot path.
  var FLY_SKIES = new WeakMap();
  function dockTowers(c,near){
    c.fillStyle=near?'#161932':'#323452';c.fillRect(0,144,360,55);
    for(let i=0;i<8;i++){
      c.save();c.translate(23+i*45,near?127+i*11%23:62+(i*29%54))
      if(!near){
        ink(c,'M-24 8H24V115H-24Z','#414668')
        ink(c,'M-24 10L-17 -2L-8 -8L0 -23L7 -9L18 -1L24 10Z','#296074')
        ink(c,'M-24 10L-16 -3L0 -23L-5 2L4 10Z','#438889',null)
        ink(c,'M-23 10H24M0 -23V-33',null,'#efb378',1.5)
        ink(c,'M0 -32L12 -28L0 -26Z','#e27b5b',null)
        for(let k=-1;k<=1;k++){
          c.save();c.translate(k*13,20)
          ink(c,'M-3 10V0Q0 -7 3 0V10Z',(i+k)%3?'#ffcb84':'#181e40','#272442',1.8)
          c.restore()
        }
      }else{
        ink(c,'M-25 4L-7 -8H21V51H-25Z','#25203d')
        ink(c,'M-23 6L-8 -5H21',null,'#ba7160',1.5)
        if(i%2===0)ink(c,'M-4 -8L-2 -42H11L14 -8Z M-4 -41V-47H14V-41Z','#26233d')
        c.fillStyle='#efab67'
        for(let j=0;j<4;j++)c.fillRect(-18+j*10,13,6,3)
      }
      c.restore()
    }
  }
  function paintFlightSky(ctx,w,h,floorY,distance){
    let p=FLY_SKIES.get(ctx)
    if(!p){
      p={sky:plateFor(ctx,360,480,c=>firmament(c,false)),far:plateFor(ctx,360,180,c=>dockTowers(c,false)),near:plateFor(ctx,360,180,c=>dockTowers(c,true))}
      FLY_SKIES.set(ctx,p)
    }
    ctx.drawImage(p.sky,0,0,w,h)
    for(let i=0;i<2;i++){
      const x=-(distance*(i?.38:.16)%w),art=i?p.near:p.far
      ctx.drawImage(art,x,floorY-180,w+.5,180);ctx.drawImage(art,x+w,floorY-180,w+.5,180)
    }
  }
  let dispatchAtlas
  function warmAtlas(){
    if(dispatchAtlas||typeof Image==='undefined')return
    dispatchAtlas=new Image()
    dispatchAtlas.src='/assets/board-invention.png'
  }
  function chute(c,x,y,k,angle,open,team='#ff7658'){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(k,k)
    if(open>0){
      c.save();c.translate(0,-4);c.scale(open,.37+.63*open)
      ink(c,'M-15 -17L-3 1M15 -17L3 1M-6 -17L0 1M6 -17L0 1',null,'#fff0c1',1)
      ink(c,'M-17 -15Q-16 -31 0 -31Q16 -31 17 -15Q12 -19 7 -15Q0 -19 -7 -15Q-12 -19 -17 -15Z',team,outline,1.5)
      ink(c,'M-7 -15Q-6 -28 0 -31Q6 -28 7 -15Q0 -19 -7 -15Z','#fff0bf',outline,.9)
      ink(c,'M-13 -22Q-11 -27 -6 -28',null,'#ffd387',1.3)
      c.restore()
    }
    ink(c,'M-3 4L-5 10M3 4L5 10M-3 1L-7 -5M3 1L7 -5',null,outline,3)
    ink(c,'M-4 -1H4L3 6H-3Z',team,outline,1.4)
    oval(c,0,-4,5.5,5,'#f7bd70',outline,1.3)
    ink(c,'M-5 -4Q0 -8 5 -4V-2H-5Z','#172842',outline,.9)
    oval(c,-1,-4,.9,1.2,'#87fff2');oval(c,2,-4,.9,1.2,'#87fff2')
    c.restore()
  }
  function paintDelivery(c,s){
    const {w,h,time:t,x,y}=s
    c.save();c.lineJoin=c.lineCap='round'
    paintFlightSky(c,w,405,295,s.distance)
    c.fillStyle=ramp(c,0,200,0,286,['#101c3700','#11182a88']);c.fillRect(0,200,w,86)
    if(y>207&&x<w&&s.started){
      c.fillStyle=ramp(c,0,205,0,282,['#ff584500','#ed544b9c']);c.fillRect(0,205,w,80)
    }
    c.fillStyle='#0a2b41';c.fillRect(0,286,w,194)
    if(dispatchAtlas?.naturalWidth){
      c.drawImage(dispatchAtlas,0,DZmap.top,1000,DZmap.span,0,286,w,194)
      c.fillStyle='#07153361';c.fillRect(0,286,w,194)
    }else{
      // Low-bandwidth fallback. Targets keep their exact board coordinates.
      for(const [path,col] of [
        ['M6 309L33 303L107 324L91 368L45 401L7 362Z','#b9703d'],
        ['M55 401L91 400L109 439L64 478Z','#268475'],
        ['M111 359L177 353L221 409L182 468L145 422L111 407Z','#a34e43'],
        ['M129 338L213 301L339 305L304 374L240 401L209 351L160 365Z','#408066'],
        ['M280 414L325 409L350 448L299 455Z','#72508c']])ink(c,path,col)
    }
    c.fillStyle='#ffce80';c.fillRect(0,285,w,2)
    c.textAlign='center';c.font='bold 13px Georgia,serif'
    for(const stop of s.stops){
      const pending=stop.status==='ahead',held=stop.status==='held',lost=stop.status==='missed'
      const col=held?'#7affbf':lost?'#ff8f7f':stop===s.next?'#ffe28f':'#b3deff'
      const r=stop===s.next?11+2*Math.sin(t*4):10
      if(!lost)glow(c,stop.x,stop.y,26,col+'74')
      oval(c,stop.x,stop.y,r,r,'#0a132bd9',col,1.9)
      if(pending&&stop===s.next)oval(c,stop.x,stop.y,r+4,r+4,'#ffee5507','#fff8b683',1.2)
      c.fillStyle=col;c.fillText(lost?'×':held?'✓':String(s.stops.indexOf(stop)+1),stop.x,stop.y+4)
      if(held&&t-stop.landed<1){
        c.shadowBlur=4;c.shadowColor='#01051b'
        c.fillText('+'+stop.points,stop.x,stop.y-17-(t-stop.landed)*17);c.shadowBlur=0
      }
    }
    if(s.next){
      const goal=s.next
      const beam=s.ready?'#ffdf85':'#fff1b058'
      c.strokeStyle=beam;c.lineWidth=s.ready?1.7:1;c.setLineDash([4,6])
      c.beginPath();c.moveTo(goal.x,65);c.lineTo(goal.x,goal.y-17);c.stroke();c.setLineDash([])
      c.fillStyle=s.ready?'#ffd67b42':'#f7f2cf19'
      c.fillRect(goal.x-s.margin,278,2*s.margin,7)
      if(s.ready)glow(c,goal.x,278,29,'#ffdc6a85')
    }
    if(s.radar&&!s.radar.done){
      const r=s.radar,quiet=s.throttle<=.65
      const col=quiet?'#87ffce':'#ff8268'
      c.save();c.translate(r.x,283)
      c.fillStyle=col+'21';c.fillRect(-r.half,-244,2*r.half,244)
      c.strokeStyle=col;c.lineWidth=1.25
      c.setLineDash([3,5]);c.strokeRect(-r.half,-244,2*r.half,244);c.setLineDash([])
      const sweep=r.half*Math.sin(t*4)
      c.beginPath();c.moveTo(0,0);c.lineTo(sweep,-244);c.stroke()
      ink(c,'M-8 1L0 -20L8 1ZM-5 -6H5',null,outline,3)
      oval(c,0,-20,4,4,col,outline)
      for(const radius of [9,14]){
        c.beginPath();c.arc(0,-20,radius,-2.6,-.54);c.stroke()
      }
      if(r.lock>0){c.fillStyle='#ff6a52';c.fillRect(-17,-241,34*r.lock/.42,4)}
      c.restore()
    }
    if(s.x<380&&!s.wait){
      for(let i=1;i<7;i++)oval(c,x-i*8,y+i*.8+2*Math.sin(i+t*4),1+i*.54,1+i*.29,'#ffffdc5d')
      c.save();c.translate(x,y);c.scale(1.34,1.34)
      if(s.grace>t)c.globalAlpha=.63+.32*Math.cos(t*18)
      paintPlane(c,0,0,s.vy,s.distance,false);c.restore()
    }
    for(const d of s.drops){
      const age=t-d.start,u=clamp(age/d.span,0,1),sway=Math.sin(u*Math.PI)
      const px=d.fromX+(d.t.x-d.fromX)*u+Math.sin(u*8)*sway*12
      const py=d.fromY+(d.t.y-11-d.fromY)*u
      c.globalAlpha=1-clamp((age-d.span)/.38,0,1)
      chute(c,px,py,1.05,sway*Math.sin(8*u)*.18,Math.min(1,age*4,Math.max(0,(d.span-age)*6)))
      c.globalAlpha=1
    }
    const label=s.warning?(s.slow?'Stay slow  ·  Radar':'Radar  ·  Hold Slow'):s.ready?'Drop  ·  '+s.next.name:t<s.until?s.label:s.next?'Next  ·  '+s.next.name:'Heading home'
    c.font='bold 16px Georgia,serif';c.textAlign='center'
    const span=c.measureText(label).width/2+16
    c.fillStyle=s.ready?'#ffe09f':'#0d1731dd'
    c.beginPath();c.roundRect(180-span,7,span*2,28,14);c.fill()
    c.fillStyle=s.ready?'#11203d':'#ffe4a1';c.fillText(label,180,26)
    c.restore()
  }
  function paintFlyer(ctx, s) {
    if(s.mode==='delivery')return paintDelivery(ctx,s)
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
    // Scrolling steel skyway
    ctx.fillStyle = '#18213a';
    ctx.fillRect(0, floorY, w, d.floorH);
    ctx.fillStyle = '#64b9ae';
    ctx.fillRect(0, floorY, w, 3);
    ctx.strokeStyle = 'rgba(212,175,55,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([14, 12]);
    ctx.lineDashOffset = s.distance % 26;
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

  function paintStack(c,x,y,len,isTop,distance,dispatch){
    c.save();c.translate(x,isTop?y+len:y);if(isTop)c.scale(1,-1)
    c.beginPath();c.rect(-3,0,60,len);c.clip()
    c.fillStyle=ramp(c,0,0,54,0,['#192441','#39737b','#214258','#192342','#161530'])
    c.fillRect(0,0,54,len)
    c.fillStyle=outline;c.fillRect(0,0,2,len);c.fillRect(51,0,3,len)
    c.fillStyle='#f0ab70';c.fillRect(2,0,1.6,len)
    c.fillStyle='#10132f77';c.fillRect(39,0,6,len);c.fillRect(10,0,3,len)
    for(let i=54;i<len;i+=66){
      c.save();c.translate(0,i)
      ink(c,'M0 0H54V8H0Z','#92554a')
      ink(c,'M2 1H50M5 4H8M45 4H48',null,'#ffc077',1.5)
      ink(c,'M20 -10V-26L27 -33L34 -26V-10Z','#101731','#578890',1)
      c.fillStyle=dispatch?'#7eefe4':'#ffc87b';c.fillRect(24,-23,2,10);c.fillRect(28,-23,2,10)
      c.restore()
    }
    ink(c,'M0 1H54L56 6V15L50 20H4L-2 15V6Z','#995040',outline,2)
    ink(c,'M0 2H54V7H0Z',dispatch?'#83fff3':'#ffdb86')
    ink(c,'M0 9H54V14H0Z','#d5854e',null)
    for(const j of [5,14,40,49])oval(c,j,12,1.9,1.9,'#ffcf7f',outline)
    ink(c,'M17 11L27 3L37 11L27 23Z','#ffcb78')
    ink(c,'M21 11L27 6L33 11L27 18Z',dispatch?'#4feae8':'#35445a')
    c.restore()
  }
  function paintCog(c,x,y,r){
    c.save();c.translate(x,y);oval(c,0,0,15,15,'#ffde7650')
    ink(c,'M-3 -12H3L4 -9L7 -8L9 -9L12 -5L9 -2V2L12 5L9 9L6 8L3 10L2 12H-2L-4 9L-7 8L-9 9L-12 5L-9 2V-2L-12 -5L-9 -9L-6 -8L-4 -9Z','#ffc34b')
    oval(c,0,0,7.4,7.4,'#e88935','#fff2a0',1.6);oval(c,0,0,3.7,3.7,'#402638','#9f5434')
    c.restore()
  }
  function paintPlane(c,x,y,vy,distance,over){
    c.save();c.translate(x,y);c.rotate(clamp(vy/560,-.62,1)*.4)
    const wave=Math.sin(distance*.11)
    c.save();c.translate(-7,-6);c.rotate(wave*.11)
    ink(c,'M2 2Q-6 -5 -14 -1L-22 -3L-19 1L-21 3Q-13 5 -8 2L0 5Z','#e85137',outline,1)
    c.restore()
    ink(c,'M-13 -3L-19 -10L-22 -9L-19 1L-14 4L-10 0Z','#e9773f')
    ink(c,'M-10 -3Q-9 -15 1 -14Q11 -13 9 -2Z','#ffcc7e')
    ink(c,'M-6 -6Q-6 -12 3 -11Q9 -11 8 -4L4 -1H-3Z','#152e43',outline,1)
    c.fillStyle='#98ffea';c.fillRect(0,-8,1.7,3.6);c.fillRect(4,-8,1.7,3.6)
    ink(c,'M-19 0Q-17 -4 -9 -3L6 -2L9 -6H14Q20 -2 15 6Q1 12 -19 2Z','#f99c46',outline,1.8)
    ink(c,'M-17 0L7 1L11 -3L12 1L8 5Z','#fff1bf',null)
    ink(c,'M9 -5H14V6H9Z','#ca4c36')
    ink(c,'M-1 2L8 3L-4 13L-10 12Z','#f9cf83')
    ink(c,'M-6 8L0 9L-3 12H-8Z','#da4b32',null)
    ink(c,'M-17 1L-21 4L-12 3L-10 1Z','#fff0bb',outline,1)
    const spin=over?6:Math.sin(distance*.24)*11
    oval(c,18,0,2,Math.max(1,Math.abs(spin)),'#fff6cdcd',outline,.65)
    oval(c,18,0,2.8,2.8,'#ffcb66',outline,1.2)
    c.restore()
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
        BEST_KEYS.concat(['dash2','groovin-glute','astroknight','gloopslide','gloopdefense']).forEach(function(k){if(latest.played&&latest.played[k]===true)discovered[k]=true;});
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
    var noticeCopy=el(doc, 'span', '', 'New in the Arcade · GloopSlide and Gloop’s Tower Defense');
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
     ['siege', 'STARFALL PATROL', 'Break the fleet. Charge your Nova.'],
     ['dash', 'CAMEL DASH', 'Outrun the warden. Leap the stacks, duck the banners.'],
     ['leap', "CHEEK BOUNCE", 'Land on the beat with Glute Nunray.'],
     ['flyer', 'INVENTION: TROOP DELIVERY', 'Fly the route and reinforce three territories.']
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
    var d2Source='/arcade/camel-dash-2/index.html?v=0180a4224e5f';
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
      var d2Name=el(doc,'span','wbwa-cab-name','CAMEL DASH 2: THE HEAT');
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
      d2Frame=el(doc,'iframe');d2Frame.title='CAMEL DASH 2: THE HEAT';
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

    const lumaGames={
      gloopslide:{name:'GloopSlide',url:'/arcade/gloop/slide.aa999f350756.html',desc:'Race the Shadow Horde over the hills.'},
      gloopdefense:{name:'Gloop’s Tower Defense',url:'/arcade/gloop/defense.947b98884749.html',desc:'Build towers. Protect the gate.'}
    }
    for(const [key,game] of Object.entries(lumaGames)){
      const b=game.button=el(doc,'button','wbwa-cab')
      b.type='button';b.dataset.cab=b.dataset.ab=b.dataset.discover=key
      const caption=el(doc,'span'),title=el(doc,'span','wbwa-cab-name',game.name.toUpperCase())
      cabNewBadges[key]=el(doc,'span','wbwa-new-badge','NEW')
      title.appendChild(cabNewBadges[key]);caption.appendChild(title)
      caption.appendChild(el(doc,'span','wbwa-cab-desc',game.desc))
      b.appendChild(caption);b.addEventListener('click',()=>openGg(key));cabList.appendChild(b)
    }
    var ggDialog=null,ggFrame=null,venueKey='groovin-glute';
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
      if(lumaGames[venueKey]&&ggFrame&&e.origin===global.location.origin&&e.source===ggFrame.contentWindow){
        if(e.data==='wbw-gloop-start')markPlayed(venueKey);
        if(e.data==='wbw-gloop-exit')closeGg(true);
        return;
      }
      if(ggFrame&&e.origin===global.location.origin&&e.source===ggFrame.contentWindow&&e.data==='wbw-gg-run-started')markPlayed('groovin-glute');
    }
    function closeGg(restore){
      if(!ggDialog)return;
      var d=ggDialog,f=ggFrame;ggDialog=ggFrame=null;
      global.removeEventListener('message',ggStarted);
      if(f)f.remove();
      if(d.open)d.close();d.remove();
      if(restore){try{(lumaGames[venueKey]?.button||ggButton).focus({preventScroll:true});}catch(_){}try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', null); } catch (e) { }}
    }
    function openGg(key){
      if(destroyed||ggDialog)return;
      venueKey=Object.hasOwn(lumaGames,key)?key:'groovin-glute'
      const game=lumaGames[venueKey],title=game?.name||'Groovin’ Glute'
      const sound=typeof global.feelSoundOn==='function'&&global.feelSoundOn()
      const src=game?game.url+'?sound='+(sound?'1':'0'):ggSource
      var d=el(doc,'dialog','wbwa-gg-venue'),f=el(doc,'iframe'),back=el(doc,'button','wbwa-hud-btn','×');
      if(typeof d.showModal!=='function'){global.location.assign(src);return;}
      closeD2(true);pauseGame();
      ggDialog=d;ggFrame=f;d.setAttribute('aria-label',title);
      d.style.cssText='position:fixed;inset:0;margin:0;border:0;padding:0;width:100%;height:100%;max-width:none;max-height:none;overflow:hidden;background:#0a070e;color:#ffeac3';
      f.title=title;f.style.cssText='width:100%;height:100%;display:block;border:0';
      back.type='button';back.setAttribute('aria-label','Back to Arcade');
      back.style.cssText='position:absolute;top:max(4px,env(safe-area-inset-top,0px));right:max(4px,env(safe-area-inset-right,0px));width:44px;height:44px;min-width:44px;margin:0;padding:0;font:800 25px/1 system-ui;background:#16101d;color:#ffeacf;border:1px solid #dbaa76;border-radius:8px;touch-action:manipulation';
      back.addEventListener('click',function(){closeGg(true);});
      d.addEventListener('cancel',function(e){e.preventDefault();closeGg(true);});
      d.addEventListener('close',function(){if(ggDialog===d)closeGg(true);});
      global.addEventListener('message',ggStarted);
      f.src=src;d.appendChild(f);if(!game)d.appendChild(back);doc.body.appendChild(d);
      try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade',venueKey); } catch (e) { }
      try {d.showModal();(game?f:back).focus({preventScroll:true});}
      catch(_){closeGg(false);global.location.assign(src);}
    }

    // Keep the original cabinet and handlers so pins, bests and direct launches survive.
    const archive = el(doc, 'button', 'wbwa-archive');
    archive.type = 'button';
    archive.setAttribute('aria-expanded','false');
    cabButtons.dash.id = 'wbwa-dash-original';
    archive.setAttribute('aria-controls',cabButtons.dash.id);
    archive.innerHTML='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 4h18v5H3zM5 9v11h14V9m-10 4h6"/></svg>Archive';
    archive.addEventListener('click',function(){
      const open = cabList.classList.toggle('archive-open');
      archive.setAttribute('aria-expanded',String(open));
      if(open) picker.scrollTop = picker.scrollHeight;
    });
    cabList.appendChild(archive);
    style.textContent += `
    #arcade-mount .wbwa-archive{
      order:90;grid-column:1/-1;display:flex;align-items:center;gap:10px;justify-content:flex-start;
      min-height:48px;width:100%;margin:5px 0;padding:10px 15px;font:700 16px/1.25 Cinzel,serif;
      color:#ffe2a5;background:linear-gradient(#233653,#132139);border:1px solid #a88450;
      border-radius:9px;box-shadow:inset 0 1px #fff2;cursor:pointer}
    #arcade-mount .wbwa-archive:after{content:"";margin-left:auto;width:16px;height:11px;
      background:currentColor;clip-path:polygon(0 0,50% 42%,100% 0,50% 100%)}
    #arcade-mount .wbwa-archive[aria-expanded=true]:after{transform:rotate(180deg)}
    #arcade-mount .wbwa-cabinets>:is([data-discover=dash],.hb-tile-wrap:has(>[data-discover=dash])){order:91;grid-column:1!important}
    #arcade-mount .wbwa-cabinets:not(.archive-open)>:is([data-discover=dash],.hb-tile-wrap:has(>[data-discover=dash])){display:none!important}
    `;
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
    // A second finger doesn't synthesize click while the primary one is held.
    // Claim each contact on press. Keep keyboard and assistive clicks available.
    function pressAction(btn,action){
      if(!global.PointerEvent){btn.onclick=action;return}
      btn.addEventListener('pointerdown',e=>{
        if(e.button!==0||btn.disabled)return
        e.preventDefault()
        action()
      })
      btn.addEventListener('click',e=>{if(!e.detail&&!e.pointerType)action()})
    }
    const airGroup=el(doc,'div','wbwa-tgroup supply-bar')
    const flyUp=tbtn('lift-flight','Climb'),parachute=tbtn('dispatch-troop','Drop')
    const slowBtn=tbtn('radar-slow','Slow')
    bindHold(slowBtn,()=>{if(session?.state==='playing'&&session.sim.drop)session.sim.slow=true},()=>{if(session?.sim.drop)session.sim.slow=false})
    airGroup.append(flyUp,slowBtn,parachute);touchbar.appendChild(airGroup)
    pressAction(flyUp,()=>{if(session?.state==='playing'&&session.cab==='flyer')session.sim.flap();focusRoot()})
    pressAction(parachute,()=>{if(session?.state==='playing'&&session.cab==='flyer')session.sim.drop?.();focusRoot()})
    // Maze: a thumb d-pad (swipe on the field works too).
    var padGroup = el(doc, 'div', 'wbwa-tgroup wbwa-pad');
    var padUp = tbtn('wbwa-pad-up', '▲'), padLeft = tbtn('wbwa-pad-left', '◀'),
        padRight = tbtn('wbwa-pad-right', '▶'), padDown = tbtn('wbwa-pad-down', '▼');
    padGroup.appendChild(padUp); padGroup.appendChild(padLeft);
    padGroup.appendChild(padRight); padGroup.appendChild(padDown);
    touchbar.appendChild(padGroup);
    // Siege: hold to fire by hand + the auto-fire toggle.
    var siegeGroup = el(doc, 'div', 'wbwa-tgroup wbwa-firebar');
    var autoBtn = tbtn('', 'AUTO: ON');
    var growA = el(doc, 'span', 'wbwa-grow');
    var fireBtn = tbtn('wbwa-fire', 'FIRE');
    siegeGroup.appendChild(autoBtn); var novaBtn=tbtn('wbwa-nova','NOVA')
    novaBtn.addEventListener('click',()=>{if(session?.cab==='siege'&&session.state==='playing')session.sim.nova();focusRoot()})
    siegeGroup.appendChild(novaBtn); siegeGroup.appendChild(fireBtn);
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
    leapGroup.classList.add('glute-bar')
    const rapidBtn=tbtn('rapid-shot','Rapid 0'),spinBtn=tbtn('spin-shot','Crown 0')
    for(const [b,kind] of [[rapidBtn,'rapid'],[spinBtn,'crown']]){
      pressAction(b,()=>{if(session?.cab==='leap'&&session.state==='playing')session.sim.deploy(kind);focusRoot()})
    }
    var tiltBtn = tbtn('', 'TILT: OFF');
    leapGroup.appendChild(leapLeft); leapGroup.appendChild(leapRight);
    leapGroup.append(rapidBtn,spinBtn);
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
    var tiltOn = false; // CHEEK BOUNCE phone-tilt steering, armed by its TILT button

    function refreshPicker() {
      astroBadge.hidden=!!discovered.astroknight;for(const k in lumaGames)cabNewBadges[k].hidden=!!discovered[k];
      Object.keys(cabBestLabels).forEach(function (k) {
        if (cabBestLabels[k]) cabBestLabels[k].textContent = 'BEST ' + bests[k];
        cabNewBadges[k].hidden = !!discovered[k] || bests[k] > 0;
      });
      cabNewBadges['groovin-glute'].hidden=!!discovered['groovin-glute'];
      if(cabNewBadges.dash2)cabNewBadges.dash2.hidden=!!discovered.dash2;
      notice.hidden = noticeSeen || (discovered.gloopslide && discovered.gloopdefense);
    }
    refreshPicker();

    function showOverlay(title, body, btnText) {
      pauseTilt.hidden=true;ovTitle.textContent = title;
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
        const sub=s.fruit?(s.festive?'Gift ':'Chest ')+Math.ceil(s.fruitT)+'s':s.shield?'Shield':s.dotsLeft+' left'
        scoreSub.textContent=s.level+' · '+s.room+' · '+sub
      } else if (cab === 'siege') {
        scoreMain.textContent = 'SCORE ' + s.score + ' · LIVES ' + Math.max(0, s.lives);
        scoreSub.textContent = 'WAVE ' + s.wave + ' · BEST ' + bests.siege;
        const label=s.charge===NOVA_COST?'NOVA!':'NOVA '+Math.floor(s.charge*100/NOVA_COST)+'%'
        if(novaBtn.textContent!==label){novaBtn.textContent=label;novaBtn.disabled=s.charge<NOVA_COST}
      } else if (cab === 'knight') {
        scoreMain.textContent = 'SCORE ' + s.score + ' · LIVES ' + Math.max(0, s.lives);
        scoreSub.textContent = 'FIELD ' + s.level + ' OF 3 · BEST ' + bests.knight;
      } else if (cab === 'dash') {
        scoreMain.textContent = 'SCORE ' + s.score;
        scoreSub.textContent = 'SPOILS ' + s.spoilsGot + ' · BEST ' + bests.dash;
      } else if (cab === 'leap') {
        scoreMain.textContent=s.height+' M · '+(s.rescue?'SAVE':s.gold%5+'/5')+' · ♥ '+(1+s.lives)
        const paintPower=(btn,label,kind,active)=>{
          const txt=label+' '+(active||s.charges[kind])
          if(btn.textContent!==txt)btn.textContent=txt
          btn.disabled=!!active||!s.charges[kind]
          btn.classList.toggle('active-power',!!active)
        }
        paintPower(rapidBtn,'Rapid','rapid',s.rapidUntil>s.time?Math.ceil(s.rapidUntil-s.time)+'s':'')
        paintPower(spinBtn,'Crown','crown',s.spinner?(2-s.spinner.hits)+'×':'')
        scoreSub.textContent='SCORE '+s.score+(s.centers?' · '+s.centers+'/3 CENTERS':' · BEST '+bests.leap);
      } else if(s.drop){
        scoreMain.textContent='Round '+s.round+' · '+s.score
        scoreSub.textContent='Hull '+s.lives+'/3 · Landed '+s.onBoard+'/3'
        slowBtn.classList.toggle('ready',!!s.slow||!!s.warning)
        slowBtn.setAttribute('aria-pressed',String(s.slow))
        const armed=!!s.ready&&!s.over
        if(armed!==parachute.classList.contains('ready')){
          parachute.classList.toggle('ready',armed)
          parachute.textContent=armed?'Drop now':'Drop'
        }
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
      if(cab==='leap')stopSensor()
      session.state = 'over';
      stopLoop();
      const recordKey=session.sim.drop?'delivery':cab
      var isBest = score > bests[recordKey];
      if (isBest) { bests[recordKey] = score; saveBests(store, storageKey, bests); refreshPicker(); }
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
        showOverlay('PATROL LOST',
          'Wave '+session.sim.wave+' · Score '+score+' · Best streak '+session.sim.longest+'.' +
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
        showOverlay('BACK TO EARTH',
          'Glute climbed ' + session.sim.height + ' metres through the worlds and gathered ' +
          session.sim.gold + ' gold. Longest streak: ' + session.sim.bestChain + '. Score ' + score + '.' +
          (isBest ? ' A new personal best.' : ' Best: ' + bests.leap + '.'),
          'PLAY AGAIN');
      } else {
        if(session.sim.drop){
          const q=session.sim
          showOverlay('Route complete','Round '+q.round+' · '+q.delivered+' landed · '+q.score+' points. Best '+bests.delivery+'.','Fly Again')
          return
        }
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
      if(session.titlePage){briefing(true);focusRoot();return}
      closeTitle()
      if(session.cab==='leap'){
        session.sim.audio=cheekAudio
        session.sim.tiltOn=tiltOn
        if(typeof sfxOn==='function'&&sfxOn())ensureAudio()
        cheekAudio('bounce',1)
      }
      if(session.cab==='maze'){
        session.sim.audio=patrolAudio
        if(typeof sfxOn==='function'&&sfxOn())ensureAudio()
        patrolAudio('open')
      }
      if(session.cab==='siege'){
        session.sim.audio=patrolAudio
        if(typeof sfxOn==='function'&&sfxOn())ensureAudio()
        patrolAudio('wave')
      }
      if (session.state === 'ready') markPlayed(session.cab);
      if (session.state === 'over') session.sim.reset();
      session.state = 'playing';
      if(session.cab==='leap'){syncTiltUI();beginSensor()}
      if(session.sim.drop){
        session.sim.audio=cheekAudio
        if(typeof sfxOn==='function'&&sfxOn())ensureAudio()
      }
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
      session.state = 'paused';if(session.sim.drop)session.sim.slow=false
      if(session.cab==='leap'){
        stopSensor();gesture=null;session.keysDown={};session.sim.input.left=session.sim.input.right=false;session.sim.setTargetX(null)
      }
      if(session.cab==='siege'){
        session.keysDown={};session.sim.setTarget(null);session.sim.setKeys(0,0);session.sim.setManualFire(false)
      }
      stopLoop();
      showOverlay('PAUSED', '', 'RESUME');syncTiltUI()
    }

    function resumeGame() {
      if (!session || session.state !== 'paused') return;
      session.state = 'playing';
      if(session.cab==='leap'){syncTiltUI();beginSensor()}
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
        body: 'Clear the gold in four vaults. Lanterns let you chase hunters. Grab the timed chest for a shield that blocks one hit.',
        hint: 'Swipe or tap the arrows to turn. Blue arches take you across the room.'
      },
      siege: {
        title: 'STARFALL PATROL',
        body: 'Start with a single cannon. Catch your first shield in wave two. Clear flagship waves 3, 6 and 9 to fire faster for the rest of the run.',
        hint: 'Drag or use arrows to steer. Hold Fire or Space for manual shots. Tap Nova or press N to blast the fleet.'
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
        title: "CHEEK BOUNCE",
        body: 'Drag to steer. Tap to shoot or bounce on sentries. Three center landings trigger Crown Rush. Five coins earn a rescue.',
        hint: 'Hearts save a fall. Tap Rapid for six seconds of fire or Crown to strike two sentries.'
      },
      flyer: {
        title: 'INVENTION: TROOP DELIVERY',
        body: 'Three drops per round. Reach two targets to protect your plane. Land all three for a repair and 100 bonus points.',
        hint: 'Tap to climb. Drop on gold. From round two, hold Slow through radar for 75 points. Keys: Space, D, S.',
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
      if (cab === 'flyer'){warmAtlas();return createDropSim()}
      throw new Error('Unknown arcade game');
    }

    const front=el(doc,'div','patrol-front')
    const poster=el(doc,'canvas','patrol-poster')
    poster.width=720;poster.height=960
    const title=el(doc,'h2','patrol-title')
    const infoTray=el(doc,'div','patrol-setup')
    const detail=el(doc,'p','patrol-rules')
    const how=el(doc,'p','patrol-how')
    const launch=el(doc,'button','patrol-go')
    const leave=el(doc,'button','patrol-leave','‹ Arcade')
    const pref=el(doc,'button','patrol-pref')
    for(const btn of [pref,launch,leave])btn.type='button'
    infoTray.append(detail,how,pref,launch)
    front.append(poster,title,infoTray,leave);stage.appendChild(front);front.hidden=true
    function closeTitle(){
      stage.classList.remove('briefing');front.hidden=true
    }
    function briefing(setup){
      const id=session.cab,info=CAB_INFO[id]
      session.titlePage=!setup
      if(!setup){
        poster.width=720
        const c=poster.getContext('2d')
        if(c)illustrate(c,id,session.sim)
        title.replaceChildren()
        front.classList.toggle('airlift',id==='flyer')
        for(const word of (id==='flyer'?['Invention:','Troop Delivery']:info.title.split(' ')))title.appendChild(el(doc,'span','',word))
      }
      front.hidden=false;stage.classList.add('briefing')
      front.classList.toggle('instructions',setup)
      leave.textContent=setup?'‹ Back':'‹ Arcade'
      detail.textContent=info.body||({snake:'Eat the rubies. Avoid the walls and your own tail.',pong:'Defend your side. Five misses end the match.'})[id]
      how.textContent=info.hint
      pref.hidden=!setup||!['siege','leap','flyer'].includes(id)
      pref.textContent=id==='siege'?autoBtn.textContent:tiltBtn.textContent
      pref.removeAttribute('aria-pressed');syncTiltUI()
      if(id==='flyer'){
        const delivery=!!session.sim.drop
        pref.textContent=delivery?'Mode · Troop Delivery':'Mode · Factory Run'
        if(!delivery){
          detail.textContent='Thread the factory stacks and collect the gold cogs. Three clean gates earn a streak bonus.'
          how.textContent='Tap the sky or press Space to climb.'
        }
        hint.textContent=delivery?'Drop on gold. Hold Slow through radar to avoid detection.':'Tap the sky or press Space to climb.'
        airGroup.hidden=touchbar.hidden=!delivery
      }
      launch.textContent=setup?(info.btn||'Play'):'Tap to Continue'
      front.scrollTop=0
    }
    leave.onclick=()=>session.titlePage?backToCabinets():briefing(false)
    pref.onclick=()=>{
      if(session.cab==='flyer'){
         session.sim=session.sim.drop?createFlyerSim():createDropSim()
         briefing(true);updateHud();draw();return
      }
      const target=session.cab==='siege'?autoBtn:tiltBtn
      target.click();pref.textContent=target.textContent
    }
    front.onclick=e=>{
      if(e.target===leave||e.target===pref)return
      if(session?.titlePage||e.target===launch)startPlay()
    }
    function openCabinet(cab) {
      stopSensor();gesture=null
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
      airGroup.hidden=true; siegeGroup.hidden = cab !== 'siege';
      knightGroup.hidden = cab !== 'knight';
      dashGroup.hidden = cab !== 'dash';
      leapGroup.hidden = cab !== 'leap';
      tiltBtn.textContent = 'TILT: ' + (tiltOn ? 'ON' : 'OFF');
      if (cab === 'siege') autoBtn.textContent = 'AUTO: ' + (session.sim.autoFire ? 'ON' : 'OFF');
      updateHud();
      draw();
      hideOverlay();briefing(false);
      focusRoot();
      try { global.WBW_ROUTE && global.WBW_ROUTE.place('arcade', cab); } catch (e) { }
    }

    function backToCabinets() {
      stopSensor();gesture=null
      closeTitle()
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
      else if(session.cab==='leap')session.touchStart=null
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
      if(!front.hidden&&ev.target?.tagName==='BUTTON')return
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
        else if(k==='n'||k==='N')s.nova();else if (k === ' ' || k === 'Spacebar') s.setManualFire(true);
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
        if(k===' '||k==='Spacebar'){if(!ev.repeat)s.fire()}
        else if(['r','R','c','C'].includes(k)){if(!ev.repeat)s.deploy(k.toLowerCase()==='c'?'crown':'rapid')}
        else if (d && d.x !== 0) { session.keysDown[k] = true; applyHeldKeys(); }
        else if (d && d.y !== 0) { /* up/down mean nothing on the ascent — keep the page still */ }
        else handled = false;
      } else if (session.cab === 'flyer') {
        if (k === ' ' || k === 'Spacebar' || k === 'ArrowUp' || k === 'w' || k === 'W') { if (!ev.repeat) s.flap(); }else if(s.drop&&(k==='s'||k==='S'))s.slow=true;else if(s.drop&&(k==='d'||k==='D'||k==='ArrowDown')){if(!ev.repeat)s.drop()}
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
      if(session.sim.drop&&(k==='s'||k==='S'))session.sim.slow=false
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
        autoBtn.textContent = 'AUTO: ' + (session.sim.autoFire ? 'ON' : 'OFF');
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
    let gesture=null
    canvas.addEventListener('pointerdown',ev=>{
      if(session?.cab!=='leap'||session.state!=='playing'||ev.button!==0)return
      const pt=canvasPosXY(ev.clientX,ev.clientY),s=session.sim
      if(gesture&&gesture.s===s){s.fire(pt.x,pt.y);return}
      gesture={s,id:ev.pointerId,pt,start:s.player.x+s.player.w/2,time:ev.timeStamp}
      try{canvas.setPointerCapture(ev.pointerId)}catch{}
    })
    function moveGlute(ev){
      const g=gesture
      if(!g||g.id!==ev.pointerId||session?.sim!==g.s||session.state!=='playing')return
      const pt=canvasPosXY(ev.clientX,ev.clientY),dx=pt.x-g.pt.x
      if(Math.abs(dx)>5)g.moved=true
      if(Math.abs(pt.y-g.pt.y)>12)g.swiped=true
      if(g.moved)g.s.setTargetX(clamp(g.start+dx*1.16,1,359))
    }
    canvas.addEventListener('pointermove',moveGlute)
    for(const evt of ['pointercancel','lostpointercapture','pointerup'])canvas.addEventListener(evt,ev=>{
      const g=gesture
      if(!g||ev.pointerId!==g.id)return
      if(evt==='pointerup')moveGlute(ev)
      gesture=null;g.s.setTargetX(null)
      if(evt==='pointerup'&&session?.sim===g.s&&session.state==='playing'&&!g.moved&&!g.swiped&&ev.timeStamp-g.time<400)g.s.fire(g.pt.x,g.pt.y)
    })
    const lean=createLean()
    let sensorTimer=0,permissionRequest=0
    const pauseTilt=tbtn('leap-tilt-toggle','Tilt')
    pauseTilt.hidden=true
    overlay.appendChild(pauseTilt)
    function syncTiltUI(note){
      if(session?.cab!=='leap')return
      const label=tiltOn?'Tilt: On':'Tilt: Off'
      tiltBtn.textContent=pauseTilt.textContent=label
      const paused=session.state==='paused'
      pauseTilt.hidden=!paused
      pauseTilt.setAttribute('aria-pressed',String(tiltOn))
      const recenter='Hold your phone comfortably. Resume sets the center.'
      if(paused)ovBody.textContent=note||(tiltOn?recenter:'Drag or use the arrows to steer.')
      if(!front.hidden){
        pref.textContent=label
        pref.setAttribute('aria-pressed',String(tiltOn))
        detail.textContent=note||(tiltOn?'Hold your phone comfortably when you press Play. Lean to steer. Tap to shoot or bounce on sentries.':CAB_INFO.leap.body)
      }
      hint.textContent=note||(tiltOn?'Lean to steer. Tap to shoot. Pause and resume to recenter.':CAB_INFO.leap.hint)
    }
    function stopSensor(){
      clearTimeout(sensorTimer);sensorTimer=0
      global.removeEventListener?.('deviceorientation',onTilt)
      lean.reset()
      if(session?.cab==='leap'){
        session.sim.setTilt(0)
        if(tiltOn)session.sim.player.vx=0
      }
    }
    function beginSensor(){
      stopSensor()
      if(!tiltOn||session?.cab!=='leap'||session.state!=='playing')return
      global.addEventListener?.('deviceorientation',onTilt)
      sensorTimer=setTimeout(()=>setTilt(false,'No motion signal. Drag or use the arrows.'),1800)
    }
    function setTilt(on,note){
      stopSensor()
      tiltOn=on
      if(session?.cab!=='leap')return
      session.sim.tiltOn=on
      syncTiltUI(note)
      if(on)beginSensor()
    }
    async function toggleTilt(){
      const current=session,request=++permissionRequest
      if(tiltOn){setTilt(false);return}
      const DOE=global.DeviceOrientationEvent
      if(!DOE){setTilt(false,'Tilt unavailable. Drag or use the arrows.');return}
      let granted=true
      if(typeof DOE.requestPermission==='function'){
        try{granted=(await DOE.requestPermission())==='granted'}catch{granted=false}
      }
      if(!destroyed&&current===session&&permissionRequest===request)
        setTilt(granted,granted?'':'Motion access blocked. Drag or use the arrows.')
    }
    tiltBtn.addEventListener('click',toggleTilt)
    pauseTilt.addEventListener('click',toggleTilt)
    function onTilt(ev){
      if(!tiltOn||session?.cab!=='leap'||session.state!=='playing'||doc.hidden)return
      const angle=global.screen?.orientation?.angle??global.orientation??0
      const valid=Number.isFinite(Math.abs(angle)%180===90?ev.beta:ev.gamma)
      if(valid&&sensorTimer){clearTimeout(sensorTimer);sensorTimer=0}
      session.sim.setTilt(lean.sample(ev,angle,global.performance.now()))
    }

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
      open: function (cab) { dismissCup();if(cab==='astroknight'){openAstro();return;}closeAstro();if(cab==='dash2'||cab==='camel-dash-2'){openD2();return;} if(cab==='groovin-glute'||Object.hasOwn(lumaGames,cab)){openGg(cab);return;} if (Object.prototype.hasOwnProperty.call(cabBestLabels,cab)){closeD2(false);openCabinet(cab);} },
      activate:function(){readDiscovery();refreshPicker();activateD2();try { if (global.WBW_ROUTE) { if (astroDialog) global.WBW_ROUTE.place('arcade', 'astroknight'); else if (ggDialog) global.WBW_ROUTE.place('arcade',venueKey); else if (d2Open) global.WBW_ROUTE.place('arcade', 'camel-dash-2'); else if (session && session.cab) global.WBW_ROUTE.place('arcade', session.cab); else global.WBW_ROUTE.place('arcade', null); } } catch (e) { }},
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
        dismissCup();stopSensor();destroyed = true;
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
    createDropSim,createFlyerSim: createFlyerSim,
    _loadBests: loadBests,
    _saveBests: saveBests,
    _normaliseStore: normaliseStore,
    DEFAULT_STORAGE_KEY: DEFAULT_STORAGE_KEY
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.WBW_ARCADE = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
