/** Downloads and unpacks the files made by the C++ program in `mound/`. */
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import type { Vec3 } from './math';

type Range = [offset: number, length: number];
interface Header {
  glowMax: number; mouth: Vec3; water: Vec3; pen: Vec3; sun: Vec3; sunColour: Vec3;
  chunks: { name: string; vertices: number; indices: number; v: Range; i: Range; at: Vec3; span: number; size: Vec3 }[];
  camera: [eye: Vec3, look: Vec3, fov: number, light: number, stop?: string][];
  lamps: [at: Vec3, colour: Vec3][];
  grass: { count: number; v: Range };
  termite: { vertices: number; indices: number; v: Range; i: Range };
  paths: { steps: number; count: number; lanes: number; at: Vec3; span: number; home: number[]; v: Range };
}
export interface Mound extends Omit<Header, 'chunks' | 'grass' | 'termite' | 'paths'> {
  chunks: { name: string; vertices: Uint8Array; indices: Uint32Array; at: Vec3; span: number; size: Vec3 }[];
  grass: { count: number; vertices: Uint8Array };
  termite: { vertices: Uint8Array; indices: Uint32Array };
  paths: Omit<Header['paths'], 'v'> & { vertices: DataView };
  colour: ImageBitmap; relief: ImageBitmap;
}

/** The quick unpacker needs WebAssembly. Where a site's security rules forbid that, a slower one in plain JavaScript does the same job. */
async function unpacker() {
  try { if (MeshoptDecoder.supported) { await MeshoptDecoder.ready; return MeshoptDecoder; } } catch { /* fall through to the plain one */ }
  return (await import('./vendor/plain-decoder.js')).MeshoptDecoder;
}

async function get(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(`${url} did not load (${response.status})`);
  return response;
}

export async function loadMound(folder: string, size: 'large' | 'small', signal: AbortSignal): Promise<Mound> {
  const image = async (name: string) => createImageBitmap(await (await get(`${folder}${name}-${size}.webp`, signal)).blob(), { colorSpaceConversion: 'none' });
  const model = async () => new Response((await get(`${folder}mound-${size}.bin`, signal)).body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [buffer, colour, relief, decoder] = await Promise.all([model(), image('soil-colour'), image('soil-relief'), unpacker()]);
  const headerSize = new DataView(buffer).getUint32(0, true), start = 4 + headerSize;
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerSize))) as Header;
  const slice = ([offset, length]: Range) => new Uint8Array(buffer, start + offset, length);
  const vertices = (count: number, stride: number, range: Range) => { const out = new Uint8Array(count * stride); decoder.decodeVertexBuffer(out, count, stride, slice(range)); return out; };
  const indices = (count: number, range: Range) => { const out = new Uint32Array(count); decoder.decodeIndexBuffer(new Uint8Array(out.buffer), count, 4, slice(range)); return out; };
  const { paths } = header;
  return {
    ...header, colour, relief,
    chunks: header.chunks.map((c) => ({ name: c.name, at: c.at, span: c.span, size: c.size, vertices: vertices(c.vertices, 20, c.v), indices: indices(c.indices, c.i) })),
    grass: { count: header.grass.count, vertices: vertices(header.grass.count, 16, header.grass.v) },
    termite: { vertices: vertices(header.termite.vertices, 12, header.termite.v), indices: indices(header.termite.indices, header.termite.i) },
    paths: { ...paths, vertices: new DataView(vertices(paths.count * paths.steps, 8, paths.v).buffer) },
  };
}
