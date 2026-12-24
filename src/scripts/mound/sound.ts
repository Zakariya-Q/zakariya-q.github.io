/**
 * Plays the sounds made by mound/sound/sound.cpp and mixes them by where the camera is.
 * Nothing is downloaded or played until `start` is called from a click.
 */
import { clamp, smoothstep } from './math';

type Bed = 'evening' | 'tunnel' | 'water' | 'shafts' | 'garden' | 'drawing';
interface Channel { level: GainNode; tone: BiquadFilterNode; set: [level: number, tone: number] }
/** Where each short sound starts in cues.mp3, in seconds. */
const CUES = { drips: [0, 4, 8, 12], arrive: 16, knock: 20 };

export class Soundscape {
  on = false;
  private context?: AudioContext;
  private master?: GainNode;
  private cues?: AudioBuffer;
  private channels = new Map<Bed, Channel>();
  private at = 0;
  private hushed = false;
  private rest = 0;

  /** `rooms` says which sound belongs to which camera key. `last` is the final key. */
  constructor(private folder: string, private rooms: { key: number; bed: Bed }[], private last: number) {}

  async start() {
    this.on = true; clearTimeout(this.rest);
    if (this.context) { await this.context.resume(); this.fade(); return; }
    const context = (this.context = new AudioContext({ latencyHint: 'playback' })), limit = context.createDynamicsCompressor();
    limit.threshold.value = -14; limit.ratio.value = 5; limit.connect(context.destination);
    this.master = context.createGain(); this.master.gain.value = 0; this.master.connect(limit); await context.resume(); this.fade();
    const beds: Bed[] = ['evening', 'tunnel', ...this.rooms.map((r) => r.bed)], soon = this.at < 3 ? ['evening', 'tunnel'] : beds;
    const load = async (name: string) => context.decodeAudioData(await (await this.get(name)).arrayBuffer());
    const begin = async (bed: Bed) => this.loop(bed, await load(bed));
    await Promise.all([...beds.filter((b) => soon.includes(b)).map(begin), load('cues').then((b) => { this.cues = b; })]);
    for (const bed of beds.filter((b) => !soon.includes(b))) await begin(bed);
  }
  stop() { this.on = false; this.fade(); this.rest = window.setTimeout(() => void this.context?.suspend(), 900); }
  /** Quiet for a while, for a hidden tab or a reader who has moved on down the page. */
  hush(quiet: boolean) { if (quiet === this.hushed) return; this.hushed = quiet; if (this.on) this.fade(); }

  /** Called for every frame with the camera's place on its route. */
  move(place: number) { this.at = place; this.balance(0.45); }
  drip(side: number, near: number) { this.cue(CUES.drips[Math.floor(Math.random() * 4)], 0.75 * near, side * 0.8, 0.86 + Math.random() * 0.3); }
  arrive() { this.cue(CUES.arrive, 0.34); }
  knock() { this.cue(CUES.knock, 0.9); }

  private async get(name: string) { const r = await fetch(`${this.folder}${name}.mp3`); if (!r.ok) throw new Error(`${name} did not load (${r.status})`); return r; }
  private fade() { const c = this.context, m = this.master; if (!c || !m) return; m.gain.cancelScheduledValues(c.currentTime); m.gain.setTargetAtTime(this.on && !this.hushed ? 1.3 : 0, c.currentTime, this.on && !this.hushed ? 0.7 : 0.2); }

  /** The files repeat their first two seconds at the end, so any stretch of the right length loops without a seam. */
  private loop(bed: Bed, buffer: AudioBuffer) {
    const context = this.context!, source = context.createBufferSource(), level = context.createGain(), tone = context.createBiquadFilter(), length = Math.round(buffer.duration - 2);
    source.buffer = buffer; source.loop = true; source.loopStart = 0.6; source.loopEnd = 0.6 + length; tone.type = 'lowpass'; tone.frequency.value = 12000; level.gain.value = 0;
    source.connect(tone).connect(level).connect(this.master!); source.start(0, 0.6 + Math.random() * (length - 1)); this.channels.set(bed, { level, tone, set: [-1, -1] }); this.balance(0.6);
  }
  private cue(offset: number, volume: number, pan = 0, rate = 1) {
    const c = this.context; if (!this.on || this.hushed || !c || !this.cues || c.state !== 'running') return;
    const source = c.createBufferSource(), level = c.createGain(), side = c.createStereoPanner(); source.buffer = this.cues; source.playbackRate.value = rate; level.gain.value = volume; side.pan.value = clamp(pan, -1, 1);
    source.connect(level).connect(side).connect(this.master!); source.start(0, offset + 0.06, 3.85);
  }
  private balance(ease: number) {
    if (!this.context) return; const p = this.at, now = this.context.currentTime, end = 1 - smoothstep(this.last - 1.1, this.last - 0.1, p), rooms = new Map<Bed, number>(); let most = 0;
    for (const { key, bed } of this.rooms) { const v = smoothstep(key - 2.3, key - 0.5, p) * (1 - smoothstep(key + 0.6, key + 2.1, p)); rooms.set(bed, Math.max(v, rooms.get(bed) ?? 0)); most = Math.max(most, v); }
    const outside = 1 - smoothstep(2.4, 5, p), levels: Partial<Record<Bed, number>> = { ...Object.fromEntries(rooms), evening: outside, tunnel: smoothstep(1.7, 3.4, p) * (1 - 0.35 * most - 0.55 * (rooms.get('drawing') ?? 0)) };
    for (const [bed, { level, tone, set }] of this.channels) {
      const loud = (levels[bed] ?? 0) * end, bright = bed === 'evening' ? 260 * (12000 / 260) ** (1 - smoothstep(2.1, 3.7, p)) : 12000;
      if (Math.abs(loud - set[0]) > 0.004 || (loud === 0 && set[0] > 0)) { set[0] = loud; level.gain.setTargetAtTime(loud, now, ease); }
      if (Math.abs(bright - set[1]) > 40) { set[1] = bright; tone.frequency.setTargetAtTime(bright, now, ease); }
    }
  }
  /** For tests: what each sound is set to. */
  levels() { return { on: this.on, state: this.context?.state ?? 'none', master: this.master?.gain.value ?? 0, ...Object.fromEntries([...this.channels].map(([bed, c]) => [bed, +c.level.gain.value.toFixed(3)])) }; }
}
