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
    for (var i = 0; i < 24; i++) {
      if (wide) {
        var row = Math.floor(i / 6), col = i % 6;
        nodes.push({ x: row % 2 === 0 ? 118 + col * 209 : 1162 - col * 209, y: 116 + row * 164 });
      } else {
        var r2 = Math.floor(i / 4), c2 = i % 4;
        nodes.push({ x: r2 % 2 === 0 ? 102 + c2 * 172 : 618 - c2 * 172, y: 100 + r2 * 172 });
      }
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
    setText($('title-progress'), 'tp', totalStars() + ' / 72 stars');
    var idx = nextLevelIdx();
    var any = totalStars() > 0;
    setText($('btn-play'), 'play', !any ? 'Play' : (totalStars() >= 72 ? 'Replay Levels' : 'Continue: Level ' + ('0' + (idx + 1)).slice(-2)));
    var dk = todayKey();
    var rec = save.daily[dk];
    $('daily-line').textContent = 'Daily ' + prettyDate(dk) + (rec ? '  ·  local best ' + rec.bestScore + ' pts, ' + rec.bestTime.toFixed(2) + 's' : '  ·  one layout for everyone today');
    updateMuteButtons();
  }
  function refreshMapChrome() {
    setText($('map-stars'), 'ms', totalStars() + ' / 72 stars');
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
      ctx.globalAlpha = 1;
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
