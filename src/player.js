// The player: movement, survival stats, mining, combat and item use.
import * as THREE from '../lib/three.module.min.js';
import { BLOCKS, B, ITEMS, I, maxStack, sameKind, copyStack } from './registry.js';
import { moveEntity, aabbIntersectsBlocks, rayAABB } from './physics.js';
import { Mob, Projectile, PrimedTNT, EndCrystal } from './entities.js';
import { Boat, Minecart, FishingBobber, isRail, shapeRail } from './vehicles.js';
import { SOLID, WATER, CH, rotateBox } from './world.js';
import { shapeBoxes } from './shapes.js';
import { enchLevel, protectionFactor } from './enchant.js';
import { EFFECTS, potionEffects } from './effects.js';
import { useBlock, useItemOn, placeMeta, afterPlace, boneMeal, plantOK, hasOwnSupport } from './blocklogic.js';
import { SMELTING } from './registry.js';

const GRAV = 32;

export function xpForLevel(l) { return l < 16 ? 2 * l + 7 : l < 31 ? 5 * l - 38 : 9 * l - 158; }

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3(0, 80, 0);
    this.vel = new THREE.Vector3();
    this.w = 0.6; this.h = 1.8;
    this.yaw = 0; this.pitch = 0;
    this.onGround = false;
    this.mode = 'survival';
    this.flying = false;
    this.health = 20; this.maxHealth = 20;
    this.food = 20; this.saturation = 5; this.exhaustion = 0;
    this.air = 15;
    this.xp = 0; this.level = 0; this.xpTotal = 0;
    this.inventory = new Array(36).fill(null);
    this.armor = [null, null, null, null];
    this.selected = 0;
    this.dead = false;
    this.hurtTime = 0;
    this.fallStart = null;
    this.regenTimer = 0; this.starveTimer = 0; this.drownTimer = 0;
    this.fire = 0;
    this.mining = null; // {x,y,z,progress}
    this.useTimer = 0; this.using = null;
    this.attackCooldown = 0;
    this.swing = 0;
    this.sprinting = false; this.sneaking = false;
    this.portalTime = 0; this.portalCooldown = 0;
    this.spawnPoint = null;
    this.lastHurtMob = null;
    this.bob = 0;
    this.placeCooldown = 0;
    this.effects = {};   // name -> { a: amplifier, t: seconds left }
    this.absorb = 0;
  }
  get world() { return this.game.world; }

  // ---------------------------------------------------------------- inventory helpers
  heldItem() { return this.inventory[this.selected]; }
  give(id, count = 1, dmg = 0, data) {
    const max = maxStack(id);
    const probe = { id, count, dmg, ...(data ? { data } : {}) };
    // merge into existing stacks, hotbar first
    for (let i = 0; i < 36 && count > 0; i++) {
      const s = this.inventory[i];
      if (sameKind(s, probe) && s.count < max) { const n = Math.min(count, max - s.count); s.count += n; count -= n; }
    }
    for (let i = 0; i < 36 && count > 0; i++) {
      if (!this.inventory[i]) { const n = Math.min(count, max); this.inventory[i] = copyStack(probe, n); count -= n; }
    }
    this.game.ui?.inventoryChanged();
    return count; // leftover
  }
  countItem(id) { let n = 0; for (const s of this.inventory) if (s && s.id === id) n += s.count; return n; }
  takeItem(id, n = 1) {
    for (let i = 35; i >= 0 && n > 0; i--) {
      const s = this.inventory[i];
      if (s && s.id === id) { const k = Math.min(n, s.count); s.count -= k; n -= k; if (s.count <= 0) this.inventory[i] = null; }
    }
    this.game.ui?.refresh();
  }
  consumeHeld(n = 1) {
    if (this.mode === 'creative') return;
    const s = this.heldItem();
    if (!s) return;
    s.count -= n;
    if (s.count <= 0) this.inventory[this.selected] = null;
    this.game.ui?.refresh();
  }
  replaceHeld(id) {
    if (this.mode === 'creative') { if (!this.countItem(id)) this.give(id, 1); return; }
    const s = this.heldItem();
    if (s && s.count > 1) { s.count--; if (this.give(id, 1) > 0) this.game.spawnItem(this.pos.x, this.pos.y + 1, this.pos.z, { id, count: 1 }); }
    else this.inventory[this.selected] = { id, count: 1, dmg: 0 };
    this.game.ui?.refresh();
  }
  replaceHeldStack(stack) {
    const s = this.heldItem();
    if (this.mode !== 'creative' && s && s.count > 1) { s.count--; const left = this.give(stack.id, stack.count, stack.dmg, stack.data); if (left) this.game.spawnItem(this.pos.x, this.pos.y + 1, this.pos.z, { ...stack, count: left }); }
    else if (this.mode === 'creative') this.give(stack.id, stack.count, stack.dmg, stack.data);
    else this.inventory[this.selected] = stack;
    this.game.ui?.inventoryChanged();
  }
  damageHeld(n = 1) {
    if (this.mode === 'creative') return;
    const s = this.heldItem();
    if (!s) return;
    const it = ITEMS[s.id];
    if (!it.durability) return;
    const ub = enchLevel(s, 'unbreaking');
    for (let k = 0; k < n; k++) if (Math.random() < 1 / (ub + 1)) s.dmg = (s.dmg ?? 0) + 1;
    if (s.dmg >= it.durability) { this.inventory[this.selected] = null; this.game.sfx('break_tool'); }
    this.game.ui?.refresh();
  }
  armorPoints() { let a = 0; for (const s of this.armor) if (s) a += ITEMS[s.id].armor ?? 0; return a; }

  eyePos() { return new THREE.Vector3(this.pos.x, this.pos.y + (this.sneaking ? 1.27 : 1.62), this.pos.z); }
  lookDir() {
    return new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
  }

  // ---------------------------------------------------------------- damage
  // ---------------------------------------------------------------- status effects
  hasEffect(e) { return this.effects[e]?.t > 0; }
  effectLevel(e) { return this.effects[e]?.t > 0 ? this.effects[e].a + 1 : 0; }
  addEffect(e, t, a = 0) {
    if (EFFECTS[e]?.instant) {
      if (e === 'instant_health') this.heal(4 << a);
      else if (e === 'instant_damage') { this.hurtTime = 0; this.hurt(6 << a, 'magic'); }
      else if (e === 'saturation') this.eat(a + 1, (a + 1) * 2);
      return;
    }
    const cur = this.effects[e];
    if (!cur || cur.a < a || (cur.a === a && cur.t < t)) this.effects[e] = { a, t };
    if (e === 'absorption') this.absorb = Math.max(this.absorb, 4 * (a + 1));
    this.game.ui?.refresh();
  }
  clearEffects() { this.effects = {}; this.absorb = 0; this.game.ui?.refresh(); }
  tickEffects(dt) {
    for (const [k, v] of Object.entries(this.effects)) {
      v.t -= dt;
      v.acc = (v.acc ?? 0) + dt;
      const period = (base) => base / Math.pow(2, v.a);
      if (k === 'regeneration' && v.acc >= period(2.5)) { v.acc = 0; this.heal(1); }
      if (k === 'poison' && v.acc >= period(1.25)) { v.acc = 0; if (this.health > 1) { this.hurtTime = 0; this.hurt(1, 'magic'); } }
      if (k === 'wither' && v.acc >= period(2)) { v.acc = 0; this.hurtTime = 0; this.hurt(1, 'wither'); }
      if (k === 'hunger') this.exhaustion += 0.1 * (v.a + 1) * dt * 20 / 20;
      if (v.t <= 0) { delete this.effects[k]; if (k === 'absorption') this.absorb = 0; this.game.ui?.refresh(); }
    }
  }

  hurt(amount, source, dir) {
    if (this.mode !== 'survival' || this.dead) return false;
    if (this.hurtTime > 0.35) return false;
    if (amount <= 0) { if (dir) { this.vel.x += dir.x * 4; this.vel.z += dir.z * 4; } return false; }
    const kind = typeof source === 'string' ? source : source?.kind === 'arrow' || source?.ranged ? 'projectile' : 'mob';
    if ((kind === 'fire' || kind === 'lava') && this.hasEffect('fire_resistance')) return false;
    // a raised shield stops anything coming from the front
    if (this.using?.kind === 'block' && this.using.time > 0.2 && ['mob', 'projectile', 'explosion'].includes(kind)) {
      const from = source?.pos ? source.pos.clone().sub(this.pos).setY(0).normalize() : dir ? dir.clone().multiplyScalar(-1).setY(0).normalize() : null;
      if (!from || from.dot(this.lookDir().setY(0).normalize()) > 0) { this.hurtTime = 0.3; this.damageHeld(1 + Math.floor(amount)); this.game.sfx('dig:wood'); return false; }
    }
    const isArmorable = !['fall', 'drown', 'starve', 'void', 'magic', 'wither'].includes(kind);
    let dmg = amount;
    if (isArmorable) {
      dmg *= 1 - Math.min(20, this.armorPoints()) / 25;
      for (let i = 0; i < 4; i++) { const a = this.armor[i]; if (a && Math.random() < 1 / (enchLevel(a, 'unbreaking') + 1)) { a.dmg = (a.dmg ?? 0) + 1; if (a.dmg >= ITEMS[a.id].durability) this.armor[i] = null; } }
    }
    if (kind !== 'void' && kind !== 'starve') dmg *= protectionFactor(this.armor, kind === 'mob' ? 'generic' : kind);
    if (this.hasEffect('resistance') && kind !== 'void') dmg *= Math.max(0, 1 - 0.2 * this.effectLevel('resistance'));
    if (this.absorb > 0) { const a = Math.min(this.absorb, dmg); this.absorb -= a; dmg -= a; }
    // thorns
    if (source instanceof Mob) {
      const th = Math.max(...this.armor.map((a) => enchLevel(a, 'thorns')));
      if (th && Math.random() < 0.15 * th) source.hurt(1 + Math.floor(Math.random() * 4), this);
    }
    this.health -= dmg;
    this.hurtTime = 0.5;
    this.exhaustion += 0.1;
    this.game.sfx('hurt');
    if (dir) { this.vel.x += dir.x * 8; this.vel.z += dir.z * 8; this.vel.y = Math.max(this.vel.y, 5); }
    else if (source && source.pos) { const d = this.pos.clone().sub(source.pos).setY(0).normalize(); this.vel.x += d.x * 8; this.vel.z += d.z * 8; this.vel.y = Math.max(this.vel.y, 5); }
    if (this.health <= 0) {
      // totem
      const idx = this.inventory.findIndex((s) => s && s.id === I.totem);
      if (idx >= 0) { this.inventory[idx] = null; this.health = 1; this.game.chat('¡El tótem de la inmortalidad te ha salvado!'); return true; }
      this.die(source);
    }
    this.game.ui?.refresh();
    return true;
  }
  die(source) {
    this.dead = true; this.health = 0;
    this.deathPoint = { x: Math.floor(this.pos.x), y: Math.floor(this.pos.y), z: Math.floor(this.pos.z), dim: this.game.dim };
    const msg = typeof source === 'string' ? { fall: 'cayó desde muy alto', drown: 'se ahogó', lava: 'intentó nadar en lava', fire: 'ardió hasta morir', starve: 'murió de hambre', void: 'cayó al vacío', cactus: 'murió pinchado', explosion: 'explotó', lightning: 'fue alcanzado por un rayo' }[source] ?? 'murió'
      : source instanceof Mob ? `fue asesinado por ${source.type}` : 'murió';
    this.deathMessage = `Jugador ${msg}`;
    if (!this.game.keepInventory) {
      for (let i = 0; i < 36; i++) if (this.inventory[i]) { this.game.spawnItem(this.pos.x, this.pos.y + 1, this.pos.z, this.inventory[i], true); this.inventory[i] = null; }
      for (let i = 0; i < 4; i++) if (this.armor[i]) { this.game.spawnItem(this.pos.x, this.pos.y + 1, this.pos.z, this.armor[i], true); this.armor[i] = null; }
      this.xp = 0; this.level = 0;
    }
    this.game.onPlayerDeath();
  }
  respawn() {
    this.dead = false; this.health = 20; this.food = 20; this.saturation = 5; this.air = 15; this.fire = 0;
    this.vel.set(0, 0, 0); this.fallStart = null;
  }
  heal(n) { this.health = Math.min(this.maxHealth, this.health + n); }
  addXP(n) {
    this.xpTotal += n;
    this.xp += n;
    while (this.xp >= xpForLevel(this.level)) { this.xp -= xpForLevel(this.level); this.level++; if (this.level % 5 === 0) this.game.sfx('levelup'); }
    this.game.ui?.refresh();
  }
  eat(food, sat) {
    this.food = Math.min(20, this.food + food);
    this.saturation = Math.min(this.food, this.saturation + sat);
  }

  // ---------------------------------------------------------------- update
  update(dt, input) {
    if (this.dead) return;
    if (this.hurtTime > 0) this.hurtTime -= dt;
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.placeCooldown > 0) this.placeCooldown -= dt;
    if (this.portalCooldown > 0) this.portalCooldown -= dt;
    this.swing = Math.max(0, this.swing - dt * 4);
    const w = this.world;
    const creative = this.mode === 'creative', spectator = this.mode === 'spectator';
    if (!creative && !spectator) this.flying = false;
    // ---- riding a vehicle or an animal
    if (this.vehicle) {
      const v = this.vehicle;
      if (v.remove || v.dead || (input.sneak && !this.sneakHeldOnMount)) { this.dismount(); return; }
      if (!input.sneak) this.sneakHeldOnMount = false;
      if (v.control) v.control(input, dt, this);
      this.pos.copy(v.seat ? v.seat() : v.pos.clone().add(new THREE.Vector3(0, v.h * 0.75, 0)));
      this.vel.set(0, 0, 0); this.fallStart = null; this.onGround = true;
      this.inWater = false; this.headInWater = false;
      this.tickEffects(dt);
      if (this.mode === 'survival') this.survivalTick(dt, () => false);
      return;
    }
    // ---- elytra gliding
    const elytra = this.armor[1] && ITEMS[this.armor[1].id].name === 'elytra' && (this.armor[1].dmg ?? 0) < ITEMS[this.armor[1].id].durability - 1;
    if (input.jump && !this.prevJump && !this.onGround && !this.flying && elytra && !this.inWater && this.vel.y < 0) { this.gliding = true; this.glideTime = 0; }
    this.prevJump = input.jump;
    if (this.gliding) {
      this.glideTime = (this.glideTime ?? 0) + dt;
      if (!elytra || (this.onGround && this.glideTime > 0.25) || this.inWater || this.flying) { this.gliding = false; }
      else { this.glide(dt); return; }
    }
    if (spectator) this.flying = true;

    // look
    // movement input
    let fx = 0, fz = 0;
    if (input.forward) fz -= 1;
    if (input.back) fz += 1;
    if (input.left) fx -= 1;
    if (input.right) fx += 1;
    if (input.analog) { fx = input.ax ?? 0; fz = input.az ?? 0; if (Math.hypot(fx, fz) < 0.15) { fx = 0; fz = 0; } }
    const len = Math.hypot(fx, fz);
    if (len > 1 || (!input.analog && len > 0)) { fx /= len; fz /= len; }
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const mx = fx * cos + fz * sin, mz = -fx * sin + fz * cos;
    this.sneaking = input.sneak && !this.flying;
    if (input.sprint && input.forward && this.food > 6 && !this.sneaking) this.sprinting = true;
    if (!input.forward || this.sneaking || (this.collidedH && !this.flying) || (this.food <= 6 && !creative)) this.sprinting = false;

    const feetBlock = w.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(this.pos.z));
    const inLadder = BLOCKS[feetBlock].climbable;
    const hw = this.w / 2;
    const touching = (pred) => aabbIntersectsBlocks(w, this.pos.x - hw, this.pos.y, this.pos.z - hw, this.pos.x + hw, this.pos.y + this.h, this.pos.z + hw, pred);
    this.inWater = touching((id) => WATER[id] === 1);
    this.inLava = touching((id) => id === B.lava);
    const inWeb = touching((id) => id === B.cobweb);
    const headId = w.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y + 1.62), Math.floor(this.pos.z));
    this.headInWater = WATER[headId] === 1;
    this.headInLava = headId === B.lava;
    const below = w.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.05), Math.floor(this.pos.z));

    let speed = this.flying ? (this.sprinting ? 21.6 : 10.9) : this.sneaking ? 1.31 : this.sprinting ? 5.61 : 4.32;
    if (this.using) speed *= 0.35;
    if (!this.flying && (below === B.soul_sand || below === B.honey_block)) speed *= 0.5;
    if (this.inWater && !this.flying) speed *= 0.5 + 0.5 * Math.min(3, enchLevel(this.armor[3], 'depth_strider')) / 3;
    if (this.hasEffect('speed')) speed *= 1 + 0.2 * this.effectLevel('speed');
    if (this.hasEffect('slowness')) speed *= Math.max(0, 1 - 0.15 * this.effectLevel('slowness'));
    if (this.inLava && !this.flying) speed *= 0.3;
    if (inWeb) speed *= 0.25;

    if (this.flying) {
      const tx = mx * speed, tz = mz * speed;
      this.vel.x += (tx - this.vel.x) * Math.min(1, dt * 8);
      this.vel.z += (tz - this.vel.z) * Math.min(1, dt * 8);
      let ty = 0;
      if (input.jump) ty += 8; if (input.sneak) ty -= 8;
      this.vel.y += (ty - this.vel.y) * Math.min(1, dt * 10);
      if (spectator) { this.pos.addScaledVector(this.vel, dt); }
      else moveEntity(this, w, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt, 0);
      if (this.onGround && !spectator) this.flying = false;
    } else {
      const ground = this.onGround;
      const accel = ground ? 14 : this.inWater ? 6 : 2.5;
      const tx = mx * speed, tz = mz * speed;
      this.vel.x += (tx - this.vel.x) * Math.min(1, dt * accel);
      this.vel.z += (tz - this.vel.z) * Math.min(1, dt * accel);
      if (this.inWater || this.inLava) {
        this.vel.y -= GRAV * 0.2 * dt;
        this.vel.y *= 0.85 ** (dt * 20);
        if (input.jump) this.vel.y = Math.min(this.vel.y + 30 * dt, 3.2);
        if (this.collidedH && input.jump) this.vel.y = 4;
      } else if (inLadder) {
        this.vel.y = input.sneak ? 0 : (this.collidedH || input.jump || input.forward) ? 2.35 : Math.max(this.vel.y - GRAV * dt, -2.4);
        this.fallStart = null;
      } else {
        this.vel.y -= GRAV * dt;
        this.vel.y *= 0.98 ** (dt * 20);
        if (input.jump && ground && this.jumpCooldown <= 0) {
          this.vel.y = 9.0 + this.effectLevel('jump_boost') * 1.6;
          this.jumpCooldown = 0.25;
          if (this.sprinting) { this.vel.x += -sin * 2; this.vel.z += -cos * 2; this.exhaustion += 0.2; } else this.exhaustion += 0.05;
        }
      }
      if (inWeb) { this.vel.y *= 0.1; this.fallStart = null; }
      this.jumpCooldown = (this.jumpCooldown ?? 0) - dt;
      // sneak edge protection
      let dx = this.vel.x * dt, dz = this.vel.z * dt;
      if (this.sneaking && ground) {
        const supported = (x, z) => aabbIntersectsBlocks(w, x - hw, this.pos.y - 0.6, z - hw, x + hw, this.pos.y - 0.01, z + hw, (id) => SOLID[id]);
        if (!supported(this.pos.x + dx, this.pos.z)) { dx = 0; this.vel.x = 0; }
        if (!supported(this.pos.x, this.pos.z + dz)) { dz = 0; this.vel.z = 0; }
        if (!supported(this.pos.x + dx, this.pos.z + dz)) { dx = 0; dz = 0; }
      }
      const prevY = this.pos.y;
      moveEntity(this, w, dx, this.vel.y * dt, dz, 0.6);
      const moved = Math.hypot(this.pos.x - (this.pos.x - dx), dz);
      if (this.onGround) this.exhaustion += (this.sprinting ? 0.1 : 0) * moved;
      // fall tracking
      if (!this.onGround && this.vel.y < 0 && this.fallStart == null) this.fallStart = prevY;
      if (this.vel.y > 0 || this.inWater || this.inLava) this.fallStart = null;
      if (this.onGround && this.fallStart != null) {
        const d = this.fallStart - this.pos.y - 3;
        const landed = w.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.2), Math.floor(this.pos.z));
        if (d > 0 && this.mode === 'survival' && landed !== B.hay_block && landed !== B.slime_block && !WATER[landed] && !(this.windSafe > 0)) this.hurt(Math.ceil(landed === B.honey_block ? d * 0.2 : d), 'fall');
        if (landed === B.slime_block && !this.sneaking) this.bounce = Math.min(18, Math.sqrt(2 * GRAV * (d + 3)) * 0.8);
        if (d > 0) { this.game.sfx('land'); this.game.particles.dust(this.pos.x, this.pos.y, this.pos.z, landed, Math.min(40, 6 + Math.ceil(d * 4)), 0.5, 1.5); }
        this.fallStart = null;
      }
      this.bob += Math.hypot(this.vel.x, this.vel.z) * dt * (ground ? 1 : 0);
      if (ground && Math.hypot(this.vel.x, this.vel.z) > 1) {
        this.stepAcc = (this.stepAcc ?? 0) + Math.hypot(this.vel.x, this.vel.z) * dt;
        if (this.stepAcc > (this.sprinting ? 2 : 1.7)) { this.stepAcc = 0; this.game.sfx('step:' + (BLOCKS[below]?.sound ?? 'stone')); }
      }
    }

    if (this.bounce) { this.vel.y = this.bounce; this.onGround = false; this.bounce = 0; }
    if (this.windSafe > 0) this.windSafe -= dt;
    // ---- survival mechanics
    this.tickEffects(dt);
    if (this.hasEffect('levitation') && !this.flying) { this.vel.y = 0.9 * this.effectLevel('levitation') * 2; this.fallStart = null; }
    if (this.hasEffect('slow_falling') && this.vel.y < -1.6) { this.vel.y = -1.6; this.fallStart = null; }
    if (this.mode === 'survival') this.survivalTick(dt, touching);

    // portals
    const inPortal = touching((id) => id === B.nether_portal);
    const inEndPortal = touching((id) => id === B.end_portal);
    if (!inPortal && !inEndPortal) this.portalLock = false;
    if (this.portalLock) { this.portalTime = 0; }
    else if (inEndPortal && this.portalCooldown <= 0) { this.portalCooldown = 5; this.game.travel(this.game.dim === 'end' ? 'overworld' : 'end'); return; }
    else if (inPortal && this.portalCooldown <= 0) {
      this.portalTime += dt;
      if (this.portalTime > (creative ? 0.5 : 4)) { this.portalTime = 0; this.portalCooldown = 6; this.game.travel(this.game.dim === 'nether' ? 'overworld' : 'nether'); return; }
    } else if (!this.portalLock) this.portalTime = Math.max(0, this.portalTime - dt * 2);
    if (this.pos.y < this.game.world.minY - 64) { if (this.mode === 'survival') this.hurt(4, 'void'); else if (this.pos.y < this.game.world.minY - 100) this.pos.y = 180; }
  }

  survivalTick(dt, touching) {
    // air
    if (this.headInWater) {
      if (!this.hasEffect('water_breathing') && Math.random() < 1 / (enchLevel(this.armor[0], 'respiration') + 1)) this.air -= dt * (enchLevel(this.armor[0], 'respiration') + 1) / (enchLevel(this.armor[0], 'respiration') + 1);
      if (this.air <= 0) { this.air = 0; this.drownTimer += dt; if (this.drownTimer >= 1) { this.drownTimer = 0; this.hurt(2, 'drown'); } }
    } else this.air = Math.min(15, this.air + dt * 5);
    // lava / fire
    if (this.hasEffect('fire_resistance')) this.fire = 0;
    if (this.inLava && !this.hasEffect('fire_resistance')) { this.fire = 8; this.lavaTimer = (this.lavaTimer ?? 0) + dt; if (this.lavaTimer > 0.5) { this.lavaTimer = 0; this.hurtTime = 0; this.hurt(4, 'lava'); } }
    if (touching((id) => id === B.campfire || id === B.soul_campfire) && !this.sneaking) this.hurt(1, 'fire');
    if (this.world.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y), Math.floor(this.pos.z)) === B.wither_rose) this.addEffect('wither', 2, 0);
    if (touching((id) => id === B.fire)) this.fire = Math.max(this.fire, 4);
    if (this.inWater) this.fire = 0;
    if (this.fire > 0) { this.fire -= dt; this.fireTimer = (this.fireTimer ?? 0) + dt; if (this.fireTimer > 1) { this.fireTimer = 0; this.hurt(1, 'fire'); } }
    const hw = this.w / 2 + 0.05;
    if (aabbIntersectsBlocks(this.world, this.pos.x - hw, this.pos.y - 0.05, this.pos.z - hw, this.pos.x + hw, this.pos.y + this.h, this.pos.z + hw, (id) => id === B.cactus)) this.hurt(1, 'cactus');
    if (this.world.getBlock(Math.floor(this.pos.x), Math.floor(this.pos.y - 0.1), Math.floor(this.pos.z)) === B.magma_block && !this.sneaking) this.hurt(1, 'fire');
    // hunger
    while (this.exhaustion >= 4) { this.exhaustion -= 4; if (this.saturation > 0) this.saturation = Math.max(0, this.saturation - 1); else this.food = Math.max(0, this.food - 1); }
    if (this.food >= 20 && this.saturation > 0 && this.health < 20) {
      this.regenTimer += dt;
      if (this.regenTimer >= 0.5) { this.regenTimer = 0; this.heal(1); this.exhaustion += 6; }
    } else if (this.food >= 18 && this.health < 20) {
      this.regenTimer += dt;
      if (this.regenTimer >= 4) { this.regenTimer = 0; this.heal(1); this.exhaustion += 6; }
    } else if (this.food <= 0) {
      this.starveTimer += dt;
      if (this.starveTimer >= 4) { this.starveTimer = 0; if (this.health > (this.game.difficulty === 'hard' ? 0 : 1)) this.hurt(1, 'starve'); }
    }
  }

  // simplified elytra flight model (per-tick rules scaled by dt)
  glide(dt) {
    const k = dt * 20;
    const look = this.lookDir();
    const pitch = Math.asin(Math.max(-1, Math.min(1, look.y)));
    const hl = Math.cos(pitch);
    const v = this.vel.clone().multiplyScalar(1 / 20); // blocks per tick
    let hs = Math.hypot(v.x, v.z);
    v.y += (-0.08 + hl * hl * 0.06) * k;
    if (v.y < 0 && hl > 0) { const d = v.y * -0.1 * hl * hl * k; v.y += d; v.x += look.x / hl * d; v.z += look.z / hl * d; }
    if (pitch > 0 && hl > 0) { const d = hs * Math.sin(pitch) * 0.04 * k; v.y += d * 3.2; v.x -= look.x / hl * d; v.z -= look.z / hl * d; }
    if (hl > 0) { v.x += (look.x / hl * hs - v.x) * 0.1 * k; v.z += (look.z / hl * hs - v.z) * 0.1 * k; }
    if (this.rocketBoost > 0) { this.rocketBoost -= dt; v.x += (look.x * 1.5 - v.x) * 0.5 * k * 0.2; v.y += (look.y * 1.5 - v.y) * 0.5 * k * 0.2; v.z += (look.z * 1.5 - v.z) * 0.5 * k * 0.2; this.game.particles.spawn(this.pos.x, this.pos.y, this.pos.z, new THREE.Color(0xffd080), new THREE.Vector3(0, 0, 0), 0.4, 0.1, 0); }
    v.x *= Math.pow(0.99, k); v.y *= Math.pow(0.98, k); v.z *= Math.pow(0.99, k);
    const before = Math.hypot(v.x, v.z);
    this.vel.copy(v.multiplyScalar(20));
    moveEntity(this, this.world, this.vel.x * dt, this.vel.y * dt, this.vel.z * dt, 0);
    // crashing into walls hurts
    if (this.collidedH && this.mode === 'survival') { const dmg = before * 10 - 3; if (dmg > 0) this.hurt(dmg, 'fall'); }
    this.fallStart = null;
    if (this.onGround && this.glideTime > 0.25) this.gliding = false;
    this.glideWear = (this.glideWear ?? 0) + dt;
    if (this.glideWear > 1 && this.mode === 'survival') { this.glideWear = 0; const e = this.armor[1]; e.dmg = (e.dmg ?? 0) + 1; }
    this.tickEffects(dt);
    if (this.mode === 'survival') this.survivalTick(dt, () => false);
  }
  mount(v) {
    if (v.rider && v.rider !== this) return;
    this.vehicle = v; v.rider = this; this.sneakHeldOnMount = true; this.gliding = false; this.flying = false;
  }
  dismount() {
    const v = this.vehicle;
    if (!v) return;
    v.rider = null; this.vehicle = null;
    this.pos.set(v.pos.x + 0.3, v.pos.y + Math.max(1, v.h + 0.1), v.pos.z + 0.3);
    this.vel.set(0, 0, 0);
  }

  // ---------------------------------------------------------------- targeting
  pick() {
    const eye = this.eyePos(), dir = this.lookDir();
    const reach = this.mode === 'creative' ? 5 : 4.5;
    const hit = this.world.raycast(eye, dir, reach);
    let ent = null, entDist = Infinity;
    for (const e of this.game.entities) {
      if (!(e instanceof Mob || e instanceof EndCrystal || e.isVehicle) || e.dead || e === this.vehicle) continue;
      const hw = e.w / 2;
      const t = rayAABB(eye, dir, { x: e.pos.x - hw, y: e.pos.y, z: e.pos.z - hw }, { x: e.pos.x + hw, y: e.pos.y + e.h, z: e.pos.z + hw });
      if (t != null && t < Math.min(3.5, entDist)) { ent = e; entDist = t; }
    }
    if (ent && (!hit || entDist < hit.dist)) return { entity: ent, dist: entDist };
    return hit ? { block: hit } : null;
  }

  // ---------------------------------------------------------------- mining
  miningSpeed(id) {
    const b = BLOCKS[id];
    const held = this.heldItem();
    const it = held ? ITEMS[held.id] : null;
    let speed = 1;
    const correctTool = it && it.toolType && (it.toolType === b.tool || (it.toolType === 'sword' && b.name === 'cobweb') || (it.toolType === 'shears' && (b.name.endsWith('_leaves') || b.name.endsWith('_wool') || b.name === 'cobweb')));
    if (correctTool) speed = it.toolType === 'sword' ? 15 : it.speed ?? 1;
    else if (it?.toolType === 'sword') speed = 1.5;
    const eff = enchLevel(held, 'efficiency');
    if (eff && correctTool) speed += eff * eff + 1;
    if (this.hasEffect('haste')) speed *= 1 + 0.2 * this.effectLevel('haste');
    if (this.hasEffect('mining_fatigue')) speed *= Math.pow(0.3, Math.min(4, this.effectLevel('mining_fatigue')));
    const canHarvest = !b.needsTool || (correctTool && (it.level ?? 0) >= b.level);
    if (this.headInWater && !enchLevel(this.armor[0], 'aqua_affinity')) speed /= 5;
    if (!this.onGround && !this.flying) speed /= 5;
    return { perSec: speed / b.hardness / (canHarvest ? 30 : 100) * 20, canHarvest, correctTool };
  }

  updateMining(dt, holding) {
    if (!holding || this.dead) { this.mining = null; return; }
    const p = this.pick();
    if (!p) { this.mining = null; return; }
    if (p.entity) return;
    const h = p.block;
    const b = BLOCKS[h.id];
    if (this.mode === 'creative') {
      if (this.placeCooldown > 0) return;
      const held = this.heldItem();
      if (held && ITEMS[held.id].toolType === 'sword') return;
      if (b.hardness >= 0 || this.game.cheats) { this.game.breakBlock(h.x, h.y, h.z, false); this.placeCooldown = 0.25; }
      return;
    }
    if (this.mode !== 'survival') return;
    if (b.hardness < 0) return;
    if (!this.mining || this.mining.x !== h.x || this.mining.y !== h.y || this.mining.z !== h.z) this.mining = { x: h.x, y: h.y, z: h.z, progress: 0, sound: 0 };
    const { perSec, canHarvest } = this.miningSpeed(h.id);
    this.mining.progress += b.hardness === 0 ? 1 : perSec * dt;
    this.mining.sound += dt;
    this.swing = 1;
    if (this.mining.sound > 0.25) { this.mining.sound = 0; this.game.sfx('dig:' + b.sound); this.game.particles.blockHit(h.x, h.y, h.z, h.id, h.face); this.game.particles.blockHit(h.x, h.y, h.z, h.id, h.face); }
    this.exhaustion += 0.005 * dt;
    if (this.mining.progress >= 1) {
      this.game.breakBlock(h.x, h.y, h.z, canHarvest);
      const held = this.heldItem();
      if (held && ITEMS[held.id].durability && b.hardness > 0) this.damageHeld(ITEMS[held.id].toolType === 'sword' ? 2 : 1);
      this.mining = null;
      this.mineDelay = 0.3;
    }
  }

  attack() {
    this.swing = 1;
    const p = this.pick();
    if (!p || !p.entity) return false;
    const e = p.entity;
    const held = this.heldItem();
    const it = held ? ITEMS[held.id] : null;
    let dmg = it?.damage ?? 1;
    const sh = enchLevel(held, 'sharpness'); if (sh) dmg += 0.5 * sh + 0.5;
    const undead = ['zombie', 'skeleton', 'zombified_piglin', 'husk', 'drowned', 'stray', 'wither_skeleton', 'phantom', 'wither', 'zoglin'].includes(e.type);
    const arthropod = ['spider', 'cave_spider', 'bee', 'silverfish', 'endermite'].includes(e.type);
    if (undead) dmg += 2.5 * enchLevel(held, 'smite');
    if (arthropod) dmg += 2.5 * enchLevel(held, 'bane_of_arthropods');
    dmg += 3 * this.effectLevel('strength');
    if (this.hasEffect('weakness')) dmg = Math.max(0, dmg - 4);
    const crit = !this.onGround && this.vel.y < 0 && !this.inWater;
    if (crit) dmg *= 1.5;
    if (it?.name === 'mace' && this.fallStart != null && this.fallStart - this.pos.y > 1.5) { dmg += Math.min(40, (this.fallStart - this.pos.y) * 3); this.fallStart = null; this.vel.y = 6; this.game.sfx('explode'); this.game.particles.burst(e.pos.x, e.pos.y + 0.5, e.pos.z, 0xc8d0e0); }
    if (this.mode === 'creative' && e instanceof Mob && e.type !== 'ender_dragon') dmg = Math.max(dmg, 1000);
    const dir = this.lookDir().setY(0).normalize();
    if (this.sprinting) dir.multiplyScalar(1.6);
    const kb = enchLevel(held, 'knockback'); if (kb) dir.multiplyScalar(1 + kb * 0.8);
    if (e.isVehicle) { e.hurt(dmg, this); this.swing = 1; return true; }
    if (e instanceof Mob) e.looting = enchLevel(held, 'looting');
    if (e.hurt(dmg, this, dir)) {
      const fa = enchLevel(held, 'fire_aspect'); if (fa && e.fire != null) e.fire = Math.max(e.fire, 4 * fa);
      if (crit) { this.game.sfx('crit'); this.game.particles.crit(e.pos.x, e.pos.y + (e.info?.h ?? 1) * 0.7, e.pos.z); }
      if (sh || enchLevel(held, 'smite') || enchLevel(held, 'bane_of_arthropods')) this.game.particles.crit(e.pos.x, e.pos.y + (e.info?.h ?? 1) * 0.7, e.pos.z, true);
      this.exhaustion += 0.1;
      if (it?.durability) this.damageHeld(it.toolType === 'sword' ? 1 : 2);
    }
    this.sprinting = false;
    return true;
  }

  // ---------------------------------------------------------------- right click
  use() {
    if (this.dead || this.placeCooldown > 0) return;
    const held = this.heldItem();
    const it = held ? ITEMS[held.id] : null;
    const p = this.pick();
    const g = this.game, w = this.world;
    this.placeCooldown = 0.2;

    // vehicles
    if (p?.entity?.isVehicle && !this.sneaking) { this.mount(p.entity); return; }
    if (it?.toolType === 'rod') {
      if (this.bobber) { this.bobber.retract(true); this.swing = 1; g.sfx('throw'); return; }
      this.bobber = new FishingBobber(g, this, held); g.addEntity(this.bobber); this.swing = 1; g.sfx('throw'); return;
    }
    if (it?.name === 'firework_rocket') {
      if (this.gliding) { this.rocketBoost = 1.2; this.consumeHeld(); g.sfx('fireball'); return; }
      if (hitBlock(p)) { g.launchFirework(p.block.x + 0.5 + p.block.face[0] * 0.6, p.block.y + 1, p.block.z + 0.5 + p.block.face[2] * 0.6); this.consumeHeld(); return; }
    }
    if (it?.boat) {
      const fh = w.raycast(this.eyePos(), this.lookDir(), 5, true);
      if (fh) { const b = new Boat(g, fh.x + 0.5, fh.y + 1, fh.z + 0.5, it.boat); b.yaw = this.yaw; g.addEntity(b); this.consumeHeld(); }
      return;
    }
    if (it?.name === 'minecart' && p?.block && isRail(p.block.id)) { g.addEntity(new Minecart(g, p.block.x + 0.5, p.block.y + 0.1, p.block.z + 0.5)); this.consumeHeld(); return; }
    // entity interaction
    if (p && p.entity && p.entity instanceof Mob) {
      const e = p.entity;
      const name = it?.name;
      if (it?.name === 'name_tag' && held.data?.name) { e.customName = held.data.name; e.persistent = true; this.consumeHeld(); g.chat(`Has nombrado a la criatura: ${held.data.name}`); return; }
      if (e.type === 'zombie_villager' && name === 'golden_apple' && e.weakFor > 0 && !(e.curing > 0)) { e.curing = 20; e.persistent = true; this.consumeHeld(); g.sfx('fizz'); return; }
      if (e.type === 'villager') { if (e.baby || e.nitwit || !e.profession) { g.sfx('no'); g.chat(e.nitwit ? 'Este aldeano no sabe comerciar.' : 'Este aldeano todavía no tiene profesión. Coloca cerca un bloque de trabajo.'); return; } g.ui.openTrade(e); return; }
      if (e.type === 'sheep' && name === 'shears') { if (e.shear()) { this.damageHeld(); g.sfx('shear'); } return; }
      if (e.type === 'cow' && name === 'bucket') { this.replaceHeld(I.milk_bucket); return; }
      if (e.info.tameWith?.includes(name) && !e.tamed) {
        this.consumeHeld();
        if (Math.random() < 0.33) { e.tamed = true; e.owner = this; e.persistent = true; g.chat('¡Lo has domesticado!'); g.particles?.burst(e.pos.x, e.pos.y + 1, e.pos.z, 0xff6080); } return;
      }
      if (e.tamed && e.owner === this && (e.type === 'cat' || e.type === 'parrot') && !it) { e.sitting = !e.sitting; return; }
      if (e.type === 'ash_goblin' && name === 'gold_ingot' && !e.angry && !(e.bartering > 0)) { this.consumeHeld(); e.bartering = 3; g.sfx('equip'); return; }
      if (e.type === 'wolf' && name === 'bone' && !e.tamed) {
        this.consumeHeld();
        if (Math.random() < 0.33) { e.tamed = true; e.owner = this; e.angry = false; e.target = null; g.chat('¡Has domesticado un lobo!'); } return;
      }
      if (e.type === 'wolf' && e.tamed && !it) { e.sitting = !e.sitting; return; }
      if ((e.type === 'horse' || e.type === 'pig') && name === 'saddle' && !e.saddled && !e.baby) { e.saddled = true; this.consumeHeld(); g.sfx('equip'); return; }
      if (e.type === 'horse' && !e.baby && !this.sneaking && !(e.info.food?.includes(name))) {
        if (!e.tamed) { this.mount(e); e.tameTries = (e.tameTries ?? 0) + 1; if (Math.random() < 0.15 * e.tameTries) { e.tamed = true; g.chat('¡Has domado un caballo!'); g.particles?.burst(e.pos.x, e.pos.y + 2, e.pos.z, 0xff6080); } else { setTimeout(() => { if (this.vehicle === e) { this.dismount(); g.sfx('hurt_mob'); } }, 1500); } return; }
        this.mount(e); return;
      }
      if (e.type === 'pig' && e.saddled && !this.sneaking) { this.mount(e); return; }
      if (e.info.food && name && e.info.food.includes(name)) {
        if (e.baby) { e.growTimer -= 30; this.consumeHeld(); return; }
        if (e.breedCooldown <= 0 && e.love <= 0) { e.love = 30; this.consumeHeld(); g.sfx('eat'); return; }
      }
      if (it?.spawnEgg) { g.spawnMob(it.spawnEgg, e.pos.x, e.pos.y, e.pos.z, { baby: true }); this.consumeHeld(); return; }
    }

    const hit = p?.block;
    // interactive blocks
    if (hit && !this.sneaking) {
      const id = hit.id;
      const k = `${hit.x},${hit.y},${hit.z}`;
      if (id === B.crafting_table) { g.ui.open('crafting'); return; }
      if (id === B.furnace || id === B.lit_furnace) { g.ui.open('furnace', g.getTile(hit.x, hit.y, hit.z, 'furnace'), k); return; }
      if (id === B.chest || id === B.barrel) { g.ui.open('chest', g.getTile(hit.x, hit.y, hit.z, 'chest'), k); return; }
      if (id === B.smoker || id === B.lit_smoker || id === B.blast_furnace || id === B.lit_blast_furnace) {
        const t = g.getTile(hit.x, hit.y, hit.z, 'furnace'); t.kind = id === B.smoker || id === B.lit_smoker ? 'smoker' : 'blast';
        g.ui.open('furnace', t, k); return;
      }
      if (id === B.brewing_stand) { g.ui.open('brewing', g.getTile(hit.x, hit.y, hit.z, 'brewing'), k); return; }
      if (id === B.enchanting_table) { g.ui.open('enchanting', { x: hit.x, y: hit.y, z: hit.z }); return; }
      if (id === B.anvil) { g.ui.open('anvil'); return; }
      if (id === B.grindstone) { g.ui.open('grindstone'); return; }
      if (id === B.smithing_table) { g.ui.open('smithing'); return; }
      if (id === B.stonecutter) { g.ui.open('stonecutter'); return; }
      if (id === B.cauldron) {
        const m = w.getMeta(hit.x, hit.y, hit.z);
        if (it?.name === 'water_bucket') { w.setBlock(hit.x, hit.y, hit.z, B.cauldron, 3); if (this.mode !== 'creative') this.inventory[this.selected] = { id: I.bucket, count: 1, dmg: 0 }; g.sfx('bucket'); g.ui.refresh(); return; }
        if (it?.name === 'bucket' && m === 3) { w.setBlock(hit.x, hit.y, hit.z, B.cauldron, 0); this.replaceHeld(I.water_bucket); g.sfx('bucket'); return; }
        if (it?.name === 'potion' && held.data?.potion === 'water' && m < 3) { w.setBlock(hit.x, hit.y, hit.z, B.cauldron, m + 1); this.replaceHeld(I.glass_bottle); g.sfx('bucket'); return; }
        if (it?.name?.startsWith('leather_') && m > 0 && held.data?.color) { delete held.data.color; w.setBlock(hit.x, hit.y, hit.z, B.cauldron, m - 1); g.ui.refresh(); return; }
      }
      if (id === B.composter) {
        const m = w.getMeta(hit.x, hit.y, hit.z);
        if (m >= 7) { w.setBlock(hit.x, hit.y, hit.z, B.composter, 0); g.spawnItem(hit.x + 0.5, hit.y + 1, hit.z + 0.5, { id: I.bone_meal, count: 1 }); g.sfx('dig:grass'); return; }
        const cn = it?.name ?? '';
        const compost = { [cn]: /_leaves$|_sapling$|seeds$|^(seagrass|kelp|moss_carpet|hanging_roots|short_grass|glow_berries|sweet_berries|pink_petals)$/.test(cn) ? 0.3 : /^(vine|cactus|dried_kelp_block|tall_grass|nether_sprouts|weeping_vines|twisting_vines)$/.test(cn) ? 0.5 : /tulip|azalea$|^(beetroot|cocoa_beans|fern|lily_pad|moss_block|sea_pickle|sunflower|lilac|rose_bush|peony|cornflower|allium|blue_orchid|azure_bluet|oxeye_daisy|lily_of_the_valley|wither_rose|brown_mushroom|red_mushroom|nether_wart|spore_blossom|big_dripleaf)$/.test(cn) ? 0.65 : cn === 'cake' ? 1 : undefined,  wheat_seeds: 0.3, short_grass: 0.3, oak_leaves: 0.3, spruce_leaves: 0.3, birch_leaves: 0.3, jungle_leaves: 0.3, acacia_leaves: 0.3, oak_sapling: 0.3, spruce_sapling: 0.3, birch_sapling: 0.3, sugar_cane: 0.5, cactus: 0.5, melon_slice: 0.5, wheat: 0.65, carrot: 0.65, potato: 0.65, apple: 0.65, pumpkin: 0.65, melon: 0.65, dandelion: 0.65, poppy: 0.65, bread: 0.85, baked_potato: 0.85, cookie: 0.85, hay_block: 0.85 };
        const chance = it && compost[it.name];
        if (chance) { this.consumeHeld(); if (Math.random() < chance) w.setBlock(hit.x, hit.y, hit.z, B.composter, Math.min(7, m + 1)); g.sfx('dig:grass'); g.particles?.burst(hit.x + 0.5, hit.y + 1, hit.z + 0.5, 0x8aa040); return; }
      }
      if (id === B.bed) { g.sleep(hit); return; }
      if (useBlock(this, hit, it, held, SMELTING)) { this.swing = 1; return; }
      if (id === B.lever) { w.setBlock(hit.x, hit.y, hit.z, id, w.getMeta(hit.x, hit.y, hit.z) ^ 8); g.sfx('click'); return; }
      if (id === B.stone_button || id === B.oak_button) {
        const m = w.getMeta(hit.x, hit.y, hit.z);
        if (!(m & 8)) { w.setBlock(hit.x, hit.y, hit.z, id, m | 8); g.sfx('click'); g.redstone.schedule(id === B.stone_button ? 20 : 30, () => { if (w.getBlock(hit.x, hit.y, hit.z) === id) w.setBlock(hit.x, hit.y, hit.z, id, w.getMeta(hit.x, hit.y, hit.z) & 7); g.sfx('click'); }); }
        return;
      }
      if (id === B.repeater || id === B.powered_repeater) { const m = w.getMeta(hit.x, hit.y, hit.z); w.setBlock(hit.x, hit.y, hit.z, id, (m & 3) | ((((m >> 2) + 1) & 3) << 2)); g.sfx('click'); return; }
      if (id === B.comparator) { w.setBlock(hit.x, hit.y, hit.z, id, w.getMeta(hit.x, hit.y, hit.z) ^ 4); g.sfx('click'); return; }
      if (id === B.note_block) { const m = (w.getMeta(hit.x, hit.y, hit.z) + 1) % 25; w.setBlock(hit.x, hit.y, hit.z, id, m, { redstone: true }); g.playNote(hit.x, hit.y, hit.z, m); return; }
      if (id === B.dispenser || id === B.dropper) { g.ui.open('container', { title: id === B.dispenser ? 'Dispensador' : 'Soltador', cols: 3, tile: g.getTile(hit.x, hit.y, hit.z, 'dispenser') }); return; }
      if (id === B.hopper) { g.ui.open('container', { title: 'Tolva', cols: 5, tile: g.getTile(hit.x, hit.y, hit.z, 'hopper') }); return; }
      if (id === B.tnt && (it?.name === 'flint_and_steel')) { w.setBlock(hit.x, hit.y, hit.z, 0); g.addEntity(new PrimedTNT(g, hit.x, hit.y, hit.z)); this.damageHeld(); return; }
      if (id === B.end_portal_frame && it?.name === 'ender_eye') {
        w.setBlock(hit.x, hit.y, hit.z, B.end_portal_frame_eye, w.getMeta(hit.x, hit.y, hit.z));
        this.consumeHeld(); g.sfx('portal');
        g.checkEndPortal(hit.x, hit.y, hit.z);
        return;
      }
    }
    if (!it) return;

    // food
    if (it.kind === 'potion' && !it.splash) { this.using = { kind: 'eat', time: 0, dur: 1.6, drink: true }; return; }
    if (it.kind === 'potion' && it.splash) {
      const dir = this.lookDir();
      const pr = new Projectile(g, 'splash', this.eyePos().addScaledVector(dir, 0.4), dir.multiplyScalar(20).add(new THREE.Vector3(0, 3, 0)), this);
      pr.potion = held.data?.potion ?? 'water';
      g.addEntity(pr); this.consumeHeld(); this.swing = 1; g.sfx('throw');
      return;
    }
    if (it.name === 'experience_bottle') {
      const dir = this.lookDir();
      const pr = new Projectile(g, 'xp_bottle', this.eyePos().addScaledVector(dir, 0.4), dir.multiplyScalar(18).add(new THREE.Vector3(0, 3, 0)), this);
      g.addEntity(pr); this.consumeHeld(); this.swing = 1; g.sfx('throw');
      return;
    }
    if (it.name === 'glass_bottle') {
      const fh = w.raycast(this.eyePos(), this.lookDir(), 5, true);
      if (fh && fh.id === B.water) { this.replaceHeldStack({ id: I.potion, count: 1, dmg: 0, data: { potion: 'water' } }); g.sfx('bucket'); }
      else if (fh && fh.id === B.cauldron && w.getMeta(fh.x, fh.y, fh.z) > 0) { w.setBlock(fh.x, fh.y, fh.z, B.cauldron, w.getMeta(fh.x, fh.y, fh.z) - 1); this.replaceHeldStack({ id: I.potion, count: 1, dmg: 0, data: { potion: 'water' } }); g.sfx('bucket'); }
      return;
    }
    if (it.food) {
      if (this.food < 20 || this.mode === 'creative' || it.name === 'golden_apple' || it.milk) { this.using = { kind: 'eat', time: 0, dur: it.name === 'dried_kelp' ? 0.8 : 1.6 }; }
      return;
    }
    if (it.toolType === 'bow') {
      if (this.mode === 'creative' || this.countItem(I.arrow) > 0) this.using = { kind: 'bow', time: 0 };
      return;
    }
    if (it.armor != null) {
      const slot = it.slot;
      const prev = this.armor[slot];
      this.armor[slot] = held;
      this.inventory[this.selected] = prev;
      g.sfx('equip'); g.ui.refresh();
      return;
    }
    if (it.toolType === 'shield') { this.using = { kind: 'block', time: 0 }; return; }
    if (it.toolType === 'trident') { this.using = { kind: 'trident', time: 0 }; return; }
    if (it.name === 'spyglass') { this.using = { kind: 'spy', time: 0 }; g.sfx('equip'); return; }
    if (it.toolType === 'crossbow') {
      if (held.data?.loaded) {
        const dir = this.lookDir();
        const pr = new Projectile(g, 'arrow', this.eyePos().addScaledVector(dir, 0.3), dir.multiplyScalar(68), this);
        pr.power = 1.35 * (1 + 0.25 * enchLevel(held, 'power'));
        g.addEntity(pr); delete held.data.loaded; if (!Object.keys(held.data).length) delete held.data; this.damageHeld(); g.sfx('bow'); this.placeCooldown = 0.35; g.ui.refresh();
      } else if (this.mode === 'creative' || this.countItem(I.arrow) > 0) this.using = { kind: 'crossbow', time: 0 };
      return;
    }
    const throwable = { snowball: 'snowball', egg: 'egg', ender_pearl: 'ender_pearl', wind_charge: 'wind_charge' }[it.name];
    if (throwable) {
      const dir = this.lookDir();
      const pr = new Projectile(g, throwable, this.eyePos().addScaledVector(dir, 0.4), dir.multiplyScalar(30), this);
      g.addEntity(pr); this.consumeHeld(); this.swing = 1; g.sfx('throw');
      return;
    }
    if (it.name === 'recovery_compass' || it.name === 'compass') {
      const t = it.name === 'compass' ? g.worldSpawn : this.deathPoint?.dim === g.dim ? this.deathPoint : null;
      if (!t) { g.chat(it.name === 'compass' ? 'La brújula gira sin rumbo.' : 'La brújula de recuperación no encuentra tu última muerte aquí.'); return; }
      const dx = t.x - this.pos.x, dz = t.z - this.pos.z, dirs = ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'];
      g.chat(`${it.name === 'compass' ? 'Punto de aparición' : 'Última muerte'}: ${Math.round(Math.hypot(dx, dz))} bloques al ${dirs[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) & 7]}.`); return;
    }
    if (it.name === 'ender_eye' && !hit) {
      if (g.dim !== 'overworld') return;
      const s = w.gen.stronghold;
      const pr = new Projectile(g, 'eye', this.eyePos(), new THREE.Vector3(), this);
      pr.target = s; g.addEntity(pr); this.consumeHeld(); g.sfx('throw');
      return;
    }
    if (it.spawnEgg && hit) {
      const [fx, fy, fz] = hit.face;
      g.spawnMob(it.spawnEgg, hit.x + fx + 0.5, hit.y + fy, hit.z + fz + 0.5);
      this.consumeHeld();
      return;
    }
    // buckets
    if (it.name === 'bucket') {
      const fh = w.raycast(this.eyePos(), this.lookDir(), 5, true);
      if (fh && (fh.id === B.water || fh.id === B.lava) && w.getMeta(fh.x, fh.y, fh.z) === 0) {
        w.setBlock(fh.x, fh.y, fh.z, 0);
        this.replaceHeld(fh.id === B.water ? I.water_bucket : I.lava_bucket);
        g.sfx('bucket');
      }
      return;
    }
    if ((it.name === 'water_bucket' || it.name === 'lava_bucket') && hit) {
      const tgt = this.placeTarget(hit);
      if (!tgt) return;
      if (it.name === 'water_bucket' && g.dim === 'nether') { g.sfx('fizz'); this.replaceHeld(I.bucket); return; }
      w.setBlock(tgt.x, tgt.y, tgt.z, it.name === 'water_bucket' ? B.water : B.lava, 0);
      if (this.mode !== 'creative') this.inventory[this.selected] = { id: I.bucket, count: 1, dmg: 0 };
      g.sfx('bucket'); g.ui.refresh();
      return;
    }
    if (!hit) return;
    const id = hit.id;
    if (useItemOn(this, hit, it, held)) return;
    // tools on blocks
    if (it.toolType === 'hoe' && (id === B.grass_block || id === B.dirt) && !w.getBlock(hit.x, hit.y + 1, hit.z)) {
      w.setBlock(hit.x, hit.y, hit.z, B.farmland); this.damageHeld(); g.sfx('dig:grass'); this.swing = 1; return;
    }
    if (it.toolType === 'shovel' && id === B.grass_block && !w.getBlock(hit.x, hit.y + 1, hit.z)) { w.setBlock(hit.x, hit.y, hit.z, B.podzol); this.damageHeld(); return; }
    if (it.toolType === 'fns') {
      if (id === B.obsidian && g.tryLightPortal(hit)) { this.damageHeld(); g.sfx('ignite'); return; }
      const t = this.placeTarget(hit);
      if (t) { w.setBlock(t.x, t.y, t.z, B.fire); this.damageHeld(); g.sfx('ignite'); if (w.getBlock(t.x, t.y - 1, t.z) === B.obsidian) g.tryLightPortal({ x: t.x, y: t.y - 1, z: t.z, face: [0, 1, 0] }); }
      return;
    }
    if (it.name === 'bone_meal') {
      if (boneMeal(this, hit)) return;
      if (id >= B.wheat_0 && id <= B.potatoes_7) {
        const stage = (id - B.wheat_0) % 8;
        w.setBlock(hit.x, hit.y, hit.z, id - stage + Math.min(7, stage + 2 + ((Math.random() * 3) | 0)));
        this.consumeHeld(); g.particles?.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, 0x60ff60); return;
      }
      if (id === B.grass_block) {
        for (let i = 0; i < 24; i++) {
          const x = hit.x + ((Math.random() * 7) | 0) - 3, z = hit.z + ((Math.random() * 7) | 0) - 3;
          if (w.getBlock(x, hit.y, z) === B.grass_block && !w.getBlock(x, hit.y + 1, z)) w.setBlock(x, hit.y + 1, z, Math.random() < 0.85 ? B.short_grass : [B.dandelion, B.poppy][(Math.random() * 2) | 0]);
        }
        this.consumeHeld(); return;
      }
    }
    // seeds / crops
    if (it.name === 'wither_skeleton_skull' && (id === B.soul_sand || id === B.soul_soil) && hit.face[1] === 1) {
      if (this.countItem(I.wither_skeleton_skull) < 3 && this.mode !== 'creative') { g.chat('Necesitas 3 cráneos calcinados sobre una T de arena de almas.'); return; }
      const isSoul = (bx, by, bz) => [B.soul_sand, B.soul_soil].includes(w.getBlock(bx, by, bz));
      for (const [ax, az] of [[1, 0], [0, 1]]) {
        for (const c of [0, 1, -1]) {
          const cx = hit.x - ax * c, cz = hit.z - az * c, cy = hit.y;
          if (isSoul(cx, cy, cz) && isSoul(cx + ax, cy, cz + az) && isSoul(cx - ax, cy, cz - az) && isSoul(cx, cy - 1, cz)) {
            for (const [bx, by, bz] of [[cx, cy, cz], [cx + ax, cy, cz + az], [cx - ax, cy, cz - az], [cx, cy - 1, cz]]) w.setBlock(bx, by, bz, 0);
            if (this.mode !== 'creative') this.takeItem(I.wither_skeleton_skull, 3);
            g.spawnMob('ash_colossus', cx + 0.5, cy, cz + 0.5);
            g.explode(cx + 0.5, cy + 1, cz + 0.5, 3, false);
            g.chat('¡El Coloso de ceniza ha despertado!'); g.sfx('dragon');
            return;
          }
        }
      }
      g.chat('La estructura no es correcta: 4 bloques de arena de almas en forma de T.');
      return;
    }
    if (it.name === 'nether_wart' && id === B.soul_sand && hit.face[1] === 1 && !w.getBlock(hit.x, hit.y + 1, hit.z)) { w.setBlock(hit.x, hit.y + 1, hit.z, B.nether_wart_0); this.consumeHeld(); return; }
    const crop = { wheat_seeds: B.wheat_0, carrot: B.carrots_0, potato: B.potatoes_0 }[it.name];
    if (crop != null) {
      if ((id === B.farmland || id === B.farmland_wet) && hit.face[1] === 1 && !w.getBlock(hit.x, hit.y + 1, hit.z)) { w.setBlock(hit.x, hit.y + 1, hit.z, crop); this.consumeHeld(); g.sfx('dig:grass'); }
      return;
    }
    // place block
    if (it.name === 'redstone') { this.placeBlock(hit, B.redstone_wire); return; }
    if (it.block != null) this.placeBlock(hit, it.block);
  }

  placeTarget(hit) {
    const w = this.world;
    const cur = BLOCKS[hit.id];
    if (cur.replaceable && hit.id !== B.water && hit.id !== B.lava) return { x: hit.x, y: hit.y, z: hit.z };
    const [fx, fy, fz] = hit.face;
    const x = hit.x + fx, y = hit.y + fy, z = hit.z + fz;
    const t = w.getBlock(x, y, z);
    if (t && !BLOCKS[t].replaceable) return null;
    return { x, y, z };
  }

  placeBlock(hit, id) {
    const w = this.world, g = this.game;
    const b = BLOCKS[id];
    const eye = this.eyePos(), dir = this.lookDir();
    const hitPoint = eye.clone().addScaledVector(dir, hit.dist ?? 0);
    const fracY = hitPoint.y - Math.floor(hitPoint.y);
    // slab on matching slab -> double slab (full base block)
    if (b.shape === 'slab' && hit.id === id) {
      const m = w.getMeta(hit.x, hit.y, hit.z);
      if ((hit.face[1] === 1 && !(m & 1)) || (hit.face[1] === -1 && (m & 1))) {
        if (this.blocked([[hit.x, hit.y, hit.z, [[0, 0, 0, 1, 1, 1]]]])) return;
        w.setBlock(hit.x, hit.y, hit.z, B[b.base]); this.consumeHeld(); this.swing = 1; g.sfx('place:' + b.sound); return;
      }
    }
    const tgt = this.placeTarget(hit);
    if (!tgt) return;
    const { x, y, z } = tgt;
    if (y < w.minY || y >= (this.game.dim === 'nether' ? 127 : CH)) return;
    if (b.shape === 'slab' && w.getBlock(x, y, z) === id) {
      if (this.blocked([[x, y, z, [[0, 0, 0, 1, 1, 1]]]])) return;
      w.setBlock(x, y, z, B[b.base]); this.consumeHeld(); this.swing = 1; g.sfx('place:' + b.sound); return;
    }
    // support rules
    const below = w.getBlock(x, y - 1, z);
    if (b.render === 'cross' && id !== B.cobweb) {
      const ok = hasOwnSupport(b) || plantOK(w, x, y, z, id) || (id === B.sugar_cane && (below === B.red_sand || below === B.mud || below === B.moss_block)) || (id === B.sugar_cane ? (below === B.sugar_cane || below === B.grass_block || below === B.dirt || below === B.sand)
        : (below === B.grass_block || below === B.dirt || below === B.podzol || below === B.farmland || below === B.farmland_wet || ((id === B.brown_mushroom || id === B.red_mushroom) && SOLID[below]) || (id === B.dead_bush && (below === B.sand || below === B.red_sand))));
      if (!ok) return;
    }
    if (id === B.cactus && below !== B.sand && below !== B.cactus && below !== B.red_sand) return;
    // metadata
    const own = placeMeta(this, b, x, y, z, hit, fracY);
    if (own === null) return;
    let meta = 0;
    const [fx, fy, fz] = hit.face;
    if (b.orient) meta = this.facingMeta();
    if (b.shape === 'slab') meta = fy === -1 || (fy === 0 && fracY > 0.5) ? 1 : 0;
    if (b.shape === 'stairs') { meta = (4 - meta) & 3; if (fy === -1 || (fy === 0 && fracY > 0.5)) meta |= 4; }
    if (b.shape === 'torch') {
      if (fy === 1 || (!fx && !fz)) { if (!SOLID[below]) return; meta = 0; }
      else {
        meta = fz === 1 ? 3 : fz === -1 ? 1 : fx === 1 ? 2 : 4;
        if (!SOLID[w.getBlock(x - fx, y, z - fz)]) return;
      }
    }
    if (id === B.ladder) { if (fx || fz) meta = fz === 1 ? 2 : fz === -1 ? 0 : fx === 1 ? 3 : 1; }
    if (b.shape === 'lever' || b.shape === 'button') {
      if (fy === 1) { if (!SOLID[below]) return; meta = 0; }
      else if (fy === -1) { if (!SOLID[w.getBlock(x, y + 1, z)]) return; meta = 5; }
      else { meta = fz === 1 ? 3 : fz === -1 ? 1 : fx === 1 ? 2 : 4; if (!SOLID[w.getBlock(x - fx, y, z - fz)]) return; }
    }
    if ((b.shape === 'plate' || b.shape === 'rail' || id === B.redstone_wire || id === B.repeater || id === B.comparator) && !SOLID[below]) return;
    if (b.facing6) {
      const d = this.lookDir();
      if (d.y > 0.75) meta = 0; else if (d.y < -0.75) meta = 1;
      else if (Math.abs(d.x) > Math.abs(d.z)) meta = d.x > 0 ? 4 : 5; else meta = d.z > 0 ? 2 : 3;
    }
    if (id === B.hopper) meta = fy !== 0 ? 0 : fz === 1 ? 3 : fz === -1 ? 1 : fx === 1 ? 2 : 4;
    if (own !== undefined) meta = own;
    // two-block structures
    let extra = null;
    if (b.shape === 'door') {
      const up = w.getBlock(x, y + 1, z);
      if (y + 1 >= CH || (up && !BLOCKS[up].replaceable) || !SOLID[below]) return;
      meta = (4 - this.facingMeta()) & 3;
      extra = { x, y: y + 1, z, meta: meta | 4 };
    }
    if (b.shape === 'bed') {
      const d = this.lookDir();
      let hx = 0, hz = 0;
      if (Math.abs(d.x) > Math.abs(d.z)) hx = Math.sign(d.x); else hz = Math.sign(d.z);
      const hid = w.getBlock(x + hx, y, z + hz);
      if ((hid && !BLOCKS[hid].replaceable) || !SOLID[below] || !SOLID[w.getBlock(x + hx, y - 1, z + hz)]) return;
      meta = this.facingMeta();
      extra = { x: x + hx, y, z: z + hz, meta: meta | 4 };
    }
    // collision with entities (both halves of doors and beds)
    if (b.solid) {
      const boxesFor = (bx, by, bz, m) => {
        const get = (dx, dy, dz) => w.getBlock(bx + dx, by + dy, bz + dz);
        let boxes = shapeBoxes(b, m, get);
        if (b.orient && b.box && !b.shape) boxes = boxes.map((q) => rotateBox(q, m & 3));
        return [bx, by, bz, boxes];
      };
      const parts = [boxesFor(x, y, z, meta)];
      if (extra) parts.push(boxesFor(extra.x, extra.y, extra.z, extra.meta));
      if (this.blocked(parts)) return;
    }
    w.setBlock(x, y, z, id, meta, extra || b.tall ? { noUpdate: true } : {}); // the other half does not exist yet
    if (isRail(id)) { shapeRail(w, x, y, z); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const dy of [-1, 0, 1]) shapeRail(w, x + dx, y + dy, z + dz); }
    if (extra) { w.setBlock(extra.x, extra.y, extra.z, id, extra.meta, { noUpdate: true }); }
    afterPlace(this, x, y, z, id, meta, this.heldItem());
    this.consumeHeld();
    this.swing = 1;
    g.stats.placed++;
    g.sfx('place:' + b.sound);
    if (id === B.pumpkin || id === B.jack_o_lantern) g.checkGolem(x, y, z);
  }

  // true if the player (unless spectating) or a living mob overlaps any of the given boxes
  // parts: [[x, y, z, boxes(local 0..1)], ...]
  blocked(parts) {
    const overlaps = (e) => {
      const hw = e.w / 2;
      return parts.some(([x, y, z, boxes]) => boxes.some((bb) => e.pos.x + hw > x + bb[0] && e.pos.x - hw < x + bb[3] && e.pos.y + e.h > y + bb[1] && e.pos.y < y + bb[4] && e.pos.z + hw > z + bb[2] && e.pos.z - hw < z + bb[5]));
    };
    if (this.mode !== 'spectator' && overlaps(this)) return true;
    return this.game.entities.some((e) => e instanceof Mob && !e.dead && overlaps(e));
  }

  facingMeta() {
    // block front faces the player: player looks along -z when yaw=0 => block front faces +z (south) => meta 0
    let a = this.yaw % (Math.PI * 2); if (a < 0) a += Math.PI * 2;
    const q = Math.round(a / (Math.PI / 2)) & 3;
    return [0, 3, 2, 1][q];
  }

  // continuous use (eating / bow)
  updateUse(dt, holding) {
    if (!this.using) return;
    const held = this.heldItem();
    const it = held ? ITEMS[held.id] : null;
    if (!it) { this.using = null; return; }
    this.using.time += dt;
    if (this.using.kind === 'eat') {
      if (!holding) { this.using = null; return; }
      if (Math.floor(this.using.time * 5) !== Math.floor((this.using.time - dt) * 5)) this.game.sfx('eat');
      if (this.using.time >= this.using.dur) {
        if (it.milk) { this.clearEffects(); this.replaceHeld(I.bucket); this.using = null; return; }
        if (this.using.drink) {
          for (const ef of potionEffects(held.data?.potion)) this.addEffect(ef.e, ef.t, ef.a);
          this.replaceHeld(I.glass_bottle); this.game.sfx('burp'); this.using = null; this.game.ui.refresh(); return;
        }
        this.eat(it.food[0], it.food[1]);
        if (it.name === 'golden_apple') { this.addEffect('regeneration', 5, 1); this.addEffect('absorption', 120, 0); }
        if (it.name === 'enchanted_golden_apple') { this.addEffect('regeneration', 20, 1); this.addEffect('absorption', 120, 3); this.addEffect('resistance', 300, 0); this.addEffect('fire_resistance', 300, 0); }
        if (it.name === 'rotten_flesh' && Math.random() < 0.8) this.addEffect('hunger', 30, 0);
        if (it.name === 'spider_eye') this.addEffect('poison', 5, 0);
        if (it.name === 'pufferfish') { this.addEffect('hunger', 15, 2); this.addEffect('poison', 60, 1); }
        if (it.name === 'chicken' && Math.random() < 0.3) this.addEffect('hunger', 30, 0);
        if (it.name === 'poisonous_potato' && Math.random() < 0.6) this.addEffect('poison', 5, 0);
        if (['mushroom_stew', 'beetroot_soup', 'rabbit_stew'].includes(it.name)) this.replaceHeld(I.bowl); else this.consumeHeld();
        this.game.sfx('burp');
        this.using = null;
        this.game.ui.refresh();
      }
    } else if (this.using.kind === 'block' || this.using.kind === 'spy') {
      if (!holding) this.using = null;
    } else if (this.using.kind === 'crossbow') {
      if (!holding) { this.using = null; return; }
      if (this.using.time >= 1.1) { this.using = null; if (this.mode !== 'creative') this.takeItem(I.arrow, 1); held.data = { ...held.data, loaded: 1 }; this.game.sfx('click'); this.placeCooldown = 0.4; this.game.ui.refresh(); }
    } else if (this.using.kind === 'trident') {
      if (holding) return;
      const t = this.using.time; this.using = null;
      if (t < 0.4) return;
      const dir = this.lookDir();
      const pr = new Projectile(this.game, 'trident', this.eyePos().addScaledVector(dir, 0.4), dir.multiplyScalar(46), this);
      this.damageHeld();
      const s = this.heldItem();
      if (s) { pr.stack = copyStack(s, 1); if (this.mode !== 'creative') this.inventory[this.selected] = null; }
      this.game.addEntity(pr); this.swing = 1; this.game.sfx('throw'); this.game.ui.refresh();
    } else if (this.using.kind === 'bow') {
      if (!holding) {
        const charge = Math.min(1, this.using.time / 1);
        this.using = null;
        if (charge < 0.1) return;
        if (this.mode !== 'creative' && !enchLevel(held, 'infinity')) this.takeItem(I.arrow, 1);
        const dir = this.lookDir();
        const pr = new Projectile(this.game, 'arrow', this.eyePos().addScaledVector(dir, 0.3), dir.multiplyScalar(60 * charge), this);
        pr.power = (charge >= 1 ? 1.5 : 1) * (1 + 0.25 * enchLevel(held, 'power'));
        pr.punch = enchLevel(held, 'punch');
        pr.flame = enchLevel(held, 'flame') > 0;
        if (enchLevel(held, 'infinity')) pr.pickup = false, pr.noPickup = true;
        this.game.addEntity(pr);
        this.damageHeld();
        this.game.sfx('bow');
      }
    }
  }
}

function hitBlock(p) { return !!p?.block; }
