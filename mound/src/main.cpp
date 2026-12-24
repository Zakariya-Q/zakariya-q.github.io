// Builds the termite mound for the website: shape, rain, tunnels, light, and the compact files the browser loads.
// Usage: mound <output folder> [--quick]
#include "../third_party/meshoptimizer/meshoptimizer.h"
#include "grid.hpp"
#include "light.hpp"
#include "objects.hpp"
#include "shape.hpp"
#include "texture.hpp"
#include <chrono>
#include <cstdio>
#include <cstring>
#include <string>

static double seconds() { static const auto t0 = std::chrono::steady_clock::now(); return std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count(); }
static void say(const char* what, size_t n = 0) { if (n) printf("%6.1f s  %s (%zu)\n", seconds(), what, n); else printf("%6.1f s  %s\n", seconds(), what); fflush(stdout); }

static float groundTint(float x, float z) { return clampf(0.45f + 0.5f * fbm({x * 1.3f, 2, z * 1.3f}, 3) + 0.2f * fbm({x * 7, 4, z * 7}, 2), 0, 1); }

// --- Camera -------------------------------------------------------------------------------------
struct Key { V3 eye, look; float fov, light; const char* stop; };
static std::vector<Key> cameraKeys(const Inside& in, V3 mouth) {
  auto at = [&](float u) { return in.at(u); }; auto& c = chambers;
  return {
    {{-0.62f, 0.98f, 6.10f}, {0.02f, 0.90f, 0.f}, 28, 0, "outside"}, {{0.05f, 0.90f, 3.10f}, {0.06f, 0.80f, 0.40f}, 30, 0, nullptr}, {mouth + V3{0.045f, 0.045f, 0.66f}, mouth + V3{0, 0, -0.1f}, 38, 0, nullptr},
    {mouth + V3{0.020f, 0.016f, 0.17f}, at(3.f), 54, .35f, nullptr}, {at(1.75f), at(3.5f), 62, .8f, nullptr},
    {c[0].centre + V3{0.095f, 0.030f, 0.085f}, c[0].centre + V3{-0.165f, -0.012f, -0.120f}, 46, .40f, "termite-vibration"},
    {at(4.05f), at(5.2f), 66, .9f, nullptr}, {at(5.1f), at(6.2f), 66, 1, nullptr}, {at(5.85f), at(6.8f) + V3{0, -0.04f, 0}, 66, .9f, nullptr},
    {c[1].centre + V3{0.045f, -0.062f, 0.170f}, c[1].centre + V3{0.030f, -0.108f, -0.130f}, 68, .36f, "stream-oxygen"},
    {at(7.35f), at(8.4f), 66, .8f, nullptr}, {at(8.3f), at(9.3f), 66, 1, nullptr},
    {at(9.18f) + V3{0.02f, 0.0f, 0}, c[2].centre + V3{-0.20f, 0.045f, -0.075f}, 68, .45f, "hwin-bench"},
    {at(10.25f), at(11.2f), 66, .8f, nullptr}, {at(11.35f), at(12.3f), 66, 1, nullptr},
    {at(12.32f) + V3{0, 0.03f, 0}, c[3].centre + V3{0.035f, -0.075f, 0.055f}, 66, .45f, "panmixer-support"},
    {at(13.25f) + V3{0, 0.055f, 0}, at(14.2f), 66, .8f, nullptr}, {at(14.3f), at(15.3f), 66, .8f, nullptr},
    {at(15.22f) + V3{0, 0.02f, 0.01f}, c[4].centre + V3{0.03f, 0.0f, -0.05f}, 66, 0, "uwip"},
    {at(16.5f), at(17.5f), 68, 0, nullptr}, {at(17.6f), at(18.f) + V3{0.1f, -0.01f, -0.18f}, 70, 0, "end"},
  };
}

// --- Files --------------------------------------------------------------------------------------
struct Packed { uint16_t p[3]; uint8_t mat, tint; int8_t n[2], from[2]; uint8_t glow[3], sun; uint8_t open, inner, sketch, pad; };
static_assert(sizeof(Packed) == 20);
static uint8_t byte(float v) { return uint8_t(clampf(v, 0, 1) * 255 + 0.5f); }
static void fold(V3 v, int8_t o[2]) { float s = std::fabs(v.x) + std::fabs(v.y) + std::fabs(v.z); float x = v.x / s, y = v.y / s; if (v.z < 0) { float a = (1 - std::fabs(y)) * (x < 0 ? -1 : 1), b = (1 - std::fabs(x)) * (y < 0 ? -1 : 1); x = a; y = b; } o[0] = int8_t(std::lround(clampf(x, -1, 1) * 127)); o[1] = int8_t(std::lround(clampf(y, -1, 1) * 127)); }
const float glowMax = 3.0f;

struct File {
  std::string head, body;
  std::string put(const std::vector<unsigned char>& d) { while (body.size() % 4) body.push_back(0); std::string s = "[" + std::to_string(body.size()) + "," + std::to_string(d.size()) + "]"; body.append(reinterpret_cast<const char*>(d.data()), d.size()); return s; }
  void save(const std::string& path) { std::string h = "{" + head + "}"; while (h.size() % 4) h += ' '; uint32_t n = uint32_t(h.size()); FILE* f = fopen(path.c_str(), "wb"); fwrite(&n, 4, 1, f); fwrite(h.data(), 1, h.size(), f); fwrite(body.data(), 1, body.size(), f); fclose(f); }
};
template <class T> static std::vector<unsigned char> squeeze(const std::vector<T>& v) { std::vector<unsigned char> b(meshopt_encodeVertexBufferBound(v.size(), sizeof(T))); b.resize(meshopt_encodeVertexBuffer(b.data(), b.size(), v.data(), v.size(), sizeof(T))); return b; }
static std::string number(float v) { char b[32]; snprintf(b, sizeof b, "%.5g", v); return b; }
static std::string vec(V3 v) { return "[" + number(v.x) + "," + number(v.y) + "," + number(v.z) + "]"; }

/// Writes one part of the mesh. `keep` is the share of triangles to aim for, `error` how far the surface may move, in metres.
static std::string part(File& f, const Mesh& m, const Lit& lit, const std::vector<uint32_t>& tri, const char* name, float keep, float error, size_t& verts, size_t& tris) {
  std::vector<uint32_t> idx = tri;
  if (keep < 1) {
    // Work on this part alone, so that the allowed error is measured against its own size.
    std::vector<int> local(m.p.size(), -1); std::vector<uint32_t> global, small(idx.size()); for (size_t i = 0; i < idx.size(); i++) { int& l = local[idx[i]]; if (l < 0) { l = int(global.size()); global.push_back(idx[i]); } small[i] = uint32_t(l); }
    std::vector<V3> pos(global.size()); std::vector<float> at(global.size() * 6); for (size_t k = 0; k < global.size(); k++) { uint32_t i = global[k]; pos[k] = m.p[i]; float* a = &at[k * 6]; a[0] = m.n[i].x; a[1] = m.n[i].y; a[2] = m.n[i].z; a[3] = std::sqrt(lit.glow[i].x); a[4] = std::sqrt(lit.glow[i].z); a[5] = lit.sun[i]; }
    float w[6] = {.0012f, .0012f, .0012f, .0040f, .0040f, .0040f}, scale = meshopt_simplifyScale(&pos[0].x, pos.size(), sizeof(V3)); for (float& v : w) v /= scale;
    std::vector<uint32_t> out(small.size()); out.resize(meshopt_simplifyWithAttributes(out.data(), small.data(), small.size(), &pos[0].x, pos.size(), sizeof(V3), at.data(), 24, w, 6, nullptr, size_t(small.size() * keep / 3) * 3, error / scale, meshopt_SimplifyLockBorder | meshopt_SimplifyPrune, nullptr));
    idx.resize(out.size()); for (size_t i = 0; i < out.size(); i++) idx[i] = global[out[i]];
  }
  std::vector<uint32_t> cache(idx.size()); meshopt_optimizeVertexCache(cache.data(), idx.data(), idx.size(), m.p.size());
  std::vector<uint32_t> remap(m.p.size()); size_t n = meshopt_optimizeVertexFetchRemap(remap.data(), cache.data(), cache.size(), m.p.size());
  V3 lo{1e9f, 1e9f, 1e9f}, hi = lo * -1.f; for (uint32_t i : cache) Bvh::grow(lo, hi, m.p[i], m.p[i]); V3 size = hi - lo; float span = std::max({size.x, size.y, size.z, 1e-6f});
  std::vector<Packed> v(n);
  for (size_t i = 0; i < m.p.size(); i++) if (remap[i] != ~0u) {
    Packed& q = v[remap[i]]; V3 p = (m.p[i] - lo) * (65535 / span); q.p[0] = uint16_t(p.x + .5f); q.p[1] = uint16_t(p.y + .5f); q.p[2] = uint16_t(p.z + .5f); q.mat = m.mat[i]; q.tint = byte(m.tint[i]); fold(m.n[i], q.n); fold(lit.from[i], q.from);
    V3 g = lit.glow[i] * (1 / glowMax); q.glow[0] = byte(std::sqrt(g.x)); q.glow[1] = byte(std::sqrt(g.y)); q.glow[2] = byte(std::sqrt(g.z)); q.sun = byte(lit.sun[i]); q.open = byte(lit.open[i]); q.inner = byte(m.inner[i]); q.sketch = byte(m.sketch[i]); q.pad = 0;
  }
  for (uint32_t& i : cache) i = remap[i];
  std::vector<unsigned char> ib(meshopt_encodeIndexBufferBound(cache.size(), n)); ib.resize(meshopt_encodeIndexBuffer(ib.data(), ib.size(), cache.data(), cache.size())); verts += n; tris += cache.size() / 3;
  return std::string("{\"name\":\"") + name + "\",\"vertices\":" + std::to_string(n) + ",\"indices\":" + std::to_string(cache.size()) + ",\"v\":" + f.put(squeeze(v)) + ",\"i\":" + f.put(ib) + ",\"at\":" + vec(lo) + ",\"span\":" + number(span) + ",\"size\":" + vec(size) + "}";
}

/// Removes points from flat areas before the slow light step.
static void thin(Mesh& m, float keep, float error) {
  std::vector<float> at(m.p.size() * 3); for (size_t i = 0; i < m.p.size(); i++) { at[i * 3] = m.n[i].x; at[i * 3 + 1] = m.n[i].y; at[i * 3 + 2] = m.n[i].z; }
  float scale = meshopt_simplifyScale(&m.p[0].x, m.p.size(), sizeof(V3)), w[3] = {.0012f / scale, .0012f / scale, .0012f / scale}; std::vector<uint32_t> t(m.tri.size());
  t.resize(meshopt_simplifyWithAttributes(t.data(), m.tri.data(), m.tri.size(), &m.p[0].x, m.p.size(), sizeof(V3), at.data(), 12, w, 3, nullptr, size_t(m.tri.size() * keep / 3) * 3, error / scale, meshopt_SimplifyLockBorder, nullptr));
  std::vector<int> to(m.p.size(), -1); Mesh out; for (uint32_t& i : t) { if (to[i] < 0) to[i] = int(out.vertex(m.p[i], m.n[i], m.mat[i], m.tint[i], m.inner[i], m.sketch[i])); i = uint32_t(to[i]); } out.tri = t; m = out;
}

int main(int argc, char** argv) {
  if (argc < 2) { fprintf(stderr, "usage: mound <output folder> [--quick]\n"); return 1; }
  std::string out = argv[1]; bool quick = argc > 2 && !strcmp(argv[2], "--quick"); const float h = quick ? 0.013f : 0.0100f, hi = quick ? 0.0060f : 0.0044f; seconds();
  soil::make((out + "/soil-colour.ppm").c_str(), (out + "/soil-relief.ppm").c_str(), 1024); say("soil texture");
  Inside in;

  // 1. The mound, shaped and then rained on.
  Grid g({-1.66f, -0.16f, -1.66f}, {1.66f, 2.16f, 1.66f}, h), flow = g; std::fill(flow.d.begin(), flow.d.end(), 0.f);
  parallel(g.nz, [&](size_t a, size_t b) { for (size_t z = a; z < b; z++) for (int y = 0; y < g.ny; y++) for (int x = 0; x < g.nx; x++) g.d[g.at(x, y, int(z))] = freshMound(g.point(x, y, int(z))); }, 2);
  { const Grid c = g; const size_t Z = size_t(g.nx) * g.ny; parallel(g.nz - 2, [&](size_t a, size_t b) { for (size_t z = a + 1; z < b + 1; z++) for (int y = 1; y < g.ny - 1; y++) for (int x = 1; x < g.nx - 1; x++) { size_t i = g.at(x, y, int(z)); if (std::fabs(c.d[i]) > 0.12f) continue; V3 s{c.d[i + 1] - c.d[i - 1], c.d[i + g.nx] - c.d[i - g.nx], c.d[i + Z] - c.d[i - Z]}; g.d[i] = c.d[i] / clampf(length(s) / (2 * h), 0.4f, 2.5f); } }, 2); }
  erode(g, flow, int(140000 * (0.012f / h) * (0.012f / h)), 5); say("rain");
  parallel(g.nz, [&](size_t a, size_t b) { for (size_t z = a; z < b; z++) for (int y = 0; y < g.ny; y++) for (int x = 0; x < g.nx; x++) { float& d = g.d[g.at(x, y, int(z))]; if (std::fabs(d) > 0.06f) continue; V3 p = g.point(x, y, int(z)); float c1, c2, up = smooth(0.02f, 0.14f, p.y - groundHeight(p.x, p.z)); cells(p * 17.f, c1, c2); d += up * (0.011f * (c1 - 0.5f) + 0.009f * fbm(p * 26.f, 2)) + 0.0035f * noise(p * 33.f) * (1 - smooth(1.2f, 1.5f, std::hypot(p.x, p.z))); } }, 2);
  const Grid mound = g; auto solid = [&](V3 p) { return p.x * p.x + p.z * p.z < 1.55f * 1.55f && p.y < 2.1f ? mound.sample(p) : p.y - groundHeight(p.x, p.z); };
  auto floorAt = [&](float x, float z) { if (x * x + z * z > 1.5f * 1.5f) return groundHeight(x, z); float y = 0.75f; while (y > -0.12f && mound.sample({x, y, z}) > 0) y -= 0.004f; return y; };

  // 2. The entrance is where the route meets the outside.
  float u = 0; while (u < 3 && mound.sample(in.at(u)) > 0) u += 0.01f; const V3 mouth = in.at(u); const float zone = 0.30f; printf("          mouth at %.3f %.3f %.3f\n", mouth.x, mouth.y, mouth.z);
  parallel(g.nz, [&](size_t a, size_t b) { for (size_t z = a; z < b; z++) for (int y = 0; y < g.ny; y++) for (int x = 0; x < g.nx; x++) { V3 p = g.point(x, y, int(z)); if (length(p - mouth) < zone + 0.05f) { float& d = g.d[g.at(x, y, int(z))]; d = smax(d, -in.wall(p), 0.006f); } } }, 2);
  Mesh all = surface(g, [&](V3 p) { return p.x * p.x + p.z * p.z < 1.58f * 1.58f && length(p - mouth) > zone; });
  parallel(all.p.size(), [&](size_t a, size_t b) { for (size_t i = a; i < b; i++) { V3 p = all.p[i]; all.n[i] = unit(g.slope(p, h * 0.8f)); all.tint[i] = clampf(0.30f + 0.9f * std::tanh(flow.sample(p) * 0.55f) + 0.25f * fbm(p * 6.f, 2), 0, 1); all.tint[i] = mix(all.tint[i], groundTint(p.x, p.z), smooth(0.95f, 1.45f, std::hypot(p.x, p.z))); all.inner[i] = 0.10f * smooth(0.25f, 0.0f, p.y); } });
  size_t outerTriangles = all.tri.size(); say("outside", all.p.size());

  // 3. The inside, sampled finely but only near its walls.
  Grid gi({-1.24f, -0.92f, -1.46f}, {0.98f, 1.02f, 1.02f}, hi); const int B = 12;
  { std::vector<std::array<int, 3>> blocks; for (int z = 0; z < gi.nz; z += B) for (int y = 0; y < gi.ny; y += B) for (int x = 0; x < gi.nx; x += B) blocks.push_back({x, y, z});
    parallel(blocks.size(), [&](size_t a, size_t b) { for (size_t k = a; k < b; k++) {
      auto [bx, by, bz] = blocks[k]; V3 c = gi.point(bx, by, bz) + V3{1, 1, 1} * (B * hi / 2); float R = B * hi * 0.87f; bool rim = length(c - mouth) < zone + R + 0.02f; float d = in.hollow(c); int skip = d > R + 0.05f && !rim ? -1 : d < -(R + 0.05f) && !rim ? 1 : 0;
      Inside part = skip ? Inside(0) : in.near(c, R);
      for (int z = bz; z < std::min(bz + B, gi.nz); z++) for (int y = by; y < std::min(by + B, gi.ny); y++) for (int x = bx; x < std::min(bx + B, gi.nx); x++) { V3 p = gi.point(x, y, z); float& v = gi.d[gi.at(x, y, z)]; if (skip) { v = float(skip); continue; } v = -part.wall(p); if (rim) v = smax(mound.sample(p), v, 0.004f); }
    } }, 8); }
  Mesh inner = surface(gi, [&](V3 p) { return length(p - mouth) < zone + 0.012f || p.y < 0.30f || mound.sample(p) < -0.010f; });
  parallel(inner.p.size(), [&](size_t a, size_t b) { for (size_t i = a; i < b; i++) { V3 p = inner.p[i]; float deep = -mound.sample(p); inner.n[i] = unit(gi.slope(p, hi)); inner.inner[i] = p.y < 0.1f ? 1 : smooth(0.006f, 0.05f, deep); inner.tint[i] = clampf(mix(0.30f + 0.9f * std::tanh(flow.sample(p) * 0.55f), 0.5f, inner.inner[i]) + 0.35f * fbm(p * 9.f, 2), 0, 1); inner.sketch[i] = p.y < -0.25f ? smooth(14.35f, 15.0f, alongRoute(p) + 0.10f * noise(p * 14.f)) : 0; } });
  thin(inner, 0.45f, 0.0007f); size_t innerStart = all.tri.size(); all.append(inner); say("inside", inner.p.size());

  // 4. Things placed in the scene. Each remembers whether it belongs outside.
  std::vector<std::pair<size_t, bool>> extra; auto place = [&](const Mesh& m, bool outside) { size_t a = all.tri.size(); all.append(m); extra.push_back({a, outside}); };
  Random rnd(9);
  for (int k = 0; k < 46; k++) { float x = mouth.x + rnd.range(-.34f, .30f) + rnd.range(-.1f, .1f), z = rnd.range(0.80f, 1.42f), s = 0.010f + 0.034f * std::pow(rnd.unit(), 2.6f); place(ball({x, floorAt(x, z) + s * 0.35f, z}, V3{1, rnd.range(.55f, .85f), rnd.range(.7f, 1.1f)} * s, s > 0.022f ? 10 : 6, Soil, 0.5f, 1.4f, rnd.unit(), rnd.range(.35f, .85f)), true); }
  for (int k = 0; k < 230; k++) { float a = rnd.unit() * 6.2832f, r = 0.9f + 2.6f * rnd.unit(), x = std::cos(a) * r, z = std::sin(a) * r, s = 0.004f + 0.016f * std::pow(rnd.unit(), 3.f); if (solid({x, groundHeight(x, z) + 0.02f, z}) < 0.004f) continue; place(ball({x, floorAt(x, z) + s * 0.25f, z}, V3{1, .62f, rnd.range(.6f, 1.f)} * s, 5, k % 3 ? Soil : Stone, 0.35f, 1.3f, rnd.unit(), 0.1f), true); }
  // The logger, its battery and the cables to four sensors.
  V3 logger{-0.66f, 0, 1.22f}; logger.y = floorAt(logger.x, logger.z) + 0.031f; place(box(logger, {0.078f, 0.032f, 0.055f}, 0.35f, 0.008f, Plastic), true); place(box(logger + V3{-0.165f, -0.018f, 0.055f}, {0.040f, 0.013f, 0.068f}, 0.8f, 0.007f, Card), true);
  auto relax = [&](std::vector<V3>& path, const std::function<float(V3)>& air, const std::function<V3(V3)>& out, float gap, int rounds) {  // pull a cable straight without letting it sink into the earth
    for (int r = 0; r < rounds; r++) { std::vector<V3> q = path; for (size_t k = 1; k + 1 < path.size(); k++) q[k] = (path[k - 1] + path[k] * 2.f + path[k + 1]) * 0.25f; for (size_t k = 1; k + 1 < path.size(); k++) { float d = air(q[k]); path[k] = d < gap ? q[k] + unit(out(q[k])) * (gap - d) : q[k]; } }
  };
  auto cable = [&](V3 p, int slot, bool fromWall) {
    std::vector<V3> path; V3 n = unit(mound.slope(p, 0.01f)); if (fromWall) path.push_back(p - n * 0.02f); for (int k = 0; k < 400 && mound.inside(p); k++) { n = unit(mound.slope(p, 0.012f)); if (fromWall || k > 3) p = p + n * (0.0035f - mound.sample(p)); path.push_back(p); V3 d{(logger.x - p.x) * 0.25f, -1, (logger.z - p.z) * 0.25f}; V3 gap = p - mouth; if (fromWall && length(gap) < 0.27f && p.y > mouth.y - 0.12f) d.x += (gap.x > 0 ? 2.2f : -2.2f); d = d - n * dot(d, n); if (n.y > 0.80f && p.y < 0.30f) break; p += unit(d) * 0.014f; }
    V3 a = path.back(), e = logger + V3{0.076f, -0.006f, -0.034f + slot * 0.022f}; Random r(slot + 60); float w = r.range(-.10f, .10f); for (int k = 1; k <= 60; k++) { float t = k / 60.f; V3 q = mix(a, e, t); q.x += w * std::sin(t * 6.28f) * (1 - t); q.z += 0.10f * std::sin(t * 3.14f); float y = floorAt(q.x, q.z) + 0.003f; q.y = k > 54 ? mix(y, e.y, (k - 54) / 6.f) : y; path.push_back(q); }
    relax(path, [&](V3 q) { return solid(q); }, [&](V3 q) { return mound.slope(q, 0.012f); }, 0.0030f, 26); place(wire(path, 0.0019f, BlackWire, 6), true);
  };
  auto wallAt = [&](float x, float y) { V3 p{x, y, 1.6f}; while (p.z > -1 && mound.sample(p) > 0) p.z -= 0.004f; return p; };
  float spots[3][2] = {{-0.40f, 0.92f}, {0.40f, 0.86f}, {-0.02f, 1.34f}}; for (int k = 0; k < 3; k++) { V3 p = wallAt(spots[k][0], spots[k][1]); place(ball(p - unit(mound.slope(p, 0.02f)) * 0.012f, {0.030f, 0.026f, 0.018f}, 12, Soil, 0.30f, 1.8f, 0.4f, 0.7f), true); cable(p + V3{0, -0.02f, 0.004f}, k, true); }
  V3 lead = mouth;
  // First chamber: a piezo disc glued to the wall, with its two wires.
  { V3 c = chambers[0].centre, d = unit(V3{-0.72f, -0.06f, -0.52f}), p = c; while (gi.sample(p) > 0.001f) p += d * 0.001f; V3 n = unit(gi.slope(p, 0.012f) + d * -0.6f); p += n * 0.003f;
    V3 t0, b0; frame(n, t0, b0); for (int k = 0; k < 26; k++) { float g = k * 0.2417f, r = 0.0178f + 0.0030f * hash01(k, 2, 2); place(ball(p + (t0 * std::cos(g) + b0 * std::sin(g)) * r - n * 0.002f, V3{1, 1, 1} * (0.0028f + 0.0026f * hash01(k, 1, 4)), 6, Soil, 0.5f, 1.5f, 0.8f, 0.8f), false); } p += n * 0.002f; place(plate(p, n, 0.0175f, 0.0012f, Brass), false); place(plate(p + n * 0.0012f, n, 0.0122f, 0.0008f, Ceramic), false);
    V3 t, b; frame(n, t, b); int k = 0; for (uint8_t mat : {RedWire, BlackWire}) { V3 q = p + n * 0.0025f + t * (k ? 0.0145f : 0.004f) + b * (k ? 0.003f : -0.004f); place(ball(q, {0.0022f, 0.0022f, 0.0016f}, 5, Plastic), false); std::vector<V3> path{q, q + n * 0.012f + V3{0, 0.004f, 0}}; V3 a = path.back(); for (int s = 0; s <= 60; s++) { float v = mix(3.7f, 1.0f, s / 60.f); V3 r = in.at(v), side = unit(V3{-0.22f + 0.03f * k, -0.97f, 0.05f}), w = r; while (gi.sample(w) > 0.004f && length(w - r) < 0.3f) w += side * 0.002f; w.y += 0.004f * std::sin(s * 0.9f + k * 1.7f); float blend = smooth(0, 14, float(s)); path.push_back(mix(mix(a, w, blend), w, blend)); } relax(path, [&](V3 q) { return gi.sample(q); }, [&](V3 q) { return gi.slope(q, 0.006f); }, 0.0016f, 14); path[0] = q; place(wire(path, 0.0010f, mat, 6), false); lead = path.back(); k++; } }
  cable(lead, 3, false);
  // Fourth chamber: two fungus combs with the same number of nodules, three of them in different places.
  { V3 c = chambers[3].centre, f = unit(V3{0.55f, 0, 0.80f}), s{-f.z, 0, f.x}; Random nod(4); std::vector<V3> dirs; for (int k = 0; k < 14; k++) dirs.push_back(unit(V3{nod.range(-1, 1), nod.range(0.05f, 1), nod.range(-1, 1)}));
    for (int side = 0; side < 2; side++) { V3 p = c + f * 0.050f + s * (side ? 0.105f : -0.105f), size{0.082f, 0.066f, 0.076f}; float y = p.y; V3 q = p; while (gi.sample(q) > 0.002f && q.y > c.y - 0.3f) q.y -= 0.002f; p.y = q.y + size.y * 0.62f; (void)y; Mesh garden = comb(p, size, 3.f + 0.01f * side); thin(garden, 0.32f, 0.0009f); place(garden, false);
      for (int k = 0; k < 14; k++) { V3 d = side && k % 5 == 1 ? unit(V3{-dirs[k].z, dirs[k].y + 0.2f, dirs[k].x}) : dirs[k]; float r = 0.0030f + 0.0014f * hash01(k, 3, 7); place(ball(p + d * size * 0.97f, V3{1, 1, 1} * r, 6, Nodule, 0.12f, 1.f, 0.5f, 1), false); } } }
  say("objects", all.p.size());

  // 5. Ground further out, and grass.
  size_t farStart = all.tri.size(); { Mesh m; const int S = 168, R = 46; for (int j = 0; j <= R; j++) for (int i = 0; i <= S; i++) { float r = 1.545f * std::pow(32.f / 1.545f, float(j) / R), a = 6.28318f * (i % S) / S, x = std::cos(a) * r, z = std::sin(a) * r, y = groundHeight(x, z) - (j ? 0 : 0.004f), e = 0.02f * r; V3 n = unit(V3{groundHeight(x - e, z) - groundHeight(x + e, z), 2 * e, groundHeight(x, z - e) - groundHeight(x, z + e)}); m.vertex({x, y, z}, n, Soil, groundTint(x, z), 0.1f); } int w = S + 1; for (int j = 0; j < R; j++) for (int i = 0; i < S; i++) { uint32_t a = j * w + i; for (uint32_t t : {a, a + 1, a + w, a + 1, a + w + 1, a + w}) m.tri.push_back(t); } all.append(m); }
  size_t farEnd = all.tri.size(); std::vector<Blade> grass = meadow(solid, floorAt, quick ? 900 : 1700); say("grass blades", grass.size());

  // 6. Light. Grass casts shadows and is lit through one extra point for each blade.
  Mesh lightMesh = all; std::vector<V3> pts = all.p; std::vector<uint32_t> tris = all.tri; size_t firstBlade = lightMesh.p.size();
  for (auto& b : grass) { std::vector<V3> mid; bladePoints(b, mid); V3 side = unit(V3{std::cos(b.yaw), 0, -std::sin(b.yaw)}) * (b.width * 1.3f); lightMesh.vertex(mid[3] + V3{0, 0.004f, 0}, {0, 1, 0}, Soil); if (length({b.p.x, 0, b.p.z}) > 4) continue; uint32_t base = uint32_t(pts.size()); for (int s = 0; s <= 4; s++) { float k = 1 - 0.8f * s / 4.f; pts.push_back(mid[s] - side * k); pts.push_back(mid[s] + side * k); } for (uint32_t s = 0; s < 4; s++) for (uint32_t t : {0u, 1u, 2u, 1u, 3u, 2u}) tris.push_back(base + s * 2 + t); }
  // Rays that land on grass read the light of a plain grass-coloured point.
  uint32_t straw = lightMesh.vertex({0, 0.3f, 2.5f}, {0, 1, 0}, Soil); lightMesh.tri = all.tri; lightMesh.tri.resize(tris.size(), straw);
  Bvh tree(pts, tris); say("ray tree", tris.size() / 3);
  Mesh forRays = lightMesh; Lit lit = bake(forRays, tree, in.lights, quick ? 48 : 176, quick ? 2 : 4); say("light");
  for (size_t i = 0; i < grass.size(); i++) { grass[i].sun = lit.sun[firstBlade + i]; V3 e = lit.glow[firstBlade + i]; grass[i].glow = (e.x + e.y + e.z) / 3; }

  // 7. Paths for termites, found by walking over the walls.
  struct Step { uint16_t p[3]; int8_t n[2]; }; const V3 lo{-1.3f, -1.f, -1.5f}; const float span = 2.6f; const int pathSteps = 96; std::vector<Step> paths; std::vector<float> where;
  auto store = [&](V3 p, V3 n) { Step s; V3 q = (p - lo) * (65535 / span); s.p[0] = uint16_t(clampf(q.x, 0, 65535)); s.p[1] = uint16_t(clampf(q.y, 0, 65535)); s.p[2] = uint16_t(clampf(q.z, 0, 65535)); fold(n, s.n); paths.push_back(s); };
  auto settle = [&](V3 p) { for (int k = 0; k < 4; k++) p = p - unit(gi.slope(p, hi)) * gi.sample(p); return p; };
  Random walk(33); const float busy[][2] = {{0.95f, 2.2f}, {1.6f, 3.4f}, {2.6f, 4.6f}, {3.2f, 5.2f}, {5.f, 6.6f}, {8.2f, 9.8f}, {8.8f, 10.8f}, {9.2f, 11.f}, {11.4f, 12.9f}, {12.2f, 13.9f}, {12.6f, 14.2f}};
  for (auto& b : busy) for (int lane = 0; lane < 3; lane++) { float off = (lane - 1) * 0.55f + walk.range(-.2f, .2f); for (int k = 0; k < pathSteps; k++) { float v = mix(b[0], b[1], k / (pathSteps - 1.f)); V3 c = in.at(v), a = unit(in.at(v + 0.05f) - in.at(v - 0.05f)), side = unit(cross(a, {0, 1, 0})), d = unit(V3{0, -1, 0} + side * (off + 0.22f * std::sin(v * 9 + lane))), p = c; while (gi.sample(p) > 0.001f && length(p - c) < 0.32f) p += d * 0.0015f; p = settle(p); store(p, unit(gi.slope(p, hi * 1.6f))); } where.push_back((b[0] + b[1]) / 2); }
  size_t lanes = where.size();
  for (int t = 0; t < 40; t++) { static const float homes[5] = {3.8f, 7.f, 10.f, 13.f, 2.f}; float v = homes[t % 5] + walk.range(-.45f, .45f); V3 c = in.at(v), d = unit(V3{walk.range(-1, 1), walk.range(-.7f, .6f), walk.range(-1, 1)}), p = c; while (gi.sample(p) > 0.001f && length(p - c) < 0.32f) p += d * 0.0015f; p = settle(p); if (p.y < waterLevel + 0.012f && p.z < -0.3f && p.x > -0.1f) p.y = waterLevel + 0.05f; V3 go = unit(V3{walk.range(-1, 1), walk.range(-1, 1), walk.range(-1, 1)}); for (int k = 0; k < pathSteps; k++) { V3 n = unit(gi.slope(p, hi * 1.6f)); store(p, n); go = unit(go + V3{walk.range(-.28f, .28f), walk.range(-.28f, .28f), walk.range(-.28f, .28f)}); go = unit(go - n * dot(go, n)); V3 q = settle(p + go * 0.0032f); if (q.y < waterLevel + 0.006f && q.x > -0.05f && q.z < -0.35f) go.y = std::fabs(go.y) + 0.5f; else p = q; } where.push_back(v); }
  say("termite paths", where.size());

  // 8. Files, at two levels of detail. Each comes in two halves: what is seen from outside, and what the browser fetches while the visitor is looking at that.
  auto keys = cameraKeys(in, mouth); float tight = 9; for (size_t k = 3; k + 1 < keys.size(); k++) for (int s = 0; s < 20; s++) { V3 p = spline(keys, k + s / 20.f, [](const Key& q) { return q.eye; }); tight = std::min(tight, gi.sample(p)); if (gi.sample(p) < 0.012f) printf("          camera is close to a wall after key %zu: %.3f m\n", k, gi.sample(p)); } printf("          camera clearance %.3f m\n", tight);
  const float cuts[] = {0, 2.35f, 4.75f, 8.05f, 11.0f, 14.3f, 99}; // Small things get parts of their own, because they fall to pieces if simplified as much as the walls.
  std::vector<uint32_t> group[11]; std::vector<bool> outside(all.tri.size() / 3, false);
  for (size_t t = 0; t < outerTriangles; t += 3) outside[t / 3] = true; for (size_t e = 0; e < extra.size(); e++) if (extra[e].second) for (size_t t = extra[e].first; t < (e + 1 < extra.size() ? extra[e + 1].first : farStart); t += 3) outside[t / 3] = true; (void)innerStart;
  for (size_t t = 0; t < all.tri.size(); t += 3) { int k; if (t >= farStart && t < farEnd) k = 7; else if (outside[t / 3]) k = 6; else { float v = alongRoute((all.p[all.tri[t]] + all.p[all.tri[t + 1]] + all.p[all.tri[t + 2]]) * (1 / 3.f)); k = 0; while (v >= cuts[k + 1]) k++; } uint8_t kind = all.mat[all.tri[t]]; if (kind == Comb || kind == Nodule) k = 9; else if (kind >= Brass && kind != Stone) k = k == 6 ? 10 : 8; for (int e = 0; e < 3; e++) group[k].push_back(all.tri[t + e]); }
  Mesh ant = worker(); struct Leg { int16_t p[3]; int8_t n[2]; uint8_t part, move; uint16_t pad; }; std::vector<Leg> antV(ant.p.size()); for (size_t i = 0; i < antV.size(); i++) { V3 p = ant.p[i] * (32767 / 0.005f); antV[i] = {{int16_t(p.x), int16_t(p.y), int16_t(p.z)}, {0, 0}, byte(ant.inner[i]), byte(ant.tint[i]), 0}; fold(ant.n[i], antV[i].n); }
  std::vector<unsigned char> antI(meshopt_encodeIndexBufferBound(ant.tri.size(), ant.p.size())); antI.resize(meshopt_encodeIndexBuffer(antI.data(), antI.size(), ant.tri.data(), ant.tri.size()));
  struct Turf { uint16_t p[3]; uint8_t height, width; uint8_t yaw, bend, tone, sun; uint8_t glow, pad[3]; }; std::vector<Turf> turf; for (auto& b : grass) { V3 q{(b.p.x + 16) / 32 * 65535, (b.p.y + 1) / 2 * 65535, (b.p.z + 16) / 32 * 65535}; turf.push_back({{uint16_t(q.x), uint16_t(q.y), uint16_t(q.z)}, byte(b.height / 0.7f), byte(b.width / 0.02f), byte(b.yaw / 6.28318f - std::floor(b.yaw / 6.28318f)), byte(b.bend / 1.8f), byte(b.tone), byte(b.sun), byte(std::sqrt(b.glow / glowMax)), {0, 0, 0}}); }
  for (int level = 0; level < 2; level++) {
    File f, g; std::string first, later; size_t verts = 0, tri = 0; const char* names[11] = {"in0", "in1", "in2", "in3", "in4", "in5", "outside", "far", "in-sensor", "in-combs", "outside-logger"};
    const float keepLarge[11] = {.39f, .39f, .39f, .39f, .39f, .39f, .39f, 1, 1, .75f, 1}, keepSmall[11] = {.09f, .09f, .09f, .09f, .09f, .09f, .075f, .35f, .60f, .30f, .45f};
    for (int k = 0; k < 11; k++) { bool deep = (k >= 2 && k <= 5) || k == 9; std::string& list = deep ? later : first; list += (list.empty() ? "" : ",") + part(deep ? g : f, all, lit, group[k], names[k], (level ? keepSmall : keepLarge)[k], k == 9 ? 0.0022f : k == 7 ? 0.03f : k > 7 ? 0.0005f : level ? 0.0060f : 0.0018f, verts, tri); }
    std::vector<Turf> some; for (size_t i = 0; i < turf.size(); i++) if (level == 0 || i % 3 == 0) some.push_back(turf[i]);
    std::string cam; for (auto& k : keys) cam += (cam.empty() ? "" : ",") + ("[" + vec(k.eye) + "," + vec(k.look) + "," + number(k.fov) + "," + number(k.light) + (k.stop ? std::string(",\"") + k.stop + "\"" : "") + "]");
    std::string lamps; for (auto& l : in.lights) lamps += (lamps.empty() ? "" : ",") + ("[" + vec(l.p) + "," + vec(l.colour) + "]"); std::string home; for (float v : where) home += (home.empty() ? "" : ",") + number(v);
    f.head = "\"glowMax\":" + number(glowMax) + ",\"chunks\":[" + first + "],\"camera\":[" + cam + "],\"lamps\":[" + lamps + "],\"mouth\":" + vec(mouth) + ",\"water\":" + vec({chambers[1].centre.x, waterLevel, chambers[1].centre.z}) + ",\"pen\":" + vec(chambers[4].centre) + ",\"sun\":" + vec(sunDirection) + ",\"sunColour\":" + vec(sunColour) +
      ",\"grass\":{\"count\":" + std::to_string(some.size()) + ",\"v\":" + f.put(squeeze(some)) + "}";
    g.head = "\"chunks\":[" + later + "],\"termite\":{\"vertices\":" + std::to_string(antV.size()) + ",\"indices\":" + std::to_string(ant.tri.size()) + ",\"v\":" + g.put(squeeze(antV)) + ",\"i\":" + g.put(antI) + "},\"paths\":{\"steps\":" + std::to_string(pathSteps) + ",\"count\":" + std::to_string(where.size()) + ",\"lanes\":" + std::to_string(lanes) + ",\"at\":" + vec(lo) + ",\"span\":" + number(span) + ",\"home\":[" + home + "],\"v\":" + g.put(squeeze(paths)) + "}";
    std::string path = out + (level ? "/mound-small" : "/mound-large"); f.save(path + ".raw"); g.save(path + "-inside.raw"); printf("          %s: %zu vertices, %zu triangles, %zu kB outside and %zu kB inside\n", path.c_str(), verts, tri, (f.body.size() + f.head.size()) / 1024, (g.body.size() + g.head.size()) / 1024);
  }
  say("done");
}
