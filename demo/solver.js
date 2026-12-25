/* Slingshot Salvage - small deterministic launch searcher.
   Used by tools/ to verify every hand-made level and by the game to verify daily layouts. */
(function (root) {
  'use strict';

  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeSolver(P) {
    var CFG = P.CFG;

    function pickAction(w, rng, last) {
      var s = w.ship, lv = w.level;
      var roll = rng();
      var ang, spd, tx, ty, targets = [], i;
      if (roll < 0.72) {
        // Aim at a target: remaining scrap or the dock.
        for (i = 0; i < w.scraps.length; i++) if (!w.scraps[i].got) targets.push(w.scraps[i]);
        if (w.remaining === 0) targets.push(lv.dock);
        if (!targets.length) targets.push(lv.dock);
        var t = targets[Math.floor(rng() * targets.length) % targets.length];
        tx = t.x; ty = t.y;
        var base = Math.atan2(ty - s.y, tx - s.x);
        var spread = rng() < 0.5 ? 0.07 : 0.3;
        ang = base + (rng() * 2 - 1) * spread;
        var d = Math.sqrt((tx - s.x) * (tx - s.x) + (ty - s.y) * (ty - s.y));
        spd = Math.min(CFG.maxSpeed, 110 + d * (0.95 + rng() * 0.45));
      } else if (roll < 0.88 || !last) {
        ang = rng() * Math.PI * 2;
        spd = 150 + rng() * (CFG.maxSpeed - 150);
      } else {
        ang = Math.atan2(last.vy, last.vx) + (rng() * 2 - 1) * 0.35;
        spd = Math.min(CFG.maxSpeed, Math.max(90, Math.sqrt(last.vx * last.vx + last.vy * last.vy) * (0.7 + rng() * 0.6)));
      }
      return { vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd };
    }

    function simulateLaunch(w, vx, vy, maxSteps) {
      P.launch(w, vx, vy);
      var n = 0;
      while (w.status === 'flying' && !w.canAim && n < maxSteps) { P.step(w); n++; }
      return w;
    }

    function solve(level, opts) {
      opts = opts || {};
      var rollouts = opts.rollouts || 1400;
      var maxLaunches = opts.maxLaunches || 4;
      var rng = mulberry32(opts.seed || 1);
      var maxSteps = Math.ceil(6.5 / P.DT);
      var best = null, r, L, w, seq, last, ok;
      for (r = 0; r < rollouts; r++) {
        w = P.createWorld(level);
        seq = []; last = null; ok = false;
        for (L = 0; L < maxLaunches; L++) {
          if (w.status !== 'flying' || !w.canAim) break;
          var a = pickAction(w, rng, last);
          var ax = Math.round(w.ship.x * 100) / 100, ay = Math.round(w.ship.y * 100) / 100;
          // Store launch as anchor + pointer, both rounded to 0.01, and launch from the rounded values
          // so that a replay with the stored numbers is identical to this run.
          var px = Math.round((ax - a.vx / CFG.launchK) * 100) / 100;
          var py = Math.round((ay - a.vy / CFG.launchK) * 100) / 100;
          a = { vx: (ax - px) * CFG.launchK, vy: (ay - py) * CFG.launchK };
          last = a;
          seq.push({ ax: ax, ay: ay, px: px, py: py });
          simulateLaunch(w, a.vx, a.vy, maxSteps);
          if (w.status === 'won') { ok = true; break; }
          if (w.status === 'crashed') break;
        }
        if (ok && (!best || w.t < best.time)) {
          best = { time: w.t, launches: seq, rolloutsUsed: r + 1 };
          if (opts.stopOnWin) break;
        }
      }
      return best;
    }

    // Replay a stored launch sequence exactly (rounded pointer values) to confirm it wins.
    function replay(level, launches) {
      var w = P.createWorld(level), i;
      for (i = 0; i < launches.length; i++) {
        var l = launches[i];
        if (w.status !== 'flying') return { ok: false, time: w.t, reason: 'ended early' };
        if (Math.abs(w.ship.x - l.ax) > 3 || Math.abs(w.ship.y - l.ay) > 3) return { ok: false, time: w.t, reason: 'anchor mismatch at launch ' + i };
        if (!w.canAim) return { ok: false, time: w.t, reason: 'not ready to aim at launch ' + i };
        var vx = (l.ax - l.px) * CFG.launchK, vy = (l.ay - l.py) * CFG.launchK;
        P.launch(w, vx, vy);
        var n = 0;
        while (w.status === 'flying' && n < 240 * 30) { P.step(w); n++; if (i < launches.length - 1 && w.canAim) break; }
      }
      return { ok: w.status === 'won', time: w.t, remaining: w.remaining, status: w.status };
    }

    // Beam search over launch choices. Slower than solve(), but much better on crowded levels.
    function search(level, opts) {
      opts = opts || {};
      var width = opts.width || 10, depth = opts.depth || 9;
      var maxSteps = Math.ceil(6.5 / P.DT);
      var rng = mulberry32(opts.seed || 99);
      var beam = [{ w: P.createWorld(level), seq: [], lastAt: 0 }];
      var bestWin = null, d, b, i, k;
      var offsets = [0, 0.05, -0.05, 0.12, -0.12, 0.24, -0.24, 0.4, -0.4];
      var speeds = [0.82, 0.95, 1.08, 1.22];
      for (d = 0; d < depth; d++) {
        var next = [];
        for (b = 0; b < beam.length; b++) {
          var node = beam[b];
          if (node.w.status === 'won') continue;
          if (!node.w.canAim) continue;
          var s = node.w.ship, targets = [], t, ti;
          for (ti = 0; ti < node.w.scraps.length; ti++) if (!node.w.scraps[ti].got) targets.push(node.w.scraps[ti]);
          targets.push(level.dock);
          for (ti = 0; ti < 3; ti++) targets.push({ x: 70 + rng() * (CFG.W - 140), y: 70 + rng() * (CFG.H - 140) });
          for (ti = 0; ti < targets.length; ti++) {
            t = targets[ti];
            var base = Math.atan2(t.y - s.y, t.x - s.x);
            var dist = Math.sqrt((t.x - s.x) * (t.x - s.x) + (t.y - s.y) * (t.y - s.y));
            for (i = 0; i < offsets.length; i++) {
              for (k = 0; k < speeds.length; k++) {
                var spd = Math.min(CFG.maxSpeed, 110 + dist * speeds[k]);
                var vx = Math.cos(base + offsets[i]) * spd, vy = Math.sin(base + offsets[i]) * spd;
                var cw = P.cloneWorld(node.w);
                var ax = Math.round(cw.ship.x * 100) / 100, ay = Math.round(cw.ship.y * 100) / 100;
                var px = Math.round((ax - vx / CFG.launchK) * 100) / 100, py = Math.round((ay - vy / CFG.launchK) * 100) / 100;
                simulateLaunch(cw, (ax - px) * CFG.launchK, (ay - py) * CFG.launchK, maxSteps);
                var seq2 = node.seq.concat([{ ax: ax, ay: ay, px: px, py: py }]);
                if (cw.status === 'won') {
                  if (!bestWin || cw.t < bestWin.time) bestWin = { time: cw.t, launches: seq2 };
                } else if (cw.status === 'flying') {
                  next.push({ w: cw, seq: seq2, key: cw.remaining * 1000 + cw.t * 0.05 - cw.launches * 0.01 });
                }
              }
            }
          }
        }
        if (bestWin) return bestWin;
        next.sort(function (a, c) { return a.key - c.key; });
        // Keep a varied beam: best few by score plus a few with the most launches made.
        beam = next.slice(0, width);
        if (!beam.length) break;
      }
      return bestWin;
    }

    // A solution is robust if the same pull gestures still win when each pull is slightly off
    // (the player repeats the gesture from wherever the ship actually stopped).
    function robustReplay(level, launches, eps) {
      eps = eps || 0.25;
      var deltas = [[0, 0], [eps, 0], [-eps, 0], [0, eps], [0, -eps], [eps, eps], [-eps, -eps], [eps, -eps], [-eps, eps]];
      var maxSteps = Math.ceil(30 / P.DT);
      for (var d = 0; d < deltas.length; d++) {
        var dx = deltas[d][0], dy = deltas[d][1];
        var w = P.createWorld(level), ok = false;
        for (var i = 0; i < launches.length; i++) {
          if (w.status !== 'flying' || !w.canAim) break;
          var l = launches[i];
          var vx = (l.ax - l.px + dx) * CFG.launchK, vy = (l.ay - l.py + dy) * CFG.launchK;
          simulateLaunch(w, vx, vy, maxSteps);
          if (w.status === 'won') { ok = true; break; }
          if (w.status === 'crashed') break;
        }
        if (!ok) return { ok: false, bad: deltas[d], reason: w.status };
      }
      return { ok: true };
    }

    return { solve: solve, search: search, replay: replay, robustReplay: robustReplay, simulateLaunch: simulateLaunch };
  }

  var api = { mulberry32: mulberry32, makeSolver: makeSolver };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SSSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
