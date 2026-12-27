// The workshop behind the menus: a lit room where cars drive in, get worked on and leave for the race
import * as THREE from 'three';
import { getShowModel } from './vehicles.js';
import { Effects, FRAME } from './effects.js';
import { Kit, propMaterial } from './props.js';
import { Loop, play } from './audio.js';
import { CAR_KEYS } from './cars.js';
import { DECK, Ride, Route, wrap } from './ride.js';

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
const FRONT = 28; // the hall reaches behind the camera, which stands far back on tall screens
// Cars leave to the left behind the wall and arrive from the right, nose first. With these bends and this
// head start every pair of cars keeps half a metre between them and clears the door posts.
const BEND = 5;
const TURN = BEND * (Math.PI / 2);
const WAY_OUT = new Route(0, 0, Math.PI, [[6.5], [TURN, 1 / BEND], [4]]);
const WAY_IN = new Route(BEND + 2.4, -6.5 - BEND, -Math.PI / 2, [[2.4], [TURN, 1 / BEND], [6.5]]);
const GAP = 8.3;

const picture = (canvas) => {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};

// Concrete slabs of five metres: the bay with its paint and stains, and the bare floor in front of it
function floorTextures() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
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
  for (const p of [0, 256, 512, 768, 1024]) {
    ctx.strokeRect(p, -10, 0, 1050);
    ctx.strokeRect(-10, p, 1050, 0);
  }
  const bare = document.createElement('canvas');
  bare.width = bare.height = 1024;
  bare.getContext('2d').drawImage(canvas, 0, 0, 1024, 1024);
  // Oil that dripped and was walked through: many small spots with a ragged edge
  for (const [x, y, r] of [[470, 560, 30], [556, 506, 22], [318, 690, 26], [716, 630, 20]]) {
    for (let i = 0; i < 46; i += 1) {
      const a = Math.random() * 7;
      const far = Math.random() ** 0.7 * r;
      ctx.globalAlpha = 0.1 + Math.random() * 0.2;
      ctx.fillStyle = i % 3 ? '#1d1712' : '#33271b';
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * far * 1.5, y + Math.sin(a) * far, (1 - (far / r) * 0.8) * r * (0.2 + Math.random() * 0.4) + 1, (1 - (far / r) * 0.8) * r * (0.14 + Math.random() * 0.3) + 1, a, 0, 7);
      ctx.fill();
    }
  }
  // Tyre tracks from the door to the lift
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
  return [picture(canvas), picture(bare)];
}

// Trodden earth outside, hazy where it meets the hills
function yardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  [[0, '#84462f'], [0.3, '#8d4f30'], [1, '#6a3f27']].forEach(([at, c]) => g.addColorStop(at, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 1500; i += 1) {
    const y = Math.random() ** 0.6 * 512;
    ctx.globalAlpha = (y / 512) * (0.06 + Math.random() * 0.12);
    ctx.fillStyle = i % 2 ? '#3a2015' : '#c98350';
    ctx.beginPath();
    ctx.ellipse(Math.random() * 1024, y, Math.random() ** 3 * 34 + 2, Math.random() ** 3 * 16 + 1, 0, 0, 7);
    ctx.fill();
  }
  // Ruts of the cars that come from the right and leave to the left
  ctx.lineWidth = 9;
  for (const side of [-1, 1]) for (const wheel of [-22, 22]) {
    for (const [c, shift] of [['#2e180f', 0], ['#b8733f', 6]]) {
      ctx.globalAlpha = c === '#2e180f' ? 0.34 : 0.16;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(512 + wheel + shift, 512);
      ctx.bezierCurveTo(512 + wheel, 400, 512 + side * (90 - wheel * side), 330 + wheel, 512 + side * 560, 320 + wheel + shift);
      ctx.stroke();
    }
  }
  return picture(canvas);
}

// Dusk over the track, seen through the open door
function duskTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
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
  return picture(canvas);
}

// Light falling on the floor around the turntable
function shineTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  [[0, '#000000'], [0.63, '#000000'], [0.665, '#ffcf8f'], [0.74, '#7a5a34'], [0.86, '#22180d'], [1, '#000000']].forEach(([at, c]) => g.addColorStop(at, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return picture(canvas);
}

// Ceiling, beams and what hangs from them. The big lamp shines through all this, so none of it casts a shadow.
function roof(k) {
  const long = FRONT - DOOR_Z;
  const mid = (FRONT + DOOR_Z) / 2;
  k.box(20.4, 0.12, long + 0.4, 0x2e2621, 0, 7.6, mid);
  for (let x = -8; x <= 8; x += 4) k.box(0.22, 0.4, long, 0x35302b, x, 6.7, mid);
  for (let z = -5; z < FRONT; z += 5) k.box(19.8, 0.3, 0.26, 0x35302b, 0, 6.36, z);
  k.cyl(0.04, 0.04, 1.55, 6, 0x35302b, 5.6, 6.8, -3.6).cyl(0.02, 0.02, 1.1, 5, 0x1b1815, -6, 7.03, -3).cyl(0.09, 0.09, 0.08, 8, 0x35302b, -6, 7.5, -3);
}

// No two faces may share a plane where they overlap: they would flicker
function furnish(k) {
  const STEEL = 0x77736c;
  const long = FRONT - DOOR_Z;
  const mid = (FRONT + DOOR_Z) / 2;
  // Walls: overlapping planks left, tin right, brick piers at the back
  for (let i = 0, z = -8.4; z < FRONT; i += 1, z += 1.4) k.box(i % 2 ? 0.25 : 0.2, 6.7, 1.42, i % 2 ? 0x54453a : 0x4b3d33, -10, 3.35, z);
  for (let i = 0, z = -8.7; z < FRONT; i += 1, z += 0.75) k.box(0.16 + (i % 2) * 0.1, 6.7, 0.77, i % 7 === 3 ? 0x7a4630 : 0x5b6260, 10, 3.35, z);
  for (const x of [-6.95, 6.95]) k.box(6.1, 4.6, 0.4, 0x6a4a3b, x, 2.3, DOOR_Z);
  k.box(20, 3.1, 0.4, 0x6a4a3b, 0, 6.15, DOOR_Z).box(0.34, 1.05, long, 0x4b3d33, -10, 7.1, mid).box(0.34, 1.05, long, 0x4d5452, 10, 7.1, mid).box(8.4, 0.35, 0.68, STEEL, 0, 4.7, DOOR_Z + 0.1);
  for (const x of [-3.95, 3.95]) k.box(0.3, 4.6, 0.6, 0xd99a1e, x, 2.3, DOOR_Z + 0.1);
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
    k.box(0.06, 0.55 + (i % 3) * 0.22, 0.09, i % 4 === 1 ? 0xc93a22 : 0xb9b4a8, 9.71, 3.1, z).box(0.09, 0.16, 0.2, 0x8d887c, 9.7, 3.42 + (i % 3) * 0.1, z);
  }
  // Bench grinder, the source of the sparks back there
  k.box(0.3, 0.1, 0.24, 0x35302b, 9, 1.21, -3.4).cyl(0.13, 0.13, 0.34, 12, 0x3f6a72, 9, 1.38, -3.4, { turn: [1.57, 0, 0] });
  for (const z of [-3.64, -3.16]) k.cyl(0.17, 0.17, 0.06, 16, 0x9a948a, 9, 1.38, z, { turn: [1.57, 0, 0] });
  k.box(1.1, 1.35, 0.9, 0xb3281c, 8.3, 0.75, -8.1).box(0.96, 0.09, 0.76, 0x1b1815, 8.3, 0.045, -8.1);
  for (let i = 0; i < 4; i += 1) k.box(0.98, 0.24, 0.04, 0xd0432e, 8.3, 0.32 + i * 0.31, -7.63).box(0.5, 0.05, 0.05, 0xc9c0ae, 8.3, 0.4 + i * 0.31, -7.6);

  // Tyres, drums, gas bottles, compressor
  for (const [x, z, n] of [[8.4, 3.4, 5], [8.6, 5.2, 4], [-8.6, 1.2, 4], [6.8, -7.9, 5], [-8.5, 3, 2]]) {
    for (let i = 0; i < n; i += 1) k.add(new THREE.TorusGeometry(0.52, 0.24, 9, 20), 0x2b2724, { at: [x + rnd(0.12), 0.25 + i * 0.46, z + rnd(0.12)], turn: [Math.PI / 2, 0, 0] });
  }
  for (const [x, z, c] of [[-8.8, 5, 0x3f6a72], [-7.7, 5.5, 0xb3281c], [5.4, -8.15, 0x3f6a72]]) k.cyl(0.5, 0.5, 1.4, 16, c, x, 0.7, z, { shade: 0.15 }).cyl(0.53, 0.53, 0.07, 16, 0x2a2623, x, 0.48, z).cyl(0.53, 0.53, 0.07, 16, 0x2a2623, x, 0.95, z);
  for (const [x, c] of [[4.2, 0x2f6f9c], [4.62, 0xb3281c]]) k.cyl(0.19, 0.19, 1.5, 12, c, x, 0.75, -8.3).cyl(0.07, 0.12, 0.2, 10, 0xc9c0ae, x, 1.6, -8.3);
  k.add(new THREE.CapsuleGeometry(0.42, 1.2, 6, 14), 0xd99a1e, { at: [-4.8, 0.75, -7.9], turn: [0, 0, 1.57] }).box(0.6, 0.5, 0.5, 0x3a3531, -4.7, 1.38, -7.9);
  for (const x of [-5.3, -4.3]) k.box(0.1, 0.5, 0.62, 0x3a3531, x, 0.25, -7.9);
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

    this.material = propMaterial({}, undefined, { ROOM: '' });
    this.buildRoom();
    this.buildLights();
    this.fx = new Effects(this.scene, { density: matchMedia('(pointer: coarse)').matches ? 0.5 : 1, lights: 1 });
  }

  get slot() { return this.ride.slot; }
  get model() { return this.ride.model; }
  get cars() { return this.guest && this.guest !== this.ride ? [this.ride, this.guest] : [this.ride]; }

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
    const [bay, bare] = floorTextures();
    const ground = (map, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.05 }));
      m.position.z = z;
      m.receiveShadow = true;
      return m;
    };
    const yard = new THREE.Mesh(new THREE.PlaneGeometry(40, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: yardTexture(), toneMapped: false }));
    yard.position.set(0, -0.02, DOOR_Z - 8);
    const dusk = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ map: duskTexture(), toneMapped: false }));
    dusk.position.set(0, 4.4, DOOR_Z - 16);
    scene.add(ground(bay, 0), ground(bare, 20), yard, dusk, mesh(furnish), mesh(roof, false));

    this.shutter = mesh((k) => {
      for (let i = 0; i < 15; i += 1) k.box(7.7, 0.33, i % 2 ? 0.1 : 0.16, i % 2 ? 0x6f7672 : 0x7d8580, 0, 0.165 + i * 0.31, 0);
      k.box(7.72, 0.14, 0.24, 0xd99a1e, 0, 0.04, 0);
    });
    this.shutter.position.z = DOOR_Z - 0.15;
    // Turntable on a scissor hoist: a round deck, crossed legs that open as it rises
    this.deck = mesh((k) => {
      k.cyl(2.75, 2.75, 0.12, 48, 0x4a4742, 0, 0, 0, { shade: 0.05 }).add(new THREE.TorusGeometry(2.75, 0.07, 6, 60), 0xd99a1e, { at: [0, 0.02, 0], turn: [Math.PI / 2, 0, 0] });
      for (const x of [-1.05, 1.05]) k.box(0.95, 0.05, 4.2, 0x67635b, x, 0.07, 0);
      for (let i = 0; i < 8; i += 1) for (const x of [-1.05, 1.05]) k.box(0.85, 0.03, 0.06, 0x8b867b, x, 0.11, -1.8 + i * 0.51);
    });
    // Light strip around the edge, and its shine on the floor
    this.strip = new THREE.Mesh(new THREE.CylinderGeometry(2.835, 2.835, 0.045, 72, 1, true), new THREE.MeshBasicMaterial({ toneMapped: false }));
    this.strip.position.y = -0.02;
    this.deck.add(this.strip);
    this.shine = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 8.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shineTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.shine.position.y = 0.012;
    scene.add(this.shine);
    this.legs = [-1, 1].flatMap((side) => [-1, 1].map((lean) => {
      const leg = mesh((k) => k.box(0.16, 0.16, 3.2, 0xb3281c, 0, 0, 0));
      leg.position.x = side * 1.5 + lean * 0.1;
      leg.userData.lean = lean;
      return leg;
    }));
    this.hoist = new THREE.Group();
    // Rails the legs stand on, hidden under the deck while it is down
    this.base = mesh((k) => {
      k.cyl(2.55, 2.55, 0.03, 48, 0x35302b, 0, 0.015, 0);
      for (const x of [-1.5, 1.5]) k.box(0.5, 0.05, 3.5, 0x4a4742, x, 0.035, 0).box(0.05, 0.1, 3.5, 0x67635b, x - 0.24, 0.06, 0).box(0.05, 0.1, 3.5, 0x67635b, x + 0.24, 0.06, 0);
    });
    this.hoist.add(this.deck, this.base, ...this.legs);
    // Ceiling fan and swinging lamp
    this.fan = mesh((k) => {
      k.cyl(0.18, 0.18, 0.3, 10, 0x35302b, 0, 0, 0);
      for (let i = 0; i < 4; i += 1) k.box(2.1, 0.05, 0.36, 0x54453a, Math.cos(i * 1.57) * 1.2, 0, Math.sin(i * 1.57) * 1.2, { turn: [0.16, -i * 1.57, 0] });
    }, false);
    this.fan.position.set(5.6, 5.9, -3.6);
    this.cord = new THREE.Group();
    this.cord.position.set(-6, 6.5, -3);
    const shade = mesh((k) => k.cyl(0.02, 0.02, 2.4, 5, 0x1b1815, 0, -1.2, 0).add(new THREE.ConeGeometry(0.55, 0.42, 16, 1, true), 0x7c1d14, { at: [0, -2.45, 0] }).add(new THREE.ConeGeometry(0.54, 0.41, 16, 1, true).scale(-1, 1, 1), 0xe08a5a, { at: [0, -2.46, 0] }), false);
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
    this.sky = new THREE.HemisphereLight(0xffd9b0, 0x2b2018, 0.42);
    scene.add(this.sky);
    // Headlights: one for the car on show, one shared by its tail and a second car
    this.beams = [0, 1].map(() => new THREE.PointLight(0xffffff, 0, 3, 1.6));
    scene.add(...this.beams);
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
    this.liftTo = shot === 'shop' && !this.motion ? 1 : 0; // the plate stays down until the cars have changed places
    this.doorTo = { race: 0.62, title: 0.62, dealer: 1 }[shot] ?? 0.2;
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
  // hp: body health, shown as wear on the model; raced: show it at once instead of as a repair
  park(key, hp = 100, raced = false) {
    this.want = key;
    this.wantHp = hp;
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
    this.ride = new Ride(key, this.wantHp, this.fx);
    this.scene.add(this.ride.slot);
  }

  swap() {
    this.liftTo = 0;
    this.job = null;
    this.motion = { out: false };
    this.ride.ignite();
  }

  // Sparks and tools: part is engine, tire, armor or repair; sold: the new owner starts the car
  work(part) {
    if (part === 'sold') {
      this.ride.soldIn = 0.7;
      return;
    }
    this.job = { part, t: 0, wait: 0, step: 0 };
    play(part === 'tire' ? 'ratchet' : 'weld');
  }

  // Drives off to the race; resolves when the car is gone
  leave() {
    if (this.still || document.hidden || this.motion) return Promise.resolve();
    this.liftTo = 0;
    this.job = null;
    return new Promise((done) => {
      this.motion = { done };
      this.ride.ignite();
      // The race starts even if the page stops drawing
      setTimeout(done, 3400);
    });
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
      // Straight out past the camera, or through the door when it faces that way
      const h = wrap(ride.slot.rotation.y);
      if (!ride.route) {
        const fine = m.aim === undefined && h > -0.15 && h < 0.95;
        m.aim ??= fine ? h : Math.abs(h) > 2 ? Math.PI : 0.55;
        if (!this.turnTable(dt, { to: m.aim }) || !ready || (m.aim === Math.PI && this.door < 0.4)) return;
        ride.go(m.aim === Math.PI ? WAY_OUT : new Route(0, 0, h, [[12]]), { top: 13, push: 8.5 });
      } else if (ride.s > 10.5) m.done();
      if (ride.arrived) ride.slot.visible = false;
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
    this.lamp.intensity = 210 + g * 150;
    this.sky.intensity = 0.42 - g * 0.12;
    this.scene.environmentIntensity = 0.34 + g * 0.1;
    this.strip.material.color.setRGB(0.1 + g * 2.1, 0.09 + g * 1.5, 0.07 + g * 0.85);
    this.shine.material.opacity = g * 0.36 * (1 - this.lift);
    this.sun.intensity = 90 + this.door * 420;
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
    const { fx } = this;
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
    this.light(dt);
    this.runJob(dt);

    if (!this.still) {
      this.fan.rotation.y = t * 3.4;
      this.cord.rotation.z = Math.sin(t * 1.25) * 0.1;
      this.cord.rotation.x = Math.sin(t * 0.9) * 0.05;
    }
    const hang = this.cord.localToWorld(this.red.position.set(0, -2.8, 0));
    this.red.position.copy(hang);
    this.red.intensity = 26 + Math.sin(t * 1.9) * 0.8 + Math.sin(t * 5.3) * 0.5; // an old bulb: never quite steady, never blinking
    fx.batch.put(hang.x, hang.y + 0.15, hang.z, 2.6, 1, 0.42, 0.2, 0.55, 0, FRAME.glow, 1, 0);
    fx.batch.put(9.6, 4.5, -2.4, 4, 0.4, 0.95, 0.9, 0.28, 0, FRAME.glow, 1, 0);
    // Dust hanging in the light, now and then sparks from the grinder on the bench
    if (Math.random() < dt * 5) fx.add(rnd(12), 1 + Math.random() * 4, rnd(10), { v: [rnd(0.3), 0.08, rnd(0.3)], from: '#ffdfae', size: 0.05, life: 5, frame: FRAME.glow, glow: 1, alpha: 0.8, fadeIn: 0.3 });
    const grind = this.still ? 0 : ease(clamp((Math.sin(t * 0.6) - 0.7) * 8, 0, 1));
    if (grind > 0) {
      fx.batch.put(8.8, 1.4, -3.16, 0.7, 1, 0.66, 0.3, grind * 0.8, 0, FRAME.glow, 1, 0);
      if (Math.random() < dt * 34 * grind) fx.sparks(8.83, 1.38, -3.16, 2, 2.4, [-2.6, 0.6, 1.2], '#ffb050');
    }
    fx.update(dt);
    this.moveCamera(dt);
  }

  moveCamera(dt) {
    // Watches the cars change places, unless the black market is open: that corner has nothing to do with them
    const corner = this.shot === 'market' && !this.motion?.done;
    const to = SHOTS[this.motion?.done ? 'race' : this.motion && !corner ? 'dealer' : this.shot];
    const k = this.still ? 1 : 1 - Math.exp(-dt * 3.2);
    const pull = this.pull ?? 1;
    const sway = this.still ? 0 : 0.1;
    const want = new THREE.Vector3(...to.eye);
    const aim = new THREE.Vector3(...to.aim);
    want.sub(aim);
    // Follows a driving car a little
    if (this.motion && !corner && !this.still) aim.z += clamp(this.ride.slot.position.z, -9, 4) * 0.09;
    // On tall screens the camera steps back; it stays near the middle so the side walls never cut in
    if (!this.wide && !corner) want.set(want.x * 0.5, want.y, want.z * 1.12);
    want.multiplyScalar(corner ? Math.min(pull, 1.5) : pull).add(aim);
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
