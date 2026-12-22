// Item icons for the GUI: isometric block renders and item sprites, all drawn from our own textures.
import { BLOCKS, ITEMS } from './registry.js';
import { tileCanvas, itemSpriteCanvas } from './textures.js';
import { shapeBoxes } from './shapes.js';

const cache = new Map();
const SIZE = 32;

function tinted(src, color) {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d');
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = color; g.fillRect(0, 0, 16, 16);
  g.globalCompositeOperation = 'destination-in';
  g.drawImage(src, 0, 0);
  return c;
}
// draws the boxes of a shape in isometric projection, back to front
function drawBoxes(g, b, boxes) {
  const P = (x, y, z) => [16 + (x - z) * 14, 24 + (x + z) * 7 - y * 16 - 7];
  const order = boxes.map((q) => q).sort((p, q) => (p[0] + p[2] + p[1]) - (q[0] + q[2] + q[1]));
  for (const bx of order) {
    const [x0, y0, z0, x1, y1, z1] = bx;
    const T = (side) => { if (!bx.tex) return texCanvas(b, side); const c = tileCanvas(bx.tex); return b.tint ? tinted(c, '#59ae30') : c; };
    // [image, origin, u axis end, v axis end, crop, shade]
    const face = (img, o, u, v, cx, cy, cw, ch, sh) => {
      if (cw <= 0 || ch <= 0) return;
      const a = P(...o), pu = P(...u), pv = P(...v);
      g.save(); g.setTransform((pu[0] - a[0]) / cw, (pu[1] - a[1]) / cw, (pv[0] - a[0]) / ch, (pv[1] - a[1]) / ch, a[0], a[1]);
      g.drawImage(img, cx, cy, cw, ch, 0, 0, cw, ch);
      if (sh) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(0,0,0,${sh})`; g.fillRect(0, 0, cw, ch); }
      g.restore();
    };
    const c = (v) => Math.max(0, Math.min(16, v * 16));
    face(T('top'), [x0, y1, z0], [x1, y1, z0], [x0, y1, z1], c(x0), c(z0), c(x1) - c(x0), c(z1) - c(z0), 0);
    face(T('front'), [x0, y1, z1], [x1, y1, z1], [x0, y0, z1], c(x0), 16 - c(y1), c(x1) - c(x0), c(y1) - c(y0), 0.2);
    face(T('side'), [x1, y1, z1], [x1, y1, z0], [x1, y0, z1], c(z0), 16 - c(y1), c(z1) - c(z0), c(y1) - c(y0), 0.4);
  }
}
const FLAT = new Set(['ladder', 'lantern', 'soul_lantern', 'chain', 'lily_pad', 'pink_petals', 'painting', 'bamboo', 'vine', 'glow_lichen', 'sculk_vein']);
const BOXY = { gate: 0, wall: 0, stairs: 0, trapdoor: 0, candle: 0, bell: 0, cake: 0, pot: 0, rod: 0, dripleaf: 0, button: 0, plate: 0 };
function texCanvas(b, side) {
  const t = b.tex;
  const name = typeof t === 'string' ? t : side === 'top' ? t.top : side === 'front' ? (b.orient ? t.front : t.side) : t.side;
  let c = tileCanvas(name);
  if (b.tint && (b.tint !== 'grass_top' || side === 'top')) c = tinted(c, b.tint.startsWith('foliage') ? (b.tint === 'foliage_spruce' ? '#619961' : b.tint === 'foliage_birch' ? '#80a755' : '#59ae30') : b.tint === 'water' ? '#3f76e4' : '#79c05a');
  return c;
}

export function iconFor(id, tint = null) {
  const key = tint != null ? id + ':' + tint : id;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  const it = ITEMS[id];
  const sprite = it && itemSpriteCanvas(it.name);
  const b = id < 1024 ? BLOCKS[id] : null;
  if (sprite) {
    g.drawImage(sprite, 0, 0, SIZE, SIZE);
    if (tint != null) {
      const ov = itemSpriteCanvas('potion_overlay');
      const tc = document.createElement('canvas'); tc.width = tc.height = 16;
      const tg = tc.getContext('2d');
      tg.drawImage(ov, 0, 0); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#' + tint.toString(16).padStart(6, '0'); tg.fillRect(0, 0, 16, 16);
      g.drawImage(tc, 0, 0, SIZE, SIZE);
    }
  }
  else if (b && b.shape === 'fence') {
    const tc = tileCanvas(b.tex);
    g.save(); g.beginPath();
    for (const [x0, y0, w, h] of [[6, 2, 5, 28], [21, 2, 5, 28], [0, 8, 32, 4], [0, 18, 32, 4]]) g.rect(x0, y0, w, h);
    g.clip(); g.drawImage(tc, 0, 0, SIZE, SIZE); g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, 0, SIZE, SIZE); g.restore();
  } else if (b && (b.render === 'cross' || b.shape === 'torch' || b.shape === 'pane' || b.shape === 'door' || FLAT.has(b.name))) {
    const name = b.name === 'bamboo' ? 'bamboo' : typeof b.tex === 'string' ? b.tex : b.tex.side;
    if (b.shape === 'door' && b.doorTex) { g.drawImage(tileCanvas(b.doorTex[0]), 8, 0, 16, 16); g.drawImage(tileCanvas(b.doorTex[1]), 8, 16, 16, 16); }
    else {
    let tc = tileCanvas(name);
    if (b.tint) tc = tinted(tc, '#79c05a');
    g.drawImage(tc, 0, 0, SIZE, SIZE);
    }
  } else if (b && (b.shape in BOXY || (b.box && !b.shape))) {
    const conn = b.shape === 'wall' ? (dx, dy) => (dx && !dy ? b.id : 0) : () => 0;
    drawBoxes(g, b, shapeBoxes(b, b.shape === 'stairs' ? 1 : 0, conn));
  } else if (b) {
    // isometric cube: top, left (front), right (side)
    const top = texCanvas(b, 'top'), left = texCanvas(b, 'front'), right = texCanvas(b, 'side');
    const h = b.shape === 'slab' ? 0.5 : b.box ? (b.box[4] - b.box[1]) / 16 : 1;
    const s = SIZE / 32;
    const yoff = (1 - h) * 8 * s;
    // top face
    g.save();
    g.setTransform(1 * s, 0.5 * s, -1 * s, 0.5 * s, 16 * s, 0 + yoff * 2);
    g.drawImage(top, 0, 0, 16, 16);
    g.restore();
    // left face
    g.save();
    g.setTransform(1 * s, 0.5 * s, 0, 1 * s, 0, 8 * s + yoff * 2);
    g.drawImage(left, 0, 16 * (1 - h), 16, 16 * h, 0, 0, 16, 16 * h);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 0, 16, 16 * h);
    g.restore();
    // right face
    g.save();
    g.setTransform(1 * s, -0.5 * s, 0, 1 * s, 16 * s, 16 * s + yoff * 2);
    g.drawImage(right, 0, 16 * (1 - h), 16, 16 * h, 0, 0, 16, 16 * h);
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, 16, 16 * h);
    g.restore();
  }
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
