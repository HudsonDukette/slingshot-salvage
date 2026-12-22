/* Slingshot Salvage - deterministic physics core (shared by the game and the tools). */
(function (root) {
  'use strict';

  var DT = 1 / 240;
  var CFG = {
    DT: DT,
    W: 1280,
    H: 720,
    shipR: 9,
    maxSpeed: 760,
    drag: 0.9986,       // velocity multiplier per 1/240 s step
    launchK: 4.4,       // velocity = pull * launchK
    maxPull: 175,
    slowSpeed: 60,      // below this speed the ship can be grabbed again
    accelCap: 2600,
    wallRest: 0.62,
    scrapR: 12,
    dockR: 30,
    rockScale: 0.86,
    debrisR: 11
  };

  function dist(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function createWorld(level) {
    var scraps = level.scrap.map(function (s, i) {
      return { x: s.x, y: s.y, got: false, i: i };
    });
    var debris = (level.debris || []).map(function (d) {
      return { x: d.x, y: d.y, vx: d.vx, vy: d.vy, r: d.r || CFG.debrisR };
    });
    var rocks = (level.rocks || []).map(function (r, i) {
      return { x: r.x, y: r.y, r: r.r, seed: r.seed != null ? r.seed : (i + 1) * 7 + level.id * 13 };
    });
    return {
      level: level,
      ship: { x: level.start.x, y: level.start.y, vx: 0, vy: 0 },
      scraps: scraps,
      remaining: scraps.length,
      debris: debris,
      rocks: rocks,
      planets: level.planets || [],
      t: 0,
      airTime: 1,
      status: 'flying',   // flying | crashed | won
      cause: '',
      canAim: true,
      held: false,
      launches: 0,
      events: []
    };
  }

  function cloneWorld(w) {
    var out = {
      level: w.level,
      ship: { x: w.ship.x, y: w.ship.y, vx: w.ship.vx, vy: w.ship.vy },
      scraps: w.scraps.map(function (s) { return { x: s.x, y: s.y, got: s.got, i: s.i }; }),
      remaining: w.remaining,
      debris: w.debris.map(function (d) { return { x: d.x, y: d.y, vx: d.vx, vy: d.vy, r: d.r }; }),
      rocks: w.rocks,
      planets: w.planets,
      t: w.t,
      airTime: w.airTime,
      status: w.status,
      cause: w.cause,
      canAim: w.canAim,
      held: false,
      launches: w.launches,
      events: []
    };
    return out;
  }

  function launch(w, vx, vy) {
    var sp = Math.sqrt(vx * vx + vy * vy);
    if (sp > CFG.maxSpeed) {
      vx = vx / sp * CFG.maxSpeed;
      vy = vy / sp * CFG.maxSpeed;
      sp = CFG.maxSpeed;
    }
    w.ship.vx = Math.abs(vx) < 0.01 ? 0 : vx;
    w.ship.vy = Math.abs(vy) < 0.01 ? 0 : vy;
    w.launches++;
    w.airTime = 0;
    w.canAim = false;
    w.held = false;
    return sp;
  }

  function hitShip(w, x, y, r, shrunk) {
    var rr = shrunk ? r * shrunk : r;
    return dist(w.ship.x, w.ship.y, x, y) < rr + CFG.shipR;
  }

  // Advance one fixed step. Returns the world (events are appended to w.events).
  function step(w) {
    if (w.status !== 'flying' || w.held) return w;
    var s = w.ship, lv = w.level, dt = DT;
    w.t += dt;
    w.airTime += dt;

    // Gravity from planets (sum of accelerations, capped).
    var ax = 0, ay = 0, pl = w.planets, i, p, dx, dy, d2, inv, f;
    for (i = 0; i < pl.length; i++) {
      p = pl[i];
      dx = p.x - s.x;
      dy = p.y - s.y;
      d2 = dx * dx + dy * dy;
      if (d2 < 1) d2 = 1;
      inv = 1 / Math.sqrt(d2);
      f = p.s / d2 * dt;
      ax += dx * inv * f;
      ay += dy * inv * f;
    }
    var am = Math.sqrt(ax * ax + ay * ay);
    if (am > CFG.accelCap * dt) {
      var k = CFG.accelCap * dt / am;
      ax *= k; ay *= k;
    }
    s.vx += ax;
    s.vy += ay;

    // Drag.
    s.vx *= CFG.drag;
    s.vy *= CFG.drag;
    s.x += s.vx * dt;
    s.y += s.vy * dt;

    // Walls.
    var m = CFG.shipR + 2;
    if (s.x < m) { s.x = m; s.vx = Math.abs(s.vx) * CFG.wallRest; w.events.push({ type: 'wall' }); }
    else if (s.x > CFG.W - m) { s.x = CFG.W - m; s.vx = -Math.abs(s.vx) * CFG.wallRest; w.events.push({ type: 'wall' }); }
    if (s.y < m) { s.y = m; s.vy = Math.abs(s.vy) * CFG.wallRest; w.events.push({ type: 'wall' }); }
    else if (s.y > CFG.H - m) { s.y = CFG.H - m; s.vy = -Math.abs(s.vy) * CFG.wallRest; w.events.push({ type: 'wall' }); }

    // Debris drift.
    var db = w.debris, d;
    for (i = 0; i < db.length; i++) {
      d = db[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.x < d.r) { d.x = d.r; d.vx = Math.abs(d.vx); }
      else if (d.x > CFG.W - d.r) { d.x = CFG.W - d.r; d.vx = -Math.abs(d.vx); }
      if (d.y < d.r) { d.y = d.r; d.vy = Math.abs(d.vy); }
      else if (d.y > CFG.H - d.r) { d.y = CFG.H - d.r; d.vy = -Math.abs(d.vy); }
    }

    // Scrap pickups.
    var sc = w.scraps;
    for (i = 0; i < sc.length; i++) {
      if (sc[i].got) continue;
      if (dist(s.x, s.y, sc[i].x, sc[i].y) < CFG.scrapR + CFG.shipR + 7) {
        sc[i].got = true;
        w.remaining--;
        w.events.push({ type: 'scrap', i: i, x: sc[i].x, y: sc[i].y });
      }
    }

    // Dock (only when all scrap is collected).
    if (w.remaining === 0 && dist(s.x, s.y, lv.dock.x, lv.dock.y) < CFG.dockR + CFG.shipR * 0.4) {
      w.status = 'won';
      w.events.push({ type: 'won', x: lv.dock.x, y: lv.dock.y });
      w.canAim = false;
      return w;
    }

    // Crashes: planets, rocks, debris.
    for (i = 0; i < pl.length; i++) {
      p = pl[i];
      if (hitShip(w, p.x, p.y, p.r, 1)) { crash(w, 'planet'); return w; }
    }
    var rk = w.rocks;
    for (i = 0; i < rk.length; i++) {
      if (dist(s.x, s.y, rk[i].x, rk[i].y) < rk[i].r * CFG.rockScale + CFG.shipR) { crash(w, 'rock'); return w; }
    }
    for (i = 0; i < db.length; i++) {
      if (dist(s.x, s.y, db[i].x, db[i].y) < db[i].r + CFG.shipR - 1) { crash(w, 'debris'); return w; }
    }

    // Can the player grab the ship again?
    var sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    w.canAim = sp < CFG.slowSpeed && w.airTime > 0.1;
    return w;
  }

  function crash(w, cause) {
    w.status = 'crashed';
    w.cause = cause;
    w.canAim = false;
    w.events.push({ type: 'crash', cause: cause, x: w.ship.x, y: w.ship.y });
  }

  function speed(w) {
    return Math.sqrt(w.ship.vx * w.ship.vx + w.ship.vy * w.ship.vy);
  }

  // True if the ship is far enough from everything to rest without moving for a while.
  function isResting(w) {
    return w.canAim;
  }

  var api = {
    DT: DT, CFG: CFG, createWorld: createWorld, cloneWorld: cloneWorld,
    launch: launch, step: step, speed: speed, dist: dist
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SSPhysics = api;
})(typeof window !== 'undefined' ? window : globalThis);
