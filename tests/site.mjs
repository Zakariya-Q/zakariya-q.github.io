// Checks the built site in a real browser. Run `npm run build` first, then `npm test`.
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { launch, softwareWebGL } from '../scripts/browser.mjs';
import { serve } from '../scripts/serve.mjs';

const problems = [], passed = [];
const check = (name, bad) => { const list = [bad].flat().filter(Boolean); if (list.length) problems.push(...list.map((b) => `${name}: ${b === true ? 'failed' : b}`)); else passed.push(name); };

const files = (await readdir('dist', { recursive: true })).filter((f) => f.endsWith('.html'));
const paths = files.map((f) => '/' + f.replace(/index\.html$/, '').replaceAll('\\', '/')).sort();
const pages = new Map(await Promise.all(files.map(async (f, i) => ['/' + f.replace(/index\.html$/, '').replaceAll('\\', '/'), await readFile(join('dist', f), 'utf8')])));

// --- The files themselves ---------------------------------------------------------------------
const one = (html, pattern) => html.match(pattern)?.[1];
const seen = { title: new Map(), description: new Map() };
for (const [path, html] of pages) {
  const title = one(html, /<title>([^<]+)</), description = one(html, /name="description" content="([^"]+)"/);
  check(`${path} has a title and description`, !title || !description);
  for (const [kind, value] of [['title', title], ['description', description]]) { check(`${path} has its own ${kind}`, seen[kind].has(value) && `same as ${seen[kind].get(value)}`); seen[kind].set(value, path); }
  if (path !== '/404.html') check(`${path} has canonical and social tags`, !/rel="canonical"/.test(html) || !/og:image"/.test(html));
  check(`${path} has its security policy`, !/http-equiv="content-security-policy" content="default-src 'none'/.test(html));
  for (const block of html.matchAll(/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(block[1]); } catch { problems.push(`${path}: broken structured data`); } }
  check(`${path} has no withdrawn figure, draft or filler`, html.match(/99\.43|lorem|TODO|details needed|title needed/i)?.[0]);
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
  for (const [, href] of text.matchAll(/(?:href|src|srcset)="(\/[^"\s]*)"/g)) {
    const [target, hash] = href.split('#');
    const page = pages.get(target);
    const exists = page !== undefined || (await readFile(join('dist', target)).then(() => true, () => false));
    if (!exists) problems.push(`${path}: broken link ${href}`);
    else if (hash && !page.includes(`id="${hash}"`)) problems.push(`${path}: missing anchor ${href}`);
  }
}
const sitemap = await readFile('dist/sitemap-0.xml', 'utf8');
check('sitemap lists every page', paths.filter((p) => p !== '/404.html' && !sitemap.includes(`${p}</loc>`)));
check('robots.txt names the sitemap', !(await readFile('dist/robots.txt', 'utf8')).includes('sitemap-index.xml'));

// --- In a browser -----------------------------------------------------------------------------
const site = await serve();
const browser = await launch(softwareWebGL);
// Without a graphics card a new Chrome can need seconds for each frame of the mound, for example on GitHub's machines.
// The live scene is therefore drawn at half size here, and `settle` waits for real frames instead of a fixed time.
const lighter = { deviceScaleFactor: 0.5 };
const settle = (page, ms = 250) => page.evaluate((ms) => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, ms)))), ms);
const open = async (path, options = {}) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', ...options });
  const page = await context.newPage(), errors = []; page.setDefaultTimeout(120000);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(site.url + path); await page.evaluate(() => document.fonts.ready);
  return { page, errors, close: () => context.close() };
};

{ // Code that did not come with the site must not run, and nothing may be sent to another site.
  const { page, close } = await open('/contact/');
  check('injected code does not run', await page.evaluate(async () => {
    const script = document.createElement('script'); script.textContent = 'window.ran = 1'; document.body.append(script);
    document.body.insertAdjacentHTML('beforeend', '<img src="/none" onerror="window.ran = 1">');
    const sent = await fetch('https://example.com/', { mode: 'no-cors' }).then(() => true, () => false);
    await new Promise((done) => setTimeout(done, 500));
    return Boolean(window.ran || sent);
  })); await close();
}
for (const path of paths) {
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    const { page, errors, close } = await open(path, { viewport: { width, height: width < 800 ? 800 : 900 } });
    check(`${path} fits ${width}px`, await page.evaluate(() => {
      const over = [...document.querySelectorAll('main *, header *, footer *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('.scroll, .stage, .bleed, .crop, .sr-only, svg') && getComputedStyle(e).position !== 'fixed'; });
      return over.length ? `${over[0].tagName}.${over[0].className} runs off the page` : false;
    }));
    check(`${path} has no console errors at ${width}px`, errors.filter((e) => !(path === '/404.html' && e.includes('404'))));
    if (width === 390 || width === 1440) {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      check(`${path} passes axe at ${width}px`, violations.map((v) => `${v.id} (${v.nodes.length}) ${v.nodes[0].target}`));
    }
    await close();
  }
}

{ // Phone menu, by keyboard
  const { page, close } = await open('/projects/', { viewport: { width: 390, height: 800 } });
  await page.focus('.toggle'); await page.keyboard.press('Enter');
  check('menu opens from the keyboard', !(await page.isVisible('#site-nav a')));
  await page.keyboard.press('Tab');
  check('focus moves into the menu', !(await page.evaluate(() => document.getElementById('site-nav').contains(document.activeElement))));
  await page.keyboard.press('Escape');
  check('Escape closes it and returns focus', (await page.isVisible('#site-nav a')) || !(await page.evaluate(() => document.activeElement.classList.contains('toggle'))));
  await close();
}
{ // Skip link
  const { page, close } = await open('/about/');
  await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
  check('skip link moves focus to the content', (await page.evaluate(() => document.activeElement.id)) !== 'main');
  await close();
}
{ // Card-noise button
  const { page, close } = await open('/projects/termite-vibration/');
  await page.click('[data-hide]'); await page.waitForTimeout(500);
  check('the noise button hides the logger noise', (await page.evaluate(() => getComputedStyle(document.querySelector('.trace .own')).opacity)) !== '0');
  await close();
}
{ // Reduced motion: a still picture and no long scroll, unless someone asks to go in
  const { page, close } = await open('/');
  await page.waitForTimeout(600);
  const state = () => page.evaluate(() => { const h = document.querySelector('.hero'); return { ready: h.hasAttribute('data-ready'), live: h.hasAttribute('data-live'), still: document.querySelector('.still img').naturalWidth, here: document.querySelector('[data-here] h2')?.textContent }; });
  const calm = await state();
  check('reduced motion shows the still image only', calm.ready || calm.live || !calm.still);
  await page.click('[data-next]'); await page.waitForSelector('[data-here]', { timeout: 60000 });
  check('the mound can still be entered on request', (await state()).here !== 'Termite vibration logging' && (await state()).here);
  await close();
}
{ // The journey: every project, in order, by button, and back out again
  const { page, errors, close } = await open('/', { ...lighter, reducedMotion: 'no-preference', viewport: { width: 640, height: 600 } });
  await page.waitForSelector('[data-live]', { timeout: 60000 });
  const height = await page.evaluate(() => document.querySelector('.hero').offsetHeight / innerHeight);
  check('scrolling is long enough for the journey', height < 6 && `${height.toFixed(1)} screens`);
  await page.click('[data-motion]'); check('the animation can be paused', (await page.textContent('[data-motion]')).trim() !== 'Play');
  const seen = [];
  for (let i = 0; i < 5; i++) { await page.click('[data-next]'); await settle(page); const at = page.locator('[data-here]'); seen.push(await at.locator('h2').textContent().catch(() => 'nothing')); check(`chamber ${i + 1} links to its project`, !/\/projects\/[a-z-]+\/$/.test(await at.locator('a.button').getAttribute('href').catch(() => ''))); check(`chamber ${i + 1} is announced`, !(await page.textContent('[data-where]')).startsWith(`Chamber ${i + 1} of 5`)); }
  const inside = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze(); check('a chamber passes axe', inside.violations.map((v) => `${v.id} ${v.nodes[0].target}`));
  const names = await page.evaluate(() => [...document.querySelectorAll('[data-stop] h2')].map((h) => h.textContent));
  check('Go deeper visits every project in order', JSON.stringify(seen) !== JSON.stringify(names) && seen.join(', '));
  check('only the current project can be reached with Tab', await page.evaluate(() => [...document.querySelectorAll('[data-stop]')].filter((e) => getComputedStyle(e).visibility === 'visible').length !== 1));
  await page.click('[data-back]'); await settle(page); check('Back returns to the chamber before', (await page.locator('[data-here] h2').textContent()) !== names[3]);
  await page.click('[data-next]'); await settle(page); await page.click('[data-next]'); await settle(page);
  check('the last step leads to the rest of the page', await page.evaluate(() => document.querySelector('.hero').getBoundingClientRect().bottom > 20));
  await page.evaluate(() => scrollTo(0, 0)); await settle(page, 200);
  await page.evaluate(() => document.querySelector('.stage').dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -60, bubbles: true, cancelable: true })));
  check('pinching to zoom moves inwards', (await page.evaluate(() => scrollY)) < 100);
  await page.click('[data-next]'); await settle(page, 300); await page.click('[data-leave]'); await settle(page, 300);
  check('Skip the tour goes past the mound', await page.evaluate(() => document.querySelector('.hero').getBoundingClientRect().bottom > innerHeight));
  check('the live scene logs no errors', errors); await close();
}
for (const [width, height] of [[320, 640], [390, 844], [844, 390], [768, 1024], [1024, 768], [1366, 650], [1920, 1080], [2560, 1080]]) { // Nothing sits on anything else
  const { page, close } = await open('/', { ...lighter, reducedMotion: 'no-preference', viewport: { width, height }, javaScriptEnabled: true });
  const live = height >= 576; await page.waitForSelector(live ? '[data-live]' : '[data-ready]', { timeout: 90000 }).catch(() => {});
  const clash = (names) => page.evaluate((names) => {
    const boxes = names.map((s) => { const e = document.querySelector(`.hero ${s}`); if (!e) return [s, null]; const range = document.createRange(); range.selectNodeContents(e); return [s, range.getBoundingClientRect()]; }).filter(([, r]) => r && r.width);
    const hits = []; boxes.forEach(([a, p], i) => boxes.slice(i + 1).forEach(([b, q]) => { if (p.left < q.right && q.left < p.right && p.top < q.bottom && q.top < p.bottom) hits.push(`${a} and ${b}`); })); return hits;
  }, names);
  check(`the opening has no overlaps at ${width} by ${height}`, await clash(['h1', '.copy', '.controls', '.traces']));
  if (live) { await page.click('[data-motion]'); await page.click('[data-next]'); await settle(page, 400); await page.click('[data-next]'); await settle(page, 700); check(`a chamber has no overlaps at ${width} by ${height}`, [...await clash(['[data-here]', '.controls', '.leave']), ...await page.evaluate(() => (document.querySelector('[data-here]')?.getBoundingClientRect().top ?? -1) < 0 ? ['the text runs off the top'] : [])]); }
  await close();
}
{ // A slow connection: the mound comes alive first, and the chambers follow
  const context = await browser.newContext({ ...lighter, viewport: { width: 390, height: 640 } }), page = await context.newPage(), errors = []; page.setDefaultTimeout(120000);
  page.on('pageerror', (e) => errors.push(e.message)); let letThrough; const wait = new Promise((done) => { letThrough = done; });
  await page.route('**/*-inside.bin', async (route) => { await wait; await route.continue(); });
  await page.goto(site.url); check('the mound comes alive before the chambers have arrived', !(await page.waitForSelector('[data-live]').catch(() => null)));
  await page.click('[data-next]'); await settle(page, 600); check('a project can be read while its chamber is on the way', !(await page.waitForSelector('[data-here]').catch(() => null)));
  const arrived = page.waitForResponse((r) => r.url().endsWith('-inside.bin')); letThrough(); await arrived; await settle(page, 1500);
  check('the chambers arriving causes no errors', errors); await context.close();
}
{ // Display scaling gives heights such as 768.5, which must not switch the journey off
  const { page, close } = await open('/about/', { ...lighter, reducedMotion: 'no-preference', viewport: { width: 1024, height: 768 } });
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { const stage = document.querySelector('.stage'); if (stage) stage.style.height = 'calc(100svh + 0.55px)'; }));
  await page.goto(site.url); check('the journey opens when the height is a fraction', !(await page.waitForSelector('[data-live]').catch(() => null)));
  await close();
}
{ // Sound: nothing until it is asked for, never harsh, and gone when it should be
  const context = await browser.newContext({ ...lighter, viewport: { width: 390, height: 640 } }), page = await context.newPage(), asked = []; page.setDefaultTimeout(120000);
  page.on('request', (r) => r.url().includes('/sound/') && asked.push(r.url()));
  await page.addInitScript(() => {
    const plain = AudioNode.prototype.connect, play = AudioBufferSourceNode.prototype.start; window.played = 0; AudioBufferSourceNode.prototype.start = function (...a) { window.played++; return play.apply(this, a); };
    AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof AudioDestinationNode && !window.ear) { window.ear = to.context.createAnalyser(); window.ear.fftSize = 32768; plain.call(this, window.ear); } return plain.call(this, to, ...rest); };
    window.hear = () => { if (!window.ear) return { loud: -120, peak: 0 }; const d = new Float32Array(window.ear.fftSize); window.ear.getFloatTimeDomainData(d); return { loud: 20 * Math.log10(Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length) + 1e-6), peak: Math.max(...d.map(Math.abs)) }; };
  });
  const hear = () => page.evaluate(() => window.hear()), go = async (share) => { await page.evaluate((f) => { const h = document.querySelector('.hero'); scrollTo(0, (h.offsetHeight - innerHeight) * f); }, share); await page.waitForTimeout(3500); };
  // The camera travels there over several frames, so listen until it fits, for at most 45 seconds.
  const expect = async (share, fits) => { await go(share); let now = await hear(); for (let i = 0; i < 45 && !fits(now); i++) { await page.waitForTimeout(1000); now = await hear(); } return { ok: fits(now), ...now }; };
  const soft = ({ loud, peak }) => loud >= -52 && loud <= -16 && peak <= 0.75, silent = ({ loud }) => loud <= -70;
  await page.goto(site.url); await page.waitForSelector('[data-live]', { timeout: 60000 });
  check('the sound is downloaded when the page opens', asked.length !== 3 && asked); check('nothing plays before it is asked for', (await hear()).loud > -100);
  await page.click('[data-sound]'); await page.waitForTimeout(6000);
  check('pressing the button downloads nothing again', asked.length !== 3 && asked);
  const played = () => page.evaluate(() => window.played), quietly = await played(); await page.click('[data-next]'); await page.waitForSelector('[data-here]'); await page.waitForTimeout(1500);
  check('pressing on and reaching a chamber are both heard', (await played()) < quietly + 2);
  check('the sound button says that sound is on', (await page.getAttribute('[data-sound]', 'aria-pressed')) !== 'true');
  for (const [name, share] of [['outside', 0], ['the pool', 0.43], ['the last chamber', 0.92]]) { const { ok, loud, peak } = await expect(share, soft); check(`${name} is heard, softly`, !ok && `${loud.toFixed(0)} dB, peak ${peak.toFixed(2)}`); }
  check('it is quiet further down the page', !(await expect(1.3, silent)).ok);
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(1500); await page.click('[data-sound]'); await page.waitForFunction(() => window.ear.context.state === 'suspended').catch(() => {});
  check('the button turns sound off', (await page.getAttribute('[data-sound]', 'aria-pressed')) !== 'false' || (await page.evaluate(() => window.ear.context.state)) !== 'suspended');
  await page.route('**/sound/**', (route) => route.abort()); await page.reload(); await page.waitForSelector('[data-live]', { timeout: 60000 }); await page.click('[data-sound]'); await page.waitForFunction(() => document.querySelector('[data-where]').textContent.includes('could not be loaded')).catch(() => {});
  check('if sound cannot load, the button returns to off and says so', (await page.getAttribute('[data-sound]', 'aria-pressed')) !== 'false' || !(await page.textContent('[data-where]')).includes('could not be loaded'));
  await context.close();
}
{ // Strict sites that forbid WebAssembly still get the mound
  const context = await browser.newContext({ viewport: { width: 640, height: 600 } }), page = await context.newPage();
  await page.addInitScript(() => { delete globalThis.WebAssembly; }); await page.goto(site.url);
  check('the mound loads without WebAssembly', !(await page.waitForSelector('[data-ready]', { timeout: 60000 }).catch(() => null)));
  await context.close();
}
{ // If the model cannot be downloaded, the still image and the text stay
  const context = await browser.newContext(), page = await context.newPage();
  await page.route('**/mound/**', (route) => route.abort()); await page.goto(site.url); await page.waitForTimeout(1500);
  check('without the model the still image and text remain', await page.evaluate(() => document.querySelector('.hero').hasAttribute('data-live') || !document.querySelector('.still img').naturalWidth || !document.querySelector('[data-guide]').hidden));
  await context.close();
}
await browser.close();

{ // No WebGL
  const plain = await launch(['--disable-gpu', '--disable-webgl', '--disable-webgl2', '--disable-3d-apis']);
  const page = await plain.newPage(); await page.goto(site.url); await page.waitForTimeout(500);
  const state = await page.evaluate(() => ({ gl: !!document.createElement('canvas').getContext('webgl2'), still: document.querySelector('.still img').naturalWidth, panel: document.querySelector('[data-guide]').hidden, title: document.querySelector('h1').getBoundingClientRect().width }));
  check('without WebGL the still image and text remain', state.gl ? 'WebGL was not really off' : !state.still || !state.panel || !state.title);
  await plain.close();
}
{ // No JavaScript
  const bare = await launch(); const context = await bare.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 800 } });
  const page = await context.newPage(); await page.goto(site.url);
  check('without JavaScript the menu and text are visible', !(await page.isVisible('#site-nav a')) || !(await page.isVisible('h1')));
  await bare.close();
}
site.close();

console.log(`${passed.length} checks passed, ${problems.length} failed.`);
if (problems.length) { console.log([...new Set(problems)].map((p) => `  - ${p}`).join('\n')); process.exitCode = 1; }
