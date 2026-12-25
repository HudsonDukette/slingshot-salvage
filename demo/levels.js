/* Slingshot Salvage DEMO - the first 3 of 26 hand-made levels.
   World size is 1280 x 720. A planet's pull is p.s / distance^2. */
(function (root) {
  'use strict';

  function P(x, y, r, k, ring) {
    return { x: x, y: y, r: r, s: r * r * 520 * (k == null ? 1 : k), seed: Math.round(x * 31 + y * 17 + r * 13) % 100000, ring: !!ring };
  }
  function R(x, y, r) { return { x: x, y: y, r: r, seed: Math.round(x * 13 + y * 29 + r * 7) % 100000 }; }
  function D(x, y, vx, vy) { return { x: x, y: y, vx: vx, vy: vy, r: 11 }; }
  function S(x, y) { return { x: x, y: y }; }

  var LEVELS = [
    {
      name: 'First Toss', par: 10,
      start: S(140, 360), dock: S(1100, 360),
      planets: [P(650, 655, 62, 0.85, false)],
      rocks: [], debris: [],
      scrap: [S(400, 342), S(650, 360), S(900, 342)]
    },
    {
      name: 'Around the Rim', par: 25,
      start: S(130, 360), dock: S(1150, 360),
      planets: [P(640, 360, 88, 1.0, true)],
      rocks: [], debris: [],
      scrap: [S(560, 120), S(720, 120), S(560, 600), S(720, 600)]
    },
    {
      name: 'Two Wells', par: 17,
      start: S(130, 560), dock: S(1150, 140),
      planets: [P(430, 250, 64, 1.0, false), P(850, 480, 64, 1.0, false)],
      rocks: [], debris: [],
      scrap: [S(640, 130), S(640, 360), S(640, 600)]
    },
  ];

  // Demo build: levels 4 to 26 live in the full game.
  // Decorate with ids and strip helper wrappers.
  var out = LEVELS.map(function (l, i) {
    l.id = i + 1;
    l.daily = false;
    return l;
  });

  var api = { LEVELS: out };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SSLevels = api.LEVELS;
})(typeof window !== 'undefined' ? window : globalThis);
