// Tiles and item sprites of the second content pack, painted with the helpers of textures.js.
export function blockTex2(h) {
  const { Tex, hex, shade, mix, noiseTex, stone, ore, cobble, planks, logSide, logTop, wool, mineral, bricks, cross, flower, sapling, WOOL_COLORS, base } = h;
  const S = 16, d = {};
  const PL = { oak: 0xa2834f, spruce: 0x725430, birch: 0xc4b077, jungle: 0xa07351, acacia: 0xa8582f, dark_oak: 0x432b14, cherry: 0xe2b2ac, mangrove: 0x773631, crimson: 0x7e3a56, warped: 0x2b6963, bamboo: 0xc8b04a };
  const from = (name) => base[name](); // fresh copy of an existing tile
  const alphaHoles = (t, f) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (f(x, y)) t.set(x, y, t.get(x, y).slice(0, 3), 0); return t; };

  // ---- woods
  d.bamboo_planks = () => { const t = planks('bamp', PL.bamboo); for (let x = 1; x < 16; x += 5) for (let y = 0; y < 16; y++) if (y % 4 !== 3) t.set(x, y, shade(hex(PL.bamboo), 0.86)); return t; };
  d.bamboo_block = () => { const t = logSide('bamb', 0x7f9a34, 0.85); for (let x = 3; x < 16; x += 4) for (let y = 0; y < 16; y++) t.set(x, y, hex(0x56702a)); for (let x = 0; x < 16; x++) if (x % 4 !== 3) t.set(x, (x >> 2) * 5 % 16, hex(0xb5c765)); return t; };
  d.bamboo_block_top = () => logTop('bambt', 0xd0c870, 0x7f9a34);
  for (const [w, c] of Object.entries(PL)) {
    d[`stripped_${w}`] = () => { const t = new Tex('strip' + w).fill(hex(c), 0.06); for (let x = 0; x < S; x++) if (t.r() < 0.35) for (let y = 0; y < S; y++) if (t.r() < 0.8) t.set(x, y, shade(hex(c), 0.88)); return t; };
    d[`stripped_${w}_top`] = () => logTop('stript' + w, shadeHex(c, 1.12), shadeHex(c, 0.95));
    if (w !== 'oak') {
      const door = (top) => () => {
        const t = planks('door' + w + top, c), dk = shade(hex(c), 0.6), lt = shade(hex(c), 1.15);
        for (let y = 0; y < 16; y++) { t.set(0, y, dk); t.set(15, y, dk); t.set(1, y, lt); t.set(8, y, shade(hex(c), 0.7)); }
        if (top) { for (let x = 0; x < 16; x++) t.set(x, 0, dk); if (w === 'spruce' || w === 'dark_oak') { t.rect(4, 4, 8, 1, dk); t.rect(4, 11, 8, 1, dk); } else for (const [x0, y0] of [[3, 3], [9, 3], [3, 9], [9, 9]]) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) t.set(x0 + x, y0 + y, w === 'acacia' || w === 'warped' ? shade(hex(c), 0.45) : dk, w === 'bamboo' || w === 'mangrove' ? 255 : 0); } else { for (let x = 0; x < 16; x++) t.set(x, 15, dk); t.rect(3, 3, 4, 9, shade(hex(c), 0.85)); t.rect(9, 3, 4, 9, shade(hex(c), 0.85)); t.rect(12, 1, 2, 2, hex(0x3a3a3a)); }
        return t;
      };
      d[`${w}_door_top`] = door(true); d[`${w}_door_bottom`] = door(false);
    }
    d[`${w}_trapdoor`] = () => { const t = planks('trap' + w, c), dk = shade(hex(c), 0.6); t.border(dk); for (let i = 1; i < 15; i++) { t.set(i, 1, shade(hex(c), 1.12)); t.set(1, i, shade(hex(c), 1.12)); } for (const [x0, y0] of [[3, 3], [9, 3], [3, 9], [9, 9]]) t.rect(x0, y0, 4, 4, dk, w === 'spruce' || w === 'dark_oak' || w === 'mangrove' ? 255 : 0); return t; };
  }
  function shadeHex(c, f) { const s = shade(hex(c), f); return (s[0] << 16) | (s[1] << 8) | s[2]; }
  d.iron_trapdoor = () => { const t = noiseTex('itrap', 0xc8c8c8, 0.05); t.border(hex(0x8a8a8a)); for (const [x0, y0] of [[3, 3], [9, 3], [3, 9], [9, 9]]) t.rect(x0, y0, 4, 4, hex(0x707070), 0); return t; };
  d.jungle_sapling = () => sapling('juns', 0x3a8a1a, 0x56441c);
  d.acacia_sapling = () => sapling('acas', 0x7a9a30, 0x676157);

  // ---- stone families
  const polished = (name, src) => () => { const t = from(src); const l = (x, y, f) => t.set(x, y, shade(t.get(x, y), f)); for (let i = 0; i < 16; i++) { l(i, 0, 1.18); l(0, i, 1.12); l(i, 15, 0.75); l(15, i, 0.75); } return t; };
  for (const k of ['granite', 'diorite', 'andesite']) d['polished_' + k] = polished('pol' + k, k);
  const tuff = (n) => noiseTex(n, 0x6c6d66, 0.14, (t) => t.speckle(hex(0x565850), 0.18).speckle(hex(0x858778), 0.1).speckle(hex(0x4a4c46), 0.05));
  d.tuff = () => tuff('tuff');
  d.polished_tuff = () => { const t = tuff('ptuff'); t.border(hex(0x4e504a)); for (let i = 1; i < 15; i++) t.set(i, 1, hex(0x868a7c)); return t; };
  d.tuff_bricks = () => bricks('tuffb', 0x70726a, 0x4c4e48, 8, 8);
  d.dripstone_block = () => { const t = noiseTex('dripb', 0x866b5c, 0.1); for (let x = 0; x < 16; x++) { const l = 3 + t.r() * 10, y0 = t.r() * 16; const f = t.r() < 0.5 ? 0.82 : 1.15; for (let k = 0; k < l; k++) t.set(x, (y0 + k) % 16 | 0, shade(hex(0x866b5c), f)); } return t; };
  for (const down of [false, true]) {
    const sfx = down ? '_down' : '';
    const spike = (name, w0, w1) => () => cross(name, (t) => { for (let y = 0; y < 16; y++) { const k = y / 15, w = w0 + (w1 - w0) * k + (y % 3 === 0 ? 0.6 : 0); for (let x = 0; x < 16; x++) if (Math.abs(x - 7.5) < w) t.set(x, down ? 15 - y : y, shade(hex(0x8f7363), 0.75 + ((x - 7.5) / (w + 1) * 0.3 + 0.35) + (t.r() - 0.5) * 0.12)); } });
    d['dripstone_tip' + sfx] = spike('dtip', 0.4, 2.6); d['dripstone_mid' + sfx] = spike('dmid', 2.4, 4.2); d['dripstone_base' + sfx] = spike('dbase', 4.2, 6.4);
  }
  const deep = (n) => { const t = new Tex(n).fill(hex(0x505056), 0.14); return t; };
  d.polished_deepslate = () => { const t = deep('pdeep'); t.border(hex(0x36363a)); for (let i = 1; i < 15; i++) t.set(i, 1, hex(0x6a6a70)); return t; };
  d.deepslate_bricks = () => bricks('deepb', 0x515156, 0x2e2e32, 8, 16);
  d.deepslate_tiles = () => bricks('deept', 0x38383c, 0x202024, 8, 8);
  const crack = (t) => { let x = 3 + t.r() * 8, y = 0; for (let k = 0; k < 18; k++) { const c = t.get(Math.min(15, x | 0), Math.min(15, y | 0)); t.set(x | 0, y | 0, shade(c, 0.45)); y += 0.9; x += (t.r() - 0.5) * 2.4; x = Math.max(0, Math.min(15, x)); } x = 2; y = 9; for (let k = 0; k < 8; k++) { t.set(x | 0, y | 0, shade(t.get(x | 0, y | 0), 0.5)); x += 1.2; y += (t.r() - 0.4) * 1.5; } return t; };
  d.cracked_deepslate_bricks = () => crack(d.deepslate_bricks());
  d.chiseled_deepslate = () => { const t = d.polished_deepslate(); t.rect(4, 4, 8, 8, hex(0x34343a)); t.rect(6, 6, 4, 4, hex(0x74747c)); t.rect(7, 7, 2, 2, hex(0x26262a)); return t; };
  d.reinforced_deepslate = () => { const t = deep('rdeep'); t.border(hex(0x2e3a3c)); t.rect(3, 3, 10, 10, hex(0x5e6a62)); t.rect(5, 5, 6, 6, hex(0x2a3436)); t.rect(7, 7, 2, 2, hex(0x9ac8b8)); return t; };
  d.reinforced_deepslate_top = () => { const t = deep('rdeept'); t.border(hex(0x5e6a62)); t.line(3, 3, 12, 12, hex(0x6e7a72)); t.line(12, 3, 3, 12, hex(0x6e7a72)); return t; };
  d.deepslate_coal_ore = () => ore('dcoal', 0x202022, 'deep'); d.deepslate_copper_ore = () => ore('dcop', 0xe0734d, 'deep'); d.deepslate_emerald_ore = () => ore('deme', 0x17dd62, 'deep');
  d.cracked_stone_bricks = () => crack(from('stone_bricks'));
  d.chiseled_stone_bricks = () => { const t = from('smooth_stone'); t.rect(3, 3, 10, 10, hex(0x6a6a6a)); t.rect(4, 4, 8, 8, hex(0x8e8e8e)); t.rect(6, 6, 4, 4, hex(0x5a5a5a)); t.rect(7, 7, 2, 2, hex(0x9e9e9e)); return t; };
  for (const [p, c, dk] of [['', 0xd9cd98, 0xb8a870], ['red_', 0xb9621f, 0x8a4412]]) {
    d[`cut_${p}sandstone`] = () => { const t = noiseTex('cut' + p, c, 0.05); t.border(hex(dk)); for (let i = 1; i < 15; i++) t.set(i, 1, shade(hex(c), 1.08)); return t; };
    d[`chiseled_${p}sandstone`] = () => { const t = noiseTex('chi' + p, c, 0.05); t.rect(0, 2, 16, 1, hex(dk)); t.rect(0, 13, 16, 1, hex(dk)); t.ellipse(8, 8, 4, 4, hex(dk)); t.ellipse(8, 8, 2.6, 2.6, hex(c)); t.rect(7, 7, 2, 2, hex(dk)); return t; };
  }
  d.smooth_quartz = () => noiseTex('sq', 0xece6df, 0.025);
  d.quartz_bricks = () => bricks('qbr', 0xebe5de, 0xcfc6bb, 8, 16);
  d.quartz_pillar = () => { const t = noiseTex('qp', 0xebe5de, 0.02); for (const x of [0, 4, 8, 12, 15]) for (let y = 0; y < 16; y++) t.set(x, y, hex(0xcfc6bb)); return t; };
  d.quartz_pillar_top = () => logTop('qpt', 0xebe5de, 0xd6cec4);
  d.chiseled_quartz_block = () => { const t = noiseTex('cqb', 0xebe5de, 0.02); t.border(hex(0xcfc6bb)); t.rect(4, 4, 8, 8, hex(0xcfc6bb)); t.rect(5, 5, 6, 6, hex(0xf4efe9)); t.rect(7, 7, 2, 2, hex(0xb9aea0)); return t; };
  const pbs = (n) => { const t = noiseTex(n, 0x35303a, 0.1); t.border(hex(0x1e1a22)); for (let i = 1; i < 15; i++) t.set(i, 1, hex(0x4e4854)); return t; };
  d.polished_blackstone = () => pbs('pbs');
  d.chiseled_polished_blackstone = () => { const t = pbs('cpbs'); t.rect(4, 4, 8, 8, hex(0x1e1a22)); t.rect(5, 5, 6, 3, hex(0x5a5462)); t.rect(6, 9, 4, 2, hex(0x5a5462)); return t; };
  d.polished_basalt = () => { const t = noiseTex('pbas', 0x58585c, 0.06); for (const x of [2, 6, 9, 13]) for (let y = 0; y < 16; y++) t.set(x, y, hex(0x46464a)); return t; };
  d.polished_basalt_top = () => { const t = noiseTex('pbast', 0x626266, 0.05); t.border(hex(0x46464a)); return t; };
  d.cracked_nether_bricks = () => crack(from('nether_bricks'));
  d.chiseled_nether_bricks = () => { const t = from('nether_bricks'); t.border(hex(0x160b0d)); t.rect(4, 4, 8, 8, hex(0x431f24)); t.rect(6, 6, 4, 4, hex(0x160b0d)); return t; };
  d.packed_mud = () => noiseTex('pmud', 0x8e6b52, 0.12, (t) => t.speckle(hex(0xb89a62), 0.06).speckle(hex(0x6e513c), 0.1));
  d.prismarine = () => { const t = cobble(new Tex('prism'), hex(0x63a596)); t.speckle(hex(0x7cc0a8), 0.1); return t; };
  d.prismarine_bricks = () => bricks('prisb', 0x64ab9d, 0x3f7a72, 8, 8);
  d.dark_prismarine = () => bricks('dprisb', 0x345e4e, 0x22443a, 4, 8);
  d.sea_lantern = () => { const t = noiseTex('slan', 0xacc9c0, 0.05); t.border(hex(0x7fa39c)); t.rect(3, 3, 10, 10, hex(0xd5eae4)); t.rect(5, 5, 6, 6, hex(0xf4fffb)); t.speckle(hex(0xffffff), 0.06); return t; };

  // ---- metals and minerals
  const rawb = (n, c) => () => { const t = cobble(new Tex(n), hex(c)); t.speckle(shade(hex(c), 1.35), 0.07); return t; };
  d.raw_iron_block = rawb('rib', 0xb0937a); d.raw_copper_block = rawb('rcb', 0xa9684a); d.raw_gold_block = rawb('rgb', 0xe0ac38);
  d.netherite_block = () => mineral('netb', 0x453f42, (t, c) => { t.rect(4, 4, 8, 8, shade(c, 0.85)); t.rect(5, 5, 6, 6, shade(c, 1.1)); });
  const COP = { copper_block: 0xc06c50, exposed_copper: 0xa17d67, weathered_copper: 0x6c996e, oxidized_copper: 0x52a284 };
  for (const [k, c] of Object.entries(COP)) {
    if (k !== 'copper_block') d[k] = () => mineral(k, c, (t, cc) => { t.speckle(shade(cc, 1.2), 0.1); if (k !== 'exposed_copper') t.speckle(hex(0x7a6a50), k === 'weathered_copper' ? 0.14 : 0.04); else t.speckle(hex(0x6f9a7a), 0.08); });
    d[k === 'copper_block' ? 'cut_copper' : k.replace('_copper', '_cut_copper')] = () => { const t = noiseTex('cut' + k, c, 0.07); for (let i = 0; i < 16; i++) for (const o of [0, 8]) { t.set(i, o, shade(hex(c), 1.2)); t.set(o, i, shade(hex(c), 1.15)); t.set(i, o + 7, shade(hex(c), 0.68)); t.set(o + 7, i, shade(hex(c), 0.68)); } return t; };
  }
  d.budding_amethyst = () => { const t = from('amethyst_block'); t.line(8, 1, 8, 14, hex(0x4a2a7a)); t.line(1, 8, 14, 8, hex(0x4a2a7a)); t.line(3, 3, 12, 12, hex(0x5a3a8a)); t.line(12, 3, 3, 12, hex(0x5a3a8a)); t.rect(7, 7, 2, 2, hex(0xe8c8ff)); return t; };
  d.lodestone_top = () => { const t = from('chiseled_stone_bricks' in base ? 'chiseled_stone_bricks' : 'smooth_stone'); t.rect(4, 4, 8, 8, hex(0x8a8c92)); t.rect(6, 6, 4, 4, hex(0x33343a)); t.rect(7, 7, 2, 2, hex(0xc8ccd6)); return t; };
  d.lodestone_side = () => { const t = from('smooth_stone'); t.rect(3, 3, 10, 10, hex(0x72747a)); t.rect(4, 4, 8, 8, hex(0x9a9ca2)); return t; };
  d.tinted_glass = () => { const t = new Tex('tgl').fill(hex(0x2a2432), 0.06, 225); t.border(hex(0x3c3448), 245); t.line(3, 4, 6, 1, hex(0x5a5068)); t.line(10, 12, 12, 10, hex(0x5a5068)); return t; };
  for (const [w, c] of Object.entries(WOOL_COLORS)) {
    d[`${w}_stained_glass`] = () => { const t = new Tex('sg' + w).fill(hex(c), 0.03, 120); for (let i = 0; i < S; i++) for (const [x, y] of [[i, 0], [i, 15], [0, i], [15, i]]) t.set(x, y, shade(hex(c), 0.92), 205); for (const [x, y] of [[3, 4], [4, 3], [5, 2], [6, 1], [10, 12], [11, 11], [12, 10]]) t.set(x, y, mix(hex(c), [255, 255, 255], 0.5), 170); return t; };
    d[`${w}_concrete_powder`] = () => noiseTex('cp' + w, c, 0.16, (t) => t.speckle(mix(hex(c), [255, 255, 255], 0.25), 0.18).speckle(shade(hex(c), 0.8), 0.12));
    if (!base[`${w}_terracotta`]) d[`${w}_terracotta`] = () => noiseTex('tc' + w, mixHex(c, 0x985e43, 0.5), 0.06);
    d[`${w}_glazed_terracotta`] = () => {
      const t = new Tex('gz' + w), a = hex(c), b = mix(a, [255, 255, 255], 0.55), k = shade(a, 0.55), o = hex(WOOL_COLORS[{ white: 'light_blue', orange: 'cyan', magenta: 'pink', light_blue: 'white', yellow: 'brown', lime: 'yellow', pink: 'magenta', gray: 'light_gray', light_gray: 'cyan', cyan: 'gray', purple: 'black', blue: 'light_blue', brown: 'orange', green: 'lime', red: 'pink', black: 'red' }[w]]);
      const kind = Object.keys(WOOL_COLORS).indexOf(w) % 4;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const r = Math.hypot(x, y), q = (x + y) % 16, m = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)), dia = Math.abs(x - 7.5) + Math.abs(y - 7.5);
        const v = kind === 0 ? (r < 6 ? o : r < 8 ? b : r < 14 ? a : r < 16 ? k : b) : kind === 1 ? (dia < 3 ? b : dia < 5 ? o : dia < 9 ? a : dia < 10.5 ? b : k) : kind === 2 ? (q < 3 ? b : q < 6 ? a : q < 8 ? k : q < 12 ? a : o) : (m < 2 ? o : m < 4 ? k : m < 5 ? b : (x + y) % 5 === 0 ? o : a);
        t.set(x, y, shade(v, 0.96 + t.r() * 0.08));
      }
      return t;
    };
  }
  function mixHex(a, b, f) { const m = mix(hex(a), hex(b), f); return (m[0] << 16) | (m[1] << 8) | m[2]; }

  // ---- nature
  d.moss_block = () => noiseTex('moss', 0x596e2d, 0.22, (t) => t.speckle(hex(0x71873c), 0.2).speckle(hex(0x435423), 0.15));
  const bush = (n, fl) => () => cross(n, (t) => { for (let y = 10; y < 16; y++) { t.set(7, y, hex(0x6b5a3a)); t.set(8, y, hex(0x57482e)); } for (let y = 1; y < 11; y++) for (let x = 1; x < 15; x++) if (t.r() < 0.82 - Math.abs(y - 5) * 0.05) t.set(x, y, shade(hex(0x64802f), 0.75 + t.r() * 0.5)); if (fl) for (let i = 0; i < 9; i++) { const x = 2 + t.r() * 11 | 0, y = 1 + t.r() * 8 | 0; t.set(x, y, hex(0xc85ac0)); t.set(x + 1, y, hex(0xe89ae0)); } });
  d.azalea = bush('azal', false); d.flowering_azalea = bush('fazal', true);
  const azl = (n, fl) => () => { const t = new Tex(n); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (t.r() > 0.1) t.set(x, y, shade(hex(0x5f7a2c), 0.7 + t.r() * 0.6)); if (fl) for (let i = 0; i < 12; i++) { const x = t.r() * 15 | 0, y = t.r() * 15 | 0; t.set(x, y, hex(0xb84ab0)); t.set(x + 1, y, hex(0xe08ad8)); t.set(x, y + 1, hex(0xd070c8)); } return t; };
  d.azalea_leaves = azl('azlv', false); d.flowering_azalea_leaves = azl('fazlv', true);
  d.rooted_dirt = () => { const t = from('dirt'); for (let i = 0; i < 6; i++) t.line(t.r() * 15 | 0, t.r() * 15 | 0, t.r() * 15 | 0, t.r() * 15 | 0, shade(hex(0xa5876a), 0.9 + t.r() * 0.2)); return t; };
  d.coarse_dirt = () => noiseTex('cdirt', 0x77553b, 0.22, (t) => t.speckle(hex(0x8a8078), 0.12).speckle(hex(0x523a28), 0.15));
  d.hanging_roots = () => cross('hroot', (t) => { for (let i = 0; i < 9; i++) { let x = 1 + i * 1.7, y = 0; const l = 5 + t.r() * 9; for (let k = 0; k < l; k++) { t.set(x | 0, y, shade(hex(0xa1775e), 0.8 + t.r() * 0.3)); y++; x += (t.r() - 0.5) * 0.9; } } });
  d.spore_blossom = () => cross('spore', (t) => { t.rect(5, 0, 6, 2, hex(0x5e7a2e)); for (let y = 1; y < 9; y++) { const w = 7.5 - Math.abs(y - 3) * 0.9; for (let x = 0; x < 16; x++) if (Math.abs(x - 7.5) < w && t.r() < 0.93) t.set(x, y, shade(hex(0xd85fa8), 0.8 + (y / 9) * 0.35 + t.r() * 0.1)); } t.rect(7, 7, 2, 4, hex(0xf3d35a)); });
  const vineBase = (n, cols, berry) => () => cross(n, (t) => { for (const x0 of [4, 9]) for (let y = 0; y < 16; y++) { const x = x0 + ((y >> 2) % 2); t.set(x, y, hex(cols[0])); if (y % 3 === 0) { t.set(x - 1, y, hex(cols[1])); t.set(x - 2, y + 1, hex(cols[1])); } if (y % 3 === 1) { t.set(x + 1, y, hex(cols[1])); t.set(x + 2, y + 1, hex(cols[1])); } } if (berry) for (const [x, y] of [[3, 5], [10, 3], [8, 11]]) { t.rect(x, y, 3, 3, hex(0xf0932a)); t.set(x + 1, y + 1, hex(0xffe08a)); } });
  d.cave_vines = vineBase('cavev', [0x4f5f1e, 0x6d8430], false); d.cave_vines_lit = vineBase('cavev', [0x4f5f1e, 0x6d8430], true);
  d.weeping_vines = vineBase('weepv', [0x6a0a08, 0x9a1a10], false); d.twisting_vines = vineBase('twistv', [0x14786a, 0x1fa890], false);
  d.nether_sprouts = () => cross('nspr', (t) => { for (let i = 0; i < 8; i++) { const x = 1 + i * 1.8 | 0, l = 2 + t.r() * 4; for (let k = 0; k < l; k++) t.set(x, 15 - k, hex(k > 2 ? 0x1fc0a8 : 0x14786a)); } });
  const patchy = (n, cols, p) => () => { const t = new Tex(n).clear(); for (let i = 0; i < p; i++) { const x = t.r() * 14 | 0, y = t.r() * 14 | 0; for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2]]) if (t.r() < 0.8) t.set((x + dx) % 16, (y + dy) % 16, shade(hex(cols[t.r() * cols.length | 0]), 0.85 + t.r() * 0.3)); } return t; };
  d.glow_lichen = patchy('lich', [0x708f82, 0x86ab9b, 0xa9c8b8], 22);
  d.sculk_vein = patchy('scv', [0x052a32, 0x08404a, 0x0fa0a0], 24);
  d.vine = () => { const t = new Tex('vine').clear(); for (let i = 0; i < 7; i++) { let x = i * 2.4; for (let y = 0; y < 16; y++) { const v = 110 + t.r() * 80; if (t.r() < 0.86) t.set(x | 0, y, [v, v, v]); if (t.r() < 0.3) t.set((x | 0) + 1, y, [v, v, v]); x += (t.r() - 0.5) * 0.9; } } return t; };
  d.big_dripleaf = () => { const t = noiseTex('dripl', 0x6f9137, 0.12); t.border(hex(0x4f6d25)); for (let i = 1; i < 15; i++) t.set(8, i, hex(0x91b04c)); for (let y = 3; y < 14; y += 3) for (let k = 1; k < 6; k++) { t.set(8 - k, y - (k >> 1), hex(0x87a745)); t.set(8 + k, y - (k >> 1), hex(0x87a745)); } return t; };
  d.big_dripleaf_stem = () => { const t = new Tex('dripls'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.set(x, y, shade(hex(0x5f7d2f), 0.8 + ((x * 7) % 5) * 0.08)); return t; };
  d.lily_pad = () => { const t = new Tex('lily').clear(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const r = Math.hypot(x - 7.5, y - 7.5), a = Math.atan2(y - 7.5, x - 7.5); if (r < 7.6 && !(Math.abs(a + 0.8) < 0.28 && r > 1)) { const v = 150 + t.r() * 40 - (Math.abs(Math.sin(a * 5)) < 0.18 ? 40 : 0); t.set(x, y, [v, v, v]); } } return t; };
  d.kelp = () => cross('kelp', (t) => { for (let y = 0; y < 16; y++) { t.set(7, y, hex(0x4c7a26)); t.set(8, y, hex(0x3e681e)); const s = Math.floor(y / 4) % 2 ? 1 : -1; if (y % 4 < 3) for (let k = 1; k < 5 - (y % 4); k++) t.set(7 + s * k + (s > 0 ? 1 : 0), y, shade(hex(0x5f9430), 0.85 + t.r() * 0.3)); } });
  d.seagrass = () => cross('seag', (t) => { for (let i = 0; i < 8; i++) { let x = 1 + i * 1.8; const l = 7 + t.r() * 8; for (let k = 0; k < l; k++) { t.set(x | 0, 15 - k, shade(hex(0x35802c), 0.75 + k / l * 0.6)); x += Math.sin(k * 0.8 + i) * 0.35; } } });
  d.sea_pickle = () => noiseTex('spk', 0x586a2c, 0.15, (t) => t.speckle(hex(0x7d9440), 0.15)); d.sea_pickle_top = () => { const t = noiseTex('spkt', 0x6a7d35, 0.12); t.rect(6, 6, 4, 4, hex(0xe8f7b0)); return t; };
  for (const [k, c] of [['tube', 0x3052d8], ['brain', 0xd056a0], ['fire', 0xb0222e], ['horn', 0xd8c840]]) d[`${k}_coral`] = () => cross('cor' + k, (t) => { for (let i = 0; i < 5; i++) { let x = 7.5, y = 15; const dx = (i - 2) * 0.42; const l = 9 + t.r() * 5; for (let q = 0; q < l; q++) { t.set(x | 0, y | 0, shade(hex(c), 0.75 + t.r() * 0.5)); if (q > l - 4) { t.set((x | 0) + 1, y | 0, shade(hex(c), 1.25)); } x += dx + (t.r() - 0.5) * 0.4; y--; } } });
  d.bamboo_stalk = () => { const t = new Tex('bst'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.set(x, y, shade(hex(y % 8 === 0 ? 0xa9c04a : 0x6e9a2c), 0.82 + ((x % 4) === 1 ? 0.3 : 0.1) + t.r() * 0.05)); return t; };
  d.bamboo = () => cross('bambi', (t) => { for (let y = 0; y < 16; y++) for (let x = 6; x < 9; x++) t.set(x, y, shade(hex(y % 6 === 0 ? 0xa9c04a : 0x6e9a2c), x === 6 ? 1.2 : x === 8 ? 0.8 : 1)); t.line(9, 4, 13, 2, hex(0x5a8a22)); t.line(9, 5, 14, 5, hex(0x6ea02c)); t.line(5, 8, 2, 6, hex(0x5a8a22)); });
  d.bamboo_leaves = () => cross('baml', (t) => { for (let i = 0; i < 9; i++) { const y = 1 + i * 1.6, s = i % 2 ? 1 : -1; const l = 4 + t.r() * 3; for (let k = 0; k < l; k++) { t.set(7.5 + s * k | 0, y + k * 0.35 | 0, shade(hex(0x5f9426), 0.85 + t.r() * 0.4)); t.set(7.5 + s * k | 0, y + 1 + k * 0.35 | 0, shade(hex(0x4c7a1c), 1)); } } });
  d.bamboo_shoot = () => cross('bshoot', (t) => { for (let y = 5; y < 16; y++) { const w = (y - 4) * 0.3; for (let x = 0; x < 16; x++) if (Math.abs(x - 7.5) < w) t.set(x, y, shade(hex(0x7a8a3a), 0.8 + t.r() * 0.4)); } });
  d.azure_bluet = () => cross('azb', (t) => { for (const [x, y] of [[4, 8], [9, 6], [11, 10], [6, 12]]) { for (let k = y; k < 16; k++) t.set(x, k, hex(0x3f7b22)); for (const [a, b] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) t.set(x + a, y + b, hex(0xe8eef0)); t.set(x, y, hex(0xf0d84a)); } });
  const tulip = (n, c) => () => cross(n, (t) => { for (let y = 7; y < 16; y++) t.set(7, y, hex(0x3f8b22)); t.line(6, 14, 4, 9, hex(0x4a9a2a)); t.line(8, 14, 10, 10, hex(0x4a9a2a)); t.rect(5, 3, 5, 4, hex(c)); t.set(5, 2, shade(hex(c), 1.2)); t.set(7, 2, shade(hex(c), 1.2)); t.set(9, 2, shade(hex(c), 1.2)); t.rect(5, 6, 5, 1, shade(hex(c), 0.75)); });
  d.red_tulip = tulip('rtul', 0xd02a1a); d.orange_tulip = tulip('otul', 0xe8781a); d.white_tulip = tulip('wtul', 0xe8e8e8); d.pink_tulip = tulip('ptul', 0xe8a0d0);
  d.lily_of_the_valley = () => cross('lotv', (t) => { t.line(7, 15, 8, 4, hex(0x3f8b22)); t.line(8, 4, 12, 3, hex(0x3f8b22)); t.line(6, 15, 3, 8, hex(0x4a9a2a)); t.line(5, 15, 4, 9, hex(0x357a1c)); for (const [x, y] of [[9, 5], [11, 4], [12, 5], [9, 8], [6, 7]]) { t.set(x, y, hex(0xffffff)); t.set(x, y + 1, hex(0xe0e8e8)); } });
  d.wither_rose = () => flower('wrose', 0x1e1a1a, 0x4a3a2a, 0x2a3a1a); d.torchflower = () => cross('torf', (t) => { for (let y = 7; y < 16; y++) t.set(7, y, hex(0x2f7a5a)); t.line(6, 13, 3, 10, hex(0x3a9a70)); t.line(8, 13, 11, 10, hex(0x3a9a70)); for (let y = 1; y < 8; y++) { const w = 3 - Math.abs(y - 5) * 0.6; for (let x = 0; x < 16; x++) if (Math.abs(x - 7) < w) t.set(x, y, hex(y < 3 ? 0xffe06a : y < 5 ? 0xf8a02a : 0xe0601a)); } });
  const stemT = (n) => () => cross(n, (t) => { for (const x of [5, 9]) for (let y = 0; y < 16; y++) { t.set(x, y, hex(0x3f7b22)); if (y % 4 === 1) { t.set(x + 1, y, hex(0x5a9a30)); t.set(x + 2, y - 1, hex(0x5a9a30)); } if (y % 4 === 3) { t.set(x - 1, y, hex(0x4a8a28)); t.set(x - 2, y - 1, hex(0x4a8a28)); } } });
  const bloom = (n, c, c2, dens = 16) => () => cross(n, (t) => { for (const x of [5, 9]) for (let y = 6; y < 16; y++) t.set(x, y, hex(0x3f7b22)); for (let i = 0; i < 10; i++) t.set(3 + t.r() * 10 | 0, 8 + t.r() * 8 | 0, hex(0x4a8a28)); for (let i = 0; i < dens; i++) { const x = 2 + t.r() * 11 | 0, y = 1 + t.r() * 9 | 0; t.set(x, y, hex(c)); t.set(x + 1, y, hex(c2)); t.set(x, y + 1, shade(hex(c), 0.8)); } });
  d.sunflower_bottom = () => cross('sunb', (t) => { for (let y = 0; y < 16; y++) { t.set(7, y, hex(0x4a8a22)); t.set(8, y, hex(0x3a7018)); } for (const [y, s] of [[4, 1], [9, -1], [13, 1]]) for (let k = 1; k < 6; k++) { t.set(7 + s * k + (s > 0 ? 1 : 0), y - (k >> 1), hex(0x5a9a30)); t.set(7 + s * k + (s > 0 ? 1 : 0), y + 1 - (k >> 1), hex(0x4a8a28)); } });
  d.sunflower_top = () => cross('sunt', (t) => { for (let y = 9; y < 16; y++) t.set(7, y, hex(0x4a8a22)); t.ellipse(7.5, 6.5, 6.6, 6.3, hex(0xf4cf2a), 0.2); t.ellipse(7.5, 6.5, 3, 3, hex(0x6a3e18), 0.25); });
  d.lilac_bottom = stemT('lilb'); d.lilac_top = bloom('lilt', 0xb878c0, 0xd8a8dc, 26);
  d.rose_bush_bottom = bloom('rosb', 0xc01a1a, 0x8a1010, 7); d.rose_bush_top = bloom('rost', 0xd82020, 0x9a1414, 14);
  d.peony_bottom = stemT('peob'); d.peony_top = bloom('peot', 0xe0a8dc, 0xf4d8f0, 22);
  const tallg = (n, top) => () => cross(n, (t) => { for (let i = 0; i < 9; i++) { const x = 1 + i * 1.7, l = top ? 5 + t.r() * 9 : 16; for (let k = 0; k < l; k++) { const v = 130 + t.r() * 90; t.set(x + Math.sin(k * 0.3 + i) * 0.8 | 0, 15 - k, [v, v, v]); } } });
  d.tall_grass_bottom = tallg('tgb', false); d.tall_grass_top = tallg('tgt', true);
  const lfern = (n, top) => () => cross(n, (t) => { for (let y = top ? 3 : 0; y < 16; y++) { t.set(7, y, [170, 170, 170]); const w = top ? (y - 2) * 0.45 : 6 - y * 0.15; if (y % 2) for (let k = 1; k <= w; k++) { t.set(7 - k, y - (k >> 1), [205, 205, 205]); t.set(7 + k, y - (k >> 1), [190, 190, 190]); } } });
  d.large_fern_bottom = lfern('lfb', false); d.large_fern_top = lfern('lft', true);
  d.pink_petals = () => { const t = new Tex('ppet').clear(); for (let i = 0; i < 9; i++) { const x = 1 + t.r() * 13 | 0, y = 1 + t.r() * 13 | 0; for (const [a, b] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) t.set(x + a, y + b, shade(hex(0xf4a8cc), 0.9 + t.r() * 0.2)); t.set(x, y, hex(0xe86aa0)); } t.speckle(hex(0x5a9a40), 0.04); return t; };
  for (let i = 0; i < 4; i++) d[`beetroots_${i}`] = () => cross('beet' + i, (t) => { for (const x of [3, 8, 13]) { const l = 3 + i * 2.4; for (let k = 0; k < l; k++) { t.set(x, 15 - k, hex(i === 3 ? 0x8a2a3a : 0x5a8a30)); if (k > l * 0.4) { t.set(x - 1, 15 - k, hex(0x4a9a2a)); t.set(x + 1, 14 - k, hex(0x3f8b22)); } } if (i === 3) t.rect(x - 1, 14, 3, 2, hex(0xa02a3a)); } });
  for (const [k, l] of [[0, 4], [4, 9], [7, 14]]) d[`stem_${k}`] = () => cross('stem' + k, (t) => { let x = 7.5; for (let q = 0; q < l; q++) { t.set(x | 0, 15 - q, hex(k === 7 ? 0xb0a030 : 0x5a9a30)); if (q % 3 === 1) t.set((x | 0) + (q % 2 ? 1 : -1), 15 - q, hex(0x6aaa38)); x += Math.sin(q * 0.9) * 0.5; } });
  d.cocoa = () => noiseTex('cocoa', 0x95552a, 0.12, (t) => t.speckle(hex(0xb8733c), 0.14).speckle(hex(0x6e3a18), 0.1));
  d.wet_sponge = () => { const t = from('sponge'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = t.get(x, y); t.set(x, y, mix([c[0], c[1], c[2]], hex(0x6a8a4a), 0.45)); } return t; };
  d.honey_block = () => { const t = new Tex('honb').fill(hex(0xf4a92e), 0.06, 205); t.border(hex(0xd98718), 235); t.rect(3, 3, 5, 2, hex(0xffd26a), 215); return t; };
  d.slime_block = () => { const t = new Tex('slib').fill(hex(0x72c15e), 0.06, 170); t.border(hex(0x55a044), 220); t.rect(4, 4, 8, 8, hex(0x4e9a3e), 220); t.rect(5, 5, 3, 2, hex(0x9ae086), 220); return t; };
  d.honeycomb_block = () => { const t = noiseTex('hcb', 0xe8952a, 0.06); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const o = Math.floor(y / 4) % 2 ? 4 : 0; if (y % 4 === 0 || (x + o) % 8 === 0) t.set(x, y, hex(0xb8621a)); } return t; };
  d.dried_kelp_side = () => { const t = noiseTex('dks', 0x3a4128, 0.2); t.rect(0, 5, 16, 2, hex(0x6b5a30)); t.rect(0, 11, 16, 1, hex(0x6b5a30)); return t; }; d.dried_kelp_top = () => { const t = noiseTex('dkt', 0x3a4128, 0.2); t.rect(6, 0, 3, 16, hex(0x6b5a30)); return t; };
  const frog = (n, c) => () => { const t = noiseTex(n, c, 0.05); for (let i = 0; i < 10; i++) t.ellipse(t.r() * 16, t.r() * 16, 1.7, 1.7, mix(hex(c), [255, 255, 255], 0.55), 0.04); return t; };
  d.ochre_froglight = frog('ofl', 0xf4d886); d.verdant_froglight = frog('vfl', 0xcfe9c0); d.pearlescent_froglight = frog('pfl', 0xefdcea);

  // ---- deep dark
  const sc = (n) => { const t = noiseTex(n, 0x07212a, 0.3); t.speckle(hex(0x0b5560), 0.1).speckle(hex(0x1ec8c4), 0.02); return t; };
  d.sculk_sensor_top = () => { const t = sc('sst'); t.border(hex(0x0d3b45)); t.rect(5, 5, 6, 6, hex(0x0c4d57)); t.rect(7, 7, 2, 2, hex(0x5ff0ea)); for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) t.rect(x - 1, y - 1, 2, 2, hex(0x18a4a8)); return t; };
  d.sculk_sensor_side = () => { const t = sc('sss'); t.rect(0, 8, 16, 2, hex(0x11707a)); return t; };
  d.sculk_catalyst_top = () => { const t = sc('sct'); t.ellipse(8, 8, 5, 5, hex(0xd4cfa8), 0.12); t.ellipse(8, 8, 3, 3, hex(0x07212a)); t.rect(7, 7, 2, 2, hex(0x5ff0ea)); return t; }; d.sculk_catalyst_side = () => { const t = sc('scs'); t.rect(0, 0, 16, 5, hex(0xcfc9a0)); for (let x = 0; x < 16; x += 2) t.rect(x, 5, 1, 1 + (x * 7 % 5), hex(0xcfc9a0)); return t; };
  d.sculk_shrieker_top = () => { const t = sc('sht'); t.border(hex(0xc8c39a)); t.ellipse(8, 8, 5, 5, hex(0xb7b28c)); t.ellipse(8, 8, 3.4, 3.4, hex(0x020a0e)); return t; };

  // ---- decoration
  d.soul_lantern = () => { const t = from('lantern'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const c = t.get(x, y); if (c[3] && c[0] > 170 && c[2] < 190) t.set(x, y, [c[2] * 0.4 + 40, 215, 240]); } return t; };
  d.chain = () => { const t = new Tex('chain'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.set(x, y, shade(hex(0x3e4452), (y % 5 < 2 ? 0.6 : 1.05) + (x % 2) * 0.12)); return t; };
  d.candle = () => noiseTex('cndl', 0xe8d8b0, 0.06); d.candle_lit = () => { const t = noiseTex('cndll', 0xf6e2b0, 0.05); t.rect(0, 0, 16, 5, hex(0xfff0b8)); return t; };
  const camp = (n, a, b) => () => { const t = new Tex(n).fill(hex(0x2a2018), 0.3); for (const x of [0, 1, 2, 13, 14, 15]) for (let y = 0; y < 16; y++) t.set(x, y, shade(hex(0x6b5233), 0.8 + t.r() * 0.35)); for (let i = 0; i < 26; i++) t.ellipse(4 + t.r() * 8, 1 + t.r() * 14, 1.1, 1.1, t.r() < 0.5 ? hex(a) : hex(b)); return t; };
  d.campfire_top = camp('cft', 0xff9a20, 0xffd84a); d.soul_campfire_top = camp('scft', 0x20b8d8, 0x9af0ff);
  d.campfire_side = () => { const t = logSide('cfs', 0x6b5233); t.rect(0, 0, 16, 9, hex(0x53402a)); t.rect(0, 12, 16, 1, hex(0x33261a)); return t; };
  d.cake_top = () => { const t = noiseTex('ckt', 0xf4eee6, 0.03); for (const [x, y] of [[4, 4], [10, 3], [12, 9], [6, 11], [8, 7]]) t.rect(x, y, 2, 2, hex(0xc8201e)); return t; };
  d.cake_side = () => { const t = noiseTex('cks', 0xb06a34, 0.1); t.rect(0, 0, 16, 11, hex(0xf4eee6)); for (let x = 0; x < 16; x++) t.rect(x, 11, 1, (x * 5) % 3, hex(0xf4eee6)); return t; }; d.cake_bottom = () => noiseTex('ckb', 0xa8622e, 0.12);
  d.jukebox_side = () => { const t = from('note_block'); return t; }; d.jukebox_top = () => { const t = from('note_block'); t.rect(3, 7, 10, 2, hex(0x18120e)); return t; };
  d.ender_chest_top = () => { const t = from('obsidian'); t.border(hex(0x0c2a2c)); t.rect(5, 5, 6, 6, hex(0x164a44)); return t; }; d.ender_chest_side = () => { const t = from('obsidian'); t.border(hex(0x0c2a2c)); t.rect(0, 5, 16, 1, hex(0x1e6a5e)); return t; }; d.ender_chest_front = () => { const t = d.ender_chest_side(); t.rect(6, 3, 4, 5, hex(0x3aa88a)); t.rect(7, 4, 2, 3, hex(0x0a1a18)); return t; };
  d.shulker_box_top = () => { const t = mineral('shbt', 0x976997); t.rect(5, 5, 6, 6, hex(0x7a4f7c)); return t; }; d.shulker_box_side = () => { const t = mineral('shbs', 0x8f628f); t.rect(0, 8, 16, 1, hex(0x5a3a5c)); return t; };
  d.beacon = () => { const t = from('glass'); t.rect(4, 4, 8, 8, hex(0x63d8d0)); t.rect(5, 5, 6, 6, hex(0xb8fff8)); t.rect(2, 13, 12, 2, hex(0x1a1428)); return t; };
  d.flower_pot = () => noiseTex('fpot', 0x8a4b38, 0.1);
  d.scaffolding_top = () => { const t = new Tex('sct').clear(); t.border(hex(0xb09a50)); for (let i = 0; i < 16; i++) { t.set(i, 1, hex(0x96803c)); t.set(i, 14, hex(0x96803c)); t.set(i, i, hex(0xc8b468)); t.set(15 - i, i, hex(0xc8b468)); } return t; }; d.scaffolding_side = () => { const t = new Tex('scs').clear(); for (const x of [0, 1, 14, 15]) for (let y = 0; y < 16; y++) t.set(x, y, shade(hex(0xb09a50), x % 2 ? 0.85 : 1)); t.rect(0, 0, 16, 2, hex(0xc8b468)); t.rect(0, 14, 16, 1, hex(0x96803c)); return t; };
  const PAINT = [(x, y) => (y < 7 ? (Math.hypot(x - 11, y - 4) < 2.2 ? 0xffe6a0 : 0x7db4e0) : y < 9 + Math.sin(x * 0.7) * 1.5 ? 0x4a7a5a : 0x2f5a80), (x, y) => (Math.abs(x - 8) < 3 && y > 3 && y < 12 ? (y < 7 ? 0xd8a888 : 0x5a2a3a) : 0x3a3428), (x, y) => ((x ^ y) & 4 ? 0xc84a2a : (x + y) & 4 ? 0xe8c040 : 0x2a4a8a), (x, y) => (Math.hypot(x - 8, y - 8) < 4 ? 0xd82a2a : 0xf0e8d8)];
  PAINT.forEach((f, i) => { d[`painting_${i}`] = () => { const t = new Tex('paint' + i); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) t.set(x, y, x < 1 || y < 1 || x > 14 || y > 14 ? shade(hex(0x6b4a26), 0.8 + t.r() * 0.3) : shade(hex(f(x, y)), 0.92 + t.r() * 0.16)); return t; }; });
  const headT = (n, c, face) => { d[`${n}_side`] = () => noiseTex(n + 's', c, 0.12); d[n] = () => { const t = noiseTex(n, c, 0.12); face(t); return t; }; };
  headT('skeleton_skull', 0xc6c6c6, (t) => { const k = hex(0x2a2a2a); t.rect(3, 6, 4, 3, k); t.rect(9, 6, 4, 3, k); t.rect(7, 10, 2, 1, k); t.rect(4, 12, 8, 1, k); });
  headT('zombie_head', 0x5a8a4a, (t) => { const k = hex(0x16240e); t.rect(3, 7, 4, 2, k); t.rect(9, 7, 4, 2, k); t.rect(6, 11, 4, 1, k); });
  headT('creeper_head', 0x5aa848, (t) => { const k = hex(0x0a140a); t.rect(3, 4, 3, 4, k); t.rect(10, 4, 3, 4, k); t.rect(6, 8, 4, 4, k); t.rect(5, 10, 2, 4, k); t.rect(9, 10, 2, 4, k); });
  void alphaHoles; void wool; void stone;
  return d;
}

export function itemTex2(h) {
  const { Tex, hex, shade, blob, gem, dust, rod, toolSprite, WOOL_COLORS, items, spawnEgg, food } = h;
  const d = {};
  for (const [w, c] of Object.entries(WOOL_COLORS)) d[`${w}_dye`] = () => { const t = dust(w + 'dye', c); t.outline(shade(hex(c), 0.45)); return t; };
  const seeds = (n, c) => () => { const t = new Tex(n).clear(); for (let i = 0; i < 6; i++) { const x = 3 + t.r() * 9 | 0, y = 4 + t.r() * 8 | 0; t.rect(x, y, 2, 2, hex(c)); t.set(x, y, shade(hex(c), 1.25)); } t.outline(shade(hex(c), 0.4)); return t; };
  d.beetroot_seeds = seeds('bseed', 0xa87a4a); d.pumpkin_seeds = seeds('pseed', 0xe0d0a0); d.melon_seeds = seeds('mseed', 0x3a3026); d.cocoa_beans = seeds('cbean', 0x8a4f26);
  const bowl = (n, c, dots) => () => { const t = items.mushroom_stew(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const q = t.get(x, y); if (q[3] && y < 8 && y > 4) t.set(x, y, hex(c)); } for (const [x, y, k] of dots) t.set(x, y, hex(k)); return t; };
  d.beetroot_soup = bowl('bsoup', 0xa02a30, [[6, 6, 0xd85a60], [9, 6, 0xd85a60]]); d.rabbit_stew = bowl('rstew', 0xb87a3a, [[5, 6, 0xf08a1a], [8, 6, 0xe8c890], [10, 6, 0x9a6e4e]]);
  d.glow_berries = () => blob('gberry', 0xf0932a, 3.6, 3.6, 8, 10, (t) => { t.rect(7, 2, 1, 5, hex(0x5a7a2a)); t.set(8, 3, hex(0x7a9a3a)); t.set(6, 9, hex(0xffe8a0)); t.set(7, 9, hex(0xffe8a0)); });
  d.poisonous_potato = () => blob('ppot', 0x9ab040, 5, 4, 8, 9, (t) => t.speckle(hex(0x5a7a20), 0.08));
  d.prismarine_crystals = () => { const t = new Tex('pcry').clear(); for (const [x, y] of [[4, 9], [8, 5], [10, 10], [6, 12]]) { t.rect(x, y, 2, 3, hex(0xc8e8dc)); t.set(x, y, hex(0xffffff)); } t.outline(hex(0x5a8a80)); return t; };
  d.echo_shard = () => { const t = new Tex('echo').clear(); for (let i = 0; i < 10; i++) { const w = i < 3 ? i : i > 7 ? 10 - i : 3; for (let k = -w; k <= w; k++) t.set(3 + i + (k >> 1), 12 - i + (k - (k >> 1)), k > 0 ? hex(0x0a3a44) : hex(0x12606c)); } t.set(8, 7, hex(0x5ff0ea)); t.set(6, 9, hex(0x5ff0ea)); t.outline(hex(0x02141a)); return t; };
  d.disc_fragment = () => blob('dfrag', 0x2a3a40, 4, 3, 8, 9, (t) => t.set(8, 9, hex(0x5ff0ea)));
  d.nautilus_shell = () => blob('naut', 0xe0c8a8, 5.5, 5, 8, 8, (t) => { t.ellipse(8.5, 8, 3.2, 3, hex(0xb8866a)); t.ellipse(9, 8, 1.8, 1.6, hex(0xf0e0c8)); });
  d.heart_of_the_sea = () => blob('heart', 0x1a8ab8, 4.5, 4.5, 8, 8, (t) => { t.ellipse(8, 8, 2.4, 2.4, hex(0x5ae0f0)); t.set(7, 7, hex(0xe8ffff)); });
  d.glow_ink_sac = () => { const t = items.ink_sac(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const q = t.get(x, y); if (q[3]) t.set(x, y, [q[0] * 0.5 + 10, Math.min(255, q[1] + 120), Math.min(255, q[2] + 110)]); } return t; };
  d.fire_charge = () => blob('fchg', 0x3a2418, 4.8, 4.8, 8, 8, (t) => { t.speckle(hex(0xff9a20), 0.12); t.ellipse(8, 8, 2, 2, hex(0xffc040)); });
  d.wind_charge = () => blob('wchg', 0xa8c0e8, 4.8, 4.8, 8, 8, (t) => { t.ellipse(8, 8, 2.8, 2.8, hex(0xe0ecff)); t.ellipse(8.5, 8, 1.4, 1.4, hex(0x7a98c8)); });
  d.breeze_rod = () => rod('brrod', 0x9ab0e0); d.heavy_core = () => { const t = new Tex('hcore').clear(); t.rect(4, 4, 8, 8, hex(0x50545e)); t.rect(6, 6, 4, 4, hex(0x74808e)); t.relief(1.3, 0.6); t.outline(hex(0x22242a)); return t; };
  d.spyglass = () => { const t = new Tex('spy').clear(); for (let i = 0; i < 11; i++) for (let k = -1; k <= 1; k++) t.set(3 + i + k, 13 - i, i < 4 ? shade(hex(0xc87a50), 1 - k * 0.15) : i > 8 ? hex(0xe0c8f0) : shade(hex(0x8a4a30), 1 - k * 0.15)); t.outline(hex(0x3a1c10)); return t; };
  d.shield = () => { const t = new Tex('shield').clear(); for (let y = 1; y < 15; y++) { const w = y < 9 ? 5.5 : 5.5 - (y - 9) * 0.95; for (let x = 0; x < 16; x++) if (Math.abs(x - 7.5) < w) t.set(x, y, shade(hex(0x8a6436), x % 3 ? 1 : 0.82)); } for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) if (t.alpha(x, y) && (y === 1 || Math.abs(x - 7.5) > (y < 9 ? 4.5 : 4.5 - (y - 9) * 0.95))) t.set(x, y, hex(0xb8b8b8)); t.rect(7, 5, 2, 4, hex(0xb8b8b8)); t.outline(hex(0x2a2018)); return t; };
  d.crossbow = () => { const t = new Tex('xbow').clear(); t.line(4, 13, 11, 4, hex(0x8a6436)); t.line(5, 13, 12, 4, hex(0x6b4a26)); t.line(3, 4, 7, 2, hex(0x9a9a9a)); t.line(7, 2, 13, 3, hex(0x9a9a9a)); t.line(13, 3, 14, 9, hex(0x9a9a9a)); t.line(14, 9, 12, 13, hex(0x9a9a9a)); t.line(3, 4, 8, 8, hex(0xe8e8e8)); t.line(8, 8, 12, 13, hex(0xe8e8e8)); t.outline(hex(0x22160c)); return t; };
  d.trident = () => { const t = new Tex('trid').clear(); t.line(2, 14, 10, 6, hex(0x2f7a78)); t.line(3, 14, 11, 6, hex(0x4aa8a0)); t.line(8, 4, 11, 2, hex(0x6ad0c0)); t.line(12, 9, 14, 5, hex(0x6ad0c0)); t.line(9, 5, 13, 9, hex(0x3a9088)); t.line(10, 6, 14, 2, hex(0x9af0e0)); t.outline(hex(0x0e2e30)); return t; };
  d.mace = () => { const t = new Tex('mace').clear(); t.line(3, 13, 9, 7, hex(0x7a90c0)); t.line(4, 13, 10, 7, hex(0x5a6c98)); t.rect(8, 2, 6, 6, hex(0x565a64)); t.rect(10, 4, 2, 2, hex(0x8a96a6)); t.outline(hex(0x1c1e24)); return t; };
  d.recovery_compass = () => { const t = items.compass(); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const q = t.get(x, y); if (q[3] && q[0] > 140 && q[1] > 100) t.set(x, y, [20, 90 + (q[1] >> 2), 100 + (q[2] >> 2)]); } return t; };
  d.end_crystal = () => { const t = gem('ecry', 0xd86ae0); t.rect(4, 13, 8, 2, hex(0x4a4a50)); return t; };
  d.turtle_helmet = () => { const t = toolSprite('helmet', 'leather'); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const q = t.get(x, y); if (q[3]) t.set(x, y, [q[0] * 0.35, q[0] * 0.8, q[2] * 0.6]); } return t; };
  for (const [w, c] of Object.entries({ dark_oak: 0x432b14, cherry: 0xe2b2ac, mangrove: 0x773631, bamboo: 0xc8b04a })) d[`${w}_boat`] = () => { const t = items.oak_boat(), k = hex(c); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const q = t.get(x, y); if (q[3]) { const f = (q[0] + q[1] + q[2]) / (0xa2 + 0x83 + 0x4f); t.set(x, y, shade(k, f)); } } return t; };
  const DC = { 13: 0xe8c840, cat: 0x4ad84a, far: 0xc8e040, mall: 0x7a5ad8, otherside: 0x3ab8e8, pigstep: 0xd83a3a };
  for (const [k, c] of Object.entries(DC)) d[`music_disc_${k}`] = () => { const t = new Tex('disc' + k).clear(); t.ellipse(8, 8, 6.5, 6.5, hex(0x1e1e22), 0.15); t.ellipse(8, 8, 2.6, 2.6, hex(c)); t.ellipse(8, 8, 0.8, 0.8, hex(0x0a0a0a)); for (const [x, y] of [[4, 5], [11, 11]]) t.set(x, y, hex(0x5a5a62)); t.outline(hex(0x08080a)); return t; };
  void spawnEgg; void food;
  return d;
}
