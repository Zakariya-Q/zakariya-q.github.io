/**
 * A simple travelling-wave model, shared by the shader and the four sensor traces.
 * It illustrates the idea of the experiment. It is not recorded data.
 */
import type { Vec3 } from './math';

/** Four sensors, as in the field logger. Positions are in metres and match the cables in mound/src/main.cpp. */
export const SENSORS: Vec3[] = [[-0.4, 0.92, 0.3], [0.05, 0.6, 0.55], [-0.02, 1.34, 0.2], [0.4, 0.86, 0.2]];

export interface Tap { at: Vec3; time: number; strength: number }

/** Displacement caused by one tap at a point, `now` in seconds. The shader's `waves` uses the same numbers. */
export function waveAt(tap: Tap, point: Vec3, now: number) {
  const age = now - tap.time;
  if (age < 0 || age > 6) return 0;
  const distance = Math.hypot(point[0] - tap.at[0], point[1] - tap.at[1], point[2] - tap.at[2]), behind = distance - age * 0.95;
  return tap.strength * Math.exp(-((behind / 0.09) ** 2) - distance * 0.7 - age * 0.35) * Math.cos(behind * 48);
}
