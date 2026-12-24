// Builds the C++ sound maker, runs it, and packs the results for the browser. Needs g++ or clang++ and ffmpeg. Takes about ten seconds.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' }), work = mkdtempSync(join(tmpdir(), 'sound-'));
mkdirSync('mound/build', { recursive: true }); mkdirSync('public/sound', { recursive: true });
run(process.env.CXX ?? 'g++', ['-std=c++20', '-O3', '-march=native', '-ffast-math', '-pthread', 'mound/sound/sound.cpp', '-o', 'mound/build/sound']);
run('mound/build/sound', [work]);
for (const wav of readdirSync(work)) { const mp3 = `public/sound/${wav.replace('.wav', '.mp3')}`; run('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(work, wav), '-c:a', 'libmp3lame', '-b:a', '72k', '-joint_stereo', '1', mp3]); console.log(mp3, `${Math.round(statSync(mp3).size / 1024)} kB`); }
