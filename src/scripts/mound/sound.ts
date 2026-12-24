/**
 * Plays one recording of a small stream, on repeat. Nothing is downloaded or played until `start` is called from a click.
 * The recording: "stream2.wav" by gluckose, https://freesound.org/people/gluckose/sounds/333987/, public domain (CC0).
 */
export class Soundscape {
  private on = false;
  private context?: AudioContext;
  private volume?: GainNode;
  private hushed = false;
  private rest = 0;

  constructor(private folder: string) {}

  async start() {
    this.on = true; clearTimeout(this.rest);
    if (this.context) { await this.context.resume(); this.fade(); return; }
    const context = (this.context = new AudioContext({ latencyHint: 'playback' })), volume = (this.volume = context.createGain());
    volume.gain.value = 0; volume.connect(context.destination); await context.resume();
    const response = await fetch(`${this.folder}stream.mp3`); if (!response.ok) throw new Error(`the recording did not load (${response.status})`);
    // The file repeats its first two seconds at the end, so any stretch of the right length loops without a seam.
    const source = context.createBufferSource(), buffer = (source.buffer = await context.decodeAudioData(await response.arrayBuffer()));
    source.loop = true; source.loopStart = 0.6; source.loopEnd = 0.6 + Math.round(buffer.duration - 2); source.connect(volume); source.start(0, 0.6); this.fade();
  }
  stop() { this.on = false; this.fade(); this.rest = window.setTimeout(() => void this.context?.suspend(), 1500); }
  /** Quiet for a while, for a hidden tab or a reader who has moved on down the page. */
  hush(quiet: boolean) { if (quiet === this.hushed) return; this.hushed = quiet; this.fade(); }

  private fade() {
    if (!this.context || !this.volume) return; const now = this.context.currentTime, up = this.on && !this.hushed;
    this.volume.gain.cancelScheduledValues(now); this.volume.gain.setTargetAtTime(up ? 0.8 : 0, now, up ? 1.2 : 0.25);
  }
}
