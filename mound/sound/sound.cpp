// Makes every sound on the website from arithmetic: no recordings and no samples.
// Each loop repeats without a seam, because everything in it wraps around from the end to the start.
// All the notes are D, E, F sharp, A or B, so any two places sound well together while one fades into the next.
// Usage: sound <output folder>
#include "../src/math.hpp"
#include <cstdio>
#include <string>

const int RATE = 32000;
const float TAU = 6.2831853f;
using Line = std::vector<float>;
struct Stereo { Line l, r; explicit Stereo(float seconds) : l(size_t(seconds * RATE)), r(l.size()) {} size_t size() const { return l.size(); } };

/// Slow movement between 0 and 1 that repeats with the loop.
static float drift(float t, int seed) {  // t from 0 to 1
  Random rnd(seed); float s = 0, w = 0; for (int k = 1; k <= 5; k++) { float a = 1.f / std::sqrt(float(k)); s += a * std::sin(TAU * (k * t + rnd.unit())); w += a; } return 0.5f + 0.5f * s / w * 1.5f;
}

/// A resonant filter. Run twice around the loop so that its start already knows its end.
struct Filter {
  float low = 0, band = 0;
  float step(float x, float hz, float q, int kind) {  // 0 low, 1 band, 2 high
    float g = std::tan(3.14159265f * std::min(hz, RATE * 0.45f) / RATE), k = 1 / q, a = 1 / (1 + g * (g + k)), v3 = x - low, v1 = a * band + g * a * v3, v2 = low + g * v1; band = 2 * v1 - band; low = 2 * v2 - low;
    return kind == 0 ? v2 : kind == 1 ? v1 * k : x - k * v1 - v2;
  }
};
static Line filtered(const Line& in, int kind, float q, const std::function<float(float)>& hz) { Line out(in.size()); Filter f; for (int pass = 0; pass < 2; pass++) for (size_t i = 0; i < in.size(); i++) out[i] = f.step(in[i], hz(float(i) / in.size()), q, kind); return out; }
static Line filtered(const Line& in, int kind, float q, float hz) { return filtered(in, kind, q, [=](float) { return hz; }); }
static Line hiss(size_t n, uint32_t seed) { Random rnd(seed); Line v(n); for (float& x : v) x = (rnd.unit() + rnd.unit() + rnd.unit()) * (2.f / 3) - 1; return v; }

/// The echo of a room, made from sixteen delays that feed each other. Their lengths wander slightly, so that no single note rings.
static void room(Stereo& s, float seconds, float damping, float wet, float dry = 1) {
  const int K = 16, len[K] = {1031, 1171, 1327, 1459, 1523, 1693, 1801, 1951, 2053, 2203, 2311, 2473, 2609, 2767, 2917, 3089}, size = 4096; std::vector<Line> d(K, Line(size, 0.f)); float soft[K] = {}, out[K], feed[K]; for (int k = 0; k < K; k++) feed[k] = std::pow(10.f, -3.f * len[k] / RATE / seconds);
  Stereo e(float(s.size()) / RATE); size_t clock = 0;
  for (int pass = 0; pass < 2; pass++) for (size_t i = 0; i < s.size(); i++, clock++) {
    float sum = 0, l = 0, r = 0, turn = TAU * float(i) / s.size();
    for (int k = 0; k < K; k++) { float back = len[k] + 7.f * std::sin(turn * (9 + k * 2) + k), whole = std::floor(back), part = back - whole; size_t at = clock + size * 4 - size_t(whole); float v = mix(d[k][at % size], d[k][(at - 1) % size], part); soft[k] += (v - soft[k]) * (1 - damping); out[k] = soft[k]; sum += out[k]; } sum *= 2.f / K;
    for (int k = 0; k < K; k++) { d[k][clock % size] = (k % 2 ? s.r[i] : s.l[i]) * 0.25f + (out[k] - sum) * feed[k]; (k % 2 ? r : l) += out[k] * (k & 2 ? -1 : 1); } e.l[i] = l; e.r[i] = r;
  }
  for (size_t i = 0; i < s.size(); i++) { s.l[i] = s.l[i] * dry + e.l[i] * wet; s.r[i] = s.r[i] * dry + e.r[i] * wet; }
}

/// Adds a sound that starts at one moment and may run past the end, back into the start.
static void place(Stereo& s, float when, float seconds, float pan, const std::function<float(float)>& wave) {
  size_t start = size_t(when * RATE), n = size_t(seconds * RATE); float a = (pan + 1) * 0.785398f, gl = std::cos(a), gr = std::sin(a);
  for (size_t i = 0; i < n; i++) { float v = wave(float(i) / RATE); size_t k = (start + i) % s.size(); s.l[k] += v * gl; s.r[k] += v * gr; }
}
static float bell(float t, float attack, float fade) { return (1 - std::exp(-t / attack)) * std::exp(-t / fade); }
static float note(float hz, float t) { return std::sin(TAU * hz * t); }

static Stereo evening() {  // wind in dry grass, and a few crickets a long way off
  Stereo s(32); size_t n = s.size();
  for (int side = 0; side < 2; side++) {
    Line& out = side ? s.r : s.l; auto gust = [=](float t) { float g = clampf(drift(std::fmod(t + side * 0.006f, 1.f), 11), 0, 1); return 0.30f + 0.70f * g * g; };
    Line air = filtered(filtered(hiss(n, 101 + side), 0, 0.7f, [=](float t) { return 260 + 420 * gust(t); }), 2, 0.7f, 90.f), grass = filtered(filtered(hiss(n, 201 + side), 1, 0.8f, [=](float t) { return 1900 + 900 * gust(t); }), 0, 0.7f, 4200.f), stir = filtered(hiss(n, 301 + side), 0, 0.7f, 9.f);
    for (size_t i = 0; i < n; i++) { float t = float(i) / n, g = gust(t); out[i] = air[i] * g * 1.5f + grass[i] * g * g * 0.34f * (0.65f + clampf(stir[i] * 9, -0.6f, 0.8f)); }
  }
  Stereo far(32); Random rnd(7); const float pitch[4] = {3720, 4040, 4310, 3890}, pan[4] = {-0.75f, 0.55f, 0.1f, 0.85f}, loud[4] = {0.030f, 0.022f, 0.014f, 0.018f};
  for (int c = 0; c < 4; c++) for (float t = rnd.range(0, 1.2f); t < 32; t += rnd.range(0.75f, 1.35f) + (rnd.unit() < 0.16f ? rnd.range(1.5f, 4.f) : 0)) { int beats = 3 + int(rnd.unit() * 2); float hz = pitch[c] * rnd.range(0.996f, 1.004f), v = loud[c] * rnd.range(0.7f, 1); for (int b = 0; b < beats; b++) place(far, t + b * 0.043f, 0.034f, pan[c], [=](float x) { float e = std::sin(3.14159f * x / 0.034f); return v * e * e * note(hz, x); }); }
  room(far, 1.5f, 0.45f, 0.9f, 0.45f); far.l = filtered(far.l, 0, 0.7f, 5200.f); far.r = filtered(far.r, 0, 0.7f, 5200.f); for (size_t i = 0; i < n; i++) { s.l[i] += far.l[i]; s.r[i] += far.r[i]; }
  return s;
}

static Stereo tunnel() {  // the hush of thick walls, breathing slowly, with the faintest patter of feet
  Stereo s(28); size_t n = s.size();
  for (int side = 0; side < 2; side++) {
    Line& out = side ? s.r : s.l; Line raw = hiss(n, 401 + side), deep = filtered(filtered(raw, 0, 0.7f, 210.f), 0, 0.7f, 260.f), d = filtered(raw, 1, 7.f, 73.42f), a = filtered(raw, 1, 9.f, 110.f), e = filtered(raw, 1, 14.f, 164.8f), air = filtered(hiss(n, 441 + side), 1, 0.8f, 380.f);  // small speakers can only play the air
    for (size_t i = 0; i < n; i++) { float t = float(i) / n; out[i] = deep[i] * 1.3f + d[i] * (0.9f + 0.7f * drift(t, 21)) + a[i] * (0.4f + 0.9f * drift(t, 22 + side)) + e[i] * 0.7f * drift(t, 25) + air[i] * (0.16f + 0.10f * drift(t, 27 + side)); }
  }
  Stereo feet(28); Random rnd(31); for (int k = 0; k < 300; k++) { float hz = rnd.range(700, 1500), v = 0.020f * rnd.range(0.25f, 1); place(feet, rnd.unit() * 28, 0.020f, rnd.range(-.9f, .9f), [=](float x) { return v * bell(x, 0.0012f, 0.004f) * note(hz, x); }); }
  room(feet, 0.8f, 0.5f, 0.8f, 0.6f); for (size_t i = 0; i < n; i++) { s.l[i] += feet.l[i]; s.r[i] += feet.r[i]; }
  room(s, 1.4f, 0.6f, 0.35f); return s;
}

static Stereo water() {  // a thin trickle somewhere in the dark
  Stereo s(26); Random rnd(51);
  for (int k = 0; k < 520; k++) { float hz = 420 * std::pow(3.4f, rnd.unit()), fade = 9.f / hz, v = 0.030f * rnd.range(0.2f, 1) * (0.35f + 0.65f * clampf(drift(float(k) / 520, 52), 0, 1)); place(s, 26.f * k / 520 + rnd.range(0, 0.05f), fade * 7, rnd.range(-0.1f, 0.75f), [=](float x) { return v * bell(x, 0.0016f, fade) * std::sin(TAU * hz * (x + 0.9f * x * x / (fade * 14))); }); }
  room(s, 2.6f, 0.35f, 1.0f, 0.5f); Line bed = filtered(hiss(s.size(), 61), 1, 0.8f, 180.f), top = filtered(hiss(s.size(), 62), 1, 0.7f, 620.f);
  for (size_t i = 0; i < s.size(); i++) { float t = float(i) / s.size(); s.l[i] += bed[i] * 0.10f + top[i] * 0.012f * (1 + drift(t, 63)); s.r[i] += bed[(i + 700) % s.size()] * 0.10f + top[(i + 900) % s.size()] * 0.012f * (1 + drift(t, 64)); }
  return s;
}

static Stereo shafts() {  // air moving across five openings, one note for each
  Stereo s(34); const float hz[5] = {146.83f, 220.f, 293.66f, 369.99f, 440.f}, loud[5] = {1.0f, 0.85f, 0.62f, 0.36f, 0.30f};
  for (int k = 0; k < 5; k++) {
    Line raw = hiss(s.size(), 500 + k), tone = filtered(filtered(raw, 1, 46.f, hz[k]), 1, 30.f, hz[k]), over = filtered(filtered(raw, 1, 50.f, hz[k] * 2), 1, 30.f, hz[k] * 2), breath = filtered(raw, 1, 1.2f, hz[k] * 3.1f); float pan = -0.8f + 0.4f * k, a = (pan + 1) * 0.785398f;
    for (size_t i = 0; i < s.size(); i++) { float t = float(i) / s.size(), swell = 0.5f - 0.5f * std::cos(TAU * ((k % 2 ? 2 : 1) * t + k * 0.21f)), v = loud[k] * (0.12f + 0.88f * swell * swell) * (tone[i] * 6.5f + over[i] * 1.1f + breath[i] * 0.035f); s.l[i] += v * std::cos(a); s.r[i] += v * std::sin(a); }
  }
  room(s, 3.2f, 0.4f, 0.7f, 0.7f); return s;
}

static float warm(float hz, float t) { return note(hz, t) + 0.28f * note(hz * 2, t) + 0.09f * note(hz * 3, t) + 0.03f * note(hz * 4, t); }
static Stereo garden() {  // two voices playing nearly the same thing, one on each side
  Stereo s(32); const float a[8] = {146.83f, 220.f, 293.66f, 220.f, 164.81f, 246.94f, 329.63f, 220.f}, b[8] = {146.83f, 220.f, 369.99f, 220.f, 164.81f, 246.94f, 293.66f, 220.f};
  for (int k = 0; k < 8; k++) { place(s, k * 4.f, 11, -0.55f, [=](float t) { return 0.10f * bell(t, 1.1f, 2.6f) * warm(a[k], t); }); place(s, k * 4.f + 1.55f, 11, 0.55f, [=](float t) { return 0.092f * bell(t, 1.1f, 2.6f) * warm(b[k] * 1.0022f, t); }); }
  room(s, 2.8f, 0.5f, 0.75f, 0.8f); return s;
}

static Stereo drawing() {  // single clear tones with a lot of space around them: an outline and no more
  Stereo s(30); Random rnd(81); const float tones[6] = {587.33f, 880.f, 659.26f, 739.99f, 440.f, 987.77f}; const int order[9] = {0, 1, 2, 4, 0, 3, 1, 2, 5};
  for (int k = 0; k < 9; k++) { float hz = tones[order[k]], v = 0.085f * std::pow(440 / hz, 0.7f); place(s, k * 30.f / 9 + rnd.range(0, 0.9f), 9, rnd.range(-.6f, .6f), [=](float t) { return v * bell(t, 0.045f, 1.7f) * (note(hz, t) + 0.10f * note(hz * 2.004f, t) * std::exp(-t * 2)); }); }
  for (size_t i = 0; i < s.size(); i++) { float t = float(i) / RATE, x = float(i) / s.size(), hold = 0.012f * (0.4f + drift(x, 83)); float cycles = std::round(220.f * 30) / 30, high = std::round(329.63f * 30) / 30; s.l[i] += hold * note(cycles, t); s.r[i] += hold * 0.8f * note(high, t); }
  room(s, 4.2f, 0.25f, 0.95f, 0.7f); return s;
}

/// Four drips, the chime for reaching a chamber, and a soft knock. Each has a four-second slot.
static Stereo cues() {
  Stereo s(24); const float drop[4] = {620, 760, 905, 540};
  for (int k = 0; k < 4; k++) { float hz = drop[k], pan = 0; place(s, k * 4 + 0.1f, 0.5f, pan, [=](float t) { float p = hz * t + hz * 0.16f * (t + 0.022f * std::exp(-t / 0.022f) - 0.022f); return 0.34f * bell(t, 0.0022f, 0.040f) * std::sin(TAU * p); }); float up = hz * 1.62f; place(s, k * 4 + 0.1f + 0.085f, 0.4f, pan, [=](float t) { return 0.11f * bell(t, 0.0020f, 0.026f) * std::sin(TAU * (up * t + up * 1.4f * t * t)); }); }
  place(s, 16.1f, 3.2f, -0.15f, [=](float t) { return 0.15f * bell(t, 0.030f, 0.95f) * warm(293.66f, t); }); place(s, 16.32f, 3.2f, 0.15f, [=](float t) { return 0.12f * bell(t, 0.030f, 1.05f) * warm(440.f, t); });
  place(s, 20.1f, 1.6f, 0, [=](float t) { float p = 46 * t + 26 * 0.06f * (1 - std::exp(-t / 0.06f)); return 0.62f * bell(t, 0.0045f, 0.17f) * std::sin(TAU * p) + 0.10f * bell(t, 0.004f, 0.05f) * note(147, t); });
  room(s, 1.9f, 0.35f, 0.42f); 
  // Close every slot gently, so no echo leaks into the next.
  for (size_t i = 0; i < s.size(); i++) { float t = std::fmod(float(i) / RATE, 4.f), k = smooth(0.02f, 0.09f, t) * smooth(3.95f, 3.1f, t); s.l[i] *= k; s.r[i] *= k; } return s;
}

static void save(const std::string& path, Stereo s, float rms, float extra) {
  for (Line* v : {&s.l, &s.r}) *v = filtered(filtered(*v, 2, 0.7f, 38.f), 0, 0.7f, 9000.f);
  double sum = 0; float peak = 0; for (size_t i = 0; i < s.size(); i++) { sum += s.l[i] * s.l[i] + s.r[i] * s.r[i]; peak = std::max({peak, std::fabs(s.l[i]), std::fabs(s.r[i])}); }
  float gain = rms > 0 ? rms / float(std::sqrt(sum / (2 * s.size()))) : 0.42f / peak; size_t n = s.size() + size_t(extra * RATE); std::vector<int16_t> pcm(n * 2);
  for (size_t i = 0; i < n; i++) { size_t k = i % s.size(); for (int c = 0; c < 2; c++) pcm[i * 2 + c] = int16_t(std::lround(std::tanh((c ? s.r : s.l)[k] * gain) * 32000)); }
  FILE* f = fopen(path.c_str(), "wb"); uint32_t data = uint32_t(pcm.size() * 2), v; uint16_t h; fwrite("RIFF", 1, 4, f); v = 36 + data; fwrite(&v, 4, 1, f); fwrite("WAVEfmt ", 1, 8, f); v = 16; fwrite(&v, 4, 1, f); h = 1; fwrite(&h, 2, 1, f); h = 2; fwrite(&h, 2, 1, f); v = RATE; fwrite(&v, 4, 1, f); v = RATE * 4; fwrite(&v, 4, 1, f); h = 4; fwrite(&h, 2, 1, f); h = 16; fwrite(&h, 2, 1, f); fwrite("data", 1, 4, f); fwrite(&data, 4, 1, f); fwrite(pcm.data(), 2, pcm.size(), f); fclose(f);
  printf("%-10s %5.1f s  peak %.2f\n", path.substr(path.rfind('/') + 1).c_str(), float(s.size()) / RATE, std::tanh(peak * gain));
}

int main(int argc, char** argv) {
  if (argc < 2) { fprintf(stderr, "usage: sound <output folder>\n"); return 1; } const std::string out = std::string(argv[1]) + "/";
  // The extra two seconds repeat the start, so that the browser can loop from any point inside them.
  save(out + "evening.wav", evening(), 0.050f, 2); save(out + "tunnel.wav", tunnel(), 0.060f, 2); save(out + "water.wav", water(), 0.036f, 2); save(out + "shafts.wav", shafts(), 0.044f, 2);
  save(out + "garden.wav", garden(), 0.046f, 2); save(out + "drawing.wav", drawing(), 0.036f, 2); save(out + "cues.wav", cues(), 0, 0);
}
