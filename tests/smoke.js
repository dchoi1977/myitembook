// MIB smoke test — boots the real app against an in-browser fake Supabase and walks the main screens.
// Usage: cd tests && npm i && node smoke.js            (mobile + desktop)
//        node smoke.js mobile | desktop | phase         (one scenario)
// Exit code 1 on any page error or failed step. Screenshots go to tests/out/.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), OUT = path.join(__dirname, 'out'), NM = path.join(__dirname, 'node_modules');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.webp': 'image/webp' };
const CDN = {
  'react.production.min.js': path.join(NM, 'react/umd/react.production.min.js'),
  'react-dom.production.min.js': path.join(NM, 'react-dom/umd/react-dom.production.min.js'),
  'htm.umd.js': path.join(NM, 'htm/dist/htm.umd.js'),
  'supabase.js': path.join(__dirname, 'mock-supabase.js'),
};
const srv = http.createServer((q, s) => {
  let f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0].split('#')[0]));
  if (f.endsWith(path.sep)) f = path.join(f, 'index.html');
  fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); return s.end() } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); s.end(b) });
});

async function scenario(browser, port, name, opts) {
  const ctx = await browser.newContext(opts.device ? { ...devices[opts.device] } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console ' + m.text().slice(0, 200)) });
  await page.addInitScript(o => { Object.assign(window, o); try { localStorage.setItem('mib_seen_updates', '9999') } catch (e) {} }, opts.init || {});
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
    const u = r.request().url(); const k = Object.keys(CDN).find(k => u.includes(k));
    if (k) return r.fulfill({ path: CDN[k], contentType: 'text/javascript' });
    if (/functions\/v1\//.test(u)) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
    if (/fonts\.(googleapis|gstatic)/.test(u)) return r.fulfill({ status: 200, contentType: 'text/css', body: '' });
    return r.fulfill({ status: 404, body: '' });
  });
  const step = async (label, fn) => { try { await fn(); console.log('  ✓', label) } catch (e) { errs.push('step ' + label + ': ' + e.message.split('\n')[0]); console.log('  ✗', label) } };
  console.log(name);
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await step('home renders', () => page.waitForSelector('.tabbar, .desk-nav, nav', { timeout: 20000 }));
  // close anything that pops on first open (update notes, welcome-back, consent)
  for (let i = 0; i < 4; i++) { const b = page.locator('[aria-label="닫기"]:visible, button:has-text("닫기"):visible, button:has-text("건너뛰기"):visible').first(); if (await b.count()) await b.click({ timeout: 2000 }).catch(() => {}); else break }
  await page.screenshot({ path: path.join(OUT, name + '-home.png') });
  if (opts.phase) {
    await step('continue sheet visible', () => page.waitForSelector('.cont-ov', { timeout: 8000 }));
    await step('agree', async () => { await page.click('text=동의하고 계속 쓰기'); await page.waitForSelector('.cont-ov', { state: 'detached', timeout: 6000 }) });
    await step('consent stored', async () => { const c = await page.evaluate(() => window.__CONSENT); if (!c || !c.extend || !c.extend.agree) throw new Error('not stored') });
  } else {
    if (opts.photo) {
      await step('photo gem baked', () => page.waitForFunction(() => { const i = document.querySelector('.gem.photo img'); return i && i.naturalWidth > 200 }, null, { timeout: 15000 }));
      await step('turn off returns vector', async () => { await page.evaluate(() => gpSet('off', 'admin')); await page.waitForFunction(() => !document.querySelector('.gem.photo'), null, { timeout: 4000 }); await page.evaluate(() => gpSet('admin', 'admin')); await page.waitForSelector('.gem.photo') });
      await step('hidden from testers', async () => { if (await page.evaluate(() => { gpSet('admin', 'tester'); const r = GP.on(); gpSet('admin', 'admin'); return r })) throw new Error('visible') });
      await step('share drawable', async () => { const ok = await page.evaluate(async () => { const c = await gemDrawable({ stone: '호박', form: '군집', polish: 6 }, 'x', 'k', 340, 365); return c.width === 680 && c.getContext('2d').getImageData(340, 440, 1, 1).data[3] > 200 }); if (!ok) throw new Error('blank') });
    }
    for (const tab of ['한 걸음', '소식', '친구', '나']) {
      await step('tab ' + tab, async () => { await page.locator(`button:has-text("${tab}")`).first().click({ timeout: 5000 }); await page.waitForTimeout(500) });
    }
    await page.screenshot({ path: path.join(OUT, name + '-me.png'), fullPage: false });
  }
  await ctx.close();
  const real = errs.filter(e => !/테스트용 오류/.test(e));
  if (real.length) console.log('  errors:', real);
  return real.length;
}

srv.listen(0, '127.0.0.1', async () => {
  const port = srv.address().port; const which = process.argv[2];
  const browser = await chromium.launch(); let bad = 0;
  try {
    if (!which || which === 'mobile') bad += await scenario(browser, port, 'mobile', { device: 'Pixel 7' });
    if (!which || which === 'desktop') bad += await scenario(browser, port, 'desktop', {});
    if (!which || which === 'photo') bad += await scenario(browser, port, 'photo', { device: 'Pixel 7', photo: true, init: { __GEM: 'admin' } });
    if (!which || which === 'phase') bad += await scenario(browser, port, 'phase', { device: 'Pixel 7', phase: true, init: { __PHASE: { stage: 'extended', cbt_end: '2026-11-17', label: '1기 연장 운영' } } });
  } finally { await browser.close(); srv.close() }
  console.log(bad ? `FAILED (${bad})` : 'ALL OK'); process.exit(bad ? 1 : 0);
});
