// A block of space sampled as signed distance, rain erosion on it, and the surface pulled out of it.
#pragma once
#include "math.hpp"
#include <array>

struct Grid {
  int nx, ny, nz; float h; V3 o; std::vector<float> d;
  Grid(V3 lo, V3 hi, float step) : nx(int((hi.x - lo.x) / step) + 2), ny(int((hi.y - lo.y) / step) + 2), nz(int((hi.z - lo.z) / step) + 2), h(step), o(lo), d(size_t(nx) * ny * nz, 1.f) {}
  size_t at(int x, int y, int z) const { return (size_t(z) * ny + y) * nx + x; }
  V3 point(int x, int y, int z) const { return {o.x + x * h, o.y + y * h, o.z + z * h}; }
  bool inside(V3 p, float margin = 2) const { V3 q = (p - o) * (1 / h); return q.x > margin && q.y > margin && q.z > margin && q.x < nx - 1 - margin && q.y < ny - 1 - margin && q.z < nz - 1 - margin; }
  float sample(V3 p) const {
    V3 q = (p - o) * (1 / h); int x = int(clampf(q.x, 0, nx - 2)), y = int(clampf(q.y, 0, ny - 2)), z = int(clampf(q.z, 0, nz - 2));
    float u = clampf(q.x - x, 0, 1), v = clampf(q.y - y, 0, 1), w = clampf(q.z - z, 0, 1); size_t i = at(x, y, z), Y = nx, Z = size_t(nx) * ny;
    return mix(mix(mix(d[i], d[i + 1], u), mix(d[i + Y], d[i + Y + 1], u), v), mix(mix(d[i + Z], d[i + Z + 1], u), mix(d[i + Z + Y], d[i + Z + Y + 1], u), v), w);
  }
  V3 slope(V3 p, float e) const { return {sample({p.x + e, p.y, p.z}) - sample({p.x - e, p.y, p.z}), sample({p.x, p.y + e, p.z}) - sample({p.x, p.y - e, p.z}), sample({p.x, p.y, p.z + e}) - sample({p.x, p.y, p.z - e})}; }
  void add(V3 p, float amount, float radius) {
    V3 q = (p - o) * (1 / h); int r = int(std::ceil(radius)), cx = int(q.x + .5f), cy = int(q.y + .5f), cz = int(q.z + .5f);
    for (int z = cz - r; z <= cz + r; z++) for (int y = cy - r; y <= cy + r; y++) for (int x = cx - r; x <= cx + r; x++) {
      if (x < 1 || y < 1 || z < 1 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) continue;
      float k = 1 - (float(x - q.x) * (x - q.x) + (y - q.y) * (y - q.y) + (z - q.z) * (z - q.z)) / (radius * radius);
      if (k > 0) d[at(x, y, z)] += amount * k * k;
    }
  }
};

/// Drops of rain run down the surface, carry soil from steep places and leave it on gentle ones.
/// `flow` records where water has run.
inline void erode(Grid& g, Grid& flow, int drops, uint32_t seed) {
  Random rnd(seed); const std::vector<float> start = g.d;
  for (int n = 0; n < drops; n++) {
    float a = rnd.unit() * 6.2832f, r = std::sqrt(rnd.unit()) * 1.05f; V3 p{std::cos(a) * r, g.o.y + g.ny * g.h - 4 * g.h, std::sin(a) * r};
    while (p.y > g.o.y + 3 * g.h) { float v = g.sample(p); if (v < g.h * 0.4f) break; p.y -= clampf(v * 0.7f, g.h * 0.5f, 0.12f); }
    if (p.y < 0.25f && rnd.unit() < 0.7f) continue;
    V3 v{}; float soil = 0, water = 1, hard = 0.6f + 0.8f * (0.5f + noise(p * 5.f));
    for (int step = 0; step < 260 && g.inside(p, 5); step++) {
      V3 nrm = unit(g.slope(p, g.h * 1.5f)), pull{0, -1, 0}; pull = pull - nrm * dot(pull, nrm); float steep = length(pull);
      v = v * 0.80f + pull * 0.30f; float speed = length(v); if (speed < 0.035f) break;
      p += unit(v) * (g.h * 0.9f); p = p - nrm * clampf(g.sample(p), -g.h, g.h);
      float room = speed * steep * water * 2.3f, change = room - soil;
      if (change > 0) { float take = std::min(change, 0.16f) * 0.0009f * hard; g.add(p, take, 2.4f); soil += take * 140; }
      else { float drop = std::min(-change, soil) * 0.08f; g.add(p, -drop * 0.012f, 2.7f); soil -= drop; }
      flow.add(p, 0.012f, 1.8f); water *= 0.993f;
    }
  }
  // Rain can only cut or build so far, or thin ridges would dissolve into strings.
  for (size_t i = 0; i < g.d.size(); i++) g.d[i] = start[i] + 0.022f * std::tanh((g.d[i] - start[i]) / 0.022f);
}

struct Mesh {
  std::vector<V3> p, n; std::vector<uint32_t> tri; std::vector<uint8_t> mat; std::vector<float> tint, inner, sketch;
  uint32_t vertex(V3 a, V3 b, uint8_t m, float t = 0.5f, float i = 0, float s = 0) { p.push_back(a); n.push_back(b); mat.push_back(m); tint.push_back(t); inner.push_back(i); sketch.push_back(s); return uint32_t(p.size() - 1); }
  void append(const Mesh& m) { uint32_t base = uint32_t(p.size()); p.insert(p.end(), m.p.begin(), m.p.end()); n.insert(n.end(), m.n.begin(), m.n.end()); mat.insert(mat.end(), m.mat.begin(), m.mat.end()); tint.insert(tint.end(), m.tint.begin(), m.tint.end()); inner.insert(inner.end(), m.inner.begin(), m.inner.end()); sketch.insert(sketch.end(), m.sketch.begin(), m.sketch.end()); for (uint32_t t : m.tri) tri.push_back(t + base); }
};

/// Surface nets: one vertex in each cell the surface crosses, and a quad for each crossed edge.
inline Mesh surface(const Grid& g, const std::function<bool(V3)>& keep) {
  Mesh m; std::vector<int> index(size_t(g.nx) * g.ny * 2, -1); size_t slab = size_t(g.nx) * g.ny, Y = g.nx, Z = slab;
  for (int z = 0; z < g.nz - 1; z++) {
    int cur = z & 1, old = cur ^ 1; std::fill(index.begin() + cur * slab, index.begin() + (cur + 1) * slab, -1);
    for (int y = 0; y < g.ny - 1; y++) for (int x = 0; x < g.nx - 1; x++) {
      size_t i = g.at(x, y, z); float c[8] = {g.d[i], g.d[i + 1], g.d[i + Y], g.d[i + Y + 1], g.d[i + Z], g.d[i + Z + 1], g.d[i + Z + Y], g.d[i + Z + Y + 1]};
      int mask = 0; for (int k = 0; k < 8; k++) mask |= (c[k] < 0) << k; if (mask == 0 || mask == 255) continue;
      V3 sum{}; int hits = 0;
      static const int edge[12][2] = {{0, 1}, {2, 3}, {4, 5}, {6, 7}, {0, 2}, {1, 3}, {4, 6}, {5, 7}, {0, 4}, {1, 5}, {2, 6}, {3, 7}};
      for (auto& e : edge) if (((mask >> e[0]) & 1) != ((mask >> e[1]) & 1)) { float t = c[e[0]] / (c[e[0]] - c[e[1]]); V3 a{float(e[0] & 1), float((e[0] >> 1) & 1), float(e[0] >> 2)}, b{float(e[1] & 1), float((e[1] >> 1) & 1), float(e[1] >> 2)}; sum += mix(a, b, t); hits++; }
      V3 q = g.point(x, y, z) + sum * (g.h / hits); if (!keep(q)) continue;
      index[cur * slab + size_t(y) * g.nx + x] = int(m.vertex(q, {}, 0));
      auto id = [&](int dx, int dy, int dz) { return index[(dz ? old : cur) * slab + size_t(y - dy) * g.nx + (x - dx)]; };
      auto quad = [&](int a, int b, int c2, int d2, bool flip) { if (a < 0 || b < 0 || c2 < 0 || d2 < 0) return; if (flip) std::swap(b, d2); for (int k : {a, b, c2, a, c2, d2}) m.tri.push_back(uint32_t(k)); };
      bool s = mask & 1;
      if (y && z && s != bool(mask & 2)) quad(id(0, 0, 0), id(0, 1, 0), id(0, 1, 1), id(0, 0, 1), !s);
      if (x && z && s != bool(mask & 4)) quad(id(0, 0, 0), id(0, 0, 1), id(1, 0, 1), id(1, 0, 0), !s);
      if (x && y && s != bool(mask & 16)) quad(id(0, 0, 0), id(1, 0, 0), id(1, 1, 0), id(0, 1, 0), !s);
    }
  }
  return m;
}
