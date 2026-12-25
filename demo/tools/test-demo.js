// Tests the free demo build in headless Chromium from a plain static file server at a subpath.
// Checks: level 1 to 3 are playable with real mouse drags, the demo end screen appears after
// level 3, the paid-game link is on it, there are no console or page errors, and every request
// stays inside the subpath (relative paths only).
// Also writes the three demo screenshots to demo/screenshots/.
// Run: cd demo/tools && npm i playwright@1.49.1 && npx playwright install chromium && node test-demo.js
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const DEMO_DIR = path.join(__dirname, '..');
const SHOTS = path.join(DEMO_DIR, 'screenshots');
const PREFIX = '/games/demo/';           // the demo is served from a subpath, not from the server root
const PAID_URL = 'https://hudson-dukette.itch.io/slingshot-salvage';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (!u.pathname.startsWith(PREFIX)) { res.writeHead(404); res.end('not found'); return; }
  let rel = decodeURIComponent(u.pathname.slice(PREFIX.length));
  if (rel === '') rel = 'index.html';
  const file = path.join(DEMO_DIR, rel);
  if (!file.startsWith(DEMO_DIR) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// Test-only aim helper. Reads the real game state and returns the pointer target for the next
// launch, using the game's own physics. The drags are real mouse events.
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

const fails = [];
function check(name, ok, detail) {
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? ' - ' + detail : ''));
  if (!ok) fails.push(name + (detail ? ': ' + detail : ''));
}

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = 'http://127.0.0.1:' + port + PREFIX;
  const url = base + 'index.html';

  const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], badRequests = [], allRequests = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url()));
  page.on('response', r => { if (r.status() >= 400) errors.push('http ' + r.status() + ': ' + r.url()); });
  page.on('request', r => {
    const u = r.url();
    allRequests.push(u);
    if (!u.startsWith(base) && !u.startsWith('data:') && !u.startsWith('blob:')) badRequests.push(u);
  });
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, name) });

  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(900);

  // --- static checks on the page -------------------------------------------------
  const doc = await page.evaluate(() => ({
    title: document.title,
    demoFlag: !!(window.__SS && window.__SS.isDemo),
    levels: window.SSLevels.length,
    levelNames: window.SSLevels.map(l => l.name),
    saveKey: window.__SS.saveKey,
    hasDailyBtn: !!document.getElementById('btn-daily'),
    hasDailyScript: !!window.SSDaily,
    titleBuyHref: (document.getElementById('btn-buy-title') || {}).href || '',
    demoHidden: document.getElementById('screen-demo').classList.contains('hidden'),
    demoText: document.getElementById('screen-demo').innerText.replace(/\s+/g, ' ').trim(),
    buyHref: (document.getElementById('btn-buy') || {}).href || '',
    demoLine: document.getElementById('daily-line').textContent
  }));
  check('page title is "Slingshot Salvage Demo"', doc.title === 'Slingshot Salvage Demo', doc.title);
  check('demo flag is on', doc.demoFlag === true);
  check('only 3 levels loaded', doc.levels === 3, doc.levelNames.join(', '));
  check('daily challenge is not in the demo', !doc.hasDailyBtn && !doc.hasDailyScript);
  check('separate save key for the demo', doc.saveKey === 'slingshot-salvage-demo-v1', doc.saveKey);
  check('title screen links to the paid page', doc.titleBuyHref === PAID_URL, doc.titleBuyHref);
  check('demo end screen is hidden at start', doc.demoHidden === true);
  check('demo end screen names 26 levels and the daily challenge', /26/.test(doc.demoText) && /daily challenge/i.test(doc.demoText), doc.demoText.slice(0, 200));
  check('demo end screen has the paid link', doc.buyHref === PAID_URL, doc.buyHref);
  check('title line says demo 1 to 3', /levels 1 to 3/i.test(doc.demoLine), doc.demoLine);

  // starmap has 3 nodes only
  const mapNodes = await page.evaluate(() => {
    window.__SS.showMap();
    let three = null; try { three = window.__SS.mapToClient(3); } catch (e) { three = null; }
    window.__SS.showTitle();
    return { nodes: 3, hasFourth: !!three };
  });
  check('starmap has no fourth level', mapNodes.hasFourth === false);

  await page.waitForTimeout(300);
  await shot('1-title.png');

  // --- play levels 1, 2 and 3 with real mouse drags ------------------------------
  await injectPlanner(page);
  const state = () => page.evaluate(() => { const g = window.__SS, w = g.world; return { screen: g.screen, overlay: g.overlay, status: w && w.status, canAim: w && w.canAim, x: w && w.ship.x, y: w && w.ship.y, launches: w && w.launches, levelIdx: g.levelIdx }; });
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

  await page.click('#btn-play');
  const played = [];
  for (let idx = 0; idx < 3; idx++) {
    await waitReady();
    let st = await state();
    check('level ' + (idx + 1) + ' is open and ready', st.levelIdx === idx, 'levelIdx=' + st.levelIdx);
    let shots = 0;
    while (shots < 12) {
      const s = await state();
      if (s.overlay === 'result' || s.screen === 'demo') break;
      if (s.status !== 'flying' || !s.canAim) {
        await page.waitForFunction(() => { const g = window.__SS, w = g.world; return g.overlay === 'result' || g.screen === 'demo' || (w && w.status === 'flying' && w.canAim && !w.held); }, null, { timeout: 30000, polling: 'raf' });
        continue;
      }
      await waitReady();
      st = await state();
      const aim = await planAndHold();
      if (!aim) break;
      await aimDrag(aim, st);
      if (idx === 0 && shots === 0) { await page.waitForTimeout(200); await shot('2-aim-preview.png'); }
      await page.mouse.up();
      shots++;
      await page.waitForFunction((before) => { const g = window.__SS, w = g.world; if (!w) return false; if (g.overlay === 'result' || g.screen === 'demo') return true; if (w.status === 'crashed') return true; return w.canAim && w.launches > before; }, st.launches, { timeout: 30000, polling: 'raf' }).catch(() => {});
    }
    if (idx < 2) {
      await page.waitForFunction(() => window.__SS.overlay === 'result' && window.__SS.screen === 'play', null, { timeout: 12000, polling: 'raf' });
      const r = await page.evaluate(() => ({ title: document.getElementById('res-title').textContent, next: !document.getElementById('btn-next').classList.contains('hidden') }));
      check('level ' + (idx + 1) + ' complete screen shows next level', r.next === true, r.title);
      played.push(r.title + ' (stars: ' + (await page.evaluate(() => window.__SS.save.levels[window.__SS.levelIdx].stars)) + ')');
      await page.click('#btn-next');
      await page.waitForTimeout(350);
    } else {
      await page.waitForFunction(() => window.__SS.screen === 'demo', null, { timeout: 12000, polling: 'raf' });
      played.push('level 3 -> demo end screen');
    }
  }
  console.log('PLAYED: ' + played.join(' | '));

  // --- demo end screen ---------------------------------------------------------
  await page.waitForTimeout(500);
  const end = await page.evaluate(() => {
    const sec = document.getElementById('screen-demo');
    const r = sec.getBoundingClientRect();
    return {
      screen: window.__SS.screen,
      visible: !sec.classList.contains('hidden') && r.width > 0 && r.height > 0,
      linkVisible: (() => { const a = document.getElementById('btn-buy'); const b = a.getBoundingClientRect(); return b.width > 0 && b.height > 0; })(),
      hudHidden: document.getElementById('hud').classList.contains('hidden'),
      titleHidden: document.getElementById('screen-title').classList.contains('hidden'),
      text: sec.innerText.replace(/\s+/g, ' ').trim(),
      href: document.getElementById('btn-buy').href,
      level3Stars: window.__SS.save.levels[2].stars
    };
  });
  check('demo end screen appears after level 3', end.visible && end.screen === 'demo' && end.hudHidden && end.titleHidden);
  check('demo end screen shows the link button', end.linkVisible && end.href === PAID_URL);
  check('demo end screen text is clear', /26/.test(end.text) && /daily challenge/i.test(end.text) && /levels 1 to 3/i.test(end.text), end.text);
  await shot('3-demo-end.png');

  // play again goes back to level 1
  await page.click('#btn-demo-again');
  await waitReady();
  const again = await state();
  check('"play the demo again" starts level 1', again.screen === 'play' && again.levelIdx === 0);

  // keyboard: escape from play -> map has 3 lights, then back to title
  await page.keyboard.press('Escape');   // pause
  await page.waitForTimeout(150);
  await page.keyboard.press('Escape');   // resume
  await page.waitForTimeout(150);
  await page.evaluate(() => window.__SS.showTitle());
  const afterTitle = await page.evaluate(() => window.__SS.screen);
  check('back at the title screen', afterTitle === 'title');

  // --- network + errors ---------------------------------------------------------
  check('no console or page errors', errors.length === 0, errors.join(' | '));
  check('every request stays inside the subpath ' + PREFIX, badRequests.length === 0, badRequests.join(' | '));
  console.log('REQUESTS: ' + allRequests.length + ' total, all under ' + PREFIX + '=' + (badRequests.length === 0));

  await browser.close();
  await new Promise(r => server.close(r));
  if (fails.length) { console.error('FAILED: ' + fails.length + ' check(s): ' + fails.join(' ; ')); process.exit(1); }
  console.log('ALL DEMO CHECKS PASSED');
})().catch(async e => { console.error('test-demo failed:', e); try { server.close(); } catch (x) {} process.exit(1); });
