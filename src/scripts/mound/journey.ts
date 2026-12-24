import { clamp, mix } from './math';

/** One stretch of scrolling: from one camera key to another, taking this many screens. */
interface Leg { from: number; to: number; start: number; screens: number }
export interface Stop { id: string; /** Its camera key. */ key: number; /** Where the stop is, from 0 at the top to 1 at the end. */ at: number; from: number; until: number }

/** Shares the scrolling out along the camera's route, going slowly wherever there is something to read. */
export function planJourney(keys: { stop?: string }[]) {
  const legs: Leg[] = [], stops: Stop[] = [];
  let screens = 0, last = 0;
  const go = (from: number, to: number, length: number) => { legs.push({ from, to, start: screens, screens: length }); screens += length; };
  keys.forEach(({ stop }, k) => {
    if (!stop || k === 0) return;
    const end = k === keys.length - 1, pause = end ? 0 : 0.13;
    go(last, k - pause, last === 0 ? 2 : 0.3 + 0.19 * (k - last));
    if (end) return;
    const from = screens; go(k - pause, k + pause, 0.7);
    stops.push({ id: stop, key: k, at: from + 0.35, from: from - 0.16, until: screens + 0.12 }); last = k + pause;
  });
  for (const s of stops) { s.at /= screens; s.from /= screens; s.until /= screens; }
  const keyAt = (progress: number) => {
    const at = clamp(progress, 0, 1) * screens, leg = legs.findLast((l) => at >= l.start) ?? legs[0], f = clamp((at - leg.start) / leg.screens, 0, 1);
    return mix(leg.from, leg.to, mix(f, f * f * (3 - 2 * f), leg.to - leg.from > 1 ? 0.55 : 0));
  };
  return { screens, stops, keyAt };
}
