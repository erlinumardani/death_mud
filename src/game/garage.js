// The workshop behind the menus: cars drive in, get worked on and leave through the door for the race
import * as THREE from 'three';
import { getShowModel } from './vehicles.js';
import { Effects, FRAME } from './effects.js';
import { NO_GEAR, mountOf } from './gear.js';
import { DOOR_Z, buildRoom } from './room.js';
import { Loop, play } from './audio.js';
import { CAR_KEYS } from './cars.js';
import { DECK, Ride, Route, wrap } from './ride.js';

const { lerp, clamp } = THREE.MathUtils;
const rnd = (k) => (Math.random() - 0.5) * k;
const ease = (t) => t * t * (3 - 2 * t);

// Where the camera stands for every tab: position, look-at, field of view.
// The second group looks at one part of the car on the raised lift.
const SHOTS = {
  title: { eye: [-1.6, 1.2, 10], aim: [0, 1.75, -0.6], fov: 36 },
  race: { eye: [-2.8, 2.2, 10], aim: [0, 1.5, -0.6], fov: 34 },
  shop: { eye: [6.4, 2.1, 8.8], aim: [0, 2.2, 0], fov: 36 },
  dealer: { eye: [0, 3.1, 10.8], aim: [0, 1.25, 0], fov: 32 },
  market: { eye: [-2.4, 2.5, 3.4], aim: [-6.5, 1.95, -5], fov: 40 },
  table: { eye: [7.2, 3.4, 9.8], aim: [0.2, 2, -2], fov: 36 },
  result: { eye: [-0.6, 1.4, 9.8], aim: [0, 1.5, 0], fov: 35 },
  gun: { eye: [3.4, 4.1, 6.6], aim: [0, 2.95, 1.3], fov: 30 },
  launcher: { eye: [4.2, 4.7, 5.8], aim: [0, 3.75, -0.5], fov: 33 },
  engine: { eye: [1.9, 4.5, 5.7], aim: [0, 3, 1.1], fov: 28 },
  tire: { eye: [5.8, 2.3, 4.7], aim: [0.7, 2, 0.7], fov: 30 },
  armor: { eye: [4.9, 2.7, 6.7], aim: [0, 2.35, 0.8], fov: 33 },
};
const SPOT = { x: 0, z: 0, h: 0.62 }; // where a parked car stands
// Cars leave to the left behind the wall and arrive from the right, nose first. With these bends and this
// head start every pair of cars keeps half a metre between them and clears the door posts.
const BEND = 5;
const TURN = BEND * (Math.PI / 2);
const WAY_OUT = new Route(0, 0, Math.PI, [[6.5], [TURN, 1 / BEND], [4]]);
const WAY_IN = new Route(BEND + 2.4, -6.5 - BEND, -Math.PI / 2, [[2.4], [TURN, 1 / BEND], [6.5]]);
const TO_RACE = new Route(0, 0, Math.PI, [[40]]); // straight out towards the arena
const GAP = 8.3;

export class Garage {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0c0b0b);
    this.scene.environmentIntensity = 0.75;
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
    this.time = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.shot = 'title';
    this.eye = new THREE.Vector3(0, 2.6, 15);
    this.aim = new THREE.Vector3(...SHOTS.title.aim);
    this.fov = SHOTS.title.fov;
    this.motion = null; // running car move: { out, gone } while cars change places, { done } on the way to a race
    this.job = null; // running repair or upgrade
    this.lift = 0;
    this.liftTo = 0;
    this.door = 0.32;
    this.doorTo = 0.32;
    this.liftV = this.doorV = 0;
    this.spin = 0; // turntable speed
    this.want = null; // car the menu asked for
    this.ride = null; // car on show
    this.guest = null; // car on its way out
    this.glamour = 0; // showroom light
    this.cold = [...CAR_KEYS]; // cars still to be prepared, and the parts of the one at hand
    this.parts = [];
    this.warmIn = 1.5;
    this.unseen = new THREE.Group();
    this.unseen.position.y = -70;
    this.scene.add(this.unseen);
    this.hum = new Loop('hall');
    this.sounds = { door: new Loop('shutter', 'around', 0.35), hoist: new Loop('hoist', 'around', 0.3), valve: new Loop('steam', 'around', 0.2), table: new Loop('table') };

    this.gear = NO_GEAR; // what the car on show should carry
    this.stale = false; // it still has to be fitted
    this.focus = null; // part the workshop looks at
    this.offset = 1; // how far the picture makes room for the panel
    Object.assign(this, buildRoom(renderer, this.scene));
    this.buildLights();
    this.fx = new Effects(this.scene, { density: matchMedia('(pointer: coarse)').matches ? 0.5 : 1, lights: 1 });
  }

  get slot() { return this.ride.slot; }
  get model() { return this.ride.model; }
  get cars() { return this.guest && this.guest !== this.ride ? [this.ride, this.guest] : [this.ride]; }

  buildLights() {
    const { scene } = this;
    this.sky = new THREE.HemisphereLight(0xe6ebf4, 0x4a3828, 0.95);
    scene.add(this.sky);
    // Headlights: one for the car on show, one shared by its tail and a second car
    this.beams = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 3, 1.6));
    scene.add(...this.beams);
    this.lamp = new THREE.SpotLight(0xfff0dc, 260, 26, 0.74, 0.8);
    this.lamp.position.set(3.2, 8.8, 5.4);
    this.lamp.target.position.set(0, 0.6, 0);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(2048, 2048);
    this.lamp.shadow.bias = -0.0005;
    this.lamp.shadow.normalBias = 0.02;
    // Evening sun through the door, a cool rim from the back, neon beside the door, a red bulb over the armoury
    this.sun = new THREE.SpotLight(0xff7a2e, 0, 34, 0.42, 0.6);
    this.sun.position.set(-2.4, 5, DOOR_Z - 9);
    this.sun.target.position.set(0.6, 0, 0);
    const rim = new THREE.DirectionalLight(0xa9c8ff, 1.5);
    rim.position.set(-6, 5.5, -7);
    // Soft light from where the camera stands, so that the near side of a car never drowns
    const fill = new THREE.DirectionalLight(0xffe9d2, 0.9);
    fill.position.set(-3, 3.5, 9);
    const neon = new THREE.PointLight(0xff4a22, 22, 9, 1.7);
    neon.position.set(6.9, 3.5, DOOR_Z + 1.3);
    this.red = new THREE.PointLight(0xff5a30, 40, 9, 1.6);
    scene.add(this.lamp, this.lamp.target, this.sun, this.sun.target, rim, fill, neon, this.red);
  }

  /* ----- commands from the menus ----- */

  // focus: the part of the car the workshop looks at
  show(shot, focus = null) {
    this.shot = SHOTS[shot] ? shot : 'race';
    this.focus = shot === 'shop' && SHOTS[focus] ? focus : null;
    this.liftTo = shot === 'shop' && !this.motion ? 1 : 0; // the plate stays down until the cars have changed places
    this.doorTo = { race: 0.66, title: 0.66, dealer: 1 }[shot] ?? 0.2;
  }

  // Gets the other cars ready in small bites, so that the first look at each does not stutter. One frame builds
  // a car, the next ones hand it to the graphics card, a few parts at a time and far below the floor.
  warmUp(dt) {
    this.unseen.clear();
    if (this.motion || (this.warmIn -= dt) > 0) return;
    if (!this.parts.length) {
      const key = this.cold.shift();
      this.warmIn = key ? 0.5 : Infinity;
      if (!key) return;
      const { root } = getShowModel(key);
      root.traverseVisible((o) => { if (o.isMesh) this.parts.push(o); });
      if (!root.parent) this.renderer.compileAsync(root, this.camera, this.scene).catch(() => {});
      return;
    }
    for (const part of this.parts.splice(0, 10)) {
      const copy = part.clone(false);
      copy.frustumCulled = false;
      this.unseen.add(copy);
    }
    if (!this.parts.length) this.warmIn = 0.5;
  }

  // Drives the current car out and the new one in; the first car is simply there
  // hp: body health, shown as wear on the model; raced: show it at once instead of as a repair; gear: its parts
  park(key, hp = 100, raced = false, gear = this.gear) {
    this.want = key;
    this.wantHp = hp;
    this.gear = gear;
    this.stale = true;
    if (this.ride?.key === key && !this.motion?.out) {
      this.ride.hpTo = hp;
      if (raced) this.ride.wearAs(hp);
      return;
    }
    if (!this.ride || this.still || document.hidden) this.place(key);
    else if (!this.motion) this.swap();
  }

  // Puts a car on its spot without a drive
  place(key) {
    this.motion = null;
    this.guest?.dispose();
    this.guest = null;
    const h = this.ride?.slot.rotation.y ?? SPOT.h;
    this.enter(key);
    this.ride.stand(SPOT.x, DECK, SPOT.z, h);
    this.spin = 0;
  }

  enter(key) {
    if (this.ride !== this.guest) this.ride?.dispose();
    this.ride = new Ride(key, this.wantHp, this.fx, this.gear);
    this.stale = false;
    this.scene.add(this.ride.slot);
  }

  swap() {
    this.liftTo = 0;
    this.job = null;
    this.motion = { out: false };
    this.ride.ignite();
  }

  // Sparks and tools: part is a key of UPGRADES or repair; sold: the new owner starts the car
  work(part) {
    if (part === 'sold') {
      this.ride.soldIn = 0.7;
      return;
    }
    this.job = { part, t: 0, wait: 0, done: 0 };
    // The old part is still on the car, also when the new one had been tried on before
    if (this.gear[part] > 0 && !this.still) {
      this.ride.wear({ ...this.gear, [part]: this.gear[part] - 1 }, { pop: false });
      this.stale = true;
    }
    play(part === 'tire' ? 'ratchet' : 'weld');
  }

  // Bolts on what the menu asked for; options as in Gear.fit
  dressUp(options = {}) {
    const { ride } = this;
    const changed = ride.wear(this.gear, { pop: !this.still, ...options });
    if (!options.only) this.stale = false;
    if (this.still) return;
    for (const at of changed) {
      const p = ride.slot.localToWorld(new THREE.Vector3(...at));
      this.fx.add(p.x, p.y + 0.2, p.z, { from: '#ffe9c4', to: '#ff8a2a', size: 2.6, life: 0.13, frame: FRAME.star, glow: 1 });
    }
  }

  // Out through the door to the race; resolves when the car is in the open
  leave() {
    if (this.still || document.hidden) return Promise.resolve();
    // Another car was still on its way in: it is ready to go now
    if (this.motion) {
      this.place(this.want);
      this.slot.rotation.y = Math.PI * 0.75;
      this.ride.running();
      this.cut = true;
    }
    if (this.stale) this.dressUp({ pop: false });
    this.job = null;
    this.ride.car.position.set(0, 0, 0);
    this.liftTo = 0;
    return new Promise((done) => {
      this.motion = { done };
      this.ride.ignite();
      // The race starts even if the page stops drawing
      setTimeout(done, 7500);
    });
  }

  // Whoever has seen it before cuts the departure short
  skip() {
    this.motion?.done?.();
  }

  // The race takes over the loudspeakers
  hush() {
    this.hum.set(0);
    for (const s of Object.values(this.sounds)) s.set(0);
    this.ride.hush();
    this.guest?.hush();
  }

  back() {
    this.motion = null;
    this.guest?.dispose();
    this.guest = null;
    this.ride.kill();
    this.ride.stand(SPOT.x, DECK, SPOT.z, SPOT.h);
    this.spin = 0;
    this.door = 0.2;
    this.doorV = this.liftV = this.lift = 0;
    this.offset = 1;
    this.cut = true;
  }

  /* ----- per frame ----- */

  resize(width, height) {
    const { camera } = this;
    this.wide = width / height > 1.05;
    camera.aspect = width / height;
    // Keeps the car clear of the panel: beside it on wide screens, above it on tall ones
    const panel = width > 1100 ? Math.min(490, width * 0.43) : Math.max(width * 0.43, Math.min(400, width * 0.54));
    this.room = { width, height, x: this.wide ? panel * 0.47 : 0, y: this.wide ? 0 : height * 0.27 };
    this.pull = this.wide ? 1 : clamp(0.95 / camera.aspect, 1.2, 2.1);
  }

  // Turns the plate with the weight of a car on it: to an angle, or on and on at a rate. True when it stands at the angle.
  turnTable(dt, { to = null, rate = 0, push = 5, top = 2.3 }) {
    const { slot } = this;
    const gap = to === null ? 0 : wrap(to - slot.rotation.y);
    if (to !== null && Math.abs(gap) < 0.006 && Math.abs(this.spin) < 0.08) {
      slot.rotation.y = to;
      this.spin = 0;
      return true;
    }
    const goal = to === null ? rate : Math.sign(gap) * Math.min(top, Math.sqrt(1.5 * push * Math.abs(gap)));
    this.spin += clamp(goal - this.spin, -push * 1.6 * dt, push * dt);
    slot.rotation.y += this.spin * dt;
    return false;
  }

  moveCars(dt) {
    const m = this.motion;
    const { ride, shot } = this;
    if (!m) {
      // The dealer shows the car from all sides; elsewhere it goes back to its parking angle, straight on the lift
      // after an arrival it first swings into a three-quarter view
      if (this.fresh && ride.slot.rotation.y > SPOT.h) this.fresh = false;
      const waiting = ride.brakeIn < Infinity;
      if (this.still) this.turnTable(1, { to: shot === 'shop' ? 0 : SPOT.h, push: 99, top: 99 });
      else if (shot === 'dealer') this.turnTable(dt, { rate: waiting ? 0 : this.fresh ? 0.85 : 0.27, push: this.fresh ? 1.3 : 0.5 });
      else this.turnTable(dt, { to: shot === 'shop' ? 0 : SPOT.h, push: 2.4, top: 1.5 });
      return;
    }
    this.doorTo = 1;
    const ready = ride.motor === 'on' && this.lift < 0.02;
    if (m.done) {
      // The plate turns the nose to the door, then the driver floors it
      if (!ride.route) {
        if (!this.turnTable(dt, { to: Math.PI, top: 3, push: 6.5 }) || !ready || this.door < 0.8) return;
        ride.go(TO_RACE, { top: 17, push: 9.5 });
        m.launch = 0.75;
      } else if (ride.s > 13.5) m.done();
      if ((m.launch -= dt) > 0) this.burnout(dt);
      if (ride.s > 22) ride.slot.visible = false;
      return;
    }
    if (!m.out) {
      if (this.want === ride.key) {
        // Changed their mind before the car had moved
        ride.stopIn = 0.5;
        ride.hpTo = this.wantHp;
        this.motion = null;
        this.show(this.shot);
        return;
      }
      // The plate brings the nearer end to the door; the car leaves forwards or in reverse
      const back = Math.abs(wrap(ride.slot.rotation.y)) < Math.PI / 2;
      if (!this.turnTable(dt, { to: back ? 0 : Math.PI }) || !ready || this.door < 0.4) return;
      ride.go(WAY_OUT, { back, top: back ? 7.6 : 9.5, push: back ? 6.5 : 8 });
      m.out = true;
      this.guest = ride;
      return;
    }
    if (this.guest === ride) {
      // The next car waits outside until there is room; the same car must be gone first
      if (ride.arrived || (ride.s > GAP && this.want !== ride.key)) {
        this.enter(this.want);
        this.ride.running();
        this.ride.go(WAY_IN, { top: 9, brake: 7, stop: true });
      }
      return;
    }
    if (this.guest?.arrived) {
      this.guest.dispose();
      this.guest = null;
    }
    if (!ride.arrived) return;
    this.deckTurn = this.hoist.rotation.y - ride.slot.rotation.y;
    this.guest?.dispose();
    this.guest = null;
    this.motion = null;
    this.fresh = true;
    if (this.want !== ride.key) this.swap();
    else this.show(this.shot);
  }

  // Tyre smoke and flying mud behind a car that leaves in a hurry
  burnout(dt) {
    const { fx, ride } = this;
    const { rear } = ride.model.axles;
    for (const side of [-1, 1]) {
      const p = ride.slot.localToWorld(new THREE.Vector3(side * 0.9, 0.1, rear));
      if (Math.random() < dt * 30) fx.dust(p.x, p.y + 0.1, p.z + 0.3, 0.42, '#a89a8a', [rnd(1.4), 0.9, 1.6 + rnd(1.2)], 0.2, 0.9);
      if (Math.random() < dt * 40) fx.add(p.x, p.y + 0.1, p.z + 0.4, { v: [rnd(2.4), 2.4 + rnd(1.6), 4 + rnd(2)], from: '#3d2918', size: 0.16 + Math.random() * 0.12, life: 0.7, frame: FRAME.drop, gravity: 9, alpha: 0.95 });
    }
  }

  // Shutter and hoist run up to speed and stop with a clank; the sound follows the movement
  machines(dt) {
    const { sounds } = this;
    const run = (at, to, v, up, down, push) => {
      const gap = to - at;
      const goal = Math.abs(gap) < 0.002 ? 0 : clamp(gap * 9, -down, up);
      return v + clamp(goal - v, -push * dt, push * dt);
    };
    const halt = (name, was, now, gap, volume) => {
      if (Math.abs(was) > 0.1 && Math.abs(now) <= 0.1 && Math.abs(gap) < 0.05) play(name, volume);
    };
    const { doorV, liftV } = this;
    this.doorV = run(this.door, this.doorTo, doorV, 0.86, 0.7, 4);
    this.door = clamp(this.door + this.doorV * dt, 0, 1);
    halt('clank', doorV, this.doorV, this.doorTo - this.door, this.doorTo === 1 || this.doorTo < 0.3 ? 0.55 : 0.25);
    this.liftV = run(this.lift, this.liftTo, liftV, 0.72, 0.95, 3);
    this.lift = clamp(this.lift + this.liftV * dt, 0, 1);
    halt('clank', liftV, this.liftV, this.liftTo - this.lift, 0.4);

    const [door, up] = [Math.abs(this.doorV), Math.max(0, this.liftV)];
    sounds.door.set(door > 0.04 ? 0.05 + door * 0.1 : 0, { rate: 0.72 + door * 0.36, soft: 0.05 });
    sounds.hoist.set(up > 0.04 ? 0.1 : 0, { rate: 0.86 + up * 0.2, soft: 0.07 });
    sounds.valve.set(this.liftV < -0.04 ? 0.045 : 0, { rate: 0.8, cut: 3200, soft: 0.09 });
    const spin = Math.abs(this.spin);
    sounds.table.set(spin > 0.02 ? 0.03 + spin * 0.045 : 0, { rate: 0.78 + spin * 0.22, soft: 0.12 });
    this.hum.set(0.05, { soft: 0.4 });
  }

  // Showroom light for the dealer: a brighter lamp on the car, a dim room, a glowing edge
  light(dt) {
    const show = this.shot === 'dealer' ? 1 : 0;
    this.glamour += clamp(show - this.glamour, -dt * 1.4, dt * 1.1);
    const g = ease(this.glamour);
    this.lamp.intensity = 260 + g * 120;
    this.sky.intensity = 0.95 - g * 0.3;
    this.strip.material.color.setRGB(1.1 + g * 1.5, 0.36 + g * 0.6, 0.06 + g * 0.16);
    this.shine.material.opacity = (0.3 + g * 0.45) * (1 - this.lift * 0.75);
    this.sun.intensity = 60 + this.door * 460;
    // Warning lights while the door runs or a car is under way
    const alarm = Math.abs(this.doorV) > 0.03 || this.motion ? 1 : 0;
    const blink = alarm * (0.5 + 0.5 * Math.sin(this.time * 9));
    for (const b of this.beacons) {
      b.material.color.setRGB(0.22 + blink * 2.2, 0.07 + blink * 0.72, 0.02);
      if (blink > 0.05) this.fx.batch.put(b.position.x, b.position.y, b.position.z + 0.1, 2.6, 1, 0.42, 0.08, blink * 0.7, 0, FRAME.glow, 1, 0);
    }
    const lamps = this.cars.flatMap((r) => r.model.lamps.filter((l) => l.intensity > 0).map((l, i) => ({ l, r, i }))).sort((a, b) => a.i - b.i);
    this.beams.forEach((beam, n) => {
      const { l, r } = lamps[n] ?? {};
      beam.intensity = l ? l.intensity * r.lit * (r.slot.visible ? 1 : 0) : 0;
      if (!l) return;
      beam.color.copy(l.color);
      beam.distance = l.distance;
      beam.decay = l.decay;
      r.slot.localToWorld(beam.position.copy(l.at));
    });
  }

  runJob(dt) {
    const j = this.job;
    this.gun.visible = false;
    if (!j) return;
    j.t += dt;
    j.wait -= dt;
    const { fx, ride } = this;
    const world = (x, h, z) => this.slot.localToWorld(new THREE.Vector3(x, h, z));
    if (j.part === 'tire') {
      // One corner after the other; the new tyre goes on when the gun lets go
      const n = Math.min(3, Math.floor(j.t / 0.42));
      while (j.done < Math.min(4, Math.floor(j.t / 0.42 + 0.25))) {
        this.dressUp({ only: 'tire', wheel: j.done });
        play('clank', 0.35);
        j.done += 1;
      }
      const w = this.model.wheelSpinners?.[n];
      if (w) {
        const p = w.getWorldPosition(new THREE.Vector3());
        w.rotation.x += dt * 26;
        const out = p.clone().sub(this.slot.position).setY(0).normalize();
        this.gun.visible = true;
        this.gun.position.copy(p).addScaledVector(out, 0.75);
        this.gun.lookAt(p.clone().addScaledVector(out, 3));
        this.gun.rotation.z += Math.sin(j.t * 90) * 0.06;
        if (j.wait <= 0) {
          j.wait = 0.06;
          fx.sparks(p.x + out.x * 0.4, p.y, p.z + out.z * 0.4, 2, 4, [out.x * 3, 1, out.z * 3], '#ffd27a');
        }
      }
      if (j.t > 1.7) this.job = null;
      return;
    }
    const { guns, launcher, engine, bar } = mountOf(ride.key);
    if (j.wait <= 0) {
      j.wait = 0.05;
      const a = j.t * 1.3;
      const flip = Math.sin(a * 5) < 0 ? -1 : 1;
      const at = {
        gun: () => world(guns.x * flip + rnd(0.3), guns.y + 0.12, guns.z + rnd(0.4)),
        launcher: () => world(rnd(0.7), launcher.roof[0] + (launcher.riser ?? 0) + 0.1, launcher.z + rnd(0.6)),
        engine: () => world(rnd(0.5), engine.at[1] + 0.06, engine.at[2] + rnd(0.5)),
        armor: () => (a % 1 < 0.5 ? world(rnd(bar.w * 2), bar.y + rnd(0.3), bar.z) : world(flip, 1.1, rnd(1.2))),
      }[j.part]?.() ?? world(1.05 * Math.sign(Math.sin(a * 4)), 1.05, Math.cos(a * 2.3) * 1.3);
      const blue = j.part !== 'engine';
      fx.sparks(at.x, at.y, at.z, 5, 6, [rnd(2), 1.5, rnd(2)], blue ? '#ffcf7a' : '#ffb050');
      fx.add(at.x, at.y, at.z, { from: blue ? '#d8f0ff' : '#ffe0a0', to: blue ? '#5ab4ff' : '#ff9a3a', size: 1.3 + Math.random() * 0.9, life: 0.07, frame: FRAME.glow, glow: 1 });
      fx.dust(at.x, at.y + 0.2, at.z, 0.3, '#cfc8be', [rnd(0.4), 1, rnd(0.4)], 0.25, 1.4);
      fx.flash(at.x, at.y + 0.6, at.z + 0.6, 16 + Math.random() * 16, 0.09, blue ? 0x9ed4ff : 0xffb060);
    }
    if (this.stale && j.t > 0.75) {
      this.dressUp();
      play('clank', 0.5);
      if (j.part === 'gun') ride.gunV = 34;
    }
    if (j.part === 'engine') this.ride.car.position.set(rnd(0.02), rnd(0.02), 0);
    if (j.t > 1.6) {
      this.ride.car.position.set(0, 0, 0);
      if (j.part === 'engine') for (let i = 0; i < 10; i += 1) fx.soot(...world(rnd(0.6), 0.9, -1.9).toArray(), 0.4, '#6b645c', 0.5);
      this.job = null;
    }
  }

  update(dt) {
    this.time += dt;
    const { time: t, fx } = this;
    this.moveCars(dt);
    this.machines(dt);
    this.warmUp(dt);
    const high = ease(this.lift) * 1.25;
    this.deck.position.y = 0.05 + high;
    this.base.visible = high > 0.04;
    for (const leg of this.legs) {
      leg.visible = high > 0.04;
      leg.position.y = high / 2 + 0.06;
      leg.rotation.x = leg.userData.lean * Math.asin(clamp((high - 0.2) / 3.2, 0, 1));
    }
    this.shutter.position.y = this.door * 4.3;
    if (!this.ride.route && this.ride !== this.guest) {
      this.slot.position.y = DECK + high;
      this.hoist.rotation.y = this.slot.rotation.y + (this.deckTurn ?? 0);
    }
    const { still } = this;
    const glow = ['title', 'race', 'result'].includes(this.shot);
    // Whoever still waits for another car sees this one arrive faster
    const hurry = this.motion?.out && this.want !== this.ride.key ? 1.5 : 1;
    for (const r of this.cars) r.update(dt * hurry, { glow: glow && r === this.ride, still });
    // Parts a player only looks at go on at once
    if (this.stale && !this.job && this.ride !== this.guest && this.ride.key === this.want) this.dressUp();
    this.light(dt);
    this.runJob(dt);

    if (!this.still) {
      this.fan.rotation.x = t * 3.4;
      this.cord.rotation.z = Math.sin(t * 1.25) * 0.1;
      this.cord.rotation.x = Math.sin(t * 0.9) * 0.05;
    }
    const hang = this.cord.localToWorld(this.red.position.set(0, -2.5, 0));
    this.red.position.copy(hang);
    this.red.intensity = 40 + Math.sin(t * 1.9) * 1.2 + Math.sin(t * 5.3) * 0.8; // an old bulb: never quite steady, never blinking
    fx.batch.put(hang.x, hang.y + 0.15, hang.z, 2.6, 1, 0.42, 0.2, 0.55, 0, FRAME.glow, 1, 0);
    // Dust hanging in the light, now and then sparks from the grinder on the bench
    if (Math.random() < dt * 5) fx.add(rnd(12), 1 + Math.random() * 4, rnd(10), { v: [rnd(0.3), 0.08, rnd(0.3)], from: '#ffdfae', size: 0.05, life: 5, frame: FRAME.glow, glow: 1, alpha: 0.8, fadeIn: 0.3 });
    const grind = this.still ? 0 : ease(clamp((Math.sin(t * 0.6) - 0.7) * 8, 0, 1));
    if (grind > 0) {
      fx.batch.put(8.8, 1.35, -0.96, 0.7, 1, 0.66, 0.3, grind * 0.8, 0, FRAME.glow, 1, 0);
      if (Math.random() < dt * 34 * grind) fx.sparks(8.83, 1.33, -0.96, 2, 2.4, [-2.6, 0.6, 1.2], '#ffb050');
    }
    fx.update(dt);
    this.moveCamera(dt);
  }

  moveCamera(dt) {
    const { camera, motion, room } = this;
    const leaving = !!motion?.done;
    // Watches the cars change places, unless the black market is open: that corner has nothing to do with them
    const corner = this.shot === 'market' && !leaving;
    const to = SHOTS[motion && !corner ? 'dealer' : this.focus ?? this.shot];
    const near = !motion && this.focus;
    const pull = this.pull ?? 1;
    const sway = this.still ? 0 : 0.1;
    const want = new THREE.Vector3(...to.eye);
    const aim = new THREE.Vector3(...to.aim);
    let { fov } = to;
    let speed = 3.2;
    if (leaving) {
      // Low behind the car, then after it through the door
      const { x, z } = this.ride.slot.position;
      const gone = this.ride.route ? 1 : 0;
      aim.set(x * 0.5, 1.15 + Math.min(0.5, this.ride.s * 0.05), Math.max(-16, z - 0.8 - this.ride.s * 0.25));
      want.set(gone ? 1.5 : 3.4, gone ? 1.35 : 1.7, gone ? clamp(z + 6.6, -4.6, 7) : 7.4);
      fov = this.wide ? 44 : 62;
      speed = gone ? 4.6 : 2.6;
    } else {
      want.sub(aim);
      // Follows a driving car a little
      if (motion && !corner && !this.still) aim.z += clamp(this.ride.slot.position.z, -9, 4) * 0.09;
      // On tall screens the camera steps back; it stays near the middle so the side walls never cut in
      if (!this.wide && !corner) want.set(want.x * (near ? 0.8 : 0.5), want.y, want.z * 1.12);
      want.multiplyScalar(corner || near ? Math.min(pull, near ? 1.35 : 1.5) : pull).add(aim);
      want.x = clamp(want.x, -9, 9);
      want.y = Math.min(want.y, 5.9);
    }
    want.x += Math.sin(this.time * 0.31) * sway * 2;
    want.y += Math.sin(this.time * 0.43) * sway;
    const k = this.still || this.cut ? 1 : 1 - Math.exp(-dt * speed);
    this.cut = false;
    this.eye.lerp(want, k);
    this.aim.lerp(aim, k);
    this.fov = lerp(this.fov, fov, k);
    this.offset = lerp(this.offset, leaving ? 0 : 1, k);
    camera.position.copy(this.eye);
    camera.lookAt(this.aim);
    camera.fov = this.fov;
    if (room) camera.setViewOffset(room.width, room.height, room.x * this.offset, room.y * this.offset, room.width, room.height);
    camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
