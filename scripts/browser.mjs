// Starts Chromium for tests and stills. If Playwright's own copy is missing, run `npx playwright install chromium`
// or point CHROMIUM_PATH at a Chrome you already have.
import { chromium } from 'playwright';
export const launch = (args = []) => chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args });
/** Draws WebGL on the processor, so results do not depend on a graphics card. */
export const softwareWebGL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
