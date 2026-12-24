import type { SceneHandle } from './mound/scene';
import type { Soundscape } from './mound/sound';

const hero = document.querySelector<HTMLElement>('[data-hero]');
if (hero) start(hero);

function start(hero: HTMLElement) {
  const find = <T extends HTMLElement>(name: string) => hero.querySelector<T>(`[data-${name}]`)!;
  const canvas = find<HTMLCanvasElement>('scene'), guide = find('guide'), signals = find('signals'), where = find('where'), stage = hero.querySelector<HTMLElement>('.stage')!;
  const next = find<HTMLButtonElement>('next'), back = find<HTMLButtonElement>('back'), toggle = find<HTMLButtonElement>('motion'), tap = find<HTMLButtonElement>('tap'), speaker = find<HTMLButtonElement>('sound');
  const panels = [...hero.querySelectorAll<HTMLElement>('[data-stop]')], calm = matchMedia('(prefers-reduced-motion: reduce)');
  /** Set by scripts/stills.mjs, which photographs one posed frame for the still image. */
  const posing = 'pose' in document.documentElement.dataset;
  let sound: Soundscape | null = null, scene: SceneHandle | null = null, loading: Promise<void> | null = null, moving = false, progress = 0, here = -1, gliding = 0;

  const live = () => hero.hasAttribute('data-live');
  const reach = () => hero.offsetHeight - stage.offsetHeight;
  /** Every place the Back and Next buttons go to, as scroll positions. */
  const places = () => [0, ...(scene?.stops ?? []).map((s) => s.at * reach()), hero.offsetHeight];

  function measure() {
    progress = live() && reach() > 0 ? Math.min(1, Math.max(0, scrollY / reach())) : 0;
    hero.style.setProperty('--s', Math.min(1, live() ? scrollY / innerHeight : 0).toFixed(3));
    hero.toggleAttribute('data-deep', live() && scrollY > innerHeight * 0.42);
    const now = scene && live() ? scene.stops.findIndex((s) => progress >= s.from && progress <= s.until) : -1;
    if (now !== here) {
      here = now; sound?.visit(now); const id = now < 0 ? '' : scene!.stops[now].id;
      for (const p of panels) p.toggleAttribute('data-here', p.dataset.stop === id);
      if (now >= 0) where.textContent = `Chamber ${now + 1} of ${scene!.stops.length}: ${panels[now].querySelector('h2')!.textContent}`;
    }
    sound?.hush(document.hidden || scrollY > hero.offsetHeight - innerHeight * 0.45);
    const done = scene && scrollY >= (scene.stops.at(-1)?.at ?? 1) * reach() - 4;
    next.textContent = !live() || scrollY < innerHeight * 0.42 ? 'Go inside' : done ? 'Leave the mound' : 'Go deeper';
  }

  const show = (on: boolean) => { moving = on; toggle.querySelector('.label')!.textContent = on ? 'Pause' : 'Play'; toggle.toggleAttribute('data-playing', on); tap.disabled = !on; scene?.setMotion(on); };
  const giveUp = (reason: string) => {
    console.info(`Showing the still image instead of the live scene: ${reason}`);
    scene?.dispose(); scene = null; hero.removeAttribute('data-ready'); hero.removeAttribute('data-live'); guide.hidden = signals.hidden = true; measure();
  };

  async function load() {
    try {
      const small = matchMedia('(max-width: 760px)').matches || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4, stop = new AbortController();
      const size = small && !posing ? 'small' : 'large', model = fetch(`${hero.dataset.files}mound-${size}.bin`), scenery = import('./mound/scene'); for (const p of [model, scenery]) p.catch(() => { /* handled where it is awaited */ });
      const { loadMound, loadChambers } = await import('./mound/load'), mound = await loadMound(hero.dataset.files!, size, stop.signal, model); if (!saving) fetchSound('pad');
      const chambers = loadChambers(hero.dataset.files!, size, stop.signal), { createScene } = await scenery;
      chambers.catch(() => { /* reported below */ });
      await new Promise<void>((ready) => {
        void createScene(canvas, mound, { small, motion: !posing, traces: find<HTMLCanvasElement>('traces'), progress: () => progress, hear: { move: (place) => sound?.move(place), tap: (side, height) => sound?.tap(side, 0.8 + 0.22 * height) }, onReady: () => { hero.setAttribute('data-ready', ''); signals.hidden = false; ready(); }, onFail: (why) => { giveUp(why); ready(); } }).then((made) => { scene = made; });
      });
      chambers.then((c) => scene?.extend(c)).catch((error: Error) => console.info(`The chambers did not load: ${error.message}`));
      if (scene && remembered()) for (const kind of ['pointerup', 'keyup'] as const) addEventListener(kind, (e) => { if (!sound && remembered() && !speaker.contains(e.target as Node)) void listen(true); }, { once: true });
      if (scene) { hero.style.setProperty('--screens', String((scene as SceneHandle).screens)); show(!posing); }
    } catch (error) { giveUp((error as Error).message); }
  }
  /** Makes room for the journey. Only done at the top of the page, so nothing the reader is looking at moves. */
  function open() { if (scene && !posing && !live()) { hero.setAttribute('data-live', ''); measure(); } }

  // The sound is fetched when the page opens, so that the button answers at once. The music is as large as the mound, so on a slow line
  // it would hold the mound back: it starts the moment the outside of the mound has arrived, or at once if someone presses Sound.
  const early = new Map<string, Promise<ArrayBuffer | null>>(), saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  const fetchSound = (...names: string[]) => { for (const name of names) if (!sound && !early.has(name)) early.set(name, fetch(`${hero.dataset.sounds}${name}.mp3`, { priority: 'low' }).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)); };
  if (!saving) fetchSound('tap', 'arrive');
  // Sound starts only from a click. Within one visit the choice is remembered, so it comes back after opening a project.
  const remember = (on: boolean) => { try { sessionStorage.setItem('mound-sound', on ? 'on' : 'off'); } catch { /* storage may be blocked */ } };
  const remembered = () => { try { return sessionStorage.getItem('mound-sound') === 'on'; } catch { return false; } };
  async function listen(on: boolean) {
    speaker.setAttribute('aria-pressed', String(on)); remember(on);
    if (!on) { sound?.stop(); return; }
    fetchSound('pad', 'tap', 'arrive');
    if (!scene) return;
    try {
      if (!sound) { const { Soundscape: Sounds } = await import('./mound/sound'); sound = new Sounds(hero.dataset.sounds!, early); sound.visit(here); }
      await sound.start();
    } catch (error) { console.info(`Sound is not available: ${(error as Error).message}`); sound?.stop(); sound = null; speaker.setAttribute('aria-pressed', 'false'); where.textContent = 'The sound could not be loaded.'; }
  }

  function glide(to: number, ms: number) {
    cancelAnimationFrame(gliding); const from = scrollY, began = performance.now();
    if (!moving) { scrollTo({ top: to, behavior: 'instant' }); return; }
    const step = (now: number) => { const t = Math.min(1, (now - began) / ms), e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; scrollTo({ top: from + (to - from) * e, behavior: 'instant' }); if (t < 1) gliding = requestAnimationFrame(step); };
    gliding = requestAnimationFrame(step);
  }
  async function go(way: 1 | -1) {
    if (!scene) { next.disabled = true; next.textContent = 'Loading'; await (loading ??= load()); next.disabled = false; if (!scene) return; next.focus({ preventScroll: true }); }
    if (!live()) { scrollTo({ top: 0, behavior: 'instant' }); open(); }
    const list = places(), to = way > 0 ? list.find((p) => p > scrollY + 8) : list.findLast((p) => p < scrollY - 8);
    if (to !== undefined) glide(to, 1300 + 900 * Math.min(2, Math.abs(to - scrollY) / innerHeight));
  }

  next.addEventListener('click', () => { sound?.tap(0.3, 1); void go(1); }); back.addEventListener('click', () => { sound?.tap(-0.3, 0.84); void go(-1); });
  toggle.addEventListener('click', () => show(!moving)); tap.addEventListener('click', () => scene?.tapDefault());
  speaker.addEventListener('click', () => void listen(speaker.getAttribute('aria-pressed') !== 'true'));
  document.addEventListener('visibilitychange', () => sound?.hush(document.hidden)); addEventListener('pagehide', () => sound?.hush(true)); addEventListener('pageshow', measure);
  canvas.addEventListener('scene:too-slow', () => show(false));
  for (const stop of ['wheel', 'touchstart', 'keydown'] as const) addEventListener(stop, () => cancelAnimationFrame(gliding), { passive: true });
  addEventListener('scroll', measure, { passive: true }); addEventListener('resize', measure, { passive: true });

  // Pinching to zoom moves through the mound. Ctrl with the mouse wheel is left alone, because people use it to enlarge pages.
  let ctrl = false; addEventListener('keydown', (e) => { ctrl = e.ctrlKey || e.metaKey; }); addEventListener('keyup', (e) => { ctrl = e.ctrlKey || e.metaKey; });
  stage.addEventListener('wheel', (e) => { if (!e.ctrlKey || ctrl || !live() || !scene) return; e.preventDefault(); scrollBy({ top: -e.deltaY * 9, behavior: 'instant' }); }, { passive: false });
  let spread = 0; const apart = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  stage.addEventListener('touchstart', (e) => { spread = e.touches.length === 2 ? apart(e) : 0; }, { passive: true });
  stage.addEventListener('touchmove', (e) => { if (!spread || e.touches.length !== 2 || !live()) return; e.preventDefault(); const now = apart(e); scrollBy({ top: (now - spread) * 3.2, behavior: 'instant' }); spread = now; }, { passive: false });

  if (!document.createElement('canvas').getContext('webgl2') || !('DecompressionStream' in window)) return;
  guide.hidden = false; measure();
  // Someone who saves data, or is on a very slow connection, gets the mound only when they ask to go in.
  const link = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if ((calm.matches || link?.saveData || /2g/.test(link?.effectiveType ?? '')) && !posing) { if (!saving) fetchSound('pad'); return; }
  // Windows shorter than the opening itself (phones held sideways) keep the still page until someone asks to go in.
  // One pixel of slack: with display scaling the opening can be 768.5 high, which one side rounds up and the other down.
  const begin = async () => { await (loading ??= load()); if (scrollY < 40 && !location.hash && innerHeight >= stage.offsetHeight - 1) open(); };
  // The still picture comes first. The live scene starts loading the moment that picture is there.
  const picture = hero.querySelector<HTMLImageElement>('.still img')!;
  if (picture.complete) void begin(); else for (const kind of ['load', 'error']) picture.addEventListener(kind, () => void begin(), { once: true });
}
