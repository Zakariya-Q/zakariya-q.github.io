// The form of the mound and everything dug out of it, as signed distances in metres.
// Negative is solid earth. The outline follows the ridged, many-peaked mounds of Odontotermes obesus.
// The inside is an artist's route. It is not a survey of a real nest.
#pragma once
#include "math.hpp"

struct Spire { float x, z, tipX, tipZ, height, radius; };
inline const std::vector<Spire> spires = {
  {0.02f, -0.06f, 0.07f, -0.08f, 1.98f, 0.50f}, {0.40f, -0.10f, 0.35f, -0.08f, 1.55f, 0.36f}, {-0.36f, -0.06f, -0.31f, -0.05f, 1.66f, 0.36f},
  {0.09f, 0.37f, 0.07f, 0.26f, 1.16f, 0.40f}, {-0.12f, -0.46f, -0.10f, -0.36f, 1.42f, 0.36f}, {0.70f, 0.12f, 0.62f, 0.09f, 1.02f, 0.30f},
  {-0.70f, 0.16f, -0.62f, 0.12f, 1.08f, 0.30f}, {-0.36f, 0.46f, -0.31f, 0.38f, 0.84f, 0.28f}, {0.48f, 0.46f, 0.44f, 0.39f, 0.72f, 0.27f},
  {0.72f, -0.38f, 0.64f, -0.33f, 0.84f, 0.30f}, {-0.78f, -0.32f, -0.70f, -0.28f, 0.68f, 0.30f}, {-0.86f, 0.44f, -0.82f, 0.41f, 0.34f, 0.24f}, {0.96f, 0.36f, 0.93f, 0.34f, 0.30f, 0.22f},
};

inline float groundHeight(float x, float z) {
  float r = std::sqrt(x * x + z * z);
  return 0.045f * noise({x * 0.55f, 3.1f, z * 0.55f}) * smooth(0.6f, 3.f, r) + 0.012f * fbm({x * 3.1f, 8.4f, z * 3.1f}, 3) + 0.05f * std::exp(-r * r / 1.1f);
}

/// The mound before any rain has fallen on it.
inline float freshMound(V3 p) {
  V3 w{p.x + 0.050f * fbm({p.x * 2.3f, p.y * 1.7f, p.z * 2.3f + 4}, 3), p.y, p.z + 0.050f * fbm({p.x * 2.3f + 9, p.y * 1.7f, p.z * 2.3f}, 3)};
  float d = 9;
  for (size_t i = 0; i < spires.size(); i++) {
    const Spire& s = spires[i];
    float t = clampf(p.y / s.height, 0, 1.2f), cx = mix(s.x, s.tipX, t), cz = mix(s.z, s.tipZ, t);
    float dx = w.x - cx, dz = w.z - cz, r = std::sqrt(dx * dx + dz * dz), a = std::atan2(dz, dx);
    // Buttresses run down each peak and wander a little on the way.
    float ribs = 0.5f + 0.5f * std::sin(a * (4 + i % 3) + 1.9f * i + 1.3f * noise({p.y * 1.4f, float(i), 2}));
    float wide = s.radius * std::pow(std::max(0.f, 1 - t), 0.56f) * (0.84f + 0.24f * ribs * (1 - 0.6f * t)) + 0.026f;
    float side = (r - wide) * 0.90f, top = (p.y - s.height) * 0.8f;
    d = smin(d, smax(side, top, 0.12f), 0.055f);
  }
  d += 0.034f * fbm({p.x * 5, p.y * 3.2f, p.z * 5}, 3) + 0.014f * fbm({p.x * 15, p.y * 12, p.z * 15}, 3);
  return smin(d, p.y - groundHeight(p.x, p.z), 0.16f);
}

// --- The route inside ---------------------------------------------------------------------------
struct Node { V3 p; float r; };
inline const std::vector<Node> route = {
  {{0.110f, 0.690f, 0.900f}, 0.150f}, {{0.070f, 0.660f, 0.640f}, 0.112f}, {{0.025f, 0.625f, 0.420f}, 0.094f}, {{-0.015f, 0.585f, 0.240f}, 0.098f}, {{-0.030f, 0.545f, 0.040f}, 0.110f},
  {{0.080f, 0.380f, -0.180f}, 0.080f}, {{0.240f, 0.090f, -0.380f}, 0.078f}, {{0.230f, -0.190f, -0.620f}, 0.100f}, {{0.030f, -0.215f, -0.900f}, 0.078f}, {{-0.240f, -0.235f, -0.980f}, 0.076f},
  {{-0.540f, -0.260f, -0.800f}, 0.100f}, {{-0.780f, -0.315f, -0.540f}, 0.078f}, {{-0.800f, -0.350f, -0.260f}, 0.080f}, {{-0.600f, -0.430f, 0.040f}, 0.100f}, {{-0.350f, -0.500f, 0.320f}, 0.080f},
  {{-0.060f, -0.550f, 0.390f}, 0.082f}, {{0.230f, -0.590f, 0.220f}, 0.110f}, {{0.480f, -0.610f, -0.040f}, 0.090f}, {{0.660f, -0.630f, -0.340f}, 0.110f},
};
struct Chamber { V3 centre, size; };
inline const std::vector<Chamber> chambers = {
  {{-0.050f, 0.555f, 0.020f}, {0.235f, 0.175f, 0.215f}}, {{0.235f, -0.200f, -0.640f}, {0.285f, 0.215f, 0.265f}}, {{-0.560f, -0.245f, -0.820f}, {0.255f, 0.215f, 0.245f}},
  {{-0.600f, -0.415f, 0.050f}, {0.285f, 0.200f, 0.265f}}, {{0.240f, -0.575f, 0.210f}, {0.285f, 0.215f, 0.265f}},
};
inline const float waterLevel = -0.335f;

struct Tube { V3 a, b; float ra, rb; };
inline float tubeDistance(const Tube& t, V3 p) {
  V3 ab = t.b - t.a, ap = p - t.a; float k = clampf(dot(ap, ab) / std::max(1e-9f, dot(ab, ab)), 0, 1);
  return length(ap - ab * k) - mix(t.ra, t.rb, k);
}
template <class T, class F> auto spline(const std::vector<T>& pts, float u, F get) {
  int n = int(pts.size()) - 1, i = std::min(n - 1, int(u)); float f = u - i;
  auto a = get(pts[std::max(0, i - 1)]), b = get(pts[i]), c = get(pts[i + 1]), d = get(pts[std::min(n, i + 2)]);
  return (b * 2.f + (c - a) * f + (a * 2.f - b * 5.f + c * 4.f - d) * (f * f) + (b * 3.f - a - c * 3.f + d) * (f * f * f)) * 0.5f;
}

/// How far along the route a point is, in route steps.
inline float alongRoute(V3 p) {
  float best = 9, u = 0;
  for (size_t i = 0; i + 1 < route.size(); i++) { V3 a = route[i].p, ab = route[i + 1].p - a; float k = clampf(dot(p - a, ab) / dot(ab, ab), 0, 1), d = length(p - a - ab * k); if (d < best) { best = d; u = i + k; } }
  return u;
}

struct Light { V3 p; float radius; V3 colour; };
struct Inside {
  std::vector<Tube> tubes; std::vector<Light> lights; std::vector<V3> shafts;
  Inside() {
    const int steps = 14; int spans = int(route.size()) - 1;
    auto at = [&](float u) { return spline(route, u, [](const Node& n) { return n.p; }); };
    auto rad = [&](float u) { int i = std::min(spans - 1, int(u)); return mix(route[i].r, route[i + 1].r, u - i); };
    for (int k = 0; k < spans * steps; k++) { float u = float(k) / steps, v = float(k + 1) / steps; tubes.push_back({at(u), at(v), rad(u), rad(v)}); }
    // Side galleries, thinner and darker, that leave the route and end out of sight.
    Random rnd(41);
    for (int g = 0; g < 30; g++) {
      float u = 0.9f + rnd.unit() * (spans - 3.6f); V3 p = at(u), ahead = unit(at(std::min(float(spans), u + 0.1f)) - p);
      V3 dir = unit(cross(ahead, unit(V3{rnd.range(-1, 1), rnd.range(-1, 1), rnd.range(-1, 1)}))); dir.y *= 0.6f;
      float r = g % 5 == 0 ? rnd.range(0.034f, 0.046f) : rnd.range(0.013f, 0.027f); int bits = 4; V3 q = p;
      for (int b = 0; b < bits; b++) {
        dir = unit(dir + V3{rnd.range(-.45f, .45f), rnd.range(-.4f, .3f), rnd.range(-.45f, .45f)});
        V3 e = q + dir * rnd.range(0.05f, 0.085f); if (freshMound(e) > -0.11f) break;
        tubes.push_back({q, e, r, r * 0.95f}); q = e; r *= 0.95f;
      }
    }
    // The third chamber: five shafts that meet in one place.
    V3 c = chambers[2].centre; float turn[5] = {-0.24f, 0.14f, 0.55f, 0.96f, 1.34f}, lift[5] = {0.12f, 0.70f, 1.02f, 0.70f, 0.12f};
    V3 back = unit(V3{-0.95f, 0, 0.02f}), side{-back.z, 0, back.x};
    for (int s = 0; s < 5; s++) {
      V3 dir = unit(back * std::cos(turn[s]) + side * std::sin(turn[s]) + V3{0, lift[s] * 0.75f, 0}), a = c + dir * 0.12f, b = a + dir * 0.24f, e = b + unit(dir + V3{0, 0.55f, 0}) * 0.22f;
      tubes.push_back({a, b, 0.047f, 0.042f}); tubes.push_back({b, e, 0.042f, 0.036f}); shafts.push_back(dir);
      lights.push_back({b + (e - b) * 0.35f, 0.012f, V3{0.90f, 0.97f, 1.02f} * 0.034f});
    }
    lights.push_back({c + V3{0.10f, 0.13f, 0.03f}, 0.024f, V3{1.0f, 0.86f, 0.68f} * 0.012f});
    lights.push_back({chambers[0].centre + V3{0.105f, 0.085f, 0.030f}, 0.022f, V3{1.0f, 0.78f, 0.54f} * 0.034f});
    // The second chamber: daylight falls through a crack onto the water.
    { V3 c = chambers[1].centre, a = c + V3{0.060f, 0.055f, -0.180f}, b = c + V3{0.095f, 0.165f, -0.300f}, e = c + V3{0.085f, 0.36f, -0.350f}; tubes.push_back({a, b, 0.050f, 0.040f}); tubes.push_back({b, e, 0.040f, 0.034f}); lights.push_back({mix(b, e, 0.22f), 0.014f, V3{0.84f, 0.96f, 1.03f} * 0.046f}); }
    lights.push_back({chambers[1].centre + V3{0.120f, 0.120f, 0.060f}, 0.026f, V3{0.84f, 0.93f, 1.0f} * 0.022f});
    lights.push_back({chambers[3].centre + V3{0.020f, 0.120f, 0.060f}, 0.030f, V3{1.0f, 0.86f, 0.70f} * 0.046f});
    lights.push_back({at(6.0f) + V3{0, 0.045f, 0}, 0.012f, V3{1.0f, 0.78f, 0.56f} * 0.0040f});
    lights.push_back({at(11.4f) + V3{0, 0.045f, 0}, 0.012f, V3{1.0f, 0.78f, 0.56f} * 0.0040f});
  }
  V3 at(float u) const { return spline(route, u, [](const Node& n) { return n.p; }); }
  /// Only the tubes that matter within `reach` of a point, which makes sampling a small block quick.
  Inside near(V3 p, float reach) const { Inside part(0); for (auto& t : tubes) if (tubeDistance(t, p) < reach + 0.13f) part.tubes.push_back(t); return part; }
  explicit Inside(int) {}
  /// Distance to the wall of the dug-out space, negative in the air.
  float hollow(V3 p) const {
    float d = 9;
    for (auto& t : tubes) d = smin(d, tubeDistance(t, p), 0.030f);
    for (auto& c : chambers) {
      V3 q = p - c.centre, n{q.x / c.size.x, q.y / c.size.y, q.z / c.size.z}; float k = length(n);
      float e = (k - 1) * std::min({c.size.x, c.size.y, c.size.z});
      d = smin(d, e, 0.045f);
    }
    return d;
  }
  /// The same, with the uneven surface left by many small mouthfuls of soil.
  float wall(V3 p) const {
    float base = hollow(p), a, b; if (std::fabs(base) > 0.09f) return base;
    float d = 0.0135f * fbm(p * 11.f, 2) + 0.0075f * noise(p * 31.f) + 0.0036f * noise(p * 74.f); cells(p * 38.f, a, b); d += 0.0045f * (0.55f - a);
    // Where the outer wall was broken open the edges are sharp and the hole is ragged.
    float rim = smooth(0.40f, 0.56f, p.z);
    if (rim > 0) { cells(p * 15.f, a, b); d += rim * (0.050f * (a - 0.45f) + 0.050f * fbm(p * 8.f + V3{3, 1, 7}, 2)); cells(p * 37.f, a, b); d += rim * 0.018f * (a - 0.5f); }
    // The roughness fades out away from the wall, or it would open stray holes.
    return base + d * (1 - smooth(0.035f, 0.085f, std::fabs(base)));
  }
};
