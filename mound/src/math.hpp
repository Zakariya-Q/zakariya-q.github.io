// Small vector maths, repeatable random numbers and noise.
#pragma once
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdint>
#include <functional>
#include <thread>
#include <vector>

struct V3 { float x = 0, y = 0, z = 0; };
inline V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
inline V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
inline V3 operator*(V3 a, float s) { return {a.x * s, a.y * s, a.z * s}; }
inline V3 operator*(V3 a, V3 b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
inline V3& operator+=(V3& a, V3 b) { return a = a + b; }
inline float dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
inline V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
inline float length(V3 a) { return std::sqrt(dot(a, a)); }
inline V3 unit(V3 a) { float l = length(a); return l > 1e-12f ? a * (1 / l) : V3{0, 1, 0}; }
inline float clampf(float v, float lo, float hi) { return std::max(lo, std::min(hi, v)); }
inline float mix(float a, float b, float t) { return a + (b - a) * t; }
inline V3 mix(V3 a, V3 b, float t) { return a + (b - a) * t; }
inline float smooth(float a, float b, float v) { float t = clampf((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
inline float smin(float a, float b, float k) { float h = std::max(k - std::fabs(a - b), 0.f) / k; return std::min(a, b) - h * h * k * 0.25f; }
inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }

struct Random {
  uint32_t s;
  explicit Random(uint32_t seed) : s(seed * 2654435769u + 1013904223u) {}
  uint32_t next() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s; }
  float unit() { return (next() >> 8) * (1.f / 16777216.f); }
  float range(float a, float b) { return a + (b - a) * unit(); }
};

inline uint32_t hash3(int x, int y, int z) {
  uint32_t h = uint32_t(x) * 374761393u + uint32_t(y) * 668265263u + uint32_t(z) * 2147483647u;
  h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16);
}
inline float hash01(int x, int y, int z) { return (hash3(x, y, z) >> 8) * (1.f / 16777216.f); }

/// Smooth noise from -1 to 1.
inline float noise(V3 p) {
  int ix = int(std::floor(p.x)), iy = int(std::floor(p.y)), iz = int(std::floor(p.z));
  float fx = p.x - ix, fy = p.y - iy, fz = p.z - iz;
  auto fade = [](float t) { return t * t * t * (t * (t * 6 - 15) + 10); };
  auto corner = [&](int a, int b, int c) {
    uint32_t h = hash3(ix + a, iy + b, iz + c); float x = fx - a, y = fy - b, z = fz - c;
    switch (h % 12) {
      case 0: return x + y; case 1: return -x + y; case 2: return x - y; case 3: return -x - y;
      case 4: return x + z; case 5: return -x + z; case 6: return x - z; case 7: return -x - z;
      case 8: return y + z; case 9: return -y + z; case 10: return y - z; default: return -y - z;
    }
  };
  float u = fade(fx), v = fade(fy), w = fade(fz);
  return mix(mix(mix(corner(0, 0, 0), corner(1, 0, 0), u), mix(corner(0, 1, 0), corner(1, 1, 0), u), v),
             mix(mix(corner(0, 0, 1), corner(1, 0, 1), u), mix(corner(0, 1, 1), corner(1, 1, 1), u), v), w);
}
inline float fbm(V3 p, int octaves) { float s = 0, a = 0.5f; for (int i = 0; i < octaves; i++) { s += a * noise(p); p = p * 2.03f + V3{17.1f, 3.7f, 9.2f}; a *= 0.5f; } return s; }

/// Distance to the nearest and second nearest of a set of scattered points.
inline void cells(V3 p, float& first, float& second) {
  int ix = int(std::floor(p.x)), iy = int(std::floor(p.y)), iz = int(std::floor(p.z)); first = second = 9;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    int x = ix + a, y = iy + b, z = iz + c;
    V3 q{x + hash01(x, y, z), y + hash01(x + 57, y, z), z + hash01(x, y + 91, z)};
    float d = length(q - p); if (d < first) { second = first; first = d; } else if (d < second) second = d;
  }
}

/// Runs f(begin, end) over [0, n) on every processor core.
inline void parallel(size_t n, const std::function<void(size_t, size_t)>& f, size_t grain = 1024) {
  unsigned cores = std::max(1u, std::thread::hardware_concurrency());
  std::atomic<size_t> next{0}; std::vector<std::thread> pool;
  auto work = [&] { for (;;) { size_t a = next.fetch_add(grain); if (a >= n) return; f(a, std::min(n, a + grain)); } };
  for (unsigned i = 1; i < cores; i++) pool.emplace_back(work);
  work(); for (auto& t : pool) t.join();
}
