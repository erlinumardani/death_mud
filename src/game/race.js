// Race simulation: driving, weapons, supply crates and computer drivers. Pure logic, fixed time step.
import { SURFACES } from './tracks.js';
import { stageOf } from './damage.js';

export const DT = 1 / 60;
const GRAVITY = 30;
const CAR_R = 1.4;
const CAR_OFFSETS = [-1.05, 1.05];
const ITEM_REACH = CAR_R + 1.15; // from the car's centre line to an item it touches
const GUN_INTERVAL = 0.11;
const BULLET_SPEED = 95;
export const RESPAWN = 30; // seconds until a supply crate stands on the track again
export const MAX_MISSILES = 8;
const PICKUP_KINDS = ['ammo', 'turbo', 'cash', 'repair', 'ammo', 'missile', 'cash', 'turbo', 'mines'];
const LOOT = ['cash', 'ammo', 'cash', 'repair', 'turbo'];

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const angle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Race {
  // entrants: { id, name, player, stats, hp, mines, missiles, spikes, rocket, skill, aggression }
  constructor({ track, entrants, laps = 3, random = Math.random }) {
    this.track = track;
    this.laps = laps;
    this.random = random;
    this.time = 0;
    this.countdown = 3.6;
    this.events = [];
    this.bullets = [];
    this.mines = [];
    this.missiles = [];
    this.drums = track.drums.map((d) => ({ ...d, hp: 3, fuse: 0, by: null, dead: false }));
    this.finishers = [];
    this.wrecks = [];
    this.over = false;
    this.cars = entrants.map((e, i) => this.createCar(e, i));
    this.player = this.cars.find((c) => c.player) ?? null;
    this.pickups = this.createPickups();
    this.rank();
  }

  createCar(e, i) {
    const s = -5 - i * 3.4;
    const p = this.track.place(s, i % 2 ? 3.6 : -3.6);
    return {
      ...e, x: p.x, z: p.z, h: p.h, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, ground: 0, air: false,
      px: p.x, pz: p.z, ph: p.h, py: 0,
      s: this.track.wrap(s), lat: 0, prog: s, lap: 0, place: i + 1, surface: 'road',
      hp: e.hp ?? 100, stage: stageOf(e.hp ?? 100), ammo: 100, turbo: 60, mines: e.mines ?? 0, missiles: e.missiles ?? 0, cash: 0, kills: 0,
      gunT: 0, mineT: 0, missileT: 0, boosting: false, lastHit: null, lastHitT: 0, dead: false, finished: false,
      stuckT: 0, lostT: 0, wrongT: 0, wrongWay: false, slide: 0, speed: 0,
      ai: { lane: (this.random() - 0.5) * 7, laneT: 0, reverseT: 0, fireT: 0, burst: 0 },
      input: { gas: 0, brake: 0, steer: 0, fire: false, turbo: false, mine: false, missile: false },
    };
  }

  createPickups() {
    const { track } = this;
    const count = Math.round(track.length / 38);
    // Ends short of the starting grid
    return Array.from({ length: count }, (_, i) => {
      const s = ((i + 0.5) / count) * (track.n - 18);
      const lat = [-4.6, 4.6, 0][i % 3];
      const { x, z } = track.place(s, lat);
      return { kind: PICKUP_KINDS[i % PICKUP_KINDS.length], x, z, s, lat, y: track.heightAt(s, lat), wait: 0 };
    });
  }

  emit(type, data) {
    this.events.push({ type, ...data });
  }

  step(input) {
    if (this.over) return;
    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown);
      this.countdown -= DT;
      const now = Math.ceil(this.countdown);
      if (now !== before && before <= 4) this.emit('count', { n: now });
      if (this.countdown > 0) return;
    }
    this.time += DT;
    for (const c of this.cars) {
      if (c.dead) continue;
      this.watchBody(c);
      if (c.player && input && !c.finished) Object.assign(c.input, input);
      else this.drive(c);
      this.moveCar(c);
      this.useWeapons(c);
    }
    this.collideCars();
    this.moveBullets();
    this.moveMissiles();
    this.checkMines();
    this.checkDrums();
    this.checkPickups();
    this.rank();
    this.checkEnd();
  }

  // Tells the view when a car slips into the next damage stage; repairs bring it back quietly
  watchBody(c) {
    const stage = stageOf(c.hp);
    while (c.stage < stage) {
      c.stage += 1;
      this.emit('break', { car: c, stage: c.stage, x: c.x, z: c.z, y: c.y });
    }
    c.stage = stage;
  }

  /* ---------- driving ---------- */

  moveCar(c) {
    const { track } = this;
    const { stats, input } = c;
    c.px = c.x; c.pz = c.z; c.ph = c.h; c.py = c.y;

    const loc = track.locate(c.x, c.z, c.s);
    c.prog += track.delta(loc.s, c.s);
    c.s = loc.s;
    c.lat = loc.lat;
    c.surface = track.surfaceAt(c.s, c.lat);
    const lap = Math.floor(c.prog / track.n) + 1;
    if (lap > c.lap) {
      c.lap = lap;
      if (lap > this.laps) this.finish(c);
      else if (lap > 1) this.emit('lap', { car: c, lap });
    }

    const sf = SURFACES[c.surface];
    const keep = 1 - (1 - sf.speed) * (1 - stats.offroad * 0.75);
    const grip = stats.grip * (1 - (1 - sf.grip) * (1 - stats.offroad * 0.45));
    let sin = Math.sin(c.h);
    let cos = Math.cos(c.h);
    let vf = c.vx * sin + c.vz * cos;
    let vr = -c.vx * cos + c.vz * sin;

    c.boosting = input.turbo && c.turbo > 0 && input.gas > 0 && !c.air;
    if (c.boosting) {
      c.turbo = Math.max(0, c.turbo - DT * 22);
      // Rocket fuel is stronger but cooks the engine
      if (c.rocket && c.hp > 12) c.hp -= DT * 2.2;
    }
    const hurt = 1 - 0.3 * (1 - c.hp / 100);
    const boost = c.boosting ? (c.rocket ? 1.5 : 1.32) : 1;
    const top = stats.vmax * hurt * keep * boost * (c.pace ?? 1);

    if (!c.air) {
      let force = -vf * 0.7;
      if (input.gas > 0) force = vf > top ? (top - vf) * 2.5 : stats.accel * boost * hurt * (1.15 - vf / top) * input.gas;
      if (input.brake > 0) force = vf > 0.5 ? -34 : -14 * (1 + vf / 9);
      vf += force * DT;
      vr *= Math.exp(-grip * DT);
      const bite = clamp(Math.abs(vf) / 7, 0, 1) * Math.sign(vf) * (1 - 0.3 * clamp(vf / 36, 0, 1));
      c.yaw += (-input.steer * 2.7 * bite - c.yaw) * Math.min(1, DT * (sf.grip < 0.4 ? 5 : 11));
    } else {
      c.yaw *= 1 - DT;
    }
    c.h += c.yaw * DT;
    c.vx = vf * sin - vr * cos;
    c.vz = vf * cos + vr * sin;
    c.x += c.vx * DT;
    c.z += c.vz * DT;
    c.speed = vf;
    c.slide = Math.abs(vr);

    // Height follows bumps; the car leaves the ground when the slope falls away
    const ground = track.heightAt(c.s, c.lat);
    c.vy -= GRAVITY * DT;
    c.y += c.vy * DT;
    if (c.y <= ground) {
      if (c.air && c.vy < -7) this.emit('land', { car: c, force: -c.vy });
      c.vy = clamp((ground - c.ground) / DT, 0, 14);
      c.y = ground;
      c.air = false;
    } else if (c.y > ground + 0.25) {
      if (!c.air) this.emit('jump', { car: c });
      c.air = true;
    }
    c.ground = ground;

    this.hitBarrier(c);
    this.watchTrouble(c);
  }

  hitBarrier(c) {
    const { track } = this;
    const near = track.locate(c.x, c.z);
    const over = Math.abs(near.lat) - (track.limit - 1.3);
    if (over > 0) {
      const side = Math.sign(near.lat);
      const nx = -near.node.tz * side;
      const nz = near.node.tx * side;
      this.bounce(c, nx, nz, over, 0.25);
    }
    for (const b of track.boulders) {
      const dx = b.x - c.x;
      const dz = b.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < b.r + CAR_R && c.y < b.r) this.bounce(c, dx / d, dz / d, b.r + CAR_R - d, 0.45, true);
    }
  }

  // Push the car out along (nx, nz), which points into the obstacle
  bounce(c, nx, nz, depth, spring, boulder = false) {
    c.x -= nx * depth;
    c.z -= nz * depth;
    const vn = c.vx * nx + c.vz * nz;
    if (vn <= 0) return;
    c.vx -= nx * vn * (1 + spring);
    c.vz -= nz * vn * (1 + spring);
    if (vn > 9) {
      this.damage(c, (vn - 9) * 0.55, null);
      this.emit('crash', { x: c.x + nx * 1.6, z: c.z + nz * 1.6, y: c.y, force: vn, car: c, boulder });
    }
  }

  watchTrouble(c) {
    const { track } = this;
    const node = track.nodes[Math.floor(c.s)];
    const along = c.vx * node.tx + c.vz * node.tz;
    c.wrongT = along < -4 ? c.wrongT + DT : 0;
    c.wrongWay = c.wrongT > 0.8;
    c.lostT = Math.abs(c.lat) > track.limit + 4 ? c.lostT + DT : 0;
    c.stuckT = Math.abs(c.speed) < 2 && (c.input.gas || c.input.brake) ? c.stuckT + DT : 0;
    if (c.lostT > 1.5 || (c.stuckT > 4 && !c.player)) this.respawn(c);
  }

  respawn(c) {
    const p = this.track.place(c.s, 0);
    Object.assign(c, {
      x: p.x, z: p.z, h: p.h, px: p.x, pz: p.z, ph: p.h, vx: 0, vz: 0, vy: 0, y: 0.8, py: 0.8,
      yaw: 0, stuckT: 0, lostT: 0, wrongT: 0,
    });
    c.ai.reverseT = 0;
    this.emit('respawn', { car: c });
  }

  collideCars() {
    const { cars } = this;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        if (a.dead || b.dead || Math.abs(a.y - b.y) > 1.7) continue;
        if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 30) continue;
        let hit = null;
        for (const p of CAR_OFFSETS) {
          for (const q of CAR_OFFSETS) {
            const dx = b.x + Math.sin(b.h) * q - a.x - Math.sin(a.h) * p;
            const dz = b.z + Math.cos(b.h) * q - a.z - Math.cos(a.h) * p;
            const d = Math.hypot(dx, dz) || 0.01;
            const depth = CAR_R * 2 - d;
            if (depth > 0 && (!hit || depth > hit.depth)) hit = { depth, nx: dx / d, nz: dz / d };
          }
        }
        if (hit) this.resolveCrash(a, b, hit);
      }
    }
  }

  resolveCrash(a, b, { depth, nx, nz }) {
    const ma = a.stats.mass;
    const mb = b.stats.mass;
    const share = mb / (ma + mb);
    a.x -= nx * depth * share;
    a.z -= nz * depth * share;
    b.x += nx * depth * (1 - share);
    b.z += nz * depth * (1 - share);
    const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (rel <= 0) return;
    const push = (rel * 1.35) / (1 / ma + 1 / mb);
    a.vx -= (push / ma) * nx;
    a.vz -= (push / ma) * nz;
    b.vx += (push / mb) * nx;
    b.vz += (push / mb) * nz;
    if (rel < 5) return;
    // Whoever drives into the contact takes less of the damage
    const drive = (c, sx) => Math.abs(Math.sin(c.h) * nx + Math.cos(c.h) * nz) * Math.max(0, (c.vx * nx + c.vz * nz) * sx);
    const aLeads = drive(a, 1) >= drive(b, -1);
    const base = (rel - 4) * 0.42;
    this.damage(a, base * (aLeads ? 0.45 : 1) * (b.spikes ? 2.6 : 1), b);
    this.damage(b, base * (aLeads ? 1 : 0.45) * (a.spikes ? 2.6 : 1), a);
    this.emit('crash', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: a.y, force: rel, cars: [a, b] });
  }

  /* ---------- weapons and pickups ---------- */

  useWeapons(c) {
    c.gunT -= DT;
    c.mineT -= DT;
    c.missileT -= DT;
    if (c.finished) return;
    const sin = Math.sin(c.h);
    const cos = Math.cos(c.h);
    if (c.input.fire && c.gunT <= 0 && c.ammo >= 1) {
      c.gunT = GUN_INTERVAL;
      c.ammo = Math.max(0, c.ammo - 1.3);
      const spread = (this.random() - 0.5) * 0.05;
      const side = (c.gunSide = -(c.gunSide ?? 1)) * 0.55;
      const x = c.x + sin * 2.3 - cos * side;
      const z = c.z + cos * 2.3 + sin * side;
      this.bullets.push({
        x, z, y: c.y + 0.9, owner: c, life: 0.42,
        vx: Math.sin(c.h + spread) * BULLET_SPEED, vz: Math.cos(c.h + spread) * BULLET_SPEED,
      });
      this.emit('shot', { car: c, x, z, y: c.y + 0.9 });
    }
    if (c.input.missile && c.missileT <= 0 && c.missiles > 0) {
      c.missileT = 0.9;
      c.missiles -= 1;
      const m = {
        x: c.x + sin * 2.4, z: c.z + cos * 2.4, y: c.y + 1.3, h: c.h, speed: Math.max(18, c.speed + 8), life: 2.6,
        owner: c, target: this.findTarget(c),
      };
      this.missiles.push(m);
      this.emit('launch', { car: c, x: m.x, z: m.z, y: m.y, h: m.h, target: m.target });
    }
    if (c.input.mine && c.mineT <= 0 && c.mines > 0 && !c.air) {
      c.mineT = 0.6;
      c.mines -= 1;
      this.mines.push({ x: c.x - sin * 3.2, z: c.z - cos * 3.2, y: c.y, s: c.s, lat: c.lat, owner: c, arm: 0.5 });
      this.emit('mine', { car: c });
    }
  }

  moveBullets() {
    const { track } = this;
    this.bullets = this.bullets.filter((b) => {
      b.life -= DT;
      b.x += b.vx * DT;
      b.z += b.vz * DT;
      for (const c of this.cars) {
        if (c === b.owner || c.dead || Math.abs(c.y + 0.8 - b.y) > 1.6) continue;
        if ((c.x - b.x) ** 2 + (c.z - b.z) ** 2 < 3.4) {
          this.damage(c, (b.owner.player ? 2.1 : 1) * b.owner.stats.gun, b.owner);
          this.emit('hit', { x: b.x, z: b.z, y: b.y, car: c });
          return false;
        }
      }
      if (track.boulders.some((r) => (r.x - b.x) ** 2 + (r.z - b.z) ** 2 < r.r * r.r)) {
        this.emit('hit', { x: b.x, z: b.z, y: b.y });
        return false;
      }
      const drum = this.drums.find((d) => !d.dead && (d.x - b.x) ** 2 + (d.z - b.z) ** 2 < 1.1);
      if (drum) {
        drum.hp -= 1;
        this.emit('hit', { x: b.x, z: b.z, y: b.y, drum });
        if (drum.hp <= 0) this.lightDrum(drum, b.owner, 0.01);
        return false;
      }
      if (b.life > 0) return true;
      this.emit('spent', { x: b.x, z: b.z, y: b.y });
      return false;
    });
  }

  // Nearest rival ahead, for the seeker head
  findTarget(c) {
    let best = null;
    let bestD = 52;
    for (const o of this.cars) {
      if (o === c || o.dead || o.finished || !this.inSights(c, o, 52, 0.55)) continue;
      const d = Math.hypot(o.x - c.x, o.z - c.z);
      if (d < bestD) {
        best = o;
        bestD = d;
      }
    }
    return best;
  }

  moveMissiles() {
    const { track } = this;
    this.missiles = this.missiles.filter((m) => {
      m.life -= DT;
      m.speed = Math.min(62, m.speed + 55 * DT);
      if (m.target && !m.target.dead) {
        const want = angle(Math.atan2(m.target.x - m.x, m.target.z - m.z) - m.h);
        m.h += clamp(want, -2.1 * DT, 2.1 * DT);
      }
      m.x += Math.sin(m.h) * m.speed * DT;
      m.z += Math.cos(m.h) * m.speed * DT;
      m.y += (1.1 - m.y) * DT * 3;
      const near = track.locate(m.x, m.z);
      const hit = this.cars.find((c) => c !== m.owner && !c.dead && Math.abs(c.y + 0.8 - m.y) < 2.4 && (c.x - m.x) ** 2 + (c.z - m.z) ** 2 < 4.2);
      const solid = Math.abs(near.lat) > track.limit + 0.6
        || track.boulders.some((b) => (b.x - m.x) ** 2 + (b.z - m.z) ** 2 < b.r * b.r)
        || this.drums.some((d) => !d.dead && (d.x - m.x) ** 2 + (d.z - m.z) ** 2 < 1.4);
      if (!hit && !solid && m.life > 0) return true;
      this.blast(m.x, m.z, m.y, { radius: 5.2, damage: (m.owner.player ? 34 : 18) * m.owner.stats.launcher, by: m.owner, size: 1.3, spare: m.owner });
      return false;
    });
  }

  // Explosion: hurts and throws cars, sets off drums nearby
  blast(x, z, y, { radius, damage, by, size, spare = null }) {
    this.emit('explode', { x, z, y, size });
    for (const c of this.cars) {
      if (c.dead || c === spare) continue;
      const dx = c.x - x;
      const dz = c.z - z;
      const d = Math.hypot(dx, dz);
      if (d > radius + CAR_R || Math.abs(c.y - y) > 3.5) continue;
      const power = clamp(1.15 - Math.max(0, d - CAR_R) / radius, 0.2, 1);
      const nx = d > 0.1 ? dx / d : 0;
      const nz = d > 0.1 ? dz / d : 1;
      c.vx = c.vx * 0.7 + nx * 9 * power;
      c.vz = c.vz * 0.7 + nz * 9 * power;
      c.vy = 6.5 * power;
      c.y += 0.3;
      c.air = true;
      c.yaw += (this.random() - 0.5) * 7 * power;
      this.damage(c, damage * power, by === c ? null : by);
    }
    for (const o of this.drums) {
      if (!o.dead && !o.fuse && (o.x - x) ** 2 + (o.z - z) ** 2 < radius * radius) this.lightDrum(o, by, 0.09 + this.random() * 0.14);
    }
  }

  lightDrum(drum, by, fuse) {
    drum.fuse = fuse;
    drum.by = by;
  }

  checkDrums() {
    for (const d of this.drums) {
      if (d.dead) continue;
      if (!d.fuse) {
        const c = this.cars.find((k) => !k.dead && k.y < 1.4 && (k.x - d.x) ** 2 + (k.z - d.z) ** 2 < 3.6);
        if (c) this.lightDrum(d, c, 0.01);
      } else if ((d.fuse -= DT) <= 0) {
        d.dead = true;
        this.blast(d.x, d.z, 0, { radius: 5.6, damage: 20, by: d.by, size: 1.5 });
      }
    }
  }

  checkMines() {
    this.mines = this.mines.filter((m) => {
      m.arm -= DT;
      if (m.arm > 0) return true;
      const hit = this.cars.find((c) => !c.dead && c.y - m.y < 1 && (c.x - m.x) ** 2 + (c.z - m.z) ** 2 < 4.4);
      if (!hit) return true;
      this.emit('explode', { x: m.x, z: m.z, y: m.y, size: 1 });
      hit.vx *= 0.45;
      hit.vz *= 0.45;
      hit.vy = 8;
      hit.y += 0.3;
      hit.air = true;
      hit.yaw += (this.random() - 0.5) * 7;
      this.damage(hit, 30, m.owner === hit ? null : m.owner);
      return false;
    });
  }

  // Any part of the bodywork counts, from bumper to bumper
  touches(c, p) {
    if (c.y - p.y >= 1.6) return false;
    const dx = p.x - c.x;
    const dz = p.z - c.z;
    const along = clamp(dx * Math.sin(c.h) + dz * Math.cos(c.h), CAR_OFFSETS[0], CAR_OFFSETS[1]);
    return (dx - Math.sin(c.h) * along) ** 2 + (dz - Math.cos(c.h) * along) ** 2 < ITEM_REACH ** 2;
  }

  // An item is either there or gone: whatever car touches it takes it off the track at once
  checkPickups() {
    if (this.pickups.some((p) => p.loot && p.ttl <= 0)) this.pickups = this.pickups.filter((p) => !p.loot || p.ttl > 0);
    for (const p of this.pickups) {
      if (p.loot) p.ttl -= DT;
      if (p.wait > 0) {
        p.wait -= DT;
        if (p.wait <= 0 && !p.loot) {
          // Not on top of a wreck
          if (this.wrecks.some((k) => this.touches(k, p))) p.wait = 0.5;
          else this.emit('restock', { pickup: p, x: p.x, z: p.z, y: p.y });
        }
        continue;
      }
      const near = this.cars.filter((k) => this.touches(k, p));
      const c = near.find((k) => !k.dead && !k.finished);
      // Finished cars and sliding wrecks clear an item away without gaining from it
      const by = c ?? near.find((k) => !k.dead || !p.loot);
      if (!by) continue;
      if (p.loot) p.ttl = 0;
      else this.emit('smash', { x: p.x, z: p.z, y: p.y, vx: by.vx * 0.35, vz: by.vz * 0.35 });
      p.wait = RESPAWN;
      if (!c) continue;
      if (p.kind === 'ammo') c.ammo = Math.min(100, c.ammo + 45);
      if (p.kind === 'turbo') c.turbo = Math.min(100, c.turbo + 45);
      if (p.kind === 'repair') c.hp = Math.min(100, c.hp + 22);
      if (p.kind === 'mines') c.mines = Math.min(9, c.mines + 2);
      if (p.kind === 'missile') c.missiles = Math.min(MAX_MISSILES, c.missiles + 1);
      if (p.kind === 'cash') c.cash += 60;
      this.emit('pickup', { car: c, kind: p.kind, x: p.x, z: p.z });
    }
  }

  damage(c, amount, by) {
    if (c.dead || c.finished || amount <= 0) return;
    c.hp -= (amount * 100) / c.stats.armor;
    if (by) {
      c.lastHit = by;
      c.lastHitT = this.time;
    }
    if (c.hp > 0) return;
    c.hp = 0;
    c.dead = true;
    c.px = c.x; c.pz = c.z; c.ph = c.h; c.py = c.y;
    this.wrecks.push(c);
    const killer = by ?? (this.time - c.lastHitT < 4 ? c.lastHit : null);
    if (killer && killer !== c) killer.kills += 1;
    this.emit('explode', { x: c.x, z: c.z, y: c.y, size: 2 });
    this.emit('wreck', { car: c, killer });
    this.dropLoot(c);
  }

  // A wreck spills parts for whoever comes by next
  dropLoot(c) {
    for (let i = 0; i < 3; i += 1) {
      const lat = clamp(c.lat + (i - 1) * 3.4, -this.track.half + 1.5, this.track.half - 1.5);
      const s = c.s + ((i % 2) * 3 - 1) / this.track.ds;
      const { x, z } = this.track.place(s, lat);
      const kind = LOOT[Math.floor(this.random() * LOOT.length)];
      this.pickups.push({ kind, x, z, s: this.track.wrap(s), lat, y: this.track.heightAt(this.track.wrap(s), lat), wait: 0.4, loot: true, ttl: 16 });
    }
  }

  /* ---------- order and finish ---------- */

  finish(c) {
    if (c.finished) return;
    c.finished = true;
    c.time = this.time;
    this.finishers.push(c);
    this.emit('finish', { car: c, place: this.finishers.length });
  }

  rank() {
    this.order = [
      ...this.finishers,
      ...this.cars.filter((c) => !c.finished && !c.dead).sort((a, b) => b.prog - a.prog),
      ...[...this.wrecks].filter((c) => !c.finished).reverse(),
    ];
    this.order.forEach((c, i) => { c.place = i + 1; });
  }

  checkEnd() {
    const active = this.cars.filter((c) => !c.dead && !c.finished);
    const p = this.player;
    // Last car standing wins on the spot
    if (active.length === 1 && this.finishers.length === 0 && this.cars.length > 1) this.finish(active[0]);
    if (p ? p.dead || p.finished : active.length === 0) {
      this.endT = (this.endT ?? (p?.dead ? 3 : 2.6)) - DT;
      if (this.endT <= 0) {
        this.rank();
        this.over = true;
      }
    }
  }

  /* ---------- computer drivers ---------- */

  drive(c) {
    const { track } = this;
    const { ai, input, stats } = c;
    const skill = c.skill ?? 0.5;
    const speed = Math.max(0, c.speed);

    // Mild catch-up keeps the pack together around the player
    c.pace = 0.88 + skill * 0.12;
    if (this.player && !c.player && !this.player.dead) {
      const gap = c.prog - this.player.prog;
      c.pace *= gap > 25 ? 0.93 : gap < -30 ? 1.05 : 1;
    }

    ai.laneT -= DT;
    if (ai.laneT <= 0) {
      ai.laneT = 1.2 + this.random() * 2.5;
      ai.lane = (this.random() - 0.5) * (track.width - 7);
      const want = this.pickups.find((p) => p.wait <= 0 && this.wants(c, p.kind) && this.ahead(c, p.s, 10, 26));
      if (want) ai.lane = want.lat;
    }
    let lane = ai.lane;
    const dodge = (s, lat, width, range) => {
      if (this.ahead(c, s, 0, range) && Math.abs(lat - lane) < width) lane = lat + (lat > 0 ? -width : width);
    };
    for (const b of track.boulders) dodge(b.s, b.lat, b.r + 2.8, 24);
    if (skill > 0.35) for (const m of this.mines) dodge(m.s, m.lat, 3.2, 16);
    for (const f of track.features) {
      if (f.w < track.width && f.type !== 'boulder' && skill > 0.3) dodge(f.s, f.lat, f.w / 2 + 1, 18);
    }
    for (const o of this.cars) {
      if (o !== c && !o.dead && o.speed < c.speed - 1) dodge(o.s, o.lat, 3.4, 9);
    }
    lane = clamp(lane, -track.half + 2, track.half - 2);

    const look = (5 + speed * 0.42) / track.ds;
    const t = track.place(c.s + look, lane);
    const off = angle(Math.atan2(t.x - c.x, t.z - c.z) - c.h);
    input.steer = clamp(-off * 2.6, -1, 1);

    // Slow down for the sharpest bend within braking distance
    let limit = 99;
    const reach = Math.round((8 + speed * 1.0) / track.ds);
    for (let k = 0; k < reach; k += 3) {
      const curv = Math.abs(track.nodes[track.wrap(Math.floor(c.s) + k)].curv);
      const corner = Math.sqrt((stats.grip * (4.6 + skill * 1.6)) / Math.max(curv, 0.004));
      limit = Math.min(limit, Math.sqrt(corner * corner + 2 * 16 * k * track.ds));
    }
    input.gas = speed < limit ? 1 : 0;
    input.brake = speed > limit + 3 ? 1 : 0;

    if (c.stuckT > 1.1 && ai.reverseT <= 0) ai.reverseT = 1;
    if (ai.reverseT > 0) {
      ai.reverseT -= DT;
      input.gas = 0;
      input.brake = 1;
      input.steer = -input.steer;
      if (ai.reverseT <= 0) c.stuckT = 0;
    }

    input.turbo = c.turbo > 25 && Math.abs(off) < 0.12 && limit > stats.vmax * 1.25 && this.random() < 0.02 + skill * 0.1
      || (input.turbo && c.turbo > 5 && limit > stats.vmax && Math.abs(off) < 0.2);

    // Bursts at whoever sits in the sights, mines for a close follower
    const aggression = c.aggression ?? 0.5;
    ai.fireT -= DT;
    if (ai.fireT <= 0) {
      ai.fireT = 0.35 + this.random() * 0.5;
      const target = this.cars.some((o) => o !== c && !o.dead && !o.finished && this.inSights(c, o, 24 + skill * 8, 0.1));
      ai.burst = target && c.ammo > 4 && this.random() < 0.25 + aggression * 0.65 ? 0.3 + this.random() * 0.4 : 0;
      input.mine = c.mines > 0 && this.random() < 0.12 + aggression * 0.25
        && this.cars.some((o) => o !== c && !o.dead && c.prog - o.prog > 2 && c.prog - o.prog < 10);
      input.missile = c.missiles > 0 && this.random() < 0.08 + aggression * 0.22
        && this.cars.some((o) => o !== c && !o.dead && !o.finished && this.inSights(c, o, 40, 0.16) && !this.inSights(c, o, 9, 3));
    } else {
      input.mine = false;
      input.missile = false;
    }
    ai.burst -= DT;
    input.fire = ai.burst > 0;
  }

  wants(c, kind) {
    return { ammo: c.ammo < 60, turbo: c.turbo < 60, repair: c.hp < 75, mines: c.mines < 4, missile: c.missiles < 2, cash: false }[kind];
  }

  ahead(c, s, from, to) {
    const d = this.track.delta(s, c.s) * this.track.ds;
    return d > from && d < to;
  }

  inSights(c, o, range, cone) {
    const dx = o.x - c.x;
    const dz = o.z - c.z;
    return dx * dx + dz * dz < range * range && Math.abs(angle(Math.atan2(dx, dz) - c.h)) < cone;
  }
}
