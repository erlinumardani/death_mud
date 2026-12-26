// The workshop behind the menus: a lit room where cars drive in, get worked on and leave for the race
import * as THREE from 'three';
import { getShowModel } from './vehicles.js';
import { Effects, FRAME } from './effects.js';
import { Kit, propMaterial } from './props.js';
import { Engine, Loop, play } from './audio.js';
import { CARS } from './cars.js';
import { PARTS_LOST, stageOf } from './damage.js';

const { lerp, clamp } = THREE.MathUtils;
const rnd = (k) => (Math.random() - 0.5) * k;
const ease = (t) => t * t * (3 - 2 * t);

// Where the camera stands for every tab: position, look-at, field of view
const SHOTS = {
  title: { eye: [7.2, 1.25, 7.6], aim: [0, 1.35, -0.4], fov: 34 },
  race: { eye: [-4.6, 2.6, 9.6], aim: [0, 1.15, -0.6], fov: 34 },
  shop: { eye: [6.4, 1.9, 8.4], aim: [0, 1.85, 0], fov: 34 },
  dealer: { eye: [0, 3.1, 10.8], aim: [0, 1.1, 0], fov: 32 },
  market: { eye: [-2.2, 2.7, 4.2], aim: [-6.3, 1.15, -3.6], fov: 36 },
  table: { eye: [7.2, 3.6, 9.8], aim: [0.4, 1.7, -2], fov: 36 },
  result: { eye: [5.2, 1.6, 8.6], aim: [0, 1.15, 0], fov: 34 },
};
const SPOT = { x: 0, z: 0, h: 0.62 }; // where a parked car stands
const DOOR_Z = -9;
const DECK = 0.17; // wheel height on the lowered turntable

function floorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#5d574e';
  ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 2600; i += 1) {
    ctx.globalAlpha = 0.05 + Math.random() * 0.09;
    ctx.fillStyle = i % 2 ? '#2d2925' : '#8a8276';
    ctx.beginPath();
    ctx.arc(Math.random() * 1024, Math.random() * 1024, Math.random() ** 3 * 46 + 1, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = '#2b2723';
  ctx.lineWidth = 4;
  for (const p of [256, 512, 768]) {
    ctx.strokeRect(p, -10, 0, 1050);
    ctx.strokeRect(-10, p, 1050, 0);
  }
  // Oil, and tyre tracks from the door to the lift
  for (const [x, y, r] of [[470, 560, 70], [560, 500, 44], [300, 700, 60], [720, 640, 52]]) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(12,10,9,0.9)');
    g.addColorStop(0.7, 'rgba(18,15,13,0.55)');
    g.addColorStop(1, 'transparent');
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 0.28;
  ctx.strokeStyle = '#120f0d';
  ctx.lineWidth = 24;
  for (const x of [470, 556]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x, 260, x - 14, 380, x + 6, 560);
    ctx.stroke();
  }
  // Painted bay
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = '#d99a1e';
  ctx.lineWidth = 9;
  ctx.strokeRect(384, 372, 256, 300);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// Dusk over the track, seen through the open door
function duskTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  [[0, '#33305a'], [0.3, '#8a4a5c'], [0.5, '#e07b45'], [0.64, '#ffc36a'], [0.72, '#ffe0a0'], [1, '#6b4126']].forEach(([at, c]) => g.addColorStop(at, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  const glow = ctx.createRadialGradient(560, 330, 0, 560, 330, 190);
  glow.addColorStop(0, 'rgba(255,246,206,1)');
  glow.addColorStop(0.16, 'rgba(255,232,160,0.85)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 512);
  [['#b86a4a', 338, 34, 0.006], ['#84462f', 356, 22, 0.011], ['#4e2a1d', 374, 12, 0.021]].forEach(([c, y, h, f], n) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, 512);
    for (let x = 0; x <= 1024; x += 8) ctx.lineTo(x, y - (Math.sin(x * f + n * 2) + Math.sin(x * f * 2.7 + n) * 0.5) * h);
    ctx.lineTo(1024, 512);
    ctx.fill();
  });
  // Floodlight masts and palms by the track
  ctx.strokeStyle = ctx.fillStyle = '#2f1912';
  for (const [x, h] of [[430, 90], [650, 78], [760, 96]]) {
    ctx.lineWidth = 3;
    ctx.strokeRect(x, 372 - h, 0, h);
    ctx.fillRect(x - 13, 366 - h, 26, 10);
    ctx.fillStyle = '#fff3c4';
    for (let i = 0; i < 4; i += 1) ctx.fillRect(x - 11 + i * 6, 368 - h, 4, 5);
    ctx.fillStyle = '#2f1912';
  }
  for (const [x, h] of [[486, 62], [520, 48], [700, 56], [340, 58]]) {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, 376);
    ctx.quadraticCurveTo(x + 6, 376 - h / 2, x + 2, 376 - h);
    for (let i = 0; i < 7; i += 1) {
      const a = Math.PI + (i / 6) * Math.PI;
      ctx.moveTo(x + 2, 376 - h);
      ctx.quadraticCurveTo(x + 2 + Math.cos(a) * 12, 366 - h + Math.sin(a) * 10, x + 2 + Math.cos(a) * 22, 384 - h + Math.sin(a) * 14);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function furnish(k) {
  const STEEL = 0x77736c;
  // Walls: planks left, tin right, brick piers at the back
  for (let i = 0; i < 15; i += 1) k.box(0.2, 6.6, 1.36, i % 2 ? 0x54453a : 0x4b3d33, -10, 3.3, -8.4 + i * 1.4);
  for (let i = 0; i < 28; i += 1) k.box(0.16 + (i % 2) * 0.1, 6.6, 0.74, i % 7 === 3 ? 0x7a4630 : 0x5b6260, 10, 3.3, -8.7 + i * 0.75);
  for (const [x, w] of [[-6.9, 6.2], [6.9, 6.2]]) k.box(w, 6.6, 0.4, 0x6a4a3b, x, 3.3, DOOR_Z);
  k.box(20, 3.4, 0.4, 0x6a4a3b, 0, 6.3, DOOR_Z).box(20.4, 0.12, 19.6, 0x2e2621, 0, 7.6, 0.6).box(0.2, 1.4, 19, 0x4b3d33, -10, 7, 0).box(0.2, 1.4, 19, 0x4d5452, 10, 7, 0).box(8.3, 0.35, 0.6, STEEL, 0, 4.7, DOOR_Z + 0.1);
  for (const x of [-3.95, 3.95]) k.box(0.3, 4.6, 0.6, 0xd99a1e, x, 2.3, DOOR_Z + 0.1);
  for (let x = -8; x <= 8; x += 4) k.box(0.22, 0.4, 19, 0x35302b, x, 6.7, 0);
  for (const z of [-5, 0, 5]) k.box(20, 0.3, 0.22, 0x35302b, 0, 6.4, z);
  k.sign('banner', 7.4, 0.92, 0, 5.5, DOOR_Z + 0.24);
  k.sign('ban', 2.8, 1.4, 7, 3.7, DOOR_Z + 0.22).sign('oli', 2.8, 1.4, -7, 3.7, DOOR_Z + 0.22);

  // Black-market corner: table with crates, shells and a tarp
  k.box(3.6, 0.14, 1.7, 0x6d4f32, -6.3, 1.05, -3.6);
  for (const [x, z] of [[-7.9, -4.3], [-4.7, -4.3], [-7.9, -2.9], [-4.7, -2.9]]) k.box(0.14, 1, 0.14, 0x4b3623, x, 0.5, z);
  for (let i = 0; i < 4; i += 1) k.add(new THREE.CapsuleGeometry(0.11, 0.75, 4, 10), 0xe8dcc0, { at: [-7.6 + i * 0.34, 1.24, -3.5], turn: [1.57, 0, 0] }).add(new THREE.ConeGeometry(0.11, 0.26, 10), 0xc93a22, { at: [-7.6 + i * 0.34, 1.24, -2.94], turn: [1.57, 0, 0] });
  for (const [x, z] of [[-5.9, -3.9], [-5.2, -3.8], [-5.55, -3.2]]) k.cyl(0.26, 0.34, 0.18, 6, 0x5d6a30, x, 1.21, z).cyl(0.07, 0.07, 0.1, 8, 0xc93a22, x, 1.34, z);
  k.box(1.2, 1.2, 1.2, 0x8d8f5c, -8.4, 0.6, -6.2, { sign: 'peti' }).box(1.2, 1.2, 1.2, 0x7d7f50, -7, 0.6, -6.4, { sign: 'peti', turn: [0, 0.3, 0] }).box(1, 1, 1, 0x8d8f5c, -7.9, 1.7, -6.3, { sign: 'peti', turn: [0, 0.7, 0] });
  k.box(1.1, 0.9, 1, 0x8d8f5c, -4.4, 0.45, -5.6, { sign: 'peti', turn: [0, -0.3, 0] });

  // Tool wall and bench on the right
  k.box(0.12, 2.2, 4.4, 0x3a5a58, 9.8, 2.9, -2.6).box(1.3, 0.12, 5, 0x6d4f32, 9.1, 1.1, -2.6).box(1.1, 1, 0.12, 0x4b3623, 9.1, 0.55, -5).box(1.1, 1, 0.12, 0x4b3623, 9.1, 0.55, -0.2);
  for (let i = 0; i < 9; i += 1) {
    const z = -4.4 + i * 0.45;
    k.box(0.06, 0.55 + (i % 3) * 0.22, 0.09, i % 4 === 1 ? 0xc93a22 : 0xb9b4a8, 9.7, 3.1, z).box(0.07, 0.16, 0.2, 0x8d887c, 9.69, 3.42 + (i % 3) * 0.1, z);
  }
  k.box(1.1, 1.35, 0.9, 0xb3281c, 6.6, 0.75, -7.6);
  for (let i = 0; i < 4; i += 1) k.box(0.98, 0.24, 0.04, 0xd0432e, 6.6, 0.32 + i * 0.31, -7.13).box(0.5, 0.05, 0.05, 0xc9c0ae, 6.6, 0.4 + i * 0.31, -7.1);

  // Tyres, drums, gas bottles, compressor
  for (const [x, z, n] of [[8.4, 3.4, 5], [8.6, 4.9, 4], [-8.6, 1.2, 4], [5, -7.4, 5], [-8.5, 2.8, 2]]) {
    for (let i = 0; i < n; i += 1) k.add(new THREE.TorusGeometry(0.52, 0.24, 9, 20), 0x2b2724, { at: [x + rnd(0.12), 0.25 + i * 0.46, z + rnd(0.12)], turn: [Math.PI / 2, 0, 0] });
  }
  for (const [x, z, c] of [[-8.8, 5, 0x3f6a72], [-7.7, 5.5, 0xb3281c], [4.2, -8, 0x3f6a72]]) k.cyl(0.5, 0.5, 1.4, 16, c, x, 0.7, z, { shade: 0.15 }).cyl(0.53, 0.53, 0.07, 16, 0x2a2623, x, 0.48, z).cyl(0.53, 0.53, 0.07, 16, 0x2a2623, x, 0.95, z);
  for (const [x, c] of [[3.4, 0x2f6f9c], [3.85, 0xb3281c]]) k.cyl(0.19, 0.19, 1.5, 12, c, x, 0.78, -7.9).cyl(0.07, 0.12, 0.2, 10, 0xc9c0ae, x, 1.62, -7.9);
  k.add(new THREE.CapsuleGeometry(0.42, 1.2, 6, 14), 0xd99a1e, { at: [-4.8, 0.75, -7.9], turn: [0, 0, 1.57] }).box(0.6, 0.5, 0.5, 0x3a3531, -4.7, 1.4, -7.9);
  // Jacked-up axle on stands, spare buggy wheel
  k.bar([6.2, 0.7, 1.6], [8, 0.7, 0.4], 0.1, STEEL, 8).cyl(0.02, 0.34, 0.7, 4, 0xb3281c, 6.6, 0.35, 1.35).cyl(0.02, 0.34, 0.7, 4, 0xb3281c, 7.6, 0.35, 0.7);
}

export class Garage {
  constructor(renderer, environment) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x120d0a);
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.34;
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
    this.time = 0;
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.shot = 'title';
    this.eye = new THREE.Vector3(0, 2.6, 15);
    this.aim = new THREE.Vector3(...SHOTS.title.aim);
    this.fov = SHOTS.title.fov;
    this.motion = null; // running car move
    this.job = null; // running repair or upgrade
    this.lift = 0;
    this.liftTo = 0;
    this.door = 0.32;
    this.doorTo = 0.32;
    this.turn = 0;
    this.key = null;
    this.hum = new Loop('hall');
    this.engine = null;
    this.hp = 100; // body as shown
    this.hpTo = 100;
    this.smokeT = 0;

    this.material = propMaterial();
    this.buildRoom();
    this.buildLights();
    this.fx = new Effects(this.scene, { density: matchMedia('(pointer: coarse)').matches ? 0.5 : 1, lights: 1 });

    // slot carries the parked car; spin turns it for the dealer
    this.slot = new THREE.Group();
    this.slot.rotation.y = SPOT.h;
    this.scene.add(this.slot);
  }

  buildRoom() {
    const { scene, material } = this;
    const mesh = (fill, cast = true) => {
      const k = new Kit();
      fill(k);
      const m = new THREE.Mesh(k.build(), material);
      m.castShadow = cast;
      m.receiveShadow = true;
      return m;
    };
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.62, metalness: 0.05 }));
    floor.receiveShadow = true;
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(40, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7a4c2c, roughness: 1 }));
    yard.position.set(0, -0.02, DOOR_Z - 8);
    const dusk = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ map: duskTexture(), toneMapped: false }));
    dusk.position.set(0, 4.4, DOOR_Z - 16);
    scene.add(floor, yard, dusk, mesh(furnish));

    this.shutter = mesh((k) => {
      for (let i = 0; i < 15; i += 1) k.box(7.7, 0.28, i % 2 ? 0.1 : 0.16, i % 2 ? 0x6f7672 : 0x7d8580, 0, 0.15 + i * 0.31, 0);
      k.box(7.7, 0.14, 0.24, 0xd99a1e, 0, 0.02, 0);
    });
    this.shutter.position.z = DOOR_Z - 0.15;
    // Turntable on a scissor hoist: a round deck, crossed legs that open as it rises
    this.deck = mesh((k) => {
      k.cyl(2.75, 2.75, 0.12, 48, 0x4a4742, 0, 0, 0, { shade: 0.05 }).add(new THREE.TorusGeometry(2.75, 0.07, 6, 60), 0xd99a1e, { at: [0, 0.02, 0], turn: [Math.PI / 2, 0, 0] });
      for (const x of [-1.05, 1.05]) k.box(0.95, 0.05, 4.2, 0x67635b, x, 0.07, 0);
      for (let i = 0; i < 8; i += 1) for (const x of [-1.05, 1.05]) k.box(0.85, 0.03, 0.06, 0x8b867b, x, 0.11, -1.8 + i * 0.51);
    });
    this.legs = [-1, 1].flatMap((side) => [-1, 1].map((lean) => {
      const leg = mesh((k) => k.box(0.16, 0.16, 3.2, 0xb3281c, 0, 0, 0));
      leg.position.x = side * 1.5 + lean * 0.1;
      leg.userData.lean = lean;
      return leg;
    }));
    this.hoist = new THREE.Group();
    this.hoist.add(this.deck, ...this.legs);
    // Ceiling fan and swinging lamp
    this.fan = mesh((k) => {
      k.cyl(0.18, 0.18, 0.3, 10, 0x35302b, 0, 0, 0);
      for (let i = 0; i < 4; i += 1) k.box(2.1, 0.05, 0.36, 0x54453a, Math.cos(i * 1.57) * 1.2, 0, Math.sin(i * 1.57) * 1.2, { turn: [0.16, -i * 1.57, 0] });
    }, false);
    this.fan.position.set(5.6, 5.9, -3.6);
    this.cord = new THREE.Group();
    this.cord.position.set(-6, 6.5, -3);
    const shade = mesh((k) => k.cyl(0.02, 0.02, 2.4, 5, 0x1b1815, 0, -1.2, 0).add(new THREE.ConeGeometry(0.55, 0.42, 16, 1, true), 0x7c1d14, { at: [0, -2.45, 0] }), false);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff6a3c, toneMapped: false }));
    bulb.position.y = -2.62;
    this.cord.add(shade, bulb);
    // Air tools that swing in for a job
    this.gun = mesh((k) => k.box(0.16, 0.34, 0.2, 0x35302b, 0, -0.2, 0.1).cyl(0.12, 0.12, 0.5, 10, 0xc93a22, 0, 0, 0, { turn: [1.57, 0, 0] }).cyl(0.05, 0.05, 0.26, 8, 0xc9c0ae, 0, 0, -0.36, { turn: [1.57, 0, 0] }), false);
    this.gun.visible = false;
    scene.add(this.shutter, this.hoist, this.fan, this.cord, this.gun);
  }

  buildLights() {
    const { scene } = this;
    scene.add(new THREE.HemisphereLight(0xffd9b0, 0x2b2018, 0.42));
    this.lamp = new THREE.SpotLight(0xffe2ba, 210, 26, 0.72, 0.8);
    this.lamp.position.set(3.2, 8.8, 5.4);
    this.lamp.target.position.set(0, 0.6, 0);
    this.lamp.castShadow = true;
    this.lamp.shadow.mapSize.set(2048, 2048);
    this.lamp.shadow.bias = -0.0005;
    this.lamp.shadow.normalBias = 0.02;
    // Evening sun through the door, a teal tube on the tin wall, a red bulb over the table
    this.sun = new THREE.SpotLight(0xff8f45, 0, 34, 0.42, 0.6);
    this.sun.position.set(-3.5, 5, DOOR_Z - 9);
    this.sun.target.position.set(1, 0, 0);
    const tube = new THREE.PointLight(0x58c9c0, 16, 11, 1.7);
    tube.position.set(8.4, 4.6, -2.4);
    this.red = new THREE.PointLight(0xff5a30, 26, 9, 1.6);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 3.4), new THREE.MeshBasicMaterial({ color: 0xa8fff4, toneMapped: false }));
    glass.position.set(9.7, 4.5, -2.4);
    scene.add(this.lamp, this.lamp.target, this.sun, this.sun.target, tube, this.red, glass);
  }

  /* ----- commands from the menus ----- */

  show(shot) {
    this.shot = SHOTS[shot] ? shot : 'race';
    const up = shot === 'shop' ? 1 : 0;
    if (up !== this.liftTo && !this.motion) play('hoist', 1, { rate: up ? 1 : 0.88 });
    this.liftTo = up;
    this.doorTo = shot === 'race' || shot === 'title' ? 0.62 : 0.2;
  }

  // Drives the current car out and the new one in; the first car is simply there
  // hp: body health, shown as wear on the model; raced: show it at once instead of as a repair
  park(key, hp = 100, raced = false) {
    this.hpTo = hp;
    if (this.key === key) {
      if (raced) this.wearAs(hp);
      return;
    }
    const first = this.key === null;
    this.key = key;
    if (first || this.still || document.hidden) {
      this.place(key);
      this.motion = null;
      return;
    }
    this.liftTo = 0;
    this.job = null;
    this.motion = { t: 0, out: this.motion?.swapped === false ? this.motion.out : true, swapped: false, next: key };
    play('shutter');
  }

  place(key) {
    this.slot.clear();
    this.engine?.stop();
    this.engine = new Engine(key, CARS[key].vmax);
    this.model = getShowModel(key);
    this.car = new THREE.Group();
    this.car.add(this.model.root);
    this.slot.add(this.car);
    this.wearAs(this.hpTo);
  }

  wearAs(hp) {
    this.hp = hp;
    this.model.wear.preset(hp);
    this.model.setLost(PARTS_LOST[stageOf(hp)]);
    this.model.wear.update(0, hp, this.model.root, true);
  }

  // Repairs show while the welder works; a car back from a race is simply as it is
  condition(dt) {
    const { model, fx } = this;
    const waiting = this.motion && !this.motion.swapped && !this.motion.leaving;
    if (!waiting && this.hp !== this.hpTo) {
      if (this.hpTo > this.hp && !this.still) this.hp = Math.min(this.hpTo, this.hp + dt * 48);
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

  // Sparks and tools: part is engine, tire, armor or repair
  work(part) {
    this.job = { part, t: 0, wait: 0, step: 0 };
    play(part === 'tire' ? 'ratchet' : 'weld');
  }

  // Leaves through the door; resolves when the car is gone
  leave() {
    if (this.still || document.hidden) return Promise.resolve();
    this.liftTo = 0;
    this.job = null;
    return new Promise((done) => {
      this.motion = { t: 0, leaving: true, done };
      play('shutter');
      // The race starts even if the page stops drawing
      setTimeout(done, 2600);
    });
  }

  // The race takes over the loudspeakers
  hush() {
    this.hum.set(0);
    this.engine?.quiet();
  }

  back() {
    this.motion = null;
    this.slot.visible = true;
    this.slot.position.set(SPOT.x, 0, SPOT.z);
    this.slot.rotation.y = SPOT.h;
    this.door = 0.2;
  }

  /* ----- per frame ----- */

  resize(width, height) {
    const { camera } = this;
    this.wide = width / height > 1.05;
    camera.aspect = width / height;
    // Keeps the car clear of the panel: beside it on wide screens, above it on tall ones
    const panel = width > 1100 ? Math.min(490, width * 0.43) : Math.max(width * 0.43, Math.min(400, width * 0.54));
    if (this.wide) camera.setViewOffset(width, height, panel * 0.47, 0, width, height);
    else camera.setViewOffset(width, height, 0, height * 0.29, width, height);
    this.pull = this.wide ? 1 : clamp(0.95 / camera.aspect, 1.2, 2.1);
  }

  // t runs 0..1 along the way between the bay and the yard
  drive(t, dt, forward) {
    const e = ease(clamp(t, 0, 1));
    const z = lerp(SPOT.z, DOOR_Z - 9, e);
    const before = this.slot.position.z;
    this.slot.position.set(Math.sin(e * Math.PI) * 0.7, z > -2.6 ? DECK : 0, z);
    // Turns nose to the door before leaving, comes back in tail first
    const swing = ease(clamp(t * 2.6, 0, 1));
    this.slot.rotation.y = lerp(SPOT.h, Math.PI, swing);
    const speed = (z - before) / Math.max(dt, 0.001);
    for (const w of this.model.wheelSpinners ?? []) w.rotation.x -= speed * dt * (forward ? 1.5 : 1.5);
    if (Math.abs(speed) > 1) {
      for (const x of [-1, 1]) if (Math.random() < 0.8) this.fx.dust(this.slot.position.x + x, 0.2, z + 1.8, 0.5, '#cdb48f', [rnd(1), 0.5, 1.4], 0.22, 1.1);
    }
  }

  moveCar(dt) {
    const m = this.motion;
    this.hum.set(0.05, { soft: 0.4 });
    if (!m) {
      this.engine?.quiet();
      return;
    }
    // Starts up while the shutter rises, then drives off
    const rolling = m.t > 0 && m.t < 1;
    this.engine.update(dt, { speed: rolling ? 9 : 0, gas: rolling ? 0.75 : Math.sin(this.time * 7) > 0.2 ? 0.55 : 0, volume: 0.3 * (m.leaving ? clamp(1.5 - m.t * 1.3, 0, 1) : 1) });
    this.doorTo = 1;
    if (this.lift > 0.02 || this.door < 0.75) return;
    if (m.leaving) {
      m.t += dt / 1.35;
      this.drive(m.t, dt, true);
      if (m.t > 0.92) m.done();
      if (m.t >= 1) this.slot.visible = false;
      return;
    }
    if (!m.swapped) {
      m.t += dt / 0.75;
      this.drive(m.t, dt, true);
      if (m.t >= 1) {
        this.place(this.key);
        m.swapped = true;
        m.t = 1;
      }
      return;
    }
    m.t -= dt / 0.95;
    this.drive(m.t, dt, false);
    if (m.t <= 0) {
      this.motion = null;
      this.show(this.shot);
    }
  }

  runJob(dt) {
    const j = this.job;
    this.gun.visible = false;
    if (!j) return;
    j.t += dt;
    j.wait -= dt;
    const { fx } = this;
    const y = this.slot.position.y;
    const world = (x, h, z) => this.slot.localToWorld(new THREE.Vector3(x, h, z));
    if (j.part === 'tire') {
      // One corner after the other
      const n = Math.min(3, Math.floor(j.t / 0.42));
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
    if (j.wait <= 0) {
      j.wait = 0.05;
      const a = j.t * 1.3;
      const at = j.part === 'engine' ? world(rnd(0.5), 1.45, 1.1 + rnd(0.4)) : world(1.05 * Math.sign(Math.sin(a * 4)), 1.05, Math.cos(a * 2.3) * 1.3);
      const blue = j.part !== 'engine';
      fx.sparks(at.x, at.y, at.z, 5, 6, [rnd(2), 1.5, rnd(2)], blue ? '#ffcf7a' : '#ffb050');
      fx.add(at.x, at.y, at.z, { from: blue ? '#d8f0ff' : '#ffe0a0', to: blue ? '#5ab4ff' : '#ff9a3a', size: 1.3 + Math.random() * 0.9, life: 0.07, frame: FRAME.glow, glow: 1 });
      fx.dust(at.x, at.y + 0.2, at.z, 0.3, '#cfc8be', [rnd(0.4), 1, rnd(0.4)], 0.25, 1.4);
      fx.flash(at.x, at.y + 0.6, at.z + 0.6, 16 + Math.random() * 16, 0.09, blue ? 0x9ed4ff : 0xffb060);
    }
    if (j.part === 'engine') this.car.position.set(rnd(0.02), rnd(0.02), 0);
    this.gun.visible = false;
    if (j.t > 1.6) {
      this.car.position.set(0, 0, 0);
      if (j.part === 'engine') for (let i = 0; i < 10; i += 1) fx.soot(...world(rnd(0.6), 0.9, -1.9).toArray(), 0.4, '#6b645c', 0.5);
      this.job = null;
    }
    return y;
  }

  update(dt) {
    this.time += dt;
    const { time: t, fx } = this;
    this.moveCar(dt);
    // Hoist and shutter creep towards their targets
    this.lift += clamp(this.liftTo - this.lift, -dt * 1.1, dt * 0.8);
    this.door += clamp(this.doorTo - this.door, -dt * 0.9, dt * 1.5);
    const up = ease(this.lift);
    const high = up * 1.25;
    if (!this.motion) this.slot.position.set(SPOT.x, DECK + high, SPOT.z);
    this.deck.position.y = 0.05 + high;
    for (const leg of this.legs) {
      leg.visible = high > 0.04;
      leg.position.y = high / 2;
      leg.rotation.x = leg.userData.lean * Math.asin(Math.min(1, high / 3.2));
    }
    this.shutter.position.y = this.door * 4.3;
    this.sun.intensity = 90 + this.door * 420;

    // The dealer turns the car; elsewhere it eases back to its parking angle, straight on the lift
    if (!this.motion) {
      const slow = this.still ? 0 : dt;
      if (this.shot === 'dealer') this.slot.rotation.y += slow * 0.42;
      else {
        const want = this.shot === 'shop' ? 0 : SPOT.h;
        const gap = Math.atan2(Math.sin(want - this.slot.rotation.y), Math.cos(want - this.slot.rotation.y));
        this.slot.rotation.y += gap * (1 - Math.exp(-dt * 4));
      }
    }
    if (!this.motion) this.hoist.rotation.y = this.slot.rotation.y;
    this.runJob(dt);
    this.condition(dt);

    if (!this.still) {
      this.fan.rotation.y = t * 3.4;
      this.cord.rotation.z = Math.sin(t * 1.25) * 0.1;
      this.cord.rotation.x = Math.sin(t * 0.9) * 0.05;
    }
    const hang = this.cord.localToWorld(this.red.position.set(0, -2.8, 0));
    this.red.position.copy(hang);
    // A loose contact makes the bulb blink now and then
    this.red.intensity = 26 * (Math.sin(t * 0.7) > 0.96 && Math.sin(t * 61) > 0 ? 0.25 : 1);
    fx.batch.put(hang.x, hang.y + 0.15, hang.z, 2.6, 1, 0.42, 0.2, 0.55, 0, FRAME.glow, 1, 0);
    fx.batch.put(9.6, 4.5, -2.4, 4, 0.4, 0.95, 0.9, 0.28, 0, FRAME.glow, 1, 0);
    // Dust hanging in the light, now and then a welder at the back
    if (Math.random() < dt * 5) fx.add(rnd(12), 1 + Math.random() * 4, rnd(10), { v: [rnd(0.3), 0.08, rnd(0.3)], from: '#ffdfae', size: 0.05, life: 5, frame: FRAME.glow, glow: 1, alpha: 0.8, fadeIn: 0.3 });
    if (Math.sin(t * 0.6) > 0.72 && Math.random() < dt * 22) {
      fx.sparks(8.7, 1.25, -3.4, 4, 5, [-2, 2, 1], '#9ed4ff');
      fx.add(8.7, 1.3, -3.4, { from: '#d8f0ff', size: 2.4, life: 0.06, frame: FRAME.glow, glow: 1 });
    }
    fx.update(dt);
    this.moveCamera(dt);
  }

  moveCamera(dt) {
    const to = SHOTS[this.motion ? (this.motion.leaving ? 'race' : 'dealer') : this.shot];
    const k = this.still ? 1 : 1 - Math.exp(-dt * 3.2);
    const pull = this.pull ?? 1;
    const sway = this.still ? 0 : 0.1;
    const want = new THREE.Vector3(...to.eye);
    const aim = new THREE.Vector3(...to.aim);
    want.sub(aim);
    // On tall screens the camera steps back; it stays near the middle so the side walls never cut in
    if (!this.wide && this.shot !== 'market') want.set(want.x * 0.5, want.y, want.z * 1.12);
    want.multiplyScalar(this.shot === 'market' ? Math.min(pull, 1.5) : pull).add(aim);
    want.x = clamp(want.x, -9.2, 9.2);
    want.x += Math.sin(this.time * 0.31) * sway * 2;
    want.y += Math.sin(this.time * 0.43) * sway;
    this.eye.lerp(want, k);
    this.aim.lerp(aim, k);
    this.fov = lerp(this.fov, to.fov, k);
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.aim);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
