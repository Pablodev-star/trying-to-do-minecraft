// GLSL library of the "shaders" renderer: noise, atmosphere, sun shadows, voxel ray tracing,
// blocky volumetric clouds, water waves and the physically based surface model.
// Every chunk below is plain GLSL ES 3.00 shared by the materials and passes of gfx.js.
export const CLOUD_BASE = 192, CLOUD_THICK = 11;

export const COMMON = /* glsl */`
precision highp sampler3D;
#define PI 3.14159265
uniform sampler2D map, hdAlb, hdNrm, tileLut, shadowMap, skyLut, cloudMap, blockLut, biomeLut;
uniform sampler3D vox, voxOcc, noise3;
uniform vec3 sunDir, sunE, skyAmb, cameraPos, heldLight, fogColor;
uniform vec4 voxInfo;            // centre x, centre z, radius, texture size
uniform float time, rain, hasSky, cloudDrift, cloudOn, frame, ambient, underwater, shadowRange, eyeSky, fogFar;
uniform mat4 shadowMatrix;
const vec3 TORCH = vec3(2.6, 1.6, 0.82);
float sq(float x){ return x * x; }
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float n3(vec3 p){ return textureLod(noise3, p / 32.0, 0.0).r; }
float fbm3(vec3 p){ return n3(p) * 0.55 + n3(p * 2.03 + 7.1) * 0.28 + n3(p * 4.1 + 3.7) * 0.17; }
`;

// ---------------------------------------------------------------- sky
export const SKY = /* glsl */`
vec3 skyTex(vec3 d){
  float e = asin(clamp(d.y, -1.0, 1.0));
  return textureLod(skyLut, vec2(atan(d.z, d.x) / (2.0 * PI) + 0.5, 0.5 + 0.5 * sign(e) * sqrt(abs(e) / (0.5 * PI))), 0.0).rgb;
}
float cloudCell(vec2 xz){ return textureLod(cloudMap, (xz - vec2(cloudDrift, 0.0)) / (12.0 * 256.0), 0.0).r; }
// soft shadow of the cloud layer on the ground
float cloudShade(vec3 p){
  if (cloudOn < 0.5 || p.y > ${CLOUD_BASE.toFixed(1)}) return 1.0;
  float t = (${(CLOUD_BASE + 5).toFixed(1)} - p.y) / max(sunDir.y, 0.08);
  return 1.0 - 0.72 * max(smoothstep(0.25, 0.75, cloudCell(p.xz + sunDir.xz * t)), rain * 0.9);
}
`;

// ---------------------------------------------------------------- sun shadows
export const SHADOW = /* glsl */`
// the shadow map is denser near the player
vec2 warp(vec2 p){ return p / (length(p) * 0.86 + 0.14); }
float shadowTap(vec3 c){ vec2 u = warp(c.xy) * 0.5 + 0.5; return c.z * 0.5 + 0.5 > textureLod(shadowMap, u, 0.0).r ? 0.0 : 1.0; }
// one hard tap: used by the ray tracer and the light shafts. skyL decides outside the map
float shadowFast(vec3 wp, float skyL){
  vec3 c = (shadowMatrix * vec4(wp, 1.0)).xyz;
  if (dot(c.xy, c.xy) > 0.94) return smoothstep(0.7, 0.95, skyL);
  c.z -= 0.0008; return shadowTap(c);
}
// percentage closer soft shadows: sharp at the contact, blurry far from the caster
float shadowSoft(vec3 wp, vec3 n, float dith, float skyL){
  vec3 c0 = (shadowMatrix * vec4(wp, 1.0)).xyz;
  float l = length(c0.xy), edge = smoothstep(0.85, 0.97, l), far = smoothstep(0.75, 0.95, skyL);
  if (l > 0.97) return far;
  vec3 c = (shadowMatrix * vec4(wp + n * (0.025 + 0.16 * l), 1.0)).xyz;
  c.z -= 0.0002 + 0.0012 * l;
  float z = c.z * 0.5 + 0.5, a0 = dith * 6.2831853, R = 0.05;
#if Q >= 2
  float bl = 0.0, bn = 0.0;
  for (int i = 0; i < 6; i++) {
    float a = a0 + float(i) * 2.399963; vec2 o = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / 6.0) * 0.55 / shadowRange;
    float d = textureLod(shadowMap, warp(c.xy + o) * 0.5 + 0.5, 0.0).r;
    if (d < z - 0.0001) { bl += d; bn += 1.0; }
  }
  if (bn < 0.5) return mix(1.0, far, edge);
  R = clamp((z - bl / bn) * 499.0 * 0.022, 0.018, 0.5);
#endif
  float s = 0.0;
  const int N = Q >= 3 ? 16 : Q == 2 ? 10 : 6;
  for (int i = 0; i < N; i++) {
    float a = a0 + float(i) * 2.399963; vec2 o = vec2(cos(a), sin(a)) * sqrt((float(i) + 0.5) / float(N)) * R / shadowRange;
    s += shadowTap(vec3(c.xy + o, c.z));
  }
  return mix(s / float(N), far, edge);
}
`;

// ---------------------------------------------------------------- voxel world + ray tracing
export const VOXEL = /* glsl */`
#define VMIN -64
#define VMAX 192
ivec3 vcell(ivec3 c){ int s = int(voxInfo.w); return ivec3(((c.x % s) + s) % s, ((c.z % s) + s) % s, c.y - VMIN); }
vec4 voxAt(ivec3 c){ return texelFetch(vox, vcell(c), 0); }
int voxId(vec4 v){ return int(v.r * 255.0 + 0.5) + (int(v.g * 255.0 + 0.5) & 3) * 256; }
bool voxIn(ivec3 c){ return c.y >= VMIN && c.y < VMAX && max(abs(float(c.x) - voxInfo.x), abs(float(c.z) - voxInfo.y)) < voxInfo.z; }
vec2 voxLt(vec4 v){ float b = floor(v.b * 255.0 + 0.5), s = floor(b / 16.0); return vec2(s, b - s * 16.0) / 15.0; }
// smooth light level at any point (mobs, items, fog)
vec2 lightAt(vec3 p){
  vec3 q = p - 0.5; ivec3 i = ivec3(floor(q)); vec3 f = q - vec3(i); vec2 s = vec2(0.0); float w = 1e-4;
  for (int k = 0; k < 8; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    if (!voxIn(i + o)) continue;
    vec4 v = voxAt(i + o); if (v.b == 0.0 && v.r + v.g > 0.0) continue;
    vec3 a = mix(1.0 - f, f, vec3(o)); float ww = a.x * a.y * a.z; s += voxLt(v) * ww; w += ww;
  }
  return w < 0.01 ? vec2(hasSky, 0.0) : s / w;
}
bool isWater(vec3 p){ ivec3 c = ivec3(floor(p)); return voxIn(c) && (int(voxAt(c).g * 255.0 + 0.5) & 32) != 0; }

struct Hit { bool ok; ivec3 cell; vec3 n; float t; int id; vec2 light; vec4 v; vec2 lastLight; };
// two level grid walk: skips empty 8x8x8 bricks, then visits blocks one by one
Hit trace(vec3 ro, vec3 rd, float maxT, int steps){
  Hit h; h.ok = false; h.t = 0.0; h.n = vec3(0.0); h.id = 0; h.light = vec2(1.0, 0.0); h.lastLight = vec2(hasSky, 0.0); h.v = vec4(0.0);
  rd += vec3(equal(rd, vec3(0.0))) * 1e-5;
  vec3 inv = 1.0 / rd; ivec3 st = ivec3(sign(rd)); vec3 pos = step(0.0, rd);
  ivec3 c = ivec3(floor(ro)), first = c; float t = 0.0; int ax = 1; int s = int(voxInfo.w) / 8;
  vec2 light = vec2(hasSky, 0.0);
  for (int i = 0; i < steps; i++) {
    if (c.y >= VMAX && st.y < 0) { // jump down to the top of the world
      t = (float(VMAX) - ro.y) * inv.y; vec3 p = ro + rd * t; c = ivec3(floor(p)); c.y = VMAX - 1; ax = 1;
    }
    if (!voxIn(c) || t > maxT) break;
    ivec3 b = c >> 3;
    float occ = texelFetch(voxOcc, ivec3(((b.x % s) + s) % s, ((b.z % s) + s) % s, b.y + 8), 0).r;
    vec3 lo = vec3(c); float sz = 1.0;
    if (occ == 0.0) { lo = vec3(b * 8); sz = 8.0; light = vec2(hasSky, 0.0); }
    else {
      vec4 v = voxAt(c); int fl = int(v.g * 255.0 + 0.5);
      if ((fl & 4) != 0 && c != first) {
        bool hit = true; vec3 n = vec3(0.0); if (ax == 0) n.x = -float(st.x); else if (ax == 1) n.y = -float(st.y); else n.z = -float(st.z);
        float th = t;
        if ((fl & 24) != 0) { // half blocks
          float yl = float(c.y) + ((fl & 16) != 0 ? 0.5 : 0.0), yh = yl + 0.5, y = ro.y + rd.y * t;
          if (y < yl || y > yh) {
            float ty = ((y > yh ? yh : yl) - ro.y) * inv.y; vec3 q = ro + rd * ty;
            hit = ty > t && all(greaterThanEqual(q.xz, vec2(c.xz))) && all(lessThanEqual(q.xz, vec2(c.xz) + 1.0));
            th = ty; n = vec3(0.0, y > yh ? 1.0 : -1.0, 0.0);
          }
          if (hit) light = voxLt(v);
        }
        if (hit) { h.ok = true; h.cell = c; h.n = n; h.t = th; h.id = voxId(v); h.v = v; h.light = light; h.lastLight = light; return h; }
      }
      if ((fl & 4) == 0) light = voxLt(v);
    }
    vec3 tm = (lo + pos * sz - ro) * inv;
    if (tm.x < tm.y && tm.x < tm.z) { ax = 0; t = tm.x; } else if (tm.y < tm.z) { ax = 1; t = tm.y; } else { ax = 2; t = tm.z; }
    if (sz > 1.0) {
      vec3 p = clamp(ro + rd * t, lo + 1e-3, lo + 7.999); c = ivec3(floor(p));
      if (ax == 0) c.x = st.x > 0 ? int(lo.x) + 8 : int(lo.x) - 1; else if (ax == 1) c.y = st.y > 0 ? int(lo.y) + 8 : int(lo.y) - 1; else c.z = st.z > 0 ? int(lo.z) + 8 : int(lo.z) - 1;
    } else { if (ax == 0) c.x += st.x; else if (ax == 1) c.y += st.y; else c.z += st.z; }
  }
  h.t = min(t, maxT); h.lastLight = light;
  return h;
}
vec3 biomeTint(vec4 v, float kind){ return texelFetch(biomeLut, ivec2(int(v.a * 255.0 + 0.5), int(kind) - 1), 0).rgb; }
vec3 torchLight(float b){ return TORCH * (b * b * b * 0.85 + b * 0.05 * step(0.01, b)); }
// light leaving the surface a ray has hit; the flood-filled light levels stand in for further bounces
vec3 shadeHit(Hit h, vec3 p, bool detail){
  vec4 a0 = texelFetch(blockLut, ivec2(h.id, 0), 0), a1 = texelFetch(blockLut, ivec2(h.id, 1), 0), a2 = texelFetch(blockLut, ivec2(h.id, 2), 0), a3 = texelFetch(blockLut, ivec2(h.id, 3), 0);
  bool top = h.n.y > 0.5; vec3 alb = top ? a1.rgb : a0.rgb;
  if (detail) {
    vec3 f = clamp(p - vec3(h.cell), 0.0, 0.999); vec2 u = h.n.x != 0.0 ? vec2(h.n.x > 0.0 ? 1.0 - f.z : f.z, 1.0 - f.y) : h.n.y != 0.0 ? f.xz : vec2(h.n.z > 0.0 ? f.x : 1.0 - f.x, 1.0 - f.y);
    int tl = int((top ? a2.x : h.n.y < -0.5 ? a2.z : a2.y) + 0.5);
    vec4 tx = texelFetch(map, ivec2(tl % 32, tl / 32) * 16 + ivec2(min(u, 0.999) * 16.0), 0);
    alb = tx.rgb * a3.rgb * (tx.a < 0.5 ? 0.35 : 1.0);
  }
  if (a2.w > 0.5 && (a2.w > 1.5 || top)) alb *= biomeTint(h.v, max(a2.w - 0.0, 1.0));
  float sk = h.light.x * h.light.x, nl = max(dot(h.n, sunDir), 0.0);
  vec3 e = skyAmb * sk * (0.75 + 0.25 * h.n.y) + torchLight(h.light.y) + vec3(0.006) + ambient * 0.4;
  if (nl > 0.0 && h.light.x > 0.05) e += sunE * nl * shadowFast(p + h.n * 0.06, h.light.x) * cloudShade(p);
  return alb * e + alb * a1.w;
}
`;

// ---------------------------------------------------------------- water
export const WATER = /* glsl */`
// sum of sharpened waves dragging each other (height derivative -> normal)
vec3 waveNormal(vec2 p, float amp, int n){
  vec2 d = vec2(0.0), q = p; float a = 1.0, f = 0.5, s = 0.0, an = 0.6;
  for (int i = 0; i < n; i++) {
    vec2 dir = vec2(cos(an), sin(an)); float x = dot(dir, q) * f + time * (1.0 + 0.16 * float(i));
    float w = exp(sin(x) - 1.0), dx = w * cos(x);
    q -= dir * dx * a * 0.35; d += dir * dx * f * a; s += a; a *= 0.74; f *= 1.2; an += 2.399963;
  }
  return normalize(vec3(-d.x * amp / s, 1.0, -d.y * amp / s));
}
float caustic(vec2 p){
  p = mod(p * 0.8, 6.2831853) - 250.0; vec2 i = p; float c = 1.0;
  for (int n = 0; n < 4; n++) {
    float t = time * 0.55 * (1.0 - 3.5 / float(n + 1));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / 0.005), p.y / (cos(i.y + t) / 0.005)));
  }
  c = 1.17 - pow(c / 4.0, 1.4);
  return pow(abs(c), 8.0);
}
vec3 waterAbs(vec3 tint, float d){ return exp(-(vec3(0.42, 0.115, 0.085) + (1.0 - tint) * 0.07) * d); }
`;

// ---------------------------------------------------------------- surface model
export const BRDF = /* glsl */`
float ggx(vec3 n, vec3 v, vec3 l, float r, vec3 f0, out vec3 F){
  float a = max(r * r, 0.003); vec3 h = normalize(v + l);
  float nh = max(dot(n, h), 0.0), nl = max(dot(n, l), 0.0), nv = max(dot(n, v), 0.02), vh = max(dot(v, h), 0.0);
  float d = nh * nh * (a * a - 1.0) + 1.0, D = a * a / (PI * d * d), k = a * 0.5;
  F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  return D * nl / (4.0 * (nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
}
`;

// ---------------------------------------------------------------- blocky volumetric clouds
export const CLOUDS = /* glsl */`
const float CB = ${CLOUD_BASE.toFixed(1)}, CT = ${CLOUD_THICK.toFixed(1)};
// p already without drift. The silhouette follows the 12-block cells; noise eats the borders
float cloudDen(vec3 p, bool fine){
  float y = p.y - CB; if (y < 0.0 || y > CT) return 0.0;
  vec2 c = p.xz / 12.0 - 0.5, i = floor(c), f = smoothstep(0.34, 0.66, c - i);
  vec2 m = textureLod(cloudMap, (i + 0.5 + f) / 256.0, 0.0).rg;
  m.r = max(m.r, smoothstep(0.35, 0.9, rain)); // overcast when it rains
  if (m.r < 0.03) return 0.0;
  float h = y / (CT * (0.55 + 0.45 * m.g)); if (h > 1.0) return 0.0;
  float body = m.r * smoothstep(0.0, 0.16, h) * smoothstep(1.0, 0.72, h);
  float n = n3(p * vec3(0.55, 0.8, 0.55)); if (fine) n = n * 0.62 + n3(p * 1.7 + 4.0) * 0.38;
  return clamp((body - 0.22 - (1.0 - n) * 0.62) * 2.6 + body * 0.35, 0.0, 1.0) * step(0.12, body);
}
float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(1.0 + g2 - 2.0 * g * c, 1.5)); }
vec4 marchClouds(vec3 ro, vec3 rd, float maxT, float dith, int steps){
  vec4 res = vec4(0.0, 0.0, 0.0, 1.0); if (cloudOn < 0.5) return res;
  float a = (CB - ro.y) / rd.y, b = (CB + CT - ro.y) / rd.y, t0 = max(min(a, b), 0.0), t1 = min(max(a, b), min(maxT, 1300.0));
  if (abs(rd.y) < 1e-4) { if (ro.y < CB || ro.y > CB + CT) return res; t0 = 0.0; t1 = min(maxT, 400.0); }
  if (t1 <= t0) return res;
  ro.x -= cloudDrift;
  float dt = min((t1 - t0) / float(steps), 9.0), mu = dot(rd, sunDir), t = t0 + dt * dith;
  float ph = mix(hg(mu, 0.72), hg(mu, -0.18), 0.45) * 5.0 + 0.55;
  float tw = 0.0, ts = 0.0;
  for (int i = 0; i < steps; i++) {
    if (t > t1) break;
    vec3 p = ro + rd * t; float d = cloudDen(p, true);
    if (d > 0.01) {
      float od = 0.0;
      for (int k = 0; k < 4; k++) { float s = 1.0 + float(k) * 2.6; od += cloudDen(p + sunDir * s, false) * (1.4 + float(k) * 0.7); }
      float beer = exp(-od * 0.42) * 0.62 + exp(-od * 0.07) * 0.38, hh = (p.y - CB) / CT;
      vec3 L = sunE * beer * ph * 0.55 * (1.0 - 0.45 * exp(-d * 6.0)) + skyAmb * (0.95 + 0.6 * hh) * (1.0 - rain * 0.3 * (1.0 - n3(p * 0.09) * 1.1));
      float tr = exp(-d * dt * 0.55), w = res.a * (1.0 - tr);
      res.rgb += L * w; res.a *= tr; ts += t * w; tw += w;
      if (res.a < 0.02) { res.a = 0.0; break; }
    }
    t += dt;
  }
  if (tw > 0.0) { // melt into the horizon
    float dist = ts / tw, f = exp(-sq(dist / 620.0)); vec3 hz = skyTex(normalize(vec3(rd.x, max(rd.y, 0.02), rd.z)));
    res.rgb = mix(hz * (1.0 - res.a), res.rgb, f);
    float fo = 1.0 - smoothstep(700.0, 1250.0, dist); res.rgb *= fo; res.a = mix(1.0, res.a, fo);
  }
  return res;
}
// cheap flat version for reflections
vec3 cloudsFlat(vec3 ro, vec3 rd, vec3 bg){
  if (cloudOn < 0.5 || rd.y < 0.03 || ro.y > CB) return bg;
  float t = (CB + 2.0 - ro.y) / rd.y; float m = smoothstep(0.35, 0.65, cloudCell(ro.xz + rd.xz * t));
  vec3 c = sunE * (0.32 + 0.9 * hg(dot(rd, sunDir), 0.6)) + skyAmb * 0.85;
  return mix(bg, c, max(m, rain * 0.9) * 0.92 * exp(-sq(t / 620.0)));
}
`;
