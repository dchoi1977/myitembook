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
  await page.addInitScript(o => { Object.assign(window, o); try { localStorage.setItem('mib_seen_updates', '9999'); if (!sessionStorage.getItem('fs_default')) localStorage.setItem('mib_fullscreen', '0') } catch (e) {} }, opts.init || {});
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
    if (opts.photo) await step('summon while baking', async () => { const was = await page.evaluate(() => { window.__gp = gemPhoto; const d = document.createElement('div'); d.id = 'sm'; d.style.cssText = 'position:fixed;inset:0;z-index:999;background:#F4F1E9;display:grid;place-items:center'; document.body.append(d); window.gemPhoto = (...a) => new Promise(r => setTimeout(r, 2600)).then(() => window.__gp(...a)); ReactDOM.createRoot(d).render(React.createElement(GemView, { g: { stone: '자수정', form: '군집', polish: 6, marks: { aura: 2, setting: 2 } }, seed: 'sm' + Date.now(), size: 300 })) });
      await page.waitForSelector('#sm .gem.summon'); await page.waitForTimeout(1000); await page.screenshot({ path: path.join(OUT, 'summon-1.png') }); await page.waitForSelector('#sm .gem.photo.summoned img', { timeout: 9000 }); await page.waitForTimeout(180); await page.screenshot({ path: path.join(OUT, 'summon-2.png') }); await page.waitForTimeout(1800); await page.screenshot({ path: path.join(OUT, 'summon-3.png') }); await page.evaluate(() => { window.gemPhoto = window.__gp; document.getElementById('sm').remove() }) });
    if (opts.photo) for (const first of [false, true]) await step('no old gem on entry ' + (first ? '(new device)' : '(return visit)'), async () => {
      if (first) await page.evaluate(() => localStorage.removeItem('mib_gemphoto'));
      await page.addInitScript(() => { window.__old = []; const f = () => { document.querySelectorAll('.gem:not(.summon) svg, .medal:not(.rl-wait) svg, .crest-ic:not(.rl-wait) svg').forEach(e => window.__old.push(e.parentElement.className)); requestAnimationFrame(f) }; requestAnimationFrame(f) });
      const t = Date.now(); await page.reload(); await page.waitForSelector('.gem.photo.live img', { timeout: 15000 }); const ms = Date.now() - t; await page.waitForTimeout(1500); const old = await page.evaluate(() => [...new Set(window.__old)]); if (old.length) throw new Error('old graphics seen: ' + old.join()); console.log('    photo after ' + ms + ' ms') });
    if (opts.photo) await step('effect layers', () => page.waitForFunction(() => { const L = [...document.querySelectorAll('.gem.photo.live .fx')]; return L.length >= 3 && L.every(i => i.naturalWidth > 200) }, null, { timeout: 15000 }));
    if (opts.photo) await step('every awakening bakes', async () => { const bad = await page.evaluate(async () => { const real = awakenings, out = []; for (const a of AWAKEN) { try { const P = gfxPlan({ stone: '오팔', form: '군집', polish: 5, marks: { aura: 3, stars: 2 } }, 't'); P.aw = new Set([a.k]); ['halo', 'ring', 'front'].forEach(k => gfxCanvas(P, k, 120)); if (gfxHasInner(P)) gfxInner(P, 120, 90) } catch (e) { out.push(a.k + ':' + e.message) } } return out }); if (bad.length) throw new Error(bad.join()) });
    if (opts.photo) for (const [k, code, sel] of [
      ['achieve', `h(AchieveSheet,{st,stats,update(){},onClose(){},onReplay(){},meName:'영태'})`, '.medal .rl-img'],
      ['badgebox', `h(AchieveSheet,{st,stats,update(){},onClose(){},onReplay(){},meName:'영태',start:'box'})`, '.medal .rl-img'],
      ['honors', `h(HonorsSheet,{st,update(){},onClose(){},toast(){}})`, '.award .rl-img'],
      ['identity', `h(IdentitySheet,{st,update(){},onClose(){},toast(){}})`, '.crest .rl-img'],
      ['help', `h(HelpSheet,{onClose(){},onFeedback(){}})`, '.credit']]) await step('sheet ' + k, async () => {
      await page.evaluate(code => { const st = { ...freshState(), honors: { list: [['trophy', '주도', '큐플레이 라이브 개발', '2004'], ['medal', '대상', '올해의 게임상', ''], ['plaque', '설립', '넥서스 설립', '2015'], ['medal', '은', '공모전 은상', ''], ['trophy', '함께', '비트러쉬', '2001']].map(([kind, tier, title, year], i) => ({ id: 'h' + i, kind, tier, title, year, sub: '' })), shelf: ['h0', 'h1', 'h2', 'h3', 'h4'] }, identity: { entries: [['school', '대학교', '홍익대학교'], ['org', '직장', '넥서스'], ['root', '태어난 곳', '서울'], ['honor', '상장·표창', '표창장', '금'], ['media', 'TV', 'KBS']].map(([cat, type, name, tier], i) => ({ id: 'e' + i, cat, type, name, tier, display: true, shownAt: i })) } }; st.flags = { ...(st.flags || {}), frame: 'gold', badgesSeen: BADGES.filter((b, i) => i % 2 === 0).map(b => b.id) }; const stats = new Proxy({}, { get: (t, k) => k === 'mv' ? undefined : k === 'hqBy' ? {} : 9, has: () => true }); const h = React.createElement; const d = document.createElement('div'); d.id = 'lookroot'; document.body.append(d); window.__look = ReactDOM.createRoot(d); window.__look.render(new Function('h', 'st', 'stats', 'return ' + code)(h, st, stats)) }, code);
      if (k === 'identity') await page.locator('#lookroot .crest').first().scrollIntoViewIfNeeded({ timeout: 8000 });
      await page.waitForSelector('#lookroot ' + sel, { timeout: 20000, state: 'attached' }); await page.waitForTimeout(k === 'help' ? 300 : 3500); if (k === 'help') await page.locator('#lookroot .credit').scrollIntoViewIfNeeded(); await page.screenshot({ path: path.join(OUT, 'look-' + k + '.png') });
      await page.evaluate(() => { window.__look.unmount(); document.getElementById('lookroot').remove() }) });
    if (opts.photo) await step('card image', async () => { const u = await page.evaluate(async () => { const c = await renderPublicCardImage({ gem: { stone: '마노', form: '결정', polish: 2, symbol: '음표', texture: '맑음', light: '반짝임', grain: 0, fp: { hue: 18, sat: 0, ws: 1, hs: 1, tilt: 2, side: 2, mod: [.5] }, marks: { sat: 1, aura: 1, setting: 1 } }, gemName: '라벤더빛 마노', sentence: '시험용 카드 문장입니다. 젬과 글자가 겹치지 않아야 합니다.', keywords: ['계획', '깊이', '아이디어'], stage: 2 }, '시험'); const v = c.toDataURL ? c : c.canvas || c; return v.toDataURL ? v.toDataURL('image/png') : String(v) }); if (!u.startsWith('data:')) throw new Error(u.slice(0, 80)); fs.writeFileSync(path.join(OUT, 'card.png'), Buffer.from(u.split(',')[1], 'base64')) });
    if (opts.photo) await step('gem drawn with explicit size', async () => { for (const f of ['gems', 'ops', 'together']) { const src = fs.readFileSync(path.join(ROOT, 'js', f + '.js'), 'utf8'); const vars = [...src.matchAll(/(\w+)=await gemDrawable\(/g)].map(m => m[1]); for (const v of vars) { const bad = [...src.matchAll(new RegExp('drawImage\\(' + v + ',([^;]*)\\);', 'g'))].filter(m => m[1].split(',').length < 4); if (bad.length) throw new Error(f + ' ' + v) } } });
    await step('tab bar sits at the bottom', async () => { if (!opts.device) return; for (const t of ['소식', '나']) { await page.locator(`.tabbar button:has-text("${t}")`).click(); await page.waitForTimeout(400); const gap = await page.evaluate(() => innerHeight - document.querySelector('.tabbar').getBoundingClientRect().bottom); if (Math.abs(gap) > 1) throw new Error(t + ' gap ' + gap) } const x = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (x > 0) throw new Error('sideways scroll ' + x) });
    if (opts.photo) await step('fullscreen is the default on phones', async () => {
      await page.evaluate(() => { sessionStorage.setItem('fs_default', '1'); localStorage.removeItem('mib_fullscreen') }); await page.reload(); await page.waitForSelector('.gem.photo.live img', { timeout: 15000 });
      await page.locator('.tabbar button').nth(3).click(); await page.waitForFunction(() => document.fullscreenElement && document.documentElement.classList.contains('fs'), null, { timeout: 4000 });
      for (const t of [0, 3]) { await page.locator('.tabbar button').nth(t).click(); await page.waitForTimeout(2500); const top = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.top button,.top .logo')].map(e => e.getBoundingClientRect().top))); if (top < 34) throw new Error('header under the camera: ' + top); await page.screenshot({ path: path.join(OUT, 'fs-' + t + '.png') }) }
      await page.evaluate(() => scrollTo(0, 500)); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'fs-scroll.png') }); await page.evaluate(() => scrollTo(0, 0));
      await page.click('[aria-label="설정과 내 데이터"]'); await page.waitForTimeout(500); await page.screenshot({ path: path.join(OUT, 'fs-sheet.png') }); await page.locator('[aria-label="닫기"]:visible, [aria-label="뒤로"]:visible').first().click();
      await page.evaluate(() => { sessionStorage.removeItem('fs_default'); localStorage.setItem('mib_fullscreen', '0'); return document.exitFullscreen() }); await page.waitForFunction(() => !document.documentElement.classList.contains('fs')) });
    await step('fullscreen on/off', async () => { await page.click('[aria-label="설정과 내 데이터"]'); const b = page.locator('button.fs-row'); await b.click(); await page.waitForFunction(() => document.fullscreenElement && document.querySelector('.fs-row[aria-checked="true"]'), null, { timeout: 4000 }); await page.screenshot({ path: path.join(OUT, name + '-settings.png') }); await b.click(); await page.waitForFunction(() => !document.fullscreenElement && localStorage.getItem('mib_fullscreen') === '0', null, { timeout: 4000 }); await page.locator('[aria-label="닫기"]:visible, [aria-label="뒤로"]:visible').first().click() });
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
