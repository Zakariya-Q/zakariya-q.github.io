import { planJourney, type Stop } from './journey';
import type { Chambers, Mound, Piece } from './load';
import { add, clamp, cross, curve, dot, mix, multiply, smoothstep, subtract, unfold, unit, type Mat4, type Vec3 } from './math';
import * as glsl from './shaders';
import { SENSORS, waveAt, type Tap } from './signal';

export interface SceneOptions {
  /** Where the four simulated sensor signals are drawn. */
  traces?: HTMLCanvasElement | null;
  motion: boolean;
  small: boolean;
  /** 0 at the top of the page, 1 at the end of the route. */
  progress: () => number;
  /** Told what there is to hear: the camera's place on its route, drops falling on water, and taps. */
  hear?: { move(place: number): void; drip(side: number, near: number): void; knock(): void };
  onReady?: () => void;
  onFail?: (reason: string) => void;
}
export interface SceneHandle {
  stops: Stop[];
  /** The number of the camera's last key. */
  last: number;
  /** How many screens of scrolling the route takes. */
  screens: number;
  /** Adds the chambers. Until then the camera waits in the entrance. */
  extend(chambers: Chambers): Promise<void>;
  setMotion(on: boolean): void;
  tapDefault(): void;
  redraw(): void;
  dispose(): void;
}

interface Chunk { name: string; array: WebGLVertexArrayObject; count: number; box: [number, number, number, number]; middle: Vec3; radius: number }
interface View { camera: Mat4; eye: Vec3; right: Vec3; up: Vec3; forward: Vec3; lens: [number, number, number, number]; planes: number[][] }

const TAPS = 4, HISTORY = 260, CREW = 90;
/** How far along its route the camera may go before the chambers are there. */
const THRESHOLD = 3.4;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export async function createScene(canvas: HTMLCanvasElement, mound: Mound, options: SceneOptions): Promise<SceneHandle | null> {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' })!;
  if (!gl) { options.onFail?.('WebGL 2 is not available'); return null; }
  const { small } = options;
  const clean: (() => void)[] = [];

  // --- Setting up -----------------------------------------------------------------------------
  // Preparing a drawing program can take a phone a good part of a second. The browser does it in the background as long as nobody asks for the result,
  // so all of them are started first and `settle` only asks once each is done.
  const background = gl.getExtension('KHR_parallel_shader_compile');
  function program(vertex: string, fragment: string) {
    const p = gl.createProgram()!; clean.push(() => gl.deleteProgram(p));
    const shaders = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([type, source]) => { const s = gl.createShader(type)!; gl.shaderSource(s, source); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p); const known = new Map<string, WebGLUniformLocation | null>();
    return {
      done: () => !background || Boolean(gl.getProgramParameter(p, background.COMPLETION_STATUS_KHR)),
      check() { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(shaders.map((s) => gl.getShaderInfoLog(s)).find(Boolean) || gl.getProgramInfoLog(p) || 'link error'); shaders.forEach((s) => gl.deleteShader(s)); },
      use: () => gl.useProgram(p), at: (name: string) => { if (!known.has(name)) known.set(name, gl.getUniformLocation(p, name)); return known.get(name)!; },
    };
  }
  async function settle(...programs: Program[]) {
    for (const p of programs) { while (!p.done()) { if (gl.isContextLost()) throw new Error('The graphics context was lost'); await pause(12); } p.check(); if (!background) await pause(0); }
  }
  type Program = ReturnType<typeof program>;
  const buffer = (target: number, data: AllowSharedBufferSource | number, usage: number = gl.STATIC_DRAW) => { const b = gl.createBuffer()!; clean.push(() => gl.deleteBuffer(b)); gl.bindBuffer(target, b); gl.bufferData(target, data as AllowSharedBufferSource, usage); return b; };
  const vertexArray = () => { const v = gl.createVertexArray()!; clean.push(() => gl.deleteVertexArray(v)); gl.bindVertexArray(v); return v; };
  const field = (slot: number, size: number, type: number, stride: number, offset: number, each = 0, normal = true) => { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, size, type, normal, stride, offset); if (each) gl.vertexAttribDivisor(slot, each); };
  function texture(image: ImageBitmap, unit: number) {
    const t = gl.createTexture()!; clean.push(() => gl.deleteTexture(t)); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic'); if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, small ? 2 : 4); image.close();
  }

  let solid: Program, pick: Program, sky: Program, grass: Program, termite: Program, water: Program, dust: Program, line: Program;
  let chunks: Chunk[], grassArray: WebGLVertexArrayObject, termiteArray: WebGLVertexArrayObject, crewBuffer: WebGLBuffer, dustArray: WebGLVertexArrayObject, lineArray: WebGLVertexArrayObject, empty: WebGLVertexArrayObject;
  let mirror: { frame: WebGLFramebuffer; image: WebGLTexture; depth: WebGLRenderbuffer; w: number; h: number } | null = null;
  let picker: WebGLFramebuffer, dustCount = 0, lineCount = 0, deep: Chambers | null = null, canPick = false;
  const crew = new Float32Array(CREW * 10);
  const build = (pieces: Piece[]): Chunk[] => pieces.map((c) => {
    const array = vertexArray(); buffer(gl.ARRAY_BUFFER, c.vertices); buffer(gl.ELEMENT_ARRAY_BUFFER, c.indices);
    field(0, 3, gl.UNSIGNED_SHORT, 20, 0); field(1, 2, gl.UNSIGNED_BYTE, 20, 6); field(2, 4, gl.BYTE, 20, 8); field(3, 4, gl.UNSIGNED_BYTE, 20, 12); field(4, 3, gl.UNSIGNED_BYTE, 20, 16); gl.bindVertexArray(null);
    return { name: c.name, array, count: c.indices.length, box: [...c.at, c.span], middle: add(c.at, c.size, 0.5), radius: Math.hypot(...c.size) / 2 };
  });
  try {
    solid = program(glsl.SOLID_VERTEX, glsl.SOLID_FRAGMENT); sky = program(glsl.SKY_VERTEX, glsl.SKY_FRAGMENT); grass = program(glsl.GRASS_VERTEX, glsl.GRASS_FRAGMENT);
    dust = program(glsl.DUST_VERTEX, glsl.DUST_FRAGMENT);
    texture(mound.colour, 0); texture(mound.relief, 1);
    chunks = build(mound.chunks);
    grassArray = vertexArray(); buffer(gl.ARRAY_BUFFER, mound.grass.vertices); field(0, 3, gl.UNSIGNED_SHORT, 16, 0, 1); field(1, 4, gl.UNSIGNED_BYTE, 16, 6, 1); field(2, 4, gl.UNSIGNED_BYTE, 16, 10, 1);
    const specks: number[] = [], eyes = mound.camera.map((k) => k[0]);
    for (let i = 0; i < (small ? 70 : 190); i++) specks.push(-1.6 + Math.random() * 4.2, 0.1 + Math.random() ** 1.5 * 2.4, 0.4 + Math.random() * 3.6, 3.5 + Math.random() * 4.5, 0, Math.random());
    for (let i = 0; i < (small ? 160 : 420); i++) { const at = curve(eyes, 3 + Math.random() * 14.4), off = () => (Math.random() - 0.5) * 0.26; specks.push(at[0] + off(), at[1] + off() * 0.8, at[2] + off(), 0.35 + Math.random() * 0.5, 1, Math.random()); }
    dustCount = specks.length / 6; dustArray = vertexArray(); buffer(gl.ARRAY_BUFFER, new Float32Array(specks)); field(0, 3, gl.FLOAT, 24, 0, 0, false); field(1, 3, gl.FLOAT, 24, 12, 0, false);
    const pen = penLines(); lineCount = pen.length / 4; lineArray = vertexArray(); buffer(gl.ARRAY_BUFFER, new Float32Array(pen)); field(0, 4, gl.FLOAT, 16, 0, 0, false);
    empty = vertexArray(); gl.bindVertexArray(null);
    picker = gl.createFramebuffer()!; const spot = gl.createTexture()!, spotDepth = gl.createRenderbuffer()!; clean.push(() => { gl.deleteFramebuffer(picker); gl.deleteTexture(spot); gl.deleteRenderbuffer(spotDepth); });
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, spot); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1); gl.bindRenderbuffer(gl.RENDERBUFFER, spotDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 1, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, picker); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, spot, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, spotDepth); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    await settle(solid, sky, grass, dust);
  } catch (error) { clean.forEach((f) => f()); options.onFail?.(String((error as Error).message)); return null; }

  // --- State ----------------------------------------------------------------------------------
  const journey = planJourney(mound.camera.map((k) => ({ stop: k[4] })));
  const eyes = mound.camera.map((k) => k[0]), looks = mound.camera.map((k) => k[1]), last = eyes.length - 1;
  const inside = chunks.filter((c) => c.name.startsWith('in')), outside = chunks.filter((c) => !c.name.startsWith('in'));
  const taps: Tap[] = Array.from({ length: TAPS }, () => ({ at: [0, 0, 0], time: -100, strength: 0 }));
  let nextTap = 0, clock = 0, lastTime = performance.now(), frame = 0, raf = 0, motion = options.motion, visible = true, ready = false;
  let quality = small ? 1.5 : 1.75, slow = 0, nextQuiet = 3.4, lastTouched = -100, place = journey.keyAt(options.progress());
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 }, ripples = new Float32Array(12).fill(-100); let nextRipple = 0, rippleAt = 0;
  let view: View;
  const history = SENSORS.map(() => new Float32Array(HISTORY)), context = options.traces?.getContext('2d') ?? null;
  let head = 0, sampled = 0;

  const along = (pick: (k: Mound['camera'][number]) => number, s: number) => { const i = Math.min(last - 1, Math.floor(s)); return mix(pick(mound.camera[i]), pick(mound.camera[i + 1]), smoothstep(0, 1, s - i)); };
  function addTap(at: Vec3, strength: number) { taps[nextTap] = { at, time: clock, strength }; nextTap = (nextTap + 1) % TAPS; }

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, quality), w = Math.max(1, Math.round(canvas.clientWidth * ratio)), h = Math.max(1, Math.round(canvas.clientHeight * ratio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (options.traces && context) { const r = Math.min(devicePixelRatio || 1, 2), t = options.traces, tw = Math.round(t.clientWidth * r), th = Math.round(t.clientHeight * r); if (t.width !== tw || t.height !== th) { t.width = tw; t.height = th; } }
  }

  function look(): View {
    const aspect = canvas.width / canvas.height, tall = smoothstep(1.1, 0.7, aspect), within = smoothstep(1.6, 3.6, place), out = 1 - within;
    let eye = curve(eyes, place), target = curve(looks, place);
    const away = unit(subtract(target, eye)), side = unit(cross(away, [0, 1, 0]));
    eye = add(eye, side, pointer.sx * mix(0.42, 0.012, within)); eye = [eye[0], eye[1] + pointer.sy * mix(0.16, 0.008, within), eye[2]];
    target = add(target, side, pointer.sx * 0.035 * within); target = [target[0], target[1] + pointer.sy * 0.025 * within, target[2]];
    const forward = unit(subtract(target, eye)), right = unit(cross(forward, [0, 1, 0])), up = cross(right, forward);
    // Tall screens see more from top to bottom, so that the sides are not cut off.
    const fov = along((k) => k[2], place), tablet = smoothstep(1, 0.85, aspect) * smoothstep(0.58, 0.7, aspect) * out, half = Math.tan((fov * Math.PI) / 360) * Math.max(1, mix(0.70, 0.74, within) / aspect) * (1 + 0.24 * tablet);
    // Outside, the mound stands where it does in the still picture (16 to 9, cut at the sides), so nothing jumps when the live scene takes over.
    const wide = smoothstep(1, 1.7, aspect), beside = 0.41 * smoothstep(0.95, 1.3, aspect) * Math.max(1, 16 / 9 / aspect), sx = mix(beside, 0.24 * wide, within) * smoothstep(last, last - 1.4, place), sy = mix(mix(-0.17, 0.06, tall) - 0.13 * tablet, 0.24 * tall, within) * smoothstep(last, last - 1.4, place);
    const camera = lens(half, aspect, sx, sy, eye, right, up, forward, out > 0.5 ? 0.05 : 0.006, out > 0.02 ? 60 : 8);
    return { camera, eye, right, up, forward, lens: [half * aspect, half, sx, sy], planes: planes(camera) };
  }
  function lens(half: number, aspect: number, sx: number, sy: number, eye: Vec3, right: Vec3, up: Vec3, forward: Vec3, n: number, f: number): Mat4 {
    const see = new Float32Array([right[0], up[0], -forward[0], 0, right[1], up[1], -forward[1], 0, right[2], up[2], -forward[2], 0, -dot(right, eye), -dot(up, eye), dot(forward, eye), 1]);
    return multiply(new Float32Array([1 / (half * aspect), 0, 0, 0, 0, 1 / half, 0, 0, -sx, -sy, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]), see);
  }
  function planes(m: Mat4) { const row = (r: number) => [m[r], m[4 + r], m[8 + r], m[12 + r]], w = row(3); return [0, 1].flatMap((r) => { const a = row(r); return [w.map((v, i) => v + a[i]), w.map((v, i) => v - a[i])]; }).map((p) => { const l = Math.hypot(p[0], p[1], p[2]); return p.map((v) => v / l); }); }
  const seen = (c: Chunk, v: View) => v.planes.every((p) => p[0] * c.middle[0] + p[1] * c.middle[1] + p[2] * c.middle[2] + p[3] > -c.radius);

  // --- Drawing --------------------------------------------------------------------------------
  /** The three lamps nearest to the camera give the highlights on damp soil. */
  function lamps(eye: Vec3) { const near = [...mound.lamps].sort((a, b) => Math.hypot(...subtract(a[0], eye)) - Math.hypot(...subtract(b[0], eye))).slice(0, 3); return { at: near.flatMap((l) => l[0]), colour: near.flatMap((l) => l[1]) }; }
  let frameLamps = { at: [0, 0, 0], colour: [0, 0, 0] }, exposure = 1, lamp = 0, reveal = 1;

  function common(p: Program, v: View) {
    p.use(); gl.uniformMatrix4fv(p.at('uCamera'), false, v.camera); gl.uniform3fv(p.at('uEye'), v.eye); gl.uniform1f(p.at('uTime'), clock); gl.uniform1f(p.at('uExposure'), exposure); gl.uniform1f(p.at('uReveal'), reveal);
    gl.uniform3fv(p.at('uSun'), mound.sun); gl.uniform3fv(p.at('uSunColour'), mound.sunColour); gl.uniform1f(p.at('uGlowMax'), mound.glowMax); gl.uniform1f(p.at('uHead'), lamp); gl.uniform3fv(p.at('uLampAt'), frameLamps.at); gl.uniform3fv(p.at('uLampColour'), frameLamps.colour);
  }
  function drawSolid(v: View, list: Chunk[], clip = -100) {
    common(solid, v); gl.uniform1i(solid.at('uSoil'), 0); gl.uniform1i(solid.at('uRelief'), 1); gl.uniform1f(solid.at('uClip'), clip);
    const ringing = place < 3 ? taps.filter((t) => clock - t.time < 6) : [], at = new Float32Array(TAPS * 4), strength = new Float32Array(TAPS); ringing.forEach((t, i) => { at.set([...t.at, t.time], i * 4); strength[i] = t.strength; }); gl.uniform1i(solid.at('uTapCount'), ringing.length); gl.uniform4fv(solid.at('uTaps'), at); gl.uniform1fv(solid.at('uStrength'), strength);
    const near = (c: Chunk) => Math.hypot(...subtract(c.middle, v.eye)) - c.radius; list = [...list].sort((a, b) => near(a) - near(b));
    for (const c of list) if (seen(c, v)) { gl.uniform4fv(solid.at('uBox'), c.box); gl.bindVertexArray(c.array); gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_INT, 0); }
  }

  function muster(eye: Vec3) {
    const { steps, count, lanes, at, span, home, vertices } = deep!.paths; let n = 0;
    const point = (path: number, k: number): Vec3 => { const o = (path * steps + k) * 8; return [0, 2, 4].map((d, i) => at[i] + (vertices.getUint16(o + d, true) / 65535) * span) as Vec3; };
    const up = (path: number, k: number) => { const o = (path * steps + k) * 8; return unfold(vertices.getInt8(o + 6) / 127, vertices.getInt8(o + 7) / 127); };
    for (let path = 0; path < count && n < CREW; path++) {
      if (Math.hypot(...subtract(point(path, steps >> 1), eye)) > 0.95) continue;
      const each = path < lanes ? 5 : 1, back = path % 3 === 1 ? -1 : 1;
      for (let i = 0; i < each && n < CREW; i++) {
        const pace = 0.030 + 0.011 * Math.sin(path * 7.3 + i * 3.1), t = (((clock * pace * back + i / each + path * 0.37 + 0.06 * Math.sin(i * 12.9 + path)) % 1) + 1) % 1;
        const f = t * (steps - 1.001), k = Math.floor(f), a = point(path, k), b = point(path, k + 1), u = up(path, k), w = up(path, k + 1), p = a.map((v, d) => mix(v, b[d], f - k)) as Vec3, normal = unit(u.map((v, d) => mix(v, w[d], f - k)) as Vec3);
        const k2 = Math.min(steps - 1, k + 3), k0 = Math.max(0, k - 2); let ahead = subtract(point(path, k2), point(path, k0)).map((v) => v * back) as Vec3; ahead = add(ahead, normal, -dot(ahead, normal)); if (Math.hypot(...ahead) < 1e-5) continue;
        crew.set([...p, clock * 16 + i * 2 + path, ...normal, ...unit(ahead)], n * 10); n++;
      }
    }
    return n;
  }

  /** Lets a drop fall on the pool now and then. */
  function rain() {
    if (!motion || clock < rippleAt) return; const angle = Math.random() * 6.283, far = Math.sqrt(Math.random()) * 0.15, at: Vec3 = [mound.water[0] + Math.cos(angle) * far, mound.water[1], mound.water[2] + Math.sin(angle) * far], to = subtract(at, view.eye);
    ripples.set([at[0], at[2], clock], nextRipple * 3); nextRipple = (nextRipple + 1) % 4; rippleAt = clock + 1.5 + Math.random() * 2.4; options.hear?.drip(dot(unit(to), view.right), clamp(1.25 - Math.hypot(...to) * 1.3, 0.2, 1));
  }

  function reflection(w: number, h: number) {
    const mw = Math.max(1, w >> 1), mh = Math.max(1, h >> 1);
    if (!mirror) { mirror = { frame: gl.createFramebuffer()!, image: gl.createTexture()!, depth: gl.createRenderbuffer()!, w: 0, h: 0 }; const m = mirror; clean.push(() => { gl.deleteFramebuffer(m.frame); gl.deleteTexture(m.image); gl.deleteRenderbuffer(m.depth); }); }
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, mirror.image); gl.bindFramebuffer(gl.FRAMEBUFFER, mirror.frame);
    if (mirror.w !== mw || mirror.h !== mh) {
      Object.assign(mirror, { w: mw, h: mh }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, mw, mh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindRenderbuffer(gl.RENDERBUFFER, mirror.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, mw, mh); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, mirror.image, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, mirror.depth);
    }
    gl.bindTexture(gl.TEXTURE_2D, null); gl.viewport(0, 0, mw, mh); gl.clearColor(0.03, 0.035, 0.035, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const level = mound.water[1], flip = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * level, 0, 1]), camera = multiply(view.camera, flip);
    drawSolid({ ...view, camera, planes: planes(camera) }, inside, level - 0.006);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, mirror.image);
  }

  function render() {
    resize(); view = look(); const { eye } = view, w = canvas.width, h = canvas.height, indoors = place > 2.4;
    exposure = mix(0.50, 1.18, smoothstep(2.5, 4.2, place)); lamp = 0.040 * along((k) => k[3], place); reveal = 1 - smoothstep(last - 0.75, last - 0.05, place); frameLamps = lamps(eye);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const pool = deep && Math.hypot(...subtract(eye, mound.water)) < 0.62 && eye[1] > mound.water[1]; if (pool) { rain(); reflection(w, h); }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (reveal > 0) {
      drawSolid(view, indoors ? inside : [...outside, ...inside.filter((c) => /in[01]|sensor/.test(c.name))]);
      if (indoors && place < 4) drawSolid(view, outside);
      const n = deep && place > 1.2 ? muster(eye) : 0;
      if (n) { common(termite, view); gl.uniform1f(termite.at('uClip'), -100); gl.uniform1f(termite.at('uDay'), smoothstep(3.6, 2.4, place)); gl.bindVertexArray(termiteArray); gl.bindBuffer(gl.ARRAY_BUFFER, crewBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, crew, 0, n * 10); gl.drawElementsInstanced(gl.TRIANGLES, deep!.termite.indices.length, gl.UNSIGNED_INT, 0, n); }
      if (!indoors) {
        common(grass, view); gl.uniform3fv(grass.at('uSunG'), mound.sun); gl.uniform3fv(grass.at('uSunColourG'), mound.sunColour); gl.uniform1f(grass.at('uPixel'), (view.lens[1] * 2) / h); gl.bindVertexArray(grassArray); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 12, mound.grass.count);
        common(sky, view); gl.uniform3fv(sky.at('uRight'), view.right); gl.uniform3fv(sky.at('uUp'), view.up); gl.uniform3fv(sky.at('uForward'), view.forward); gl.uniform4fv(sky.at('uLens'), view.lens); gl.depthFunc(gl.LEQUAL); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthFunc(gl.LESS);
      }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      if (pool) { common(water, view); gl.uniform1i(water.at('uMirror'), 2); gl.uniform2f(water.at('uScreen'), w, h); gl.uniform3fv(water.at('uCentre'), mound.water); gl.uniform3fv(water.at('uRipples'), ripples); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      common(dust, view); gl.uniform1f(dust.at('uPixels'), (h / view.lens[1]) * 0.0011); gl.bindVertexArray(dustArray); gl.drawArrays(gl.POINTS, 0, dustCount);
      const plan = !deep ? 0 : smoothstep(16.8, 17.7, place) * smoothstep(19.3, 18.7, place);
      if (plan > 0) { common(line, view); gl.uniform3fv(line.at('uCentre'), mound.pen); gl.uniform1f(line.at('uTurn'), clock * 0.25); gl.uniform1f(line.at('uStrengthL'), plan); gl.bindVertexArray(lineArray); gl.drawArrays(gl.LINES, 0, lineCount); }
      gl.depthMask(true); gl.disable(gl.BLEND);
    }
    gl.bindVertexArray(null); if (place < 2) drawTraces(); options.hear?.move(place);
  }

  function drawTraces() {
    if (!context || !options.traces) return;
    const { width: w, height: h } = options.traces, row = h / SENSORS.length; context.clearRect(0, 0, w, h); context.lineWidth = Math.max(1, h / 90); context.strokeStyle = '#a5d4e6'; context.lineJoin = 'round';
    SENSORS.forEach((_, s) => { context.beginPath(); for (let i = 0; i < HISTORY; i++) context[i ? 'lineTo' : 'moveTo']((i / (HISTORY - 1)) * w, row * (s + 0.5) - clamp(history[s][(head + i) % HISTORY], -1.15, 1.15) * row * 0.44); context.stroke(); });
  }
  function sampleSensors(until: number) {
    for (; sampled < until; sampled += 1 / 45) { SENSORS.forEach((point, s) => { let v = (Math.random() - 0.5) * 0.07; for (const tap of taps) v += waveAt(tap, point, sampled) * 1.7; history[s][head] = v; }); head = (head + 1) % HISTORY; }
  }

  /** The point on the ground or mound under a click. */
  function hit(clientX: number, clientY: number): Vec3 | null {
    if (!canPick) return null;
    const box = canvas.getBoundingClientRect(), nx = ((clientX - box.left) / box.width) * 2 - 1, ny = 1 - ((clientY - box.top) / box.height) * 2, zoom = canvas.height;
    const narrow = multiply(new Float32Array([zoom, 0, 0, 0, 0, zoom, 0, 0, 0, 0, 1, 0, -nx * zoom, -ny * zoom, 0, 1]), view.camera), bytes = new Uint8Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, picker); gl.viewport(0, 0, 1, 1); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); pick.use(); gl.uniformMatrix4fv(pick.at('uCamera'), false, narrow); gl.uniform3fv(pick.at('uEye'), view.eye);
    for (const c of chunks) { gl.uniform4fv(pick.at('uBox'), c.box); gl.bindVertexArray(c.array); gl.drawElements(gl.TRIANGLES, c.count, gl.UNSIGNED_INT, 0); }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);
    const distance = (bytes[0] / 255 + bytes[1] / 65025 + bytes[2] / 16581375) * 16; if (distance > 15) return null;
    const ray = unit(add(add(view.forward, view.right, (nx - view.lens[2]) * view.lens[0]), view.up, (ny - view.lens[3]) * view.lens[1])); return add(view.eye, ray, distance);
  }

  function tick(now: number) {
    raf = 0; const raw = (now - lastTime) / 1000, dt = Math.min(raw, 0.05); lastTime = now; const goal = Math.min(journey.keyAt(options.progress()), deep ? last : THRESHOLD);
    if (motion) {
      clock += dt; const ease = 1 - Math.exp(-4.5 * dt); pointer.sx += (pointer.x - pointer.sx) * ease; pointer.sy += (pointer.y - pointer.sy) * ease;
      place += (goal - place) * (1 - Math.exp(-6.5 * Math.max(dt, raw > 0.2 ? raw : dt)));
      if (place < 1.5) { if (clock > nextQuiet && clock - lastTouched > 6) { addTap([-0.5 + Math.random() * 1.1, 0.35 + Math.random() * 0.9, 0.3], 0.5 + Math.random() * 0.2); nextQuiet = clock + 5 + Math.random() * 3; } sampleSensors(clock); } else sampled = clock;
    } else place = goal;
    render(); if (!ready) { ready = true; options.onReady?.(); } frame++;
    if (frame === 1) void finish();
    // Draw fewer pixels if this device can't keep up, and stop moving if that is not enough.
    if (motion && frame > 12) { slow = raw > 0.034 ? slow + 1 : Math.max(0, slow - 1); if (slow > (frame < 90 ? 10 : 26)) { slow = 0; if (quality > 0.7) quality = Math.max(0.65, quality - 0.35); else if (raw > 0.14) { motion = false; canvas.dispatchEvent(new CustomEvent('scene:too-slow')); } } }
    schedule();
  }
  function schedule() { if (!raf && visible && !document.hidden && motion) raf = requestAnimationFrame(tick); }
  function redraw() { if (!raf && visible) { lastTime = performance.now(); raf = requestAnimationFrame(tick); } }

  // The programs that the opening does without are prepared once it is on the screen.
  let finished: Promise<void> | null = null;
  function finish() {
    return (finished ??= (async () => {
      pick = program(glsl.SOLID_VERTEX, glsl.PICK_FRAGMENT); termite = program(glsl.TERMITE_VERTEX, glsl.TERMITE_FRAGMENT); water = program(glsl.WATER_VERTEX, glsl.WATER_FRAGMENT); line = program(glsl.LINE_VERTEX, glsl.LINE_FRAGMENT);
      await settle(pick, termite, water, line); canPick = true;
    })().catch((error: Error) => options.onFail?.(error.message)));
  }
  async function extend(more: Chambers) {
    await finish(); if (!canPick) return;
    for (const piece of more.chunks) { const [c] = build([piece]); chunks.push(c); inside.push(c); await pause(0); }  // one at a time, so that nothing stutters
    termiteArray = vertexArray(); buffer(gl.ARRAY_BUFFER, more.termite.vertices); field(0, 3, gl.SHORT, 12, 0); field(1, 2, gl.BYTE, 12, 6); field(2, 2, gl.UNSIGNED_BYTE, 12, 8); buffer(gl.ELEMENT_ARRAY_BUFFER, more.termite.indices);
    crewBuffer = buffer(gl.ARRAY_BUFFER, crew.byteLength, gl.DYNAMIC_DRAW); field(3, 4, gl.FLOAT, 40, 0, 1, false); field(4, 3, gl.FLOAT, 40, 16, 1, false); field(5, 3, gl.FLOAT, 40, 28, 1, false); gl.bindVertexArray(null);
    deep = more; redraw();
  }

  const stop = new AbortController(), { signal } = stop, host = canvas.closest<HTMLElement>('[data-hero]') ?? canvas;
  host.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch') return; const box = canvas.getBoundingClientRect(); pointer.x = clamp(((e.clientX - box.left) / box.width) * 2 - 1, -1, 1); pointer.y = clamp(1 - ((e.clientY - box.top) / box.height) * 2, -1, 1); }, { passive: true, signal });
  canvas.addEventListener('click', (e) => { if (!motion || place > 3) return; const at = hit(e.clientX, e.clientY); if (at) { addTap(at, 1); lastTouched = clock; options.hear?.knock(); } }, { signal });
  addEventListener('resize', redraw, { passive: true, signal }); addEventListener('scroll', () => { if (!motion) redraw(); }, { passive: true, signal });
  document.addEventListener('visibilitychange', () => { lastTime = performance.now(); schedule(); }, { signal });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); visible = false; options.onFail?.('The graphics context was lost'); }, { signal });
  const watcher = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; lastTime = performance.now(); if (visible) (motion ? schedule : redraw)(); }, { rootMargin: '80px' }); watcher.observe(canvas);

  if (!motion) sampled = clock = 40;
  view = look(); redraw();
  return {
    stops: journey.stops, last, screens: journey.screens, redraw, extend,
    setMotion(on) { motion = on; lastTime = performance.now(); if (on) schedule(); },
    tapDefault() { if (!motion) return; addTap([-0.22, 1.02, 0.36], 1); lastTouched = clock; options.hear?.knock(); schedule(); },
    dispose() { stop.abort(); watcher.disconnect(); cancelAnimationFrame(raf); visible = false; clean.forEach((f) => f()); },
  };
}

/** The outline of the pen, as pairs of points. The fourth number is the distance along the line, for the dashes. */
function penLines() {
  const shape = [[-0.132, 0.0015], [-0.106, 0.0105], [-0.058, 0.0125], [-0.056, 0.0165], [0.058, 0.0165], [0.060, 0.0140], [0.108, 0.0140], [0.116, 0.0085]], out: number[] = [], N = 28; let run = 0;
  const segment = (a: Vec3, b: Vec3) => { const l = Math.hypot(...subtract(a, b)); out.push(...a, run, ...b, run + l); run += l; };
  const point = (i: number, k: number): Vec3 => [shape[i][0], shape[i][1] * Math.cos((k / N) * 2 * Math.PI), shape[i][1] * Math.sin((k / N) * 2 * Math.PI)];
  shape.forEach((_, i) => { run = 0; for (let k = 0; k < N; k++) segment(point(i, k), point(i, k + 1)); });
  for (let k = 0; k < N; k += 7) { run = 0; for (let i = 0; i + 1 < shape.length; i++) segment(point(i, k), point(i + 1, k)); }
  for (const z of [-0.0062, 0.0062]) segment([-0.034, 0.0158, z], [0.022, 0.0158, z]); for (const x of [-0.034, 0.022]) segment([x, 0.0158, -0.0062], [x, 0.0158, 0.0062]);
  return out;
}
