// Materials of the "shaders" renderer: terrain (opaque + water/glass), depth passes, the HD
// texture bake and the patch that lights mobs and items with the same sun, shadows and lamps.
import { FIRE_GLSL } from './shaders.js';
import { COMMON, SKY, SHADOW, VOXEL, WATER, BRDF, CLOUDS } from './gfxglsl.js';

const defs = (q) => `#define Q ${q}\n`;

// ---------------------------------------------------------------- terrain
const TERRAIN_VERT = (pass) => /* glsl */`
attribute vec4 light; attribute vec4 color;
uniform float time, rain; uniform mat4 shadowMatrix;
varying vec2 vUv; varying vec2 vLight; varying vec4 vColor; varying vec3 vWorldPos; varying vec3 vNormal; varying float vMat; varying float vViewZ;
void main(){
  float mat = floor(light.z * 255.0 + 0.5), m = mat == 2.0 ? 2.0 * light.w : mat;
  vUv = uv; vLight = light.xy; vec3 tn = pow(color.rgb, vec3(1.5)); vColor = vec4(mix(vec3(dot(tn, vec3(0.3, 0.6, 0.1))), tn, 0.8) * mix(vec3(1.0), vec3(1.08, 1.0, 0.8), step(color.r + 0.02, color.g)), color.a); vMat = mat; vNormal = normal;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float wind = 1.0 + rain * 1.5, gust = 0.6 + 0.4 * sin(time * 0.5 + wp.x * 0.05 + wp.z * 0.03);
  if (m > 0.5 && m < 1.5) {
    wp.x += sin(time * 1.7 + wp.x * 0.6 + wp.y * 0.4) * 0.04 * wind * gust; wp.z += cos(time * 1.3 + wp.z * 0.6 + wp.y * 0.3) * 0.04 * wind * gust;
  } else if (m > 1.5 && m < 2.5) {
    wp.x += (sin(time * 2.1 + wp.x * 0.9 + wp.z * 0.4) * 0.09 + 0.05 * gust) * wind; wp.z += cos(time * 1.8 + wp.z * 0.9 + wp.x * 0.3) * 0.07 * wind * gust;
  } else if (m > 2.5 && m < 3.5 && fract(position.y + 0.001) > 0.05) {
    wp.y += (sin(time * 1.3 + wp.x * 0.8 + wp.z * 0.3) + cos(time * 1.05 + wp.z * 0.7 - wp.x * 0.2)) * 0.028 - 0.03;
  }
  vWorldPos = wp.xyz;
${pass === 'shadow' ? `  gl_Position = shadowMatrix * wp; gl_Position.xy /= length(gl_Position.xy) * 0.86 + 0.14;`
    : `  vec4 mv = viewMatrix * wp; vViewZ = -mv.z; gl_Position = projectionMatrix * mv;`}
}`;

export const shadowVert = TERRAIN_VERT('shadow');
export const shadowFrag = /* glsl */`
uniform sampler2D map; varying vec2 vUv; varying float vMat;
void main(){ if (vMat > 5.5 && vMat < 7.5) discard; if (textureLod(map, vUv, 0.0).a < 0.5) discard; gl_FragColor = vec4(1.0); }`;
export const entityShadowVert = /* glsl */`uniform mat4 shadowMatrix;
void main(){ gl_Position = shadowMatrix * modelMatrix * vec4(position, 1.0); gl_Position.xy /= length(gl_Position.xy) * 0.86 + 0.14; }`;

export const geoVert = TERRAIN_VERT('geo');
export const geoFrag = /* glsl */`
uniform sampler2D map; varying vec2 vUv; varying vec2 vLight; varying vec3 vNormal; varying float vMat;
void main(){
  if (vMat > 5.5 && vMat < 7.5) discard; if (textureLod(map, vUv, 0.0).a < 0.5) discard;
  gl_FragColor = vec4(normalize(vNormal) * 0.5 + 0.5, vMat > 1.5 && vMat < 2.5 ? 0.0 : 0.25 + vLight.x * 0.75);
}`;

const SURFACE = /* glsl */`
varying vec2 vUv; varying vec2 vLight; varying vec4 vColor; varying vec3 vWorldPos; varying vec3 vNormal; varying float vMat; varying float vViewZ;
uniform mat4 viewProj;
${FIRE_GLSL}
// tangent frame of the texture on this face
void tangents(vec3 n, out vec3 T, out vec3 B){
  vec3 a = dFdx(vWorldPos - cameraPos), b = dFdy(vWorldPos - cameraPos); vec2 u = dFdx(vUv), v = dFdy(vUv);
  float s = u.x * v.y - u.y * v.x; s = s < 0.0 ? -1.0 : 1.0;
  T = (a * v.y - b * u.y) * s; B = (b * u.x - a * v.x) * s;
  T = normalize(T - n * dot(n, T) + 1e-7); B = normalize(B - n * dot(n, B) + 1e-7);
}
vec2 atlasUv(vec2 tile, vec2 loc, float lod){ float h = 0.5 * exp2(lod) / 64.0; return (tile + clamp(loc, h, 1.0 - h)) / 32.0; }
// light of the lamp in the player's hand
vec3 held(vec3 p, vec3 n){ vec3 d = cameraPos - vec3(0.0, 0.3, 0.0) - p; float l = length(d); return heldLight * sq(max(0.0, 1.0 - l / 13.0)) * (0.35 + 0.65 * max(dot(n, d / max(l, 1e-3)), 0.0)); }
`;

export const opaqueFrag = (q) => defs(q) + COMMON + SKY + SHADOW + VOXEL + WATER + BRDF + CLOUDS + SURFACE + /* glsl */`
uniform sampler2D giTex, giGeo; uniform vec2 giSize; uniform float giOn;
// ray traced light, upsampled without crossing edges
vec4 readGI(vec3 n){
  vec2 p = gl_FragCoord.xy * 0.5 - 0.5, i = floor(p), f = p - i; vec3 s = vec3(0.0), s2 = vec3(0.0); float w = 1e-5, w2 = 1e-5;
  for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k & 1), float(k >> 1)); ivec2 c = ivec2(clamp(i + o, vec2(0.0), giSize - 1.0));
    vec4 g = texelFetch(giTex, c, 0); vec4 ge = texelFetch(giGeo, c, 0);
    float bw = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) + 0.01;
    bw *= exp(-abs(g.a - vViewZ) * 12.0 / (0.5 + vViewZ * 0.15)); s2 += g.rgb * bw; w2 += bw;   // same place
    bw *= ge.a < 0.01 ? 0.3 : pow(max(dot(ge.rgb * 2.0 - 1.0, n), 0.0), 8.0); s += g.rgb * bw; w += bw; // same surface
  }
  return vec4(mix(s2 / w2, s / w, clamp(w * 60.0 - 0.01, 0.0, 1.0)), clamp(w2 * 60.0 - 0.01, 0.0, 1.0));
}
void main(){
  vec3 V = cameraPos - vWorldPos; float dist = length(V); V /= dist;
  vec3 n = normalize(vNormal);
  if (vMat > 5.5 && vMat < 7.5) {   // fire
    vec2 cell = floor(vWorldPos.xz + 0.5);
    vec4 t = flame(fract(vUv.x * 64.0), vWorldPos.y - floor(vWorldPos.y - 0.002), fHash(cell) * 10.0 + mod(floor(vUv.x * 64.0), 2.0), vMat > 6.5 ? 1.0 : 0.0, time);
    if (t.a < 0.5) discard;
    gl_FragColor = vec4(t.rgb * t.rgb * 5.5, 1.0); return;
  }
  bool plant = vMat > 1.5 && vMat < 2.5, leaf = vMat > 0.5 && vMat < 1.5;
  vec2 tile = floor(vUv * 32.0 + 1e-4), loc = vUv * 32.0 - tile;
  vec2 gx = dFdx(vUv) * 2048.0, gy = dFdy(vUv) * 2048.0;
  float lod = clamp(0.5 * log2(max(dot(gx, gx), dot(gy, gy)) + 1e-6) - 0.35, 0.0, 4.0);
  vec4 li = texelFetch(tileLut, ivec2(tile), 0);
  int cls = int(li.r * 16.0 + 0.5);
  vec3 T, B; tangents(n, T, B);
  if (vMat > 3.5 && vMat < 4.5) {   // lava: dark crust drifting over a bright melt
    vec3 q = vWorldPos * 0.9 + vec3(time * 0.06, 0.0, time * 0.04); if (abs(n.y) < 0.5) q.y += time * 0.6;
    float a = fbm3(q * 2.2), b = fbm3(q * 4.6 + a * 5.0 - vec3(0.0, time * 0.11, 0.0));
    float hot = smoothstep(0.62, 0.3, abs(b - 0.5) * 2.4 + a * 0.45);
    vec3 c = mix(vec3(0.16, 0.022, 0.006), mix(vec3(2.6, 0.42, 0.04), vec3(7.5, 2.9, 0.55), hot * hot), hot);
    c += vec3(0.5, 0.06, 0.0) * (0.6 + 0.4 * sin(time * 0.7 + vWorldPos.x * 0.3));
    gl_FragColor = vec4(c, 1.0); return;
  }
#if Q >= 3
  if (dist < 22.0 && !plant && cls != 0 && cls != 7) {   // parallax relief
    vec3 vt = vec3(dot(V, T), dot(V, B), max(dot(V, n), 0.18)); float fade = 1.0 - smoothstep(12.0, 22.0, dist);
    vec2 stp = -vt.xy / vt.z * (0.055 * fade) / 14.0; vec2 u = loc; float d = 0.0, prev = 0.0;
    for (int i = 0; i < 14; i++) {
      float h = 1.0 - textureLod(hdNrm, atlasUv(tile, fract(u), lod), lod).b;
      if (d >= h) { float k = clamp((d - h) / max(1.0 / 14.0 + (h - prev) * -1.0 + (d - h), 1e-3), 0.0, 1.0); u -= stp * k * 0.5; break; }
      prev = h; d += 1.0 / 14.0; u += stp;
    }
    if (all(greaterThan(u, vec2(0.0))) && all(lessThan(u, vec2(1.0)))) loc = u; else if (cls != 4) loc = clamp(u, 0.0, 0.999);
  }
#endif
  vec2 auv = atlasUv(tile, loc, lod);
  vec4 tx = textureLod(hdAlb, auv, lod);
  if (tx.a * (1.0 + lod * 0.22) < 0.5) discard;
  vec3 texc = tx.rgb * tx.rgb, alb = texc * vColor.rgb;
  vec4 nt = textureLod(hdNrm, auv, lod);
  float smth = nt.a, metal = li.g, hgt = nt.b;
  float nfade = 1.0 - smoothstep(24.0, 90.0, dist) * 0.75;
  vec2 nxy = (nt.rg * 2.0 - 1.0) * nfade; vec3 N = plant ? n : normalize(T * nxy.x + B * nxy.y + n * sqrt(max(0.05, 1.0 - dot(nxy, nxy))));
  if (dot(N, V) < 0.0 && !plant && !leaf) N = normalize(N - V * dot(N, V) * 1.02);
  if (dist < 14.0 && cls != 6 && cls != 7 && cls != 13) {   // grain finer than the texture, only up close
    vec3 q = vWorldPos * (cls == 4 ? vec3(38.0, 30.0, 38.0) : cls == 5 ? vec3(46.0, 9.0, 46.0) : cls == 12 ? vec3(12.0, 52.0, 12.0) : vec3(44.0));
    float k = 1.0 - smoothstep(5.0, 14.0, dist), g = n3(q) * 0.6 + n3(q * 2.3 + 5.0) * 0.4, gx2 = n3(q + vec3(0.6, 0.0, 0.0)) - n3(q), gz2 = n3(q + vec3(0.0, 0.6, 0.6)) - n3(q);
    float am = cls == 8 || cls == 4 ? 0.75 : cls == 11 ? 0.12 : 0.55;
    alb *= 1.0 + (g - 0.5) * am * k; if (!plant) N = normalize(N - (T * gx2 + B * gz2) * 0.55 * k * am);
  }
  float sky = vLight.x, sky2 = sky * sky, blk = vLight.y, dith = ign(gl_FragCoord.xy);

  bool sub = false;
#if Q >= 1
  sub = dist < voxInfo.z && isWater(vWorldPos + n * 0.4);
#endif
  // rain: soaked ground, puddles with ripples
  float wet = 0.0;
  if (rain > 0.01 && sky > 0.85 && n.y > -0.2 && !sub) {
    wet = rain * smoothstep(0.85, 0.97, sky) * (cls == 11 ? 0.2 : 1.0);
    float pud = n.y > 0.5 && !plant && !leaf ? smoothstep(0.5, 0.64, fbm3(vec3(vWorldPos.xz * 0.32, 3.0)) + (0.5 - hgt) * 0.16) * wet : 0.0;
    alb *= mix(1.0, 0.62, wet * (1.0 - metal)); smth = mix(smth, 0.55, wet * 0.7);
    vec2 rp = vWorldPos.xz * 2.2, rc = floor(rp); float rt = fract(time * 1.4 + hash12(rc)); vec2 rd = fract(rp) - 0.5 - (vec2(hash12(rc + 3.1), hash12(rc + 9.7)) - 0.5) * 0.5;
    float ring = sin((length(rd) - rt * 0.5) * 42.0) * smoothstep(0.09, 0.0, abs(length(rd) - rt * 0.5)) * (1.0 - rt);
    vec3 pn = normalize(vec3(rd.x * ring * 1.3, 1.0, rd.y * ring * 1.3)); N = normalize(mix(N, pn, pud)); smth = mix(smth, 0.97, pud);
  }
  vec3 f0 = mix(vec3(0.04), alb, metal); vec3 diff = alb * (1.0 - metal);

  // sun
  vec3 L = sunDir; float ndl = dot(N, L), gnl = dot(n, L);
  if (plant) ndl = 0.62 + 0.25 * L.y; else if (leaf) ndl = 0.25 + 0.75 * max(ndl, 0.0);
  vec3 sun = vec3(0.0); float sh = 0.0;
  if (hasSky > 0.5 && (ndl > 0.0 || leaf) && sky > 0.02) {
    sh = (gnl > 0.0 || plant || leaf ? shadowSoft(vWorldPos, plant || leaf ? L : n, dith, sky) : 0.0) * cloudShade(vWorldPos) * smoothstep(0.0, 0.2, sky);
    if (sub) sh *= 0.25 + 1.9 * caustic(vWorldPos.xz + L.xz * vWorldPos.y);
    sun = sunE * max(ndl, 0.0) * sh;
    if (plant || leaf) sun += sunE * sh * vec3(0.9, 1.0, 0.45) * pow(max(dot(-V, L), 0.0), 5.0) * 0.6;   // light through the leaf
  }
  // ambient: ray traced if available, flood-filled light levels otherwise
  float ao = vColor.a; ao *= mix(1.0, 0.55 + 0.45 * smoothstep(0.1, 0.55, hgt), nfade);
  vec3 hemi = skyAmb * (0.68 + 0.32 * N.y) + sunE * 0.045 * max(0.0, 1.0 - N.y) * L.y;
  vec3 amb = hemi * sky2 * ao;
#if Q >= 2
  if (giOn > 0.5) { vec4 g = readGI(n); vec3 gi = g.rgb * mix(1.0, ao, 0.45) * (0.9 + 0.1 * N.y); amb = mix(amb, gi, g.a * (1.0 - smoothstep(voxInfo.z * 0.75, voxInfo.z, dist))); }
#endif
  amb += (vec3(0.0045, 0.005, 0.0065) + ambient * vec3(0.42, 0.4, 0.44)) * ao;
  float flick = 0.95 + 0.05 * fNoise(vec2(time * 6.0, floor(vWorldPos.x * 0.25) + floor(vWorldPos.z * 0.25) * 7.0));
  vec3 lamp = torchLight(blk) * flick * mix(ao, 1.0, blk * 0.5) + held(vWorldPos, N) * ao;
  vec3 col = diff * (sun + amb + lamp);

  // reflections
  float rough = 1.0 - smth; vec3 F;
  if (sh > 0.0) { float s = ggx(N, V, L, max(rough, 0.09), f0, F); col += min(sunE * F * s * sh, vec3(30.0)); }
  float nv = max(dot(N, V), 0.0); vec3 Fe = f0 + (max(vec3(smth), f0) - f0) * pow(1.0 - nv, 5.0);
  if (smth > 0.4 && !plant) {
    vec3 R = reflect(-V, N); if (dot(R, n) < 0.02) R = normalize(R + n * (0.03 - dot(R, n)));
    vec3 env = mix(amb + lamp * 0.8, skyTex(R) * smoothstep(0.55, 0.95, sky), smoothstep(-0.1, 0.25, R.y));
#if Q >= 2
    if (smth > 0.66 && dist < 48.0 && giOn > 0.5) {
      Hit h = trace(vWorldPos + n * 0.02, R, 64.0, Q >= 3 ? 72 : 40);
      if (h.ok) env = shadeHit(h, vWorldPos + n * 0.02 + R * h.t, true); else env = cloudsFlat(vWorldPos, R, skyTex(R)) * mix(h.lastLight.x * h.lastLight.x, 1.0, float(h.t > 60.0) * sky);
    }
#endif
    col += env * Fe * smoothstep(0.4, 0.66, smth) * mix(ao, 1.0, smth);
  }
  // glow
  if (li.b > 0.0) {
    float l = max(texc.r, max(texc.g, texc.b)), m = smoothstep(0.12, 0.5, l);
    float pulse = vMat > 7.5 && vMat < 8.5 ? 0.8 + 0.3 * sin(time * 1.6 + fHash(floor(vWorldPos.xz - n.xz * 0.01)) * 6.28 + hgt * 4.0) : 1.0;
    col += texc * vColor.rgb * m * li.b * 7.0 * pulse;
  }
  if (sub) col *= mix(vec3(1.0), vec3(0.75, 0.95, 1.0), 0.5);
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------- water, glass, ice, portals
export const waterFrag = (q) => defs(q) + COMMON + SKY + SHADOW + VOXEL + WATER + BRDF + CLOUDS + SURFACE + /* glsl */`
uniform sampler2D copyTex; uniform vec2 screen; uniform mat4 viewMat;
vec3 toScreen(vec3 p){ vec4 c = viewProj * vec4(p, 1.0); return vec3(c.xy / c.w * 0.5 + 0.5, c.w); }
// what a mirror ray sees: exact pixels when the point is on screen, traced voxels when it is not
vec3 mirror(vec3 p, vec3 R, vec3 n, float skyL, float dith){
  vec3 bg = cloudsFlat(p, R, skyTex(vec3(R.x, max(R.y, 0.01), R.z)));
  vec3 o = p + n * 0.03;
#if Q >= 2
  Hit h = trace(o, R, Q >= 3 ? 220.0 : 130.0, Q >= 3 ? 130 : 80);
  if (h.ok) {
    vec3 q = o + R * h.t, s = toScreen(q);
    if (s.z > 0.0 && all(greaterThan(s.xy, vec2(0.01))) && all(lessThan(s.xy, vec2(0.99)))) {
      vec4 c = textureLod(copyTex, s.xy, 0.0); if (abs(c.a - s.z) < 0.35 + s.z * 0.012) return mix(c.rgb, bg, smoothstep(0.7, 1.0, h.t / 230.0));
    }
    return shadeHit(h, q, true);
  }
  if (voxIn(ivec3(floor(o + R * (h.t + 0.5))))) bg *= sq(h.lastLight.x); // gave up inside the volume (a cave)
#endif
  // screen space search for whatever lies outside the traced volume
  float st = 0.5, t = st * (0.4 + dith); vec3 prev = o;
  for (int i = 0; i < 22; i++) {
    vec3 q = o + R * t, s = toScreen(q);
    if (s.z < 0.05 || any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) break;
    float d = textureLod(copyTex, s.xy, 0.0).a;
    if (d < s.z && s.z - d < st * 1.6 + 0.3) {
      vec3 a = prev, b = q; for (int k = 0; k < 4; k++) { vec3 m = (a + b) * 0.5; vec3 u = toScreen(m); if (textureLod(copyTex, u.xy, 0.0).a < u.z) b = m; else a = m; }
      s = toScreen(b); vec2 e = smoothstep(vec2(0.0), vec2(0.08), s.xy) * smoothstep(vec2(1.0), vec2(0.92), s.xy);
      return mix(bg * smoothstep(0.1, 0.8, skyL), textureLod(copyTex, s.xy, 0.0).rgb, e.x * e.y);
    }
    prev = q; st *= 1.3; t += st;
  }
  return bg * smoothstep(0.1, 0.8, skyL);
}
void main(){
  vec3 V = cameraPos - vWorldPos; float dist = length(V); V /= dist;
  vec3 n = normalize(vNormal); vec2 suv = gl_FragCoord.xy / screen; float dith = ign(gl_FragCoord.xy);
  float sky = vLight.x, sky2 = sky * sky;
  vec3 hemi = skyAmb * sky2 + 0.004 + ambient * 0.4 + torchLight(vLight.y);
  if (vMat > 2.5 && vMat < 3.5) {
    bool top = abs(n.y) > 0.5, under = underwater > 0.5;
    float amp = 0.95 * (0.75 + rain * 0.7) * (1.0 - smoothstep(20.0, 160.0, dist) * 0.72);
    vec3 N = n;
    if (top) {
      N = waveNormal(vWorldPos.xz, amp, dist < 40.0 ? 14 : 9);
      if (rain > 0.05 && dist < 30.0) { vec2 rp = vWorldPos.xz * 1.8, rc = floor(rp); float rt = fract(time * 1.3 + hash12(rc)); vec2 r = fract(rp) - 0.5; float l = length(r); N = normalize(N + vec3(r.x, 0.0, r.y) * sin((l - rt * 0.5) * 45.0) * smoothstep(0.1, 0.0, abs(l - rt * 0.5)) * (1.0 - rt) * rain * 1.6); }
    } else { // falling water
      vec2 q = vec2(dot(vWorldPos.xz, abs(n.zx)), vWorldPos.y + time * 2.4); float a = fbm3(vec3(q.x * 5.0, q.y * 1.3, time * 0.3)), b = fbm3(vec3(q.x * 5.0 + 0.35, q.y * 1.3, time * 0.3));
      vec3 T = vec3(abs(n.z), 0.0, abs(n.x)); N = normalize(n + T * (a - b) * 1.6 + vec3(0.0, (a - 0.5) * 0.35, 0.0));
    }
    if (under && top) N = -N; if (!gl_FrontFacing && !top) N = -N;
    if (dot(N, V) < 0.02) N = normalize(N + V * (0.04 - dot(N, V)));
    float sh = hasSky > 0.5 && sky > 0.1 ? shadowSoft(vWorldPos, vec3(0.0, 1.0, 0.0), dith, sky) * cloudShade(vWorldPos) : 0.0;
    vec3 tint = vColor.rgb;
    // refraction: bend the scene behind, never picking something in front of the surface
    float back = textureLod(copyTex, suv, 0.0).a, th = max(back - vViewZ, 0.0);
    vec2 off = (viewMat * vec4(N - (top ? (under ? -n : n) : n), 0.0)).xy * vec2(screen.y / screen.x, 1.0) * clamp(th * 0.5, 0.0, 1.0) * 0.42 / (1.0 + vViewZ * 0.12);
    vec4 rf = textureLod(copyTex, clamp(suv + off, 0.002, 0.998), 0.0); if (rf.a < vViewZ) rf = textureLod(copyTex, suv, 0.0);
    vec3 col; float nv = max(dot(N, V), 0.0);
    if (under) {
      // Snell's window: the sky above, and a mirror of the depths beyond the critical angle
      float k = 1.0 - 1.33 * 1.33 * (1.0 - nv * nv), Fr = k < 0.0 ? 1.0 : mix(0.03, 1.0, pow(1.0 - sqrt(k), 4.0));
      vec3 deep = tint * vec3(0.05, 0.2, 0.26) * (sunE * 0.12 * sh + hemi); vec3 up = rf.rgb;
      if (k > 0.0) { vec3 R = refract(-V, N, 1.33); up = rf.a > 700.0 ? skyTex(R) : rf.rgb; up += sunE * sh * 5.0 * smoothstep(0.985, 0.999, dot(R, sunDir)); }
      col = mix(up, deep, Fr);
    } else {
      float d = max(rf.a - vViewZ, 0.0) * dist / max(vViewZ, 0.01); if (rf.a > 700.0) d = 40.0;
      vec3 ab = waterAbs(tint, d); vec3 E = sunE * 0.3 * sh * max(sunDir.y, 0.1) + hemi * 0.55;
      vec3 scat = mix(vec3(0.012, 0.075, 0.085), tint * tint * 0.22, 0.45) * E * (1.0 - exp(-d * 0.32));
      // back-lit crests glow
      scat += tint * vec3(0.1, 0.5, 0.42) * sunE * sh * 0.05 * pow(max(dot(V, -vec3(sunDir.x, 0.0, sunDir.z)), 0.0), 3.0) * smoothstep(0.03, 0.25, length(N.xz));
      vec3 body = rf.rgb * ab + scat;
      // foam where the water meets land, and on falling water
      float fn = n3(vec3(vWorldPos.xz * 5.0, time * 0.8)) * 0.6 + n3(vec3(vWorldPos.xz * 11.0 + time * 0.4, 1.0)) * 0.4;
      float foam = top ? smoothstep(0.2, 0.0, d * max(V.y, 0.15) - fn * 0.12) * smoothstep(0.42, 0.62, fn) * step(rf.a, 700.0) * 0.55 : smoothstep(0.5, 0.8, fbm3(vec3(vWorldPos.xz * 4.0, 0.0) + vec3(0.0, 0.0, vWorldPos.y * 1.2 + time * 3.0))) * 0.65;
      float Fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0);
      vec3 R = reflect(-V, N); if (R.y < 0.01 && top) R = normalize(vec3(R.x, 0.01 - R.y * 0.3, R.z));
      vec3 refl = mirror(vWorldPos, R, top ? vec3(0.0, 1.0, 0.0) : n, sky, dith);
      col = mix(body, refl, Fr);
      vec3 F; float s = ggx(N, V, sunDir, 0.07 + 0.05 * smoothstep(10.0, 120.0, dist), vec3(0.02), F); col += min(sunE * F * s * sh, vec3(60.0));
      col = mix(col, vec3(0.85) * (sunE * 0.5 * sh + hemi), foam);
    }
    gl_FragColor = vec4(col, 1.0); return;
  }
  vec2 tile = floor(vUv * 32.0 + 1e-4), loc = vUv * 32.0 - tile;
  vec3 bg = textureLod(copyTex, suv, 0.0).rgb;
  if (vMat > 4.5 && vMat < 5.5) { // portal: swirling plasma
    vec3 q = vWorldPos * 1.4; float a = time * 0.35; vec2 c = (abs(n.x) > 0.5 ? q.zy : q.xy);
    float v = fbm3(vec3(c * 1.6 + vec2(sin(a + c.y), cos(a * 1.3 + c.x)) * 0.8, a)), w = fbm3(vec3(c * 3.4 - v * 3.0, a * 1.7));
    vec2 o = (vec2(v, w) - 0.5) * 0.05; bg = textureLod(copyTex, clamp(suv + o, 0.0, 1.0), 0.0).rgb;
    gl_FragColor = vec4(bg * vec3(0.5, 0.18, 0.75) + vec3(0.55, 0.09, 1.5) * pow(w, 2.0) * 4.0 + vec3(1.6, 0.6, 2.6) * smoothstep(0.62, 0.8, w), 1.0); return;
  }
  vec2 gx = dFdx(vUv) * 2048.0, gy = dFdy(vUv) * 2048.0; float lod = clamp(0.5 * log2(max(dot(gx, gx), dot(gy, gy)) + 1e-6) - 0.35, 0.0, 4.0);
  vec4 tx = textureLod(hdAlb, atlasUv(tile, loc, lod), lod), nt = textureLod(hdNrm, atlasUv(tile, loc, lod), lod);
  vec3 T, B; tangents(n, T, B); vec2 nxy = (nt.rg * 2.0 - 1.0) * 0.6; vec3 N = normalize(T * nxy.x + B * nxy.y + n);
  if (dot(n, V) < 0.0) { n = -n; N = -N; }
  vec3 alb = tx.rgb * tx.rgb * vColor.rgb; float a = tx.a;
  float sh = hasSky > 0.5 && sky > 0.1 ? shadowSoft(vWorldPos, n, dith, sky) * cloudShade(vWorldPos) : 0.0;
  vec3 lit = alb * (sunE * (0.25 + 0.75 * max(dot(N, sunDir), 0.0)) * sh + hemi);
  vec2 off = (viewMat * vec4(N - n, 0.0)).xy * 0.035; vec4 rf = textureLod(copyTex, clamp(suv + off, 0.0, 1.0), 0.0); if (rf.a < vViewZ) rf.rgb = bg;
  vec3 through = rf.rgb * mix(vec3(1.0), alb / max(max(alb.r, max(alb.g, alb.b)), 0.02), smoothstep(0.02, 0.5, a));
  vec3 col = mix(through, lit, a * 0.75);
  vec3 F; float s = ggx(N, V, sunDir, 0.12, vec3(0.04), F); col += min(sunE * F * s * sh, vec3(30.0));
  vec3 R = reflect(-V, N); if (dot(R, n) < 0.02) R = normalize(R + n * 0.05);
  col += mirror(vWorldPos, R, n, sky, dith) * (0.04 + 0.9 * pow(1.0 - max(dot(N, V), 0.0), 5.0));
  gl_FragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------- mobs, items and other Lambert meshes
export function patchLambert(mat, U, q) {
  mat.userData.gfx = true;
  mat.onBeforeCompile = (s) => {
    for (const k in U) if (!s.uniforms[k]) s.uniforms[k] = U[k];
    s.uniforms.gfxMap = U.map; s.uniforms.gfxOn = U.gfxOn;
    s.vertexShader = 'varying vec3 gfxPos;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gfxPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    // the material already owns uniforms called map and fogColor
    const lib = (defs(q) + COMMON + SKY + SHADOW + VOXEL).replace(/uniform sampler2D map,/, 'uniform sampler2D gfxMap,').replace('texelFetch(map,', 'texelFetch(gfxMap,').replace('heldLight, fogColor;', 'heldLight;').replace(/\bPI\b/g, 'GPI').replace('time, rain,', 'time, gfxOn, rain,');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 gfxPos;\n' + lib)
      .replace('#include <opaque_fragment>', /* glsl */`
  if (gfxOn > 0.5) {
    vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz); vec2 l = lightAt(gfxPos + wn * 0.35); float nl = dot(wn, sunDir);
    vec3 e = skyAmb * l.x * l.x * (0.7 + 0.3 * wn.y) + torchLight(l.y) * (0.75 + 0.25 * wn.y) + vec3(0.006) + ambient * 0.42;
    if (hasSky > 0.5 && l.x > 0.03) e += sunE * max(nl, 0.0) * shadowSoft(gfxPos + wn * 0.03, wn, ign(gl_FragCoord.xy), l.x) * cloudShade(gfxPos);
    float hd = distance(gfxPos, cameraPos); e += heldLight * sq(max(0.0, 1.0 - hd / 13.0)) * 0.8;
    outgoingLight = diffuseColor.rgb * e + totalEmissiveRadiance * 2.0;
    outgoingLight += sunE * 0.02 * pow(1.0 - max(dot(wn, normalize(cameraPos - gfxPos)), 0.0), 3.0) * l.x;
  }
  #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'gfx' + q;
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------- HD texture bake
// Repaints each 16x16 tile at 64x64: smooth or crisp edges depending on what it is made of,
// procedural grain, relief for the normal map and a gloss map.
export const bakeFrag = (out) => /* glsl */`
precision highp int;
uniform sampler2D map, tileLut; varying vec2 vUv;
ivec2 T0; int cls; float seed;
vec4 px(ivec2 q){ q = ((q % 16) + 16) % 16; return texelFetch(map, T0 * 16 + q, 0); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx + seed) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// value noise that repeats every 'per' cells so neighbouring blocks match
float vn(vec2 p, vec2 per){ vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(mod(i, per)), h2(mod(i + vec2(1, 0), per)), f.x), mix(h2(mod(i + vec2(0, 1), per)), h2(mod(i + vec2(1, 1), per)), f.x), f.y); }
float fb(vec2 p, vec2 f){ vec2 q = p / 16.0; return vn(q * f, f) * 0.5 + vn(q * f * 2.0, f * 2.0) * 0.3 + vn(q * f * 4.0, f * 4.0) * 0.2; }
vec4 samp(vec2 p, float w){
  vec2 c = p - 0.5, i = floor(c), f = smoothstep(0.5 - w, 0.5 + w, c - i); ivec2 q = ivec2(i);
  vec4 a = px(q), b = px(q + ivec2(1, 0)), d = px(q + ivec2(0, 1)), e = px(q + ivec2(1, 1));
  a.a = step(0.004, a.a) * max(a.a, 0.004); vec4 W = vec4((1.0 - f.x) * (1.0 - f.y), f.x * (1.0 - f.y), (1.0 - f.x) * f.y, f.x * f.y);
  float al = dot(W, vec4(a.a, b.a, d.a, e.a)); vec4 WA = W * vec4(a.a, b.a, d.a, e.a); float s = WA.x + WA.y + WA.z + WA.w;
  vec3 col = s > 1e-3 ? (a.rgb * WA.x + b.rgb * WA.y + d.rgb * WA.z + e.rgb * WA.w) / s : vec3(0.0);
  if (s <= 1e-3) { float n = 0.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec4 t = px(q + ivec2(x, y)); col += t.rgb * t.a; n += t.a; } col = n > 0.0 ? col / n : px(ivec2(8)).rgb; }
  return vec4(col, al);
}
// surface at p: colour and height
vec4 surf(vec2 p, out float h){
  float w = 0.16, wa = 0.0, g = 0.0, amp = 0.12, k = 0.55; vec2 fq = vec2(16.0);
  if (cls == 1) { w = 0.34; wa = 0.5; amp = 0.3; } else if (cls == 2) { w = 0.42; wa = 0.6; amp = 0.42; fq = vec2(24.0); }
  else if (cls == 3) { w = 0.5; wa = 0.7; amp = 0.26; fq = vec2(48.0); } else if (cls == 4) { w = 0.36; wa = 0.35; amp = 0.42; k = 0.95; fq = vec2(28.0, 20.0); }
  else if (cls == 5) { w = 0.32; amp = 0.4; fq = vec2(32.0, 4.0); } else if (cls == 12) { w = 0.24; amp = 0.34; fq = vec2(4.0, 32.0); }
  else if (cls == 6) { w = 0.12; amp = 0.07; fq = vec2(4.0, 64.0); k = 0.7; } else if (cls == 7) { w = 0.2; amp = 0.05; k = 0.45; }
  else if (cls == 8) { w = 0.45; amp = 0.3; fq = vec2(32.0); } else if (cls == 10) { w = 0.26; wa = 0.3; amp = 0.28; k = 1.0; }
  else if (cls == 11) { w = 0.5; wa = 0.5; amp = 0.06; fq = vec2(32.0); k = 0.4; } else if (cls == 13) { w = 0.22; amp = 0.09; k = 0.5; }
  vec2 wq = p + (vec2(fb(p, vec2(8.0)), fb(p + 5.3, vec2(8.0))) - 0.5) * wa * 2.0;
  vec4 c = samp(wq, w); vec4 a16 = samp(p, 0.5);
  if (cls == 4) c.a = a16.a; else c.a = samp(p, 0.3).a;
  g = fb(p, fq) - 0.5;
  if (cls == 8) g = g * 0.6 + 0.25 * sin((p.x + sin(p.y * 2.0) * 0.4) * 6.2831853) * sin(p.y * 6.2831853);
  float l = sqrt(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)));
  h = l * k + g * amp * 1.5 + 0.25;
  if (cls == 1 || cls == 10) { float r = abs(vn(p / 16.0 * 6.0 + g * 1.5, vec2(6.0)) - 0.5); float cr = smoothstep(0.05, 0.0, r); h -= cr * 0.2; c.rgb *= 1.0 - cr * 0.3; }
  c.rgb *= 1.0 + g * amp * 1.7;
  return c;
}
void main(){
  vec2 t = vUv * 32.0; T0 = ivec2(floor(t)); vec2 p = fract(t) * 16.0; vec4 li = texelFetch(tileLut, T0, 0); cls = int(li.r * 16.0 + 0.5); seed = float(T0.x) * 3.1 + float(T0.y) * 17.7;
  float h; vec4 c = surf(p, h);
${out === 'albedo' ? `  gl_FragColor = vec4(sqrt(max(c.rgb, 0.0)), c.a);` : `
  float e = 0.25, hx, hy; surf(p + vec2(e, 0.0), hx); surf(p + vec2(0.0, e), hy);
  vec2 d = vec2(h - hx, h - hy) / e * (cls == 7 || cls == 13 || cls == 6 ? 0.7 : cls == 4 ? 1.5 : 1.7);
  vec3 n = normalize(vec3(d, 1.0)); float l = sqrt(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)));
  float s = cls == 1 ? 0.22 + 0.2 * l : cls == 2 ? 0.06 : cls == 3 ? 0.14 : cls == 4 ? 0.3 : cls == 5 ? 0.18 : cls == 12 ? 0.34 + 0.12 * l : cls == 6 ? 0.78 + 0.14 * l : cls == 7 ? 0.93 : cls == 8 ? 0.03 : cls == 10 ? 0.24 : cls == 11 ? 0.38 : cls == 13 ? 0.72 : 0.25;
  gl_FragColor = vec4(n.xy * 0.5 + 0.5, clamp(h, 0.0, 1.0), clamp(s + (fract(h * 7.3) - 0.5) * 0.05, 0.0, 1.0));`}
}`;
