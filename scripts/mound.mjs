// Builds the C++ mound program, runs it, and packs what it makes for the browser.
// Needs g++ or clang++ and ffmpeg. Takes a few minutes. Run `npm run mound`, or `npm run mound -- --quick` for a rough version.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });
const compiler = process.env.CXX ?? 'g++', library = 'mound/third_party/meshoptimizer';
mkdirSync('mound/build', { recursive: true }); mkdirSync('public/mound', { recursive: true });
run(compiler, ['-std=c++20', '-O3', '-march=native', '-ffast-math', '-pthread', 'mound/src/main.cpp', ...readdirSync(library).filter((f) => f.endsWith('.cpp')).map((f) => join(library, f)), '-o', 'mound/build/mound']);
const work = process.env.MOUND_WORK ?? mkdtempSync(join(tmpdir(), 'mound-'));
if (!process.env.MOUND_WORK) run('mound/build/mound', [work, ...process.argv.slice(2)]);
for (const part of ['large', 'small', 'large-inside', 'small-inside']) writeFileSync(`public/mound/mound-${part}.bin`, gzipSync(readFileSync(join(work, `mound-${part}.raw`)), { level: 9 }));
for (const map of ['colour', 'relief']) for (const [size, px, quality] of [['large', 1024, 84], ['small', 512, map === 'relief' ? 68 : 76]]) run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(work, `soil-${map}.ppm`), '-vf', `scale=${px}:${px}:flags=area`, '-c:v', 'libwebp', '-quality', String(quality), `public/mound/soil-${map}-${size}.webp`]);
for (const f of readdirSync('public/mound')) console.log(`public/mound/${f}`, `${Math.round(statSync(`public/mound/${f}`).size / 1024)} kB`);
