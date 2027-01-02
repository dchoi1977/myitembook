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

// self-growing gem: hidden without the lab invite; connect → answer → log → disconnect with it
async function growScenario(browser, port) {
  console.log('grow'); let bad = 0; const ok = (l, c) => { console.log(c ? '  ✓' : '  ✗', l); if (!c) bad++ };
  for (const lab of [false, true]) {
    const ctx = await browser.newContext({ ...devices['Pixel 7'] }), page = await ctx.newPage(), errs = [], calls = [];
    page.on('pageerror', e => errs.push(e.message));
    await page.addInitScript(l => { window.__RPC = { grow_allowed_me: () => l }; localStorage.setItem('mib_seen_updates', '9999'); localStorage.setItem('mib_fullscreen', '0'); window.google = { accounts: { oauth2: { initCodeClient: o => ({ requestCode: () => setTimeout(() => o.callback({ code: 'c' }), 50) }) } } } }, lab);
    const window_n = { n: 20 };
    const S = { ready: true, link: null, pieces: [], runs: [] };
    await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => {
      const u = r.request().url(), k = Object.keys(CDN).find(k => u.includes(k)); if (k) return r.fulfill({ path: CDN[k], contentType: 'text/javascript' });
      let out = { ok: true };
      if (/mib-link/.test(u) && r.request().method() === 'POST') { const b = r.request().postDataJSON(); calls.push({ link: b.kind }); const it = n => Array.from({ length: n }, (_, i) => ({ t: '글 ' + (n - i), d: new Date(Date.now() - (30 - n + i) * 864e5 / 10).toISOString() })); out = { kind: b.kind, profile: { title: '영태의 기록', url: 'x' }, items: it(window_n.n), total: window_n.n } }
      if (/mib-api/.test(u) && r.request().method() === 'POST') { const b = r.request().postDataJSON(); if (b.action === 'ai' && b.task === 'read') { calls.push({ ai: b.prompt }); const ax = ['관찰', '설명', '탐험', '손끝', '연결', '기록'].map(name => ({ name, level: .7, evidence: ['[네이버] 글'], reading: '읽음' })); out = { text: JSON.stringify({ sentence: '새 기록으로 다시 읽은 한 문장', keywords: ['기록', '탐험', '연결'], gem: { values: [{ name: '호기심·자유', score: 80 }], domains: ['글'], focus: 50, structure: 50, pace: 50, years: 1, perWeek: 2 }, axes: ax, firstStep: { title: '한 줄', minutes: 5, why: '이어서' }, stepIdeas: [], turningPoints: [] }) } } }
      if (/mib-grow/.test(u) && r.request().method() === 'POST') { const b = r.request().postDataJSON(); calls.push(b); const at = new Date().toISOString();
        if (b.action === 'connect') { S.link = { scopes: ['cal', 'yt'], status: 'on', connected_at: at }; S.pieces = [1, 2, 3].map(i => ({ id: i, kind: ['lasting', 'taste', 'change'][i - 1], source: i === 1 ? 'calendar' : 'youtube', title: '저녁마다 오르는 벽', body: '평일 저녁에 클라이밍 일정이 꾸준히 이어져요.', why: '클라이밍(12회), 볼더링 모임', state: 'new', created_at: at })); S.runs = [{ how: 'first', result: 'grown', pieces: 3, read_counts: { cal_new: 40, sub_new: 20, skipped: 4 }, created_at: at }]; out = { run: { result: 'grown', pieces: 3 }, ...S } }
        else if (b.action === 'answer') { S.pieces.find(p => p.id === b.id).state = b.state }
        else if (b.action === 'disconnect') { S.link = null; if (b.wipe) { S.pieces = []; S.runs = [] } } else out = S }
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
      return r.fulfill({ status: /functions/.test(u) || /fonts/.test(u) ? 200 : 404, headers: cors, contentType: 'application/json', body: JSON.stringify(out) });
    });
    await page.goto(`http://127.0.0.1:${port}/index.html`); await page.waitForSelector('.tabbar');
    if (!lab) { await page.waitForTimeout(2500); ok('hidden for ordinary accounts', !(await page.locator('.sgrow').count()) && !calls.length); await ctx.close(); continue }
    try {
      await page.evaluate(() => { __T.settings.push({ key: 'google_client_id', value: 'x' }) }); await page.reload();
      await page.addInitScript(() => { const t = setInterval(() => { if (window.__T) { clearInterval(t); __T.settings.push({ key: 'google_client_id', value: 'x' }) } }, 1) }); await page.reload();
      const c = page.locator('.sgrow'); await c.locator('text=구글 캘린더·유튜브 취향도').click(); await c.locator('text=구글로 연결하기').waitFor(); await page.waitForTimeout(1200); await c.screenshot({ path: path.join(OUT, 'grow-1.png') });
      ok('needs consent', await c.locator('text=구글로 연결하기').isDisabled());
      await c.locator('.sg-g .checkline input').check(); await c.locator('text=구글로 연결하기').click(); await c.locator('.sgp').first().waitFor(); await c.screenshot({ path: path.join(OUT, 'grow-2.png') });
      for (const t of ['맞아요', '아니에요', '숨기기']) { const n = await c.locator('.sgp').count(); await c.locator('.sgp').first().locator(`button:has-text("${t}")`).click(); await page.waitForFunction(n => document.querySelectorAll('.sgp').length === n - 1, n) }
      ok('answers sent', calls.filter(x => x.action === 'answer').map(x => x.state).join() === 'keep,no,hide');
      await c.locator('summary:has-text("구글에서 읽은")').click(); await page.waitForTimeout(200); await c.screenshot({ path: path.join(OUT, 'grow-3.png') });
      await page.waitForFunction(() => (__T.app_state[0].data.grown || []).length === 1, null, { timeout: 8000 }); ok('kept piece stored with the gem', true);
      ok('kept piece reaches the reading', await page.evaluate(() => sgPromptBlock(__T.app_state[0].data).includes('저녁마다')));
      await c.locator('text=연결 끊기').click(); await c.locator('text=모두 지우기').click(); await c.locator('.sg-g').waitFor(); ok('disconnect and erase', true);
    } catch (e) { ok(e.message.split('\n')[0], false) }
    try {
      const c = page.locator('.sgrow'), data = () => page.evaluate(() => JSON.parse(JSON.stringify(__T.app_state[0].data)));
      ok('detects addresses', await page.evaluate(() => { const k = x => { try { return arDetect(x).kind } catch (e) { return e.code } }; return [k('m.blog.naver.com/abc'), k('https://www.youtube.com/@abc'), k('abc.tistory.com'), k('instagram.com/abc'), k('abc'), k('my.site.kr')].join() === 'naverblog,yt,tistory,ar_wall,ar_addr,rss' }));
      await c.locator('input[aria-label="내 공개 주소"]').fill('blog.naver.com/abc'); if (await c.locator('form + .checkline input').count()) await c.locator('form + .checkline input').check();
      const a0 = (await data()).analyses; await c.locator('form button').click(); await c.locator('.sgp-src b').waitFor();
      await page.waitForFunction(n => __T.app_state[0].data.analyses === n + 1, a0, { timeout: 9000 }); let d = await data(); ok('linking re-reads the gem by itself', d.analysis.sentence.startsWith('새 기록으로') && calls.filter(x => x.ai).length === 1 && calls.find(x => x.ai).ai.includes('지난 해석') && calls.find(x => x.ai).ai.includes('영태의 기록'));
      // badge and gem ceremonies may follow any change: close them whenever they cover the screen
      await page.addLocatorHandler(page.locator('button:text-matches("^(좋아요!?|멋지다!.*|젬 확인하기|배지 확인하기|닫기)$"):visible').first(), b => b.click({ timeout: 3000 }).catch(() => {}));
      await c.locator('summary:has-text("스스로 읽은 기록")').click(); await page.waitForTimeout(3200); await c.screenshot({ path: path.join(OUT, 'grow-4.png') });
      ok('no second read when nothing changed', calls.filter(x => x.ai).length === 1);
      window_n.n = 24; await page.evaluate(() => { const s = __T.app_state[0]; s.data.sources.links.forEach(l => l.at -= 13 * 3600e3); s.data.analysis.at -= 4 * 864e5; s.data.visibility.public = true; s.updated_at = new Date(Date.now() + 5000).toISOString(); window.dispatchEvent(new Event('focus')) }); await page.waitForTimeout(900);
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await c.locator('text=새로 읽은 모습이 준비됐어요').waitFor({ timeout: 9000 }); await c.screenshot({ path: path.join(OUT, 'grow-5.png') });
      ok('new posts noticed; public card asks first', calls.filter(x => x.ai).length === 2); await c.locator('text=반영하기').click(); await c.locator('text=이전 해석으로').click(); await page.waitForTimeout(1500); d = await data(); ok('undo restores', d.analyses === a0 + 1 && !d.auto.undo);
      await c.locator('[aria-label$="빼기"]').click(); await page.waitForTimeout(1200); d = await data(); ok('source removed', !d.sources.links.length);
    } catch (e) { await page.screenshot({ path: path.join(OUT, 'grow-fail.png') }); ok(e.message.split('\n').slice(0, 9).join(' | '), false) }
    ok('no page errors ' + errs.join(), !errs.length); await ctx.close();
  }
  return bad;
}

srv.listen(0, '127.0.0.1', async () => {
  const port = srv.address().port; const which = process.argv[2];
  const browser = await chromium.launch(); let bad = 0;
  try {
    if (!which || which === 'mobile') bad += await scenario(browser, port, 'mobile', { device: 'Pixel 7' });
    if (!which || which === 'desktop') bad += await scenario(browser, port, 'desktop', {});
    if (!which || which === 'photo') bad += await scenario(browser, port, 'photo', { device: 'Pixel 7', photo: true, init: { __GEM: 'admin' } });
    if (!which || which === 'grow') bad += await growScenario(browser, port);
    if (!which || which === 'phase') bad += await scenario(browser, port, 'phase', { device: 'Pixel 7', phase: true, init: { __PHASE: { stage: 'extended', cbt_end: '2026-11-17', label: '1기 연장 운영' } } });
  } finally { await browser.close(); srv.close() }
  console.log(bad ? `FAILED (${bad})` : 'ALL OK'); process.exit(bad ? 1 : 0);
});
