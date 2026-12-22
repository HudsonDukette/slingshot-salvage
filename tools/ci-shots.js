// Retakes the five itch.io screenshots (1280x720) from the real game in headless Chromium.
// Used by the "Build assets" GitHub workflow. Run from the repo root after Playwright is installed:
//   cd tools && npm init -y && npm i playwright@1.49.1 && npx playwright install chromium
//   cd .. && node tools/ci-shots.js
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const GAME = 'file://' + path.join(__dirname, '..', 'game', 'index.html');
const OUT = path.join(__dirname, '..', 'screenshots');

// Test-only aim helper. It reads the real game state and returns the pointer target (px, py) in
// world units for the next launch, using the game's own physics. The drags are real mouse events.
async function injectPlanner(page) {
  await page.evaluate(() => {
    window.__PLAN = function () {
      const P = window.SSPhysics, SV = window.SSSolver, g = window.__SS, w0 = g.world, lv = g.level;
      if (!w0 || w0.status !== 'flying' || !w0.canAim) return null;
      const CFG = P.CFG, maxSteps = Math.ceil(6.5 / P.DT);
      const rng = SV.mulberry32(20261222);
      const offs = [0, 0.05, -0.05, 0.12, -0.12, 0.24, -0.24, 0.4, -0.4], sp = [0.82, 0.95, 1.08, 1.22];
      function stepUntil(w) { let n = 0; while (w.status === 'flying' && !w.canAim && n < maxSteps) { P.step(w); n++; } return w; }
      function simFrom(w, a) { const c = P.cloneWorld(w); c.held = false; P.launch(c, a.vx, a.vy); return stepUntil(c); }
      function candidates(w) {
        const targets = [];
        for (const s of w.scraps) if (!s.got) targets.push(s);
        targets.push(lv.dock);
        for (let i = 0; i < 3; i++) targets.push({ x: 70 + rng() * (CFG.W - 140), y: 70 + rng() * (CFG.H - 140) });
        const out = [];
        for (const t of targets) {
          const base = Math.atan2(t.y - w.ship.y, t.x - w.ship.x), dist = P.dist(w.ship.x, w.ship.y, t.x, t.y);
          for (const o of offs) for (const k of sp) { const s = Math.min(CFG.maxSpeed, 110 + dist * k); out.push({ vx: Math.cos(base + o) * s, vy: Math.sin(base + o) * s }); }
        }
        return out;
      }
      let beam = [{ w: P.cloneWorld(w0), first: null }];
      for (let d = 0; d < 7; d++) {
        const next = []; let win = null;
        for (const node of beam) {
          if (node.w.status !== 'flying' || !node.w.canAim) continue;
          for (const a of candidates(node.w)) {
            const c = simFrom(node.w, a);
            const first = node.first || a;
            if (c.status === 'won') { if (!win || c.t < win.t) win = { t: c.t, first }; continue; }
            if (c.status === 'flying') next.push({ w: c, first, key: c.remaining * 1000 + c.t * 0.05 - c.launches * 0.01 });
          }
        }
        if (win) return { px: Math.round((w0.ship.x - win.first.vx / CFG.launchK) * 100) / 100, py: Math.round((w0.ship.y - win.first.vy / CFG.launchK) * 100) / 100 };
        next.sort((a, b) => a.key - b.key);
        beam = next.slice(0, 9);
        if (!beam.length) break;
      }
      let best = null;
      for (const a of candidates(beam[0] ? beam[0].w : w0)) {
        const c = simFrom(w0, a);
        if (c.status === 'crashed') continue;
        let got = 0; for (let i = 0; i < lv.scrap.length; i++) if (!w0.scraps[i].got && c.scraps[i].got) got++;
        let dd = 1e9; for (const s of c.scraps) if (!s.got) dd = Math.min(dd, P.dist(c.ship.x, c.ship.y, s.x, s.y));
        if (c.status === 'won') dd = -1e6;
        const sc = got * 10000 - dd;
        if (!best || sc > best.sc) best = { sc, a };
      }
      if (!best) return null;
      return { px: Math.round((w0.ship.x - best.a.vx / CFG.launchK) * 100) / 100, py: Math.round((w0.ship.y - best.a.vy / CFG.launchK) * 100) / 100 };
    };
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })).newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (name) => page.screenshot({ path: path.join(OUT, name) });
  const state = () => page.evaluate(() => { const g = window.__SS, w = g.world; return { screen: g.screen, overlay: g.overlay, status: w && w.status, canAim: w && w.canAim, x: w && w.ship.x, y: w && w.ship.y, launches: w && w.launches }; });
  const waitReady = () => page.waitForFunction(() => { const g = window.__SS, w = g.world; return g.screen === 'play' && g.overlay === null && w && w.status === 'flying' && w.canAim && !w.held; }, null, { timeout: 30000, polling: 'raf' });
  async function planAndHold() {
    return page.evaluate(() => { const w = window.__SS.world; if (!w || !w.canAim || w.status !== 'flying') return null; w.held = true; const a = window.__PLAN(); if (!a) w.held = false; return a; });
  }
  async function aimDrag(aim, ship) {
    const a = await page.evaluate(([x, y]) => window.__SS.toClient(x, y), [ship.x, ship.y]);
    const b = await page.evaluate(([x, y]) => window.__SS.toClient(x, y), [aim.px, aim.py]);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await page.mouse.move(b.x, b.y, { steps: 6 });
  }

  await page.goto(GAME, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  await shot('1-title.png');

  await page.click('#btn-map');
  await page.waitForTimeout(500);
  await shot('2-starmap.png');
  const n1 = await page.evaluate(() => window.__SS.mapToClient(0));
  await page.mouse.click(n1.x, n1.y);
  await page.waitForFunction(() => window.__SS.screen === 'play', null, { timeout: 8000 });
  await injectPlanner(page);

  // Level 1: hold the drag so the aim preview is visible, take 3-aim-preview.png, release, win.
  await waitReady();
  let st = await state();
  let aim = await planAndHold();
  if (!aim) throw new Error('planner found no aim for level 1');
  await aimDrag(aim, st);
  await page.waitForTimeout(180);
  await shot('3-aim-preview.png');
  await page.mouse.up();
  await page.waitForFunction(() => window.__SS.overlay === 'result', null, { timeout: 30000, polling: 'raf' });

  // Level 2: take the mid-flight shot, then keep playing with real drags until the level is won.
  await page.click('#btn-next');
  await waitReady();
  let flightShotDone = false, shots = 0;
  while (shots < 10) {
    const s = await state();
    if (s.overlay === 'result') break;
    if (s.status !== 'flying' || !s.canAim) {
      await page.waitForFunction(() => { const g = window.__SS, w = g.world; return g.overlay === 'result' || (w && w.status === 'flying' && w.canAim && !w.held); }, null, { timeout: 30000, polling: 'raf' });
      continue;
    }
    await waitReady();
    st = await state();
    aim = await planAndHold();
    if (!aim) break;
    await aimDrag(aim, st);
    await page.mouse.up();
    shots++;
    if (!flightShotDone) {
      flightShotDone = true;
      await page.waitForTimeout(1500);
      await shot('4-flight.png');
    }
    await page.waitForFunction((before) => { const g = window.__SS, w = g.world; if (!w) return false; if (g.overlay === 'result') return true; if (w.status === 'crashed') return true; return w.canAim && w.launches > before; }, st.launches, { timeout: 30000, polling: 'raf' }).catch(() => {});
  }
  await page.waitForFunction(() => window.__SS.overlay === 'result', null, { timeout: 10000, polling: 'raf' });
  await page.waitForTimeout(1000);
  await shot('5-level-complete.png');

  await browser.close();
  const files = ['1-title.png', '2-starmap.png', '3-aim-preview.png', '4-flight.png', '5-level-complete.png'];
  const missing = files.filter(f => !fs.existsSync(path.join(OUT, f)) || fs.statSync(path.join(OUT, f)).size < 20000);
  if (errors.length) { console.error('Page errors:', errors.join(' | ')); process.exit(1); }
  if (missing.length) { console.error('Missing screenshots:', missing.join(', ')); process.exit(1); }
  console.log('screenshots written:', files.join(', '));
})().catch(e => { console.error('ci-shots failed:', e); process.exit(1); });
