/* Slingshot Salvage - daily challenge generator.
   Same date string gives the same layout on every machine. A built-in search checks that
   the layout can be finished before it is returned. */
(function (root) {
  'use strict';

  function hashStr(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function makeGenerator(P, S) {
    var CFG = P.CFG;
    var solver = S.makeSolver(P);

    function rr(rng, a, b) { return a + rng() * (b - a); }
    function pick(rng, arr) { return arr[Math.floor(rng() * arr.length) % arr.length]; }

    function build(dateKey, attempt) {
      var seed = (hashStr('slingshot-salvage|' + dateKey) + Math.imul(attempt + 1, 2654435761)) >>> 0;
      var rng = S.mulberry32(seed);
      var level = { id: 900 + attempt, daily: true, name: 'Daily ' + dateKey, planets: [], rocks: [], debris: [], scrap: [], par: 20 };

      level.start = { x: rr(rng, 70, 160), y: rr(rng, 110, 610) };
      level.dock = { x: rr(rng, 1110, 1210), y: rr(rng, 110, 610) };

      // Planets in the middle band.
      var nPl = 2 + (rng() < 0.45 ? 1 : 0);
      var tries, p, ok, i, j, d;
      for (i = 0; i < nPl; i++) {
        for (tries = 0; tries < 60; tries++) {
          var rad = rr(rng, 42, 76);
          p = { x: rr(rng, 300, 980), y: rr(rng, 100, 620), r: rad, s: rad * rad * 520 * rr(rng, 0.78, 1.22), seed: Math.floor(rng() * 1e6), ring: rng() < 0.3 };
          ok = true;
          for (j = 0; j < level.planets.length; j++) {
            if (P.dist(p.x, p.y, level.planets[j].x, level.planets[j].y) < p.r + level.planets[j].r + 110) { ok = false; break; }
          }
          if (P.dist(p.x, p.y, level.start.x, level.start.y) < p.r + 110) ok = false;
          if (P.dist(p.x, p.y, level.dock.x, level.dock.y) < p.r + 110) ok = false;
          if (ok) { level.planets.push(p); break; }
        }
      }
      // Keep planets away from the outer walls so there is room to curve.
      level.planets = level.planets.filter(function (q) { return q.x > q.r + 46 && q.x < CFG.W - q.r - 46 && q.y > q.r + 46 && q.y < CFG.H - q.r - 46; });
      if (level.planets.length < 2) return null;

      // Scrap.
      var nSc = 2 + Math.floor(rng() * 3);
      for (i = 0; i < nSc; i++) {
        for (tries = 0; tries < 80; tries++) {
          p = { x: rr(rng, 120, 1160), y: rr(rng, 70, 650) };
          if (P.dist(p.x, p.y, level.start.x, level.start.y) < 95) continue;
          if (P.dist(p.x, p.y, level.dock.x, level.dock.y) < 85) continue;
          ok = true;
          for (j = 0; j < level.planets.length; j++) if (P.dist(p.x, p.y, level.planets[j].x, level.planets[j].y) < level.planets[j].r + 48) ok = false;
          for (j = 0; j < level.scrap.length; j++) if (P.dist(p.x, p.y, level.scrap[j].x, level.scrap[j].y) < 110) ok = false;
          if (ok) { level.scrap.push(p); break; }
        }
      }
      if (level.scrap.length < 2) return null;

      // Rocks.
      var nRk = 3 + Math.floor(rng() * 4);
      for (i = 0; i < nRk; i++) {
        for (tries = 0; tries < 60; tries++) {
          p = { x: rr(rng, 90, 1190), y: rr(rng, 70, 650), r: rr(rng, 16, 30), seed: Math.floor(rng() * 1e6) };
          if (P.dist(p.x, p.y, level.start.x, level.start.y) < 105) continue;
          if (P.dist(p.x, p.y, level.dock.x, level.dock.y) < 100) continue;
          ok = true;
          for (j = 0; j < level.planets.length; j++) if (P.dist(p.x, p.y, level.planets[j].x, level.planets[j].y) < level.planets[j].r + p.r + 26) ok = false;
          for (j = 0; j < level.scrap.length; j++) if (P.dist(p.x, p.y, level.scrap[j].x, level.scrap[j].y) < 78) ok = false;
          for (j = 0; j < level.rocks.length; j++) if (P.dist(p.x, p.y, level.rocks[j].x, level.rocks[j].y) < p.r + level.rocks[j].r + 22) ok = false;
          if (ok) { level.rocks.push(p); break; }
        }
      }

      // Debris.
      var nDb = Math.floor(rng() * 3);
      for (i = 0; i < nDb; i++) {
        for (tries = 0; tries < 60; tries++) {
          p = { x: rr(rng, 140, 1140), y: rr(rng, 80, 640) };
          var a = rng() * Math.PI * 2, sp = rr(rng, 38, 78);
          if (P.dist(p.x, p.y, level.start.x, level.start.y) < 150) continue;
          if (P.dist(p.x, p.y, level.dock.x, level.dock.y) < 140) continue;
          ok = true;
          for (j = 0; j < level.planets.length; j++) if (P.dist(p.x, p.y, level.planets[j].x, level.planets[j].y) < level.planets[j].r + 30) ok = false;
          for (j = 0; j < level.scrap.length; j++) if (P.dist(p.x, p.y, level.scrap[j].x, level.scrap[j].y) < 60) ok = false;
          if (ok) { p.vx = Math.cos(a) * sp; p.vy = Math.sin(a) * sp; p.r = 11; level.debris.push(p); break; }
        }
      }
      return level;
    }

    function generate(dateKey) {
      var attempt, level, sol;
      for (attempt = 0; attempt < 60; attempt++) {
        level = build(dateKey, attempt);
        if (!level) continue;
        sol = solver.solve(level, { rollouts: 260, maxLaunches: 5, seed: 4242 + attempt });
        if (sol) {
          level.par = Math.max(10, Math.min(40, Math.round(sol.time * 1.6 + 2)));
          level.daily = dateKey;
          level.name = 'Daily ' + dateKey;
          return { level: level, solution: sol, attempts: attempt + 1 };
        }
      }
      return null;
    }

    return { generate: generate, build: build };
  }

  var api = { hashStr: hashStr, makeGenerator: makeGenerator };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SSDaily = api;
})(typeof window !== 'undefined' ? window : globalThis);
