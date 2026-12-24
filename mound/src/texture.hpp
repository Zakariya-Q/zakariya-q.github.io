// A square of termite-worked soil that repeats without seams: packed pellets, sand grains and hairline cracks.
#pragma once
#include "math.hpp"
#include <cstdio>

namespace soil {
inline int wrap(int v, int n) { return ((v % n) + n) % n; }
struct Cell { float d1, d2; uint32_t id; };
inline Cell pellets(float x, float y, int n, int salt) {  // x and y from 0 to 1
  float px = x * n, py = y * n; int ix = int(std::floor(px)), iy = int(std::floor(py)); Cell c{9, 9, 0};
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) { int cx = wrap(ix + a, n), cy = wrap(iy + b, n); float qx = ix + a + 0.12f + 0.76f * hash01(cx, cy, salt), qy = iy + b + 0.12f + 0.76f * hash01(cx, cy, salt + 9), d = std::hypot(qx - px, qy - py); if (d < c.d1) { c.d2 = c.d1; c.d1 = d; c.id = hash3(cx, cy, salt + 3); } else if (d < c.d2) c.d2 = d; }
  return c;
}
inline float waves(float x, float y, int n, int salt) {  // smooth repeating noise
  float px = x * n, py = y * n; int ix = int(std::floor(px)), iy = int(std::floor(py)); float u = px - ix, v = py - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  auto h = [&](int a, int b) { return hash01(wrap(ix + a, n), wrap(iy + b, n), salt) * 2 - 1; }; return mix(mix(h(0, 0), h(1, 0), u), mix(h(0, 1), h(1, 1), u), v);
}
inline void write(const char* file, int n, const std::vector<uint8_t>& px) { FILE* f = fopen(file, "wb"); fprintf(f, "P6 %d %d 255\n", n, n); fwrite(px.data(), 1, px.size(), f); fclose(f); }

inline void make(const char* colourFile, const char* reliefFile, int n) {
  std::vector<float> h(size_t(n) * n); std::vector<V3> c(size_t(n) * n);
  parallel(n, [&](size_t a, size_t b) { for (size_t j = a; j < b; j++) for (int i = 0; i < n; i++) {
    float x = (i + .5f) / n, y = (j + .5f) / n, wx = x + 0.010f * waves(x, y, 9, 1) + 0.004f * waves(x, y, 31, 2), wy = y + 0.010f * waves(x, y, 9, 3) + 0.004f * waves(x, y, 31, 4);
    Cell big = pellets(wx, wy, 34, 10), mid = pellets(wx, wy, 79, 20), sand = pellets(x, y, 230, 30), crack = pellets(wx + .012f * waves(x, y, 14, 6), wy + .012f * waves(x, y, 14, 7), 6, 40);
    auto dome = [](float d, float r) { return std::sqrt(std::max(0.f, 1 - d * d / (r * r))); }; float r1 = (big.id & 255) / 255.f, r2 = (mid.id & 255) / 255.f, r3 = (sand.id & 255) / 255.f, patch = 0.5f + 0.5f * waves(x, y, 5, 8), packed = smooth(0.25f, 0.6f, patch);
    float height = 0.95f * dome(big.d1, 0.74f) * (0.55f + 0.45f * r1) * mix(0.35f, 1.f, packed) + 0.42f * dome(mid.d1, 0.70f) * (0.4f + 0.6f * r2) + 0.13f * dome(sand.d1, 0.62f) * r3 + 0.45f * waves(x, y, 7, 9) + 0.10f * waves(x, y, 120, 11);
    float open = smooth(0.035f, 0.0f, crack.d2 - crack.d1) * smooth(0.45f, 0.75f, 0.5f + 0.5f * waves(x, y, 4, 12)); height -= 1.1f * open; h[j * n + i] = height;
    float light = 0.80f + 0.26f * (r1 - .5f) + 0.22f * (r2 - .5f) + 0.10f * waves(x, y, 11, 13), warm = 0.10f * waves(x, y, 6, 14) + 0.10f * (r1 - 0.5f); V3 q = V3{1 + warm * .35f, 1.f, 1 - warm} * light;
    if ((sand.id >> 9) % 23 == 0 && sand.d1 < 0.42f) q = mix(q, V3{1.42f, 1.46f, 1.50f}, 0.72f); if ((sand.id >> 9) % 31 == 1 && sand.d1 < 0.40f) q = q * 0.52f; c[j * n + i] = q * (1 - 0.5f * open);
  } }, 8);
  auto at = [&](int i, int j) { return h[size_t(wrap(j, n)) * n + wrap(i, n)]; }; std::vector<uint8_t> col(h.size() * 3), rel(h.size() * 3);
  parallel(n, [&](size_t a, size_t b) { for (size_t j = a; j < b; j++) for (int i = 0; i < n; i++) {
    float here = at(i, int(j)), hidden = 0; int m = 0; for (int ring : {3, 7, 14}) for (int k = 0; k < 10; k++) { float g = k * 0.6283f + ring; hidden += clampf((at(i + int(std::cos(g) * ring), int(j) + int(std::sin(g) * ring)) - here) * 5.f / ring, 0, 1.2f); m++; }
    float ao = clampf(1 - 1.45f * hidden / m, 0, 1), k = n / 1024.f * 2.6f; V3 s = unit({(at(i - 1, int(j)) - at(i + 1, int(j))) * k, (at(i, int(j) - 1) - at(i, int(j) + 1)) * k, 1}); size_t o = (j * n + i) * 3; V3 q = c[j * n + i] * mix(0.62f, 1.04f, ao);
    auto byte = [](float v) { return uint8_t(clampf(v, 0, 1) * 255 + .5f); }; col[o] = byte(q.x * .55f); col[o + 1] = byte(q.y * .55f); col[o + 2] = byte(q.z * .55f); rel[o] = byte(s.x * .5f + .5f); rel[o + 1] = byte(s.y * .5f + .5f); rel[o + 2] = byte(ao);
  } }, 8);
  write(colourFile, n, col); write(reliefFile, n, rel);
}
}  // namespace soil
