// Photographs the hero scene for four files in public/: the three still images and the social card.
// Run after `npm run build`:  npm run stills
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, softwareWebGL } from './browser.mjs';
import { serve } from './serve.mjs';

const site = await serve();
const browser = await launch(softwareWebGL);
const work = mkdtempSync(join(tmpdir(), 'stills-'));
const sceneOnly = 'html,body,.stage{background:transparent!important}.site-header,.title,.front,.sky,.guide,.stops,.exit,.still,main>:not(.hero),.site-footer{display:none!important}';
const card = '.site-header,.sky,.guide,.still,.front .actions{display:none!important}.title{top:2.4rem!important}h1{font-size:15rem!important}.front{padding-bottom:2.75rem!important}';
const shots = [
  { file: 'hero-still.webp', width: 1920, height: 1080, css: sceneOnly, quality: 80 },
  { file: 'hero-still-tall.webp', width: 390, height: 780, scale: 2, css: sceneOnly, quality: 78 },
  { file: 'hero-still-tablet.webp', width: 820, height: 1093, scale: 1.5, css: sceneOnly, quality: 78 },
  { file: 'social.png', width: 1200, height: 630, css: card },
];
for (const shot of shots) {
  const context = await browser.newContext({ viewport: { width: shot.width, height: shot.height }, deviceScaleFactor: shot.scale ?? 1, bypassCSP: true }); // it hides the text with a style of its own
  const page = await context.newPage();
  await page.addInitScript(() => new MutationObserver(() => document.documentElement?.setAttribute('data-pose', '')).observe(document, { childList: true }));
  await page.goto(site.url, { waitUntil: 'load' });
  await page.addStyleTag({ content: shot.css });
  await page.waitForSelector('[data-ready]', { timeout: 60000 });
  await page.waitForTimeout(1500);
  const png = join(work, 'shot.png');
  await page.screenshot({ path: png, omitBackground: shot.css === sceneOnly });
  if (shot.quality) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, '-c:v', 'libwebp', '-quality', String(shot.quality), '-pix_fmt', 'yuva420p', `public/${shot.file}`]);
  else execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', png, `public/${shot.file}`]);
  await context.close();
  console.log(`public/${shot.file}`);
}
await browser.close(); site.close();
