// Behaviour of the second content pack: what plants need to stay up, how things grow, what a right click
// does and which metadata a block gets when it is placed.
import * as THREE from '../lib/three.module.min.js';
import { BLOCKS, B, ITEMS, I, BLOCK_LIMIT } from './registry.js';
import { POT_PLANTS, LOG_OF, WOODS, DYE_COLORS, COPPER_STAGES, DISCS } from './content.js';
import { mulberry32 } from './noise.js';
import { CH } from './worldgen.js';
import { playSound } from './audio.js';

const DIRS = [[0, 1], [-1, 0], [0, -1], [1, 0]]; // S W N E (order of the vine bits and of `facing` metas)
const set = (names) => new Set(names.map((n) => B[n]).filter((v) => v != null));
const SOIL = set(['grass_block', 'dirt', 'podzol', 'mycelium', 'snowy_grass', 'farmland', 'farmland_wet', 'moss_block', 'rooted_dirt', 'coarse_dirt', 'mud', 'clay', 'crimson_nylium', 'warped_nylium', 'soul_soil']);
const SANDY = set(['sand', 'red_sand']);
const table = (f) => { const t = new Uint8Array(BLOCK_LIMIT); for (const b of BLOCKS) t[b.id] = f(b) ? 1 : 0; return t; };
const SOLID = table((b) => b.solid), WATERY = table((b) => b.waterlog || b.name === 'water'), CROP = table((b) => /^(wheat|carrots|potatoes|beetroots)_\d|_stem$/.test(b.name) && !/crimson|warped|mushroom/.test(b.name));
export const SAPLING = table((b) => b.name.endsWith('_sapling'));
export const IS_DOOR = table((b) => b.shape === 'door' && b.name !== 'iron_door');
const VINE = table((b) => b.shape === 'vine'), CAVE_VINE = table((b) => b.name.startsWith('cave_vines'));
const POWDER = {}; for (const c of DYE_COLORS) POWDER[B[`${c}_concrete_powder`]] = B[`${c}_concrete`];
const STRIP = {}; for (const w of Object.keys(WOODS)) { const l = LOG_OF[w] ?? `${w}_log`; STRIP[B[l]] = B[`stripped_${l}`]; }
const COPPER = {}; // block -> next oxidation stage
for (const [a, b] of [['', 'copper'], ['cut_', 'cut_copper']]) for (let i = 0; i < 3; i++) { const n = (k) => (k === 0 && b === 'copper' ? 'copper_block' : COPPER_STAGES[k] + b); COPPER[B[n(i)]] = B[n(i + 1)]; void a; }
for (const k of ['slab', 'stairs']) for (let i = 0; i < 3; i++) COPPER[B[`${COPPER_STAGES[i]}cut_copper_${k}`]] = B[`${COPPER_STAGES[i + 1]}cut_copper_${k}`];
const UNCOPPER = Object.fromEntries(Object.entries(COPPER).map(([a, b]) => [b, Number(a)]));

export function attachedSides(w, x, y, z, vine) {
  let m = 0;
  for (let i = 0; i < 4; i++) { const id = w.getBlock(x + DIRS[i][0], y, z + DIRS[i][1]); if (SOLID[id] && (BLOCKS[id].opaque || BLOCKS[id].leaves)) m |= 1 << i; }
  if (SOLID[w.getBlock(x, y + 1, z)]) m |= 16;
  if (!vine && SOLID[w.getBlock(x, y - 1, z)]) m |= 32;
  return m;
}

/** true when the block can stay (or be placed) at that position; null when the rule belongs to the older code */
export function supported(w, x, y, z, id, meta = 0, placing = false) {
  const b = BLOCKS[id];
  const below = w.getBlock(x, y - 1, z), above = w.getBlock(x, y + 1, z);
  if (b.tall) {
    if (meta & 8) return below === id;
    return SOIL.has(below) && (placing || above === id);
  }
  if (b.name.endsWith('_stem') && CROP[id]) return below === B.farmland || below === B.farmland_wet;
  if (b.name.startsWith('beetroots_')) return below === B.farmland || below === B.farmland_wet;
  if (b.shape === 'cocoa') { const d = DIRS[[2, 1, 0, 3][meta & 3]]; const l = w.getBlock(x + d[0], y, z + d[1]); return l === B.jungle_log || l === B.stripped_jungle_log; }
  if (b.shape === 'painting') { const d = DIRS[[2, 1, 0, 3][meta & 3]]; return !!SOLID[w.getBlock(x + d[0], y, z + d[1])]; }
  switch (b.support) {
    case 'floor': return !!SOLID[below] || (b.waterlog ? false : BLOCKS[below].shape === 'slab');
    case 'ceiling': return !!SOLID[above];
    case 'hang': return !!SOLID[above] || above === id || (CAVE_VINE[id] && !!CAVE_VINE[above]);
    case 'stack': return !!SOLID[below] || below === id;
    case 'side': {
      if (placing) return attachedSides(w, x, y, z, id === B.vine) !== 0;
      const now = attachedSides(w, x, y, z, false), up = above === id ? w.getMeta(x, y + 1, z) : 0;
      return ((now | (id === B.vine ? up : 0)) & (meta || 32)) !== 0;
    }
    case 'water': return below === B.water || below === B.ice;
    case 'kelp': return (!!SOLID[below] || below === B.kelp) && (!placing || w.getBlock(x, y, z) === B.water);
    case 'drip': return meta & 1 ? !!SOLID[above] || above === id : !!SOLID[below] || below === id;
    case 'bamboo': return below === B.bamboo || SOIL.has(below) || SANDY.has(below) || below === B.gravel;
  }
  return null;
}

/** Called for every block next to a change. Returns true when it handled (removed) the block. */
export function checkSupport(w, x, y, z, id) {
  const b = BLOCKS[id];
  if (POWDER[id]) {
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) if (WATERY[w.getBlock(x + dx, y + dy, z + dz)]) { w.setBlock(x, y, z, POWDER[id]); w.game?.sfx('fizz', x, y, z); return true; }
    return false;
  }
  const ok = supported(w, x, y, z, id, w.getMeta(x, y, z));
  if (ok !== false) return ok === true && !!b.support;
  w.setBlock(x, y, z, b.waterlog ? B.water : 0, 0, { noUpdate: true });
  if (!(b.tall && w.getMeta(x, y, z) & 8)) w.game?.dropBlockItems(x, y, z, id);
  w.neighborUpdate(x, y, z);
  return true;
}
export function hasOwnSupport(b) { return !!b.support || b.tall || b.shape === 'cocoa' || b.shape === 'painting' || b.name.startsWith('beetroots_') || b.name === 'pumpkin_stem' || b.name === 'melon_stem' || !!POWDER[b.id]; }

export function plantOK(w, x, y, z, id) {
  const below = w.getBlock(x, y - 1, z), n = BLOCKS[id].name;
  if (SOIL.has(below)) return true;
  if (n === 'dead_bush') return SANDY.has(below) || /terracotta/.test(BLOCKS[below].name);
  if (n === 'brown_mushroom' || n === 'red_mushroom') return !!SOLID[below];
  if (/fungus|roots|sprouts|wither_rose/.test(n)) return /nylium|soul|netherrack/.test(BLOCKS[below].name);
  if (/azalea/.test(n)) return below === B.clay;
  return false;
}

// ---------------------------------------------------------------- growth
const TREE = { oak_sapling: ['oak', 'oak', 'fancy_oak'], spruce_sapling: ['spruce'], birch_sapling: ['birch'], jungle_sapling: ['jungle'], acacia_sapling: ['acacia'], dark_oak_sapling: ['dark_oak'], cherry_sapling: ['cherry'], azalea: ['azalea'], flowering_azalea: ['azalea'] };
export function growTree(w, x, y, z, sapling) {
  const n = BLOCKS[sapling].name, kinds = TREE[n] ?? ['oak'];
  const rng = mulberry32((x * 31 + z * 17 + y + (Math.random() * 1e6)) >>> 0);
  let kind = kinds[(rng() * kinds.length) | 0];
  // four saplings in a square grow a giant
  if (n === 'spruce_sapling' || n === 'jungle_sapling') for (const [ox, oz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
    if ([[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => w.getBlock(x + ox + a, y, z + oz + b) === sapling)) { x += ox; z += oz; kind = n === 'spruce_sapling' ? 'mega_spruce' : 'mega_jungle'; for (const [a, b] of [[1, 0], [0, 1], [1, 1]]) w.setBlock(x + a, y, z + b, 0, 0, { noUpdate: true }); break; }
  }
  w.setBlock(x, y, z, 0, 0, { noUpdate: true });
  w.gen.treeV2(kind, x, y, z, rng, (wx, wy, wz, id, force, meta = 0) => {
    const cur = w.getBlock(wx, wy, wz), cb = BLOCKS[cur];
    if (cur === B.bedrock || (force && cb.hardness > 1.9 && !cb.leaves && !/_log$/.test(cb.name))) return;
    if (force || cur === 0 || cb.replaceable || cb.leaves) w.setBlock(wx, wy, wz, id, meta, { noUpdate: true });
  });
}

/** Random tick for the new blocks. lv = light level that counts for plants. */
export function randomGrow(w, x, y, z, id, lv) {
  const R = w.rng, b = BLOCKS[id];
  if (SAPLING[id]) { if (lv >= 9 && R() < 0.15) growTree(w, x, y, z, id); return; }
  if (b.name.startsWith('beetroots_')) { const s = id - B.beetroots_0; if (s < 3 && lv >= 9 && R() < 0.3) w.setBlock(x, y, z, id + 1); return; }
  if (id === B.pumpkin_stem || id === B.melon_stem) {
    const m = w.getMeta(x, y, z);
    if (lv < 9 || R() > 0.35) return;
    if (m < 7) { w.setBlock(x, y, z, id, m + 1); return; }
    const fruit = id === B.pumpkin_stem ? B.pumpkin : B.melon;
    if (DIRS.some(([dx, dz]) => w.getBlock(x + dx, y, z + dz) === fruit)) return;
    const [dx, dz] = DIRS[(R() * 4) | 0];
    if (!w.getBlock(x + dx, y, z + dz) && SOIL.has(w.getBlock(x + dx, y - 1, z + dz))) w.setBlock(x + dx, y, z + dz, fruit);
    return;
  }
  if (b.shape === 'cocoa') { const m = w.getMeta(x, y, z); if ((m >> 2) < 2 && R() < 0.25) w.setBlock(x, y, z, id, m + 4); return; }
  if (id === B.kelp) { if (w.getBlock(x, y + 1, z) === B.water && w.getBlock(x, y + 2, z) === B.water && R() < 0.14) w.setBlock(x, y + 1, z, B.kelp); return; }
  if (id === B.bamboo_shoot) { if (lv >= 9 && R() < 0.4) w.setBlock(x, y, z, B.bamboo, 1); return; }
  if (id === B.bamboo) { growBamboo(w, x, y, z, 0.35); return; }
  if (CAVE_VINE[id]) {
    if (id === B.cave_vines && R() < 0.05) w.setBlock(x, y, z, B.cave_vines_lit);
    else if (!w.getBlock(x, y - 1, z) && R() < 0.12) { let n = 0; while (n < 14 && CAVE_VINE[w.getBlock(x, y + n, z)]) n++; if (n < 12) w.setBlock(x, y - 1, z, B.cave_vines); }
    return;
  }
  if (id === B.weeping_vines) { if (!w.getBlock(x, y - 1, z) && R() < 0.1) w.setBlock(x, y - 1, z, id); return; }
  if (id === B.twisting_vines) { if (!w.getBlock(x, y + 1, z) && R() < 0.1) w.setBlock(x, y + 1, z, id); return; }
  if (id === B.vine) { if (!w.getBlock(x, y - 1, z) && R() < 0.12) w.setBlock(x, y - 1, z, id, w.getMeta(x, y, z) & 15 || 1); return; }
  if (COPPER[id]) { if (R() < 0.03) w.setBlock(x, y, z, COPPER[id], w.getMeta(x, y, z), { noUpdate: true }); return; }
  if (id === B.budding_amethyst) { const [dx, dy, dz] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][(R() * 6) | 0]; if (R() < 0.2 && !w.getBlock(x + dx, y + dy, z + dz) && dy === 1) w.setBlock(x, y + 1, z, B.amethyst_cluster); return; }
  if (id === B.pointed_dripstone) { const m = w.getMeta(x, y, z); if ((m & 1) && R() < 0.02 && !w.getBlock(x, y - 1, z)) { w.setBlock(x, y - 1, z, id, 1, { noUpdate: true }); w.setBlock(x, y, z, id, 3, { noUpdate: true }); } return; }
  if (id === B.sculk_catalyst && R() < 0.05) { const nx = x + ((R() * 5) | 0) - 2, nz = z + ((R() * 5) | 0) - 2; const g = w.getBlock(nx, y - 1, nz); if (SOLID[g] && BLOCKS[g].opaque && g !== B.bedrock && !w.getBlock(nx, y, nz)) w.setBlock(nx, y - 1, nz, B.sculk); return; }
  if (b.leaves && id !== B.nether_wart_block && w.getMeta(x, y, z) === 0 && R() < 0.4 && w.leafDecay) decay(w, x, y, z, id);
}
function growBamboo(w, x, y, z, p) {
  if (w.getBlock(x, y + 1, z) || w.rng() > p) return false;
  let h = 1; while (w.getBlock(x, y - h, z) === B.bamboo) h++;
  if (h > 13) return false;
  w.setBlock(x, y + 1, z, B.bamboo, 1, { noUpdate: true });
  if (w.getBlock(x, y - 1, z) === B.bamboo && w.getBlock(x, y - 2, z) === B.bamboo) w.setBlock(x, y - 2, z, B.bamboo, 0, { noUpdate: true });
  return true;
}
// natural leaves with no log within reach fall; hand-placed ones carry meta 1
function decay(w, x, y, z, id) {
  for (let r = 1; r <= 6; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -Math.min(r, 4); dy <= Math.min(r, 4); dy++) for (let dz = -r; dz <= r; dz++) {
    if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== r) continue;
    const n = BLOCKS[w.getBlock(x + dx, y + dy, z + dz)].name;
    if (n.endsWith('_log') || n.endsWith('_stem')) return;
    if (!w.isLoaded(x + dx, z + dz)) return;
  }
  w.setBlock(x, y, z, 0); w.game?.dropBlockItems(x, y, z, id);
}

export function boneMeal(p, hit) {
  const w = p.world, g = p.game, { x, y, z, id } = hit, b = BLOCKS[id];
  const done = () => { p.consumeHeld(); g.particles?.burst(x + 0.5, y + 0.7, z + 0.5, 0x60ff60); return true; };
  if (SAPLING[id] || id === B.azalea || id === B.flowering_azalea) { if (Math.random() < 0.45) growTree(w, x, y, z, id); return done(); }
  if (b.name.startsWith('beetroots_') && id < B.beetroots_3) { w.setBlock(x, y, z, id + 1); return done(); }
  if (id === B.pumpkin_stem || id === B.melon_stem) { w.setBlock(x, y, z, id, Math.min(7, w.getMeta(x, y, z) + 3)); return done(); }
  if (b.shape === 'cocoa' && (w.getMeta(x, y, z) >> 2) < 2) { w.setBlock(x, y, z, id, w.getMeta(x, y, z) + 4); return done(); }
  if (id === B.bamboo || id === B.bamboo_shoot) { if (id === B.bamboo_shoot) w.setBlock(x, y, z, B.bamboo, 1); else { let t = y; while (w.getBlock(x, t + 1, z) === B.bamboo) t++; growBamboo(w, x, t, z, 1); } return done(); }
  if (id === B.cave_vines) { w.setBlock(x, y, z, B.cave_vines_lit); return done(); }
  if (b.tall && !b.replaceable) { g.spawnItem(x + 0.5, y + 0.5, z + 0.5, { id, count: 1 }); return done(); }
  if (id === B.short_grass || id === B.fern) { if (w.getBlock(x, y + 1, z)) return false; const t = id === B.fern ? B.large_fern : B.tall_grass; w.setBlock(x, y, z, t, 0, { noUpdate: true }); w.setBlock(x, y + 1, z, t, 8, { noUpdate: true }); return done(); }
  if (id === B.moss_block) {
    for (let i = 0; i < 40; i++) { const nx = x + ((Math.random() * 7) | 0) - 3, nz = z + ((Math.random() * 7) | 0) - 3, ny = y + ((Math.random() * 3) | 0) - 1; const c = BLOCKS[w.getBlock(nx, ny, nz)].name; if (w.getBlock(nx, ny + 1, nz)) continue; if (/^(stone|deepslate|tuff|dirt|granite|diorite|andesite|grass_block)$/.test(c)) w.setBlock(nx, ny, nz, B.moss_block); else if (c === 'moss_block' && Math.random() < 0.5) w.setBlock(nx, ny + 1, nz, [B.moss_carpet, B.short_grass, B.moss_carpet, B.azalea, B.flowering_azalea][(Math.random() * 5) | 0]); }
    return done();
  }
  if ((id === B.sand || id === B.gravel || id === B.dirt || id === B.clay) && w.getBlock(x, y + 1, z) === B.water) { for (let i = 0; i < 20; i++) { const nx = x + ((Math.random() * 7) | 0) - 3, nz = z + ((Math.random() * 7) | 0) - 3; if (w.getBlock(nx, y + 1, nz) === B.water && SOLID[w.getBlock(nx, y, nz)]) w.setBlock(nx, y + 1, nz, w.biomeAt(nx, nz) === 20 && Math.random() < 0.3 ? B.tube_coral + ((Math.random() * 4) | 0) : B.seagrass); } return done(); }
  return false;
}

// ---------------------------------------------------------------- right click on a block
const songs = new Map();
const SONG = { 13: [0, 220, 'bell'], cat: [3, 260, 'harp'], far: [5, 300, 'guitar'], mall: [1, 240, 'harp'], otherside: [7, 180, 'bell'], pigstep: [2, 170, 'bass'] };
export function stopSong(k) { const s = songs.get(k); if (s) { clearInterval(s); songs.delete(k); } }
export function stopAllSongs() { for (const k of [...songs.keys()]) stopSong(k); }
function startSong(g, k, disc, x, y, z) {
  stopSong(k);
  const [root, ms, inst] = SONG[disc] ?? SONG.cat, scale = [0, 3, 5, 7, 10, 12, 15], rng = mulberry32(disc.length * 7919 + root);
  const bars = Array.from({ length: 4 }, () => Array.from({ length: 8 }, () => (rng() < 0.72 ? scale[(rng() * scale.length) | 0] : -1)));
  const order = [0, 1, 0, 2, 0, 1, 3, 2]; let i = 0;
  songs.set(k, setInterval(() => {
    if (!g.world || g.paused) return;
    const d = g.player.pos.distanceTo(new THREE.Vector3(x, y, z));
    const n = bars[order[(i >> 3) % 8]][i & 7];
    if (d < 40) { const v = Math.max(0.05, 1 - d / 40); if (n >= 0) { playSound(`note:${inst}:${n + root}`, v); if (i % 4 === 0) g.particles?.spawn(x + 0.5, y + 1.2, z + 0.5, new THREE.Color().setHSL(rng(), 1, 0.5), new THREE.Vector3(0, 1, 0), 0.8, 0.15, 0); } if (i % 8 === 0) playSound(`note:bass:${root}`, v); if (i % 4 === 2) playSound('note:snare:0', v); }
    if (++i > 640) stopSong(k);
  }, ms));
}
const CAMP_COOK = { porkchop: 1, beef: 1, chicken: 1, mutton: 1, potato: 1, cod: 1, salmon: 1, rabbit: 1, kelp: 1 };

export function useBlock(p, hit, it, held, SMELTING) {
  const w = p.world, g = p.game, { x, y, z, id } = hit, b = BLOCKS[id], n = b.name, k = `${x},${y},${z}`, m = w.getMeta(x, y, z);
  if (IS_DOOR[id]) { g.toggleDoor(x, y, z); return true; }
  if (b.shape === 'gate' || (b.shape === 'trapdoor' && n !== 'iron_trapdoor')) {
    let nm = m ^ 4;
    if (b.shape === 'gate' && nm & 4) { const f = p.facingMeta(); if ((f & 1) === (m & 1)) nm = 4 | [2, 3, 0, 1][(4 - f) & 3]; }
    w.setBlock(x, y, z, id, nm, { noUpdate: true, redstone: true }); g.sfx('door', x, y, z); return true;
  }
  if (n.endsWith('_button')) {
    if (!(m & 8)) { w.setBlock(x, y, z, id, m | 8); g.sfx('click'); g.redstone.schedule(id === B.stone_button ? 20 : 30, () => { if (w.getBlock(x, y, z) === id) w.setBlock(x, y, z, id, w.getMeta(x, y, z) & 7); g.sfx('click'); }); }
    return true;
  }
  if (id === B.cave_vines_lit) { w.setBlock(x, y, z, B.cave_vines); g.spawnItem(x + 0.5, y + 0.3, z + 0.5, { id: I.glow_berries, count: 1 }); g.sfx('pop'); return true; }
  if (id === B.cake) { if (p.food >= 20 && p.mode !== 'creative') return true; p.eat(2, 0.4); g.sfx('eat'); if (m >= 6) w.setBlock(x, y, z, 0); else w.setBlock(x, y, z, id, m + 1); g.ui.refresh(); return true; }
  if (id === B.candle || id === B.lit_candle) {
    if (it?.name === 'candle' && m < 3) { w.setBlock(x, y, z, id, m + 1); p.consumeHeld(); g.sfx('place:wool'); return true; }
    if (id === B.candle && it?.toolType === 'fns') { w.setBlock(x, y, z, B.lit_candle, m); p.damageHeld(); g.sfx('ignite'); return true; }
    if (id === B.lit_candle && !it) { w.setBlock(x, y, z, B.candle, m); g.sfx('fizz'); return true; }
  }
  if (id === B.bell) { playSound('note:bell:9', 1.4); playSound('note:bell:16', 0.8); for (const e of g.entities) if (e.type === 'villager' && e.pos.distanceTo(p.pos) < 32) e.panic = 4; return true; }
  if ((id === B.campfire || id === B.soul_campfire) && it && CAMP_COOK[it.name] && SMELTING[it.name]) {
    const t = g.getTile(x, y, z, 'campfire'), s = t.food.findIndex((f) => !f);
    if (s >= 0) { t.food[s] = { n: it.name, t: 0 }; p.consumeHeld(); g.sfx('fizz'); } return true;
  }
  if (id === B.jukebox) {
    const t = g.getTile(x, y, z, 'jukebox');
    if (t.disc) { g.spawnItem(x + 0.5, y + 1.1, z + 0.5, { id: I[`music_disc_${t.disc}`], count: 1 }); t.disc = null; stopSong(k); return true; }
    if (it?.disc) { t.disc = it.disc; p.consumeHeld(); startSong(g, k, it.disc, x, y, z); g.chat(`Suena: ${DISCS.find((d) => d[0] === it.disc)?.[1]}`); return true; }
    return true;
  }
  if (id === B.ender_chest) { p.enderItems ??= new Array(27).fill(null); g.ui.open('container', { title: 'Cofre de ender', cols: 9, tile: { items: p.enderItems } }); g.sfx('door'); return true; }
  if (id === B.shulker_box) { g.ui.open('container', { title: 'Caja de shulker', cols: 9, tile: g.getTile(x, y, z, 'chest') }); g.sfx('door'); return true; }
  if (id === B.flower_pot) {
    if (m) { g.spawnItem(x + 0.5, y + 0.6, z + 0.5, { id: I[POT_PLANTS[m] === 'bamboo_shoot' ? 'bamboo' : POT_PLANTS[m]], count: 1 }); w.setBlock(x, y, z, id, 0); return true; }
    const i = it ? POT_PLANTS.indexOf(it.name === 'bamboo' ? 'bamboo_shoot' : it.name) : -1;
    if (i > 0) { w.setBlock(x, y, z, id, i); p.consumeHeld(); g.sfx('place:grass'); return true; }
    return false;
  }
  if (id === B.beacon) { g.activateBeacon?.(x, y, z); return true; }
  if (id === B.dragon_egg) return false;
  return false;
}

/** Tool or item used on a block. Returns true when it did something. */
export function useItemOn(p, hit, it, held) {
  const w = p.world, g = p.game, { x, y, z, id } = hit, b = BLOCKS[id], m = w.getMeta(x, y, z);
  if (it.toolType === 'axe') {
    if (STRIP[id] != null) { w.setBlock(x, y, z, STRIP[id], m); p.damageHeld(); p.swing = 1; g.sfx('dig:wood'); return true; }
    if (UNCOPPER[id] != null) { w.setBlock(x, y, z, UNCOPPER[id], m, { noUpdate: true }); p.damageHeld(); p.swing = 1; g.sfx('grind'); return true; }
  }
  if (it.toolType === 'hoe' && (id === B.coarse_dirt || id === B.rooted_dirt)) { w.setBlock(x, y, z, B.dirt); if (id === B.rooted_dirt) g.spawnItem(x + 0.5, y + 1, z + 0.5, { id: I.hanging_roots, count: 1 }); p.damageHeld(); g.sfx('dig:grass'); return true; }
  if (it.name === 'shears' && id === B.pumpkin && B.carved_pumpkin != null) { w.setBlock(x, y, z, B.carved_pumpkin, p.facingMeta()); g.spawnItem(x + 0.5, y + 1, z + 0.5, { id: I.pumpkin_seeds, count: 4 }); p.damageHeld(); g.sfx('shear'); return true; }
  if (it.name === 'fire_charge') { if (id === B.obsidian && g.tryLightPortal(hit)) { p.consumeHeld(); g.sfx('ignite'); return true; } const t = p.placeTarget(hit); if (t) { w.setBlock(t.x, t.y, t.z, B.fire); p.consumeHeld(); g.sfx('ignite'); } return true; }
  if (it.dye && b.name.endsWith('_wool') && b.name !== `${it.dye}_wool`) { w.setBlock(x, y, z, B[`${it.dye}_wool`]); p.consumeHeld(); p.swing = 1; return true; }
  const seed = { beetroot_seeds: B.beetroots_0, pumpkin_seeds: B.pumpkin_stem, melon_seeds: B.melon_stem }[it.name];
  if (seed != null) { if ((id === B.farmland || id === B.farmland_wet) && hit.face[1] === 1 && !w.getBlock(x, y + 1, z)) { w.setBlock(x, y + 1, z, seed); p.consumeHeld(); g.sfx('dig:grass'); } return true; }
  if (it.name === 'cocoa_beans') { const [fx, fy, fz] = hit.face; if (!fy && (id === B.jungle_log || id === B.stripped_jungle_log) && !w.getBlock(x + fx, y, z + fz)) { w.setBlock(x + fx, y, z + fz, B.cocoa, attachMeta(-fx, -fz)); p.consumeHeld(); g.sfx('place:wood'); } return true; }
  if (it.name === 'glow_berries' && hit.face[1] === -1 && SOLID[id] && !w.getBlock(x, y - 1, z)) { w.setBlock(x, y - 1, z, B.cave_vines); p.consumeHeld(); g.sfx('place:grass'); return true; }
  if (it.name === 'glow_berries' && CAVE_VINE[id] && !w.getBlock(x, y - 1, z)) { w.setBlock(x, y - 1, z, B.cave_vines); p.consumeHeld(); return true; }
  if (it.name === 'end_crystal' && (id === B.obsidian || id === B.bedrock) && !w.getBlock(x, y + 1, z)) { g.placeCrystal?.(x, y + 1, z); p.consumeHeld(); return true; }
  return false;
}
const attachMeta = (dx, dz) => (dz === -1 ? 0 : dx === -1 ? 1 : dz === 1 ? 2 : 3); // boxes authored against the north side

/** Meta for the new shapes; returns null when the block cannot go there, undefined when the older code decides. */
export function placeMeta(p, b, x, y, z, hit, fracY) {
  const w = p.world, [fx, fy, fz] = hit.face, id = b.id;
  const look = (4 - p.facingMeta()) & 3; // side the player looks at, for boxes authored to the north
  let meta;
  switch (b.shape) {
    case 'gate': meta = look; break;
    case 'trapdoor': meta = (fy === 0 ? attachMeta(-fx, -fz) : look) | (fy === -1 || (fy === 0 && fracY > 0.5) ? 8 : 0); break;
    case 'vine': { const s = attachedSides(w, x, y, z, id === B.vine); let want = 0; if (fy === 1) want = 32; else if (fy === -1) want = 16; else for (let i = 0; i < 4; i++) if (DIRS[i][0] === -fx && DIRS[i][1] === -fz) want = 1 << i; meta = s & want || s; if (!meta) return null; break; }
    case 'painting': if (fy) return null; meta = attachMeta(-fx, -fz) | (((Math.random() * 4) | 0) << 2); break;
    case 'rod': meta = b.name === 'chain' ? (fx ? 1 : fz ? 2 : 0) : 0; break;
    case 'bell': meta = look & 1; break;
    case 'candle': case 'cake': case 'pot': case 'wall': meta = 0; break;
    case 'dripleaf': meta = 0; break;
    case 'bamboo': meta = 1; break;
    case 'cocoa': return null;
  }
  if (id === B.pointed_dripstone) meta = fy === -1 || (!SOLID[w.getBlock(x, y - 1, z)] && SOLID[w.getBlock(x, y + 1, z)]) ? 1 : 0;
  if (b.leaves) meta = 1;
  if (b.support && id !== B.bamboo && supported(w, x, y, z, id, meta ?? 0, true) === false) return null;
  if (b.tall && (!supported(w, x, y, z, id, 0, true) || w.getBlock(x, y + 1, z) || y + 1 >= CH)) return null;
  if (id === B.bamboo && !supported(w, x, y, z, id)) return null;
  if (b.waterlog && w.getBlock(x, y, z) !== B.water) return null;
  return meta;
}
export function afterPlace(p, x, y, z, id, meta, held) {
  const w = p.world, g = p.game, b = BLOCKS[id];
  if (b.tall) w.setBlock(x, y + 1, z, id, 8, { noUpdate: true });
  if (id === B.bamboo) w.setBlock(x, y, z, w.getBlock(x, y - 1, z) === B.bamboo ? B.bamboo : B.bamboo_shoot, 1, { noUpdate: true });
  if (id === B.big_dripleaf && w.getBlock(x, y - 1, z) === id) w.setBlock(x, y - 1, z, id, 1, { noUpdate: true });
  if (POWDER[id]) checkSupport(w, x, y, z, id);
  if (id === B.sponge) soak(w, g, x, y, z);
  if (id === B.wet_sponge && g.dim === 'nether') { w.setBlock(x, y, z, B.sponge); g.sfx('fizz'); }
  if (id === B.shulker_box && held?.data?.items) g.getTile(x, y, z, 'chest').items = held.data.items;
  if (id === B.pointed_dripstone) for (const s of [1, -1]) { // merge with the column it continues
    const up = meta & 1, by = up ? y + 1 : y - 1; if (s < 0) break;
    if (w.getBlock(x, by, z) === id) { const far = w.getBlock(x, up ? y + 2 : y - 2, z) === id; w.setBlock(x, by, z, id, (far ? 2 : 4) | up, { noUpdate: true }); }
  }
}
function soak(w, g, x, y, z) {
  const q = [[x, y, z, 0]], seen = new Set(); let n = 0;
  while (q.length && n < 65) {
    const [a, b, c, d] = q.shift();
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      const nx = a + dx, ny = b + dy, nz = c + dz, k = `${nx},${ny},${nz}`;
      if (seen.has(k) || d > 6) continue; seen.add(k);
      if (WATERY[w.getBlock(nx, ny, nz)]) { w.setBlock(nx, ny, nz, 0, 0, { noUpdate: true }); n++; q.push([nx, ny, nz, d + 1]); }
    }
  }
  if (n) { w.setBlock(x, y, z, B.wet_sponge); g.sfx('splash'); for (const k of seen) { const [a, b, c] = k.split(',').map(Number); w.neighborUpdate(a, b, c); } }
}

/** Once a second: campfires cook, and whoever stands on them burns. */
export function tickCampfires(g, dt, SMELTING) {
  for (const [k, t] of g.world.tiles) {
    if (t.type !== 'campfire') continue;
    const [x, y, z] = k.split(',').map(Number);
    t.food.forEach((f, i) => { if (!f) return; f.t += dt; if (f.t > 15) { t.food[i] = null; g.spawnItem(x + 0.5, y + 0.7, z + 0.5, { id: I[SMELTING[f.n]], count: 1 }); } });
  }
}
void ITEMS;
