// A tree of boxes that finds what a ray of light hits first.
#pragma once
#include "math.hpp"

struct Hit { float t = 1e9f, u = 0, v = 0; int tri = -1; };
struct Bvh {
  struct Node { V3 lo, hi; int left, count; };  // count > 0: a leaf holding triangles from `left`
  std::vector<Node> nodes; std::vector<V3> a, e1, e2; std::vector<int> order;

  Bvh(const std::vector<V3>& p, const std::vector<uint32_t>& tri) {
    int n = int(tri.size() / 3); order.resize(n); std::vector<V3> lo(n), hi(n), mid(n);
    for (int i = 0; i < n; i++) {
      V3 x = p[tri[i * 3]], y = p[tri[i * 3 + 1]], z = p[tri[i * 3 + 2]]; order[i] = i;
      lo[i] = {std::min({x.x, y.x, z.x}), std::min({x.y, y.y, z.y}), std::min({x.z, y.z, z.z})}; hi[i] = {std::max({x.x, y.x, z.x}), std::max({x.y, y.y, z.y}), std::max({x.z, y.z, z.z})}; mid[i] = (lo[i] + hi[i]) * 0.5f;
    }
    nodes.reserve(n * 2); nodes.push_back({}); split(0, 0, n, lo, hi, mid);
    a.resize(n); e1.resize(n); e2.resize(n);
    for (int k = 0; k < n; k++) { int i = order[k]; a[k] = p[tri[i * 3]]; e1[k] = p[tri[i * 3 + 1]] - a[k]; e2[k] = p[tri[i * 3 + 2]] - a[k]; }
  }
  static float area(V3 lo, V3 hi) { V3 d = hi - lo; return d.x * d.y + d.y * d.z + d.z * d.x; }
  static void grow(V3& lo, V3& hi, V3 a, V3 b) { lo = {std::min(lo.x, a.x), std::min(lo.y, a.y), std::min(lo.z, a.z)}; hi = {std::max(hi.x, b.x), std::max(hi.y, b.y), std::max(hi.z, b.z)}; }
  void split(int node, int begin, int end, const std::vector<V3>& lo, const std::vector<V3>& hi, const std::vector<V3>& mid) {
    V3 L{1e9f, 1e9f, 1e9f}, H{-1e9f, -1e9f, -1e9f}, ml = L, mh = H;
    for (int i = begin; i < end; i++) { grow(L, H, lo[order[i]], hi[order[i]]); grow(ml, mh, mid[order[i]], mid[order[i]]); }
    nodes[node].lo = L; nodes[node].hi = H; int n = end - begin;
    float best = area(L, H) * n; int axis = -1, cut = 0; const int B = 14;
    if (n > 3) for (int ax = 0; ax < 3; ax++) {
      auto get = [&](V3 v) { return ax == 0 ? v.x : ax == 1 ? v.y : v.z; }; float mn = get(ml), w = get(mh) - mn; if (w < 1e-7f) continue;
      int cnt[B] = {}; V3 bl[B], bh[B]; for (int b = 0; b < B; b++) { bl[b] = {1e9f, 1e9f, 1e9f}; bh[b] = {-1e9f, -1e9f, -1e9f}; }
      for (int i = begin; i < end; i++) { int b = std::min(B - 1, int((get(mid[order[i]]) - mn) / w * B)); cnt[b]++; grow(bl[b], bh[b], lo[order[i]], hi[order[i]]); }
      float right[B]; V3 l{1e9f, 1e9f, 1e9f}, h{-1e9f, -1e9f, -1e9f}; int c = 0;
      for (int b = B - 1; b > 0; b--) { grow(l, h, bl[b], bh[b]); c += cnt[b]; right[b] = c ? area(l, h) * c : 0; }
      l = {1e9f, 1e9f, 1e9f}; h = {-1e9f, -1e9f, -1e9f}; c = 0;
      for (int b = 0; b < B - 1; b++) { grow(l, h, bl[b], bh[b]); c += cnt[b]; if (!c || c == n) continue; float cost = area(l, h) * c + right[b + 1]; if (cost < best) { best = cost; axis = ax; cut = b; } }
    }
    if (axis < 0 && n <= 8) { nodes[node].left = begin; nodes[node].count = n; return; }
    int m;
    if (axis < 0) m = begin + n / 2;
    else {
      auto get = [&](V3 v) { return axis == 0 ? v.x : axis == 1 ? v.y : v.z; }; float mn = get(ml), w = get(mh) - mn;
      m = int(std::partition(order.begin() + begin, order.begin() + end, [&](int i) { return std::min(B - 1, int((get(mid[i]) - mn) / w * B)) <= cut; }) - order.begin());
    }
    int left = int(nodes.size()); nodes.push_back({}); nodes.push_back({}); nodes[node].left = left; nodes[node].count = 0;
    split(left, begin, m, lo, hi, mid); split(left + 1, m, end, lo, hi, mid);
  }
  static float box(const Node& n, V3 o, V3 inv, float far) {
    float x0 = (n.lo.x - o.x) * inv.x, x1 = (n.hi.x - o.x) * inv.x, y0 = (n.lo.y - o.y) * inv.y, y1 = (n.hi.y - o.y) * inv.y, z0 = (n.lo.z - o.z) * inv.z, z1 = (n.hi.z - o.z) * inv.z;
    float a = std::max(std::max(std::min(x0, x1), std::min(y0, y1)), std::max(std::min(z0, z1), 0.f)), b = std::min(std::min(std::max(x0, x1), std::max(y0, y1)), std::min(std::max(z0, z1), far));
    return a <= b ? a : 1e9f;
  }
  /// With `any`, stops at the first thing found. That is enough for a shadow.
  Hit trace(V3 o, V3 d, float far, bool any = false) const {
    Hit best; best.t = far; V3 inv{1 / (std::fabs(d.x) < 1e-9f ? 1e-9f : d.x), 1 / (std::fabs(d.y) < 1e-9f ? 1e-9f : d.y), 1 / (std::fabs(d.z) < 1e-9f ? 1e-9f : d.z)};
    int stack[64], top = 0; stack[top++] = 0;
    while (top) {
      const Node& n = nodes[stack[--top]]; if (box(n, o, inv, best.t) >= 1e9f) continue;
      if (n.count) {
        for (int k = n.left; k < n.left + n.count; k++) {
          V3 q = cross(d, e2[k]); float det = dot(e1[k], q); if (std::fabs(det) < 1e-14f) continue; float f = 1 / det; V3 s = o - a[k]; float u = f * dot(s, q); if (u < 0 || u > 1) continue;
          V3 r = cross(s, e1[k]); float v = f * dot(d, r); if (v < 0 || u + v > 1) continue; float t = f * dot(e2[k], r);
          if (t > 1e-5f && t < best.t) { best.t = t; best.u = u; best.v = v; best.tri = order[k]; if (any) return best; }
        }
      } else {
        float l = box(nodes[n.left], o, inv, best.t), r = box(nodes[n.left + 1], o, inv, best.t);
        if (l < r) { if (r < 1e9f) stack[top++] = n.left + 1; stack[top++] = n.left; } else { if (l < 1e9f) stack[top++] = n.left; if (r < 1e9f) stack[top++] = n.left + 1; }
      }
    }
    return best;
  }
};
