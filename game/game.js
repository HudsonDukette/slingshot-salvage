/* Slingshot Salvage - main game (screens, input, rendering). */
(function () {
  'use strict';

  var P = window.SSPhysics, SV = window.SSSolver, LEVELS = window.SSLevels;
  var Daily = window.SSDaily, Snd = window.SSSound;
  var CFG = P.CFG, W = CFG.W, H = CFG.H, TAU = Math.PI * 2;
  var SAVE_KEY = 'slingshot-salvage-v1';
  var DAILY_COLOR = '#ff5c8a';

  function $(id) { return document.getElementById(id); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd01(seed) { return SV.mulberry32(seed || 1); }

  var canvas = $('view'), ctx = canvas.getContext('2d');
  var dpr = 1, cw = 1280, ch = 720;
  var playView = { scale: 1, ox: 0, oy: 0 };
  var mapLayout = null;

  // ---------- Save ----------
  function defaultSave() { return { v: 1, muted: false, levels: {}, daily: {} }; }
  function loadSave() {
    try {
      var o = JSON.parse(window.localStorage.getItem(SAVE_KEY) || 'null');
      if (o && typeof o === 'object') {
        o.levels = o.levels || {};
        o.daily = o.daily || {};
        return o;
      }
    } catch (e) {}
    return defaultSave();
  }
  var save = loadSave();
  function writeSave() {
    try { window.localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }

  // ---------- Game state ----------
  var screen = 'title';          // title | map | play
  var mode = 'level';            // level | daily
  var levelIdx = 0;
  var level = null;
  var world = null;
  var overlay = null;            // null | pause | result
  var paused = false;
  var dailyKey = '';
  var dailyGen = Daily.makeGenerator(P, SV);
  var dailyCache = {};
  var acc = 0, lastTs = 0, nowT = 0;
  var drag = null;
  var kbAim = 0, kbPower = 0.78, kbUsed = false;
  var heading = 0;
  var trail = [], particles = [], scrapBursts = [];
  var shake = 0, flash = 0, crashTimer = 0, winTimer = 0;
  var bounceCool = 0;
  var mapSel = 0, mapFlash = 0, mapFlashOk = true;
  var starPulse = 0;

  // ---------- Backdrops ----------
  var bg = null, bgTall = null, twinkles = [];

  function paintBackdrop(c, lw, lh, seed) {
    c.save();
    var g = c.createLinearGradient(0, 0, lw * 0.3, lh);
    g.addColorStop(0, '#060c1e');
    g.addColorStop(0.45, '#0a1634');
    g.addColorStop(1, '#050a18');
    c.fillStyle = g; c.fillRect(0, 0, lw, lh);
    // soft nebulas
    function neb(x, y, r, col) {
      var ng = c.createRadialGradient(x, y, 0, x, y, r);
      ng.addColorStop(0, col); ng.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = ng; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    }
    neb(lw * 0.22, lh * 0.24, lw * 0.42, 'rgba(40,120,220,0.13)');
    neb(lw * 0.82, lh * 0.72, lw * 0.46, 'rgba(110,92,230,0.11)');
    neb(lw * 0.55, lh * 0.10, lw * 0.30, 'rgba(63,227,255,0.06)');
    // grid
    c.strokeStyle = 'rgba(110,165,235,0.055)'; c.lineWidth = 1;
    var step = 80, x, y;
    for (x = step; x < lw; x += step) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, lh); c.stroke(); }
    for (y = step; y < lh; y += step) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(lw, y + 0.5); c.stroke(); }
    // stars
    var rnd = rnd01(seed || 1337);
    var n = Math.round(lw * lh / 3600);
    for (var i = 0; i < n; i++) {
      var sx = rnd() * lw, sy = rnd() * lh, sr = rnd();
      var size = sr > 0.94 ? 2.2 : (sr > 0.75 ? 1.5 : 1);
      var al = 0.25 + rnd() * 0.6;
      c.fillStyle = sr > 0.9 ? 'rgba(160,236,255,' + al + ')' : 'rgba(214,232,255,' + al + ')';
      c.beginPath(); c.arc(sx, sy, size * 0.65, 0, TAU); c.fill();
    }
    // vignette
    var vg = c.createRadialGradient(lw / 2, lh / 2, Math.min(lw, lh) * 0.35, lw / 2, lh / 2, Math.max(lw, lh) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(2,5,14,0.55)');
    c.fillStyle = vg; c.fillRect(0, 0, lw, lh);
    c.restore();
  }

  function buildBackdrops() {
    bg = document.createElement('canvas'); bg.width = W; bg.height = H;
    paintBackdrop(bg.getContext('2d'), W, H, 20261221);
    bgTall = document.createElement('canvas'); bgTall.width = 720; bgTall.height = 1080;
    paintBackdrop(bgTall.getContext('2d'), 720, 1080, 771);
    var rnd = rnd01(555);
    twinkles = [];
    for (var i = 0; i < 34; i++) {
      twinkles.push({ x: rnd() * W, y: rnd() * H, r: 1 + rnd() * 1.4, sp: 0.6 + rnd() * 2.2, ph: rnd() * TAU });
    }
  }

  // ---------- View / layout ----------
  function computeViews() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = Math.max(240, canvas.clientWidth || window.innerWidth || 1280);
    ch = Math.max(240, canvas.clientHeight || window.innerHeight || 720);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    var hudTop = cw < 640 ? 74 : 50;
    var bottom = 8, side = 2;
    var s = Math.min((cw - side * 2) / W, (ch - hudTop - bottom) / H);
    playView.scale = s;
    playView.ox = (cw - W * s) / 2;
    // On tall portrait screens keep the field just under the HUD (and show a rotate hint below it).
    playView.portrait = ch > cw * 1.15;
    playView.oy = playView.portrait ? hudTop + 10 : hudTop + (ch - hudTop - bottom - H * s) / 2;
    mapLayout = getMapLayout();
  }

  function getMapLayout() {
    var wide = cw / ch > 1.08;
    var lw = wide ? 1280 : 720, lh = wide ? 720 : 1080;
    var top = 54, bottom = 38, side = 2;
    var scale = Math.min((cw - side * 2) / lw, (ch - top - bottom) / lh);
    var ox = (cw - lw * scale) / 2;
    var oy = top + (ch - top - bottom - lh * scale) / 2;
    var nodes = [];
    var n = LEVELS.length, cols = wide ? 6 : 4, rows = Math.ceil(n / cols);
    var x0 = wide ? 118 : 102, x1 = wide ? 1162 : 618;
    var y0 = wide ? 92 : 96, y1 = wide ? 632 : 1000;
    for (var i = 0; i < n; i++) {
      var row = Math.floor(i / cols), col = i % cols;
      var nx = row % 2 === 0 ? x0 + col * (x1 - x0) / (cols - 1) : x1 - col * (x1 - x0) / (cols - 1);
      var ny = rows > 1 ? y0 + row * (y1 - y0) / (rows - 1) : (y0 + y1) / 2;
      nodes.push({ x: nx, y: ny });
    }
    return { wide: wide, lw: lw, lh: lh, scale: scale, ox: ox, oy: oy, nodes: nodes };
  }

  function s2w(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    return { x: (clientX - rect.left - playView.ox) / playView.scale, y: (clientY - rect.top - playView.oy) / playView.scale };
  }

  // ---------- Helpers ----------
  function todayKey() {
    var d = new Date();
    var m = ('0' + (d.getMonth() + 1)).slice(-2), day = ('0' + d.getDate()).slice(-2);
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function prettyDate(key) {
    var parts = key.split('-');
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months[Number(parts[1]) - 1] + ' ' + Number(parts[2]) + ', ' + parts[0];
  }
  function starsFor(t, par) { return t <= par ? 3 : (t <= par * 1.6 ? 2 : 1); }
  function isDone(i) { return !!save.levels[i]; }
  function isUnlocked(i) { return i === 0 || isDone(i - 1); }
  function totalStars() {
    var n = 0;
    for (var k in save.levels) if (Object.prototype.hasOwnProperty.call(save.levels, k)) n += save.levels[k].stars || 0;
    return n;
  }
  function nextLevelIdx() {
    for (var i = 0; i < LEVELS.length; i++) if (!isDone(i)) return i;
    return 0;
  }
  function buildRockCache(lv) {
    var rnd = rnd01(lv.id * 101 + 7);
    for (var i = 0; i < (lv.rocks || []).length; i++) {
      var rk = lv.rocks[i];
      if (rk._pts) continue;
      var n = 9 + Math.floor(rnd() * 3), pts = [];
      for (var j = 0; j < n; j++) {
        var a = j / n * TAU + (rnd() - 0.5) * 0.28;
        var rr = rk.r * (0.78 + rnd() * 0.3);
        pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
      }
      rk._pts = pts;
    }
  }

  // ---------- DOM refs ----------
  var elHud = $('hud'), elTitle = $('screen-title'), elMap = $('screen-map');
  var elPause = $('overlay-pause'), elResult = $('overlay-result');
  var elHudNum = $('hud-num'), elHudName = $('hud-name'), elScrap = $('hud-scrap'), elTime = $('hud-time'), elPar = $('hud-par');
  var elStars = $('res-stars');
  var textCache = {};
  function setText(el, key, str) {
    if (textCache[key] === str) return;
    textCache[key] = str;
    el.textContent = str;
  }

  function setScreen(s) {
    screen = s;
    elTitle.classList.toggle('hidden', s !== 'title');
    elMap.classList.toggle('hidden', s !== 'map');
    elHud.classList.toggle('hidden', s !== 'play');
    if (s === 'title') refreshTitle();
    if (s === 'map') refreshMapChrome();
  }
  function refreshTitle() {
    var maxStars = LEVELS.length * 3;
    setText($('title-progress'), 'tp', totalStars() + ' / ' + maxStars + ' stars');
    var idx = nextLevelIdx();
    var any = totalStars() > 0;
    setText($('btn-play'), 'play', !any ? 'Play' : (totalStars() >= maxStars ? 'Replay Levels' : 'Continue: Level ' + ('0' + (idx + 1)).slice(-2)));
    var dk = todayKey();
    var rec = save.daily[dk];
    $('daily-line').textContent = 'Daily ' + prettyDate(dk) + (rec ? '  ·  local best ' + rec.bestScore + ' pts, ' + rec.bestTime.toFixed(2) + 's' : '  ·  one layout for everyone today');
    updateMuteButtons();
  }
  function refreshMapChrome() {
    setText($('map-stars'), 'ms', totalStars() + ' / ' + (LEVELS.length * 3) + ' stars');
    $('map-hint').textContent = mapFlash > 0 ? (mapFlashOk ? 'Launching…' : 'Finish the level before it to unlock this one.') : 'Tap a light to play. Finish a level to unlock the next one.';
  }
  function updateMuteButtons() {
    var label = 'Sound: ' + (save.muted ? 'Off' : 'On');
    $('btn-mute').textContent = label;
    $('btn-mute-title').textContent = label;
    $('btn-pause-mute').textContent = label;
  }
  function toggleMute() {
    save.muted = !save.muted;
    Snd.setMuted(save.muted);
    writeSave();
    updateMuteButtons();
    if (!save.muted) Snd.ui();
  }

  // ---------- Flow ----------
  function showTitle() {
    overlay = null; paused = false; drag = null;
    elPause.classList.add('hidden'); elResult.classList.add('hidden');
    setScreen('title');
  }
  function showMap() {
    overlay = null; paused = false; drag = null;
    elPause.classList.add('hidden'); elResult.classList.add('hidden');
    mapSel = nextLevelIdx(); mapFlash = 0;
    setScreen('map');
  }
  function continueGame() {
    var idx = nextLevelIdx();
    if (idx > 0 && isDone(idx)) idx = 0;
    startLevel(idx);
  }
  function startLevel(idx) {
    if (!isUnlocked(idx)) { Snd.deny(); return; }
    mode = 'level'; levelIdx = idx; level = LEVELS[idx];
    buildRockCache(level);
    Snd.init();
    elResult.classList.add('hidden'); elPause.classList.add('hidden'); overlay = null; paused = false;
    resetLevel();
    setScreen('play');
    elHudNum.textContent = ('0' + (idx + 1)).slice(-2);
    elHudName.textContent = level.name;
    elScrap.textContent = '0/' + level.scrap.length;
    elPar.textContent = level.par + 's';
    textCache.scrap = textCache.time = null;
    Snd.ui();
  }
  function startDaily() {
    if (overlay) return;
    var key = todayKey();
    var g = dailyCache[key];
    if (!g) {
      try { g = dailyGen.generate(key); } catch (e) { g = null; }
      if (g) dailyCache[key] = g;
    }
    if (!g) { Snd.deny(); return; }
    dailyKey = key; mode = 'daily'; level = g.level;
    buildRockCache(level);
    Snd.init();
    elResult.classList.add('hidden'); elPause.classList.add('hidden'); overlay = null; paused = false;
    resetLevel();
    setScreen('play');
    elHudNum.textContent = 'D';
    elHudName.textContent = 'Daily · ' + key;
    elScrap.textContent = '0/' + level.scrap.length;
    elPar.textContent = level.par + 's';
    textCache.scrap = textCache.time = null;
    Snd.ui();
  }
  function restartCurrent() {
    if (!level) return;
    elResult.classList.add('hidden'); elPause.classList.add('hidden'); overlay = null; paused = false;
    resetLevel();
    elScrap.textContent = '0/' + level.scrap.length;
    textCache.scrap = textCache.time = null;
  }
  function nearestTargetAngle() {
    if (!world) return 0;
    var s = world.ship, best = null, bd = 1e9, i;
    for (i = 0; i < world.scraps.length; i++) {
      if (world.scraps[i].got) continue;
      var d = P.dist(s.x, s.y, world.scraps[i].x, world.scraps[i].y);
      if (d < bd) { bd = d; best = world.scraps[i]; }
    }
    if (!best) { bd = P.dist(s.x, s.y, level.dock.x, level.dock.y); best = level.dock; }
    return Math.atan2(best.y - s.y, best.x - s.x);
  }
  function resetLevel() {
    world = P.createWorld(level);
    acc = 0; trail = []; particles = []; scrapBursts = [];
    shake = 0; flash = 0; crashTimer = 0; winTimer = 0; drag = null;
    kbUsed = false; kbPower = 0.78;
    kbAim = nearestTargetAngle(); heading = kbAim;
    bounceCool = 0;
  }
  function setPaused(p) {
    if (!world || overlay === 'result') return;
    paused = !!p;
    overlay = paused ? 'pause' : null;
    elPause.classList.toggle('hidden', !paused);
    if (paused) {
      $('pause-title').textContent = mode === 'daily' ? 'Daily · ' + dailyKey : level.name;
      if (drag && world) { drag = null; world.held = false; }
      updateMuteButtons();
      Snd.ui();
    }
  }

  // Pause by itself when the window loses focus or the tab is hidden, so a run is not lost.
  // setPaused() also releases any drag that is still held, so the ship waits for the player.
  function autoPause() {
    if (screen === 'play' && world && !overlay && world.status === 'flying') setPaused(true);
  }
  window.addEventListener('blur', autoPause);
  document.addEventListener('visibilitychange', function () { if (document.hidden) autoPause(); });

  // ---------- Launch ----------
  function launchShip(vx, vy, power) {
    if (!world || world.status !== 'flying' || !world.canAim) return;
    world.held = false; drag = null; kbUsed = false;
    heading = Math.atan2(vy, vx);
    P.launch(world, vx, vy);
    Snd.launch(power);
  }

  // ---------- Events from physics ----------
  function drainEvents() {
    var ev = world.events;
    if (!ev.length) return;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'scrap') {
        var got = level.scrap.length - world.remaining;
        Snd.scrap(got);
        burst(e.x, e.y, '#5cf2c9', 12, 150);
        scrapBursts.push({ x: e.x, y: e.y, t: 0 });
      } else if (e.type === 'wall') {
        if (bounceCool <= 0) { Snd.bounce(); bounceCool = 0.12; }
      } else if (e.type === 'crash') {
        Snd.crash();
        burst(e.x, e.y, DAILY_COLOR, 26, 260);
        burst(e.x, e.y, '#cfe9ff', 10, 140);
        shake = 1; flash = 0.9; crashTimer = 0.36;
      } else if (e.type === 'won') {
        Snd.dock();
        burst(e.x, e.y, '#5cf2c9', 28, 220);
        burst(e.x, e.y, '#3fe3ff', 16, 160);
        winTimer = 0.85;
      }
    }
    world.events.length = 0;
  }
  function burst(x, y, color, n, spd) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, s = spd * (0.25 + Math.random() * 0.9);
      particles.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45 + Math.random() * 0.45, max: 0.9, color: color, size: 1.5 + Math.random() * 2.4 });
    }
  }

  // ---------- Update ----------
  function update(dt) {
    nowT += dt;
    if (shake > 0) shake = Math.max(0, shake - dt * 3.2);
    if (flash > 0) flash = Math.max(0, flash - dt * 3.0);
    if (bounceCool > 0) bounceCool = Math.max(0, bounceCool - dt);
    if (mapFlash > 0) mapFlash = Math.max(0, mapFlash - dt);
    updateParticles(dt);
    if (screen !== 'play' || !world) return;

    var i;
    for (i = scrapBursts.length - 1; i >= 0; i--) { scrapBursts[i].t += dt; if (scrapBursts[i].t > 0.5) scrapBursts.splice(i, 1); }

    if (crashTimer > 0) {
      crashTimer -= dt;
      if (crashTimer <= 0) { resetLevel(); textCache.scrap = textCache.time = null; }
      return;
    }
    if (winTimer > 0) {
      winTimer -= dt;
      if (winTimer <= 0) finishWin();
      return;
    }
    if (world.held) return;

    acc += dt;
    var steps = 0;
    while (acc >= P.DT && steps < 600) {
      acc -= P.DT; steps++;
      if (world.status !== 'flying') break;
      P.step(world);
      drainEvents();
      if (world.status !== 'flying') { acc = 0; break; }
    }
    if (steps >= 600) acc = 0;

    if (world.status === 'flying') {
      var sp = P.speed(world);
      if (world.canAim) {
        if (!kbUsed) { kbAim = nearestTargetAngle(); kbPower = 0.78; }
        if (sp > 12) heading = Math.atan2(world.ship.vy, world.ship.vx);
        else heading = kbUsed ? kbAim : kbAim;
      } else if (sp > 20) {
        heading = Math.atan2(world.ship.vy, world.ship.vx);
      }
      if (sp > 26 || world.canAim) {
        var last = trail[trail.length - 1];
        if (!last || P.dist(last.x, last.y, world.ship.x, world.ship.y) > 5) {
          trail.push({ x: world.ship.x, y: world.ship.y });
          if (trail.length > 26) trail.shift();
        }
      }
    }
  }
  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.985; p.vy *= 0.985;
    }
  }

  // ---------- Win ----------
  function finishWin() {
    var t = world.t;
    var scrapN = level.scrap.length;
    var stars = starsFor(t, level.par);
    var timeBonus = Math.max(0, Math.round((level.par * 1.8 - t) * 60));
    var score = 300 * scrapN + timeBonus + stars * 200;
    var rec, prev, newBest = false, bestTime = t, bestScore = score;
    if (mode === 'daily') {
      prev = save.daily[dailyKey];
      var bt = prev ? Math.min(prev.bestTime, t) : t;
      var bs = prev ? Math.max(prev.bestScore, score) : score;
      newBest = !prev || score > prev.bestScore;
      save.daily[dailyKey] = { bestTime: bt, bestScore: bs, stars: Math.max(prev ? prev.stars || 0 : 0, stars) };
      bestTime = bt; bestScore = bs;
      writeSave();
    } else {
      prev = save.levels[levelIdx];
      rec = prev ? {
        stars: Math.max(prev.stars || 0, stars),
        bestTime: Math.min(prev.bestTime, t),
        bestScore: Math.max(prev.bestScore, score)
      } : { stars: stars, bestTime: t, bestScore: score };
      newBest = !prev || score > prev.bestScore;
      save.levels[levelIdx] = rec;
      bestScore = rec.bestScore; bestTime = rec.bestTime;
      writeSave();
    }
    showResult({ t: t, stars: stars, score: score, bestTime: bestTime, bestScore: bestScore, newBest: newBest });
  }

  function showResult(res) {
    overlay = 'result'; paused = false;
    var last = mode === 'level' && levelIdx === LEVELS.length - 1;
    $('res-kicker').textContent = mode === 'daily' ? 'DAILY COMPLETE' : (last ? 'FINAL LEVEL COMPLETE' : 'LEVEL COMPLETE');
    $('res-title').textContent = mode === 'daily' ? 'Daily · ' + prettyDate(dailyKey) : level.name;
    var starEls = elStars.children;
    for (var i = 0; i < 3; i++) starEls[i].classList.toggle('on', i < res.stars);
    $('res-time').textContent = res.t.toFixed(2) + 's';
    $('res-par').textContent = level.par + 's';
    $('res-score').textContent = String(res.score);
    $('res-best-lbl').textContent = mode === 'daily' ? 'Best Score' : 'Best';
    $('res-best').textContent = String(res.bestScore);
    var note = '';
    if (res.newBest) note += 'New best score! ';
    if (mode === 'daily') note += 'Local best time: ' + res.bestTime.toFixed(2) + 's.';
    else if (res.stars === 3) note += 'Par beaten. Perfect run!';
    else note += 'Finish under ' + level.par + 's for 3 stars.';
    if (last) note += ' You cleared every level!';
    $('res-note').textContent = note;
    $('btn-next').classList.toggle('hidden', mode !== 'level' || last);
    elResult.classList.remove('hidden');
    // star ping sounds, one by one
    for (var k = 0; k < res.stars; k++) (function (idx) { window.setTimeout(function () { if (overlay === 'result') Snd.star(idx); }, 180 + idx * 150); })(k);
  }

  // =====================================================================
  //  RENDERING
  // =====================================================================
  function render(ts) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (screen === 'play' && world) drawPlay(ts);
    else if (screen === 'map') drawMap(ts);
    else drawTitleScene(ts);
  }

  // ---------- Title scene ----------
  function drawTitleScene(t) {
    ctx.fillStyle = '#050a18'; ctx.fillRect(0, 0, cw, ch);
    var s = Math.max(cw / W, ch / H);
    var ox = (cw - W * s) / 2, oy = (ch - H * s) / 2;
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(s, s);
    ctx.drawImage(bg, 0, 0);
    // decorative planet, dotted flight path, scrap and a small ship
    var p = { x: 1040, y: 590, r: 138, s: 0, seed: 4242, ring: true };
    drawPlanet(ctx, p, t);
    var sx = 120, sy = 470;
    ctx.save();
    ctx.setLineDash([3, 13]); ctx.lineDashOffset = -t * 26;
    ctx.strokeStyle = 'rgba(63,227,255,0.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(470, 40, 1010, 150); ctx.stroke();
    ctx.restore();
    drawScrapShape(ctx, 690, 112, t, 0);
    drawScrapShape(ctx, 862, 120, t, 1);
    drawDockShape(ctx, 1012, 152, t, true);
    ctx.save();
    ctx.translate(sx, sy); ctx.rotate(-0.62);
    drawShipShape(ctx, 0, 0, 60, 2.4, 0);
    ctx.restore();
    ctx.restore();
  }

  // ---------- Play scene ----------
  function drawPlay(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#050a18'; ctx.fillRect(0, 0, cw, ch);
    var sh = shake > 0 ? shake * 8 : 0;
    var shx = (Math.random() * 2 - 1) * sh, shy = (Math.random() * 2 - 1) * sh;
    ctx.save();
    ctx.translate(playView.ox + shx, playView.oy + shy);
    ctx.scale(playView.scale, playView.scale);
    ctx.drawImage(bg, 0, 0);

    // twinkles
    var i;
    for (i = 0; i < twinkles.length; i++) {
      var tw = twinkles[i];
      var al = 0.18 + 0.42 * (0.5 + 0.5 * Math.sin(t * tw.sp + tw.ph));
      ctx.fillStyle = 'rgba(170,236,255,' + al.toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(tw.x, tw.y, tw.r, 0, TAU); ctx.fill();
    }

    // frame
    ctx.strokeStyle = 'rgba(63,227,255,0.16)'; ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    // start pad
    ctx.save();
    ctx.strokeStyle = 'rgba(120,170,230,0.28)'; ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 6]);
    ctx.beginPath(); ctx.arc(level.start.x, level.start.y, 24, 0, TAU); ctx.stroke();
    ctx.restore();

    // planets
    for (i = 0; i < world.planets.length; i++) drawPlanet(ctx, world.planets[i], t);
    // rocks
    for (i = 0; i < world.rocks.length; i++) drawRock(ctx, world.rocks[i]);
    // dock
    drawDockShape(ctx, level.dock.x, level.dock.y, t, world.remaining === 0);
    // scrap
    for (i = 0; i < world.scraps.length; i++) {
      var sc = world.scraps[i];
      if (!sc.got) drawScrapShape(ctx, sc.x, sc.y, t, i);
    }
    // pickup rings
    for (i = 0; i < scrapBursts.length; i++) {
      var sb = scrapBursts[i], k = sb.t / 0.5;
      ctx.strokeStyle = 'rgba(92,242,201,' + (0.7 * (1 - k)).toFixed(3) + ')'; ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.beginPath(); ctx.arc(sb.x, sb.y, 14 + k * 34, 0, TAU); ctx.stroke();
    }
    // trail
    if (trail.length > 1) {
      ctx.lineCap = 'round';
      for (i = 1; i < trail.length; i++) {
        var a = i / trail.length;
        ctx.strokeStyle = 'rgba(63,227,255,' + (a * 0.5).toFixed(3) + ')';
        ctx.lineWidth = 1 + a * 3.2;
        ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
      }
    }
    // debris
    for (i = 0; i < world.debris.length; i++) drawDebris(ctx, world.debris[i], t, i);

    // ship + aim
    var s = world.ship;
    if (world.status !== 'crashed') {
      if (world.held && drag) {
        drawAim(ctx, drag, t, world);
      } else if (world.canAim && kbUsed && world.status === 'flying') {
        drawAim(ctx, kbDragFromAngle(), t, world);
      }
      var hd = heading;
      if (world.held && drag) hd = Math.atan2(drag.ay - drag.py, drag.ax - drag.px);
      else if (world.canAim && kbUsed && world.status === 'flying') hd = kbAim;
      ctx.save();
      ctx.translate(s.x, s.y);
      if (world.canAim && world.status === 'flying') {
        ctx.save();
        ctx.rotate(t * 0.9);
        ctx.strokeStyle = 'rgba(63,227,255,0.55)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 6]);
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.stroke();
        ctx.restore();
      }
      ctx.rotate(hd);
      var sp = P.speed(world);
      drawShipShape(ctx, 0, 0, sp, 0, 0);
      ctx.restore();
    }

    // particles
    for (i = 0; i < particles.length; i++) {
      var p = particles[i], la = clamp(p.life / 0.6, 0, 1);
      ctx.globalAlpha = la;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + la * 0.6), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // crash flash (screen space)
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255,92,138,' + (flash * 0.2).toFixed(3) + ')';
      ctx.fillRect(0, 0, cw, ch);
    }
    // dim area outside the playfield
    ctx.fillStyle = 'rgba(3,7,18,0.55)';
    var px0 = playView.ox, py0 = playView.oy, pw = W * playView.scale, ph = H * playView.scale;
    ctx.fillRect(0, 0, cw, Math.max(0, py0));
    ctx.fillRect(0, py0 + ph, cw, Math.max(0, ch - py0 - ph));
    ctx.fillRect(0, py0, Math.max(0, px0), ph);
    ctx.fillRect(px0 + pw, py0, Math.max(0, cw - px0 - pw), ph);
    if (playView.portrait) {
      ctx.save();
      ctx.font = '600 13px system-ui, "Segoe UI", "DejaVu Sans", sans-serif';
      ctx.fillStyle = 'rgba(160,186,220,0.9)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('Rotate your phone sideways for a bigger view.', cw / 2, py0 + ph + 28);
      ctx.restore();
    }
  }

  function kbDragFromAngle() {
    var s = world.ship, pull = kbPower * CFG.maxPull;
    return { ax: s.x, ay: s.y, px: s.x - Math.cos(kbAim) * pull, py: s.y - Math.sin(kbAim) * pull, len: pull };
  }

  function drawAim(c, d, t, w) {
    var ax = d.ax, ay = d.ay, len = d.len, maxP = CFG.maxPull;
    var pull = len / maxP;
    var vx = (ax - d.px) * CFG.launchK, vy = (ay - d.py) * CFG.launchK;
    // trajectory preview
    var cw2 = P.cloneWorld(w);
    cw2.ship.vx = 0; cw2.ship.vy = 0;
    P.launch(cw2, vx, vy);
    var steps = Math.round(2.3 / P.DT), hitX = 0, hitY = 0, hit = false, dots = 0;
    for (var i = 0; i < steps; i++) {
      P.step(cw2);
      if (cw2.status === 'crashed') { hit = true; hitX = cw2.ship.x; hitY = cw2.ship.y; break; }
      if (cw2.status === 'won') break;
      if (i % 9 === 0) {
        var k = i / steps;
        ctx.fillStyle = 'rgba(155,233,255,' + (0.75 - k * 0.6).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(cw2.ship.x, cw2.ship.y, 3.4 - k * 1.8, 0, TAU); ctx.fill();
        dots++;
      }
    }
    if (hit) {
      ctx.strokeStyle = 'rgba(255,92,138,0.9)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hitX - 6, hitY - 6); ctx.lineTo(hitX + 6, hitY + 6); ctx.moveTo(hitX + 6, hitY - 6); ctx.lineTo(hitX - 6, hitY + 6); ctx.stroke();
    }
    // sling band
    var col = pull > 0.97 ? 'rgba(255,92,138,0.95)' : 'rgba(155,233,255,0.8)';
    ctx.strokeStyle = 'rgba(63,227,255,0.28)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(d.px, d.py); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(d.px, d.py); ctx.stroke();
    // handle
    ctx.fillStyle = '#081630'; ctx.strokeStyle = col; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(d.px, d.py, 9, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(d.px, d.py, 3, 0, TAU); ctx.fill();
    // launch direction arrow
    if (len > 10) {
      var dx = vx, dy = vy, dl = Math.sqrt(dx * dx + dy * dy) || 1;
      dx /= dl; dy /= dl;
      var alen = 26 + pull * 46;
      var ex = ax + dx * (24 + alen), ey = ay + dy * (24 + alen);
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(ax + dx * 24, ay + dy * 24); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ex + dx * 11, ey + dy * 11);
      ctx.lineTo(ex - dy * 6, ey + dx * 6);
      ctx.lineTo(ex + dy * 6, ey - dx * 6);
      ctx.closePath(); ctx.fill();
    }
    // power ring
    ctx.strokeStyle = 'rgba(63,227,255,0.2)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ax, ay, 26, 0, TAU); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(ax, ay, 26, -Math.PI / 2, -Math.PI / 2 + TAU * pull * 0.999); ctx.stroke();
  }

  // ---------- Shared art ----------
  function drawPlanet(c, p, t) {
    c.save();
    var pulse = 0.5 + 0.5 * Math.sin(t * 1.3 + p.x * 0.01);
    // gravity well rings
    c.strokeStyle = 'rgba(63,227,255,' + (0.07 + 0.05 * pulse).toFixed(3) + ')'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(p.x, p.y, p.r + 24 + pulse * 4, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(63,227,255,0.045)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(p.x, p.y, p.r + 52 + pulse * 7, 0, TAU); c.stroke();
    // glow
    var g = c.createRadialGradient(p.x, p.y, p.r * 0.92, p.x, p.y, p.r * 1.5);
    g.addColorStop(0, 'rgba(70,170,255,0.30)'); g.addColorStop(1, 'rgba(70,170,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(p.x, p.y, p.r * 1.5, 0, TAU); c.fill();
    if (p.ring) drawRing(c, p, t, false);
    // body
    var bgd = c.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.08, p.x, p.y, p.r);
    bgd.addColorStop(0, '#5b9be8'); bgd.addColorStop(0.45, '#2c5aae'); bgd.addColorStop(1, '#0b1a44');
    c.fillStyle = bgd; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill();
    // surface patches
    c.save();
    c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.clip();
    var rnd = rnd01(p.seed || 7);
    for (var i = 0; i < 6; i++) {
      var a = rnd() * TAU, d = rnd() * p.r * 0.78, cr = p.r * (0.1 + rnd() * 0.17);
      c.fillStyle = 'rgba(7,20,56,' + (0.22 + rnd() * 0.28).toFixed(3) + ')';
      c.beginPath(); c.ellipse(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, cr, cr * 0.6, rnd() * 3, 0, TAU); c.fill();
    }
    var sh = c.createLinearGradient(p.x - p.r, p.y - p.r, p.x + p.r, p.y + p.r);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(2,6,20,0.6)');
    c.fillStyle = sh; c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    c.restore();
    // rim + highlight
    c.strokeStyle = 'rgba(120,225,255,0.6)'; c.lineWidth = 2;
    c.beginPath(); c.arc(p.x, p.y, p.r - 1, 0, TAU); c.stroke();
    c.strokeStyle = 'rgba(224,246,255,0.55)'; c.lineWidth = Math.max(2, p.r * 0.05); c.lineCap = 'round';
    c.beginPath(); c.arc(p.x, p.y, p.r - p.r * 0.07, Math.PI * 1.06, Math.PI * 1.44); c.stroke();
    if (p.ring) drawRing(c, p, t, true);
    c.restore();
  }
  function drawRing(c, p, t, front) {
    c.save();
    c.translate(p.x, p.y); c.rotate(-0.36);
    var rx = p.r * 1.62, ry = p.r * 0.4;
    c.strokeStyle = front ? 'rgba(130,232,255,0.62)' : 'rgba(130,232,255,0.34)';
    c.lineWidth = Math.max(3, p.r * 0.07);
    c.beginPath();
    if (front) c.ellipse(0, 0, rx, ry, 0, 0, Math.PI); else c.ellipse(0, 0, rx, ry, 0, Math.PI, TAU);
    c.stroke();
    c.strokeStyle = front ? 'rgba(190,244,255,0.35)' : 'rgba(190,244,255,0.18)';
    c.lineWidth = Math.max(1.5, p.r * 0.025);
    c.beginPath();
    if (front) c.ellipse(0, 0, rx * 0.82, ry * 0.76, 0, 0, Math.PI); else c.ellipse(0, 0, rx * 0.82, ry * 0.76, 0, Math.PI, TAU);
    c.stroke();
    c.restore();
  }

  function drawRock(c, rk) {
    if (!rk._pts) return;
    c.save();
    c.translate(rk.x, rk.y);
    c.beginPath();
    var pts = rk._pts;
    c.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) c.lineTo(pts[i].x, pts[i].y);
    c.closePath();
    var g = c.createLinearGradient(-rk.r, -rk.r, rk.r, rk.r);
    g.addColorStop(0, '#33487f'); g.addColorStop(1, '#141f42');
    c.fillStyle = g; c.fill();
    c.strokeStyle = 'rgba(140,175,235,0.75)'; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();
    // facets
    c.strokeStyle = 'rgba(140,175,235,0.28)'; c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(pts[1].x * 0.7, pts[1].y * 0.7); c.lineTo(pts[4].x * 0.35, pts[4].y * 0.35);
    c.moveTo(pts[6].x * 0.65, pts[6].y * 0.65); c.lineTo(-pts[2].x * 0.2, -pts[2].y * 0.2);
    c.stroke();
    c.fillStyle = 'rgba(200,230,255,0.16)';
    c.beginPath(); c.ellipse(-rk.r * 0.28, -rk.r * 0.3, rk.r * 0.26, rk.r * 0.14, -0.6, 0, TAU); c.fill();
    c.restore();
  }

  function drawDebris(c, d, t, idx) {
    c.save();
    c.translate(d.x, d.y);
    var g = c.createRadialGradient(0, 0, 0, 0, 0, d.r * 2.3);
    g.addColorStop(0, 'rgba(255,92,138,0.34)'); g.addColorStop(1, 'rgba(255,92,138,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, d.r * 2.3, 0, TAU); c.fill();
    // trail
    var sp = Math.sqrt(d.vx * d.vx + d.vy * d.vy) || 1;
    c.strokeStyle = 'rgba(255,92,138,0.45)'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(0, 0); c.lineTo(-d.vx / sp * d.r * 2.2, -d.vy / sp * d.r * 2.2); c.stroke();
    c.rotate(t * 2.6 + idx);
    c.beginPath(); c.moveTo(d.r * 1.15, 0); c.lineTo(0, d.r * 0.8); c.lineTo(-d.r * 1.05, 0); c.lineTo(0, -d.r * 0.8); c.closePath();
    c.fillStyle = '#5d1b3c'; c.fill();
    c.strokeStyle = '#ff8fb0'; c.lineWidth = 2; c.lineJoin = 'round'; c.stroke();
    c.restore();
    // pulsing warning ring
    var pr = d.r + 5 + Math.sin(t * 6 + idx * 2) * 2;
    c.strokeStyle = 'rgba(255,92,138,' + (0.3 + 0.2 * Math.sin(t * 6 + idx * 2)).toFixed(3) + ')'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(d.x, d.y, pr, 0, TAU); c.stroke();
  }

  function drawScrapShape(c, x, y, t, idx) {
    c.save();
    c.translate(x, y);
    var g = c.createRadialGradient(0, 0, 2, 0, 0, 26);
    g.addColorStop(0, 'rgba(92,242,201,0.42)'); g.addColorStop(1, 'rgba(92,242,201,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 26, 0, TAU); c.fill();
    c.rotate(t * 1.1 + idx * 0.9);
    c.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = i / 6 * TAU;
      if (i === 0) c.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); else c.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
    }
    c.closePath();
    c.fillStyle = '#1f8a86'; c.fill();
    c.strokeStyle = '#8bf8de'; c.lineWidth = 2.6; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = '#04121f'; c.beginPath(); c.arc(0, 0, 4.4, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(155,255,232,0.85)'; c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, 4.4, 0, TAU); c.stroke();
    c.restore();
  }

  function drawDockShape(c, x, y, t, active) {
    c.save();
    c.translate(x, y);
    var col = active ? '92,242,201' : '96,124,178';
    if (active) {
      var g = c.createRadialGradient(0, 0, 4, 0, 0, 56);
      g.addColorStop(0, 'rgba(92,242,201,0.34)'); g.addColorStop(1, 'rgba(92,242,201,0)');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 56, 0, TAU); c.fill();
      var pr = 32 + Math.sin(t * 3.2) * 4;
      c.strokeStyle = 'rgba(92,242,201,' + (0.5 - Math.sin(t * 3.2) * 0.18).toFixed(3) + ')'; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, pr, 0, TAU); c.stroke();
    }
    // rotating outer dashes
    c.save();
    c.rotate(t * 0.5);
    c.setLineDash([6, 7]); c.strokeStyle = 'rgba(' + col + ',0.9)'; c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.stroke();
    c.restore();
    // inner ring
    c.fillStyle = active ? 'rgba(14,58,60,0.9)' : 'rgba(12,24,52,0.92)';
    c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(' + col + ',0.95)'; c.lineWidth = 2.2;
    c.beginPath(); c.arc(0, 0, 22, 0, TAU); c.stroke();
    // chevrons pointing in
    c.strokeStyle = 'rgba(' + col + ',0.95)'; c.lineWidth = 2.4; c.lineCap = 'round'; c.lineJoin = 'round';
    for (var i = 0; i < 4; i++) {
      c.save(); c.rotate(i * Math.PI / 2 + (active ? Math.sin(t * 2) * 0.15 : 0));
      c.beginPath(); c.moveTo(12, -5); c.lineTo(7, 0); c.lineTo(12, 5); c.stroke();
      c.restore();
    }
    c.fillStyle = 'rgba(' + col + ',1)';
    c.beginPath(); c.arc(0, 0, 3.2, 0, TAU); c.fill();
    // label
    c.font = '700 11px ui-monospace, "SF Mono", Consolas, "DejaVu Sans Mono", monospace';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = active ? 'rgba(146,250,224,0.95)' : 'rgba(120,146,196,0.75)';
    c.fillText(active ? 'DOCK' : 'DOCK · LOCKED', 0, 48);
    c.restore();
  }

  function drawShipShape(c, x, y, speed, scale, flame) {
    c.save();
    var sc = scale || 1;
    c.scale(sc, sc);
    if (speed > 30 || flame) {
      var fl = 9 + Math.random() * 7;
      var fg = c.createLinearGradient(-9, 0, -9 - fl, 0);
      fg.addColorStop(0, 'rgba(155,233,255,0.95)'); fg.addColorStop(1, 'rgba(63,227,255,0)');
      c.fillStyle = fg;
      c.beginPath(); c.moveTo(-8, -4.5); c.lineTo(-8 - fl, 0); c.lineTo(-8, 4.5); c.closePath(); c.fill();
    }
    // glow
    var g = c.createRadialGradient(0, 0, 2, 0, 0, 24 * sc);
    g.addColorStop(0, 'rgba(155,233,255,0.32)'); g.addColorStop(1, 'rgba(155,233,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.fill();
    // body
    c.beginPath(); c.moveTo(14, 0); c.lineTo(-9, 8.5); c.lineTo(-5, 0); c.lineTo(-9, -8.5); c.closePath();
    var bgd = c.createLinearGradient(-9, -8, 14, 8);
    bgd.addColorStop(0, '#f4fcff'); bgd.addColorStop(1, '#6cc9f2');
    c.fillStyle = bgd; c.fill();
    c.strokeStyle = '#eafaff'; c.lineWidth = 1.6; c.lineJoin = 'round'; c.stroke();
    // cockpit
    c.fillStyle = '#0a2247'; c.beginPath(); c.arc(3.5, 0, 2.7, 0, TAU); c.fill();
    c.fillStyle = 'rgba(155,233,255,0.9)'; c.beginPath(); c.arc(4.2, -0.7, 1, 0, TAU); c.fill();
    // wing tips
    c.strokeStyle = 'rgba(63,227,255,0.9)'; c.lineWidth = 1.8; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-8, -8.5); c.lineTo(-12, -11); c.moveTo(-8, 8.5); c.lineTo(-12, 11); c.stroke();
    c.restore();
  }

  // ---------- Map ----------
  function startFromMap(i) {
    if (i < 0 || i >= LEVELS.length) return;
    if (!isUnlocked(i)) { Snd.deny(); mapFlash = 1.2; mapFlashOk = false; refreshMapChrome(); mapSel = i; return; }
    startLevel(i);
  }
  function mapPointer(e) {
    var rect = canvas.getBoundingClientRect();
    var mx = (e.clientX - rect.left - mapLayout.ox) / mapLayout.scale;
    var my = (e.clientY - rect.top - mapLayout.oy) / mapLayout.scale;
    for (var i = 0; i < mapLayout.nodes.length; i++) {
      var n = mapLayout.nodes[i];
      if (P.dist(mx, my, n.x, n.y) < 46) { mapSel = i; startFromMap(i); return; }
    }
  }
  function starPath(c, cx, cy, r) {
    c.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.46 : r;
      if (i === 0) c.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else c.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    c.closePath();
  }
  function drawMap(t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#050a18'; ctx.fillRect(0, 0, cw, ch);
    var L = mapLayout;
    ctx.save();
    ctx.translate(L.ox, L.oy); ctx.scale(L.scale, L.scale);
    ctx.drawImage(L.wide ? bg : bgTall, 0, 0, L.lw, L.lh);
    var nodes = L.nodes, i;

    // route line
    for (i = 0; i < nodes.length - 1; i++) {
      var a = nodes[i], b = nodes[i + 1];
      var lit = isDone(i) && isDone(i + 1);
      var seg = isDone(i);
      ctx.save();
      ctx.lineCap = 'round';
      if (seg) {
        ctx.strokeStyle = 'rgba(63,227,255,0.22)'; ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = 'rgba(92,242,201,0.75)'; ctx.lineWidth = 2.4;
      } else {
        ctx.setLineDash([6, 10]); ctx.lineDashOffset = -t * 14;
        ctx.strokeStyle = 'rgba(96,124,178,0.42)'; ctx.lineWidth = 2.2;
      }
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }

    for (i = 0; i < nodes.length; i++) {
      var n = nodes[i], done = isDone(i), open = isUnlocked(i), sel = i === mapSel && mapSel >= 0;
      var lv = LEVELS[i];
      // halo
      if (open && !done) {
        var pr = 37 + Math.sin(t * 3 + i) * 3;
        ctx.strokeStyle = 'rgba(63,227,255,' + (0.35 + 0.2 * Math.sin(t * 3 + i)).toFixed(3) + ')'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(n.x, n.y, pr, 0, TAU); ctx.stroke();
      }
      if (sel && open) {
        ctx.strokeStyle = 'rgba(154,140,255,0.85)'; ctx.lineWidth = 2;
        ctx.setLineDash([5, 6]); ctx.lineDashOffset = t * 10;
        ctx.beginPath(); ctx.arc(n.x, n.y, 43, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
      }
      // body
      var g = ctx.createRadialGradient(n.x - 8, n.y - 10, 2, n.x, n.y, 28);
      if (done) { g.addColorStop(0, '#2c7fb8'); g.addColorStop(1, '#0d2a57'); }
      else if (open) { g.addColorStop(0, '#22427f'); g.addColorStop(1, '#0b1c42'); }
      else { g.addColorStop(0, '#0e1b3a'); g.addColorStop(1, '#080f24'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(n.x, n.y, 27, 0, TAU); ctx.fill();
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = done ? '#5cf2c9' : (open ? '#3fe3ff' : 'rgba(70,92,140,0.7)');
      if (!open) ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.arc(n.x, n.y, 27, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      // number
      ctx.font = '800 23px ui-monospace, "SF Mono", Consolas, "DejaVu Sans Mono", monospace';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = open ? '#ecf8ff' : '#4f6791';
      ctx.fillText(String(i + 1), n.x, n.y + 1);
      // stars
      var st = done ? save.levels[i].stars || 0 : 0;
      for (var k = 0; k < 3; k++) {
        starPath(ctx, n.x + (k - 1) * 19, n.y - 45, 8.5);
        ctx.fillStyle = k < st ? '#3fe3ff' : 'rgba(30,46,86,0.9)';
        ctx.fill();
        if (k < st) { ctx.strokeStyle = 'rgba(200,248,255,0.8)'; ctx.lineWidth = 1.2; ctx.stroke(); }
      }
      // label
      ctx.font = '600 15px system-ui, "Segoe UI", "DejaVu Sans", sans-serif';
      ctx.fillStyle = done ? '#d7efff' : (open ? '#a9c9ee' : '#4f6791');
      ctx.fillText(open ? lv.name : '???', n.x, n.y + 47);
      if (done) {
        ctx.font = '600 12px ui-monospace, "SF Mono", Consolas, "DejaVu Sans Mono", monospace';
        ctx.fillStyle = 'rgba(92,242,201,0.85)';
        ctx.fillText(save.levels[i].bestTime.toFixed(1) + 's', n.x, n.y + 63);
      }
    }
    ctx.restore();
  }

  // =====================================================================
  //  INPUT
  // =====================================================================
  function updateDrag(wx, wy) {
    if (!drag) return;
    var dx = drag.ax - wx, dy = drag.ay - wy, len = Math.sqrt(dx * dx + dy * dy);
    if (len > CFG.maxPull) { dx *= CFG.maxPull / len; dy *= CFG.maxPull / len; len = CFG.maxPull; }
    drag.len = len;
    drag.px = drag.ax - dx; drag.py = drag.ay - dy;
  }
  function onDown(e) {
    if (screen === 'map') { e.preventDefault(); mapPointer(e); return; }
    if (screen !== 'play' || overlay || !world || world.status !== 'flying' || !world.canAim) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    Snd.init();
    var w = s2w(e.clientX, e.clientY);
    drag = { id: e.pointerId, ax: world.ship.x, ay: world.ship.y, px: w.x, py: w.y, len: 0 };
    world.held = true;
    kbUsed = false;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    updateDrag(w.x, w.y);
  }
  function onMove(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    var w = s2w(e.clientX, e.clientY);
    updateDrag(w.x, w.y);
  }
  function onUp(e) {
    if (!drag || e.pointerId !== drag.id) return;
    e.preventDefault();
    var d = drag; drag = null;
    if (!world) return;
    world.held = false;
    if (d.len >= 14 && world.status === 'flying' && world.canAim) {
      launchShip((d.ax - d.px) * CFG.launchK, (d.ay - d.py) * CFG.launchK, d.len / CFG.maxPull);
    } else {
      Snd.ui();
    }
  }
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('touchmove', function (e) { if (e.target === canvas || screen === 'play') e.preventDefault(); }, { passive: false });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); }, { passive: false });

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (screen === 'play' && world) {
      if (overlay === 'result') {
        if (k === 'Enter') {
          e.preventDefault();
          if (mode === 'level' && levelIdx < LEVELS.length - 1) startLevel(levelIdx + 1); else restartCurrent();
        } else if (k === 'Escape') { showMap(); }
        return;
      }
      if (k === 'Escape' || k === 'p' || k === 'P') {
        e.preventDefault();
        if (overlay === 'pause') setPaused(false); else if (!overlay) setPaused(true);
        return;
      }
      if (overlay === 'pause') { if (k === 'Enter') { e.preventDefault(); setPaused(false); } return; }
      if (k === 'm' || k === 'M') { toggleMute(); return; }
      if (k === 'r' || k === 'R') { resetLevel(); Snd.ui(); return; }
      if (world.status === 'flying' && world.canAim) {
        var st = e.shiftKey ? 0.025 : 0.08;
        if (k === 'ArrowLeft' || k === 'a' || k === 'A') { kbAim -= st; kbUsed = true; e.preventDefault(); }
        else if (k === 'ArrowRight' || k === 'd' || k === 'D') { kbAim += st; kbUsed = true; e.preventDefault(); }
        else if (k === 'ArrowUp' || k === 'w' || k === 'W') { kbPower = Math.min(1, kbPower + 0.06); kbUsed = true; e.preventDefault(); }
        else if (k === 'ArrowDown' || k === 's' || k === 'S') { kbPower = Math.max(0.12, kbPower - 0.06); kbUsed = true; e.preventDefault(); }
        else if (k === ' ' || k === 'Enter') { kbUsed = true; launchShip(Math.cos(kbAim) * kbPower * CFG.maxSpeed, Math.sin(kbAim) * kbPower * CFG.maxSpeed, kbPower); e.preventDefault(); }
      } else if (k === ' ' || k.indexOf('Arrow') === 0) { e.preventDefault(); }
      return;
    }
    if (screen === 'map') {
      if (k === 'Escape') { e.preventDefault(); showTitle(); }
      else if (k === 'ArrowRight' || k === 'ArrowDown') { mapSel = Math.min(LEVELS.length - 1, mapSel + 1); Snd.ui(); e.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'ArrowUp') { mapSel = Math.max(0, mapSel - 1); Snd.ui(); e.preventDefault(); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); startFromMap(mapSel); }
      return;
    }
    if (screen === 'title') {
      if (k === 'Enter') { e.preventDefault(); continueGame(); }
      else if (k === 'm' || k === 'M') { toggleMute(); }
    }
  });

  // Buttons
  $('btn-play').addEventListener('click', function () { Snd.init(); continueGame(); });
  $('btn-daily').addEventListener('click', function () { Snd.init(); startDaily(); });
  $('btn-map').addEventListener('click', function () { Snd.ui(); showMap(); });
  $('btn-mute-title').addEventListener('click', toggleMute);
  $('btn-map-back').addEventListener('click', function () { Snd.ui(); showTitle(); });
  $('btn-back').addEventListener('click', function () { if (overlay === 'pause') setPaused(false); Snd.ui(); showMap(); });
  $('btn-pause').addEventListener('click', function () { if (!overlay) setPaused(true); });
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-resume').addEventListener('click', function () { setPaused(false); });
  $('btn-restart').addEventListener('click', function () { Snd.ui(); restartCurrent(); });
  $('btn-pause-map').addEventListener('click', function () { Snd.ui(); showMap(); });
  $('btn-pause-mute').addEventListener('click', toggleMute);
  $('btn-next').addEventListener('click', function () { if (mode === 'level' && levelIdx < LEVELS.length - 1) startLevel(levelIdx + 1); });
  $('btn-retry').addEventListener('click', function () { Snd.ui(); restartCurrent(); });
  $('btn-result-map').addEventListener('click', function () { Snd.ui(); showMap(); });

  // ---------- Main loop ----------
  function frame(ts) {
    window.requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
    lastTs = ts;
    if (!paused) update(dt);
    render(nowT);
    // HUD text
    if (screen === 'play' && world && level) {
      setText(elScrap, 'scrap', (level.scrap.length - world.remaining) + '/' + level.scrap.length);
      setText(elTime, 'time', world.t.toFixed(1));
      if (overlay === null && paused === false) elHud.classList.remove('hud-paused');
    }
  }

  window.addEventListener('resize', computeViews);
  window.addEventListener('orientationchange', function () { window.setTimeout(computeViews, 120); });

  // ---------- Boot ----------
  buildBackdrops();
  computeViews();
  Snd.setMuted(!!save.muted);
  updateMuteButtons();
  setScreen('title');
  window.requestAnimationFrame(frame);

  // Small debug / test hook (used by the automated tests; harmless in play).
  window.__SS = {
    saveKey: SAVE_KEY,
    get screen() { return screen; },
    get mode() { return mode; },
    get overlay() { return overlay; },
    get paused() { return paused; },
    get world() { return world; },
    get level() { return level; },
    get levelIdx() { return levelIdx; },
    get dailyKey() { return dailyKey; },
    get save() { return save; },
    get mapSel() { return mapSel; },
    view: function () { return { scale: playView.scale, ox: playView.ox, oy: playView.oy, cw: cw, ch: ch, dpr: dpr }; },
    toClient: function (x, y) {
      var r = canvas.getBoundingClientRect();
      return { x: r.left + playView.ox + x * playView.scale, y: r.top + playView.oy + y * playView.scale };
    },
    mapToClient: function (i) {
      var r = canvas.getBoundingClientRect(), n = mapLayout.nodes[i];
      return { x: r.left + mapLayout.ox + n.x * mapLayout.scale, y: r.top + mapLayout.oy + n.y * mapLayout.scale };
    },
    startLevel: startLevel, startDaily: startDaily, showMap: showMap, showTitle: showTitle,
    pause: function () { if (!overlay) setPaused(true); }, resume: function () { setPaused(false); },
    restart: restartCurrent, finishNow: function () { if (world && world.status === 'won') finishWin(); },
    dailySolution: function () { var g = dailyCache[todayKey()]; return g ? g.solution : null; }
  };
})();
