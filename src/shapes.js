// Multi-box block shapes (slabs, stairs, fences, panes, wall torches, doors, beds).
// Boxes are in block-local units [x0,y0,z0,x1,y1,z1] with 0..1 range (fences collide up to 1.5).
// `get(dx, dy, dz)` returns the block id of a neighbour.
import { BLOCKS } from './registry.js';
import { POT_PLANTS } from './content.js';

export function rotateBox(b, r) {
  let [x0, y0, z0, x1, y1, z1] = b;
  for (let i = 0; i < r; i++) {
    const nx0 = z0, nx1 = z1, nz0 = 1 - x1, nz1 = 1 - x0;
    x0 = nx0; x1 = nx1; z0 = nz0; z1 = nz1;
  }
  return [Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1)];
}
const px = (a) => a.map((v) => v / 16);
const DIRS = [[0, 0, 1], [-1, 0, 0], [0, 0, -1], [1, 0, 0]]; // meta facing order: S, W, N, E

function connects(id, self) {
  if (!id) return false;
  const b = BLOCKS[id];
  if (b.shape === self.shape && (self.shape !== 'fence' || b.name.includes('nether') === self.name.includes('nether'))) return true;
  if ((self.shape === 'fence' || self.shape === 'wall') && b.shape === 'gate') return true;
  if (self.shape === 'wall' && b.shape === 'pane') return true;
  return b.opaque && b.render === 'cube';
}

// Render/selection boxes
const tex = (bx, t) => { bx.tex = t; return bx; };
export function shapeBoxes(b, meta, get, render = false) {
  switch (b.shape) {
    case 'slab': return [meta & 1 ? px([0, 8, 0, 16, 16, 16]) : px([0, 0, 0, 16, 8, 16])];
    case 'stairs': {
      const up = meta & 4;
      const base = up ? px([0, 8, 0, 16, 16, 16]) : px([0, 0, 0, 16, 8, 16]);
      const step = up ? px([0, 0, 0, 16, 8, 8]) : px([0, 8, 0, 16, 16, 8]);
      return [base, rotateBox(step, meta & 3)];
    }
    case 'fence': {
      const out = [px([6, 0, 6, 10, 16, 10])];
      const arms = [[7, 6, 10, 9, 9, 16], [0, 6, 7, 6, 9, 9], [7, 6, 0, 9, 9, 6], [10, 6, 7, 16, 9, 9]];
      const arms2 = [[7, 12, 10, 9, 15, 16], [0, 12, 7, 6, 15, 9], [7, 12, 0, 9, 15, 6], [10, 12, 7, 16, 15, 9]];
      for (let d = 0; d < 4; d++) {
        const [dx, , dz] = DIRS[d];
        if (connects(get(dx, 0, dz), b)) { out.push(px(arms[d]), px(arms2[d])); }
      }
      return out;
    }
    case 'wall': {
      const con = DIRS.map(([dx, , dz]) => connects(get(dx, 0, dz), b));
      const straight = (con[0] && con[2] && !con[1] && !con[3]) || (con[1] && con[3] && !con[0] && !con[2]);
      const above = get(0, 1, 0), tall = above && (BLOCKS[above].opaque || BLOCKS[above].shape === 'wall');
      const h = tall ? 16 : 14, out = [];
      if (!straight || tall) out.push(px([4, 0, 4, 12, 16, 12]));
      const arms = straight && !tall ? [[5, 0, 8, 11, h, 16], [0, 0, 5, 8, h, 11], [5, 0, 0, 11, h, 8], [8, 0, 5, 16, h, 11]] : [[5, 0, 12, 11, h, 16], [0, 0, 5, 4, h, 11], [5, 0, 0, 11, h, 4], [12, 0, 5, 16, h, 11]];
      for (let d = 0; d < 4; d++) if (con[d]) out.push(px(arms[d]));
      return out;
    }
    case 'gate': {
      const parts = meta & 4
        ? [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [0, 6, 9, 2, 9, 15], [0, 12, 9, 2, 15, 15], [0, 6, 13, 2, 15, 15], [14, 6, 9, 16, 9, 15], [14, 12, 9, 16, 15, 15], [14, 6, 13, 16, 15, 15]]
        : [[0, 5, 7, 2, 16, 9], [14, 5, 7, 16, 16, 9], [2, 6, 7, 14, 9, 9], [2, 12, 7, 14, 15, 9], [6, 9, 7, 10, 12, 9]];
      return parts.map((p) => rotateBox(px(p), meta & 3));
    }
    case 'trapdoor': return [meta & 4 ? rotateBox(px([0, 0, 0, 16, 16, 3]), meta & 3) : px(meta & 8 ? [0, 13, 0, 16, 16, 16] : [0, 0, 0, 16, 3, 16])];
    case 'vine': {
      // meta bits 0-3: attached to DIRS[i]; 4: ceiling; 5: floor
      const s = [[0, 0, 15.2, 16, 16, 15.6], [0.4, 0, 0, 0.8, 16, 16], [0, 0, 0.4, 16, 16, 0.8], [15.2, 0, 0, 15.6, 16, 16], [0, 15.2, 0, 16, 15.6, 16], [0, 0.4, 0, 16, 0.8, 16]];
      const out = [];
      for (let i = 0; i < 6; i++) if (meta & (1 << i)) out.push(px(s[i]));
      return out.length ? out : [px(s[5])];
    }
    case 'painting': return [tex(rotateBox(px([0, 0, 0, 16, 16, 1]), meta & 3), `painting_${(meta >> 2) & 3}`)];
    case 'dripleaf': return meta & 1 ? [tex(px([7, 0, 7, 9, 16, 9]), 'big_dripleaf_stem')] : [px([0, 13, 0, 16, 15, 16]), tex(px([7, 0, 7, 9, 13, 9]), 'big_dripleaf_stem')];
    case 'bamboo': {
      const out = [tex(px([6.5, 0, 6.5, 9.5, 16, 9.5]), 'bamboo_stalk')];
      if (render && meta) out.push(tex(px([0, 0, 7.9, 16, 16, 8.1]), 'bamboo_leaves'), tex(px([7.9, 0, 0, 8.1, 16, 16]), 'bamboo_leaves'));
      return out;
    }
    case 'cocoa': { const s = 2 + ((meta >> 2) & 3); return [rotateBox(px([8 - s, 12 - s * 2, 1, 8 + s, 12, 1 + s * 2]), meta & 3)]; }
    case 'rod': return [px(b.name === 'chain' ? (meta === 1 ? [0, 6.5, 6.5, 16, 9.5, 9.5] : meta === 2 ? [6.5, 6.5, 0, 9.5, 9.5, 16] : [6.5, 0, 6.5, 9.5, 16, 9.5]) : [7, 0, 7, 9, 12, 9]), ...(b.name === 'chain' ? [] : [px([6, 12, 6, 10, 16, 10])])];
    case 'candle': return [[[7, 0, 7, 9, 6, 9]], [[5, 0, 6, 7, 6, 8], [9, 0, 8, 11, 5, 10]], [[5, 0, 5, 7, 6, 7], [9, 0, 6, 11, 5, 8], [6, 0, 9, 8, 3, 11]], [[5, 0, 5, 7, 6, 7], [9, 0, 5, 11, 5, 7], [5, 0, 9, 7, 4, 11], [9, 0, 9, 11, 3, 11]]][meta & 3].map(px);
    case 'bell': return [tex(px([0, 14, 7, 16, 16, 9]), 'oak_planks'), px([5, 5, 5, 11, 12, 11]), px([4, 4, 4, 12, 6, 12]), px([7, 12, 7, 9, 14, 9])].map((bx) => { const r = rotateBox(bx, meta & 3); if (bx.tex) r.tex = bx.tex; return r; });
    case 'cake': return [px([1 + (meta & 7) * 2, 0, 1, 15, 8, 15])];
    case 'pot': {
      const out = [px([5, 0, 5, 11, 6, 11])];
      const pl = render && POT_PLANTS[meta];
      if (pl) out.push(tex(px([1, 4, 7.9, 15, 18, 8.1]), pl), tex(px([7.9, 4, 1, 8.1, 18, 15]), pl));
      return out;
    }
    case 'pane': {
      const out = [px([7, 0, 7, 9, 16, 9])];
      const arms = [[7, 0, 9, 9, 16, 16], [0, 0, 7, 7, 16, 9], [7, 0, 0, 9, 16, 7], [9, 0, 7, 16, 16, 9]];
      for (let d = 0; d < 4; d++) {
        const [dx, , dz] = DIRS[d];
        if (connects(get(dx, 0, dz), b)) out.push(px(arms[d]));
      }
      return out;
    }
    case 'torch': {
      // meta 0: floor; 1..4: on a wall, leaning away from it (attached side = DIRS[meta-1])
      if (!meta) return [px([7, 0, 7, 9, 10, 9])];
      return [rotateBox(px([7, 3, 0, 9, 13, 2]), [2, 1, 0, 3][meta - 1])];
    }
    case 'door': return [rotateBox(px([0, 0, 13, 16, 16, 16]), meta & 3)];
    case 'bed': return [px([0, 0, 0, 16, 9, 16])];
    case 'wire': return [px([0, 0, 0, 16, 1, 16])];
    case 'rail': return [px([0, 0, 0, 16, 1, 16])];
    case 'plate': return [px(meta & 8 ? [1, 0, 1, 15, 0.5, 15] : [1, 0, 1, 15, 1, 15])];
    case 'lever': case 'button': {
      const a = meta & 7;
      const lever = b.shape === 'lever';
      const pressed = meta & 8;
      if (a === 0) return [px(lever ? [5, 0, 4, 11, 3, 12] : [5, 0, 6, 11, pressed ? 1 : 2, 10])];
      if (a === 5) return [px(lever ? [5, 13, 4, 11, 16, 12] : [5, pressed ? 15 : 14, 6, 11, 16, 10])];
      const base = lever ? [5, 4, 0, 11, 12, 3] : [5, 6, 0, 11, 10, pressed ? 1 : 2];
      return [rotateBox(px(base), [2, 1, 0, 3][a - 1])];
    }
    case 'hopper': return [px([0, 10, 0, 16, 16, 16]), px([4, 4, 4, 12, 10, 12]), px([6, 0, 6, 10, 4, 10])];
    case 'piston': return meta & 8 ? [face6(px([0, 0, 0, 16, 16, 12]), meta & 7)] : [[0, 0, 0, 1, 1, 1]];
    case 'piston_head': return [face6(px([0, 0, 12, 16, 16, 16]), meta & 7), face6(px([6, 6, -4, 10, 10, 12]), meta & 7)];
    default: return b.box ? [px(b.box)] : [[0, 0, 0, 1, 1, 1]];
  }
}

// Collision boxes (fences are 1.5 tall, torches/panes thin, etc.)
export function collisionBoxes(b, meta, get) {
  if (b.shape === 'gate') return meta & 4 ? [] : [rotateBox(px([0, 0, 6, 16, 24, 10]), meta & 3)];
  if (b.shape === 'fence' || b.shape === 'wall') {
    const boxes = shapeBoxes(b, meta, get);
    let x0 = 0.375, z0 = 0.375, x1 = 0.625, z1 = 0.625;
    for (const bx of boxes) { x0 = Math.min(x0, bx[0]); z0 = Math.min(z0, bx[2]); x1 = Math.max(x1, bx[3]); z1 = Math.max(z1, bx[5]); }
    return [[x0, 0, z0, x1, 1.5, z1]];
  }
  if (b.shape === 'torch' || !b.solid) return [];
  return shapeBoxes(b, meta, get);
}

// boxes are authored facing +z (south); rotate to facing6 meta (0 down,1 up,2 north,3 south,4 west,5 east)
export function face6(bx, f) {
  const [x0, y0, z0, x1, y1, z1] = bx;
  let r;
  switch (f) {
    case 3: r = [x0, y0, z0, x1, y1, z1]; break;
    case 2: r = [x0, y0, 1 - z1, x1, y1, 1 - z0]; break;
    case 5: r = [z0, y0, x0, z1, y1, x1]; break;
    case 4: r = [1 - z1, y0, x0, 1 - z0, y1, x1]; break;
    case 1: r = [x0, z0, y0, x1, z1, y1]; break;
    default: r = [x0, 1 - z1, y0, x1, 1 - z0, y1];
  }
  return r;
}
export function hasShape(b) { return !!b.shape || !!b.box; }

// Boxes for the block at world position (x,y,z), in world coordinates.
export function blockBoxesAt(world, b, x, y, z, collision = false) {
  const meta = world.getMeta(x, y, z);
  const get = (dx, dy, dz) => world.getBlock(x + dx, y + dy, z + dz);
  let boxes = collision ? collisionBoxes(b, meta, get) : shapeBoxes(b, meta, get);
  if (b.orient && b.box && !b.shape) boxes = boxes.map((bx) => rotateBox(bx, meta & 3));
  return boxes.map((bx) => [x + bx[0], y + bx[1], z + bx[2], x + bx[3], y + bx[4], z + bx[5]]);
}
