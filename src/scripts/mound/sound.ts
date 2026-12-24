/**
 * A soft synth pad that answers to the visitor, and two quiet effects. The page downloads the files when it opens, and nothing plays until `start` is called from a click.
 * All three are ready-made and public domain (CC0):
 *   pad.mp3     "Another space background track" (Observing the Star) by yd, https://opengameart.org/node/15560
 *   tap.mp3     "Soft UI Tap", SoundKit by Soundza, https://github.com/soundza/soundkit
 *   arrive.mp3  "Reverse Reverbed Breath Whoosh", from the same set
 */
import { clamp } from './math';

type Effect = 'tap' | 'arrive';
/** How open the pad sounds at each stop: [highest frequency let through, volume]. The outside comes first, then the chambers in order. */
const MOODS: [tone: number, volume: number][] = [[620, 0.8], [420, 0.72], [900, 0.8], [560, 0.76], [1200, 0.72], [750, 0.7]];

export class Soundscape {
  private on = false;
  private context?: AudioContext;
  private master?: GainNode;
  private level?: GainNode;
  private tone?: BiquadFilterNode;
  private effects = new Map<Effect, AudioBuffer>();
  private hushed = false;
  private rest = 0;
  private mood = 0;
  private stir = 0;
  private place = -1;
  private at = 0;

  /** `early` holds downloads that the page has already started. One that failed is tried again here. */
  constructor(private folder: string, private early: Map<string, Promise<ArrayBuffer | null>>) {}

  async start() {
    this.on = true; clearTimeout(this.rest);
    if (this.context) { await this.context.resume(); this.fade(); return; }
    const context = (this.context = new AudioContext({ latencyHint: 'interactive' }));
    this.master = context.createGain(); this.master.gain.value = 0; this.master.connect(context.destination);
    this.level = context.createGain(); this.tone = context.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.Q.value = 0.3; this.tone.connect(this.level).connect(this.master);
    this.tone.frequency.value = MOODS[this.mood][0]; this.level.gain.value = MOODS[this.mood][1]; await context.resume();
    const load = async (name: string) => { const ready = await this.early.get(name); this.early.delete(name); if (ready) return context.decodeAudioData(ready); const r = await fetch(`${this.folder}${name}.mp3`); if (!r.ok) throw new Error(`${name} did not load (${r.status})`); return context.decodeAudioData(await r.arrayBuffer()); };
    const [pad, tap, arrive] = await Promise.all(['pad', 'tap', 'arrive'].map(load)); this.effects.set('tap', tap).set('arrive', arrive);
    // The piece begins and ends in silence, so it can simply repeat. The first few seconds are skipped to be heard at once.
    const source = context.createBufferSource(); source.buffer = pad; source.loop = true; source.connect(this.tone); source.start(0, 4); this.fade();
  }
  stop() { this.on = false; this.fade(); this.rest = window.setTimeout(() => void this.context?.suspend(), 1500); }
  /** Quiet for a while, for a hidden tab or a reader who has moved on down the page. */
  hush(quiet: boolean) { if (quiet === this.hushed) return; this.hushed = quiet; this.fade(); }

  /** Called for every frame with the camera's place. Moving opens the pad up, and it settles again at rest. */
  move(place: number) {
    const now = performance.now(), dt = clamp((now - this.at) / 1000, 0.001, 0.5), speed = this.place < 0 ? 0 : Math.abs(place - this.place) / dt; this.at = now; this.place = place;
    const before = this.stir; this.stir += (clamp(speed / 2.5, 0, 1) - this.stir) * (1 - Math.exp(-dt * 2)); if (Math.abs(this.stir - before) > 0.002) this.settle(0.5);
  }
  /** Each stop has its own mood. Going into a chamber also lets out a soft breath. */
  visit(stop: number) { const mood = clamp(stop + 1, 0, MOODS.length - 1); if (mood === this.mood) return; this.mood = mood; this.settle(1.4); if (mood) this.play('arrive', 0.32); }
  /** `side` runs from -1 at the left to 1 at the right, `pitch` is 1 as recorded. */
  tap(side = 0, pitch = 1) { this.play('tap', 0.22, side, pitch); this.stir = Math.min(1, this.stir + 0.5); this.settle(0.12); }

  private settle(ease: number) {
    if (!this.context || !this.tone || !this.level) return; const now = this.context.currentTime, [tone, volume] = MOODS[this.mood];
    this.tone.frequency.setTargetAtTime(tone * (1 + 1.4 * this.stir), now, ease); this.level.gain.setTargetAtTime(volume, now, ease);
  }
  private play(name: Effect, volume: number, side = 0, rate = 1) {
    const c = this.context, buffer = this.effects.get(name); if (!this.on || this.hushed || !c || !buffer || c.state !== 'running') return;
    const source = c.createBufferSource(), level = c.createGain(), pan = c.createStereoPanner(); source.buffer = buffer; source.playbackRate.value = rate; level.gain.value = volume; pan.pan.value = clamp(side, -1, 1) * 0.6;
    source.connect(level).connect(pan).connect(this.master!); source.start();
  }
  private fade() {
    if (!this.context || !this.master) return; const now = this.context.currentTime, up = this.on && !this.hushed;
    this.master.gain.cancelScheduledValues(now); this.master.gain.setTargetAtTime(up ? 1 : 0, now, up ? 1 : 0.25);
  }
}
