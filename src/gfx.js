// Physically based renderer used when "shaders" are on. Frame outline:
//   sun shadow map -> depth/normal prepass -> ray traced light (accumulated + denoised) ->
//   sky + opaque world -> water and glass (traced reflections, refraction) ->
//   volumetric clouds and sun shafts -> fog, bloom, eye adaptation, tone mapping and FXAA.
// The rays walk a 3D texture that mirrors the blocks around the player.
import * as THREE from '../lib/three.module.min.js';
import { BLOCKS, BLOCK_LIMIT } from './registry.js';
import { BIOMES, CS, WH } from './worldgen.js';
import { tileIndex, atlasCanvas } from './textures.js';
import { Simplex, mulberry32 } from './noise.js';
import { chunkShaders } from './shaders.js';
import { COMMON, SKY, SHADOW, VOXEL, WATER, CLOUDS } from './gfxglsl.js';
import * as M from './gfxmat.js';
import { FIXED_TINT } from './world.js';

export const GFX_NAMES = ['No', 'Bajos', 'Altos (Ray Tracing)', 'Ultra (Ray Tracing)'];
const CONF = [null,
  { shadow: 1024, range: 72, vox: 128, r: 64, vol: 14, cloud: 22, gi: 0, bake: 1024 },
  { shadow: 2048, range: 112, vox: 128, r: 64, vol: 24, cloud: 36, gi: 1, bake: 2048 },
  { shadow: 4096, range: 144, vox: 192, r: 96, vol: 40, cloud: 56, gi: 2, bake: 2048 },
];
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

// ---------------------------------------------------------------- material classes of the tiles
// class: 1 stone 2 soil 3 sand 4 foliage 5 bark 6 metal 7 gem/glass 8 cloth 9 plain 10 masonry 11 snow 12 planks 13 polished
const RULES = [
  [/_ore$|debris|cobble|gravel|mossy|bricks$|tiles$|chiseled|gilded/, 10],
  [/leaves|grass_top|short_grass|fern|sapling|moss|vine|azalea|dripleaf|kelp|seagrass|roots|bush|lily|petals|wart_block|nylium$|hay|cactus|melon|pumpkin|lichen|coral/, 4],
  [/glass|ice$|diamond_block|emerald_block|lapis_block|redstone_block|amethyst|obsidian|slime|honey_block|sea_lantern|beacon|budding|prismarine/, 7],
  [/iron_|gold_block|gold_|copper|netherite_block|anvil|cauldron|hopper|chain|bell|rail|lantern|lightning_rod|blast_|heavy_core/, 6],
  [/planks|door|trapdoor|bookshelf|crafting|barrel|chest|ladder|lectern|loom|composter|fletching|cartography|smithing_table_side|note_block|jukebox|beehive|bee_nest|bed_foot|scaffolding/, 12],
  [/log$|stem$|_wood|log_top|stem_top|bamboo|mushroom_stem/, 5],
  [/wool|carpet|bed_|sponge|cobweb|banner|target/, 8],
  [/powder$|sand$|sandstone|soul_sand/, 3],
  [/snow/, 11],
  [/dirt|podzol|farmland|mud$|clay|grass_side|mycelium|path_|soul_soil|sculk|mushroom_block|netherrack/, 2],
  [/polished|smooth_|quartz|purpur|glazed|concrete$|terracotta|calcite|marble|bone_block|end_portal_frame|enchanting|tuff_bricks/, 13],
  [/stone|andesite|diorite|granite|deepslate|basalt|tuff|bedrock|furnace|dripstone|smoker|dispenser|dropper|observer|piston|grindstone|magma|spawner/, 1],
];
const GLOW = [[/glowstone|shroomlight|sea_lantern|froglight|lamp_on|_lit$/, 1], [/torch$|lantern$|lantern_top|end_rod|beacon/, 1.0], [/_front_on|jack_o_lantern|campfire_fire|candle_lit/, 0.8], [/magma|crying|sculk|repeater_on|glow_lichen|berries_lit|amethyst_cluster|respawn_anchor/, 0.35], [/eye$|enchanting_table_top|redstone_block/, 0.2]];
function classify(name) {
  let cls = 9; for (const [re, c] of RULES) if (re.test(name)) { cls = c; break; }
  if (/sandstone/.test(name)) cls = 13; if (/raw_/.test(name)) cls = 10; if (/redstone_(wire|dust|torch|lamp)/.test(name)) cls = 9;
  if (name === 'dripstone_block') cls = 1; if (/oxidized|weathered/.test(name) && cls === 6) cls = 13;
  let glow = 0; for (const [re, g] of GLOW) if (re.test(name)) { glow = g; break; }
  if (/redstone_torch_off|soul_lantern_off/.test(name)) glow = 0;
  const metal = cls === 6 ? (/rail|copper/.test(name) ? 0.75 : 1) : 0;
  return { cls, metal, glow };
}

// ---------------------------------------------------------------- lookup tables for the ray tracer
function buildLuts() {
  const px = atlasCanvas.getContext('2d').getImageData(0, 0, atlasCanvas.width, atlasCanvas.height).data, W = atlasCanvas.width;
  const avg = (tile) => {
    let r = 0, g = 0, b = 0, n = 0; const x0 = (tile % 32) * 16, y0 = (tile >> 5) * 16;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = ((y0 + y) * W + x0 + x) * 4; if (px[i + 3] > 100) { r += linear(px[i] / 255); g += linear(px[i + 1] / 255); b += linear(px[i + 2] / 255); n++; } }
    return n ? [r / n, g / n, b / n] : [0.2, 0.2, 0.2];
  };
  const tl = new Uint8Array(32 * 32 * 4);
  for (const name in tileIndex) { const i = tileIndex[name] * 4, c = classify(name); tl[i] = Math.round(c.cls * 255 / 16); tl[i + 1] = c.metal * 255; tl[i + 2] = c.glow * 255; }
  const L = BLOCK_LIMIT, lut = new Float32Array(L * 4 * 4), flags = new Uint8Array(L), tid = (n) => tileIndex[n] ?? 0;
  for (const b of BLOCKS) {
    const t = b.tex, s = tid(typeof t === 'string' ? t : t?.side ?? t?.front), top = tid(typeof t === 'string' ? t : t?.top ?? t?.side), bot = tid(typeof t === 'string' ? t : t?.bottom ?? t?.top ?? t?.side);
    const fx = b.tint && FIXED_TINT[b.tint] ? FIXED_TINT[b.tint].map((v) => v ** 1.5) : [1, 1, 1], as = avg(s), at = avg(top), i = b.id * 4;
    const glow = b.light > 0 && (b.render === 'cube' || b.render === 'liquid') ? (b.name === 'lava' ? 14 : 5 * b.light / 15) : 0;
    const kind = !b.tint || FIXED_TINT[b.tint] ? 0 : b.tint === 'grass_top' ? 1 : b.tint.startsWith('foliage') ? 2 : b.tint === 'grass' ? 3 : 0;
    lut.set([as[0] * fx[0], as[1] * fx[1], as[2] * fx[2], 0], i); lut.set([at[0] * fx[0], at[1] * fx[1], at[2] * fx[2], glow], i + L * 4);
    lut.set([top, s, bot, kind], i + L * 8); lut.set([...fx, 0], i + L * 12);
    const glass = b.pass === 'translucent' || /glass/.test(b.name);
    if ((b.render === 'cube' && !glass) || b.name === 'lava') flags[b.id] = 4;
    else if (b.shape === 'slab') flags[b.id] = 4 | 64; else if (b.shape === 'stairs') flags[b.id] = 4 | 128;
    if (b.name === 'water' || b.waterlog) flags[b.id] = 32;
  }
  const bio = new Float32Array(256 * 3 * 4), hx = (h) => [h >> 16, (h >> 8) & 255, h & 255].map((v) => (v / 255) ** 1.5).map((v, i, a) => v * 0.8 + 0.2 * (a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1));
  BIOMES.forEach((b, i) => { bio.set([...hx(b.grass), 1], i * 4); bio.set([...hx(b.foliage), 1], (256 + i) * 4); bio.set([...hx(b.grass), 1], (512 + i) * 4); });
  const T = (d, w, h, type) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, type); t.needsUpdate = true; return t; };
  return { tileLut: T(tl, 32, 32, THREE.UnsignedByteType), blockLut: T(lut, L, 4, THREE.FloatType), biomeLut: T(bio, 256, 3, THREE.FloatType), flags };
}

function noiseTexture() {
  const N = 32, d = new Uint8Array(N ** 3), r = mulberry32(77), a = new Float32Array(N ** 3).map(() => r());
  const at = (x, y, z) => a[(x & 31) + (y & 31) * 32 + (z & 31) * 1024];
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) d[x + y * 32 + z * 1024] = Math.min(255, Math.max(0, (at(x, y, z) * 0.7 + (at(x + 1, y, z) + at(x, y + 1, z) + at(x, y, z + 1)) * 0.1) * 255));
  const t = new THREE.Data3DTexture(d, N, N, N); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- voxel mirror of the world
class Voxels {
  constructor(renderer, U, flags) { this.r = renderer; this.U = U; this.flags = flags; this.size = 0; this.buf = new Uint8Array(CS * CS * WH * 4); this.occ = new Uint8Array(2 * 2 * WH / 8); }
  resize(size) {
    if (size === this.size) return;
    this.dispose(); this.size = size; this.n = size / CS; this.owner = new Array(this.n * this.n).fill(null);
    const mk = (w, d, f) => { const t = new THREE.Data3DTexture(new Uint8Array(w * w * d * (f === THREE.RedFormat ? 1 : 4)), w, w, d); t.format = f; t.minFilter = t.magFilter = THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; this.r.initTexture(t); return t; };
    this.tex = mk(size, WH, THREE.RGBAFormat); this.occTex = mk(size / 8, WH / 8, THREE.RedFormat);
    this.U.vox.value = this.tex; this.U.voxOcc.value = this.occTex;
  }
  dispose() { this.tex?.dispose(); this.occTex?.dispose(); }
  /** keep the chunks around the player in sync; at most `max` uploads per frame */
  update(world, x, z, radius, max) {
    if (world !== this.world) { this.world = world; this.owner.fill(null); }
    const pcx = Math.floor(x / CS), pcz = Math.floor(z / CS), R = Math.min(this.n / 2, Math.ceil(radius / CS)), list = [];
    for (let dz = -R; dz < R; dz++) for (let dx = -R; dx < R; dx++) {
      const c = world.getChunk(pcx + dx, pcz + dz); if (!c || c.lightDirty) continue;
      const s = (((c.cx % this.n) + this.n) % this.n) + (((c.cz % this.n) + this.n) % this.n) * this.n;
      if (this.owner[s] !== c || c.voxDirty) list.push([dx * dx + dz * dz, s, c]);
    }
    list.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(max, list.length); i++) { this.owner[list[i][1]] = list[i][2]; list[i][2].voxDirty = false; this.upload(list[i][2]); }
    this.U.voxInfo.value.set(pcx * CS, pcz * CS, Math.min(R * CS, radius), this.size);
    return list.length;
  }
  upload(c) {
    const { data, light, meta, biomes } = c, b = this.buf, F = this.flags, o = this.occ; o.fill(0);
    for (let i = 0, j = 0; i < data.length; i++, j += 4) {
      const id = data[i]; let f = F[id];
      if (f) { if (f & 64) f = 4 | (meta[i] & 1 ? 16 : 8); else if (f & 128) f = 4 | (meta[i] & 4 ? 16 : 8); }
      b[j] = id & 255; b[j + 1] = (id >> 8) | f; b[j + 2] = light[i]; b[j + 3] = biomes[i & 255];
      if (id || light[i] !== 0xf0) o[((i >> 3) & 1) | (((i >> 7) & 1) << 1) | ((i >> 11) << 2)] = 255;
    }
    const gl = this.r.getContext(), n = this.n, x = ((c.cx % n) + n) % n, z = ((c.cz % n) + n) % n;
    for (const [t, d, k, h, fmt] of [[this.tex, b, 16, WH, gl.RGBA], [this.occTex, o, 2, WH / 8, gl.RED]]) {
      this.r.state.activeTexture(gl.TEXTURE0); this.r.state.bindTexture(gl.TEXTURE_3D, this.r.properties.get(t).__webglTexture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, x * k, z * k, 0, k, k, h, fmt, gl.UNSIGNED_BYTE, d);
    }
  }
}

// ---------------------------------------------------------------- full screen passes
const QV = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const RAY = /* glsl */`
varying vec2 vUv; uniform mat4 invViewProj;
vec3 worldAt(vec2 uv, float d){ vec4 p = invViewProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float linZ(float d){ return 100.0 / (1000.05 - (d * 2.0 - 1.0) * 999.95); }
`;

const SKYLUT = /* glsl */`
varying vec2 vUv; uniform vec3 trueSun, fogColor; uniform float hasSky, rain, sunUp, flash;
const float PI = 3.14159265, Re = 6371e3, Ra = 6451e3; const vec3 bR = vec3(5.8e-6, 13.5e-6, 33.1e-6), bO = vec3(0.65e-6, 1.88e-6, 0.085e-6); const float bM = 4.5e-6;
float hit(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c; return h < 0.0 ? -1.0 : -b + sqrt(h); }
vec3 dens(float h){ return vec3(exp(-h / 8000.0), exp(-h / 1200.0), max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
vec3 atmosphere(vec3 d, vec3 s){
  vec3 o = vec3(0.0, Re + 300.0, 0.0); float L = hit(o, d, Ra), g = dot(o, d), dt; vec3 od = vec3(0.0), sR = vec3(0.0), sM = vec3(0.0); float t = 0.0;
  for (int i = 0; i < 18; i++) {
    float a = float(i) / 18.0, b = float(i + 1) / 18.0; float t0 = L * a * a, t1 = L * b * b; dt = t1 - t0; vec3 p = o + d * (t0 + t1) * 0.5; vec3 D = dens(length(p) - Re) * dt; od += D;
    float l = hit(p, s, Ra); vec3 ol = vec3(0.0); float dl = l / 6.0;
    for (int j = 0; j < 6; j++) { float h = length(p + s * dl * (float(j) + 0.5)) - Re; ol += dens(max(h, -200.0)) * dl; }
    vec3 tau = bR * (od.x + ol.x) + bM * 1.1 * (od.y + ol.y) + bO * (od.z + ol.z), at = exp(-tau) * smoothstep(-0.12, 0.02, s.y); sR += D.x * at; sM += D.y * at;
  }
  float mu = dot(d, s), g2 = 0.58; float pR = 3.0 / (16.0 * PI) * (1.0 + mu * mu), pM = 3.0 / (8.0 * PI) * (1.0 - g2) * (1.0 + mu * mu) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * 0.76 * mu, 1.5));
  return (sR * bR * pR + sM * bM * pM) * 17.0;
}
void main(){
  float az = (vUv.x - 0.5) * 2.0 * PI, v = vUv.y * 2.0 - 1.0, e = sign(v) * v * v * PI * 0.5; vec3 d = vec3(cos(az) * cos(e), sin(e), sin(az) * cos(e));
  if (hasSky < 0.5) { gl_FragColor = vec4(mix(fogColor, vec3(dot(fogColor, vec3(0.33))), 0.35) * 1.1 + 0.004, 1.0); return; }
  vec3 q = normalize(vec3(d.x, max(d.y, 0.018), d.z)); vec3 c = atmosphere(q, trueSun);
  // light bounced many times in the air turns the daytime horizon pale blue
  float hzn = smoothstep(0.3, 0.0, q.y) * smoothstep(0.05, 0.4, trueSun.y), hl = dot(c, vec3(0.25, 0.6, 0.15)); c = mix(c, hl * vec3(0.8, 1.02, 1.3), hzn * 0.9);
  c += vec3(0.006, 0.0105, 0.024) * (0.65 + 0.8 * pow(1.0 - max(d.y, 0.0), 4.0));                          // night glow
  float md = max(dot(d, -trueSun), 0.0); c += vec3(0.05, 0.065, 0.1) * (pow(md, 40.0) * 0.6 + pow(md, 6.0) * 0.12) * smoothstep(0.1, -0.15, trueSun.y);
  float g = dot(c, vec3(0.25, 0.6, 0.15)); c = mix(c, vec3(g) * vec3(0.72, 0.78, 0.86) * 0.62, rain * 0.92);
  // low sun: the single-scattering sky loses all its blue and turns mustard; give back the peach of light scattered many times
  float low = smoothstep(0.3, 0.02, abs(trueSun.y)), lum = dot(c, vec3(0.25, 0.6, 0.15));
  c = max(mix(vec3(lum), c, 1.0 + 0.26 * (1.0 - rain) * (1.0 - low)), 0.0);
  c = mix(c, lum * vec3(1.42, 0.9, 0.7), low * 0.6 * smoothstep(0.0, 0.5, (c.r - c.b) / max(c.r, 1e-4)));
  c += flash * vec3(1.2, 1.3, 1.8); if (d.y < 0.0) c *= mix(1.0, 0.8, smoothstep(0.0, -0.7, d.y));
  gl_FragColor = vec4(c, 1.0);
}`;

const SKYBG = COMMON + SKY + RAY + /* glsl */`
uniform vec3 trueSun; uniform float starry;
void main(){
  vec3 d = normalize(worldAt(vUv, 1.0) - cameraPos); vec3 c = skyTex(d);
  if (hasSky > 0.5) {
    // Minecraft's square sun, hot enough to bloom
    vec3 r = normalize(cross(trueSun, vec3(0.0, 0.0, 1.0))), u = cross(r, trueSun); float f = dot(d, trueSun);
    if (f > 0.0) { vec2 q = abs(vec2(dot(d, r), dot(d, u)) / f); float m = max(q.x, q.y); c += sunE * smoothstep(-0.03, 0.01, d.y) * (1.0 - rain) * (14.0 * smoothstep(0.062, 0.056, m) + 0.22 * exp(-m * 14.0)) * step(-0.08, trueSun.y); }
    if (starry > 0.01) { // milky way and faint dust of stars
      vec3 a = normalize(vec3(0.5, 0.35, 0.8)); float b = exp(-sq(dot(d, a)) * 9.0), n = fbm3(d * 26.0) * fbm3(d * 61.0 + 9.0);
      c += starry * smoothstep(-0.05, 0.3, d.y) * b * n * (vec3(0.036, 0.042, 0.07) + vec3(0.034, 0.018, 0.022) * smoothstep(0.35, 0.65, fbm3(d * 9.0 + 3.0)));
      vec3 g = floor(d * 210.0); float s = fract(sin(dot(g, vec3(12.9, 78.2, 37.7))) * 43758.5); c += starry * smoothstep(0.0, 0.2, d.y) * step(0.9975 - b * 0.003, s) * 0.25 * (0.6 + 0.4 * sin(time * 2.0 + s * 900.0));
    }
  } else if (starry > 0.01) { // the End
    float n = fbm3(d * 9.0 + time * 0.01); c += vec3(0.16, 0.05, 0.3) * smoothstep(0.45, 0.85, n) * 0.3 + vec3(0.02, 0.1, 0.12) * smoothstep(0.5, 0.8, fbm3(d * 14.0 + 5.0)) * 0.22;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const GI = (q) => `#define Q ${q}\n` + COMMON + SKY + SHADOW + VOXEL + RAY + /* glsl */`
uniform sampler2D geo, geoDepth; uniform vec2 giSize;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); float d = texelFetch(geoDepth, c, 0).r; if (d >= 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1000.0); return; }
  vec4 g = texelFetch(geo, c, 0); float z = linZ(d); vec3 p = worldAt(vUv, d), n = normalize(g.rgb * 2.0 - 1.0); vec3 V = normalize(cameraPos - p);
  if (g.a < 0.01) n = normalize(vec3(0.0, 1.0, 0.0) + V * 0.5);
  if (max(abs(p.x - voxInfo.x), abs(p.z - voxInfo.y)) > voxInfo.z - 0.5) { gl_FragColor = vec4(skyAmb * sq(max(g.a - 0.25, 0.0) / 0.75), z); return; }
  vec3 T = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0))), B = cross(n, T), o = p + n * (0.02 + z * 0.0015), s = vec3(0.0);
  const int N = Q >= 3 ? 2 : 1;
  for (int i = 0; i < N; i++) {
    vec2 x = vec2(ign(gl_FragCoord.xy + 5.588238 * mod(frame, 64.0) + float(i) * 31.7), hash12(gl_FragCoord.xy + mod(frame, 256.0) * vec2(17.3, 9.1) + float(i) * 71.0));
    float a = 6.2831853 * x.x, r = sqrt(x.y); vec3 rd = normalize(T * cos(a) * r + B * sin(a) * r + n * sqrt(1.0 - x.y));
    Hit h = trace(o, rd, Q >= 3 ? 56.0 : 36.0, Q >= 3 ? 44 : 30); vec3 L;
    if (h.ok) L = shadeHit(h, o + rd * h.t, false);
    else L = skyTex(rd) * (rd.y > 0.0 ? 1.0 : 0.6) * sq(h.lastLight.x) + torchLight(h.lastLight.y) * 0.25;
    s += min(L, vec3(12.0));
  }
  gl_FragColor = vec4(s / float(N), z);
}`;

const GITEMP = RAY + /* glsl */`
uniform sampler2D cur, hist, geoDepth; uniform mat4 prevVP; uniform vec2 giSize; uniform float reset;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); vec4 g = texelFetch(cur, c, 0); float d = texelFetch(geoDepth, c, 0).r; if (d >= 1.0) { gl_FragColor = g; return; }
  vec4 q = prevVP * vec4(worldAt(vUv, d), 1.0); vec2 u = q.xy / q.w * 0.5 + 0.5, t = u * giSize - 0.5, i = floor(t), f = t - i; vec3 s = vec3(0.0); float w = 0.0;
  if (reset < 0.5 && all(greaterThan(u, vec2(0.0))) && all(lessThan(u, vec2(1.0)))) for (int k = 0; k < 4; k++) {
    vec2 o = vec2(float(k & 1), float(k >> 1)); vec4 h = texelFetch(hist, ivec2(clamp(i + o, vec2(0.0), giSize - 1.0)), 0);
    float b = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y) * step(abs(h.a - q.w), 0.08 + q.w * 0.04); s += h.rgb * b; w += b;
  }
  gl_FragColor = vec4(w > 0.02 ? mix(s / w, g.rgb, 0.075) : g.rgb, g.a);
}`;

const GIBLUR = /* glsl */`
varying vec2 vUv; uniform sampler2D cur, geo; uniform vec2 giSize; uniform float stp;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy), m = ivec2(giSize) - 1; vec4 a = texelFetch(cur, c, 0); if (a.a > 900.0) { gl_FragColor = a; return; }
  vec4 n = texelFetch(geo, c, 0); vec3 N = n.rgb * 2.0 - 1.0, s = a.rgb * 0.25; float w = 0.25, l = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue;
    ivec2 q = clamp(c + ivec2(x, y) * int(stp), ivec2(0), m); vec4 b = texelFetch(cur, q, 0), g = texelFetch(geo, q, 0);
    float k = (x == 0 || y == 0 ? 0.125 : 0.0625) * exp(-abs(b.a - a.a) * 6.0 / (0.25 + a.a * 0.12 * stp * 0.5)) * pow(max(dot(N, g.rgb * 2.0 - 1.0), 0.0), 16.0); s += b.rgb * k; w += k; }
  gl_FragColor = vec4(s / w, a.a);
}`;

const COPY = RAY + `uniform sampler2D tex, depth; void main(){ gl_FragColor = vec4(texture2D(tex, vUv).rgb, linZ(texture2D(depth, vUv).r)); }`;

const CLOUDPASS = (steps) => `#define Q 1\n` + COMMON + SKY + CLOUDS + RAY + `uniform sampler2D depth;
void main(){ float d = texture2D(depth, vUv).r; vec3 p = worldAt(vUv, d), v = p - cameraPos; float l = length(v);
  gl_FragColor = marchClouds(cameraPos, v / l, d >= 1.0 ? 1e5 : l, fract(ign(gl_FragCoord.xy) + 0.0), ${steps}); }`;

// light shafts: how much sun reaches the air along the view ray
const VOLUME = (steps, q) => `#define Q ${q}\n` + COMMON + SKY + SHADOW + VOXEL + WATER + CLOUDS + RAY + /* glsl */`
uniform sampler2D depth;
void main(){
  float d = texture2D(depth, vUv).r; vec3 v = worldAt(vUv, d) - cameraPos; float l = length(v), far = min(l, underwater > 0.5 ? 42.0 : 120.0); v /= l;
  if (hasSky < 0.5) { gl_FragColor = vec4(0.0); return; }
  float dith = ign(gl_FragCoord.xy), mu = dot(v, sunDir), s = 0.0, wsum = 0.0, prev = 0.0; vec3 acc = vec3(0.0);
  float ph = underwater > 0.5 ? hg(mu, 0.55) + 0.06 : hg(mu, 0.76) * 0.72 + hg(mu, 0.25) * 0.28 + 0.012;
  float low = 1.0 - smoothstep(0.1, 0.65, sunDir.y);
  for (int i = 0; i < ${steps}; i++) {
    float a = (float(i) + dith) / ${steps.toFixed(1)}, t = far * a * a * 0.6 + far * a * 0.4, dt = t - prev; prev = t; vec3 p = cameraPos + v * t;
    vec2 li = voxIn(ivec3(floor(p))) ? voxLt(voxAt(ivec3(floor(p)))) : vec2(1.0, 0.0);
    float sh = shadowFast(p, li.x); if (sh > 0.0) sh *= cloudShade(p); // clouds cut the light into beams too
    if (underwater > 0.5) {
      float up = max(63.0 - p.y, 0.0); vec2 q = p.xz + sunDir.xz / max(sunDir.y, 0.2) * up; float cs = caustic(q * 0.55);
      acc += sh * (0.12 + 2.4 * cs) * exp(-(vec3(0.3, 0.09, 0.07)) * (t + up * 0.5)) * dt * 0.085;
    } else {
      float dn = (0.0036 + 0.006 * low + 0.006 * rain) * exp(-max(p.y - 64.0, 0.0) * 0.016) * (0.65 + 0.7 * n3(p * 0.16 + vec3(time * 0.12, 0.0, 0.0)));
      acc += sh * dn * dt;
    }
  }
  gl_FragColor = vec4(sunE * acc * ph * (underwater > 0.5 ? 1.0 : 3.1), l);
}`;

const COMPOSE = `#define Q 1\n` + COMMON + SKY + WATER + RAY + /* glsl */`
uniform sampler2D tex, depth, cloudTex, volTex; uniform vec2 halfSize; uniform float inLava; uniform vec3 waterTint;
vec4 soft(sampler2D t){ // 4x4 box hides the dither pattern
  vec2 h = 1.0 / halfSize; return (texture2D(t, vUv + h * vec2(-1.0, -1.0)) + texture2D(t, vUv + h * vec2(1.0, -1.0)) + texture2D(t, vUv + h * vec2(-1.0, 1.0)) + texture2D(t, vUv + h * vec2(1.0, 1.0))) * 0.25; }
vec3 volume(float l){
  vec2 h = 1.0 / halfSize; vec3 s = vec3(0.0); float w = 1e-4;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec4 v = textureLod(volTex, (floor(vUv * halfSize - 0.5) + 0.5 + vec2(x, y)) * h, 0.0); float k = exp(-abs(v.a - l) / (1.0 + l * 0.2)) + 1e-3; s += v.rgb * k; w += k; }
  return s / w;
}
void main(){
  vec2 uv = vUv; if (underwater > 0.5) uv += vec2(sin(uv.y * 24.0 + time * 1.7), cos(uv.x * 21.0 + time * 1.4)) * 0.0018;
  float d = texture2D(depth, uv).r; vec3 c = texture2D(tex, uv).rgb, v = worldAt(uv, d) - cameraPos; float l = length(v); v /= l; bool sky = d >= 1.0;
  vec3 hz = skyTex(v);
  if (inLava > 0.5) { c = mix(vec3(3.0, 0.7, 0.08), c, exp(-l * 1.6)); }
  else if (underwater > 0.5) {
    if (sky) l = 60.0; vec3 a = exp(-vec3(0.26, 0.075, 0.055) * l); vec3 fog = mix(vec3(0.006, 0.055, 0.075), waterTint * vec3(0.05, 0.13, 0.16), 0.5) * (skyAmb + sunE * 0.12 * max(sunDir.y, 0.1)) * (0.15 + eyeSky * eyeSky);
    c = c * a + fog * (1.0 - a);
  } else if (!sky || hasSky < 0.5) {
    float far = smoothstep(fogFar * 0.72, fogFar * 0.99, l * (sky ? 0.0 : 1.0));
    float hAvg = exp(-max(min(cameraPos.y, cameraPos.y + v.y * l) - 62.0, 0.0) * 0.02), ae = 1.0 - exp(-l * (0.0011 + 0.0045 * rain + 0.0012 * (1.0 - smoothstep(0.1, 0.5, sunDir.y))) * hAvg);
    if (hasSky < 0.5) { ae = 1.0 - exp(-max(l - 6.0, 0.0) * 0.016); hz = mix(fogColor, vec3(lum(fogColor)), 0.35) * 1.1 + 0.004; if (sky) ae = 0.0; }
    float vis = hasSky > 0.5 ? mix(eyeSky, 1.0, smoothstep(40.0, 70.0, cameraPos.y + v.y * l)) : 1.0;
    vec3 nearAir = hasSky > 0.5 ? mix(skyAmb * 1.1, hz, 0.35 + 0.65 * smoothstep(fogFar * 0.3, fogFar, l)) : hz; // the glow around the sun belongs to the distance; shafts add the rest
    c = mix(c, mix(nearAir, hz, far) * vis, max(ae, far));
  }
  vec4 cl = soft(cloudTex); if (underwater < 0.5) c = c * cl.a + cl.rgb;
  c += volume(sky ? 1000.0 : l) * (inLava > 0.5 ? 0.0 : 1.0);
  gl_FragColor = vec4(min(c, vec3(200.0)), 1.0);
}`;

const DOWN = /* glsl */`varying vec2 vUv; uniform sampler2D tex; uniform vec2 px; uniform float first;
void main(){ vec3 s = texture2D(tex, vUv).rgb * 0.25; float k = 1.0;
  for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1) * 2.0 - 1.0, float(i >> 1) * 2.0 - 1.0); s += texture2D(tex, vUv + o * px * 0.75).rgb * 0.125 + texture2D(tex, vUv + o * px * 1.75 * vec2(1.0, 0.35)).rgb * 0.0625; }
  if (first > 0.5) { float l = dot(s, vec3(0.2126, 0.7152, 0.0722)); s *= min(1.0, 40.0 / max(l, 1e-3)); if (!(l < 1e5)) s = vec3(0.0); }
  gl_FragColor = vec4(s, 1.0); }`;
const UP = /* glsl */`varying vec2 vUv; uniform sampler2D tex, base; uniform vec2 px;
void main(){ vec3 s = vec3(0.0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture2D(tex, vUv + vec2(x, y) * px).rgb * (x == 0 ? 2.0 : 1.0) * (y == 0 ? 2.0 : 1.0) / 16.0;
  gl_FragColor = vec4(mix(texture2D(base, vUv).rgb, s, 0.62), 1.0); }`;
const EXPOSE = /* glsl */`uniform sampler2D tex, prev; uniform float speed, reset, target;
void main(){ float s = 0.0, w = 0.0; for (int y = 0; y < 6; y++) for (int x = 0; x < 6; x++) { vec2 u = (vec2(x, y) + 0.5) / 6.0; float k = 1.0 - 0.7 * length(u - 0.5); s += log(max(dot(texture2D(tex, u).rgb, vec3(0.2126, 0.7152, 0.0722)), 0.0015)) * k; w += k; }
  float e = clamp(target / exp(s / w), 0.16, 5.5), p = texture2D(prev, vec2(0.5)).r; gl_FragColor = vec4(reset > 0.5 || !(p > 0.0) ? e : mix(p, e, speed), 0.0, 0.0, 1.0); }`;
const TONE = /* glsl */`varying vec2 vUv; uniform sampler2D tex, bloom, expo; uniform float underwater, time, sunVis, aspect; uniform vec2 sunPos; uniform vec3 sunE;
vec3 aces(vec3 v){ v = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * v; vec3 a = v * (v + 0.0245786) - 0.000090537, b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b); }
void main(){
  float e = texture2D(expo, vec2(0.5)).r; vec3 c = texture2D(tex, vUv).rgb, b = texture2D(bloom, vUv).rgb; c = mix(c, b, underwater > 0.5 ? 0.22 : 0.085);
  if (sunVis > 0.0) { // lens ghosts on the line through the centre
    vec2 q = vUv - 0.5, s = sunPos - 0.5; float f = 0.0; vec3 g = vec3(0.0);
    for (int i = 0; i < 4; i++) { float k = -0.45 - float(i) * 0.38; vec2 d = (q - s * k) * vec2(aspect, 1.0); float r = 0.035 + 0.03 * float(i); g += smoothstep(r, r * 0.75, length(d)) * (0.4 + 0.6 * vec3(i == 0, i == 1 || i == 3, i > 1)) * 0.012; }
    c += g * sunE * sunVis * smoothstep(0.9, 0.2, length(s)) * smoothstep(8.0, 24.0, texture2D(tex, sunPos).r);
  }
  c = max(aces(c * e * 1.55), 0.0); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.12);
  vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.42; c = clamp(c, 0.0, 1.0); c = mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  gl_FragColor = vec4(c + (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) - 0.5) / 255.0, dot(c, vec3(0.299, 0.587, 0.114))); }`;
const FXAA = /* glsl */`varying vec2 vUv; uniform sampler2D tex; uniform vec2 px;
void main(){ vec4 m = texture2D(tex, vUv); float a = texture2D(tex, vUv + px * vec2(-1.0)).a, b = texture2D(tex, vUv + px * vec2(1.0, -1.0)).a, c = texture2D(tex, vUv + px * vec2(-1.0, 1.0)).a, d = texture2D(tex, vUv + px).a;
  float lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d))); if (hi - lo < max(0.04, hi * 0.11)) { gl_FragColor = vec4(m.rgb, 1.0); return; }
  vec2 r = vec2(-((a + b) - (c + d)), (a + c) - (b + d)); float k = 1.0 / (min(abs(r.x), abs(r.y)) + max((a + b + c + d) * 0.03125, 0.0078)); r = clamp(r * k, -8.0, 8.0) * px;
  vec3 A = 0.5 * (texture2D(tex, vUv + r * (1.0 / 3.0 - 0.5)).rgb + texture2D(tex, vUv + r * (2.0 / 3.0 - 0.5)).rgb); vec4 B = vec4(A * 0.5, 0.0) + 0.25 * (texture2D(tex, vUv - r * 0.5) + texture2D(tex, vUv + r * 0.5));
  float L = dot(B.rgb, vec3(0.299, 0.587, 0.114)); gl_FragColor = vec4(L < lo || L > hi ? A : B.rgb, 1.0); }`;

// ---------------------------------------------------------------- the renderer
const V3 = () => new THREE.Vector3(), HALF = THREE.HalfFloatType;
export class Gfx {
  constructor(renderer, U, opaque, translucent) {
    if (!renderer.extensions.get('EXT_color_buffer_float') && !renderer.extensions.get('EXT_color_buffer_half_float')) throw new Error('sin texturas HDR');
    this.r = renderer; this.U = U; this.mats = [opaque, translucent]; this.quality = 0; this.scale = 1; this.frame = 0;
    const L = buildLuts(); this.flags = L.flags;
    const add = (o) => { for (const k in o) U[k] ??= { value: o[k] }; };
    const m = new Simplex(20251), cd = new Uint8Array(256 * 256 * 4), torus = (x, z, f) => m.noise2(x / f, z / f);
    for (let z = 0; z < 256; z++) for (let x = 0; x < 256; x++) { const v = torus(x, z, 9) * 0.7 + m.noise2(x / 3.2 + 50, z / 3.2) * 0.3, i = (x + z * 256) * 4; cd[i] = v > 0.18 ? 255 : 0; cd[i + 1] = Math.min(255, Math.max(0, (v - 0.1) * 420)); cd[i + 3] = 255; }
    const cm = new THREE.DataTexture(cd, 256, 256, THREE.RGBAFormat); cm.wrapS = cm.wrapT = THREE.RepeatWrapping; cm.minFilter = cm.magFilter = THREE.LinearFilter; cm.needsUpdate = true;
    add({ hdAlb: null, hdNrm: null, tileLut: L.tileLut, blockLut: L.blockLut, biomeLut: L.biomeLut, skyLut: null, cloudMap: cm, vox: null, voxOcc: null, noise3: noiseTexture(), sunE: V3(), skyAmb: V3(), heldLight: V3(), voxInfo: new THREE.Vector4(0, 0, 0, 128),
      cloudDrift: 0, cloudOn: 1, frame: 0, underwater: 0, shadowRange: 112, eyeSky: 1, giTex: null, giGeo: null, giSize: new THREE.Vector2(1, 1), giOn: 0, copyTex: null, screen: new THREE.Vector2(1, 1), viewProj: new THREE.Matrix4(), viewMat: new THREE.Matrix4(),
      invViewProj: new THREE.Matrix4(), prevVP: new THREE.Matrix4(), trueSun: V3(), sunUp: 1, flash: 0, starry: 0, gfxOn: 0, inLava: 0, waterTint: new THREE.Color(0x3f76e4), depth: null, geo: null, geoDepth: null });
    this.vox = new Voxels(renderer, U, this.flags);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad);
    const rt = (o = {}) => new THREE.WebGLRenderTarget(1, 1, { type: HALF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    const deep = (o) => { const t = rt({ depthBuffer: true, ...o }); t.depthTexture = new THREE.DepthTexture(1, 1); t.depthTexture.type = THREE.UnsignedIntType; return t; };
    this.sceneRT = deep(); this.geoRT = deep({ type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.copyRT = rt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.hdr = rt();
    this.gi = [0, 1, 2, 3].map(() => rt({ minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })); this.cloudRT = rt(); this.volRT = rt(); this.ldr = rt({ type: THREE.UnsignedByteType });
    this.mips = [0, 1, 2, 3, 4, 5].map(() => rt()); this.ups = [0, 1, 2, 3, 4].map(() => rt()); this.expo = [rt(), rt()];
    this.skyRT = new THREE.WebGLRenderTarget(192, 128, { type: HALF, depthBuffer: false }); this.skyRT.texture.wrapS = THREE.RepeatWrapping; U.skyLut.value = this.skyRT.texture;
    this.entMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: M.entityShadowVert, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide });
    this.shadowMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: M.shadowVert, fragmentShader: M.shadowFrag, side: THREE.DoubleSide });
    this.geoMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: M.geoVert, fragmentShader: M.geoFrag });
    this.pm = {}; this.shadowCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 500); this.reset = 3;
    const P = (name, frag, uni = {}) => { this.pm[name] = new THREE.ShaderMaterial({ uniforms: { ...U, ...Object.fromEntries(Object.entries(uni).map(([k, v]) => [k, { value: v }])) }, vertexShader: QV, fragmentShader: frag, depthTest: false, depthWrite: false }); };
    this.P = P; const v2 = () => new THREE.Vector2();
    P('sky', SKYLUT); P('bg', SKYBG); P('copy', COPY, { tex: null }); P('gitemp', GITEMP, { cur: null, hist: null, reset: 0 }); P('giblur', GIBLUR, { cur: null, stp: 1 });
    P('compose', COMPOSE, { tex: null, cloudTex: null, volTex: null, halfSize: v2() }); P('down', DOWN, { tex: null, px: v2(), first: 0 }); P('up', UP, { tex: null, base: null, px: v2() });
    P('expose', EXPOSE, { tex: null, prev: null, speed: 0.05, reset: 0, target: 0.16 }); P('tone', TONE, { tex: null, bloom: null, expo: null, sunVis: 0, sunPos: v2(), aspect: 1 }); P('fxaa', FXAA, { tex: null, px: v2() });
    this.lights = []; this.w = this.h = 1;
  }

  /** switch the terrain materials between the classic look (0) and the quality tiers */
  setQuality(q) {
    if (q === this.quality) return;
    const [o, t] = this.mats, U = this.U; this.quality = q; U.gfxOn.value = q ? 1 : 0;
    if (!q) {
      const a = chunkShaders(0.5, false), b = chunkShaders(0.01, true); o.vertexShader = a.vert; o.fragmentShader = a.frag; t.vertexShader = b.vert; t.fragmentShader = b.frag; t.transparent = true; t.depthWrite = false;
    } else {
      const C = CONF[q]; o.vertexShader = t.vertexShader = M.geoVert; o.fragmentShader = M.opaqueFrag(q); t.fragmentShader = M.waterFrag(q); t.transparent = false; t.depthWrite = true;
      this.vox.resize(C.vox); this.bake(C.bake); U.shadowRange.value = C.range;
      if (!this.shadowRT || this.shadowRT.width !== C.shadow) {
        this.shadowRT?.dispose(); this.shadowRT = new THREE.WebGLRenderTarget(C.shadow, C.shadow, { depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.shadowRT.depthTexture = new THREE.DepthTexture(C.shadow, C.shadow); this.shadowRT.depthTexture.type = THREE.UnsignedIntType;
        U.shadowMap.value = this.shadowRT.depthTexture;
      }
      for (const k of ['gi', 'clouds', 'vol']) this.pm[k]?.dispose();
      this.P('gi', GI(q)); this.P('clouds', CLOUDPASS(C.cloud)); this.P('vol', VOLUME(C.vol, q)); this.reset = 3;
    }
    o.needsUpdate = t.needsUpdate = true;
  }
  bake(size) {
    if (this.hd?.[0].width === size) return; this.hd?.forEach((t) => t.dispose());
    this.hd = ['albedo', 'normal'].map((k) => {
      const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      const m = new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: QV, fragmentShader: M.bakeFrag(k), depthTest: false, depthWrite: false }); this.pass(m, t); m.dispose(); return t;
    });
    this.U.hdAlb.value = this.hd[0].texture; this.U.hdNrm.value = this.hd[1].texture; this.r.setRenderTarget(null);
  }
  resetScale() { this.scale = 1; this.resize(); }
  setSize(w, h) { this.cw = w; this.ch = h; this.resize(); }
  resize() {
    const pr = this.r.getPixelRatio() * this.scale, W = Math.max(16, Math.floor(this.cw * pr)), H = Math.max(16, Math.floor(this.ch * pr)); if (W === this.w && H === this.h) return;
    this.w = W; this.h = H; const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2);
    for (const t of [this.sceneRT, this.copyRT, this.hdr, this.ldr]) t.setSize(W, H);
    for (const t of [this.geoRT, ...this.gi, this.cloudRT, this.volRT]) t.setSize(hw, hh);
    this.mips.forEach((t, i) => t.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1)))); this.ups.forEach((t, i) => t.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
    this.U.giSize.value.set(hw, hh); this.U.screen.value.set(W, H); this.reset = 3;
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
  run(name, target, set = {}) { const m = this.pm[name]; for (const k in set) { const u = m.uniforms[k]; if (u.value?.isVector2) u.value.set(set[k][0], set[k][1]); else u.value = set[k]; } this.pass(m, target); }

  // sunlight after crossing the atmosphere, moonlight, and the average light of the sky
  updateSun(st) {
    const U = this.U, y = st.sunY, day = Math.max(0, Math.min(1, (y + 0.02) / 0.1)), rain = U.rain.value, deg = Math.asin(Math.max(-0.02, Math.min(1, y))) * 57.3, am = 1 / (Math.max(y, 0) + 0.50572 * (deg + 6.07995) ** -1.6364);
    const tr = [0.046, 0.108, 0.265].map((k) => Math.exp(-k * am * 0.9 - 0.008 * am)), clear = 1 - rain * 0.93, s = Math.max(0, Math.min(1, (y + 0.16) / 0.5)), night = 1 - s, dusk = Math.max(0, 1 - Math.abs(y - 0.03) * 5);
    if (!st.sky) { U.sunE.value.set(0, 0, 0); const f = U.fogColor.value, g = (f.r + f.g + f.b) / 3, k = st.end ? 1.7 : 0.9; U.skyAmb.value.set(...[f.r, f.g, f.b].map((v, i) => (v * 0.5 + g * 0.5) * k + (st.end ? [0.05, 0.045, 0.06] : [0.05, 0.036, 0.03])[i])); }
    else {
      if (y > -0.05) U.sunE.value.set(tr[0], tr[1], tr[2]).multiplyScalar(5.0 * day * clear); else U.sunE.value.set(0.1, 0.135, 0.22).multiplyScalar(Math.min(1, (-y - 0.05) * 6) * clear * (0.35 + 0.65 * st.moon));
      const b = s * s * (3 - 2 * s) * (1 - rain * 0.42), g = rain * 0.7, c = [0.36 + 0.3 * dusk * s, 0.55, 0.92 - 0.12 * dusk], m = (c[0] + c[1] + c[2]) / 3;
      U.skyAmb.value.set(...c.map((v, i) => (v + (m - v) * g) * b * 1.35 + [0.0075, 0.011, 0.021][i] * (0.4 + night) + st.flash * 0.9));
    }
    U.trueSun.value.copy(st.trueSun); U.flash.value = st.flash; U.starry.value = st.sky ? Math.max(0, 1 - (y + 0.2) * 5) * (1 - rain) * Math.min(1, Math.max(0, (0.08 - y) * 7)) : st.end ? 1 : 0;
  }

  renderShadows(scene, group, actors, center) {
    const cam = this.shadowCam, R = this.U.shadowRange.value, d = this.U.sunDir.value; cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.updateProjectionMatrix();
    cam.position.copy(center).addScaledVector(d, 250); cam.up.set(0, Math.abs(d.y) > 0.99 ? 0 : 1, Math.abs(d.y) > 0.99 ? 1 : 0); cam.lookAt(center); cam.updateMatrixWorld();
    this.U.shadowMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const r = this.r, bg = scene.background; scene.background = null; r.setRenderTarget(this.shadowRT); r.clear();
    const vis = scene.children.map((o) => o.visible), show = (f) => { scene.children.forEach((o, i) => { o.visible = f(o) && (vis[i] || o === group); }); };
    show((o) => o === group); const hidden = group.children.filter((m) => !m.visible); for (const m of hidden) m.visible = true; // culled sections still cast shadows
    cam.layers.set(0); scene.overrideMaterial = this.shadowMat; r.render(scene, cam); for (const m of hidden) m.visible = false;
    if (actors.size) { show((o) => actors.has(o)); const skip = []; for (const a of actors) a.traverse((o) => { if (o.visible && (o.userData.noShadow || o.material?.transparent)) { o.visible = false; skip.push(o); } }); scene.overrideMaterial = this.entMat; r.render(scene, cam); for (const o of skip) o.visible = true; }
    scene.overrideMaterial = null; scene.children.forEach((o, i) => { o.visible = vis[i]; }); scene.background = bg;
  }

  /** st: { world, group, actors, camera, sky, end, sunY, trueSun, moon, flash, underwater, inLava, drift, clouds, eyeSky, held, dt } */
  render(scene, st) {
    const { camera, group } = st, r = this.r, U = this.U, C = CONF[this.quality]; this.frame++;
    if (st.world !== this.world || st.sky !== this.wasSky) { this.world = st.world; this.wasSky = st.sky; this.reset = 3; }
    const cp = camera.position; if (this.lastPos && this.lastPos.distanceTo(cp) > 24) this.reset = 3; (this.lastPos ??= V3()).copy(cp);
    const pend = this.vox.update(st.world, cp.x, cp.z, Math.min(C.r, st.radius), this.reset ? 24 : 3); this.pending = pend;
    U.frame.value = this.frame; U.underwater.value = st.underwater ? 1 : 0; U.inLava.value = st.inLava ? 1 : 0; U.cloudDrift.value = st.drift; U.cloudOn.value = st.clouds && st.sky ? 1 : 0; U.eyeSky.value = st.eyeSky; U.heldLight.value.copy(st.held);
    this.updateSun(st); camera.updateMatrixWorld(); U.viewMat.value.copy(camera.matrixWorldInverse); U.viewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); U.invViewProj.value.copy(U.viewProj.value).invert();
    this.run('sky', this.skyRT);
    for (const a of st.actors) a.traverse((o) => { const m = o.material; if (m?.isMeshLambertMaterial && m.userData.gfxQ !== this.quality) { m.userData.gfxQ = this.quality; M.patchLambert(m, U, this.quality); } });
    if (st.sky && (this.quality > 1 || this.frame % 2 || this.reset)) { const c = cp.clone(); c.x = Math.floor(c.x / 2) * 2; c.y = Math.floor(c.y / 2) * 2; c.z = Math.floor(c.z / 2) * 2; this.renderShadows(scene, group, st.actors, c); }
    const bg = scene.background, layers = camera.layers.mask; scene.background = null;
    const gi = C.gi && !st.inLava; U.giOn.value = gi ? 1 : 0;
    if (gi) {
      const vis = scene.children.map((o) => o.visible); for (const o of scene.children) o.visible = o === group; camera.layers.set(0);
      r.setRenderTarget(this.geoRT); r.clear(); scene.overrideMaterial = this.geoMat; r.render(scene, camera); scene.overrideMaterial = null; scene.children.forEach((o, i) => { o.visible = vis[i]; });
      U.geo.value = U.giGeo.value = this.geoRT.texture; U.geoDepth.value = this.geoRT.depthTexture; const [a, b, c, d] = this.gi;
      this.run('gi', a); this.run('gitemp', b, { cur: a.texture, hist: c.texture, reset: this.reset ? 1 : 0 }); this.gi[1] = c; this.gi[2] = b; // b becomes the history
      let src = b, x = a, y = d; for (const s of [1, 2, 4, ...(this.reset ? [8] : [])]) { this.run('giblur', x, { cur: src.texture, stp: s }); src = x; [x, y] = [y, x]; }
      U.giTex.value = src.texture;
    }
    // opaque world over the sky
    r.setRenderTarget(this.sceneRT); r.clear(); this.run('bg', this.sceneRT); r.setRenderTarget(this.sceneRT); camera.layers.set(0); r.render(scene, camera);
    U.depth.value = this.sceneRT.depthTexture; this.run('copy', this.copyRT, { tex: this.sceneRT.texture }); U.copyTex.value = this.copyRT.texture;
    r.setRenderTarget(this.sceneRT); camera.layers.set(1); r.render(scene, camera); camera.layers.mask = layers; scene.background = bg;
    // air
    if (U.cloudOn.value) this.run('clouds', this.cloudRT); else { r.setRenderTarget(this.cloudRT); r.setClearColor(0, 1); r.clear(); }
    this.run('vol', this.volRT);
    this.run('compose', this.hdr, { tex: this.sceneRT.texture, cloudTex: this.cloudRT.texture, volTex: this.volRT.texture, halfSize: [this.cloudRT.width, this.cloudRT.height] });
    // bloom
    let src = this.hdr; this.mips.forEach((t, i) => { this.run('down', t, { tex: src.texture, px: [1 / src.width, 1 / src.height], first: i ? 0 : 1 }); src = t; });
    for (let i = this.ups.length - 1; i >= 0; i--) { this.run('up', this.ups[i], { tex: src.texture, base: this.mips[i].texture, px: [1 / src.width, 1 / src.height] }); src = this.ups[i]; }
    const night = st.sky ? Math.max(0, Math.min(1, -st.sunY * 5)) : 0, dark = 1 - st.eyeSky;
    this.run('expose', this.expo[1], { tex: this.mips[5].texture, prev: this.expo[0].texture, speed: 1 - Math.exp(-st.dt * 1.8), reset: this.reset ? 1 : 0, target: 0.165 * (1 - 0.62 * Math.max(night * st.eyeSky, dark * 0.75)) }); this.expo.reverse();
    const sp = cp.clone().addScaledVector(st.trueSun, 300).project(camera), v = st.sky && sp.z < 1 && Math.max(Math.abs(sp.x), Math.abs(sp.y)) < 1 && !st.underwater && st.sunY > -0.02 ? (1 - U.rain.value) * st.sunClear : 0;
    this.run('tone', this.ldr, { tex: this.hdr.texture, bloom: this.ups[0].texture, expo: this.expo[0].texture, sunVis: v, sunPos: [sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5], aspect: this.w / this.h });
    this.run('fxaa', null, { tex: this.ldr.texture, px: [1 / this.w, 1 / this.h] });
    U.prevVP.value.copy(U.viewProj.value); if (this.reset && !(pend > 24)) this.reset--;
  }
}
