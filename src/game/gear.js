// Upgrades you can see: guns, rocket launchers, engines, tyres and armour, a different model for every level.
// The same shapes ride on the detailed garage cars and, merged into a few meshes, on the race cars.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const GUN = 0x34383c;
const DARK = 0x15161a;
const STEEL = 0xa7adb2;
const OLIVE = 0x575e3a;
const RED = 0xb8281a;
const AMBER = 0xf0a51e;
const BONE = 0xe9dfc8;
const BRASS = 0xc9923e;
const RUST = 0x7a4a2c;
const RUBBER = 0x1b1a18;
const HOT = 0xff6a1e;

/* ---------- where things sit on each car, in the car's own space ---------- */

// tyre: outer radius, half the tread, face of the sidewall, rim as a share of the radius
// roof: height of the launcher's seat with 0, 1, 2 and 3 parts lost; riser lifts it over the rails around it
const CRAWLER = {
  tyre: { r: 0.541, w: 0.2, out: 0.225, rim: 0.6 },
  engine: { at: [0, 1.555, 1.32], tilt: 0.085, s: 1 },
  guns: { x: 0.64, y: 1.51, z: 1.42, s: 1 },
  bar: { y: 0.9, z: 2.3, w: 0.56 },
  side: { x: 0.825, y: 1.2, z: 0, l: 1.36, h: 0.46 },
  rear: { x: 0.8, y: 1.24, z: -2.14 },
  fuel: { x: 0.95, y: 0.92, z: 0 },
};
const MOUNT = {
  mn128: { ...CRAWLER, launcher: { z: -0.85, roof: [2.31, 2.31, 2.22, 2.22], s: 0.9 } },
  mn212: { ...CRAWLER, engine: { ...CRAWLER.engine, at: [0, 1.585, 1.32] }, guns: { ...CRAWLER.guns, y: 1.48 }, launcher: { z: -0.75, roof: [2.24, 2.24, 2.22, 2.22], s: 1 } },
  mn300: { ...CRAWLER, launcher: { z: -1, roof: [2.38, 2.38, 2.09, 2.09], s: 1 } },
  xlh9145: {
    tyre: { r: 0.622, w: 0.24, out: 0.265, rim: 0.66 },
    engine: { at: [0, 1.47, 1.17], tilt: 0.09, s: 0.86 },
    guns: { x: 0.54, y: 1.43, z: 1.08, s: 0.9 },
    launcher: { z: -1.18, roof: [1.41, 1.41, 1.41, 1.41], riser: 0.24, s: 0.95 },
    bar: { y: 0.72, z: 2.18, w: 0.46 },
    side: { x: 0.65, y: 1.13, z: 0.05, l: 1, h: 0.34 },
    rear: { x: 0.42, y: 1.27, z: -1.92 },
    fuel: { x: 0.6, y: 0.78, z: 0 },
  },
  spray: {
    tyre: { r: 0.72, w: 0.29, out: 0.325, rim: 0.56 },
    engine: { at: [0, 1.51, 0.82], tilt: 0.1, s: 0.72 },
    guns: { x: 0.44, y: 1.4, z: 0.74, s: 0.84 },
    launcher: { z: -0.52, roof: [2.07, 2.07, 2.05, 2.05], s: 0.86 },
    bar: { y: 0.93, z: 1.7, w: 0.36 },
    side: { x: 0.555, y: 1.24, z: -0.28, l: 1.12, h: 0.34 },
    rear: { x: 0.36, y: 1.3, z: -1.7 },
    fuel: { x: 0.5, y: 0.96, z: -0.1 },
  },
  batman: {
    tyre: { r: 0.493, w: 0.15, out: 0.165, rim: 0.84 },
    engine: { at: [0, 1.04, 1.12], tilt: 0.06, s: 0.74 },
    guns: { x: 0.8, y: 1.07, z: 1.22, s: 0.82 },
    launcher: { z: -0.78, roof: [1.68, 1.68, 1.22, 1.22], s: 0.84 },
    bar: { y: 0.62, z: 2.28, w: 0.5 },
    side: { x: 0.86, y: 0.82, z: 0.02, l: 0.9, h: 0.3 },
    rear: { x: 0.36, y: 1.34, z: -1.2 },
    fuel: { x: 0.86, y: 0.5, z: 0.02 },
  },
};

/* ---------- shapes ---------- */

const { PI } = Math;
const UP = new THREE.Vector3(0, 1, 0);

// Box with cut edges, which catch the light where a plain box looks like cardboard
function slab(w, h, d, cut = Math.min(w, h, d) * 0.2) {
  const [x, y] = [w / 2 - cut, h / 2 - cut];
  const shape = new THREE.Shape([[-x, -y], [x, -y], [x, y], [-x, y]].map(([a, b]) => new THREE.Vector2(a, b)));
  return new THREE.ExtrudeGeometry(shape, { depth: d - cut * 2, bevelEnabled: true, bevelThickness: cut, bevelSize: cut, bevelSegments: 1, curveSegments: 1 }).translate(0, 0, cut - d / 2);
}

// Collects coloured shapes, sorted by how they shine
class Forge {
  constructor() {
    this.bins = { metal: [], matte: [], glow: [] };
    this.frame = new THREE.Matrix4();
  }

  // Everything drawn inside fn moves with this frame
  within({ at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }, fn) {
    const before = this.frame.clone();
    const size = Array.isArray(scale) ? new THREE.Vector3(...scale) : new THREE.Vector3(scale, scale, scale);
    this.frame.multiply(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), size));
    fn(this);
    this.frame.copy(before);
    return this;
  }

  put(bin, shape, color, at = [0, 0, 0], turn = null) {
    const geo = shape.index ? shape.toNonIndexed() : shape;
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    geo.clearGroups();
    if (turn) geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)));
    geo.translate(...at);
    geo.applyMatrix4(this.frame);
    // A mirrored frame turns faces inside out
    if (this.frame.determinant() < 0) {
      for (const { array } of [geo.attributes.position, geo.attributes.normal]) {
        for (let i = 0; i < array.length; i += 9) for (let k = 0; k < 3; k += 1) [array[i + k], array[i + 6 + k]] = [array[i + 6 + k], array[i + k]];
      }
    }
    const c = new THREE.Color(color);
    const count = geo.attributes.position.count;
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) col.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.bins[bin].push(geo);
    return this;
  }

  box(bin, w, h, d, color, at, turn) {
    return this.put(bin, slab(w, h, d), color, at, turn);
  }

  // Round bar along z; r2: radius of the far end
  rod(bin, r, l, color, at, { seg = 12, r2 = r, turn = null, open = false } = {}) {
    return this.put(bin, new THREE.CylinderGeometry(r2, r, l, seg, 1, open).rotateX(PI / 2), color, at, turn);
  }

  // Round bar between two points
  bar(bin, a, b, r, color, seg = 8) {
    const [from, to] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
    const way = to.clone().sub(from);
    const geo = new THREE.CylinderGeometry(r, r, way.length(), seg);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize()));
    return this.put(bin, geo, color, from.add(to).multiplyScalar(0.5).toArray());
  }

  // Bent pipe through points
  pipe(bin, points, r, color, steps = 10, seg = 8) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    return this.put(bin, new THREE.TubeGeometry(curve, steps, r, seg), color);
  }

  // Flat ring with a thickness, axis along x
  hoop(bin, r0, r1, x0, x1, color, seg = 32) {
    const profile = [[r0, x0], [r1, x0], [r1, x1], [r0, x1], [r0, x0]].map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(profile, seg).toNonIndexed();
    geo.computeVertexNormals();
    return this.put(bin, geo, color, [0, 0, 0], [0, 0, -PI / 2]);
  }

  build() {
    return Object.entries(this.bins).filter(([, list]) => list.length).map(([bin, list]) => ({ bin, geo: mergeGeometries(list) }));
  }
}

const stripes = (f, w, h, n, at, turn) => f.within({ at, turn }, () => {
  for (let i = 0; i < n; i += 1) f.box('matte', (w / n) * 0.98, h, 0.012, i % 2 ? DARK : AMBER, [-w / 2 + (w / n) * (i + 0.5), 0, 0]);
});

/* ---------- guns: origin on the bodywork, muzzle towards +z, ammunition on the outside (+x) ---------- */

const MUZZLE = [[0.17, 0.8], [0.18, 0.9], [0.23, 1], [0.27, 1.2]]; // height and reach per level
const gunShape = [
  // Old single gun with a rusty cover
  (f) => {
    f.box('metal', 0.2, 0.035, 0.24, GUN, [0, 0, 0]).rod('metal', 0.035, 0.1, STEEL, [0, 0.06, 0], { turn: [PI / 2, 0, 0], seg: 8 });
    f.box('metal', 0.1, 0.12, 0.46, GUN, [0, 0.16, -0.06]).box('matte', 0.108, 0.045, 0.3, RUST, [0, 0.225, -0.08]);
    f.rod('metal', 0.034, 0.3, DARK, [0, 0.17, 0.3], { seg: 8 }).rod('metal', 0.02, 0.62, STEEL, [0, 0.17, 0.47], { seg: 8 }).rod('metal', 0.03, 0.06, DARK, [0, 0.17, 0.77], { seg: 8 });
    f.box('metal', 0.014, 0.05, 0.02, STEEL, [0, 0.215, 0.7]).box('matte', 0.1, 0.14, 0.18, OLIVE, [0.11, 0.13, -0.02]);
    for (const x of [-0.045, 0.045]) f.bar('metal', [x, 0.16, -0.28], [x, 0.24, -0.38], 0.014, STEEL, 6);
  },
  // Two barrels in slotted jackets, fed from a drum
  (f) => {
    f.box('metal', 0.26, 0.04, 0.28, GUN, [0, 0, 0]).rod('metal', 0.05, 0.1, STEEL, [0, 0.06, 0], { turn: [PI / 2, 0, 0] });
    f.box('metal', 0.22, 0.15, 0.5, GUN, [0, 0.18, -0.08]).box('matte', 0.15, 0.05, 0.34, RED, [0, 0.265, -0.1]);
    for (const x of [-0.058, 0.058]) {
      f.rod('metal', 0.04, 0.4, DARK, [x, 0.18, 0.36], { seg: 8 }).rod('metal', 0.022, 0.72, STEEL, [x, 0.18, 0.5], { seg: 8 });
      for (let i = 0; i < 4; i += 1) f.rod('metal', 0.047, 0.022, STEEL, [x, 0.18, 0.22 + i * 0.1], { seg: 8 });
      f.box('metal', 0.07, 0.055, 0.1, GUN, [x, 0.18, 0.84]);
    }
    f.box('metal', 0.18, 0.02, 0.03, GUN, [0, 0.18, 0.6]);
    f.rod('matte', 0.13, 0.13, OLIVE, [0.18, 0.17, -0.06], { turn: [0, PI / 2, 0], seg: 16 }).rod('metal', 0.05, 0.15, STEEL, [0.18, 0.17, -0.06], { turn: [0, PI / 2, 0], seg: 10 });
  },
  // Six turning barrels and a belt from an ammunition box
  (f, spin) => {
    f.box('metal', 0.32, 0.045, 0.34, GUN, [0, 0, 0]);
    for (const x of [-0.16, 0.16]) f.box('metal', 0.04, 0.24, 0.18, GUN, [x, 0.13, -0.04]);
    f.rod('metal', 0.135, 0.4, DARK, [0, 0.23, -0.1]).rod('metal', 0.145, 0.05, STEEL, [0, 0.23, 0.08]).rod('metal', 0.11, 0.08, GUN, [0, 0.23, -0.33], { r2: 0.13 });
    f.box('matte', 0.13, 0.08, 0.24, RED, [0, 0.38, -0.12]);
    f.box('matte', 0.17, 0.26, 0.36, OLIVE, [0.28, 0.15, -0.1]).box('metal', 0.18, 0.02, 0.38, GUN, [0.28, 0.285, -0.1]).box('matte', 0.004, 0.07, 0.2, AMBER, [0.368, 0.17, -0.1]);
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 6) * PI;
      f.box('metal', 0.03, 0.022, 0.13, BRASS, [0.18 + Math.cos(a) * 0.09, 0.3 + Math.sin(a) * 0.09, -0.06], [0, 0, a - PI / 2]);
    }
    for (let i = 0; i < 6; i += 1) spin.rod('metal', 0.02, 0.86, STEEL, [Math.cos((i / 3) * PI) * 0.07, Math.sin((i / 3) * PI) * 0.07, 0.4], { seg: 7 });
    spin.rod('metal', 0.028, 0.8, DARK, [0, 0, 0.4], { seg: 6 });
    for (const z of [0.12, 0.46, 0.76]) spin.rod('metal', 0.104, 0.03, GUN, [0, 0, z]);
  },
  // Heavy version: gun shield, cooling fins that glow, laser sight, big drum
  (f, spin) => {
    f.box('metal', 0.36, 0.05, 0.4, GUN, [0, 0, 0]);
    for (const x of [-0.19, 0.19]) f.box('metal', 0.05, 0.3, 0.22, GUN, [x, 0.16, -0.06]);
    f.rod('metal', 0.16, 0.5, DARK, [0, 0.27, -0.14]).rod('metal', 0.1, 0.12, GUN, [0, 0.27, -0.43], { r2: 0.15 });
    for (let i = 0; i < 4; i += 1) f.rod('metal', 0.19, 0.022, STEEL, [0, 0.27, -0.32 + i * 0.09], { seg: 14 }).rod('glow', 0.166, 0.05, HOT, [0, 0.27, -0.275 + i * 0.09], { seg: 14, open: true });
    // Shield in three plates with a gap for the barrels
    f.box('matte', 0.13, 0.42, 0.035, OLIVE, [-0.22, 0.3, 0.14], [0, 0.35, 0]).box('matte', 0.13, 0.42, 0.035, OLIVE, [0.22, 0.3, 0.14], [0, -0.35, 0]).box('matte', 0.34, 0.12, 0.035, OLIVE, [0, 0.49, 0.16]);
    stripes(f, 0.34, 0.05, 7, [0, 0.49, 0.184]);
    f.rod('metal', 0.028, 0.2, DARK, [0, 0.585, 0.06], { seg: 8 }).rod('glow', 0.02, 0.02, 0xff2a1a, [0, 0.585, 0.168], { seg: 8 });
    f.rod('matte', 0.17, 0.36, OLIVE, [0.36, 0.2, -0.14], { seg: 18 }).rod('matte', 0.174, 0.05, AMBER, [0.36, 0.2, -0.05], { seg: 18 }).rod('metal', 0.06, 0.39, STEEL, [0.36, 0.2, -0.14]);
    for (let i = 0; i < 6; i += 1) f.box('metal', 0.032, 0.024, 0.15, BRASS, [0.31 - i * 0.03, 0.38 + Math.sin((i / 5) * PI) * 0.03, -0.1], [0, 0, 0.3 - i * 0.12]);
    for (let i = 0; i < 6; i += 1) {
      const [x, y] = [Math.cos((i / 3) * PI) * 0.09, Math.sin((i / 3) * PI) * 0.09];
      spin.rod('metal', 0.028, 1, STEEL, [x, y, 0.46], { seg: 8 }).rod('glow', 0.031, 0.034, HOT, [x, y, 0.947], { seg: 8 }).rod('matte', 0.017, 0.02, DARK, [x, y, 0.957], { seg: 8 });
    }
    spin.rod('metal', 0.036, 0.92, DARK, [0, 0, 0.46], { seg: 6 });
    for (const z of [0.14, 0.5, 0.86]) spin.rod('metal', 0.137, 0.04, z > 0.8 ? DARK : GUN, [0, 0, z], { seg: 14 });
  },
];
const SPIN_AT = [undefined, undefined, [0.23, 0.08], [0.27, 0.12]];

/* ---------- rocket launchers: origin on the roof, rockets in a set of their own ---------- */

const both = (f, load, frame, fn) => f.within(frame, () => load.within(frame, fn));
const tip = (r, x, y, z) => (load, l = r * 2.6) => load.rod('matte', r, l, RED, [x, y, z + l / 2], { r2: 0.004, seg: 12 }).rod('matte', r, 0.12, BONE, [x, y, z - 0.06], { seg: 12 });
const launcherShape = [
  // A single rocket on a rail
  (f, load) => {
    for (const z of [-0.28, 0.28]) f.box('metal', 0.36, 0.035, 0.09, GUN, [0, 0.01, z]).box('metal', 0.06, 0.12, 0.07, GUN, [0, 0.08, z]);
    f.box('metal', 0.1, 0.05, 0.98, STEEL, [0, 0.16, 0]);
    for (const z of [-0.24, 0.24]) f.box('metal', 0.17, 0.05, 0.05, GUN, [0, 0.2, z]);
    load.rod('matte', 0.085, 0.72, BONE, [0, 0.29, -0.04], { seg: 14 }).rod('matte', 0.087, 0.06, RED, [0, 0.29, 0.1], { seg: 14 }).rod('metal', 0.06, 0.06, DARK, [0, 0.29, -0.43]);
    tip(0.085, 0, 0.29, 0.32)(load, 0.26);
    for (let i = 0; i < 4; i += 1) load.box('metal', 0.014, 0.13, 0.17, RED, [Math.sin(i * PI / 2 + PI / 4) * 0.12, 0.29 + Math.cos(i * PI / 2 + PI / 4) * 0.12, -0.32], [0, 0, -(i * PI) / 2 - PI / 4]);
  },
  // Two tubes on a swivel
  (f, load) => {
    f.rod('metal', 0.24, 0.05, GUN, [0, 0.02, 0], { turn: [PI / 2, 0, 0], seg: 20 }).box('metal', 0.2, 0.16, 0.3, GUN, [0, 0.12, 0]);
    both(f, load, { at: [0, 0.31, 0], turn: [-0.07, 0, 0] }, () => {
      for (const x of [-0.165, 0.165]) {
        f.rod('matte', 0.14, 0.96, OLIVE, [x, 0, 0], { seg: 18 });
        for (const z of [-0.46, 0.46]) f.rod('metal', 0.155, 0.06, DARK, [x, 0, z], { seg: 18 });
        f.rod('matte', 0.145, 0.05, AMBER, [x, 0, 0.3], { seg: 18 }).rod('matte', 0.115, 0.01, 0x08080a, [x, 0, 0.488]).rod('matte', 0.1, 0.01, 0x08080a, [x, 0, -0.488]);
        tip(0.1, x, 0, 0.49)(load, 0.2);
      }
      f.box('metal', 0.1, 0.1, 0.5, STEEL, [0, 0.03, 0]).box('metal', 0.09, 0.08, 0.16, GUN, [0, 0.16, 0.1]).rod('glow', 0.024, 0.01, 0xff2a1a, [0, 0.165, 0.184], { seg: 10 });
    });
  },
  // Armoured box with six tubes
  (f, load) => {
    f.rod('metal', 0.32, 0.06, GUN, [0, 0.03, 0], { turn: [PI / 2, 0, 0], seg: 24 }).rod('metal', 0.24, 0.05, STEEL, [0, 0.08, 0], { turn: [PI / 2, 0, 0], seg: 24 });
    for (const x of [-0.42, 0.42]) f.box('metal', 0.045, 0.34, 0.24, GUN, [x, 0.25, -0.04]);
    f.box('metal', 0.86, 0.05, 0.22, GUN, [0, 0.1, -0.04]);
    both(f, load, { at: [0, 0.42, 0], turn: [-0.12, 0, 0] }, () => {
      f.box('matte', 0.79, 0.5, 0.9, OLIVE, [0, 0, 0]).box('metal', 0.75, 0.46, 0.03, DARK, [0, 0, 0.45]).box('metal', 0.83, 0.03, 0.1, GUN, [0, 0.26, 0.42]);
      stripes(f, 0.7, 0.05, 9, [0, 0.255, -0.12], [-PI / 2, 0, 0]);
      for (const x of [-0.24, 0, 0.24]) {
        for (const y of [-0.115, 0.115]) {
          f.rod('metal', 0.108, 0.05, STEEL, [x, y, 0.47], { seg: 16 }).rod('matte', 0.092, 0.01, 0x08080a, [x, y, 0.494], { seg: 16 }).rod('matte', 0.09, 0.012, 0x08080a, [x, y, -0.45]);
          tip(0.076, x, y, 0.5)(load, 0.17);
        }
      }
      for (const x of [-0.4, 0.4]) f.box('metal', 0.02, 0.32, 0.05, GUN, [x, 0, 0.2]).box('metal', 0.02, 0.32, 0.05, GUN, [x, 0, -0.2]);
    });
  },
  // Turret: two quad launchers around a sensor head
  (f, load) => {
    f.rod('metal', 0.4, 0.07, GUN, [0, 0.035, 0], { turn: [PI / 2, 0, 0], seg: 28 }).rod('matte', 0.37, 0.03, AMBER, [0, 0.082, 0], { turn: [PI / 2, 0, 0], seg: 28 }).rod('metal', 0.28, 0.08, DARK, [0, 0.12, 0], { turn: [PI / 2, 0, 0], seg: 24 });
    both(f, load, { at: [0, 0.46, 0], turn: [-0.14, 0, 0] }, () => {
      f.box('metal', 0.3, 0.44, 0.62, GUN, [0, -0.06, -0.04]).box('metal', 0.22, 0.2, 0.2, DARK, [0, 0.06, 0.32]);
      f.rod('metal', 0.09, 0.08, STEEL, [0, 0.06, 0.44], { seg: 18 }).rod('glow', 0.066, 0.02, 0xff2413, [0, 0.06, 0.48], { seg: 18 });
      f.bar('metal', [-0.6, -0.02, -0.02], [0.6, -0.02, -0.02], 0.055, STEEL);
      for (const side of [-1, 1]) {
        f.within({ at: [side * 0.43, 0, 0] }, () => {
          f.box('matte', 0.46, 0.48, 0.96, OLIVE, [0, 0, 0]).box('metal', 0.43, 0.45, 0.03, DARK, [0, 0, 0.48]).box('metal', 0.5, 0.04, 0.12, RED, [0, 0.25, 0.44]).box('metal', 0.5, 0.04, 0.12, RED, [0, -0.25, 0.44]);
          stripes(f, 0.8, 0.09, 9, [side * 0.231, -0.1, 0], [0, PI / 2, 0]);
        });
        for (const dx of [-0.11, 0.11]) {
          for (const y of [-0.11, 0.11]) {
            const x = side * 0.43 + dx;
            f.rod('metal', 0.102, 0.05, STEEL, [x, y, 0.5], { seg: 16 }).rod('matte', 0.086, 0.01, 0x08080a, [x, y, 0.524], { seg: 16 }).rod('matte', 0.085, 0.012, 0x08080a, [x, y, -0.481]);
            tip(0.074, x, y, 0.53)(load, 0.18);
          }
        }
      }
      // Radar dish and whip aerials
      f.rod('metal', 0.02, 0.18, STEEL, [0, 0.24, -0.16], { turn: [PI / 2, 0, 0], seg: 8 });
      f.put('metal', new THREE.CylinderGeometry(0.19, 0.07, 0.07, 20, 1).rotateX(PI / 2), STEEL, [0, 0.37, -0.13], [-0.25, 0, 0]).rod('metal', 0.014, 0.14, DARK, [0, 0.39, -0.04], { seg: 6, turn: [-0.25, 0, 0] });
      for (const x of [-0.1, 0.1]) f.bar('metal', [x, 0.14, -0.3], [x * 1.7, 0.72, -0.42], 0.008, DARK, 5);
    });
  },
];

/* ---------- engines: origin on the hood, front towards +z ---------- */

const engineShape = [
  () => {},
  // Hood scoop with louvres
  (f) => {
    f.box('metal', 0.56, 0.03, 0.78, GUN, [0, 0.005, 0]);
    f.box('matte', 0.38, 0.17, 0.5, DARK, [0, 0.1, -0.06], [0.05, 0, 0]).box('matte', 0.32, 0.1, 0.3, DARK, [0, 0.07, -0.31], [0.26, 0, 0]);
    f.box('matte', 0.34, 0.115, 0.02, 0x050506, [0, 0.1, 0.2]).box('metal', 0.42, 0.035, 0.09, RED, [0, 0.185, 0.19]).box('metal', 0.42, 0.03, 0.07, RED, [0, 0.025, 0.2]);
    for (const x of [-0.195, 0.195]) f.box('metal', 0.03, 0.17, 0.07, RED, [x, 0.1, 0.2]);
    for (let i = 0; i < 3; i += 1) f.box('metal', 0.31, 0.014, 0.02, STEEL, [0, 0.065 + i * 0.035, 0.213]);
    for (const x of [-0.24, 0.24]) for (let i = 0; i < 5; i += 1) f.box('metal', 0.05, 0.03, 0.05, DARK, [x, 0.03, 0.2 - i * 0.1], [0.5, 0, 0]);
  },
  // Open engine with two turbochargers and upright stacks
  (f) => {
    f.box('metal', 0.5, 0.05, 0.78, GUN, [0, 0.01, 0]).box('metal', 0.34, 0.16, 0.62, GUN, [0, 0.1, -0.04]);
    for (const x of [-0.105, 0.105]) {
      f.box('metal', 0.15, 0.08, 0.58, RED, [x, 0.21, -0.05], [0, 0, -x * 2.4]);
      for (let i = 0; i < 5; i += 1) f.box('metal', 0.13, 0.02, 0.03, STEEL, [x, 0.254, -0.27 + i * 0.11], [0, 0, -x * 2.4]);
    }
    for (const side of [-1, 1]) {
      const x = side * 0.19;
      f.put('metal', new THREE.TorusGeometry(0.088, 0.044, 10, 22), STEEL, [x, 0.17, 0.33]);
      f.rod('metal', 0.075, 0.09, STEEL, [x, 0.17, 0.4], { r2: 0.112, seg: 20, open: true }).rod('metal', 0.075, 0.1, GUN, [x, 0.17, 0.31], { seg: 16 }).rod('matte', 0.098, 0.006, 0x08080a, [x, 0.17, 0.43], { seg: 20 });
      f.rod('metal', 0.034, 0.05, STEEL, [x, 0.17, 0.445], { r2: 0.006, seg: 10 });
      for (let i = 0; i < 7; i += 1) f.box('metal', 0.012, 0.062, 0.02, STEEL, [x + Math.cos(i * 0.9) * 0.062, 0.17 + Math.sin(i * 0.9) * 0.062, 0.438], [0, 0.4, i * 0.9 - PI / 2]);
      f.pipe('metal', [[side * 0.29, 0.17, 0.32], [side * 0.33, 0.26, 0.2], [side * 0.22, 0.36, 0.1], [0, 0.35, 0.04]], 0.036, STEEL, 12);
      f.pipe('metal', [[side * 0.17, 0.12, -0.16], [side * 0.3, 0.13, -0.2], [side * 0.32, 0.3, -0.26], [side * 0.33, 0.52, -0.34]], 0.042, GUN, 12).rod('metal', 0.052, 0.09, STEEL, [side * 0.332, 0.53, -0.345], { turn: [-PI / 2 - 0.35, 0, 0], seg: 12, open: true });
    }
    f.box('metal', 0.2, 0.09, 0.2, STEEL, [0, 0.33, 0.02]).box('matte', 0.12, 0.012, 0.12, AMBER, [0, 0.38, 0.02]);
  },
  // Supercharger with a scoop on top, a belt in front and eight open pipes
  (f) => {
    f.box('metal', 0.54, 0.05, 0.82, GUN, [0, 0.01, 0]).box('metal', 0.4, 0.17, 0.72, GUN, [0, 0.11, -0.03]);
    f.box('metal', 0.32, 0.22, 0.54, STEEL, [0, 0.31, -0.04]);
    for (let i = 0; i < 9; i += 1) f.box('metal', 0.345, 0.235, 0.022, STEEL, [0, 0.31, -0.27 + i * 0.058]);
    for (const x of [-0.2, 0.2]) f.box('metal', 0.09, 0.08, 0.66, RED, [x, 0.21, -0.05], [0, 0, -x * 2]);
    // Snout, pulleys and belt
    f.rod('metal', 0.07, 0.14, GUN, [0, 0.31, 0.29]).rod('metal', 0.115, 0.08, STEEL, [0, 0.31, 0.38], { seg: 20 }).rod('metal', 0.09, 0.08, STEEL, [0, 0.08, 0.38], { seg: 18 });
    f.bar('matte', [-0.112, 0.31, 0.38], [-0.088, 0.08, 0.38], 0.017, DARK, 6).bar('matte', [0.112, 0.31, 0.38], [0.088, 0.08, 0.38], 0.017, DARK, 6);
    f.rod('matte', 0.124, 0.062, DARK, [0, 0.31, 0.38], { seg: 20, open: true }).rod('metal', 0.04, 0.1, RED, [0, 0.31, 0.39], { seg: 10 });
    // Scoop with three throttle plates
    f.box('metal', 0.42, 0.06, 0.4, GUN, [0, 0.45, -0.02]).box('metal', 0.44, 0.17, 0.36, RED, [0, 0.56, -0.03]).box('matte', 0.39, 0.12, 0.02, 0x070708, [0, 0.56, 0.15]);
    for (const x of [-0.125, 0, 0.125]) f.rod('metal', 0.058, 0.03, STEEL, [x, 0.56, 0.158], { seg: 16, open: true }).rod('metal', 0.05, 0.006, BRASS, [x, 0.56, 0.157], { seg: 16, turn: [0.35, 0, 0] });
    f.box('metal', 0.46, 0.025, 0.08, STEEL, [0, 0.65, 0.12]);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i += 1) {
        const z = 0.13 - i * 0.13;
        f.pipe('metal', [[side * 0.2, 0.16, z], [side * 0.29, 0.17, z - 0.01], [side * 0.35, 0.27, z - 0.05], [side * 0.39, 0.43, z - 0.12]], 0.032, STEEL, 9, 8);
        f.rod('glow', 0.034, 0.05, HOT, [side * 0.395, 0.455, z - 0.133], { turn: [-PI / 2 - 0.4, 0, 0], seg: 10, open: true }).rod('matte', 0.026, 0.004, 0x1a0803, [side * 0.394, 0.45, z - 0.13], { turn: [-PI / 2 - 0.4, 0, 0], seg: 10 });
      }
    }
  },
];

/* ---------- tyres: axle along x, outside of the car towards +x ---------- */

const RISE = [0, 0.018, 0.026, 0.03]; // how far the blocks stand out, so the car sits that much higher
function tread(f, { r, w }, n, block, color) {
  for (let i = 0; i < n; i += 1) {
    for (const side of [-1, 1]) {
      const a = ((i + (side > 0 ? 0.5 : 0)) / n) * PI * 2;
      f.within({ turn: [a, 0, 0] }, () => {
        f.put('matte', slab(w * 1.06, block * 2.2, r * 0.14, 0.012), color, [side * w * 0.52, r + block * 0.05 - 0.012, 0], [0, side * 0.38, 0]);
        // Shoulder block that bites into ruts
        f.put('matte', slab(block * 1.5, r * 0.17, r * 0.13, 0.01), color, [side * (w * 1.04 + block * 0.35), r - r * 0.085, 0]);
      });
    }
  }
}
const band = (f, r0, r1, x, color) => f.put('matte', new THREE.RingGeometry(r0, r1, 48).rotateY(PI / 2), color, [x, 0, 0]);
const tyreShape = [
  () => {},
  // Mud tyre: coarse blocks and a painted band
  (f, t) => {
    tread(f, t, 15, 0.03, RUBBER);
    band(f, t.r * (t.rim + 0.1), t.r * (t.rim + 0.135), t.out + 0.004, BONE);
    f.rod('metal', t.r * 0.15, 0.05, STEEL, [t.out - 0.01, 0, 0], { turn: [0, PI / 2, 0], seg: 6 });
  },
  // Beadlock: the tyre is clamped to the rim by a bolted ring
  (f, t) => {
    const [r0, r1] = [t.r * (t.rim - 0.07), t.r * (t.rim + 0.08)];
    tread(f, t, 13, 0.042, RUBBER);
    f.hoop('metal', r0, r1, t.out - 0.035, t.out + 0.022, RED, 36);
    for (let i = 0; i < 16; i += 1) f.rod('metal', 0.015, 0.02, STEEL, [t.out + 0.031, Math.cos((i / 8) * PI) * (r0 + r1) / 2, Math.sin((i / 8) * PI) * (r0 + r1) / 2], { turn: [0, PI / 2, 0], seg: 6 });
    f.rod('metal', t.r * 0.24, 0.07, GUN, [t.out - 0.01, 0, 0], { turn: [0, PI / 2, 0], seg: 18, r2: t.r * 0.17 }).rod('metal', t.r * 0.1, 0.05, RED, [t.out + 0.03, 0, 0], { turn: [0, PI / 2, 0], seg: 6 });
  },
  // Spiked: steel studs, shield blades over the rim and a spike on the hub
  (f, t) => {
    const [r0, r1] = [t.r * (t.rim - 0.08), t.r * (t.rim + 0.1)];
    tread(f, t, 13, 0.046, RUBBER);
    for (let i = 0; i < 26; i += 1) {
      const a = ((i + 0.25) / 26) * PI * 2;
      const x = [-0.62, 0.62, 0][i % 3] * t.w;
      f.within({ turn: [a, 0, 0] }, () => f.put('metal', new THREE.ConeGeometry(0.024, 0.085, 6), STEEL, [x, t.r + 0.045, 0]));
    }
    f.hoop('metal', r0, r1, t.out - 0.035, t.out + 0.026, AMBER, 40).hoop('metal', r0 - 0.012, r0 + 0.02, t.out - 0.03, t.out + 0.036, DARK, 36);
    for (let i = 0; i < 12; i += 1) f.rod('metal', 0.017, 0.022, DARK, [t.out + 0.032, Math.cos((i / 6) * PI) * (r0 + r1) / 2, Math.sin((i / 6) * PI) * (r0 + r1) / 2], { turn: [0, PI / 2, 0], seg: 6 });
    for (let i = 0; i < 5; i += 1) {
      f.within({ turn: [(i / 5) * PI * 2, 0, 0] }, () => {
        f.put('metal', slab(0.022, r0 * 0.86, t.r * 0.2, 0.008), GUN, [t.out + 0.006, r0 * 0.55, 0], [0.22, 0.3, 0]).put('metal', slab(0.026, r0 * 0.7, 0.02, 0.006), STEEL, [t.out + 0.024, r0 * 0.58, t.r * 0.1], [0.22, 0.3, 0]);
      });
    }
    f.rod('metal', t.r * 0.21, 0.07, DARK, [t.out + 0.02, 0, 0], { turn: [0, PI / 2, 0], seg: 18 }).rod('metal', t.r * 0.13, 0.2, STEEL, [t.out + 0.15, 0, 0], { turn: [0, PI / 2, 0], r2: 0.006, seg: 10 }).rod('metal', t.r * 0.15, 0.03, RED, [t.out + 0.062, 0, 0], { turn: [0, PI / 2, 0], seg: 16 });
  },
];

/* ---------- armour, and what is bolted on for a single race ---------- */

function bullBar(f, { y, z, w }) {
  for (const x of [-w * 0.78, w * 0.78]) f.pipe('metal', [[x, y - 0.12, z - 0.04], [x, y + 0.06, z + 0.09], [x * 0.96, y + 0.3, z + 0.07], [x * 0.9, y + 0.44, z - 0.05]], 0.034, GUN, 12);
  for (const [dy, dz, k] of [[0.06, 0.09, 1.12], [0.25, 0.085, 1.02]]) f.bar('metal', [-w * k, y + dy, z + dz], [w * k, y + dy, z + dz], 0.028, GUN);
  f.box('metal', w * 1.56, 0.15, 0.03, GUN, [0, y - 0.07, z + 0.045], [0.3, 0, 0]);
  for (const x of [-w * 0.42, w * 0.42]) f.rod('metal', 0.075, 0.08, DARK, [x, y + 0.155, z + 0.09], { seg: 18 }).rod('glow', 0.062, 0.012, 0xffd98a, [x, y + 0.155, z + 0.134], { seg: 18 });
}
function sidePlates(f, { x, y, z, l, h }, heavy) {
  for (const side of [-1, 1]) {
    f.within({ at: [side * x, y, z], scale: [side, 1, 1] }, () => {
      f.box('matte', 0.035, h, l, OLIVE, [0.018, 0, 0]);
      for (const dy of [-h / 2 + 0.03, h / 2 - 0.03]) f.box('metal', 0.02, 0.04, l * 0.98, GUN, [0.042, dy, 0]);
      for (const dz of [-0.46, 0, 0.46]) f.box('metal', 0.02, h * 0.98, 0.04, GUN, [0.043, 0, dz * l]);
      for (let i = 0; i < 7; i += 1) for (const dy of [-h / 2 + 0.03, h / 2 - 0.03]) f.rod('metal', 0.013, 0.016, STEEL, [0.056, dy, (i / 6 - 0.5) * l * 0.92], { turn: [0, PI / 2, 0], seg: 6 });
      if (!heavy) return;
      f.within({ at: [0.052, -h * 0.02, 0], turn: [0, PI / 2, 0] }, () => { stripes(f, l * 0.34, h * 0.3, 6, [-l * 0.23, 0, 0]); stripes(f, l * 0.34, h * 0.3, 6, [l * 0.23, 0, 0]); });
      for (let i = 0; i < 5; i += 1) f.put('metal', new THREE.ConeGeometry(0.034, 0.17, 8).rotateZ(-PI / 2), STEEL, [0.13, h / 2 - 0.03, (i / 4 - 0.5) * l * 0.84]);
    });
  }
}
const armorShape = [
  () => {},
  (f, m) => bullBar(f, m.bar),
  (f, m) => { bullBar(f, m.bar); sidePlates(f, m.side, false); },
  // Plough of two plates that meet in a point
  (f, m) => {
    const { y, z, w } = m.bar;
    bullBar(f, m.bar);
    sidePlates(f, m.side, true);
    for (const side of [-1, 1]) {
      f.within({ at: [side * w * 0.62, y - 0.06, z + 0.15], turn: [-0.12, side * 0.38, 0] }, () => {
        f.box('metal', w * 1.42, 0.36, 0.045, GUN, [0, 0, 0]).box('metal', w * 1.44, 0.05, 0.075, STEEL, [0, -0.18, 0.012]);
        for (let i = 0; i < 6; i += 1) f.box('matte', w * 0.13, 0.27, 0.012, i % 2 ? DARK : AMBER, [(-0.52 + i * 0.208) * w * 1.2, 0.012, 0.025], [0, 0, side * -0.5]);
      });
    }
    f.box('metal', 0.07, 0.42, 0.07, STEEL, [0, y - 0.07, z + 0.36], [-0.12, PI / 4, 0]);
  },
];
const extraShape = {
  spikes: (f, m) => {
    const { y, z, w } = m.bar;
    f.bar('metal', [-w * 1.25, y - 0.02, z + 0.12], [w * 1.25, y - 0.02, z + 0.12], 0.042, RED);
    for (let i = 0; i < 9; i += 1) f.rod('metal', 0.05, 0.34, STEEL, [(i / 8 - 0.5) * w * 2.4, y - 0.02, z + 0.31], { r2: 0.003, seg: 8 });
  },
  mines: (f, m) => {
    const { x, y, z } = m.rear;
    for (const side of [-1, 1]) {
      f.box('metal', 0.3, 0.62, 0.035, GUN, [side * x, y, z - 0.01]);
      for (const dy of [-0.155, 0.155]) {
        f.rod('matte', 0.14, 0.09, OLIVE, [side * x, y + dy, z - 0.07], { seg: 6 }).rod('metal', 0.06, 0.05, STEEL, [side * x, y + dy, z - 0.13], { seg: 12 }).rod('glow', 0.03, 0.02, 0xff2a1a, [side * x, y + dy, z - 0.162], { seg: 10 });
        for (let i = 0; i < 3; i += 1) f.box('metal', 0.03, 0.05, 0.05, AMBER, [side * x + Math.cos(i * 2.09 + 0.5) * 0.1, y + dy + Math.sin(i * 2.09 + 0.5) * 0.1, z - 0.11]);
      }
    }
  },
  rocket: (f, m) => {
    const { x, y, z } = m.fuel;
    for (const side of [-1, 1]) {
      f.put('matte', new THREE.CapsuleGeometry(0.085, 0.46, 5, 14).rotateX(PI / 2), 0xf4511c, [side * x, y, z]);
      f.rod('matte', 0.088, 0.09, BONE, [side * x, y, z + 0.04], { seg: 16 }).rod('metal', 0.034, 0.09, STEEL, [side * x, y, z - 0.35], { seg: 10 });
      for (const dz of [-0.17, 0.2]) f.rod('metal', 0.094, 0.025, DARK, [side * x, y, z + dz], { seg: 16 });
      f.pipe('metal', [[side * x, y, z - 0.38], [side * (x - 0.03), y - 0.02, z - 0.48], [side * (x - 0.16), y - 0.02, z - 0.56]], 0.014, STEEL, 8, 6);
    }
  },
};

/* ---------- parts for one car and level, built once ---------- */

const cache = {};
// { fixed, moving: [{ parts, at }], load, muzzles, pivot }: shapes in the car's space
function craft(key, slot, level) {
  return (cache[`${key} ${slot} ${level}`] ??= (() => {
    const m = MOUNT[key];
    const f = new Forge();
    const out = { fixed: [], moving: [], load: [], muzzles: [], pivot: [0, 1, 0] };
    if (slot === 'gun') {
      const { x, y, z, s } = m.guns;
      const [my, mz] = MUZZLE[level];
      for (const side of [-1, 1]) {
        const spin = new Forge();
        f.within({ at: [side * x, y, z], scale: [side * s, s, s] }, () => gunShape[level](f, spin));
        out.muzzles.push([side * x, y + my * s, z + mz * s]);
        if (SPIN_AT[level]) out.moving.push({ parts: spin.build(), at: [side * x, y + SPIN_AT[level][0] * s, z + SPIN_AT[level][1] * s], s });
      }
      out.pivot = [0, y, z];
    } else if (slot === 'launcher') {
      const { roof, z, s, riser = 0 } = m.launcher;
      const load = new Forge();
      const seat = { at: [0, riser, z], scale: s };
      if (riser) f.box('metal', 0.5 * s, riser, 0.36 * s, GUN, [0, riser / 2, z]);
      both(f, load, seat, () => launcherShape[level](f, load));
      out.load = load.build();
      out.pivot = [0, roof[0], z];
    } else if (slot === 'engine') {
      f.within({ at: m.engine.at, turn: [m.engine.tilt, 0, 0], scale: m.engine.s }, () => engineShape[level](f));
      out.pivot = m.engine.at;
    } else if (slot === 'tire') {
      tyreShape[level](f, m.tyre);
      out.pivot = [0, 0, 0];
    } else if (slot === 'armor') {
      armorShape[level](f, m);
      out.pivot = [0, m.bar.y, m.bar.z];
    } else if (level) {
      extraShape[slot](f, m);
      out.pivot = slot === 'mines' ? [0, m.rear.y, m.rear.z] : slot === 'rocket' ? [0, m.fuel.y, m.fuel.z] : [0, m.bar.y, m.bar.z];
    }
    out.fixed = f.build();
    return out;
  })());
}

const SURFACE = {
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.78 }),
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};
const BODY_SLOTS = ['gun', 'launcher', 'engine', 'armor', 'spikes', 'mines', 'rocket'];
export const NO_GEAR = { gun: 0, launcher: 0, engine: 0, tire: 0, armor: 0, spikes: 0, mines: 0, rocket: 0 };
export const mountOf = (key) => MOUNT[key];

const back = (t) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2; // overshoots a little, then settles

// What a garage car wears. body carries the weapons, hubs turn with the wheels.
export class Gear {
  // hubs: [{ node, side }]; dress: turns a material into the car's own worn version
  constructor(key, body, hubs, dress) {
    this.key = key;
    this.body = body;
    this.hubs = hubs.map(({ node, side }) => ({ node, side, level: null, group: null }));
    this.dress = dress;
    this.levels = {};
    this.slots = {};
    this.pops = [];
    this.barrels = [];
    this.launcher = null;
    this.lost = 0;
  }

  meshes(parts, group, worn = true) {
    for (const { bin, geo } of parts) {
      const mesh = new THREE.Mesh(geo, worn && bin !== 'glow' ? this.dress(SURFACE[bin]) : SURFACE[bin]);
      mesh.castShadow = bin !== 'glow';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  // Fits the parts for these levels. pop: they grow into place. wheel: only this wheel gets its tyre.
  // Returns the places that changed, in the car's space.
  fit(levels, { pop = false, wheel = null, only = null } = {}) {
    const changed = [];
    for (const slot of BODY_SLOTS) {
      const level = Number(levels[slot] ?? 0);
      if (this.levels[slot] === level || (only && only !== slot)) continue;
      this.levels[slot] = level;
      this.slots[slot]?.removeFromParent();
      const { fixed, moving, load, pivot } = craft(this.key, slot, level);
      const group = this.meshes(fixed, new THREE.Group());
      this.meshes(load, group);
      group.userData = { gear: true, pivot, seat: 0 };
      if (slot === 'gun') {
        this.barrels = moving.map(({ parts, at, s }) => {
          const spin = this.meshes(parts, new THREE.Group());
          spin.position.set(...at);
          spin.scale.setScalar(s);
          group.add(spin);
          return spin;
        });
      }
      this.slots[slot] = group;
      if (slot === 'launcher') this.settle();
      this.body.add(group);
      if (pop) this.pops.push({ group, t: 0 });
      changed.push(pivot);
    }
    if (!only || only === 'tire') {
      this.hubs.forEach((hub, i) => {
        if (hub.level === levels.tire || (wheel !== null && wheel !== i)) return;
        hub.level = levels.tire;
        hub.group?.removeFromParent();
        hub.group = this.meshes(craft(this.key, 'tire', hub.level).fixed, new THREE.Group(), false);
        hub.group.userData = { gear: true, pivot: [0, 0, 0], seat: 0 };
        // The outside faces away from the car on both sides
        if (hub.side < 0) hub.group.rotation.y = PI;
        hub.node.add(hub.group);
        if (pop) this.pops.push({ group: hub.group, t: 0 });
      });
      if (this.hubs.every((h) => h.level === levels.tire)) this.levels.tire = levels.tire;
    }
    return changed;
  }

  // The launcher sinks when the roof under it is gone
  settle(lost = this.lost) {
    this.lost = lost;
    const group = this.slots.launcher;
    if (!group) return;
    group.userData.seat = MOUNT[this.key].launcher.roof[lost];
    group.position.y = group.userData.seat;
  }

  // Extra height from the blocks of the tyres
  get rise() {
    return RISE[Math.min(...this.hubs.map((h) => h.level ?? 0))];
  }

  update(dt) {
    this.pops = this.pops.filter((p) => {
      p.t = Math.min(1, p.t + dt * 3.4);
      const k = Math.max(0.01, back(p.t));
      const { pivot: [x, y, z], seat } = p.group.userData;
      const py = y - seat;
      p.group.scale.setScalar(k);
      p.group.position.set(x * (1 - k), seat + py * (1 - k), z * (1 - k));
      return p.t < 1;
    });
  }
}

const sets = {};
// The same parts for a race car, merged by surface:
// { body: [{ bin, geo }], launcher, load, barrels: [{ geo, at, s }], muzzles, tyre, roof }
export function raceGear(key, levels) {
  const all = { ...NO_GEAR, ...levels };
  const id = `${key} ${Object.keys(NO_GEAR).map((k) => Number(all[k])).join('')}`;
  return (sets[id] ??= (() => {
    const bins = {};
    for (const slot of BODY_SLOTS) {
      if (slot === 'launcher') continue;
      for (const { bin, geo } of craft(key, slot, Number(all[slot])).fixed) (bins[bin] ??= []).push(geo);
    }
    const one = (parts) => (parts.length ? mergeGeometries(parts.map((p) => p.geo)) : null);
    const guns = craft(key, 'gun', all.gun);
    const rack = craft(key, 'launcher', all.launcher);
    return {
      body: Object.entries(bins).map(([bin, list]) => ({ bin, geo: mergeGeometries(list) })),
      launcher: one(rack.fixed), load: one(rack.load),
      barrels: guns.moving.map(({ parts, at, s }) => ({ geo: one(parts), at, s })),
      muzzles: guns.muzzles, tyre: one(craft(key, 'tire', all.tire).fixed), roof: MOUNT[key].launcher.roof, hood: MOUNT[key].engine.at,
    };
  })());
}
export const surface = (bin) => SURFACE[bin];

// A part on its own, for the walls and stands of the workshop. frames: places to put copies of it.
export function showpiece(slot, level, frames) {
  const f = new Forge();
  // Barrels and rockets draw into the same set, each from its own frame
  const second = (at = [0, 0, 0]) => {
    const g = new Forge();
    g.bins = f.bins;
    g.frame.copy(f.frame).multiply(new THREE.Matrix4().makeTranslation(...at));
    return g;
  };
  for (const frame of frames) {
    f.within(frame, () => {
      if (slot === 'gun') gunShape[level](f, second(SPIN_AT[level] && [0, ...SPIN_AT[level]]));
      else if (slot === 'launcher') launcherShape[level](f, second());
      else if (slot === 'engine') engineShape[level](f);
      else {
        const t = CRAWLER.tyre;
        f.put('matte', new THREE.TorusGeometry(t.r * 0.79, t.r * 0.21, 12, 28).scale(1, 1, 1.75).rotateY(PI / 2), RUBBER);
        f.rod('metal', t.r * 0.6, t.out * 1.5, GUN, [0, 0, 0], { turn: [0, PI / 2, 0], seg: 24, open: true }).rod('metal', t.r * 0.58, 0.04, DARK, [t.out * 0.45, 0, 0], { turn: [0, PI / 2, 0], seg: 24 });
        tyreShape[level](f, t);
      }
    });
  }
  return f.build();
}
