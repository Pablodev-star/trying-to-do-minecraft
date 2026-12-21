// Overworld terrain, second generation: continents, erosion, ridges and rivers shape the surface; a 3D
// noise lattice carves caverns, tunnels and flooded caves down to y -64; caves have their own biomes.
// Generator (worldgen.js) mixes these methods in. Everything is a pure function of (seed, x, z) except
// the final block passes, so any chunk can be generated in any order.
import { hash3, mulberry32 } from './noise.js';
import { B } from './registry.js';
import { CH, MINY, SEA, idx } from './worldgen.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
function spline(pts, v) {
  if (v <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const t = (v - x0) / (x1 - x0); return y0 + (y1 - y0) * t * t * (3 - 2 * t); }
  return pts[pts.length - 1][1];
}
const BASE = [[-1.1, 14], [-0.72, 22], [-0.5, 34], [-0.3, 46], [-0.16, 56], [-0.07, 62.4], [0, 65], [0.2, 69], [0.5, 77], [1, 90]];
const AMP = [[-0.85, 1], [-0.5, 0.86], [-0.28, 0.5], [-0.05, 0.22], [0.25, 0.09], [0.6, 0.03]];
// cave biomes
export const CAVE = { none: 0, lush: 1, drip: 2, dark: 3 };
export const CAVE_NAMES = ['Cuevas', 'Cuevas frondosas', 'Cuevas de espeleotemas', 'Oscuridad profunda'];

export const SNOWY = new Set([7, 19, 21, 29, 31, 32, 34, 35, 37]);
export const COLD = new Set([5, 7, 19, 21, 29, 31, 32, 34, 35, 37, 38]);
export const DRY = new Set([6, 10, 17, 43]);

// trees per chunk and kinds (weighted), grass density, flowers
const V = {
  2: { trees: 0.25, kinds: ['oak', 'oak', 'fancy_oak'], grass: 0.34, tall: 0.03, fl: ['dandelion', 'poppy', 'azure_bluet', 'oxeye_daisy', 'cornflower', 'red_tulip', 'white_tulip', 'orange_tulip', 'pink_tulip'], fd: 0.05 },
  3: { trees: 8, kinds: ['oak', 'oak', 'oak', 'birch', 'fancy_oak'], grass: 0.14, tall: 0.01, fl: ['dandelion', 'poppy', 'lily_of_the_valley'], fd: 0.02, bush: ['lilac', 'rose_bush', 'peony'] },
  4: { trees: 8, kinds: ['birch', 'birch', 'tall_birch'], grass: 0.14, tall: 0.01, fl: ['lily_of_the_valley', 'dandelion', 'poppy'], fd: 0.03, bush: ['lilac', 'rose_bush', 'peony'] },
  5: { trees: 8, kinds: ['spruce', 'spruce', 'pine'], grass: 0.12, fern: 0.7, tall: 0.02, fl: ['dandelion', 'poppy'], fd: 0.008, berry: 0.006 },
  7: { trees: 0.15, kinds: ['spruce'], grass: 0.03, fl: [], fd: 0 },
  8: { trees: 1.2, kinds: ['spruce', 'spruce', 'oak'], grass: 0.1, fl: ['dandelion', 'poppy'], fd: 0.008 },
  9: { trees: 12, kinds: ['jungle', 'jungle', 'mega_jungle', 'jungle_bush', 'jungle_bush', 'fancy_oak'], grass: 0.35, fern: 0.35, tall: 0.05, fl: ['poppy', 'dandelion'], fd: 0.01, melon: 0.001 },
  10: { trees: 1, kinds: ['acacia', 'acacia', 'oak'], grass: 0.5, tall: 0.14, fl: ['dandelion', 'poppy'], fd: 0.006 },
  11: { trees: 3, kinds: ['swamp_oak'], grass: 0.2, fl: ['blue_orchid'], fd: 0.02, mush: 0.004 },
  14: { trees: 14, kinds: ['dark_oak', 'dark_oak', 'dark_oak', 'oak', 'huge_mushroom'], grass: 0.1, fl: ['lily_of_the_valley', 'poppy'], fd: 0.01, mush: 0.006, bush: ['lilac', 'rose_bush', 'peony'] },
  15: { trees: 3, kinds: ['cherry'], grass: 0.22, fl: [], fd: 0, petals: 0.22 },
  16: { trees: 1.2, kinds: ['huge_mushroom'], grass: 0, fl: [], fd: 0, mush: 0.04 },
  18: { trees: 9, kinds: ['mangrove'], grass: 0.03, fl: ['blue_orchid'], fd: 0.004 },
  33: { trees: 0, kinds: [], grass: 0, fl: [], fd: 0 },
  35: { trees: 7, kinds: ['spruce', 'pine'], grass: 0, fl: [], fd: 0 },
  36: { trees: 0.12, kinds: ['oak', 'birch'], grass: 0.45, tall: 0.08, fl: ['dandelion', 'poppy', 'allium', 'azure_bluet', 'cornflower', 'oxeye_daisy'], fd: 0.1 },
  37: { trees: 6, kinds: ['spruce', 'pine'], grass: 0.05, fern: 0.6, fl: [], fd: 0, berry: 0.003 },
  38: { trees: 6, kinds: ['mega_spruce', 'mega_spruce', 'spruce', 'pine'], grass: 0.3, fern: 0.8, tall: 0.05, fl: [], fd: 0, mush: 0.008, berry: 0.004, boulders: 0.25 },
  39: { trees: 0.1, kinds: ['oak'], grass: 0.4, tall: 0.03, fl: ['dandelion', 'poppy', 'azure_bluet'], fd: 0.03, sun: 0.05 },
  40: { trees: 4, kinds: ['oak', 'birch', 'fancy_oak'], grass: 0.2, fl: ['dandelion', 'poppy', 'allium', 'azure_bluet', 'red_tulip', 'orange_tulip', 'white_tulip', 'pink_tulip', 'oxeye_daisy', 'cornflower', 'lily_of_the_valley'], fd: 0.24, bush: ['lilac', 'rose_bush', 'peony'] },
  41: { trees: 8, kinds: ['tall_birch', 'tall_birch', 'birch'], grass: 0.2, tall: 0.03, fl: ['lily_of_the_valley', 'dandelion'], fd: 0.03, bush: ['lilac', 'peony'] },
  42: { trees: 5, kinds: ['jungle', 'jungle_bush', 'mega_jungle'], grass: 0.3, fern: 0.3, fl: [], fd: 0, bamboo: 0.2 },
  43: { trees: 3, kinds: ['oak'], grass: 0.08, fl: [], fd: 0 },
};

export const TerrainV2 = {
  // ---------------------------------------------------------------- columns
  surfaceV2(x, z, out) {
    const c = this.n1.fbm2(x / 1050, z / 1050, 5) * 1.5 + 0.14;
    const e = this.n2.fbm2(x / 820 + 77, z / 820 - 31, 3) * 1.5;
    const w = this.n3.fbm2(x / 560, z / 560, 4) * 1.5;
    const t = this.n4.fbm2(x / 1300, z / 1300, 3) * 1.55;
    const hum = this.n5.fbm2(x / 1000 + 100, z / 1000, 3) * 1.5;
    const d = this.n2.fbm2(x / 85, z / 85, 3);
    const variant = this.n5.fbm2(x / 520 - 300, z / 520 + 300, 2) * 1.4;
    const aw = Math.abs(w), ridge = 1 - Math.abs(1.5 * aw - 1) / 1; // 0 in valleys (w=0), 1 on ridges
    const r = clamp01(ridge);
    const inland = smooth(0.0, 0.34, c), land = smooth(-0.12, 0.06, c);
    const amp = spline(AMP, e) * inland;
    let h = spline(BASE, c);
    const m = amp * Math.pow(r, 1.45) * 104;
    h += m + d * lerp(2.5, lerp(3.5, 9, smooth(0.3, -0.3, e)), land);
    if (amp > 0.42) { // jagged crests
      const j = 1 - Math.abs(this.n4.noise2(x / 46, z / 46)); const j2 = 1 - Math.abs(this.n5.noise2(x / 19, z / 19));
      h += smooth(0.42, 0.85, amp) * r * r * (j * j * 24 + j2 * 7 - 12);
    }
    const dryT = t > 0.42 && hum < 0.02, bad = dryT && variant > 0.08 && c > 0.05 && amp < 0.5;
    let mesa = 0;
    if (bad) {
      const k = smooth(0.08, 0.2, variant);
      const p = smooth(-0.02, 0.1, this.n3.fbm2(x / 150, z / 150, 3)) * 20 + smooth(0.16, 0.24, this.n3.fbm2(x / 150, z / 150, 3)) * 18;
      const spires = smooth(0.62, 0.72, this.n4.noise2(x / 17, z / 17)) * 16;
      mesa = (p + spires * smooth(4, 14, p)) * k; h += mesa;
    }
    // rivers follow the valleys
    const rv = c > -0.1 ? (1 - smooth(0.028, 0.115, aw)) * smooth(-0.1, 0.0, c) : 0;
    if (rv > 0 && h > 55) { const k = smooth(0.12, 0.85, rv); h = lerp(h, 55.5 + d * 2, k); }
    const wetland = e > 0.22 && hum > 0.2 && t > -0.18 && c > 0.02 && h < 71 && h > 57;
    if (wetland) { const k = smooth(0.22, 0.34, e) * smooth(0.2, 0.32, hum); h = lerp(h, 62.3 + this.n1.noise2(x / 15, z / 15) * 1.7 + d * 0.8, k * 0.92); }
    // windswept cliffs: the ground is displaced by 3D noise
    let ov = 0;
    if (amp > 0.12 && variant > 0.2 && rv < 0.1) ov = smooth(0.12, 0.3, amp) * smooth(0.2, 0.42, variant) * 15 * smooth(66, 80, h);
    // mushroom islands rise out of the deep ocean
    let mushroom = false;
    if (c < -0.42 && variant > 0.34) { const k = smooth(0.34, 0.56, variant); h = lerp(h, 70 + d * 6, k); mushroom = h > SEA - 6; }
    h = Math.min(h, 158 + (h - 158) * 0.35);
    const hh = Math.floor(Math.min(CH - 14, Math.max(8, h)));
    const ta = t - Math.max(0, hh - 84) / 95; // colder with altitude

    let b;
    if (mushroom) b = hh >= SEA ? 16 : 0;
    else if (hh < SEA) {
      if (rv > 0.3 && c > -0.06) b = t < -0.42 ? 29 : 28;
      else if (wetland) b = t > 0.2 ? 18 : 11;
      else if (hh < 40) b = t < -0.42 ? 21 : t > 0.45 ? 27 : 26;
      else b = t > 0.42 ? 20 : t < -0.42 ? 21 : t > 0.2 ? 27 : 0;
    } else if (hh <= SEA + 2 && c < 0.03 && !wetland) b = amp > 0.25 || e < -0.45 ? 30 : t < -0.42 ? 31 : 1;
    else if (hh <= SEA + 1 && rv > 0.2) b = t < -0.42 ? 29 : 28;
    else if (bad) b = hum > -0.12 && hh > 84 ? 43 : 17;
    else if (m > 52 || hh > 128) b = ta < -0.28 ? 32 : t > 0.3 ? 33 : ta < 0.0 ? 34 : 33;
    else if (hh > 98 && ta < 0.05) b = ta < -0.2 && hum < 0.1 ? 34 : ta < -0.12 ? 35 : 36;
    else if (ov > 5) b = t > 0.4 ? 10 : 8;
    else if (hh > 86 && t < 0.42 && t > -0.45) b = variant > 0.12 && t > -0.1 && hum > -0.3 ? 15 : hum > 0.25 ? (t < -0.15 ? 5 : 3) : 36;
    else if (wetland && hh < 67) b = t > 0.2 ? 18 : 11;
    else if (t < -0.42) b = variant > 0.36 && hum < 0.1 ? 19 : hum > 0.02 ? 37 : 7;
    else if (t < -0.14) b = hum > 0.24 ? 38 : hum > -0.32 ? 5 : 2;
    else if (t < 0.2) b = hum > 0.36 ? 14 : hum > 0.06 ? (variant > 0.34 ? 40 : 3) : hum > -0.14 ? (variant > 0.2 ? 41 : 4) : variant > 0.3 ? 39 : 2;
    else if (t < 0.42) b = hum > 0.26 ? (variant > 0.2 ? 42 : 9) : hum > 0.06 ? 3 : hum > -0.12 ? 2 : 10;
    else b = hum > 0.24 ? 9 : hum > 0.02 ? 10 : 6;
    out.h = hh; out.biome = b; out.t = t; out.ta = ta; out.ov = ov; out.hum = hum; out.amp = amp; out.rv = rv;
    return out;
  },

  /** Cached per-chunk columns: heights (after overhangs), biomes, temperatures and overhang bits. */
  columns(cx, cz) {
    const key = cx + ',' + cz;
    let c = this.colCache.get(key);
    if (c) return c;
    c = { h: new Int16Array(256), b: new Uint8Array(256), t: new Float32Array(256), ta: new Float32Array(256), ov: null };
    const o = {}, amps = new Float32Array(256);
    let any = false, lo = 999, hi = 0;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const i = x | (z << 4);
      this.surfaceV2(cx * 16 + x, cz * 16 + z, o);
      c.h[i] = o.h; c.b[i] = o.biome; c.t[i] = o.t; c.ta[i] = o.ta; amps[i] = o.ov;
      if (o.ov > 1) { any = true; lo = Math.min(lo, o.h - o.ov); hi = Math.max(hi, o.h + o.ov); }
    }
    if (any) {
      const y0 = Math.max(50, Math.floor(lo)), n = Math.min(CH - 12, Math.ceil(hi)) - y0 + 1;
      const bits = new Uint8Array(256 * n);
      // noise on a 4x4x4 lattice
      const ny = (n >> 2) + 2, lat = new Float32Array(25 * ny);
      for (let j = 0; j < ny; j++) for (let k = 0; k < 5; k++) for (let i = 0; i < 5; i++) {
        const wx = cx * 16 + i * 4, wy = y0 + j * 4, wz = cz * 16 + k * 4;
        lat[i + k * 5 + j * 25] = this.cave3.noise3(wx / 34, wy / 20, wz / 34) * 0.75 + this.cave1.noise3(wx / 14 + 40, wy / 11, wz / 14) * 0.35;
      }
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const i = x | (z << 4), a = amps[i], h0 = c.h[i];
        let top = h0;
        for (let q = 0; q < n; q++) {
          const y = y0 + q;
          let s = y <= h0;
          if (a > 1) { s = y <= h0 + a * sample(lat, x, q, z); }
          if (s) { bits[i + q * 256] = 1; top = y; }
        }
        if (a > 1) c.h[i] = Math.max(top, y0);
      }
      c.ov = { y0, n, bits };
    }
    if (this.colCache.size > 1500) { let k = 0; for (const kk of this.colCache.keys()) { this.colCache.delete(kk); if (++k > 500) break; } }
    this.colCache.set(key, c);
    return c;
  },
  heightInfoV2(x, z) {
    const c = this.columns(x >> 4, z >> 4), i = (x & 15) | ((z & 15) << 4);
    return { h: c.h[i], biome: c.b[i], t: c.t[i] };
  },

  // ---- openings: where caves may break the surface, and ravines (2D, so vegetation can avoid them)
  entranceAt(x, z) { return this.cave2.noise2(x / 58 + 11, z / 58) > 0.5; },
  ravineAt(x, z) {
    if (this.cave1.noise2(x / 330 + 7, z / 330) < 0.38) return 1;
    return Math.abs(this.cave3.noise2(x / 150, z / 150) + this.cave2.noise2(x / 40, z / 40) * 0.08);
  },
  caveColumn(x, z) {
    const d = this.n4.noise2(x / 190 + 40, z / 190), n = this.n5.noise2(x / 150 + 900, z / 150);
    return (d > 0.4 ? 4 : 0) | (n > 0.4 ? CAVE.lush : n < -0.4 ? CAVE.drip : 0);
  },
  caveBiome(x, y, z) {
    if (this.dim !== 'overworld') return 0;
    const f = this.caveColumn(x, z);
    if ((f & 4) && y < -14) return CAVE.dark;
    return y < 56 ? f & 3 : 0;
  },

  // ---------------------------------------------------------------- underground (shared by both versions)
  undergroundV2(cx, cz, data, heights, biomes) {
    const x0 = cx * 16, z0 = cz * 16;
    const H = (wx, wz) => this.heightInfo(wx, wz).h;
    let hMax = 0;
    for (let i = 0; i < 256; i++) hMax = Math.max(hMax, heights[i]);
    // columns next to water keep a closed ceiling so nothing drains
    const guard = new Uint8Array(256);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      let lo = heights[x | (z << 4)];
      for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3], [1, 1], [-1, -1], [1, -1], [-1, 1]]) lo = Math.min(lo, H(x0 + x + dx, z0 + z + dz));
      guard[x | (z << 4)] = lo < SEA + 1 ? Math.max(0, Math.min(lo - 6, 50)) : 255;
    }
    // ---- noise lattice (4x4x4 cells)
    const ny = Math.ceil((hMax - MINY + 1) / 4) + 1, N = 25 * ny;
    const L = this.lat ??= Array.from({ length: 5 }, () => new Float32Array(25 * 66));
    const [ch, sa, sb, na, nb] = L;
    for (let j = 0, p = 0; j < ny; j++) for (let k = 0; k < 5; k++) for (let i = 0; i < 5; i++, p++) {
      const wx = x0 + i * 4, wy = MINY + j * 4, wz = z0 + k * 4;
      const pil = this.cave2.noise3(wx / 15, wy / 70, wz / 15);
      ch[p] = this.cave3.noise3(wx / 105, wy / 48, wz / 105) * 0.72 + this.cave1.noise3(wx / 38 + 9, wy / 24, wz / 38) * 0.28 - (wy > 20 ? (wy - 20) * 0.0055 : 0) - (pil > 0.35 ? (pil - 0.35) * 0.9 : 0) + (wy < -10 ? 0.05 : 0);
      sa[p] = this.cave1.noise3(wx / 62, wy / 40, wz / 62); sb[p] = this.cave2.noise3(wx / 62 + 20, wy / 40, wz / 62);
      na[p] = this.cave2.noise3(wx / 30 + 60, wy / 26, wz / 30); nb[p] = this.cave3.noise3(wx / 30 + 80, wy / 26, wz / 30);
    }
    void N;
    // ---- per column data
    const aq = new Float32Array(256), rav = new Float32Array(256), ent = new Uint8Array(256), cb = new Uint8Array(256);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const i = x | (z << 4), wx = x0 + x, wz = z0 + z;
      aq[i] = this.n1.noise2(wx / 130 + 500, wz / 130); rav[i] = this.ravineAt(wx, wz); ent[i] = this.entranceAt(wx, wz) ? 1 : 0; cb[i] = this.caveColumn(wx, wz);
    }
    const LV1 = 14, LV2 = -28; // flooded caves: water levels
    const fluidFor = (i, y) => (y < -54 ? B.lava : aq[i] > 0.4 && y <= LV1 && y > LV1 - 26 ? B.water : aq[i] < -0.45 && y <= LV2 ? B.water : 0);
    const barrier = (i, y) => (aq[i] > 0.36 && aq[i] <= 0.4 && y <= LV1 + 1 && y > LV1 - 27) || (aq[i] < -0.41 && aq[i] >= -0.45 && y <= LV2 + 1) || (aq[i] > 0.4 && (y === LV1 - 26 || y === LV1 - 27)) || (aq[i] < -0.45 && (y === -54 || y === -55));
    const top = (i) => Math.min(heights[i], guard[i] === 255 ? 999 : guard[i], ent[i] ? 999 : heights[i] - 5);
    const c8 = new Float32Array(40);
    for (let j = 0; j < ny - 1; j++) for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) {
      // quick reject of cells that no noise can carve (trilinear extremes are at the corners)
      let cmax = -9; const mn = [9, 9, 9, 9], mx = [-9, -9, -9, -9];
      for (let q = 0; q < 8; q++) {
        const p = i + (q & 1) + (k + ((q >> 1) & 1)) * 5 + (j + (q >> 2)) * 25;
        c8[q] = ch[p]; c8[8 + q] = sa[p]; c8[16 + q] = sb[p]; c8[24 + q] = na[p]; c8[32 + q] = nb[p];
        if (ch[p] > cmax) cmax = ch[p];
        for (let f = 0; f < 4; f++) { const v = L[f + 1][p]; if (v < mn[f]) mn[f] = v; if (v > mx[f]) mx[f] = v; }
      }
      const cheese = cmax > 0.34, spag = mn[0] < 0.1 && mx[0] > -0.1 && mn[1] < 0.1 && mx[1] > -0.1, nood = mn[2] < 0.06 && mx[2] > -0.06 && mn[3] < 0.06 && mx[3] > -0.06;
      if (!cheese && !spag && !nood) continue;
      for (let dy = 0; dy < 4; dy++) {
        const y = MINY + j * 4 + dy, fy = dy / 4;
        if (y < MINY + 5) continue;
        for (let dz = 0; dz < 4; dz++) for (let dx = 0; dx < 4; dx++) {
          const x = i * 4 + dx, z = k * 4 + dz, ci = x | (z << 4);
          if (y > top(ci)) continue;
          const fx = dx / 4, fz = dz / 4;
          let carve = cheese && tri(c8, 0, fx, fz, fy) > 0.34;
          if (!carve && spag) { const a = tri(c8, 8, fx, fz, fy), b = tri(c8, 16, fx, fz, fy); carve = a * a + b * b < (y < 0 ? 0.0085 : 0.0065); }
          if (!carve && nood) { const a = tri(c8, 24, fx, fz, fy), b = tri(c8, 32, fx, fz, fy); carve = a * a + b * b < 0.0028; }
          if (!carve || barrier(ci, y)) continue;
          const di = idx(x, y, z), id = data[di];
          if (id === 0 || id === B.water || id === B.bedrock) continue;
          data[di] = fluidFor(ci, y);
        }
      }
    }
    // ---- ravines
    for (let i = 0; i < 256; i++) {
      if (rav[i] > 0.05 || guard[i] !== 255) continue;
      const h = heights[i], bot = 6 + Math.floor(this.n2.noise2((x0 + (i & 15)) / 50, (z0 + (i >> 4)) / 50) * 8);
      for (let y = bot; y <= h; y++) {
        const f = (y - bot) / Math.max(1, h - bot);
        if (rav[i] < 0.008 + f * 0.03 + hash3(this.seed, i, y >> 2, cx ^ cz) * 0.006 && !barrier(i, y)) { const di = idx(i & 15, y, i >> 4); if (data[di] !== B.water && data[di] !== B.bedrock) data[di] = fluidFor(i, y); }
      }
    }
    this.oresV2(cx, cz, data, biomes);
    this.decorateCaves(cx, cz, data, heights, cb);
  },

  oresV2(cx, cz, data, biomes) {
    const rng = mulberry32((this.seed ^ (cx * 341873128 + cz * 132897987)) >>> 0);
    const stone = B.stone, deep = B.deepslate, tuff = B.tuff;
    const vein = (id, deepId, count, size, minY, maxY, tri2 = false) => {
      if (count < 1 && rng() > count) return;
      for (let i = 0; i < Math.max(1, count); i++) {
        const u = tri2 ? (rng() + rng()) / 2 : rng();
        let x = (rng() * 16) | 0, y = Math.floor(minY + u * (maxY - minY)), z = (rng() * 16) | 0;
        for (let k = 0; k < size; k++) {
          if (x >= 0 && x < 16 && z >= 0 && z < 16 && y > MINY && y < CH) { const di = idx(x, y, z), c = data[di]; if (c === stone) data[di] = id; else if (c === deep || c === tuff) data[di] = deepId; }
          const d = (rng() * 6) | 0;
          if (d === 0) x++; else if (d === 1) x--; else if (d === 2) y++; else if (d === 3) y--; else if (d === 4) z++; else z--;
        }
      }
    };
    // big rounded blobs of other rocks
    const blob = (id, count, r, minY, maxY, ok) => {
      for (let i = 0; i < count; i++) {
        const bx = rng() * 16, by = minY + rng() * (maxY - minY), bz = rng() * 16, rr = r * (0.6 + rng() * 0.6);
        for (let y = Math.max(MINY + 1, Math.floor(by - rr)); y <= Math.min(CH - 1, by + rr); y++) for (let z = Math.max(0, Math.floor(bz - rr)); z <= Math.min(15, bz + rr); z++) for (let x = Math.max(0, Math.floor(bx - rr)); x <= Math.min(15, bx + rr); x++) {
          const d2 = (x - bx) ** 2 + ((y - by) * 1.3) ** 2 + (z - bz) ** 2;
          if (d2 < rr * rr) { const di = idx(x, y, z); if (ok(data[di])) data[di] = id; }
        }
      }
    };
    const isStone = (c) => c === stone, isDeep = (c) => c === deep;
    blob(B.granite, 2, 4, 0, 100, isStone); blob(B.diorite, 2, 4, 0, 100, isStone); blob(B.andesite, 2, 4, 0, 100, isStone);
    blob(B.dirt, 2, 3, 0, 110, isStone); blob(B.gravel, 2, 3, -60, 110, (c) => isStone(c) || isDeep(c)); blob(B.tuff, 3, 4.5, -62, 2, isDeep);
    vein(B.coal_ore, B.deepslate_coal_ore, 14, 14, 0, 150); vein(B.coal_ore, B.deepslate_coal_ore, 8, 12, 90, 170);
    vein(B.iron_ore, B.deepslate_iron_ore, 9, 8, -24, 56, true); vein(B.iron_ore, B.deepslate_iron_ore, 8, 8, 80, 180); vein(B.iron_ore, B.deepslate_iron_ore, 4, 4, -64, 72);
    vein(B.copper_ore, B.deepslate_copper_ore, 11, 11, -16, 96, true);
    vein(B.gold_ore, B.deepslate_gold_ore, 4, 8, -64, 32, true);
    vein(B.redstone_ore, B.deepslate_redstone_ore, 4, 8, -64, 15); vein(B.redstone_ore, B.deepslate_redstone_ore, 6, 8, -96, -32, true);
    vein(B.lapis_ore, B.deepslate_lapis_ore, 2, 7, -32, 32, true); vein(B.lapis_ore, B.deepslate_lapis_ore, 2, 6, -64, 64);
    vein(B.diamond_ore, B.deepslate_diamond_ore, 5, 6, -110, 16, true); vein(B.diamond_ore, B.deepslate_diamond_ore, 0.12, 14, -62, -20);
    const b0 = biomes[136];
    if (b0 === 17 || b0 === 43) vein(B.gold_ore, B.deepslate_gold_ore, 12, 8, 32, 110);
    if ([8, 32, 33, 34, 35, 36].includes(b0)) vein(B.emerald_ore, B.deepslate_emerald_ore, 14, 2, -16, 150);
    // large copper / iron lodes with raw metal inside
    if (rng() < 0.05) {
      const cop = rng() < 0.5, y0 = cop ? 10 + rng() * 34 : -50 + rng() * 30, or = cop ? B.copper_ore : B.deepslate_iron_ore, raw = cop ? B.raw_copper_block : B.raw_iron_block, fill = cop ? B.granite : B.tuff;
      let x = 8, y = y0, z = 8, a = rng() * 6.28;
      for (let s = 0; s < 22; s++) {
        for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) {
          const px = Math.round(x) + dx, py = Math.round(y) + dy, pz = Math.round(z) + dz;
          if (px < 0 || px > 15 || pz < 0 || pz > 15 || dx * dx + dy * dy + dz * dz > 5) continue;
          const di = idx(px, py, pz); if (data[di] !== stone && data[di] !== deep) continue;
          const r = rng(); data[di] = r < 0.04 ? raw : r < 0.3 ? or : fill;
        }
        x += Math.cos(a) * 1.1; z += Math.sin(a) * 1.1; y += (rng() - 0.5) * 1.6; a += (rng() - 0.5) * 0.7;
      }
    }
    // amethyst geode
    if (rng() < 0.03) {
      const gx = 6 + ((rng() * 4) | 0), gy = -50 + ((rng() * 75) | 0), gz = 6 + ((rng() * 4) | 0);
      for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) for (let dz = -6; dz <= 6; dz++) {
        const x = gx + dx, y = gy + dy, z = gz + dz;
        if (x < 0 || x > 15 || z < 0 || z > 15) continue;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + hash3(this.seed, x, y, z) * 0.5;
        if (d > 6) continue;
        const di = idx(x, y, z);
        data[di] = d > 5.2 ? B.smooth_basalt : d > 4.4 ? B.calcite : d > 3.5 ? (rng() < 0.12 ? B.budding_amethyst : B.amethyst_block) : 0;
        if (d <= 3.5 && d > 2.6 && dy < 0 && rng() < 0.3) data[di] = B.amethyst_cluster;
      }
    }
  },

  decorateCaves(cx, cz, data, heights, cb) {
    const rng = mulberry32((this.seed ^ (cx * 91138233 + cz * 40503 + 17)) >>> 0);
    const put = (x, y, z, id, meta = 0) => { const i = idx(x, y, z); data[i] = id; if (meta) (this.pendingMeta ??= []).push([cx, cz, i, meta]); };
    const ROCK = this.rockSet ??= new Set([B.stone, B.deepslate, B.granite, B.diorite, B.andesite, B.tuff, B.dirt, B.gravel, B.calcite, B.smooth_basalt]);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const f = cb[x | (z << 4)], hTop = Math.min(heights[x | (z << 4)] - 6, 60);
      for (let y = MINY + 5; y < hTop; y++) {
        const i = idx(x, y, z), id = data[i];
        if (id !== 0 && id !== B.water) continue;
        const biome = (f & 4) && y < -14 ? CAVE.dark : f & 3;
        const below = data[i - 256], above = data[i + 256];
        const floor = ROCK.has(below), ceil = ROCK.has(above);
        if (!floor && !ceil) continue;
        const r = rng();
        if (biome === CAVE.lush) {
          if (floor) {
            data[i - 256] = r < 0.8 ? B.moss_block : B.clay;
            if (id === 0 && r < 0.8) { const q = rng(); if (q < 0.1) put(x, y, z, B.moss_carpet); else if (q < 0.3) put(x, y, z, B.short_grass); else if (q < 0.33) put(x, y, z, B.azalea); else if (q < 0.35) put(x, y, z, B.flowering_azalea); else if (q < 0.365 && !data[i + 256] && !data[i + 512]) { put(x, y, z, B.big_dripleaf, 1); put(x, y + 1, z, B.big_dripleaf); } }
            else if (id === B.water && rng() < 0.2) put(x, y, z, B.seagrass);
          }
          if (ceil && id === 0 && data[i] === 0) {
            data[i + 256] = r < 0.75 ? B.moss_block : r < 0.85 ? B.rooted_dirt : above;
            const q = rng();
            if (q < 0.13) { const l = 1 + ((rng() * 7) | 0); for (let k = 0; k < l && y - k > MINY + 4 && data[i - k * 256] === 0; k++) put(x, y - k, z, rng() < 0.3 ? B.cave_vines_lit : B.cave_vines); } else if (q < 0.14) put(x, y, z, B.spore_blossom); else if (q < 0.2) put(x, y, z, B.hanging_roots);
          }
        } else if (biome === CAVE.drip) {
          if (floor && r < 0.6) data[i - 256] = B.dripstone_block;
          if (ceil && r > 0.35) data[i + 256] = B.dripstone_block;
          if (id === 0 && floor && rng() < 0.16) { const l = 1 + ((rng() * 3.4) | 0); data[i - 256] = B.dripstone_block; for (let k = 0; k < l && data[i + k * 256] === 0; k++) put(x, y + k, z, B.pointed_dripstone, k === l - 1 ? 0 : k === 0 && l > 2 ? 4 : 2); }
          else if (id === 0 && ceil && rng() < 0.2) { const l = 1 + ((rng() * 4.4) | 0); data[i + 256] = B.dripstone_block; for (let k = 0; k < l && data[i - k * 256] === 0; k++) put(x, y - k, z, B.pointed_dripstone, 1 | (k === l - 1 ? 0 : k === 0 && l > 2 ? 4 : 2)); }
        } else if (biome === CAVE.dark) {
          if (floor && id === 0) {
            if (r < 0.82) data[i - 256] = B.sculk;
            const q = rng();
            if (q < 0.008) put(x, y, z, B.sculk_sensor); else if (q < 0.0105) put(x, y, z, B.sculk_shrieker); else if (q < 0.013) put(x, y, z, B.sculk_catalyst); else if (q < 0.12 && r >= 0.82) put(x, y, z, B.sculk_vein, 32);
          }
          if (ceil && id === 0 && r < 0.3) data[i + 256] = B.sculk;
        } else {
          if (id === 0 && ceil && r < 0.012) put(x, y, z, B.glow_lichen, 16);
          else if (id === 0 && floor && r > 0.994) put(x, y, z, r > 0.997 ? B.brown_mushroom : B.red_mushroom);
          else if (id === 0 && floor && r > 0.988 && y < 40) put(x, y, z, B.pointed_dripstone);
          else if (id === 0 && ceil && r > 0.988 && y < 40) put(x, y, z, B.pointed_dripstone, 1);
          if (id === B.water && floor && r < 0.05) put(x, y, z, B.seagrass);
        }
      }
    }
  },

  // ---------------------------------------------------------------- the surface
  genOverworldV2(cx, cz, data, biomes) {
    const x0 = cx * 16, z0 = cz * 16, col = this.columns(cx, cz);
    biomes.set(col.b);
    const Ht = (x, z) => (x >= 0 && x < 16 && z >= 0 && z < 16 ? col.h[x | (z << 4)] : this.heightInfoV2(x0 + x, z0 + z).h);
    const bands = [B.terracotta, B.terracotta, B.orange_terracotta, B.terracotta, B.yellow_terracotta, B.terracotta, B.orange_terracotta, B.red_terracotta, B.red_terracotta, B.terracotta, B.brown_terracotta, B.white_terracotta, B.light_gray_terracotta, B.terracotta, B.orange_terracotta, B.terracotta];
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const i = x | (z << 4), wx = x0 + x, wz = z0 + z, h = col.h[i], b = col.b[i], ta = col.ta[i];
      const r = hash3(this.seed, wx, 0, wz);
      const deepTop = Math.floor(r * 8);
      const slope = Math.max(Math.abs(Ht(x + 1, z) - h), Math.abs(Ht(x - 1, z) - h), Math.abs(Ht(x, z + 1) - h), Math.abs(Ht(x, z - 1) - h));
      const patch = this.n2.noise2(wx / 26, wz / 26);
      // rock up to the surface
      for (let y = MINY; y <= h; y++) data[i | ((y - MINY) << 8)] = y === MINY || (y < MINY + 4 && hash3(this.seed, wx, y, wz) * 4 > y - MINY) ? B.bedrock : y < deepTop ? B.deepslate : B.stone;
      // surface materials
      let topId = B.grass_block, under = B.dirt, depth = 3 + Math.floor(r * 2);
      const cliff = slope >= 4;
      switch (b) {
        case 0: case 26: topId = patch > 0.45 ? B.gravel : patch < -0.6 ? B.clay : b === 26 && r < 0.4 ? B.gravel : B.sand; under = topId === B.clay ? B.clay : B.sand; break;
        case 27: topId = patch < -0.62 ? B.clay : B.sand; under = B.sand; break;
        case 20: topId = B.sand; under = B.sand; break;
        case 21: topId = B.gravel; under = B.gravel; break;
        case 28: case 29: if (h >= SEA) { topId = b === 29 ? B.snowy_grass : B.grass_block; } else { topId = patch > 0.35 ? B.gravel : patch < -0.45 ? B.clay : B.sand; under = B.dirt; } break;
        case 1: case 31: topId = B.sand; under = B.sand; depth = 4; break;
        case 30: topId = r < 0.4 ? B.gravel : r < 0.55 ? B.andesite : B.stone; under = B.stone; break;
        case 6: topId = B.sand; under = B.sand; depth = 5; break;
        case 17: case 43: topId = h > 80 && b === 43 ? (patch > 0.3 ? B.coarse_dirt : B.grass_block) : patch > 0.6 ? B.coarse_dirt : B.red_sand; under = B.red_sand; depth = 2; break;
        case 5: topId = patch > 0.45 ? B.podzol : B.grass_block; break;
        case 38: topId = patch > 0.1 ? B.podzol : patch < -0.55 ? B.coarse_dirt : B.grass_block; break;
        case 16: topId = B.mycelium; break;
        case 18: topId = h < SEA || r < 0.55 ? B.mud : B.grass_block; under = B.mud; break;
        case 11: topId = h < SEA ? (r < 0.2 ? B.clay : B.dirt) : B.grass_block; break;
        case 7: case 37: case 35: topId = B.snowy_grass; break;
        case 19: topId = r < 0.25 ? B.packed_ice : B.snowy_grass; break;
        case 34: topId = cliff ? B.stone : B.snow_block; under = B.stone; break;
        case 32: topId = cliff ? (r < 0.3 ? B.packed_ice : B.stone) : B.snow_block; under = r < 0.5 ? B.snow_block : B.stone; break;
        case 33: topId = patch > 0.5 ? B.calcite : patch < -0.55 ? B.gravel : r < 0.12 ? B.andesite : B.stone; under = patch > 0.5 ? B.calcite : B.stone; break;
        case 8: if (cliff || patch > 0.35) { topId = patch > 0.7 ? B.gravel : B.stone; under = B.stone; } break;
        case 10: if (patch > 0.6) topId = B.coarse_dirt; break;
      }
      if (cliff && h >= SEA && ![17, 43, 6, 1, 31, 32, 34, 33, 30].includes(b)) { topId = r < 0.2 ? B.andesite : r < 0.3 ? B.cobblestone : B.stone; under = B.stone; }
      if (h < SEA && topId === B.grass_block) topId = B.dirt;
      for (let k = 0; k <= depth; k++) data[idx(x, h - k, z)] = k === 0 ? topId : under;
      if (b === 6 || b === 1 || b === 31) for (let k = depth + 1; k < depth + 5; k++) data[idx(x, h - k, z)] = B.sandstone;
      if (b === 17 || b === 43) { const w = Math.floor(this.n5.noise2(wx / 90, wz / 90) * 2.4); for (let y = h - (h > 80 || slope >= 3 ? 1 : 3); y > Math.max(50, h - 60); y--) data[idx(x, y, z)] = bands[(((y + w) % 16) + 16) % 16]; if (slope >= 3 && b === 17) data[idx(x, h, z)] = bands[(((h + w) % 16) + 16) % 16]; }
      // overhangs: hollow out what the 3D shape leaves open and dress the ledges
      if (col.ov) {
        const { y0, n, bits } = col.ov;
        let open = false;
        for (let q = Math.min(n - 1, h - y0); q >= 0; q--) {
          const di = idx(x, y0 + q, z);
          if (!bits[i + q * 256]) { data[di] = 0; open = true; } else if (open) { if (![17, 43].includes(b)) { data[di] = r < 0.5 ? B.stone : topId === B.stone ? B.stone : B.grass_block; } open = false; }
        }
      }
      // sea, ice, snow
      const frozen = SNOWY.has(b);
      for (let y = h + 1; y <= SEA; y++) data[idx(x, y, z)] = B.water;
      if (h < SEA && frozen && (b !== 21 || patch > -0.35)) data[idx(x, SEA, z)] = B.ice;
      if (b === 21) { // icebergs
        const ib = this.n3.noise2(wx / 38 + 60, wz / 38);
        if (ib > 0.52) { const s = (ib - 0.52) * 60, up = Math.floor(Math.min(20, s * (0.8 + this.n4.noise2(wx / 7, wz / 7) * 0.4))), dn = Math.floor(s * 1.4); for (let y = Math.max(h + 1, SEA - dn); y <= SEA + up; y++) data[idx(x, y, z)] = y === SEA + up && up > 1 ? B.snow_block : hash3(this.seed, wx, y >> 1, wz) < 0.12 ? B.blue_ice : B.packed_ice; }
      }
      if (h >= SEA && (frozen || ta < -0.44) && !(cliff && b === 32) && data[idx(x, h, z)] !== B.water && b !== 21) data[idx(x, h + 1, z)] = B.snow;
    }
    this.undergroundV2(cx, cz, data, col.h, biomes);
    this.groundCover(cx, cz, data, col);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) this.featuresV2(cx + dx, cz + dz, cx, cz, data);
    this.placeLate(cx, cz, data);
  },

  // grass, flowers, water plants: one decision per column of this chunk
  groundCover(cx, cz, data, col) {
    const x0 = cx * 16, z0 = cz * 16, s = this.seed + 13;
    const meta8 = (x, y, z) => (this.pendingMeta ??= []).push([cx, cz, idx(x, y, z), 8]);
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const i = x | (z << 4), wx = x0 + x, wz = z0 + z, h = col.h[i], b = col.b[i];
      const r = hash3(s, wx, 1, wz), q = hash3(s, wx, 2, wz), g = data[idx(x, h, z)], a = idx(x, h + 1, z);
      if (h < SEA) {
        if (data[a] !== B.water) continue;
        const depth = SEA - h, k = this.n3.noise2(wx / 22 + 7, wz / 22);
        if ([0, 26, 27].includes(b)) {
          if (k > 0.25 && r < 0.3 && depth > 6) { const len = Math.min(depth - 2, 4 + Math.floor(q * 26)); for (let y = 1; y <= len; y++) data[idx(x, h + y, z)] = B.kelp; } else if (r < (b === 27 ? 0.25 : 0.12)) data[a] = B.seagrass;
        } else if (b === 28 || b === 11 || b === 18) { if (r < 0.16) data[a] = B.seagrass; else if (b !== 28 && r > 0.9 && depth <= 4 && data[idx(x, SEA + 1, z)] === 0) data[idx(x, SEA + 1, z)] = B.lily_pad; } else if (b === 20) {
          if (k > 0.05 && depth > 3) {
            const kind = Math.floor(q * 4), CB = [B.tube_coral_block, B.brain_coral_block, B.fire_coral_block, B.horn_coral_block], CR = [B.tube_coral, B.brain_coral, B.fire_coral, B.horn_coral];
            if (r < 0.16) { const t = 1 + Math.floor(hash3(s, wx, 3, wz) * Math.min(4, depth - 2)); for (let y = 1; y <= t; y++) data[idx(x, h + y, z)] = CB[kind]; if (t < depth - 1) data[idx(x, h + t + 1, z)] = r < 0.03 ? B.sea_pickle : CR[(kind + 1) & 3]; } else if (r < 0.34) data[a] = CR[kind]; else if (r < 0.36) data[a] = B.sea_pickle; else if (r < 0.5) data[a] = B.seagrass;
          } else if (r < 0.2) data[a] = B.seagrass;
        }
        continue;
      }
      if (data[a] !== 0 && data[a] !== B.snow) continue;
      const v = V[b];
      if (b === 6 || b === 17 || b === 43) { if (g === B.sand || g === B.red_sand || g === B.coarse_dirt) { if (r < 0.012) data[a] = B.dead_bush; else if (r < 0.018 && b !== 43) { const hh = 1 + Math.floor(q * 3); for (let k = 0; k < hh; k++) data[a + k * 256] = B.cactus; } } if (b !== 43) continue; }
      if (g === B.sand || g === B.mud || g === B.grass_block) { // sugar cane by the water
        if (h === SEA && r < 0.22 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => this.heightInfoV2(wx + dx, wz + dz).h < SEA)) { const hh = 1 + Math.floor(q * 3); if (!SNOWY.has(b)) for (let k = 0; k < hh; k++) data[a + k * 256] = B.sugar_cane; continue; }
      }
      if (!v || !(g === B.grass_block || g === B.podzol || g === B.snowy_grass || g === B.mycelium || g === B.coarse_dirt)) continue;
      const pn = this.n4.noise2(wx / 13 + 31, wz / 13);
      let acc = 0;
      const hit = (p) => { const l = acc; acc += p; return r >= l && r < acc; };
      const tall = (id) => { data[a] = id; data[a + 256] = id; meta8(x, h + 2, z); };
      if (v.fl.length && pn > (v.fd > 0.08 ? -0.1 : 0.15) && hit(v.fd * 2)) { const fi = v.fd > 0.08 ? Math.floor((this.n5.noise2(wx / 30, wz / 30) * 0.5 + 0.5) * 0.7 * v.fl.length + q * 0.3 * v.fl.length) : Math.floor(q * v.fl.length); data[a] = B[v.fl[Math.min(v.fl.length - 1, fi)]]; } else if (v.petals && pn > -0.1 && hit(v.petals)) data[a] = B.pink_petals; else if (v.sun && pn > 0.1 && hit(v.sun)) tall(B.sunflower); else if (v.bush && pn > 0.45 && hit(0.03)) tall(B[v.bush[Math.floor(q * v.bush.length)]]); else if (v.berry && hit(v.berry)) data[a] = B.sweet_berry_bush; else if (v.mush && hit(v.mush)) data[a] = q < 0.5 ? B.brown_mushroom : B.red_mushroom; else if (v.melon && hit(v.melon)) data[a] = B.melon; else if (hit(0.0004)) data[a] = B.pumpkin; else if (v.tall && pn > 0 && hit(v.tall * 2)) tall(q < (v.fern ?? 0) ? B.large_fern : B.tall_grass); else if (hit(v.grass * (0.55 + pn * 0.6))) data[a] = q < (v.fern ?? 0) ? B.fern : B.short_grass;
    }
  },

  featuresV2(fcx, fcz, cx, cz, data) {
    const rng = mulberry32((this.seed * 31 + fcx * 73856093 ^ fcz * 19349663) >>> 0);
    const ox = cx * 16, oz = cz * 16, soft = this.softSet ??= new Set([0, B.short_grass, B.fern, B.tall_grass, B.large_fern, B.snow, B.vine, B.pink_petals, B.dandelion, B.poppy, ...['oak', 'birch', 'spruce', 'jungle', 'acacia', 'dark_oak', 'cherry', 'mangrove', 'azalea'].map((w) => B[w + '_leaves'])]);
    const set = (wx, wy, wz, id, force = false, meta = 0) => {
      const x = wx - ox, z = wz - oz;
      if (x < 0 || x >= 16 || z < 0 || z >= 16 || wy <= MINY || wy >= CH) return;
      const i = idx(x, wy, z);
      if (force || soft.has(data[i])) { data[i] = id; if (meta) (this.pendingMeta ??= []).push([cx, cz, i, meta]); }
    };
    const col = this.columns(fcx, fcz);
    const seen = new Set(col.b);
    for (const b of seen) {
      const v = V[b];
      if (b === 19) { // ice spikes
        for (let n = 0; n < 3; n++) {
          const x = (rng() * 16) | 0, z = (rng() * 16) | 0, big = rng() < 0.15, i = x | (z << 4);
          const hh = big ? 22 + rng() * 22 : 7 + rng() * 10, rad = big ? 2.6 : 1.8 + rng();
          if (col.b[i] !== 19 || col.h[i] < SEA) continue;
          for (let k = -2; k < hh; k++) { const rr = rad * (1 - k / hh) ** 0.7; for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) if (dx * dx + dz * dz <= rr * rr + 0.2) set(fcx * 16 + x + dx, col.h[i] + 1 + k, fcz * 16 + z + dz, B.packed_ice, true); }
        }
        continue;
      }
      if (!v) continue;
      if (v.boulders && rng() < v.boulders) this.boulder(fcx * 16 + 8, fcz * 16 + 8, rng, set);
      const nT = Math.floor(v.trees) + (rng() < v.trees % 1 ? 1 : 0);
      const placed = [];
      for (let n = 0; n < nT; n++) {
        const x = (rng() * 16) | 0, z = (rng() * 16) | 0, kind = v.kinds[(rng() * v.kinds.length) | 0], seed = (rng() * 1e9) | 0;
        const i = x | (z << 4), h = col.h[i];
        if (col.b[i] !== b || h < (kind === 'mangrove' || kind === 'swamp_oak' ? SEA - 2 : SEA)) continue;
        const gap = kind === 'dark_oak' || kind.startsWith('mega') ? 16 : kind === 'jungle_bush' ? 2 : 7;
        if (placed.some(([a, c]) => (a - x) ** 2 + (c - z) ** 2 < gap)) continue;
        const wx = fcx * 16 + x, wz = fcz * 16 + z;
        if (this.entranceAt(wx, wz) || this.ravineAt(wx, wz) < 0.06) continue;
        const slope = Math.max(Math.abs(this.heightInfoV2(wx + 1, wz).h - h), Math.abs(this.heightInfoV2(wx - 1, wz).h - h), Math.abs(this.heightInfoV2(wx, wz + 1).h - h));
        if (slope > 3) continue;
        placed.push([x, z]);
        this.treeV2(kind, wx, h + 1, wz, mulberry32(seed), set);
      }
      if (v.bamboo && b === 42) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        const i = x | (z << 4); if (col.b[i] !== 42 || fcx !== cx || fcz !== cz) continue;
        const wx = fcx * 16 + x, wz = fcz * 16 + z;
        if (this.n3.noise2(wx / 26, wz / 26) > -0.1 && hash3(this.seed, wx, 5, wz) < v.bamboo && data[idx(x, col.h[i], z)] === B.grass_block && soft.has(data[idx(x, col.h[i] + 1, z)])) { const l = 7 + Math.floor(hash3(this.seed, wx, 6, wz) * 8); for (let k = 1; k <= l; k++) set(wx, col.h[i] + k, wz, B.bamboo, false, k > l - 3 ? 1 : 0); }
      }
    }
  },

  boulder(x, z, rng, set) {
    const h = this.heightInfoV2(x, z).h, r = 1.4 + rng() * 1.1;
    for (let dx = -3; dx <= 3; dx++) for (let dy = -2; dy <= 3; dy++) for (let dz = -3; dz <= 3; dz++) if (dx * dx + dy * dy * 1.2 + dz * dz < r * r + rng() * 0.8) set(x + dx, h + dy, z + dz, B.mossy_cobblestone, true);
  },

  treeV2(kind, x, y, z, rng, set) {
    const leafBall = (L, cx, cy, cz, r, ry = r) => { const R = Math.ceil(r); for (let dy = -Math.ceil(ry); dy <= ry; dy++) for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) { const d = (dx * dx + dz * dz) / (r * r) + (dy * dy) / (ry * ry); if (d < 1 && (d < 0.7 || rng() < 0.75)) set(cx + dx, cy + dy, cz + dz, L); } };
    const vines = (cx, cy, cz, r, n) => { for (let i = 0; i < n; i++) { const s = (rng() * 4) | 0, o = Math.round((rng() - 0.5) * 2 * (r - 1)), [dx, dz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][s]; const vx = cx + dx * r + (dx ? 0 : o), vz = cz + dz * r + (dz ? 0 : o), l = 2 + ((rng() * 5) | 0); for (let k = 0; k < l; k++) set(vx, cy - k, vz, B.vine, false, 1 << s); } };
    switch (kind) {
      case 'huge_mushroom': this.hugeMushroom(x, y, z, rng() < 0.5, rng, set); return;
      case 'fancy_oak': {
        const h = 8 + ((rng() * 5) | 0), W = B.oak_log, L = B.oak_leaves;
        for (let k = -1; k < h; k++) set(x, y + k, z, W, true);
        leafBall(L, x, y + h, z, 2.9, 2.3);
        const n = 3 + ((rng() * 3) | 0), a0 = rng() * 6.28;
        for (let b = 0; b < n; b++) { const a = a0 + b / n * 6.28, l = 2.5 + rng() * 2.5, by = y + Math.floor(h * (0.45 + rng() * 0.4)); let ex = 0, ey = 0, ez = 0; for (let s = 0; s <= l; s++) { ex = Math.round(x + Math.cos(a) * s); ez = Math.round(z + Math.sin(a) * s); ey = by + Math.round(s * 0.55); set(ex, ey, ez, W, true); } leafBall(L, ex, ey + 1, ez, 2.5, 1.9); }
        return;
      }
      case 'tall_birch': { const h = 8 + ((rng() * 4) | 0); for (let k = 0; k < h; k++) set(x, y + k, z, B.birch_log, true); leafBall(B.birch_leaves, x, y + h - 2, z, 2.6, 2.6); set(x, y + h, z, B.birch_leaves); set(x, y + h + 1, z, B.birch_leaves); return; }
      case 'pine': { const h = 9 + ((rng() * 5) | 0); for (let k = 0; k < h; k++) set(x, y + k, z, B.spruce_log, true); for (let k = 0; k < 5; k++) { const r = [0, 1, 1, 2, 1][k]; for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.abs(dx) + Math.abs(dz) <= r + 0.5 || r === 1) set(x + dx, y + h - k, z + dz, B.spruce_leaves); } set(x, y + h + 1, z, B.spruce_leaves); return; }
      case 'mega_spruce': {
        const h = 18 + ((rng() * 12) | 0), pine = rng() < 0.35;
        for (let k = -1; k < h; k++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(x + a, y + k, z + b, B.spruce_log, true);
        const start = pine ? h - 7 : 5; let r = 0;
        for (let k = h + 1; k >= start; k--) { const mx = 1.2 + (h + 1 - k) * 0.24; r = (h + 1 - k) % 3 === 0 ? Math.max(1, mx * 0.55) : Math.min(5.2, mx + ((h + 1 - k) % 3) * 0.6); const R = Math.ceil(r); for (let dx = -R; dx <= R + 1; dx++) for (let dz = -R; dz <= R + 1; dz++) if ((dx - 0.5) ** 2 + (dz - 0.5) ** 2 < r * r + 0.3) set(x + dx, y + k, z + dz, B.spruce_leaves); }
        for (let dx = -4; dx <= 5; dx++) for (let dz = -4; dz <= 5; dz++) if ((dx - 0.5) ** 2 + (dz - 0.5) ** 2 < 18 && rng() < 0.7) { const gh = this.heightInfo(x + dx, z + dz).h; if (Math.abs(gh - y) < 3 && gh >= SEA) set(x + dx, gh, z + dz, B.podzol, true); }
        return;
      }
      case 'mega_jungle': {
        const h = 18 + ((rng() * 12) | 0), W = B.jungle_log, L = B.jungle_leaves;
        for (let k = -1; k < h; k++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) set(x + a, y + k, z + b, W, true);
        leafBall(L, x, y + h, z, 5, 2.4); leafBall(L, x + 1, y + h + 1, z + 1, 3.4, 1.8);
        for (let b = 0; b < 3; b++) { const a = rng() * 6.28, by = y + Math.floor(h * (0.4 + rng() * 0.4)); let ex = x, ez = z, ey = by; for (let s = 0; s < 5; s++) { ex = Math.round(x + Math.cos(a) * s); ez = Math.round(z + Math.sin(a) * s); ey = by + (s >> 1); set(ex, ey, ez, W, true); } leafBall(L, ex, ey + 1, ez, 2.8, 1.5); }
        for (let i = 0; i < 26; i++) { const k = 2 + ((rng() * (h - 4)) | 0), s = (rng() * 4) | 0, o = (rng() * 2) | 0; const p = [[o, -1], [2, o], [o, 2], [-1, o]][s]; set(x + p[0], y + k, z + p[1], B.vine, false, 1 << s); }
        vines(x, y + h - 1, z, 5, 8);
        return;
      }
      case 'jungle_bush': set(x, y, z, B.jungle_log, true); leafBall(B.oak_leaves, x, y + 1, z, 2.4, 1.6); return;
      case 'swamp_oak': { const h = 5 + ((rng() * 3) | 0); for (let k = -1; k < h; k++) set(x, y + k, z, B.oak_log, true); for (let k = -3; k < 0; k++) set(x, y + k, z, B.oak_log, true); leafBall(B.oak_leaves, x, y + h - 1, z, 3.6, 1.6); set(x, y + h + 1, z, B.oak_leaves); vines(x, y + h - 2, z, 4, 7); return; }
      case 'azalea': { const h = 4 + ((rng() * 2) | 0); for (let k = 0; k < h; k++) set(x, y + k, z, B.oak_log, true); leafBall(B.azalea_leaves, x, y + h, z, 2.8, 1.7); for (let i = 0; i < 10; i++) set(x + ((rng() * 5) | 0) - 2, y + h + ((rng() * 3) | 0) - 1, z + ((rng() * 5) | 0) - 2, B.flowering_azalea_leaves); return; }
      default: this.tree(kind, x, y, z, rng, set);
    }
  },
};

function tri(c, o, fx, fz, fy) {
  const a = c[o] + (c[o + 1] - c[o]) * fx, b = c[o + 2] + (c[o + 3] - c[o + 2]) * fx, d = c[o + 4] + (c[o + 5] - c[o + 4]) * fx, e = c[o + 6] + (c[o + 7] - c[o + 6]) * fx;
  const p = a + (b - a) * fz, q = d + (e - d) * fz;
  return p + (q - p) * fy;
}
// trilinear sample of a 5x5xN lattice with 4-block cells, at local x, y (from the lattice base), z
function sample(l, x, y, z) {
  const i = x >> 2, k = z >> 2, j = y >> 2, fx = (x & 3) / 4, fz = (z & 3) / 4, fy = (y & 3) / 4, p = i + k * 5 + j * 25;
  const a = l[p] + (l[p + 1] - l[p]) * fx, b = l[p + 5] + (l[p + 6] - l[p + 5]) * fx, c = l[p + 25] + (l[p + 26] - l[p + 25]) * fx, d = l[p + 30] + (l[p + 31] - l[p + 30]) * fx;
  const e = a + (b - a) * fz, f = c + (d - c) * fz;
  return e + (f - e) * fy;
}
