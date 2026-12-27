// A car that drives itself through the garage. Both axles follow a route, the body rests on springs,
// and the engine is cranked, pulls away and is switched off again.
import * as THREE from 'three';
import { getShowModel } from './vehicles.js';
import { Engine, Loop, play } from './audio.js';
import { CARS } from './cars.js';
import { PARTS_LOST, stageOf } from './damage.js';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const rnd = (k) => (Math.random() - 0.5) * k;
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export const DECK = 0.17; // wheel height on the lowered turntable
const DECK_R = 2.72;
const CRANK = 0.62; // seconds until the engine catches
const STARTER_RATE = { mn128: 1.06, mn212: 1, mn300: 0.94, xlh9145: 0.92, batman: 0.88, spray: 1.16 };

const step = ({ x, z, h, bend }, s) => (bend
  ? { x: x + (Math.cos(h) - Math.cos(h + bend * s)) / bend, z: z + (Math.sin(h + bend * s) - Math.sin(h)) / bend, h: h + bend * s }
  : { x: x + Math.sin(h) * s, z: z + Math.cos(h) * s, h });

// Lines and arcs in a row: [length, turn per metre]. Runs on straight beyond both ends.
export class Route {
  constructor(x, z, h, pieces) {
    this.parts = [];
    this.length = 0;
    let at = { x, z, h };
    for (const [len, bend = 0] of pieces) {
      const part = { ...at, bend, from: this.length, len };
      this.parts.push(part);
      this.length += len;
      at = step(part, len);
    }
  }

  at(s) {
    const { parts } = this;
    const p = parts.find((q) => s < q.from + q.len) ?? parts[parts.length - 1];
    return step(p, s - p.from);
  }
}

// Height of the ground: the steel turntable stands a little proud of the floor
const ground = (x, z) => DECK * (1 - smoothstep(Math.hypot(x, z), DECK_R - 0.05, DECK_R + 0.42));

// Soft shadow that ties a car to the ground
let shade = null;
function shadow({ front, rear }) {
  if (!shade) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.filter = 'none';
    for (let y = 0; y < 128; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const edge = Math.hypot(Math.max(0, Math.abs(x - 63) - 26) / 37, Math.max(0, Math.abs(y - 63) - 36) / 27);
        ctx.fillStyle = `rgba(0,0,0,${Math.max(0, 1 - edge) ** 1.7})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    shade = {
      geo: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      mat: new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    };
  }
  const mesh = new THREE.Mesh(shade.geo, shade.mat);
  mesh.scale.set(3, 1, front - rear + 2.6);
  mesh.position.set(0, 0.012, (front + rear) / 2);
  return mesh;
}

// Damped spring towards a moving goal
class Spring {
  constructor(speed, damping) {
    this.k = speed * speed;
    this.d = 2 * damping * speed;
    this.reset(0);
  }

  reset(x) {
    this.x = x;
    this.v = 0;
    this.goal = x;
  }

  update(goal, dt, offset = 0) {
    const pace = dt > 0 ? (goal - this.goal) / dt : 0;
    this.goal = goal;
    const n = Math.ceil(dt / 0.01);
    for (let i = 0; i < n; i += 1) {
      this.v += ((goal + offset - this.x) * this.k + (pace - this.v) * this.d) * (dt / n);
      this.x += this.v * (dt / n);
    }
    return this.x - goal;
  }
}

export class Ride {
  constructor(key, hp, fx, gear) {
    this.key = key;
    this.fx = fx;
    this.model = getShowModel(key);
    this.model.rest();
    this.wear(gear);
    this.gunV = 0; // barrels that were just fitted get a test turn
    this.car = new THREE.Group();
    this.car.add(this.model.root);
    this.slot = new THREE.Group();
    this.slot.rotation.order = 'YXZ';
    this.slot.add(this.car, shadow(this.model.axles));
    this.engine = new Engine(key, CARS[key].vmax, 0.4);
    this.tyres = new Loop('asphalt');
    this.gravel = new Loop('gravel');
    this.motor = 'off'; // off | crank | on
    this.motorT = 0;
    this.stopIn = Infinity; // seconds until the driver turns the key
    this.brakeIn = Infinity;
    this.soldIn = Infinity;
    this.revs = []; // [from, to] seconds after the start
    this.lit = 0;
    this.route = null;
    this.s = this.v = this.a = this.steer = 0;
    this.time = rnd(9);
    this.smokeT = 0;
    this.heave = new Spring(11, 0.3);
    this.pitch = new Spring(9.5, 0.27);
    this.roll = new Spring(9.5, 0.3);
    this.onDeck = [true, true];
    this.hpTo = hp;
    this.wearAs(hp);
  }

  // Stands still at a spot, without any swinging
  stand(x, y, z, h) {
    this.route = null;
    this.s = this.v = this.a = this.steer = 0;
    this.slot.visible = true;
    this.slot.position.set(x, y, z);
    this.slot.rotation.set(0, h, 0);
    this.settle();
  }

  settle() {
    this.heave.reset(this.slot.position.y);
    this.pitch.reset(this.slot.rotation.x);
    this.roll.reset(0);
  }

  // Puts on the parts of its upgrades; returns where something changed
  wear(gear, options) {
    const { model } = this;
    const changed = model.gear.fit(gear, options);
    model.root.position.y = model.gear.rise;
    return changed;
  }

  /* ----- the driver ----- */

  ignite() {
    this.stopIn = Infinity;
    if (this.motor !== 'off') return;
    this.motor = 'crank';
    this.motorT = 0;
    this.engine.rpm = 230;
    play('starter', 1, { rate: STARTER_RATE[this.key], pan: this.slot.position.x / 9 });
  }

  // Comes from outside with the engine already warm
  running() {
    this.motor = 'on';
    this.motorT = 9;
    this.lit = 1;
  }

  kill() {
    if (this.motor === 'on') this.roll.v += 0.22;
    this.motor = 'off';
    this.stopIn = Infinity;
  }

  // The new owner starts the car once the money is counted, and tries the throttle
  showOff() {
    this.ignite();
    const t = this.motor === 'crank' ? CRANK : this.motorT;
    this.revs = [[t + 0.45, t + 0.68], [t + 1, t + 1.36]];
    this.stopIn = t - this.motorT + 2.5;
  }

  // back: tail first; stop: brakes so that it stands at the end of the route
  go(route, { back = false, top = 8, push = 6, brake = 6, stop = false } = {}) {
    Object.assign(this, { route, back, top, push, brake, stop, s: 0, arrived: false });
    this.follow();
    if (stop) {
      // Already rolling when it comes into view
      this.v = top;
      this.settle();
      this.onDeck = [false, false];
    }
  }

  // Puts both axles on the route
  follow() {
    const { route, back, s, slot } = this;
    const { front, rear } = this.model.axles;
    const side = back ? -1 : 1;
    const f = route.at(s + front * side);
    const r = route.at(s + rear * side);
    const [hf, hr] = [ground(f.x, f.z), ground(r.x, r.z)];
    const k = -rear / (front - rear); // the car's middle between the axles
    slot.position.set(lerp(r.x, f.x, k), lerp(hr, hf, k), lerp(r.z, f.z, k));
    slot.rotation.y = Math.atan2(f.x - r.x, f.z - r.z);
    slot.rotation.x = Math.atan2(hr - hf, front - rear);
    this.steer = wrap(f.h + (back ? Math.PI : 0) - slot.rotation.y);
    // Every axle rumbles over the edge of the steel plate
    [f, r].forEach((p, i) => {
      const on = Math.hypot(p.x, p.z) < DECK_R + 0.15;
      if (on === this.onDeck[i]) return;
      this.onDeck[i] = on;
      play('plate', clamp(0.35 + this.v * 0.07, 0, 0.9), { rate: on ? 1 : 1.12, pan: slot.position.x / 9 });
    });
  }

  roam(dt) {
    const left = this.route.length - this.s;
    const before = this.v;
    const want = this.stop ? Math.min(this.top, Math.sqrt(2 * this.brake * Math.max(0, left))) : this.top;
    this.v = Math.min(want, this.v + this.push * dt);
    this.s += Math.min(this.v * dt, this.stop ? left : Infinity);
    this.a += ((this.v - before) / dt - this.a) * Math.min(1, dt * 16);
    const h = this.slot.rotation.y;
    this.follow();
    this.turn = wrap(this.slot.rotation.y - h) / dt;
    if (left - this.v * dt > 0.004 && (this.stop || left > 0)) return;
    this.arrived = true;
    if (!this.stop) return;
    this.route = null;
    this.v = 0;
    this.brakeIn = 0.3;
    if (this.stopIn === Infinity) this.stopIn = 1;
  }

  /* ----- body health ----- */

  wearAs(hp) {
    const { model } = this;
    this.hp = hp;
    model.wear.preset(hp);
    model.setLost(PARTS_LOST[stageOf(hp)]);
    model.wear.update(0, hp, model.root, true);
  }

  // Repairs show while the welder works; a car back from a race is simply as it is
  condition(dt, still) {
    const { model, fx } = this;
    if (this.hp !== this.hpTo) {
      if (this.hpTo > this.hp && !still) this.hp = Math.min(this.hpTo, this.hp + dt * 48);
      else {
        this.hp = this.hpTo;
        model.wear.preset(this.hp);
      }
      model.setLost(PARTS_LOST[stageOf(this.hp)]);
    }
    model.wear.update(dt, this.hp, model.root);
    const stage = stageOf(this.hp);
    this.smokeT -= dt;
    if (stage < 3 || this.smokeT > 0) return;
    this.smokeT = 0.09;
    const p = this.slot.localToWorld(new THREE.Vector3(rnd(0.5), 1.35, 1.15 + rnd(0.4)));
    fx.add(p.x, p.y, p.z, { v: [rnd(0.3), 0.9, rnd(0.3)], from: stage > 3 ? '#4a433d' : '#e9e4da', to: '#8d857b', size: 0.22, grow: 1, life: 1.6, alpha: stage > 3 ? 0.36 : 0.26, drag: 0.4, spin: rnd(0.8), fadeIn: 0.15 });
    if (stage > 4 && Math.random() < 0.25) fx.sparks(p.x, p.y, p.z, 3, 3, [0, 1, 0], '#8fc8ff');
  }

  /* ----- per frame ----- */

  exhaust(thick) {
    const { rear, radius } = this.model.axles;
    const p = this.slot.localToWorld(new THREE.Vector3(0.38 + rnd(0.1), radius, rear - 0.7));
    const out = new THREE.Vector3(rnd(0.5), 0.2 + Math.random() * 0.3, -0.9 - Math.random() * 1.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.slot.rotation.y);
    this.fx.add(p.x, p.y, p.z, { v: out.toArray(), from: '#cfcac3', to: '#97928b', size: 0.1, grow: 1.1, life: 0.8 + Math.random() * 0.7, alpha: thick, drag: 1.3, spin: rnd(1.4), fadeIn: 0.06 });
  }

  // glow: lights stay on although the engine is off; volume: 0..1
  update(dt, { glow = false, volume = 1, still = false } = {}) {
    if (dt <= 0) return;
    const { model, slot } = this;
    this.time += dt;
    this.turn = 0;
    if (this.route) this.roam(dt);
    else this.a += -this.a * Math.min(1, dt * 18);

    if ((this.brakeIn -= dt) <= 0) {
      this.brakeIn = Infinity;
      play('handbrake', volume, { pan: slot.position.x / 9 });
    }
    if ((this.soldIn -= dt) <= 0) {
      this.soldIn = Infinity;
      this.showOff();
    }
    if ((this.stopIn -= dt) <= 0) this.kill();
    this.motorT += dt;
    if (this.motor === 'crank' && this.motorT >= CRANK) {
      this.motor = 'on';
      this.roll.v -= 0.16;
    }
    const on = this.motor === 'on';
    const near = slot.position.z;

    // Wheels
    const ahead = this.back ? -1 : 1;
    model.wheelSpinners.forEach((w, i) => { w.rotation.x += (this.v * ahead * dt) / model.axles.radii[i]; });
    for (const k of model.frontSteeringKnuckles) k.rotation.y = this.steer;
    model.steeringBarGroup.position.x = -Math.sin(this.steer) * 0.09;

    // The body squats, dives and leans; a running engine makes it tremble
    const lift = clamp(this.heave.update(slot.position.y, dt), -0.08, 0.1);
    const pitch = clamp(this.pitch.update(slot.rotation.x, dt, -this.a * ahead * 0.0085), -0.075, 0.075);
    const roll = clamp(this.roll.update(0, dt, this.v * this.turn * 0.0075), -0.075, 0.075);
    const shake = still ? 0 : this.motor === 'crank' ? Math.sin(this.time * 50) * 0.0045 : on ? Math.sin(this.time * 88) * 0.0011 : 0;
    model.bodyGroup.position.y = lift;
    model.bodyGroup.rotation.set(pitch, 0, roll + shake);
    model.shocksGroup.position.y = lift * 0.45;
    model.shocksGroup.scale.y = 1 - lift * 0.25;

    model.gear.update(dt);
    this.gunV *= Math.exp(-dt * 1.7);
    for (const b of model.gear.barrels) b.rotation.z += this.gunV * dt;

    // Lights come on with the engine and fade after it
    const lit = on || glow ? 1 : this.motor === 'crank' ? 0.35 : 0;
    this.lit += clamp(lit - this.lit, -dt * 1.5, dt * 7);
    model.setLights(this.lit);

    // Engine: louder on the throttle, dull behind the wall
    const rev = this.revs.some(([from, to]) => this.motorT > from && this.motorT < to);
    const gas = rev ? 0.95 : this.motorT < CRANK + 0.24 ? 0.4 : !this.route ? 0 : this.a > 0.5 ? 0.3 + 0.45 * Math.min(1, this.a / this.push) : this.a < -0.5 ? 0 : 0.22;
    const wall = near < -9 ? clamp((Math.abs(slot.position.x) - 2.4) / 3, 0, 1) : 0;
    const far = clamp(Math.max((-near - 6) / 16, wall * 0.62), 0, 0.8);
    const pan = clamp(slot.position.x / 9, -0.7, 0.7);
    const loud = volume * (1 - far * 0.72) * (near > 2 ? 1 + Math.min(0.5, (near - 2) * 0.09) : 1);
    this.engine.update(dt, { speed: this.v, gas, on, volume: 0.62 * loud, pan, far });
    const roar = Math.min(1, this.v / 8) * loud;
    const yard = smoothstep(-near, 8.4, 10);
    this.tyres.set(0.055 * roar * (1 - yard), { rate: 0.6 + this.v * 0.035, pan, soft: 0.06 });
    this.gravel.set(0.11 * roar * yard, { rate: 0.7 + this.v * 0.03, pan, cut: 9000 * (1 - far * 0.7), soft: 0.06 });

    // Dust only rises from the dirt outside
    if (!still && this.v > 2 && near < -8.6) {
      const p = slot.position;
      const back = new THREE.Vector3(0, 0, model.axles.rear * ahead).applyAxisAngle(new THREE.Vector3(0, 1, 0), slot.rotation.y);
      if (Math.random() < dt * 26) this.fx.dust(p.x + back.x + rnd(1.6), 0.15, p.z + back.z, 0.42, '#b98f66', [rnd(0.8), 0.5, rnd(0.8)], 0.2, 1.2);
    }
    // A cold engine smokes for a moment
    const fresh = this.motorT < CRANK + 0.7;
    if (on && !still && Math.random() < dt * (fresh ? 26 : 5)) this.exhaust(fresh ? 0.15 : 0.08);
    this.condition(dt, still);
  }

  hush() {
    this.engine.quiet();
    this.tyres.set(0);
    this.gravel.set(0);
  }

  dispose() {
    this.engine.stop();
    this.tyres.stop();
    this.gravel.stop();
    this.slot.removeFromParent();
  }
}
