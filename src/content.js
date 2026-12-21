// Second content pack: blocks, items and recipes added after the original registry. Everything here is
// appended AFTER the existing ids (blocks after `fire`, items after the spawn eggs) so saves stay valid:
// only ever add new entries at the end of each function.
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const COLORS = ['white', 'orange', 'magenta', 'light_blue', 'yellow', 'lime', 'pink', 'gray', 'light_gray', 'cyan', 'purple', 'blue', 'brown', 'green', 'red', 'black'];
const COLOR_F = { white: 'blanca', orange: 'naranja', magenta: 'magenta', light_blue: 'celeste', yellow: 'amarilla', lime: 'verde lima', pink: 'rosa', gray: 'gris', light_gray: 'gris claro', cyan: 'cian', purple: 'morada', blue: 'azul', brown: 'marrón', green: 'verde', red: 'roja', black: 'negra' };
const COLOR_M = { ...COLOR_F, white: 'blanco', yellow: 'amarillo', purple: 'morado', red: 'rojo', black: 'negro' };
export const DYE_COLORS = COLORS;
export const WOODS = { oak: 'roble', spruce: 'abeto', birch: 'abedul', jungle: 'jungla', acacia: 'acacia', dark_oak: 'roble oscuro', cherry: 'cerezo', mangrove: 'mangle', crimson: 'carmesí', warped: 'distorsionado', bamboo: 'bambú' };
export const LOG_OF = { crimson: 'crimson_stem', warped: 'warped_stem', bamboo: 'bamboo_block' };
const logOf = (w) => LOG_OF[w] ?? `${w}_log`;
const burns = (w) => w !== 'crimson' && w !== 'warped';

// [key, base block, display, sound]
export const SLAB_MATS_2 = [
  ['dark_oak', 'dark_oak_planks', 'roble oscuro', 'wood'], ['cherry', 'cherry_planks', 'cerezo', 'wood'], ['mangrove', 'mangrove_planks', 'mangle', 'wood'],
  ['crimson', 'crimson_planks', 'madera carmesí', 'wood'], ['warped', 'warped_planks', 'madera distorsionada', 'wood'], ['bamboo', 'bamboo_planks', 'bambú', 'wood'],
  ['mossy_cobblestone', 'mossy_cobblestone', 'roca musgosa', 'stone'], ['mossy_stone_brick', 'mossy_stone_bricks', 'ladrillos de piedra musgosos', 'stone'],
  ['granite', 'granite', 'granito', 'stone'], ['diorite', 'diorite', 'diorita', 'stone'], ['andesite', 'andesite', 'andesita', 'stone'],
  ['polished_granite', 'polished_granite', 'granito pulido', 'stone'], ['polished_diorite', 'polished_diorite', 'diorita pulida', 'stone'], ['polished_andesite', 'polished_andesite', 'andesita pulida', 'stone'],
  ['cobbled_deepslate', 'cobbled_deepslate', 'pizarra profunda rocosa', 'stone'], ['polished_deepslate', 'polished_deepslate', 'pizarra profunda pulida', 'stone'],
  ['deepslate_brick', 'deepslate_bricks', 'ladrillos de pizarra profunda', 'stone'], ['deepslate_tile', 'deepslate_tiles', 'baldosas de pizarra profunda', 'stone'],
  ['tuff', 'tuff', 'toba', 'stone'], ['tuff_brick', 'tuff_bricks', 'ladrillos de toba', 'stone'],
  ['blackstone', 'blackstone', 'piedra negra', 'stone'], ['polished_blackstone', 'polished_blackstone', 'piedra negra pulida', 'stone'], ['polished_blackstone_brick', 'polished_blackstone_bricks', 'ladrillos de piedra negra', 'stone'],
  ['red_sandstone', 'red_sandstone', 'arenisca roja', 'stone'], ['smooth_sandstone', 'smooth_sandstone', 'arenisca lisa', 'stone'], ['smooth_quartz', 'smooth_quartz', 'cuarzo liso', 'stone'],
  ['prismarine', 'prismarine', 'prismarina', 'stone'], ['prismarine_brick', 'prismarine_bricks', 'ladrillos de prismarina', 'stone'], ['dark_prismarine', 'dark_prismarine', 'prismarina oscura', 'stone'],
  ['red_nether_brick', 'red_nether_bricks', 'ladrillos rojos del Nether', 'stone'], ['end_stone_brick', 'end_stone_bricks', 'ladrillos de piedra del End', 'stone'], ['mud_brick', 'mud_bricks', 'ladrillos de barro', 'stone'],
  ['cut_copper', 'cut_copper', 'cobre cortado', 'stone'], ['exposed_cut_copper', 'exposed_cut_copper', 'cobre cortado expuesto', 'stone'], ['weathered_cut_copper', 'weathered_cut_copper', 'cobre cortado erosionado', 'stone'], ['oxidized_cut_copper', 'oxidized_cut_copper', 'cobre cortado oxidado', 'stone'],
];
// Walls share the fence shape logic with a thicker post
export const WALL_MATS = [
  ['cobblestone', 'cobblestone', 'roca'], ['mossy_cobblestone', 'mossy_cobblestone', 'roca musgosa'], ['stone_brick', 'stone_bricks', 'ladrillos de piedra'], ['brick', 'bricks', 'ladrillos'],
  ['sandstone', 'sandstone', 'arenisca'], ['red_sandstone', 'red_sandstone', 'arenisca roja'], ['granite', 'granite', 'granito'], ['diorite', 'diorite', 'diorita'], ['andesite', 'andesite', 'andesita'],
  ['cobbled_deepslate', 'cobbled_deepslate', 'pizarra profunda'], ['deepslate_brick', 'deepslate_bricks', 'ladrillos de pizarra'], ['blackstone', 'blackstone', 'piedra negra'],
  ['prismarine', 'prismarine', 'prismarina'], ['mud_brick', 'mud_bricks', 'ladrillos de barro'], ['nether_brick', 'nether_bricks', 'ladrillos del Nether'], ['end_stone_brick', 'end_stone_bricks', 'piedra del End'], ['tuff_brick', 'tuff_bricks', 'ladrillos de toba'],
];
export const COPPER_STAGES = ['', 'exposed_', 'weathered_', 'oxidized_'];
export const POT_PLANTS = [null, 'dandelion', 'poppy', 'cornflower', 'blue_orchid', 'allium', 'oxeye_daisy', 'azure_bluet', 'red_tulip', 'orange_tulip', 'white_tulip', 'pink_tulip', 'lily_of_the_valley', 'wither_rose', 'torchflower', 'oak_sapling', 'spruce_sapling', 'birch_sapling', 'jungle_sapling', 'acacia_sapling', 'dark_oak_sapling', 'cherry_sapling', 'brown_mushroom', 'red_mushroom', 'fern', 'dead_bush', 'crimson_fungus', 'warped_fungus', 'bamboo_shoot'];

export function addBlocks(block, T, B, BLOCKS) {
  const PK = { tool: 'pickaxe', needsTool: true };
  const wood = { hardness: 2, tool: 'axe', sound: 'wood' };
  const plant = { render: 'cross', hardness: 0, sound: 'grass' };
  const box = { render: 'box', opaque: false };

  // ---- woods
  block('bamboo_planks', 'Tablones de bambú', { ...wood, flammable: true });
  block('bamboo_block', 'Bloque de bambú', { ...wood, tex: T('bamboo_block_top', 'bamboo_block'), flammable: true });
  for (const w of Object.keys(WOODS)) {
    const nm = WOODS[w], fl = burns(w), tl = logOf(w);
    block(`stripped_${tl}`, `${w === 'bamboo' ? 'Bloque' : w === 'crimson' || w === 'warped' ? 'Tallo' : 'Tronco'} de ${nm} sin corteza`, { ...wood, tex: T(`stripped_${w}_top`, `stripped_${w}`), flammable: fl });
    if (w !== 'oak' && w !== 'spruce') block(`${w}_fence`, `Valla de ${nm}`, { ...wood, ...box, tex: `${w}_planks`, shape: 'fence', pass: 'opaque', flammable: fl });
    block(`${w}_fence_gate`, `Puerta de valla de ${nm}`, { ...wood, ...box, tex: `${w}_planks`, shape: 'gate', pass: 'opaque', orient: true, flammable: fl });
    if (w !== 'oak') block(`${w}_door`, `Puerta de ${nm}`, { ...wood, ...box, hardness: 3, tex: `${w}_door_bottom`, doorTex: [`${w}_door_top`, `${w}_door_bottom`], shape: 'door', orient: true });
    block(`${w}_trapdoor`, `Trampilla de ${nm}`, { ...wood, ...box, hardness: 3, tex: `${w}_trapdoor`, shape: 'trapdoor', orient: true });
    if (w !== 'oak') {
      block(`${w}_button`, `Botón de ${nm}`, { ...box, tex: `${w}_planks`, shape: 'button', solid: false, hardness: 0.5, sound: 'wood' });
      block(`${w}_pressure_plate`, `Placa de presión de ${nm}`, { ...box, tex: `${w}_planks`, shape: 'plate', solid: false, hardness: 0.5, tool: 'axe', sound: 'wood' });
    }
  }
  block('iron_trapdoor', 'Trampilla de hierro', { ...box, hardness: 5, ...PK, tex: 'iron_trapdoor', shape: 'trapdoor', orient: true });
  for (const [w, n] of [['jungle', 'jungla'], ['acacia', 'acacia']]) block(`${w}_sapling`, `Brote de ${n}`, { ...plant });

  // ---- stone families
  for (const [k, n] of [['granite', 'Granito pulido'], ['diorite', 'Diorita pulida'], ['andesite', 'Andesita pulida']]) block(`polished_${k}`, n, { hardness: 1.5, ...PK });
  block('tuff', 'Toba', { hardness: 1.5, ...PK });
  block('polished_tuff', 'Toba pulida', { hardness: 1.5, ...PK });
  block('tuff_bricks', 'Ladrillos de toba', { hardness: 1.5, ...PK });
  block('dripstone_block', 'Bloque de espeleotema', { hardness: 1.5, ...PK });
  // meta: bit0 = hanging, bits 1-2 = 0 tip, 1 middle, 2 base
  block('pointed_dripstone', 'Espeleotema puntiagudo', { ...plant, sound: 'stone', hardness: 1.5, tool: 'pickaxe', stiff: true, support: 'drip', crossTex: (m) => ['dripstone_tip', 'dripstone_mid', 'dripstone_base'][Math.min(2, (m >> 1) & 3)] + (m & 1 ? '_down' : ''), tex: 'dripstone_tip' });
  block('polished_deepslate', 'Pizarra profunda pulida', { hardness: 3.5, ...PK });
  block('deepslate_bricks', 'Ladrillos de pizarra profunda', { hardness: 3.5, ...PK });
  block('cracked_deepslate_bricks', 'Ladrillos de pizarra profunda agrietados', { hardness: 3.5, ...PK });
  block('deepslate_tiles', 'Baldosas de pizarra profunda', { hardness: 3.5, ...PK });
  block('chiseled_deepslate', 'Pizarra profunda cincelada', { hardness: 3.5, ...PK });
  block('reinforced_deepslate', 'Pizarra profunda reforzada', { hardness: 55, tex: T('reinforced_deepslate_top', 'reinforced_deepslate'), drops: null });
  block('deepslate_coal_ore', 'Mena de carbón de pizarra profunda', { hardness: 4.5, ...PK, drops: 'coal' });
  block('deepslate_copper_ore', 'Mena de cobre de pizarra profunda', { hardness: 4.5, ...PK, level: 1, drops: () => [['raw_copper', rnd(2, 5)]] });
  block('deepslate_emerald_ore', 'Mena de esmeralda de pizarra profunda', { hardness: 4.5, ...PK, level: 2, drops: 'emerald' });
  block('cracked_stone_bricks', 'Ladrillos de piedra agrietados', { hardness: 1.5, ...PK });
  block('chiseled_stone_bricks', 'Ladrillos de piedra cincelados', { hardness: 1.5, ...PK });
  for (const [p, n] of [['', 'arenisca'], ['red_', 'arenisca roja']]) {
    block(`cut_${p}sandstone`, `Bloque de ${n} cortada`, { hardness: 0.8, ...PK, tex: T(`${p}sandstone_top`, `cut_${p}sandstone`) });
    block(`chiseled_${p}sandstone`, `Bloque de ${n} cincelada`, { hardness: 0.8, ...PK, tex: T(`${p}sandstone_top`, `chiseled_${p}sandstone`) });
    block(`smooth_${p}sandstone`, `Bloque de ${n} lisa`, { hardness: 2, ...PK, tex: `${p}sandstone_top` });
  }
  block('smooth_quartz', 'Cuarzo liso', { hardness: 2, ...PK });
  block('quartz_bricks', 'Ladrillos de cuarzo', { hardness: 0.8, ...PK });
  block('quartz_pillar', 'Pilar de cuarzo', { hardness: 0.8, ...PK, tex: T('quartz_pillar_top', 'quartz_pillar') });
  block('chiseled_quartz_block', 'Cuarzo cincelado', { hardness: 0.8, ...PK });
  block('polished_blackstone', 'Piedra negra pulida', { hardness: 2, ...PK });
  block('chiseled_polished_blackstone', 'Piedra negra pulida cincelada', { hardness: 1.5, ...PK });
  block('polished_basalt', 'Basalto pulido', { hardness: 1.25, ...PK, tex: T('polished_basalt_top', 'polished_basalt') });
  block('cracked_nether_bricks', 'Ladrillos del Nether agrietados', { hardness: 2, ...PK });
  block('chiseled_nether_bricks', 'Ladrillos del Nether cincelados', { hardness: 2, ...PK });
  block('packed_mud', 'Barro compacto', { hardness: 1, sound: 'sand' });
  block('prismarine', 'Prismarina', { hardness: 1.5, ...PK });
  block('prismarine_bricks', 'Ladrillos de prismarina', { hardness: 1.5, ...PK });
  block('dark_prismarine', 'Prismarina oscura', { hardness: 1.5, ...PK });
  block('sea_lantern', 'Farol marino', { hardness: 0.3, light: 15, anim: 4, sound: 'glass', drops: () => [['prismarine_crystals', rnd(2, 3)]] });

  // ---- metals and minerals
  block('raw_iron_block', 'Bloque de hierro en bruto', { hardness: 5, ...PK, level: 1 });
  block('raw_copper_block', 'Bloque de cobre en bruto', { hardness: 5, ...PK, level: 1 });
  block('raw_gold_block', 'Bloque de oro en bruto', { hardness: 5, ...PK, level: 2 });
  block('netherite_block', 'Bloque de netherita', { hardness: 50, ...PK, level: 3 });
  const CN = ['', ' expuesto', ' erosionado', ' oxidado'];
  COPPER_STAGES.forEach((s, i) => { if (i) block(`${s}copper`, `Cobre${CN[i]}`, { hardness: 3, ...PK, level: 1 }); });
  COPPER_STAGES.forEach((s, i) => block(`${s}cut_copper`, `Cobre cortado${CN[i]}`, { hardness: 3, ...PK, level: 1 }));
  block('lightning_rod', 'Pararrayos', { ...box, tex: 'copper_block', shape: 'rod', hardness: 3, ...PK, level: 1 });
  block('budding_amethyst', 'Amatista germinante', { hardness: 1.5, tool: 'pickaxe', drops: null, sound: 'glass' });
  block('lodestone', 'Magnetita', { hardness: 3.5, ...PK, tex: T('lodestone_top', 'lodestone_side') });
  block('tinted_glass', 'Cristal tintado', { hardness: 0.3, pass: 'translucent', opaque: false, sound: 'glass' });
  for (const w of COLORS) block(`${w}_stained_glass`, `Cristal ${COLOR_M[w]}`, { hardness: 0.3, pass: 'translucent', opaque: false, drops: null, sound: 'glass' });
  for (const w of COLORS) block(`${w}_stained_glass_pane`, `Panel de cristal ${COLOR_M[w]}`, { ...box, tex: `${w}_stained_glass`, shape: 'pane', pass: 'translucent', hardness: 0.3, drops: null, sound: 'glass' });

  // ---- colours
  for (const w of COLORS) block(`${w}_carpet`, `Alfombra ${COLOR_F[w]}`, { ...box, tex: `${w}_wool`, box: [0, 0, 0, 16, 1, 16], pass: 'opaque', hardness: 0.1, flammable: true, support: 'floor', sound: 'wool' });
  for (const w of COLORS) block(`${w}_concrete_powder`, `Cemento ${COLOR_M[w]}`, { hardness: 0.5, tool: 'shovel', gravity: true, sound: 'sand' });
  for (const w of COLORS) if (!['white', 'orange', 'yellow', 'red', 'brown', 'light_gray'].includes(w)) block(`${w}_terracotta`, `Terracota ${COLOR_F[w]}`, { hardness: 1.25, ...PK });
  for (const w of COLORS) block(`${w}_glazed_terracotta`, `Azulejo ${COLOR_M[w]}`, { hardness: 1.4, ...PK, orient: true, topRot: true });

  // ---- nature
  block('moss_block', 'Bloque de musgo', { hardness: 0.1, tool: 'hoe', sound: 'grass' });
  block('moss_carpet', 'Alfombra de musgo', { ...box, tex: 'moss_block', box: [0, 0, 0, 16, 1, 16], pass: 'opaque', hardness: 0.1, support: 'floor', sound: 'grass' });
  block('azalea', 'Azalea', { ...plant, stiff: true });
  block('flowering_azalea', 'Azalea en flor', { ...plant, stiff: true });
  for (const [k, n] of [['azalea_leaves', 'Hojas de azalea'], ['flowering_azalea_leaves', 'Hojas de azalea en flor']]) block(k, n, { hardness: 0.2, tool: 'hoe', pass: 'cutout', opaque: false, flammable: true, leaves: true, sound: 'grass', drops: () => (Math.random() < 0.05 ? [['azalea', 1]] : []) });
  block('rooted_dirt', 'Tierra enraizada', { hardness: 0.5, tool: 'shovel', sound: 'grass' });
  block('coarse_dirt', 'Tierra estéril', { hardness: 0.5, tool: 'shovel', sound: 'grass' });
  block('hanging_roots', 'Raíces colgantes', { ...plant, support: 'ceiling', stiff: true });
  block('spore_blossom', 'Flor de esporas', { ...plant, support: 'ceiling', stiff: true });
  block('cave_vines', 'Enredaderas de cueva', { ...plant, support: 'hang', climbable: true, stiff: true, noItem: true, drops: null });
  block('cave_vines_lit', 'Enredaderas de cueva con bayas', { ...plant, support: 'hang', climbable: true, stiff: true, light: 14, noItem: true, drops: 'glow_berries' });
  block('glow_lichen', 'Liquen luminoso', { ...box, shape: 'vine', pass: 'cutout', solid: false, light: 7, hardness: 0.2, tool: 'shears', drops: null, support: 'side', replaceable: true, sound: 'grass' });
  block('vine', 'Enredadera', { ...box, shape: 'vine', pass: 'cutout', solid: false, tint: 'foliage_oak', hardness: 0.2, tool: 'shears', drops: null, climbable: true, support: 'side', replaceable: true, flammable: true, sound: 'grass' });
  block('big_dripleaf', 'Planta caliza', { ...box, tex: T('big_dripleaf', 'big_dripleaf_stem', 'big_dripleaf'), shape: 'dripleaf', hardness: 0.1, tool: 'axe', sound: 'grass' });
  block('lily_pad', 'Nenúfar', { ...box, box: [1, 0, 1, 15, 0.5, 15], pass: 'cutout', tint: 'lily', hardness: 0, support: 'water', sound: 'grass' });
  block('kelp', 'Alga', { ...plant, waterlog: true, support: 'kelp' });
  block('seagrass', 'Hierba marina', { ...plant, waterlog: true, support: 'floor', drops: null });
  block('sea_pickle', 'Pepino de mar', { ...box, tex: T('sea_pickle_top', 'sea_pickle'), box: [5, 0, 5, 11, 7, 11], pass: 'opaque', solid: false, waterlog: true, light: 9, hardness: 0, support: 'floor', sound: 'wool' });
  for (const [c, n] of [['tube', 'tubo'], ['brain', 'cerebro'], ['fire', 'fuego'], ['horn', 'cuerno']]) block(`${c}_coral`, `Coral de ${n}`, { ...plant, waterlog: true, support: 'floor', drops: null });
  block('bamboo', 'Bambú', { ...box, shape: 'bamboo', hardness: 1, tool: 'axe', support: 'bamboo', sound: 'wood' });
  block('bamboo_shoot', 'Brote de bambú', { ...plant, noItem: true, drops: 'bamboo' });
  for (const [k, n] of [['azure_bluet', 'Rubiácea'], ['red_tulip', 'Tulipán rojo'], ['orange_tulip', 'Tulipán naranja'], ['white_tulip', 'Tulipán blanco'], ['pink_tulip', 'Tulipán rosa'], ['lily_of_the_valley', 'Lirio de los valles'], ['wither_rose', 'Rosa del Wither'], ['torchflower', 'Flor antorcha']]) block(k, n, { ...plant });
  // two-block plants: meta 8 = upper half
  for (const [k, n, p] of [['sunflower', 'Girasol'], ['lilac', 'Lila'], ['rose_bush', 'Rosal'], ['peony', 'Peonía'], ['tall_grass', 'Hierba alta', { tint: 'grass', replaceable: true, drops: () => (Math.random() < 0.2 ? [['wheat_seeds', 1]] : []) }], ['large_fern', 'Helecho grande', { tint: 'grass', replaceable: true, drops: null }]]) block(k, n, { ...plant, tall: true, tex: `${k}_top`, crossTex: (m) => (m & 8 ? `${k}_top` : `${k}_bottom`), ...p });
  block('pink_petals', 'Pétalos rosas', { ...box, box: [0, 0, 0, 16, 0.6, 16], pass: 'cutout', solid: false, hardness: 0, support: 'floor', replaceable: true, sound: 'grass' });
  for (let i = 0; i < 4; i++) block(`beetroots_${i}`, 'Remolachas', { ...plant, noItem: true, drops: () => (i === 3 ? [['beetroot', 1], ['beetroot_seeds', rnd(1, 3)]] : [['beetroot_seeds', 1]]) });
  for (const [k, s] of [['pumpkin_stem', 'pumpkin_seeds'], ['melon_stem', 'melon_seeds']]) block(k, 'Tallo', { ...plant, noItem: true, crossTex: (m) => (m >= 7 ? 'stem_7' : m >= 4 ? 'stem_4' : 'stem_0'), tex: 'stem_7', drops: () => [[s, rnd(1, 2)]] });
  block('cocoa', 'Cacao', { ...box, tex: 'cocoa', shape: 'cocoa', hardness: 0.2, tool: 'axe', noItem: true, drops: () => [['cocoa_beans', 2]], sound: 'wood' });
  block('weeping_vines', 'Enredaderas lloronas', { ...plant, support: 'hang', climbable: true });
  block('twisting_vines', 'Enredaderas retorcidas', { ...plant, support: 'stack', climbable: true });
  block('nether_sprouts', 'Brotes del Nether', { ...plant, replaceable: true, drops: null });
  block('wet_sponge', 'Esponja mojada', { hardness: 0.6, tool: 'hoe', sound: 'grass' });
  block('honey_block', 'Bloque de miel', { hardness: 0, pass: 'translucent', opaque: false, slow: 0.4, sound: 'wool' });
  block('slime_block', 'Bloque de slime', { hardness: 0, pass: 'translucent', opaque: false, sound: 'wool' });
  block('honeycomb_block', 'Bloque de panal', { hardness: 0.6, sound: 'wood' });
  block('dried_kelp_block', 'Bloque de algas secas', { hardness: 0.5, tool: 'hoe', tex: T('dried_kelp_top', 'dried_kelp_side'), sound: 'grass' });
  block('ochre_froglight', 'Ranaluz ocre', { hardness: 0.3, light: 15, anim: 4, sound: 'wool' });
  block('verdant_froglight', 'Ranaluz verde', { hardness: 0.3, light: 15, anim: 4, sound: 'wool' });
  block('pearlescent_froglight', 'Ranaluz perlada', { hardness: 0.3, light: 15, anim: 4, sound: 'wool' });

  // ---- deep dark
  block('sculk_vein', 'Vena de sculk', { ...box, shape: 'vine', pass: 'cutout', solid: false, hardness: 0.2, tool: 'hoe', drops: null, support: 'side', replaceable: true, sound: 'wool' });
  block('sculk_sensor', 'Sensor de sculk', { ...box, tex: T('sculk_sensor_top', 'sculk_sensor_side'), box: [0, 0, 0, 16, 8, 16], pass: 'opaque', hardness: 1.5, tool: 'hoe', light: 1, sound: 'wool' });
  block('sculk_catalyst', 'Catalizador de sculk', { tex: T('sculk_catalyst_top', 'sculk_catalyst_side'), hardness: 3, tool: 'hoe', light: 6, sound: 'wool' });
  block('sculk_shrieker', 'Chillador de sculk', { ...box, tex: T('sculk_shrieker_top', 'sculk_sensor_side'), box: [0, 0, 0, 16, 8, 16], pass: 'opaque', hardness: 3, tool: 'hoe', sound: 'wool' });

  // ---- decoration and utility
  block('soul_lantern', 'Farol de almas', { ...box, tex: T('lantern_top', 'soul_lantern'), box: [5, 0, 5, 11, 9, 11], hardness: 3.5, tool: 'pickaxe', light: 10 });
  block('chain', 'Cadena', { ...box, tex: 'chain', shape: 'rod', solid: true, hardness: 5, ...PK });
  block('candle', 'Vela', { ...box, tex: 'candle', shape: 'candle', solid: false, hardness: 0.1, support: 'floor', sound: 'wool' });
  block('lit_candle', 'Vela encendida', { ...box, tex: 'candle_lit', shape: 'candle', solid: false, hardness: 0.1, light: 12, noItem: true, drops: 'candle', support: 'floor', sound: 'wool' });
  block('campfire', 'Hoguera', { ...box, tex: T('campfire_top', 'campfire_side', 'oak_log'), box: [0, 0, 0, 16, 7, 16], pass: 'opaque', hardness: 2, tool: 'axe', light: 15, drops: () => [['charcoal', 2]], sound: 'wood' });
  block('soul_campfire', 'Hoguera de almas', { ...box, tex: T('soul_campfire_top', 'campfire_side', 'oak_log'), box: [0, 0, 0, 16, 7, 16], pass: 'opaque', hardness: 2, tool: 'axe', light: 10, drops: () => [['soul_soil', 1]], sound: 'wood' });
  block('bell', 'Campana', { ...box, tex: 'gold_block', shape: 'bell', hardness: 5, ...PK, orient: true });
  block('cake', 'Tarta', { ...box, tex: T('cake_top', 'cake_side', 'cake_bottom'), shape: 'cake', stack: 1, hardness: 0.5, drops: null, support: 'floor', sound: 'wool' });
  block('jukebox', 'Tocadiscos', { tex: T('jukebox_top', 'jukebox_side'), ...wood, flammable: true });
  block('ender_chest', 'Cofre de ender', { ...box, tex: T('ender_chest_top', 'ender_chest_side', 'ender_chest_top', 'ender_chest_front'), box: [1, 0, 1, 15, 14, 15], hardness: 22.5, ...PK, orient: true, light: 7, drops: () => [['obsidian', 8]] });
  block('shulker_box', 'Caja de shulker', { tex: T('shulker_box_top', 'shulker_box_side'), stack: 1, hardness: 2, tool: 'pickaxe' });
  block('beacon', 'Faro', { hardness: 3, pass: 'cutout', opaque: false, light: 15, sound: 'glass' });
  block('flower_pot', 'Maceta', { ...box, tex: 'flower_pot', shape: 'pot', hardness: 0 });
  block('scaffolding', 'Andamio', { ...box, tex: T('scaffolding_top', 'scaffolding_side'), box: [0, 0, 0, 16, 16, 16], pass: 'cutout', solid: false, climbable: true, hardness: 0, sound: 'wood' });
  block('painting', 'Cuadro', { ...box, tex: 'painting_0', shape: 'painting', solid: false, hardness: 0, orient: true, sound: 'wood' });
  for (const [k, n] of [['skeleton_skull', 'Calavera de esqueleto'], ['zombie_head', 'Cabeza de zombi'], ['creeper_head', 'Cabeza de creeper']]) block(k, n, { ...box, tex: T(`${k}_side`, `${k}_side`, `${k}_side`, k), box: [4, 0, 4, 12, 8, 12], orient: true, hardness: 1 });

  // ---- slabs, stairs and walls
  for (const [k, baseName, n, snd] of SLAB_MATS_2) {
    const bb = BLOCKS[B[baseName]];
    const common = { tex: bb.tex, hardness: bb.hardness, tool: bb.tool, needsTool: bb.needsTool, level: bb.level, sound: snd, ...box, pass: 'opaque', flammable: bb.flammable };
    block(`${k}_slab`, `Losa de ${n}`, { ...common, shape: 'slab', base: baseName });
    block(`${k}_stairs`, `Escaleras de ${n}`, { ...common, shape: 'stairs', orient: true });
  }
  for (const [k, baseName, n] of WALL_MATS) {
    const bb = BLOCKS[B[baseName]];
    block(`${k}_wall`, `Muro de ${n}`, { ...box, tex: bb.tex, hardness: bb.hardness, tool: bb.tool, needsTool: bb.needsTool, shape: 'wall', pass: 'opaque' });
  }
}

export const DISCS = [['13', 'Trece'], ['cat', 'Gato'], ['far', 'Lejos'], ['mall', 'Paseo'], ['otherside', 'Otro lado'], ['pigstep', 'Paso de cerdo']];

export function addItems(item) {
  for (const c of COLORS) item(`${c}_dye`, `Tinte ${COLOR_M[c]}`, { dye: c });
  item('beetroot_seeds', 'Semillas de remolacha'); item('pumpkin_seeds', 'Semillas de calabaza'); item('melon_seeds', 'Semillas de sandía');
  item('cocoa_beans', 'Granos de cacao');
  item('beetroot_soup', 'Sopa de remolacha', { food: [6, 7.2], stack: 1 });
  item('rabbit_stew', 'Estofado de conejo', { food: [10, 12], stack: 1 });
  item('glow_berries', 'Bayas luminosas', { food: [2, 0.4] });
  item('poisonous_potato', 'Patata venenosa', { food: [2, 1.2] });
  item('prismarine_crystals', 'Cristales de prismarina');
  item('echo_shard', 'Fragmento de eco'); item('disc_fragment', 'Fragmento de disco');
  item('nautilus_shell', 'Caparazón de nautilo'); item('heart_of_the_sea', 'Corazón del mar');
  item('glow_ink_sac', 'Saco de tinta luminosa');
  item('fire_charge', 'Carga ígnea');
  item('spyglass', 'Catalejo', { stack: 1 });
  item('shield', 'Escudo', { kind: 'tool', stack: 1, toolType: 'shield', durability: 336 });
  item('crossbow', 'Ballesta', { kind: 'tool', stack: 1, toolType: 'crossbow', durability: 465, damage: 1 });
  item('trident', 'Tridente', { kind: 'tool', stack: 1, toolType: 'trident', durability: 250, damage: 9 });
  item('mace', 'Maza', { kind: 'tool', stack: 1, toolType: 'sword', durability: 500, damage: 6, level: 0, speed: 1 });
  item('heavy_core', 'Núcleo pesado');
  item('breeze_rod', 'Vara de brisa');
  item('wind_charge', 'Carga de viento');
  item('recovery_compass', 'Brújula de recuperación', { stack: 1 });
  item('end_crystal', 'Cristal del End');
  item('turtle_helmet', 'Caparazón de tortuga', { kind: 'armor', stack: 1, slot: 0, armor: 2, durability: 275 });
  for (const [w, n] of [['dark_oak', 'roble oscuro'], ['cherry', 'cerezo'], ['mangrove', 'mangle'], ['bamboo', 'bambú']]) item(`${w}_boat`, w === 'bamboo' ? 'Balsa de bambú' : `Barca de ${n}`, { stack: 1, boat: w });
  for (const [k, n] of DISCS) item(`music_disc_${k}`, `Disco: ${n}`, { stack: 1, disc: k });
}

export function addRecipes(shaped, shapeless, TAGS) {
  TAGS.planks.push('bamboo_planks');
  TAGS.log.push('crimson_stem', 'warped_stem', 'bamboo_block', ...Object.keys(WOODS).map((w) => `stripped_${logOf(w)}`));
  TAGS.stone_mat.push('cobbled_deepslate');
  TAGS.sand = ['sand', 'red_sand'];
  for (const w of Object.keys(WOODS)) {
    const p = `${w}_planks`, n = w === 'bamboo' ? 2 : 4;
    if (w === 'bamboo') shapeless(p, n, ['bamboo_block']);
    shapeless(p, n, [`stripped_${logOf(w)}`]);
    if (w !== 'oak' && w !== 'spruce') shaped(`${w}_fence`, 3, ['#s#', '#s#'], { '#': p, s: 'stick' });
    shaped(`${w}_fence_gate`, 1, ['s#s', 's#s'], { '#': p, s: 'stick' });
    if (w !== 'oak') {
      shaped(`${w}_door`, 3, ['##', '##', '##'], { '#': p });
      shaped(`${w}_button`, 1, ['#'], { '#': p });
      shaped(`${w}_pressure_plate`, 1, ['##'], { '#': p });
    }
    shaped(`${w}_trapdoor`, 2, ['###', '###'], { '#': p });
  }
  shaped('iron_trapdoor', 1, ['##', '##'], { '#': 'iron_ingot' });
  shaped('bamboo_block', 1, ['###', '###', '###'], { '#': 'bamboo' });
  shaped('stick', 1, ['#', '#'], { '#': 'bamboo' });
  for (const k of ['granite', 'diorite', 'andesite', 'tuff', 'basalt', 'blackstone']) shaped(`polished_${k}`, 4, ['##', '##'], { '#': k });
  shapeless('granite', 1, ['diorite', 'quartz']); shapeless('andesite', 2, ['diorite', 'cobblestone']); shaped('diorite', 2, ['cq', 'qc'], { c: 'cobblestone', q: 'quartz' });
  shaped('tuff_bricks', 4, ['##', '##'], { '#': 'polished_tuff' });
  shaped('polished_deepslate', 4, ['##', '##'], { '#': 'cobbled_deepslate' });
  shaped('deepslate_bricks', 4, ['##', '##'], { '#': 'polished_deepslate' });
  shaped('deepslate_tiles', 4, ['##', '##'], { '#': 'deepslate_bricks' });
  shaped('chiseled_deepslate', 1, ['#', '#'], { '#': 'cobbled_deepslate_slab' });
  shaped('dripstone_block', 1, ['##', '##'], { '#': 'pointed_dripstone' });
  shaped('chiseled_stone_bricks', 1, ['#', '#'], { '#': 'stone_brick_slab' });
  shapeless('mossy_stone_bricks', 1, ['stone_bricks', 'vine']); shapeless('mossy_stone_bricks', 1, ['stone_bricks', 'moss_block']); shapeless('mossy_cobblestone', 1, ['cobblestone', 'moss_block']); shapeless('mossy_cobblestone', 1, ['cobblestone', 'vine']);
  for (const p of ['', 'red_']) { shaped(`cut_${p}sandstone`, 4, ['##', '##'], { '#': `${p}sandstone` }); shaped(`chiseled_${p}sandstone`, 1, ['#', '#'], { '#': `${p}sandstone_slab` }); }
  shaped('quartz_bricks', 4, ['##', '##'], { '#': 'quartz_block' });
  shaped('quartz_pillar', 2, ['#', '#'], { '#': 'quartz_block' });
  shaped('chiseled_quartz_block', 1, ['#', '#'], { '#': 'quartz_slab' });
  shaped('polished_blackstone_bricks', 4, ['##', '##'], { '#': 'polished_blackstone' });
  shaped('chiseled_polished_blackstone', 1, ['#', '#'], { '#': 'polished_blackstone_slab' });
  shaped('chiseled_nether_bricks', 1, ['#', '#'], { '#': 'nether_brick_slab' });
  shaped('red_nether_bricks', 1, ['nw', 'wn'], { n: 'nether_brick', w: 'nether_wart' });
  shaped('nether_wart_block', 1, ['###', '###', '###'], { '#': 'nether_wart' });
  shapeless('packed_mud', 1, ['mud', 'wheat']); shaped('mud_bricks', 4, ['##', '##'], { '#': 'packed_mud' });
  shaped('prismarine', 1, ['##', '##'], { '#': 'prismarine_shard' });
  shaped('prismarine_bricks', 1, ['###', '###', '###'], { '#': 'prismarine_shard' });
  shaped('dark_prismarine', 1, ['###', '#b#', '###'], { '#': 'prismarine_shard', b: 'black_dye' });
  shaped('sea_lantern', 1, ['sps', 'ppp', 'sps'], { s: 'prismarine_shard', p: 'prismarine_crystals' });
  for (const [b, i] of [['raw_iron_block', 'raw_iron'], ['raw_copper_block', 'raw_copper'], ['raw_gold_block', 'raw_gold'], ['netherite_block', 'netherite_ingot'], ['dried_kelp_block', 'dried_kelp'], ['slime_block', 'slime_ball']]) { shaped(b, 1, ['###', '###', '###'], { '#': i }); shapeless(i, 9, [b]); }
  for (const s of COPPER_STAGES) shaped(`${s}cut_copper`, 4, ['##', '##'], { '#': s ? `${s}copper` : 'copper_block' });
  shaped('lightning_rod', 1, ['#', '#', '#'], { '#': 'copper_ingot' });
  shaped('lodestone', 1, ['###', '#n#', '###'], { '#': 'chiseled_stone_bricks', n: 'netherite_ingot' });
  shaped('tinted_glass', 2, [' a ', 'aga', ' a '], { a: 'amethyst_shard', g: 'glass' });
  for (const c of COLORS) {
    const d = `${c}_dye`;
    shaped(`${c}_stained_glass`, 8, ['ggg', 'gdg', 'ggg'], { g: 'glass', d });
    shaped(`${c}_stained_glass_pane`, 16, ['###', '###'], { '#': `${c}_stained_glass` });
    shaped(`${c}_carpet`, 3, ['##'], { '#': `${c}_wool` });
    shaped(`${c}_terracotta`, 8, ['ttt', 'tdt', 'ttt'], { t: 'terracotta', d });
    shapeless(`${c}_concrete_powder`, 8, [d, '#sand', '#sand', '#sand', '#sand', 'gravel', 'gravel', 'gravel', 'gravel']);
    if (c !== 'white') shapeless(`${c}_wool`, 1, ['white_wool', d]);
  }
  for (const [c, src] of [['red', 'poppy'], ['red', 'red_tulip'], ['red', 'beetroot'], ['yellow', 'dandelion'], ['blue', 'cornflower'], ['blue', 'lapis_lazuli'], ['light_blue', 'blue_orchid'], ['magenta', 'allium'], ['light_gray', 'oxeye_daisy'], ['light_gray', 'azure_bluet'], ['light_gray', 'white_tulip'], ['pink', 'pink_tulip'], ['pink', 'pink_petals'], ['orange', 'orange_tulip'], ['orange', 'torchflower'], ['white', 'bone_meal'], ['white', 'lily_of_the_valley'], ['black', 'ink_sac'], ['black', 'wither_rose'], ['brown', 'cocoa_beans']]) shapeless(`${c}_dye`, 1, [src]);
  for (const [c, src] of [['yellow', 'sunflower'], ['magenta', 'lilac'], ['red', 'rose_bush'], ['pink', 'peony']]) shapeless(`${c}_dye`, 2, [src]);
  for (const [c, a, b] of [['orange', 'red', 'yellow'], ['pink', 'red', 'white'], ['gray', 'black', 'white'], ['light_gray', 'gray', 'white'], ['light_blue', 'blue', 'white'], ['lime', 'green', 'white'], ['cyan', 'blue', 'green'], ['purple', 'blue', 'red'], ['magenta', 'purple', 'pink']]) shapeless(`${c}_dye`, 2, [`${a}_dye`, `${b}_dye`]);
  shaped('moss_carpet', 3, ['##'], { '#': 'moss_block' });
  shaped('coarse_dirt', 4, ['dg', 'gd'], { d: 'dirt', g: 'gravel' });
  shapeless('beetroot_seeds', 1, ['beetroot', 'beetroot']); shapeless('pumpkin_seeds', 4, ['pumpkin']); shapeless('melon_seeds', 1, ['melon_slice']);
  shapeless('beetroot_soup', 1, ['bowl', 'beetroot', 'beetroot', 'beetroot', 'beetroot', 'beetroot', 'beetroot']);
  shapeless('rabbit_stew', 1, ['bowl', 'cooked_rabbit', 'carrot', 'baked_potato', 'brown_mushroom']);
  shaped('cookie', 8, ['wcw'], { w: 'wheat', c: 'cocoa_beans' });
  shaped('honey_block', 1, ['##', '##'], { '#': 'honey_bottle' }); shaped('honeycomb_block', 1, ['##', '##'], { '#': 'honeycomb' });
  shaped('soul_lantern', 1, ['nnn', 'ntn', 'nnn'], { n: 'iron_nugget', t: 'soul_torch' });
  shaped('chain', 1, ['n', 'i', 'n'], { n: 'iron_nugget', i: 'iron_ingot' });
  shaped('candle', 1, ['s', 'h'], { s: 'string', h: 'honeycomb' });
  shaped('campfire', 1, [' s ', 'scs', 'lll'], { s: 'stick', c: '#coals', l: '#log' });
  shaped('soul_campfire', 1, [' s ', 'scs', 'lll'], { s: 'stick', c: 'soul_sand', l: '#log' });
  shaped('bell', 1, ['sss', 'sgs', 'g g'], { s: 'stick', g: 'gold_ingot' });
  shaped('cake', 1, ['mmm', 'ses', 'www'], { m: 'milk_bucket', s: 'sugar', e: 'egg', w: 'wheat' });
  shaped('jukebox', 1, ['###', '#d#', '###'], { '#': '#planks', d: 'diamond' });
  shaped('ender_chest', 1, ['###', '#e#', '###'], { '#': 'obsidian', e: 'ender_eye' });
  shaped('shulker_box', 1, ['s', 'c', 's'], { s: 'shulker_shell', c: 'chest' });
  shaped('beacon', 1, ['ggg', 'gsg', 'ooo'], { g: 'glass', s: 'nether_star', o: 'obsidian' });
  shaped('flower_pot', 1, ['b b', ' b '], { b: 'brick' });
  shaped('scaffolding', 6, ['bsb', 'b b', 'b b'], { b: 'bamboo', s: 'string' });
  shaped('painting', 1, ['sss', 'sws', 'sss'], { s: 'stick', w: '#wool' });
  for (const [k, baseName] of SLAB_MATS_2) { shaped(`${k}_slab`, 6, ['###'], { '#': baseName }); shaped(`${k}_stairs`, 4, ['#  ', '## ', '###'], { '#': baseName }); }
  for (const [k, baseName] of WALL_MATS) shaped(`${k}_wall`, 6, ['###', '###'], { '#': baseName });
  shapeless('fire_charge', 3, ['gunpowder', 'blaze_powder', '#coals']);
  shaped('spyglass', 1, ['a', 'c', 'c'], { a: 'amethyst_shard', c: 'copper_ingot' });
  shaped('shield', 1, ['#i#', '###', ' # '], { '#': '#planks', i: 'iron_ingot' });
  shaped('crossbow', 1, ['sis', 'tst', ' s '], { s: 'stick', i: 'iron_ingot', t: 'string' });
  shaped('mace', 1, ['h', 'b'], { h: 'heavy_core', b: 'breeze_rod' }); shapeless('wind_charge', 4, ['breeze_rod']);
  shaped('recovery_compass', 1, ['eee', 'ece', 'eee'], { e: 'echo_shard', c: 'compass' });
  shaped('end_crystal', 1, ['ggg', 'geg', 'gtg'], { g: 'glass', e: 'ender_eye', t: 'ghast_tear' });
  shaped('turtle_helmet', 1, ['###', '# #'], { '#': 'turtle_scute' });
  for (const w of ['dark_oak', 'cherry', 'mangrove', 'bamboo']) shaped(`${w}_boat`, 1, ['p p', 'ppp'], { p: `${w}_planks` });
  shapeless('book', 1, ['paper', 'paper', 'paper', 'rabbit_hide']);
}

export const SMELTING_2 = {
  ...Object.fromEntries([...Object.keys(WOODS).filter((w) => w !== 'bamboo' && burns(w)).flatMap((w) => [[`stripped_${w}_log`, 'charcoal'], [`${w}_log`, 'charcoal']])]),
  ...Object.fromEntries(COLORS.map((c) => [`${c}_terracotta`, `${c}_glazed_terracotta`])),
  deepslate_coal_ore: 'coal', deepslate_copper_ore: 'copper_ingot', deepslate_emerald_ore: 'emerald', deepslate_redstone_ore: 'redstone', deepslate_lapis_ore: 'lapis_lazuli', redstone_ore: 'redstone', nether_gold_ore: 'gold_ingot',
  stone_bricks: 'cracked_stone_bricks', deepslate_bricks: 'cracked_deepslate_bricks', nether_bricks: 'cracked_nether_bricks',
  sandstone: 'smooth_sandstone', red_sandstone: 'smooth_red_sandstone', quartz_block: 'smooth_quartz', basalt: 'smooth_basalt', cactus: 'green_dye', sea_pickle: 'lime_dye', wet_sponge: 'sponge',
};
