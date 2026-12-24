// Things that are not earth: sensors, wires, the logger, fungus combs, stones, grass and termites.
#pragma once
#include "grid.hpp"
#include "light.hpp"
#include "shape.hpp"

inline Mesh ball(V3 c, V3 size, int detail, uint8_t mat, float rough = 0, float scale = 1, float tint = 0.5f, float inner = 0) {
  Mesh m; int rings = detail, segs = detail * 2;
  for (int j = 0; j <= rings; j++) for (int i = 0; i <= segs; i++) {
    float a = 3.14159f * j / rings, b = 6.28318f * (i % segs) / segs; V3 n{std::sin(a) * std::cos(b), std::cos(a), std::sin(a) * std::sin(b)};
    float k = 1 + rough * (fbm((n + c * 37.f) * scale, 3) * 1.6f); m.vertex(c + n * size * k, n, mat, tint, inner);
  }
  int w = segs + 1; for (int j = 0; j < rings; j++) for (int i = 0; i < segs; i++) { uint32_t a = j * w + i; for (uint32_t t : {a, a + 1, a + w, a + 1, a + w + 1, a + w}) m.tri.push_back(t); }
  if (rough > 0) { std::vector<V3> n(m.p.size()); for (size_t t = 0; t < m.tri.size(); t += 3) { V3 x = m.p[m.tri[t]], y = m.p[m.tri[t + 1]], z = m.p[m.tri[t + 2]], f = cross(y - x, z - x); for (int e = 0; e < 3; e++) n[m.tri[t + e]] += f; } for (int j = 0; j <= rings; j++) { V3 s = n[j * w] + n[j * w + segs]; n[j * w] = n[j * w + segs] = s; } for (size_t i = 0; i < n.size(); i++) m.n[i] = unit(length(n[i]) > 1e-12f ? n[i] : m.n[i]); }
  return m;
}

inline Mesh wire(const std::vector<V3>& path, float r, uint8_t mat, int sides = 6) {
  Mesh m; V3 up{0.13f, 0.97f, 0.2f};
  for (size_t i = 0; i < path.size(); i++) {
    V3 d = unit(path[std::min(i + 1, path.size() - 1)] - path[i ? i - 1 : 0]), s = unit(cross(d, up)); up = unit(cross(s, d));
    for (int k = 0; k < sides; k++) { float a = 6.28318f * k / sides; V3 n = s * std::cos(a) + up * std::sin(a); m.vertex(path[i] + n * r, n, mat); }
  }
  for (size_t i = 0; i + 1 < path.size(); i++) for (int k = 0; k < sides; k++) { uint32_t a = i * sides + k, b = i * sides + (k + 1) % sides; for (uint32_t t : {a, b, a + sides, b, b + sides, a + sides}) m.tri.push_back(t); }
  return m;
}

/// A flat round plate with a rolled edge, facing n.
inline Mesh plate(V3 c, V3 n, float r, float thick, uint8_t mat) {
  Mesh m; V3 t, b; frame(n, t, b); const int S = 40; float ring[4][3] = {{0, 1, 0}, {r - thick, 1, 0}, {r, 0.55f, 1}, {r, 0, 1}};
  for (auto& q : ring) for (int i = 0; i < S; i++) { float a = 6.28318f * i / S; V3 o = t * std::cos(a) + b * std::sin(a); m.vertex(c + o * q[0] + n * (thick * q[1]), unit(q[2] > 0 ? o + n * 0.4f : n), mat); }
  for (int j = 0; j < 3; j++) for (int i = 0; i < S; i++) { uint32_t a = j * S + i, e = j * S + (i + 1) % S; for (uint32_t k : {a, e, a + S, e, e + S, a + S}) m.tri.push_back(k); }
  return m;
}

inline Mesh box(V3 c, V3 half, float turn, float round, uint8_t mat) {
  Grid g(half * -1.f - V3{.012f, .012f, .012f}, half + V3{.012f, .012f, .012f}, 0.0045f);
  for (int z = 0; z < g.nz; z++) for (int y = 0; y < g.ny; y++) for (int x = 0; x < g.nx; x++) { V3 p = g.point(x, y, z), q{std::fabs(p.x) - half.x + round, std::fabs(p.y) - half.y + round, std::fabs(p.z) - half.z + round}; V3 o{std::max(q.x, 0.f), std::max(q.y, 0.f), std::max(q.z, 0.f)}; float d = length(o) + std::min(std::max({q.x, q.y, q.z}), 0.f) - round; d = std::max(d, -(std::fabs(p.y - half.y * 0.35f) - 0.0012f) > 0 && d > -0.002f ? 0.0009f : d); g.d[g.at(x, y, z)] = d; }
  Mesh m = surface(g, [](V3) { return true; }); float s = std::sin(turn), k = std::cos(turn);
  for (size_t i = 0; i < m.p.size(); i++) { V3 n = unit(g.slope(m.p[i], 0.004f)), p = m.p[i]; m.p[i] = c + V3{p.x * k + p.z * s, p.y, -p.x * s + p.z * k}; m.n[i] = {n.x * k + n.z * s, n.y, -n.x * s + n.z * k}; m.mat[i] = mat; }
  return m;
}

/// The spongy garden in which these termites grow fungus.
inline Mesh comb(V3 c, V3 size, float seed) {
  const float step = 0.0031f; Grid g(c - size * 1.12f, c + size * 1.12f, step);
  parallel(g.nz, [&](size_t a, size_t b) { for (size_t z = a; z < b; z++) for (int y = 0; y < g.ny; y++) for (int x = 0; x < g.nx; x++) {
    V3 p = g.point(x, y, int(z)), q = p - c; float dome = (length({q.x / size.x, q.y / size.y, q.z / size.z}) - 1) * std::min({size.x, size.y, size.z}); if (dome > 0.03f) { g.d[g.at(x, y, int(z))] = dome; continue; }
    V3 w = p * 1.f + V3{fbm(p * 21.f + V3{seed, 0, 0}, 2), fbm(p * 21.f + V3{0, seed, 5}, 2), fbm(p * 21.f + V3{4, 0, seed}, 2)} * 0.016f; float k = 185; V3 s = w * k;
    float gy = std::sin(s.x) * std::cos(s.y * 0.8f) + std::sin(s.y * 0.8f) * std::cos(s.z) + std::sin(s.z) * std::cos(s.x);
    float shell = (std::fabs(gy) - 0.46f) / k * 0.9f; float edge = dome + 0.007f * noise(p * 60.f);
    g.d[g.at(x, y, int(z))] = std::min(smax(shell, edge, 0.004f), edge + 0.021f);
  } }, 2);
  Mesh m = surface(g, [](V3) { return true; }); for (size_t i = 0; i < m.p.size(); i++) { m.n[i] = unit(g.slope(m.p[i], step)); m.mat[i] = Comb; m.inner[i] = 1; m.tint[i] = clampf(0.5f + 0.5f * noise(m.p[i] * 45.f), 0, 1); }
  return m;
}

/// A worker termite, four and a half millimetres long, facing +z with its feet at y = 0. `tint` says how much a point moves when it walks.
inline Mesh worker() {
  struct Part { V3 c, r; float m; }; const float u = 0.001f;
  std::vector<Part> body = {{{0, .95f, 1.75f}, {.62f, .56f, .66f}, 0}, {{0, .85f, 1.02f}, {.42f, .40f, .40f}, .2f}, {{0, .85f, .55f}, {.50f, .42f, .42f}, .2f}, {{0, .88f, -.70f}, {.74f, .66f, 1.36f}, .5f}};
  Mesh out;
  for (size_t k = 0; k < body.size(); k++) { Mesh b = ball(body[k].c * u, body[k].r * u, k == 3 ? 12 : 9, Soil); for (size_t i = 0; i < b.p.size(); i++) { if (k == 3) { float ring = 0.5f + 0.5f * std::sin(b.p[i].z / u * 9.5f); b.p[i] = body[k].c * u + (b.p[i] - body[k].c * u) * (0.955f + 0.045f * ring); } b.tint[i] = 0; b.inner[i] = body[k].m; } out.append(b); }
  for (int side : {-1, 1}) for (int leg = 0; leg < 3; leg++) {
    float z = 1.15f - leg * 0.42f, out1 = 0.95f, reach = leg == 0 ? .55f : leg == 1 ? 0.f : -.75f; std::vector<V3> p = {V3{side * .30f, .75f, z} * u, V3{side * out1, 1.02f, z + reach * .5f} * u, V3{side * 1.42f, .30f, z + reach} * u, V3{side * 1.72f, .02f, z + reach * 1.15f} * u};
    Mesh w = wire(p, 0.085f * u, Soil, 4); for (size_t i = 0; i < w.p.size(); i++) { float f = float(i / 4) / 3; w.tint[i] = ((leg + (side > 0)) % 2 ? 1.f : 0.5f) * (f > 0.01f ? 1.f : 0.f); w.inner[i] = 0.75f; } out.append(w);
  }
  for (int side : {-1, 1}) { Mesh w = wire({V3{side * .28f, 1.15f, 2.2f} * u, V3{side * .62f, 1.32f, 2.75f} * u, V3{side * .95f, 1.10f, 3.25f} * u}, 0.055f * u, Soil, 4); for (auto& t : w.tint) t = 0; for (auto& t : w.inner) t = 0.35f; out.append(w); }
  return out;
}

struct Blade { V3 p; float height, width, yaw, bend, tone, sun, glow; };
inline void bladePoints(const Blade& b, std::vector<V3>& mid) { V3 lean{std::sin(b.yaw), 0, std::cos(b.yaw)}; for (int s = 0; s <= 4; s++) { float t = s / 4.f, a = b.bend * t; mid.push_back(b.p + lean * (b.height * t * std::sin(a)) + V3{0, b.height * t * std::cos(a), 0}); } }

/// Dry grass in tufts, thicker away from the mound, with a clear view of the entrance.
inline std::vector<Blade> meadow(const std::function<float(V3)>& solid, const std::function<float(float, float)>& ground, int tufts) {
  std::vector<Blade> out; Random rnd(77);
  for (int t = 0, tries = 0; t < tufts && tries < tufts * 60; tries++) {
    float a = rnd.unit() * 6.2832f, r = 0.75f + 12.5f * std::pow(rnd.unit(), 1.35f), x = std::cos(a) * r, z = std::sin(a) * r;
    if (solid({x, ground(x, z) + 0.03f, z}) < 0.012f || noise({x * 0.8f, 5, z * 0.8f}) < rnd.range(-0.75f, 0.25f)) continue;
    if (std::hypot(x + 0.68f, z - 1.42f) < 0.36f) continue;  // the logger stands here
    bool view = z > 0.5f && std::fabs(x - 0.1f) < 0.45f + 0.06f * z; if (view && rnd.unit() < 0.72f) continue; t++;
    float tall = view ? rnd.range(0.05f, 0.13f) : r < 1.5f ? rnd.range(0.10f, 0.30f) : rnd.range(0.14f, 0.50f), tone = std::pow(rnd.unit(), 0.7f); int blades = int((9 + rnd.unit() * 17) * (r > 5 ? 0.7f : 1.f)); float spread = r > 4 ? 0.13f : 0.055f;
    for (int b = 0; b < blades; b++) {
      float g = rnd.unit() * 6.2832f, s = spread * std::sqrt(rnd.unit()); Blade q; q.p = {x + std::cos(g) * s, 0, z + std::sin(g) * s}; q.p.y = ground(q.p.x, q.p.z) - 0.006f; q.height = tall * rnd.range(0.35f, 1.15f); q.width = rnd.range(0.0022f, 0.0052f);
      q.yaw = g + rnd.range(-.7f, .7f); q.bend = rnd.range(0.10f, 1.25f) * (rnd.unit() < 0.14f ? 1.35f : 1); q.tone = clampf(tone + rnd.range(-.25f, .25f), 0, 1); q.sun = q.glow = 1; out.push_back(q);
    }
  }
  // Fallen leaves and straw lying on the ground.
  for (int k = 0; k < tufts; k++) { float a = rnd.unit() * 6.2832f, r = 0.8f + 4.5f * rnd.unit(), x = std::cos(a) * r, z = std::sin(a) * r; if (solid({x, ground(x, z) + 0.02f, z}) < 0.006f) continue; Blade q; q.p = {x, ground(x, z) + 0.004f, z}; bool leaf = k % 3 == 0; q.height = leaf ? rnd.range(.03f, .06f) : rnd.range(.05f, .16f); q.width = leaf ? rnd.range(.008f, .014f) : rnd.range(.0016f, .003f); q.yaw = rnd.unit() * 6.2832f; q.bend = rnd.range(1.48f, 1.60f); q.tone = rnd.range(.45f, 1.f); q.sun = q.glow = 1; out.push_back(q); }
  return out;
}
