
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
      else if (k === 'ArrowRight' || k === 'ArrowDown') { mapSel = Math.min(23, mapSel + 1); Snd.ui(); e.preventDefault(); }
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
