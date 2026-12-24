/** Downloads and unpacks the files made by the C++ program in `mound/`. */
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { Vec3 } from './math';

type Range = [offset: number, length: number];
interface PackedChunk { name: string; vertices: number; indices: number; v: Range; i: Range; at: Vec3; span: number; size: Vec3 }
/** The first file: everything that is seen from outside, and the start of the tunnel. */
interface Outside {
  glowMax: number; mouth: Vec3; water: Vec3; pen: Vec3; sun: Vec3; sunColour: Vec3; chunks: PackedChunk[];
  camera: [eye: Vec3, look: Vec3, fov: number, light: number, stop?: string][];
  lamps: [at: Vec3, colour: Vec3][];
  grass: { count: number; v: Range };
}
/** The second file: the chambers and the termites. */
interface Inside {
  chunks: PackedChunk[];
  termite: { vertices: number; indices: number; v: Range; i: Range };
  paths: { steps: number; count: number; lanes: number; at: Vec3; span: number; home: number[]; v: Range };
}
export interface Piece { name: string; vertices: Uint8Array; indices: Uint32Array; at: Vec3; span: number; size: Vec3 }
export interface Mound extends Omit<Outside, 'chunks' | 'grass'> { chunks: Piece[]; grass: { count: number; vertices: Uint8Array }; colour: ImageBitmap; relief: ImageBitmap }
export interface Chambers { chunks: Piece[]; termite: { vertices: Uint8Array; indices: Uint32Array }; paths: Omit<Inside['paths'], 'v'> & { vertices: DataView } }
export type Size = 'large' | 'small';

/** The quick unpacker needs WebAssembly. Where a site's security rules forbid that, a slower one in plain JavaScript does the same job. */
async function unpacker() {
  try { if (MeshoptDecoder.supported) { await MeshoptDecoder.ready; return MeshoptDecoder; } } catch { /* fall through to the plain one */ }
  return (await import('./vendor/plain-decoder.js')).MeshoptDecoder;
}

/** `early` is a download that the page already started, before this script had arrived. */
async function get(url: string, signal: AbortSignal, early?: Promise<Response>) {
  const response = await (early ?? fetch(url, { signal }));
  if (!response.ok || !response.body) throw new Error(`${url} did not load (${response.status})`);
  return response;
}

/** Downloads one packed file and gives back its header and ways to read the parts that the header lists. */
async function open<Header extends { chunks: PackedChunk[] }>(url: string, signal: AbortSignal, early?: Promise<Response>) {
  const [buffer, decoder] = await Promise.all([new Response((await get(url, signal, early)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), unpacker()]);
  const headerSize = new DataView(buffer).getUint32(0, true), start = 4 + headerSize, slice = ([offset, length]: Range) => new Uint8Array(buffer, start + offset, length);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerSize))) as Header;
  const vertices = (count: number, stride: number, range: Range) => { const out = new Uint8Array(count * stride); decoder.decodeVertexBuffer(out, count, stride, slice(range)); return out; };
  const indices = (count: number, range: Range) => { const out = new Uint32Array(count); decoder.decodeIndexBuffer(new Uint8Array(out.buffer), count, 4, slice(range)); return out; };
  const chunks: Piece[] = header.chunks.map((c) => ({ name: c.name, at: c.at, span: c.span, size: c.size, vertices: vertices(c.vertices, 20, c.v), indices: indices(c.indices, c.i) }));
  return { header, chunks, vertices, indices };
}

/** What the opening needs. It is small, so that the mound comes to life quickly on a phone. */
export async function loadMound(folder: string, size: Size, signal: AbortSignal, early?: Promise<Response>): Promise<Mound> {
  const image = async (name: string) => createImageBitmap(await (await get(`${folder}${name}-${size}.webp`, signal)).blob(), { colorSpaceConversion: 'none' });
  const [{ header, chunks, vertices }, colour, relief] = await Promise.all([open<Outside>(`${folder}mound-${size}.bin`, signal, early), image('soil-colour'), image('soil-relief')]);
  return { ...header, chunks, colour, relief, grass: { count: header.grass.count, vertices: vertices(header.grass.count, 16, header.grass.v) } };
}

/** The rest, fetched while the visitor looks at the opening. Tries again if the connection drops. */
export async function loadChambers(folder: string, size: Size, signal: AbortSignal): Promise<Chambers> {
  for (let tries = 0; ; tries++) try {
    const { header: { termite, paths }, chunks, vertices, indices } = await open<Inside>(`${folder}mound-${size}-inside.bin`, signal);
    return { chunks, termite: { vertices: vertices(termite.vertices, 12, termite.v), indices: indices(termite.indices, termite.i) }, paths: { ...paths, vertices: new DataView(vertices(paths.count * paths.steps, 8, paths.v).buffer) } };
  } catch (error) { if (tries > 3 || signal.aborted) throw error; await new Promise((again) => setTimeout(again, 1500 * 2 ** tries)); }
}
