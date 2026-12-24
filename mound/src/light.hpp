// Works out how much light reaches every point: the sun, the sky, the chamber lamps, and light that bounces between walls.
#pragma once
#include "bvh.hpp"
#include "grid.hpp"
#include "shape.hpp"

inline const V3 sunDirection = unit({0.80f, 0.40f, 0.46f});
inline const V3 sunColour = {3.25f, 2.38f, 1.58f};
/// Evening sky: cool above, warm haze towards the sun. The browser's sky uses the same recipe.
inline V3 sky(V3 d) {
  float up = std::max(d.y, 0.f), near = std::max(0.f, dot(unit({d.x, 0, d.z}), unit({sunDirection.x, 0, sunDirection.z})));
  V3 c = mix(V3{0.40f, 0.36f, 0.36f}, V3{0.15f, 0.20f, 0.29f}, std::pow(up, 0.45f));
  return c + V3{0.75f, 0.42f, 0.19f} * (std::pow(near, 3.f) * std::exp(-up * 5));
}

enum Material : uint8_t { Soil, Ground, Comb, Nodule, Brass, Ceramic, RedWire, BlackWire, Plastic, Stone, Card };
inline V3 albedo(uint8_t m, float inner) {
  switch (m) {
    case Comb: return {.50f, .40f, .27f}; case Nodule: return {.80f, .78f, .70f}; case Brass: return {.60f, .42f, .18f}; case Ceramic: return {.72f, .70f, .66f};
    case RedWire: return {.42f, .04f, .03f}; case BlackWire: return {.03f, .03f, .03f}; case Plastic: return {.30f, .32f, .33f}; case Stone: return {.30f, .24f, .19f}; case Card: return {.05f, .09f, .16f};
    default: return mix(V3{.41f, .262f, .170f}, V3{.330f, .215f, .148f}, inner);
  }
}

struct Lit { std::vector<float> sun, open; std::vector<V3> glow, from; };  // from: the direction most of the soft light comes from

inline void frame(V3 n, V3& t, V3& b) { t = unit(std::fabs(n.y) < 0.9f ? cross(n, {0, 1, 0}) : cross(n, {1, 0, 0})); b = cross(n, t); }

inline Lit bake(const Mesh& m, const Bvh& tree, const std::vector<Light>& lamps, int rays, int bounces) {
  size_t n = m.p.size(); Lit out; out.sun.assign(n, 0); out.open.assign(n, 0); out.glow.assign(n, {}); out.from.assign(n, {});
  std::vector<V3> lamp(n), lampFrom(n), soft(n);
  parallel(n, [&](size_t a, size_t b) {
    for (size_t i = a; i < b; i++) {
      Random rnd(uint32_t(i) * 7 + 3); V3 N = m.n[i], o = m.p[i] + N * 0.0016f;
      if (dot(N, sunDirection) > -0.25f && o.y > -0.1f) { V3 t, u; frame(sunDirection, t, u); int seen = 0; const int S = 20; for (int s = 0; s < S; s++) { float r = std::sqrt(rnd.unit()) * 0.016f, g = rnd.unit() * 6.2832f; if (tree.trace(o + N * 0.003f, unit(sunDirection + t * (r * std::cos(g)) + u * (r * std::sin(g))), 40, true).tri < 0) seen++; } out.sun[i] = float(seen) / S; }
      for (auto& l : lamps) {
        V3 d = l.p - o; float dist = length(d); if (dist > 1.1f || dot(d, N) < -l.radius) continue; float seen = 0; const int S = 12;
        for (int s = 0; s < S; s++) { V3 q = l.p + unit(V3{rnd.range(-1, 1), rnd.range(-1, 1), rnd.range(-1, 1)}) * l.radius - o; float far = length(q); V3 w = q * (1 / far); float c = dot(w, N); if (c > 0 && tree.trace(o, w, far, true).tri < 0) seen += c; }
        float e = seen / S / std::max(dist * dist, 0.0012f); V3 add = l.colour * e; lamp[i] += add; lampFrom[i] += unit(d) * (add.x + add.y + add.z);
      }
    }
  });
  auto leaving = [&](size_t i) { V3 full = lamp[i] + soft[i] + sunColour * (out.sun[i] * std::max(0.f, dot(m.n[i], sunDirection))); return full * albedo(m.mat[i], m.inner[i]); };
  std::vector<V3> glow(n);
  for (int pass = 0; pass < bounces; pass++) {
    parallel(n, [&](size_t a, size_t b) { for (size_t i = a; i < b; i++) glow[i] = leaving(i); }, 8192);
    std::vector<V3> next(n), dir(n);
    parallel(n, [&](size_t a, size_t b) {
      for (size_t i = a; i < b; i++) {
        V3 N = m.n[i], o = m.p[i] + N * 0.0014f, t, u, sum{}, from{}; frame(N, t, u); float open = 0; int R = pass + 1 == bounces ? rays : rays / 2;
        uint32_t h = hash3(int(i), pass, 5); float jx = (h & 0xffff) / 65536.f, jy = (h >> 16) / 65536.f;
        for (int s = 0; s < R; s++) {
          float x = std::fmod((s + 0.5f) / R + jx, 1.f), y = std::fmod(s * 0.6180339887f + jy, 1.f), r = std::sqrt(x), g = y * 6.2831853f;
          V3 w = t * (r * std::cos(g)) + u * (r * std::sin(g)) + N * std::sqrt(std::max(0.f, 1 - x)); Hit k = tree.trace(o, w, 60); V3 c;
          if (k.tri < 0) { c = sky(w); open += 1; }
          else { const uint32_t* q = &m.tri[size_t(k.tri) * 3]; c = glow[q[0]] * (1 - k.u - k.v) + glow[q[1]] * k.u + glow[q[2]] * k.v; open += std::min(1.f, k.t / 0.07f); }
          sum += c; from += w * (c.x + c.y + c.z);
        }
        next[i] = sum * (1.f / R); dir[i] = from * (1.f / R); out.open[i] = open / R;
      }
    }, 512);
    soft.swap(next); if (pass + 1 == bounces) for (size_t i = 0; i < n; i++) out.from[i] = unit(dir[i] + lampFrom[i] + m.n[i] * 1e-4f);
  }
  // Even out the grain left by using a limited number of rays.
  for (int pass = 0; pass < 3; pass++) {
    std::vector<V3> sum(n); std::vector<float> w(n, 0);
    for (size_t t = 0; t < m.tri.size(); t += 3) for (int e = 0; e < 3; e++) { uint32_t a = m.tri[t + e], b = m.tri[t + (e + 1) % 3]; float k = std::max(0.f, dot(m.n[a], m.n[b])); k *= k; sum[a] += soft[b] * k; sum[b] += soft[a] * k; w[a] += k; w[b] += k; }
    for (size_t i = 0; i < n; i++) if (w[i] > 0) soft[i] = mix(soft[i], sum[i] * (1 / w[i]), 0.6f);
  }
  for (size_t i = 0; i < n; i++) out.glow[i] = lamp[i] + soft[i];
  return out;
}
