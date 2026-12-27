// Shows a running race: cars, camera, weapons, supplies, weather and effects
import * as THREE from 'three';
import { createRaceCar } from './vehicles.js';
import { buildWorld } from './world.js';
import { Effects, FRAME } from './effects.js';
import { LooseProps } from './loose.js';
import { ICONS, SUPPLY, supplyIcon } from './icons.js';
import { PARTS_LOST } from './damage.js';

const { lerp, clamp } = THREE.MathUtils;
const TILT = 1.06; // camera angle above the ground
const rnd = (k) => (Math.random() - 0.5) * k;
const MUD = { mud: '#4a301c', water: '#cfe6ea', ice: '#ffffff', sand: '#f0d4a0' };

/* ---------- supplies ---------- */

function painted(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const supplies = {};
// Shared per kind: the crate on the track and the bare item that falls out of a wreck
function supplyLook(kind) {
  if (supplies[kind]) return supplies[kind];
  const { color } = SUPPLY[kind];
  const symbol = (ctx, size, ink) => {
    ctx.save();
    ctx.translate((160 - size) / 2, (160 - size) / 2);
    ctx.scale(size / 24, size / 24);
    ctx.fillStyle = ink;
    ctx.fill(new Path2D(ICONS[supplyIcon(kind)]), 'evenodd');
    ctx.restore();
  };
  const lid = painted(160, 160, (ctx, w) => {
    ctx.fillStyle = '#5d6040';
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#474a30';
    for (const y of [0, 54, 108]) ctx.fillRect(0, y, w, 4);
    ctx.fillStyle = color;
    ctx.fillRect(18, 18, w - 36, w - 36);
    symbol(ctx, 100, '#1a140e');
    ctx.strokeStyle = '#2b2d1c';
    ctx.lineWidth = 12;
    ctx.strokeRect(6, 6, w - 12, w - 12);
  });
  const side = painted(160, 160, (ctx, w) => {
    ctx.fillStyle = '#6b6f49';
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = color;
    ctx.fillRect(0, 62, w, 36);
    ctx.strokeStyle = '#3c3f28';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, w - 14);
  });
  const face = painted(160, 160, (ctx, w) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, w);
    ctx.strokeStyle = '#1a140e';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, 68, 0, 7);
    ctx.stroke();
    symbol(ctx, 92, '#1a140e');
  });
  const wood = new THREE.MeshStandardMaterial({ map: side, roughness: 0.8 });
  const crateGeo = new THREE.BoxGeometry(1.7, 1.2, 1.7);
  const crateMat = [wood, wood, new THREE.MeshStandardMaterial({ map: lid, roughness: 0.7, emissive: color, emissiveIntensity: 0.12, emissiveMap: lid }), wood, wood, wood];
  const coinGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.3, 28).rotateY(Math.PI / 2);
  const coinMat = [new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.4 }), new THREE.MeshBasicMaterial({ map: face, toneMapped: false }), new THREE.MeshBasicMaterial({ color })];
  return (supplies[kind] = { crateGeo, crateMat, coinGeo, coinMat, color });
}

/* ---------- rival callout: name and segmented health bar ---------- */

class Callout {
  constructor(name, color) {
    this.name = name;
    this.color = color;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 288;
    this.canvas.height = 112;
    this.map = new THREE.CanvasTexture(this.canvas);
    this.map.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, depthTest: false, toneMapped: false }));
    this.sprite.scale.set(5.4, 2.1, 1);
    this.sprite.center.set(0.5, 0);
    this.sprite.renderOrder = 10;
    this.level = -1;
  }

  draw(hp) {
    const level = Math.ceil(clamp(hp, 0, 100) / 10);
    if (level === this.level) return;
    this.level = level;
    const ctx = this.canvas.getContext('2d');
    ctx.clearRect(0, 0, 288, 112);
    ctx.fillStyle = 'rgba(20, 15, 11, 0.86)';
    ctx.beginPath();
    ctx.moveTo(12, 6);
    ctx.lineTo(282, 6);
    ctx.lineTo(274, 82);
    ctx.lineTo(160, 82);
    ctx.lineTo(144, 108);
    ctx.lineTo(136, 82);
    ctx.lineTo(4, 82);
    ctx.fill();
    ctx.fillStyle = this.color;
    ctx.fillRect(9, 74, 266, 8);
    ctx.font = '700 38px "Saira Condensed", "Arial Narrow", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f7ecd2';
    ctx.fillText(this.name, 144, 42, 250);
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i < level ? (level <= 3 ? '#ff5a36' : level <= 6 ? '#ffc62e' : '#8fdc5a') : 'rgba(247, 236, 210, 0.16)';
      ctx.fillRect(20 + i * 25, 52, 21, 15);
    }
    this.map.needsUpdate = true;
  }

  dispose() {
    this.map.dispose();
    this.sprite.material.dispose();
  }
}

/* ---------- view ---------- */

export class RaceView {
  constructor(renderer, environment, race) {
    const phone = matchMedia('(pointer: coarse)').matches;
    this.renderer = renderer;
    this.race = race;
    this.density = phone ? 0.5 : 1;
    this.scene = new THREE.Scene();
    this.scene.environment = environment;
    this.world = buildWorld(race.track, renderer, phone ? 0.5 : 1);
    const { theme } = this.world;
    this.theme = theme;
    this.scene.environmentIntensity = theme.headlights === 1 ? 0.16 : 0.32;
    this.scene.background = new THREE.Color(theme.dark);
    this.scene.add(this.world.group);

    this.scene.add(new THREE.HemisphereLight(theme.sky, theme.bounce, theme.fill));
    this.sun = new THREE.DirectionalLight(theme.light1, theme.power);
    this.sunAt = new THREE.Vector3(...theme.sun).normalize().multiplyScalar(80);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
    Object.assign(this.sun.shadow.camera, { near: 5, far: 170, left: -46, right: 46, top: 44, bottom: -44 });
    this.sun.shadow.bias = -0.0007;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);

    this.camera = new THREE.PerspectiveCamera(38, 1, 5, 220);
    this.focus = new THREE.Vector3();
    this.shake = 0;
    this.time = 0;

    const { track } = race;
    this.fx = new Effects(this.scene, {
      density: this.density, lights: phone ? 1 : 3,
      floor: (x, z) => {
        const at = track.locate(x, z);
        return at.dist < track.limit ? track.heightAt(at.s, at.lat) : 0;
      },
    });
    this.loose = new LooseProps(this.world, this.fx);
    this.cars = race.cars.map((c) => this.addCar(c));
    this.items = new Map();
    this.flyers = [];
    this.say = () => {}; // (sound, x, z, volume), filled in by RaceSound

    const steel = { roughness: 0.45, metalness: 0.4 };
    const mine = new THREE.CylinderGeometry(0.62, 0.84, 0.34, 6);
    this.mines = new THREE.InstancedMesh(mine, new THREE.MeshStandardMaterial({ color: 0x55602f, flatShading: true, ...steel }), 60);
    const shell = new THREE.CapsuleGeometry(0.17, 1.1, 4, 10).rotateX(Math.PI / 2);
    this.shells = new THREE.InstancedMesh(shell, new THREE.MeshStandardMaterial({ color: 0xe8dcc0, emissive: 0x5a1408, ...steel }), 24);
    this.skids = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.5, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x1d130b, transparent: true, opacity: 0.24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 900,
    );
    for (const m of [this.mines, this.shells, this.skids]) {
      m.frustumCulled = false;
      m.count = 0;
      this.scene.add(m);
    }
    this.mines.castShadow = this.shells.castShadow = true;
    this.skidAt = 0;
    this.dummy = new THREE.Object3D();
    this.syncItems(0);
    this.resize();
    const p = race.player ?? race.cars[0];
    this.focus.set(p.x, 0, p.z);
  }

  addCar(c) {
    const model = createRaceCar(c.car, c.player ? null : c.color, c.gear);
    this.scene.add(model.group);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 2.82, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: c.color, transparent: true, opacity: c.player ? 0.8 : 0.5, depthWrite: false, toneMapped: false }),
    );
    this.scene.add(ring);
    const callout = c.player ? null : new Callout(c.name, c.color);
    if (callout) this.scene.add(callout.sprite);
    // A car that comes in damaged shows it from the start
    const lost = PARTS_LOST[c.stage];
    model.wear.preset(c.hp);
    model.setLost(lost);
    model.wear.update(0, c.hp, model.body, true);
    return { c, ...model, lost, limp: Math.random() < 0.5 ? 1 : -1, oilT: 0, popT: 1, deadT: 0, pops: [0.8, 1.7, 2.9, 4.6], ring, callout, spin: 0, steer: 0, pitch: 0, roll: 0, marks: [], dustT: 0, bob: 0, gunSpin: 0, gunSpeed: 0, side: 0, hot: 0 };
  }

  resize() {
    const size = this.renderer.getSize(new THREE.Vector2());
    this.camera.aspect = size.x / size.y;
    // Narrow screens pull back so the track ahead stays visible
    this.distance = clamp(45 / Math.min(1, this.camera.aspect / 1.25), 45, 78);
    this.camera.updateProjectionMatrix();
  }

  near(x, z, reach = 42) {
    return Math.abs(x - this.focus.x) < reach && Math.abs(z - this.focus.z) < reach;
  }

  jolt(amount) {
    this.shake = Math.min(1.4, this.shake + amount);
  }

  /* ----- events from the simulation ----- */

  handle(e) {
    const { fx } = this;
    const seen = e.x === undefined || this.near(e.x, e.z);
    if (e.type === 'count') {
      const lit = [5, 5, 4, 2][e.n] ?? 0;
      this.world.lamps.forEach((l, i) => l.material.color.set(e.n === 0 ? 0x5dff4a : i < lit ? 0xff2a14 : 0x2a1512));
      if (e.n === 0) this.lampsOff = 3;
    } else if (e.type === 'shot') {
      const v = this.cars.find((k) => k.c === e.car);
      v.gunSpeed = 42;
      v.hot = Math.min(1, v.hot + 0.12);
      if (!seen) return;
      v.side = 1 - v.side;
      const [mx, my, mz] = v.muzzles[v.side];
      const sin = Math.sin(e.car.h);
      const cos = Math.cos(e.car.h);
      fx.muzzle(e.car.x + cos * mx + sin * mz, e.car.y + my, e.car.z - sin * mx + cos * mz, sin, cos);
      if (e.car.player) this.jolt(0.045);
    } else if (e.type === 'launch') {
      const dir = [-Math.sin(e.h) * 7, 1, -Math.cos(e.h) * 7];
      for (let i = 0; i < 9; i += 1) fx.dust(e.x, e.y, e.z, 0.9, '#efe6d6', [dir[0] + rnd(5), dir[1] + rnd(2), dir[2] + rnd(5)], 0.55, 1);
      fx.add(e.x, e.y, e.z, { from: '#fff0c0', to: '#ff8a2a', size: 4, life: 0.12, frame: FRAME.star, glow: 1 });
      if (e.car.player) this.jolt(0.18);
    } else if (e.type === 'hit' && seen) {
      fx.sparks(e.x, Math.max(0.5, e.y), e.z, e.car ? 7 : 4, 15);
      fx.add(e.x, Math.max(0.6, e.y), e.z, { from: '#fff0c0', to: '#ff9a2a', size: 1.5, life: 0.07, frame: FRAME.star, glow: 1, turn: rnd(6) });
      if (e.car && Math.random() < 0.5) fx.chip(e.x, e.y + 0.4, e.z, [rnd(9), 5, rnd(9)], e.car.color ?? '#777', [0.2, 0.05, 0.24], 1.2);
      if (e.car) this.strike(e.car, e.x, e.z, 0.07);
      if (!e.car && !e.drum) fx.dust(e.x, 0.5, e.z, 0.7, this.theme.dust, [rnd(2), 2, rnd(2)], 0.45, 0.6);
    } else if (e.type === 'spent' && seen) {
      fx.dust(e.x, 0.2, e.z, 0.5, this.theme.dust, [rnd(1.5), 3.2, rnd(1.5)], 0.5, 0.5);
    } else if (e.type === 'crash') {
      for (const c of e.cars ?? [e.car]) this.strike(c, e.x, e.z, clamp(e.force / 24, 0.2, 1));
      if (seen) {
        fx.sparks(e.x, e.y + 0.8, e.z, Math.min(18, e.force * 0.9), 20);
        const paint = e.cars ? e.cars[Math.random() < 0.5 ? 0 : 1].color : '#6b5b4a';
        for (let i = 0; i < Math.min(6, e.force * 0.3); i += 1) fx.chip(e.x, e.y + 0.9, e.z, [rnd(13), 4 + rnd(4), rnd(13)], paint, [0.16 + Math.random() * 0.2, 0.05, 0.3], 1.4);
        if (!e.cars) for (let i = 0; i < 4; i += 1) fx.dust(e.x, 0.5, e.z, 1.2, this.theme.dust, [rnd(6), 1.4, rnd(6)]);
      }
      if (e.cars?.some((c) => c.player)) this.jolt(e.force * 0.02);
    } else if (e.type === 'break') {
      this.fallApart(this.cars.find((k) => k.c === e.car), e.stage);
    } else if (e.type === 'explode') {
      for (const { c } of this.cars) if (Math.hypot(c.x - e.x, c.z - e.z) < 3 + e.size * 1.5) this.strike(c, e.x, e.z, 0.6);
      this.loose.blast(e.x, e.z, 9 * e.size ** 0.5);
      if (this.near(e.x, e.z, 55)) fx.explosion(e.x, e.y, e.z, e.size * 0.72, this.theme.dust);
      else fx.scar(e.x, 0.07, e.z, 7);
      const p = this.race.player;
      if (p) this.jolt((e.size * 9) / (8 + Math.hypot(p.x - e.x, p.z - e.z)));
    } else if (e.type === 'wreck') {
      this.breakApart(this.cars.find((k) => k.c === e.car));
    } else if (e.type === 'land') {
      this.puff(e.car, 14, 9);
      if (e.car.player) this.jolt(e.force * 0.03);
    } else if (e.type === 'smash' && seen) {
      fx.splinters(e.x, e.y, e.z, e.vx, e.vz, ['#6b6f49', '#8a8d5f', '#474a30'], 11);
      fx.dust(e.x, e.y + 0.6, e.z, 1.6, '#d2c4a2');
    } else if (e.type === 'pickup' && seen) {
      const { color } = SUPPLY[e.kind];
      fx.add(e.x, 0.2, e.z, { from: color, size: 1.5, grow: 5, life: 0.4, frame: FRAME.ring, flat: true, glow: 0.9 });
      for (let i = 0; i < 12; i += 1) fx.add(e.x, 1, e.z, { v: [rnd(11), 5 + rnd(5), rnd(11)], from: color, size: 0.5, life: 0.5, frame: FRAME.glow, glow: 1, gravity: 8, drag: 1.5 });
    } else if (e.type === 'respawn') {
      this.puff(e.car, 10, 6);
    } else if (e.type === 'restock') {
      const item = this.items.get(e.pickup);
      if (item) Object.assign(item, { since: this.time, landed: false });
    }
  }

  // Two wheels leave the wreck, the rest burns
  breakApart(v) {
    const { c } = v;
    while (v.lost < 3) this.tearOff(v, 1.6);
    v.wear.burnOut();
    v.body.rotation.x = 0.07;
    v.launcher.visible = false;
    for (const w of [v.wheels[0], v.wheels[3]]) {
      this.scene.attach(w.steer);
      this.flyers.push({ o: w.steer, vx: c.vx * 0.6 + rnd(16), vy: 10 + Math.random() * 7, vz: c.vz * 0.6 + rnd(16), spin: 9 + Math.random() * 9, tip: rnd(5), r: w.radius, trail: 1.3 });
      w.gone = true;
    }
    this.fx.splinters(c.x, c.y + 0.8, c.z, c.vx * 0.5, c.vz * 0.5, [c.color, '#2a2420', c.color, '#8d9296'], 16);
    this.fx.burn(c.x + rnd(6), 0, c.z + rnd(6), 4, 1.2);
    this.fx.burn(c.x + rnd(7), 0, c.z + rnd(7), 3, 0.9);
  }

  // Dent where the blow landed
  strike(c, x, z, force) {
    const v = this.cars.find((k) => k.c === c);
    const sin = Math.sin(c.h);
    const cos = Math.cos(c.h);
    const dx = x - c.x;
    const dz = z - c.z;
    v.wear.dent(dx * cos - dz * sin, 0.95 + Math.random() * 0.45, dx * sin + dz * cos, force);
  }

  // The next loose part leaves the car
  tearOff(v, power = 1) {
    const { c } = v;
    const piece = v.piece(v.lost);
    v.lost += 1;
    v.setLost(v.lost);
    if (!piece || !this.near(c.x, c.z, 50)) return;
    const { group: o, middle, size, wear } = piece;
    o.position.copy(middle).applyEuler(v.group.rotation).add(v.group.position);
    o.rotation.copy(v.group.rotation);
    this.scene.add(o);
    const out = o.position.clone().sub(v.group.position);
    const push = power * (3 + Math.random() * 3);
    this.flyers.push({
      o, wear, vx: c.vx * 0.55 + out.x * push + rnd(4), vy: (6 + Math.random() * 4) * power, vz: c.vz * 0.55 + out.z * push + rnd(4),
      spin: rnd(12) * power, tip: rnd(9) * power, r: size.y / 2 + 0.03, trail: power > 1 ? 1.2 : 0.25, flat: true,
    });
    this.fx.sparks(o.position.x, o.position.y, o.position.z, 12, 14, [c.vx * 0.4, 2, c.vz * 0.4]);
    this.fx.splinters(o.position.x, o.position.y, o.position.z, c.vx * 0.5, c.vz * 0.5, [c.color, '#2a2420', '#8d9296'], 6);
  }

  // What the eye sees when a car drops one damage stage
  fallApart(v, stage) {
    const { c } = v;
    const { fx } = this;
    while (v.lost < PARTS_LOST[stage]) this.tearOff(v);
    if (!this.near(c.x, c.z, 50)) return;
    const [hx, hy, hz] = this.hoodAt(v);
    if (stage === 1) fx.splinters(c.x, c.y + 0.7, c.z, c.vx * 0.5, c.vz * 0.5, [c.color, '#8d9296'], 5);
    if (stage === 2) for (let i = 0; i < 16; i += 1) fx.chip(hx + rnd(1), hy, hz + rnd(1), [c.vx * 0.5 + rnd(9), 3 + rnd(3), c.vz * 0.5 + rnd(9)], i % 2 ? '#dff2f6' : '#9fc4cc', [0.1, 0.03, 0.12], 1.4);
    if (stage === 3) for (let i = 0; i < 14; i += 1) this.steam(c, hx + rnd(0.8), hy, hz + rnd(0.8), 1.5, 0.5);
    if (stage === 4) {
      fx.sparks(hx, hy, hz, 16, 13, [0, 4, 0], '#8fc8ff');
      for (let i = 0; i < 9; i += 1) fx.soot(hx + rnd(1), hy, hz + rnd(1), 0.9, '#2b2624', 0.6);
    }
    if (stage === 5) {
      for (let i = 0; i < 16; i += 1) fx.flame(hx + rnd(1.4), hy, hz + rnd(1.4), 1.5, [c.vx * 0.5 + rnd(5), 2, c.vz * 0.5 + rnd(5)]);
      fx.flash(hx, hy + 2, hz, 90, 0.35);
    }
    if (stage === 6) this.pop(v, 1.4);
    if (c.player) this.jolt(0.12 + stage * 0.05);
  }

  hoodAt(v, spread = 0) {
    const { c, hood } = v;
    const lx = rnd(spread);
    const lz = hood[2] + rnd(spread);
    return [c.x + Math.cos(c.h) * lx + Math.sin(c.h) * lz, c.y + hood[1] + 0.05, c.z - Math.sin(c.h) * lx + Math.cos(c.h) * lz];
  }

  steam(c, x, y, z, size = 1, alpha = 0.36) {
    this.fx.add(x, y, z, { v: [c.vx * 0.3 + rnd(2) + 0.6, 3 + rnd(1.6), c.vz * 0.3 + rnd(2) - 0.5], from: '#f6f3ec', to: '#c9c4ba', size: size * 0.5, grow: size * 2.1, life: 0.8 + Math.random() * 0.5, alpha, drag: 1, spin: rnd(1), fadeIn: 0.1 });
  }

  // A cylinder or a tyre goes bang on a burning car
  pop(v, size = 1) {
    const { c } = v;
    const { fx } = this;
    const [x, y, z] = this.hoodAt(v, 0.8);
    fx.add(x, y + 0.3, z, { from: '#fff2c4', to: '#ff8a24', size: 3.2 * size, life: 0.09, frame: FRAME.star, turn: rnd(6), glow: 1 });
    for (let i = 0; i < 6 * size; i += 1) fx.flame(x, y, z, 1.3 * size, [c.vx * 0.5 + rnd(8), 3, c.vz * 0.5 + rnd(8)]);
    fx.soot(x, y + 0.5, z, 1.3 * size, '#1a1513', 0.7);
    fx.sparks(x, y, z, 10 * size, 18, [c.vx * 0.4, 4, c.vz * 0.4]);
    for (let i = 0; i < 3; i += 1) fx.chip(x, y, z, [c.vx * 0.4 + rnd(12), 8 + rnd(4), c.vz * 0.4 + rnd(12)], '#2a2320', [0.16, 0.08, 0.22], 1.6, i ? null : 'fire');
    fx.flash(x, y + 2, z, 60 * size, 0.2);
    this.say('pop', x, z, 1.1 * size);
    if (c.player) this.jolt(0.12);
  }

  // Smoke, fire and leaks, step by step worse
  damageEffects(v, x, y, z) {
    const { c } = v;
    const { fx } = this;
    const { stage } = c;
    const chance = (p) => Math.random() < p;
    if (stage < 3) return;
    // Flames cling to a moving car, smoke stays behind
    const push = [c.vx * 0.78, 0, c.vz * 0.78];
    const hood = () => this.hoodAt(v, 0.7);
    if (stage === 3 && chance(0.7)) this.steam(c, ...hood(), 1.2, 0.42);
    if (stage >= 4) {
      if (stage === 4 && chance(0.25)) this.steam(c, ...hood(), 0.8, 0.26);
      if (chance(0.6)) fx.soot(...hood(), 0.85 + (stage - 4) * 0.35, stage > 4 ? '#130f0d' : '#332d29', 0.54 + (stage - 4) * 0.09);
      if (chance(0.022)) {
        const [sx, sy, sz] = hood();
        fx.sparks(sx, sy, sz, 7, 10, [push[0], 3, push[2]], '#8fc8ff');
        fx.add(sx, sy + 0.2, sz, { from: '#e4f3ff', to: '#6fb4ff', size: 1.7, life: 0.08, frame: FRAME.star, turn: rnd(6), glow: 1 });
        this.say('zap', sx, sz, 0.8);
      }
      // Oil trail, and a bent wheel that scrapes
      v.oilT -= Math.abs(c.speed) * 0.034;
      if (v.oilT <= 0 && !c.air && Math.abs(c.speed) > 2) {
        v.oilT = 1.4 + Math.random() * 2.4;
        fx.drip(x + rnd(0.7), c.ground + 0.045, z + rnd(0.7), 0.5 + Math.random() * 0.7);
      }
      const bad = v.wheels.find((w) => w.front && Math.sign(w.x) === v.limp && !w.gone);
      if (bad && !c.air && Math.abs(c.speed) > 9 && chance(0.16)) {
        fx.sparks(x + Math.cos(c.h) * bad.x + Math.sin(c.h) * bad.z, y + 0.15, z - Math.sin(c.h) * bad.x + Math.cos(c.h) * bad.z, 3, 8, [c.vx * 0.3, 1.5, c.vz * 0.3]);
      }
    }
    if (stage >= 5) {
      fx.flame(...hood(), stage === 5 ? 1.45 : 1.9, push);
      if (chance(0.5)) fx.flame(...hood(), stage === 5 ? 0.9 : 1.4, push);
      if (chance(0.25)) fx.add(...hood(), { v: [push[0] + rnd(4), 5 + rnd(3), push[2] + rnd(4)], from: '#ffd27a', to: '#ff4a12', size: 0.22, life: 0.9, frame: FRAME.glow, glow: 1 });
    }
    if (stage === 6) {
      // The fire has reached the cabin
      if (chance(0.8)) fx.flame(x + rnd(1.3), y + v.hood[1] + 0.3, z + rnd(1.3), 1.7, push);
      v.popT -= 0.034;
      if (v.popT <= 0) {
        v.popT = 0.7 + Math.random() * 1.3;
        this.pop(v, 0.7);
      }
    }
  }

  moveFlyers(dt) {
    for (const f of this.flyers) {
      if (f.still) continue;
      f.vy -= 24 * dt;
      const { position: p, rotation } = f.o;
      p.x += f.vx * dt;
      p.y += f.vy * dt;
      p.z += f.vz * dt;
      rotation.x += f.spin * dt;
      rotation.z += f.tip * dt;
      if ((f.trail -= dt) > 0) this.fx.soot(p.x, p.y, p.z, 0.6, '#2a2421', 0.45);
      const floor = this.fx.floor(p.x, p.z) + f.r;
      if (p.y < floor) {
        p.y = floor;
        f.vy = f.vy < -3 ? -f.vy * 0.5 : 0;
        const rub = Math.exp(-dt * 1.6);
        f.vx *= rub;
        f.vz *= rub;
        f.spin *= rub;
        f.tip *= 0.9;
        // Sheet metal comes to rest on its flat side
        if (f.flat) {
          const k = Math.min(1, dt * 7);
          rotation.x += (Math.round(rotation.x / Math.PI) * Math.PI - rotation.x) * k;
          rotation.z += (Math.round(rotation.z / Math.PI) * Math.PI - rotation.z) * k;
        }
        if (Math.hypot(f.vx, f.vz) < 0.4 && !f.vy) f.still = true;
      }
      f.wear?.follow(f.o);
    }
  }

  puff(c, count, force) {
    const color = this.surfaceColor(c);
    for (let i = 0; i < count * this.density; i += 1) {
      this.fx.dust(c.x + rnd(3), c.y + 0.3, c.z + rnd(3), 1.5, color, [rnd(force * 1.6), 1.6, rnd(force * 1.6)], 0.45, 1);
    }
  }

  surfaceColor(c) {
    return MUD[c.surface] ?? this.theme.dust;
  }

  /* ----- cars ----- */

  updateCar(v, dt, blend) {
    const { c } = v;
    const x = lerp(c.px, c.x, blend);
    const z = lerp(c.pz, c.z, blend);
    const y = lerp(c.py, c.y, blend);
    const h = lerp(c.ph, c.h, blend);
    const { track } = this.race;
    const smooth = Math.min(1, dt * 12);
    // Nose follows the slope on the ground and the arc in the air
    const run = 1.5 / track.ds;
    const node = track.nodes[Math.floor(c.s)];
    const facing = Math.sin(c.h) * node.tx + Math.cos(c.h) * node.tz;
    const slope = c.air ? clamp(c.vy / 40, -0.35, 0.35) : ((track.heightAt(track.wrap(c.s + run), c.lat) - track.heightAt(track.wrap(c.s - run), c.lat)) / 3) * facing;
    v.pitch = lerp(v.pitch, -Math.atan(slope), smooth);
    v.roll = lerp(v.roll, clamp(c.yaw * c.speed * 0.0019, -0.15, 0.15), smooth);
    v.group.position.set(x, y, z);
    v.group.rotation.set(v.pitch, h, 0);

    const rough = { rough: 0.09, rocks: 0.14, mud: 0.05, water: 0.04 }[c.surface] ?? 0.025;
    v.bob += dt * (6 + Math.abs(c.speed) * 1.3);
    const shakeY = c.air || c.dead ? 0 : Math.sin(v.bob) * rough * Math.min(1, Math.abs(c.speed) / 12);
    // Broken springs: the body hangs to one side
    const sag = c.dead ? 0.14 : [0, 0, 0, 0.045, 0.085, 0.1, 0.12][c.stage];
    v.body.position.y = lerp(v.body.position.y, shakeY + (c.air ? 0.1 : 0) - sag, smooth);
    if (!c.dead) {
      v.body.rotation.z = lerp(v.body.rotation.z, v.roll + shakeY * 0.3 - v.limp * sag * 0.75, smooth);
      // Squats under power, dives on the brakes
      const lean = c.boosting ? -0.06 : c.input.brake && c.speed > 4 ? 0.05 : c.input.gas && c.speed < 12 ? -0.03 : 0;
      v.body.rotation.x = lerp(v.body.rotation.x, lean, smooth * 0.6);
    }
    v.steer = lerp(v.steer, -c.input.steer * 0.5, smooth);
    v.spin += (c.speed / 0.62) * dt;
    for (const w of v.wheels) {
      if (w.gone) continue;
      if (w.front) w.steer.rotation.y = v.steer;
      w.spin.rotation.x = v.spin;
      const bent = c.stage >= 4 && w.front && Math.sign(w.x) === v.limp;
      w.steer.rotation.z = bent ? -v.limp * (0.13 + Math.sin(v.spin) * 0.05 * (c.stage - 3)) : 0;
    }
    if (!c.dead && v.lost > PARTS_LOST[c.stage]) {
      // Repaired: the crew hands back what fell off
      v.lost = PARTS_LOST[c.stage];
      v.setLost(v.lost);
      this.fx.sparks(c.x, c.y + 1.4, c.z, 14, 9, [0, 4, 0], '#8fdc5a');
    }
    v.wear.update(dt, c.hp, v.body);
    v.gunSpeed *= Math.exp(-dt * 3.5);
    v.gunSpin += v.gunSpeed * dt;
    v.hot = Math.max(0, v.hot - dt * 0.35);
    for (const b of v.barrels) b.rotation.z = v.gunSpin;
    if (!c.dead) v.pod.visible = c.missiles > 0;

    v.ring.position.set(x, track.heightAt(c.s, c.lat) + 0.06, z);
    v.ring.visible = !c.dead;
    if (v.callout) {
      v.callout.sprite.position.set(x, y + 3, z - 1);
      v.callout.sprite.visible = !c.dead;
      v.callout.draw(c.hp);
    }
    if (this.near(x, z)) {
      this.carLights(v, x, y, z, h);
      this.carEffects(v, dt, x, y, z);
    } else v.marks.length = 0;
  }

  // Sprites that last a single frame
  carLights(v, x, y, z, h) {
    const { c } = v;
    const { batch } = this.fx;
    const sin = Math.sin(h);
    const cos = Math.cos(h);
    const at = (lx, lz) => [x + cos * lx + sin * lz, z - sin * lx + cos * lz];
    if (c.dead) return;
    const beam = this.theme.headlights ?? 0;
    const lamps = v.wear.u.uLamps.value;
    if (beam) {
      const [bx, bz] = at((lamps.x - lamps.y) * 0.5, v.front + 6.2);
      batch.put(bx, 0.12 + c.ground, bz, 15, 1, 0.9, 0.68, 0.31 * (lamps.x + lamps.y) * beam, h, FRAME.cone, 1, -1);
      for (const s of [-0.6, 0.6]) {
        if ((s > 0 ? lamps.x : lamps.y) < 0.5) continue;
        const [lx, lz] = at(s, v.front);
        batch.put(lx, y + 0.95, lz, 1.5, 1, 0.93, 0.75, 0.75 * beam, 0, FRAME.glow, 1, 0);
      }
    }
    const braking = c.input.brake && c.speed > 1;
    if (braking || beam) {
      for (const s of [-0.65, 0.65]) {
        if (c.stage >= 3 && Math.sign(s) === v.limp) continue;
        const [lx, lz] = at(s, -v.front);
        batch.put(lx, y + 0.95, lz, braking ? 1.7 : 0.9, 1, 0.12, 0.06, braking ? 0.9 : 0.5, 0, FRAME.glow, 1, 0);
      }
    }
    if (c.stage >= 5) {
      const [fx, fz] = at(0, v.hood[2]);
      batch.put(fx, 0.14 + c.ground, fz, 5.5 + (c.stage - 5) * 2.5 + Math.random() * 0.8, 1, 0.45, 0.13, 0.42, 0, FRAME.glow, 1, -1);
    }
    // Turbo: two flickering jets fixed to the exhausts
    if (c.boosting) {
      for (const s of [-0.4, 0.4]) {
        const l = 4.2 + Math.random() * 1.6;
        const [jx, jz] = at(s, -v.front - 0.5 - l * 0.3);
        batch.put(jx, y + 0.85, jz, 1.35, 1, 0.42, 0.1, 0.9, 0, FRAME.streak, 1, l / 1.35, -sin, 0, -cos);
        const [ix, iz] = at(s, -v.front - 0.35 - l * 0.12);
        batch.put(ix, y + 0.85, iz, 0.8, 0.62, 0.86, 1, 1, 0, FRAME.streak, 1, (l * 0.55) / 0.8, -sin, 0, -cos);
      }
      const [gx, gz] = at(0, -v.front - 1.4);
      batch.put(gx, 0.13 + c.ground, gz, 7.5 + Math.random(), 1, 0.5, 0.2, 0.5, 0, FRAME.glow, 1, -1);
    }
    if (v.hot > 0.5) for (const [mx, my, mz] of v.muzzles) {
      const [lx, lz] = at(mx, mz);
      batch.put(lx, y + my, lz, 0.6, 1, 0.35, 0.1, v.hot - 0.4, 0, FRAME.glow, 1, 0);
    }
    // Laser sight for the player, ending on the first rival it meets
    if (c.player && !c.finished && this.race.countdown <= 0 && (c.ammo >= 1 || c.missiles)) {
      let reach = 27;
      let hit = null;
      for (const o of this.race.cars) {
        if (o === c || o.dead) continue;
        const along = (o.x - x) * sin + (o.z - z) * cos;
        if (along > 0 && along < reach && Math.abs((o.x - x) * cos - (o.z - z) * sin) < 1.5) {
          reach = along;
          hit = o;
        }
      }
      const from = v.front + 0.4;
      const l = Math.max(0.1, reach - from);
      const [mx, mz] = at(0, from + l / 2);
      batch.put(mx, y + 1.1, mz, 0.2, 1, 0.12, 0.06, hit ? 0.95 : 0.42, 0, FRAME.beam, 1, l / 0.2, sin, 0, cos);
      if (hit) {
        const [ex, ez] = at(0, reach - 1.2);
        batch.put(ex, hit.y + 1.2, ez, 1.3, 1, 0.2, 0.1, 0.95, 0, FRAME.glow, 1, 0);
      }
    }
  }

  carEffects(v, dt, x, y, z) {
    const { c } = v;
    const { fx } = this;
    const sin = Math.sin(c.h);
    const cos = Math.cos(c.h);
    if (c.dead) {
      v.deadT += dt;
      if (v.pops.length && v.deadT > v.pops[0]) {
        v.pops.shift();
        fx.explosion(x + rnd(2), y + 0.4, z + rnd(2), 0.3, this.theme.dust);
        this.say('boom', x, z, 0.5);
      }
    }
    v.dustT -= dt;
    if (v.dustT > 0) return;
    v.dustT = 0.034 / this.density;
    if (c.dead) {
      fx.soot(x + rnd(1.4), y + 1.5, z + rnd(1.4), 1.5, '#221d1a', 0.62);
      for (let i = 0; i < 2; i += 1) fx.flame(x + rnd(2), y + 0.9, z + rnd(2.4), 1.7);
      if (Math.random() < 0.12) fx.sparks(x, y + 1, z, 3, 9);
      return;
    }
    const moving = Math.abs(c.speed);
    if (!c.air && moving > 4) {
      const wet = c.surface === 'mud' || c.surface === 'water';
      const effort = clamp(moving / 30 + c.slide / 7 + (c.input.gas && moving < 14 ? 0.4 : 0), 0, 1.4);
      for (const side of [1.1, -1.1]) {
        const px = x - sin * 1.6 + cos * side;
        const pz = z - cos * 1.6 - sin * side;
        const back = [c.vx * 0.22 - sin * 2 + rnd(3), 1.2 + Math.random(), c.vz * 0.22 - cos * 2 + rnd(3)];
        if (wet) {
          if (Math.random() < 0.8) fx.splash(px, y + 0.3, pz, c.surface === 'water' ? 3 : 2, [c.vx * 0.35, 3, c.vz * 0.35], this.surfaceColor(c), c.surface === 'water' ? 0.42 : 0.6);
          if (c.surface === 'water' && Math.random() < 0.5) {
            fx.dust(px, y + 0.4, pz, 0.9, '#e4f1f2', back, 0.32, 0.6);
            fx.add(px, 0.13, pz, { from: '#e4f1f2', size: 1, grow: 5, life: 0.9, frame: FRAME.ring, flat: true, alpha: 0.4 });
          }
        } else if (Math.random() < effort * 0.72) {
          fx.dust(px, y + 0.35, pz, 0.95 + effort * 0.6, c.slide > 3.4 ? this.theme.smoke : this.surfaceColor(c), back, 0.2 + effort * 0.17 + (c.slide > 3.4 ? 0.12 : 0), 1 + effort * 0.45);
        }
      }
      if (c.slide > 3 && Math.random() < 0.3) fx.chip(x - sin * 1.8 + rnd(2), y + 0.2, z - cos * 1.8 + rnd(2), [rnd(8) + c.vx * 0.3, 4 + rnd(3), rnd(8) + c.vz * 0.3], this.theme.rut, [0.13, 0.1, 0.13], 0.7);
    }
    this.layTracks(v, x, z);
    if (c.boosting) {
      for (const side of [0.4, -0.4]) {
        const px = x - sin * 3.4 + cos * side;
        const pz = z - cos * 3.4 - sin * side;
        fx.add(px, y + 0.85, pz, { v: [c.vx * 0.72 - sin * 4, 0.7, c.vz * 0.72 - cos * 4], from: '#ffb04a', to: '#c92a06', size: 0.9, grow: 0.6, life: 0.3, frame: FRAME.flame + 1, glow: 0.8, alpha: 0.7, turn: rnd(6) });
      }
      if (Math.random() < 0.4) fx.sparks(x - sin * 2.4, y + 0.8, z - cos * 2.4, 2, 8, [c.vx * 0.5 - sin * 8, 1, c.vz * 0.5 - cos * 8]);
    }
    this.damageEffects(v, x, y, z);
  }

  // Tyre marks join up from one step to the next while the wheels slide or dig in
  layTracks(v, x, z) {
    const { c, marks } = v;
    const digging = !c.air && Math.abs(c.speed) > 3
      && (c.slide > 2.6 || c.surface === 'mud' || c.surface === 'sand' || (c.input.brake && c.speed > 6));
    if (!digging) {
      marks.length = 0;
      return;
    }
    const sin = Math.sin(c.h);
    const cos = Math.cos(c.h);
    v.wheels.filter((w) => !w.front).forEach((w, i) => {
      const at = { x: x + sin * w.z + cos * w.x, z: z + cos * w.z - sin * w.x };
      const from = marks[i];
      const gap = from ? Math.hypot(at.x - from.x, at.z - from.z) : 0;
      if (from && gap < 0.7) return;
      marks[i] = at;
      if (!from || gap > 4) return;
      const d = this.dummy;
      d.position.set((at.x + from.x) / 2, c.y + 0.035, (at.z + from.z) / 2);
      d.rotation.set(0, Math.atan2(at.x - from.x, at.z - from.z), 0);
      d.scale.set(1, 1, gap);
      d.updateMatrix();
      this.skids.setMatrixAt(this.skidAt, d.matrix);
      this.skidAt = (this.skidAt + 1) % 900;
      this.skids.count = Math.max(this.skids.count, this.skidAt);
      this.skids.instanceMatrix.needsUpdate = true;
    });
    this.dummy.scale.setScalar(1);
  }

  /* ----- world in motion ----- */

  // Supplies come and go: crates by the clock, loot with every wreck
  syncItems() {
    const { race, items, scene } = this;
    for (const p of race.pickups) {
      let item = items.get(p);
      if (!item) {
        const look = supplyLook(p.kind);
        const mesh = p.loot ? new THREE.Mesh(look.coinGeo, look.coinMat) : new THREE.Mesh(look.crateGeo, look.crateMat);
        mesh.position.set(p.x, p.y + 0.6, p.z);
        mesh.rotation.y = p.loot ? 0 : Math.sin(p.s * 7) * 0.4;
        mesh.castShadow = true;
        mesh.receiveShadow = !p.loot;
        scene.add(mesh);
        items.set(p, (item = { mesh, look }));
      }
      // A taken supply is gone with everything around it; the next crate drops from the sky once its time is up
      const here = p.loot ? p.ttl > 0 : p.wait <= 0;
      const { mesh } = item;
      mesh.visible = here && !(p.loot && p.ttl < 3 && Math.sin(this.time * 22) < 0);
      if (!here) {
        item.since = undefined;
        continue;
      }
      if (item.since !== undefined) {
        const t = this.time - item.since;
        const fall = Math.max(0, 1 - (t / 0.38) ** 2);
        const hop = t > 0.38 ? Math.max(0, Math.sin((t - 0.38) * 12)) * Math.exp(-(t - 0.38) * 6) : 0;
        mesh.position.y = p.y + 0.6 + fall * 9 + hop * 0.7;
        mesh.rotation.z = fall * 0.7;
        if (!fall && !item.landed && this.near(p.x, p.z)) {
          item.landed = true;
          for (let i = 0; i < 7; i += 1) this.fx.dust(p.x + rnd(1.6), p.y + 0.2, p.z + rnd(1.6), 1, this.theme.dust, [rnd(6), 1.2, rnd(6)], 0.45, 0.8);
        }
        if (t > 1.2) {
          mesh.position.y = p.y + 0.6;
          item.since = undefined;
        }
      }
      if (p.loot) {
        mesh.position.y = p.y + 1.1 + Math.sin(this.time * 3 + p.s) * 0.18;
        mesh.rotation.set(0.5 + Math.sin(this.time * 2.2 + p.s) * 0.14, 0, Math.sin(this.time * 2.7 + p.s) * 0.2);
      }
      if (this.near(p.x, p.z)) {
        const [r, g, b] = item.rgb ??= new THREE.Color(item.look.color).convertLinearToSRGB().toArray();
        this.fx.batch.put(p.x, p.y + 0.13, p.z, 4.6 + Math.sin(this.time * 4 + p.s) * 0.5, r, g, b, 0.34, 0, FRAME.glow, 1, -1);
      }
    }
    if (items.size > race.pickups.length) {
      const live = new Set(race.pickups);
      for (const [p, { mesh }] of items) {
        if (live.has(p)) continue;
        scene.remove(mesh);
        items.delete(p);
      }
    }
  }

  weapons(dt) {
    const { race, fx } = this;
    const { batch } = fx;
    for (const b of race.bullets) {
      if (!this.near(b.x, b.z)) continue;
      const mine = b.owner.player;
      batch.put(b.x, b.y, b.z, 0.62, 1, mine ? 0.72 : 0.42, mine ? 0.22 : 0.16, 0.85, 0, FRAME.streak, 1, 6, b.vx, 0, b.vz);
      batch.put(b.x, b.y, b.z, 0.26, 1, 0.97, 0.8, 1, 0, FRAME.streak, 1, 9, b.vx, 0, b.vz);
    }
    this.placeAll(this.shells, race.missiles, (d, m) => {
      d.position.set(m.x, m.y, m.z);
      d.rotation.set(0, m.h, 0);
    });
    this.trailT = (this.trailT ?? 0) - dt;
    const puff = this.trailT <= 0;
    if (puff) this.trailT = 0.016 / this.density;
    for (const m of race.missiles) {
      const bx = m.x - Math.sin(m.h) * 0.9;
      const bz = m.z - Math.cos(m.h) * 0.9;
      batch.put(bx, m.y, bz, 2.6, 1, 0.66, 0.25, 1, this.time * 40, FRAME.star, 1, 0);
      batch.put(m.x, 0.14, m.z, 8, 1, 0.55, 0.2, 0.5, 0, FRAME.glow, 1, -1);
      if (puff) {
        fx.add(bx, m.y, bz, { v: [rnd(1), 0.5, rnd(1)], from: '#fff3dc', to: '#b9aa98', size: 0.5, grow: 1.9, life: 1.1 + Math.random() * 0.4, alpha: 0.62, drag: 1 });
        fx.add(bx, m.y, bz, { v: [-Math.sin(m.h) * 5, 0, -Math.cos(m.h) * 5], from: '#ffe9a0', to: '#ff5a18', size: 0.9, life: 0.13, frame: FRAME.flame, glow: 1 });
      }
    }
    // Player's locked-on rival gets a rotating mark
    for (const m of race.missiles) {
      if (!m.owner.player || !m.target || m.target.dead) continue;
      batch.put(m.target.x, m.target.y + 0.2, m.target.z, 7.4 + Math.sin(this.time * 14), 1, 0.25, 0.12, 0.8, 0, FRAME.ring, 1, -1);
    }
    this.placeAll(this.mines, race.mines, (d, m) => {
      d.position.set(m.x, m.y + 0.19, m.z);
      d.rotation.set(0, m.x, 0);
    });
    const blink = Math.sin(this.time * 14) > 0 ? 1 : 0.25;
    for (const m of race.mines) if (this.near(m.x, m.z)) {
      batch.put(m.x, m.y + 0.5, m.z, 1.5, 1, 0.16, 0.08, blink, 0, FRAME.glow, 1, 0);
      batch.put(m.x, m.y + 0.13, m.z, 4.4, 1, 0.16, 0.08, blink * 0.4, 0, FRAME.glow, 1, -1);
    }
    const d = this.dummy;
    race.drums.forEach((drum, i) => {
      if (drum.fuse && !drum.dead && Math.random() < 0.5) fx.flame(drum.x + rnd(0.6), 1.6, drum.z + rnd(0.6), 1.2);
      if (!drum.dead || drum.cleared) return;
      drum.cleared = true;
      d.scale.setScalar(0);
      d.updateMatrix();
      this.world.drums.setMatrixAt(i, d.matrix);
      this.world.drums.instanceMatrix.needsUpdate = true;
      d.scale.setScalar(1);
      fx.burn(drum.x, 0, drum.z, 6, 1.1);
    });
  }

  emitters(dt) {
    const { fx } = this;
    const { batch } = fx;
    for (const e of this.world.emitters) {
      if (!this.near(e.x, e.z, 46)) continue;
      if (e.type === 'fire') {
        batch.put(e.x, 0.15, e.z, 13 + Math.sin(this.time * 13 + e.x) * 0.8, 1, 0.5, 0.16, 0.36, 0, FRAME.glow, 1, -1);
        batch.put(e.x, e.y + 0.6, e.z, 5, 1, 0.55, 0.2, 0.4, 0, FRAME.glow, 1, 0);
      } else if (e.type === 'lamp') batch.put(e.x, e.y, e.z, 4, 1, 0.75, 0.35, 0.8, 0, FRAME.glow, 1, 0);
      else if (e.type === 'beacon') batch.put(e.x, e.y, e.z, 6, 1, 0.15, 0.08, Math.max(0, Math.sin(this.time * 3)) * 0.9, 0, FRAME.glow, 1, 0);
      else if (e.type === 'flood') {
        batch.put(e.x, e.y, e.z, 11, 0.9, 0.95, 1, 0.75, 0, FRAME.glow, 1, 0);
        batch.put(e.x, 0.12, e.z + 8, 44, 0.75, 0.85, 1, 0.24, 0, FRAME.glow, 1, -1);
      }
      e.wait -= dt;
      if (e.wait > 0) continue;
      if (e.type === 'fire') {
        e.wait = 0.05;
        fx.flame(e.x + rnd(0.6), e.y, e.z + rnd(0.6), 1.7);
        if (Math.random() < 0.25) fx.soot(e.x, e.y + 1.8, e.z, 0.8, '#3a332e', 0.35);
      } else if (e.type === 'smoke') {
        e.wait = 0.13;
        fx.soot(e.x + rnd(0.6), e.y, e.z + rnd(0.6), 0.9, '#37302b', 0.45);
        if (Math.random() < 0.5) fx.flame(e.x + rnd(0.7), e.y, e.z + rnd(0.7), 0.9);
      } else if (e.type === 'chimney' || e.type === 'steam') {
        e.wait = 0.2;
        fx.add(e.x, e.y, e.z, { v: [1.4, 2.4, -0.6], from: '#efeae2', size: 0.8, grow: 3.2, life: 2.6, alpha: 0.4, drag: 0.4, fadeIn: 0.15, spin: rnd(0.6) });
      } else if (e.type === 'spark') {
        e.wait = 0.06 + (Math.sin(this.time * 0.9 + e.x) > 0.2 ? 0 : 1);
        fx.sparks(e.x, e.y, e.z, 3, 7, [4, 2, 0], '#ffb050');
      } else e.wait = 1;
    }
  }

  weather(dt) {
    const { fx, focus: f, theme } = this;
    const each = (rate, fn) => {
      this.skyT = (this.skyT ?? 0) + rate * this.density * dt;
      for (; this.skyT >= 1; this.skyT -= 1) fn(f.x + rnd(74), f.z + rnd(60));
    };
    if (theme.weather === 'rain') {
      each(420, (x, z) => {
        if (Math.random() < 0.6) fx.add(x, 16 + Math.random() * 12, z, { v: [-7, -48, 3], from: '#c7dde2', size: 0.16, stretch: 24, life: 0.45, frame: FRAME.streak, alpha: 0.62, glow: 0.35 });
        else fx.add(x, 0.13, z, { from: '#d6e8ea', size: 0.15, grow: 0.75, life: 0.24, frame: FRAME.ring, flat: true, alpha: 0.34 });
      });
    } else if (theme.weather === 'snow') {
      each(75, (x, z) => fx.add(x, 14 + Math.random() * 14, z, { v: [-3 + rnd(3), -6 - Math.random() * 3, 1.5 + rnd(2)], from: '#ffffff', size: 0.16 + Math.random() * 0.2, life: 3.4, frame: FRAME.flake, alpha: 0.9, fadeIn: 0.1 }));
    } else if (theme.weather === 'dust') {
      each(7, (x, z) => fx.add(x - 8, 1 + Math.random() * 2, z, { v: [9 + rnd(4), 0.3, 1.5 + rnd(2)], from: theme.dust, size: 5, grow: 8, life: 3.4, alpha: 0.1, fadeIn: 0.4, spin: rnd(0.3) }));
    } else if (theme.weather === 'leaves') {
      each(9, (x, z) => fx.add(x, 7 + Math.random() * 9, z, { v: [2.6 + rnd(3), -2.2, 1 + rnd(2)], from: ['#d9a53a', '#b8642a', '#93a94a'][Math.floor(Math.random() * 3)], size: 0.42, life: 4, frame: FRAME.leaf, turn: rnd(6), spin: rnd(7), fadeIn: 0.1 }));
    } else if (theme.weather === 'embers') {
      each(16, (x, z) => fx.add(x, 0.5, z, { v: [rnd(3) + 1, 3 + Math.random() * 3, rnd(3)], from: '#ffd27a', to: '#ff4a12', size: 0.24, life: 3, frame: FRAME.glow, glow: 1, fadeIn: 0.15 }));
    }
  }

  update(dt, blend) {
    const { race } = this;
    this.time += dt;
    this.world.update(this.time);
    if (this.lampsOff > 0 && (this.lampsOff -= dt) <= 0) for (const l of this.world.lamps) l.material.color.set(0x3a2a12);
    this.loose.update(dt, race.cars);
    for (const v of this.cars) this.updateCar(v, dt, blend);
    this.syncItems();
    this.weapons(dt);
    this.emitters(dt);
    this.weather(dt);
    this.moveFlyers(dt);
    this.fx.update(dt);
    this.updateCamera(dt, blend);
  }

  placeAll(mesh, list, set) {
    const count = Math.min(list.length, mesh.instanceMatrix.count);
    const d = this.dummy;
    d.scale.setScalar(1);
    for (let i = 0; i < count; i += 1) {
      set(d, list[i]);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }

  updateCamera(dt, blend) {
    let { player: c } = this.race;
    // After a wreck the camera follows the leader
    if (!c || (c.dead && this.race.endT < 1.6)) c = this.race.order[0];
    const lead = 0.42;
    const tx = lerp(c.px, c.x, blend) + c.vx * lead;
    const tz = lerp(c.pz, c.z, blend) + c.vz * lead;
    const k = 1 - Math.exp(-dt * 4.5);
    this.focus.x = lerp(this.focus.x, tx, k);
    this.focus.z = lerp(this.focus.z, tz, k);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    const s = this.shake ** 2 * 0.9;
    // Swoops down to the grid while the lamps count
    const swoop = this.race.countdown > 0 ? clamp((this.race.countdown - 1) / 2.6, 0, 1) ** 2 : 0;
    const zoom = this.distance * (1 + clamp(Math.abs(c.speed) / 40, 0, 1) * 0.1 - swoop * 0.42);
    this.camera.position.set(
      this.focus.x + Math.sin(this.time * 61) * s,
      Math.sin(TILT) * zoom,
      this.focus.z + Math.cos(TILT) * zoom + Math.cos(this.time * 53) * s,
    );
    this.camera.rotation.set(-TILT, 0, Math.sin(this.time * 47) * s * 0.01);
    this.sun.target.position.set(this.focus.x, 0, this.focus.z - 3);
    this.sun.position.copy(this.sun.target.position).add(this.sunAt);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.world.dispose();
    this.fx.dispose();
    this.sun.shadow.map?.dispose();
    for (const v of this.cars) {
      v.callout?.dispose();
      v.ring.geometry.dispose();
      v.ring.material.dispose();
      v.wear.dispose();
    }
    for (const f of this.flyers) f.wear?.dispose();
    for (const m of [this.mines, this.shells, this.skids]) {
      m.geometry.dispose();
      m.material.dispose();
      m.dispose();
    }
  }
}
