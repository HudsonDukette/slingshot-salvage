/* Slingshot Salvage - 26 hand-made levels.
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
    {
      name: 'Thread the Needle', par: 16,
      start: S(130, 360), dock: S(1150, 360),
      planets: [P(640, 630, 70, 0.95, false)],
      rocks: [R(590, 110, 30), R(700, 300, 28), R(980, 140, 24)],
      debris: [],
      scrap: [S(650, 200), S(900, 380)]
    },
    {
      name: 'The Hook', par: 12,
      start: S(130, 520), dock: S(1140, 560),
      planets: [P(760, 300, 84, 1.15, true)],
      rocks: [R(420, 120, 24)],
      debris: [],
      scrap: [S(1010, 170), S(760, 108)]
    },
    {
      name: 'Slow Drift', par: 18,
      start: S(130, 200), dock: S(1150, 560),
      planets: [P(640, 640, 70, 1.0, false)],
      rocks: [],
      debris: [D(620, 250, 72, 0), D(660, 440, -58, 0)],
      scrap: [S(400, 120), S(900, 170), S(1040, 360)]
    },
    {
      name: 'Pocket Orbit', par: 25,
      start: S(140, 360), dock: S(1140, 360),
      planets: [P(640, 360, 92, 1.0, false)],
      rocks: [R(300, 110, 22), R(1000, 620, 22)],
      debris: [],
      scrap: [S(640, 228), S(520, 300), S(760, 424)]
    },
    {
      name: 'Twin Moons', par: 20,
      start: S(130, 520), dock: S(1130, 150),
      planets: [P(545, 360, 52, 1.0, false), P(715, 360, 52, 1.0, false)],
      rocks: [R(350, 160, 24), R(1000, 540, 24)],
      debris: [],
      scrap: [S(630, 180), S(630, 540), S(940, 360)]
    },
    {
      name: 'Debris Lane', par: 32,
      start: S(130, 360), dock: S(1150, 360),
      planets: [P(640, 105, 66, 1.0, false), P(640, 615, 66, 1.0, false)],
      rocks: [R(330, 610, 22), R(960, 120, 22)],
      debris: [D(380, 270, 92, 0), D(900, 450, -84, 0), D(700, 360, 64, 0)],
      scrap: [S(420, 190), S(640, 360), S(880, 530)]
    },
    {
      name: 'The Gate', par: 20,
      start: S(130, 360), dock: S(1160, 360),
      planets: [P(520, 250, 60, 1.05, true), P(520, 470, 60, 1.05, false)],
      rocks: [R(720, 360, 30), R(960, 150, 24)],
      debris: [],
      scrap: [S(660, 220), S(660, 500)]
    },
    {
      name: 'Corner Pocket', par: 21,
      start: S(120, 130), dock: S(1150, 590),
      planets: [P(470, 470, 76, 1.0, false), P(800, 250, 70, 1.0, true)],
      rocks: [R(250, 320, 22), R(970, 120, 24)],
      debris: [],
      scrap: [S(290, 490), S(640, 360), S(1040, 400)]
    },
    {
      name: 'Low Road', par: 14,
      start: S(130, 190), dock: S(1150, 190),
      planets: [P(640, 62, 90, 1.2, false)],
      rocks: [R(350, 310, 24), R(930, 310, 24)],
      debris: [D(640, 420, 82, 0), D(640, 560, -72, 0)],
      scrap: [S(420, 500), S(640, 630), S(900, 500)]
    },
    {
      name: 'High Road', par: 25,
      start: S(130, 560), dock: S(1150, 560),
      planets: [P(640, 630, 90, 1.2, false)],
      rocks: [R(350, 400, 24), R(930, 400, 24)],
      debris: [D(640, 280, 76, 0), D(520, 190, -60, 0)],
      scrap: [S(420, 190), S(640, 100), S(900, 190)]
    },
    {
      name: 'Scrap Belt', par: 20,
      start: S(130, 360), dock: S(1150, 360),
      planets: [P(640, 130, 50, 0.95, false), P(640, 590, 50, 0.95, false)],
      rocks: [R(320, 570, 20), R(960, 570, 20)],
      debris: [],
      scrap: [S(390, 210), S(580, 300), S(760, 260), S(1000, 210)]
    },
    {
      name: 'Dock in the Well', par: 26,
      start: S(130, 150), dock: S(920, 440),
      planets: [P(760, 570, 96, 1.0, true)],
      rocks: [R(350, 560, 24), R(1120, 160, 24)],
      debris: [],
      scrap: [S(420, 300), S(640, 170), S(560, 590)]
    },
    {
      name: 'Crossfire', par: 18,
      start: S(130, 360), dock: S(1150, 360),
      planets: [P(640, 150, 60, 1.0, false), P(640, 570, 60, 1.0, false)],
      rocks: [],
      debris: [D(440, 300, 92, 60), D(440, 420, 92, -60), D(800, 360, -96, 0)],
      scrap: [S(420, 360), S(640, 360), S(860, 360)]
    },
    {
      name: 'Slingshot', par: 23,
      start: S(130, 360), dock: S(1150, 360),
      planets: [P(640, 360, 100, 1.05, true)],
      rocks: [R(300, 110, 22), R(990, 620, 22)],
      debris: [],
      scrap: [S(640, 150), S(470, 465), S(810, 465)]
    },
    {
      name: 'Rock Garden', par: 20,
      start: S(130, 360), dock: S(1150, 360),
      planets: [P(640, 620, 70, 0.9, false)],
      rocks: [R(480, 190, 28), R(650, 140, 26), R(820, 220, 30), R(430, 430, 24), R(700, 420, 28), R(900, 470, 24)],
      debris: [],
      scrap: [S(350, 140), S(640, 300), S(1010, 330)]
    },
    {
      name: 'The Comet', par: 19,
      start: S(130, 220), dock: S(1150, 500),
      planets: [P(640, 360, 100, 1.0, false)],
      rocks: [R(350, 300, 24), R(970, 630, 24)],
      debris: [D(340, 110, 155, 0), D(300, 620, 0, -112)],
      scrap: [S(430, 570), S(880, 570), S(900, 170)]
    },
    {
      name: 'Double Gate', par: 21,
      start: S(130, 360), dock: S(1160, 360),
      planets: [P(400, 270, 52, 1.0, false), P(400, 450, 52, 1.0, false), P(900, 270, 52, 1.0, true), P(900, 450, 52, 1.0, false)],
      rocks: [R(650, 140, 22), R(650, 580, 22)],
      debris: [],
      scrap: [S(650, 360), S(760, 190), S(760, 530)]
    },
    {
      name: 'Spiral In', par: 20,
      start: S(120, 600), dock: S(660, 360),
      planets: [P(660, 170, 48, 1.0, false), P(660, 550, 48, 1.0, false), P(980, 360, 48, 1.0, true)],
      rocks: [R(280, 120, 22)],
      debris: [],
      scrap: [S(420, 300), S(620, 645), S(900, 160), S(1110, 560)]
    },
    {
      name: 'Long Haul', par: 16,
      start: S(110, 610), dock: S(1160, 110),
      planets: [P(420, 420, 68, 1.0, false), P(760, 300, 74, 1.05, true), P(1000, 520, 58, 1.0, false)],
      rocks: [R(1130, 620, 22), R(240, 110, 22)],
      debris: [D(600, 630, 82, 0), D(300, 620, -70, 0)],
      scrap: [S(360, 150), S(620, 600), S(1100, 330)]
    },
    {
      name: 'Pinball', par: 22,
      start: S(130, 360), dock: S(1150, 360),
      planets: [P(500, 200, 58, 1.1, false), P(500, 520, 58, 1.1, false), P(880, 360, 62, 1.1, true)],
      rocks: [R(760, 110, 26), R(760, 610, 26)],
      debris: [D(700, 250, 74, 44), D(700, 470, 74, -44)],
      scrap: [S(320, 110), S(660, 630), S(1080, 150)]
    },
    {
      name: 'The Gauntlet', par: 30,
      start: S(110, 360), dock: S(1175, 360),
      planets: [P(400, 140, 60, 1.05, false), P(400, 580, 60, 1.05, false), P(680, 360, 76, 1.1, true), P(980, 140, 56, 1.05, false), P(980, 580, 56, 1.05, false)],
      rocks: [R(560, 70, 22), R(590, 650, 24), R(840, 150, 24)],
      debris: [D(700, 140, 70, 50), D(1120, 690, 0, -84)],
      scrap: [S(590, 170), S(590, 560), S(840, 250), S(1110, 560)]
    },
    {
      name: 'Last Light', par: 16,
      start: S(110, 360), dock: S(1160, 620),
      planets: [P(430, 200, 66, 1.0, false), P(700, 480, 72, 1.05, true), P(980, 250, 60, 1.0, false)],
      rocks: [R(560, 620, 24), R(860, 560, 22), R(300, 180, 26)],
      debris: [D(640, 120, 90, 0), D(760, 300, 0, 78)],
      scrap: [S(300, 620), S(700, 150), S(1040, 480)]
    },
    {
      name: 'Harbor Lights', par: 24,
      start: S(120, 360), dock: S(1160, 360),
      planets: [P(430, 220, 56, 1.0, true), P(430, 520, 56, 1.0, true), P(850, 360, 72, 1.05, false)],
      rocks: [R(640, 110, 24), R(640, 610, 24)],
      debris: [D(650, 360, 84, 0)],
      scrap: [S(250, 110), S(250, 610), S(640, 190), S(1070, 120)]
    }
  ];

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
