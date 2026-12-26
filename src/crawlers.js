// MN Model 4WD crawlers (MN128, MN212, MN300).
// Floor y = 0, front = +Z, the car's left = +X. Wheelbase is 3.0 units.
import * as THREE from 'three';
import {
  add, bar, circlePoints, cyl, hoodGeometry, hoodHeight, mappedBox, mirrored, plateGeometry,
  rbox, rectPoints, ribbon, roundPoly, sideGeometry, tube,
} from './shapes.js';
import { AXLE_Z, buildCrawlerChassis, buildCrawlerWheel } from './crawlerChassis.js';

export const CRAWLER_VARIANTS = {
  mn128: { name: 'MN128', paint: 0x74797f, metalness: 0.6, rim: 'split', seat: 0x1c1f22, cowlZ: 0.86, topZ: 0.5 },
  mn212: { name: 'MN212', paint: 0x32363b, metalness: 0.4, rim: 'dish', seat: 0x6d7278, cowlZ: 0.86, topZ: 0.46 },
  mn300: { name: 'MN300', paint: 0xf04c00, metalness: 0, rim: 'dish', seat: 0x4a4f55, cowlZ: 0.92, topZ: 0.36 },
};

const HALF_W = 0.8;
const SILL_Y = 0.84;
const BELT_Y = 1.58;
const ROOF_Y = 2.17;
const TAIL_Z = -2.1;
const NOSE_Z = 1.95;
const DOOR_Z = 0.7; // front door shut line, where the front wing panel begins
const TUMBLEHOME = 0.14;
const NOSE_TAPER = 0.045;

// Half width of the body skin at a given height and length
function widthAt(y, z) {
  return HALF_W - Math.max(0, y - BELT_Y) * TUMBLEHOME - Math.max(0, z - DOOR_Z) * NOSE_TAPER;
}
// The MN128 engine bay narrows continuously from the doors to the grille
const jeepWidthAt = (y, z) => widthAt(y, 0) - Math.max(0, z - DOOR_Z) * 0.198;
const TOP_W = widthAt(ROOF_Y, 0);

// Wheel arch openings, listed front to rear
const FRONT_ARCH = [
  [AXLE_Z + 0.53, 0.98], [AXLE_Z + 0.36, 1.27, 0.14], [AXLE_Z - 0.37, 1.27, 0.16], [AXLE_Z - 0.68, SILL_Y],
];
// The MN128 wing ends in a short, high tip
const JEEP_WING = [[AXLE_Z + 0.5, 1.17], ...FRONT_ARCH.slice(1)];
const REAR_ARCH = [
  [-AXLE_Z + 0.68, SILL_Y], [-AXLE_Z + 0.37, 1.27, 0.16], [-AXLE_Z - 0.35, 1.27, 0.14], [-AXLE_Z - 0.55, 0.99],
];

function createPalette(materials, cfg) {
  const std = (color, roughness, metalness, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const rim = std(0x0d0e10, 0.34, 0.6);
  const rimDouble = rim.clone();
  rimDouble.side = THREE.DoubleSide;
  return {
    ...materials,
    rim,
    rimDouble,
    paint: new THREE.MeshPhysicalMaterial({
      color: cfg.paint, metalness: cfg.metalness, roughness: 0.4, clearcoat: 0.45, clearcoatRoughness: 0.22,
      envMapIntensity: 0.75,
    }),
    tire: std(0x0b0b0c, 0.84, 0),
    trim: std(0x0c0d0f, 0.5, 0.1),
    gloss: std(0x060708, 0.2, 0.3),
    seam: std(0x08090a, 0.9, 0),
    silver: std(0xc9ccd0, 0.28, 0.85),
    lens: std(0xdfe5ea, 0.12, 0.7),
    seat: std(cfg.seat, 0.75, 0),
    seatDark: std(0x101214, 0.8, 0),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0xb9c8d2, roughness: 0.04, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false,
    }),
    lamp: std(0xf8faff, 0.2, 0, { emissive: 0xfff4e0, emissiveIntensity: 1.6 }),
    amber: std(0xff8a00, 0.35, 0, { emissive: 0xff7a00, emissiveIntensity: 0.25 }),
    spring: std(0xc80a10, 0.35, 0.2),
    red: std(0xc90508, 0.42, 0),
  };
}

const side = (g, material, points, d0, d1, options) =>
  add(g, sideGeometry(points, d0, d1, options?.width || widthAt, options), material);

// Thin dark shut line following a path on the body skin
function seam(g, m, points, radius = 0.05, closed = false) {
  const path = roundPoly(points, radius, closed);
  if (closed) path.push(path[0].clone());
  // Extra samples keep the line on the skin where the body kinks at the belt line
  const dense = [];
  path.forEach((p, i) => {
    if (i === 0) return dense.push(p);
    const prev = path[i - 1];
    const n = Math.max(1, Math.ceil(prev.distanceTo(p) / 0.05));
    for (let k = 1; k <= n; k += 1) dense.push(prev.clone().lerp(p, k / n));
    return null;
  });
  side(g, m.seam, ribbon(dense, -0.0045, 0.0045), -0.004, 0.0025, { bevel: 0 });
}

// Fender flare: a band around the arch that stands proud of the body
function flare(g, material, arch, { band = 0.07, out = 0.2, from = -0.03, slope = 0.1, bevel = 0.014 }) {
  side(g, material, ribbon(roundPoly(arch, 0.12, false), -0.004, band), from, out, { bevel, slope });
}

function buildLowerBody(body, m, cfg, key) {
  const jeep = key === 'mn128';
  const rear = roundPoly(REAR_ARCH, 0.1, false);
  const front = roundPoly(FRONT_ARCH, 0.1, false).reverse();

  mirrored(body, (g) => {
    side(g, m.paint, [
      new THREE.Vector2(DOOR_Z, BELT_Y), new THREE.Vector2(DOOR_Z, SILL_Y), ...rear,
      new THREE.Vector2(TAIL_Z, 1.0), new THREE.Vector2(TAIL_Z, BELT_Y),
    ], -0.07, 0, { bevel: 0.006 });

    if (jeep) {
      // The cowl side stops at the separate front wing
      const back = front.filter((p) => p.x < 1.14);
      side(g, m.paint, [
        new THREE.Vector2(DOOR_Z, BELT_Y), new THREE.Vector2(DOOR_Z, SILL_Y), ...back,
        new THREE.Vector2(1.14, 1.27), new THREE.Vector2(1.14, 1.5), new THREE.Vector2(0.98, BELT_Y - 0.045),
      ], -0.07, 0, { bevel: 0.006, width: jeepWidthAt });
    } else {
      side(g, m.paint, [
        new THREE.Vector2(DOOR_Z, BELT_Y), new THREE.Vector2(DOOR_Z, SILL_Y), ...front,
        new THREE.Vector2(NOSE_Z, 1.0), new THREE.Vector2(NOSE_Z, cfg.hood.y1 - 0.075),
        new THREE.Vector2(cfg.cowlZ, cfg.hood.y0 - 0.065),
      ], -0.07, 0, { bevel: 0.006 });
    }

    // Wheel wells and rocker
    rbox(g, m.seam, 0.3, 0.02, 1.2, 0.6, 1.3, -AXLE_Z);
    rbox(g, m.seam, 0.02, 0.5, 1.3, 0.44, 1.1, -AXLE_Z);
    rbox(g, m.seam, 0.26, 0.02, 1.0, 0.6, 1.3, AXLE_Z - 0.06);
    rbox(g, m.seam, 0.02, 0.36, 1.05, 0.4, 1.14, AXLE_Z - 0.1);
    side(g, m.trim, rectPoints(0, 0.825, 1.62, 0.07), -0.1, 0.012, { bevel: 0.01 });
  });

  // Floor, firewall and tail
  rbox(body, m.seatDark, 1.48, 0.04, 2.9, 0, 1.3, -0.65);
  rbox(body, m.seatDark, 1.3, 0.42, 0.04, 0, 1.38, 0.88);
  rbox(body, m.seam, 1.4, 0.05, 1.6, 0, 0.86, 0);
  const tail = add(body, plateGeometry(roundPoly([
    [-0.785, 1.0], [0.785, 1.0], [0.795, BELT_Y], [-0.795, BELT_Y],
  ], 0.05), 0.06, { bevel: 0.015 }), m.paint, 0, 0, TAIL_Z - 0.02);
  tail.rotation.y = Math.PI;
  mirrored(body, (g) => {
    rbox(g, m.trim, 0.15, 0.27, 0.05, 0.69, 1.38, TAIL_Z - 0.045);
    rbox(g, m.red, 0.11, 0.22, 0.04, 0.69, 1.38, TAIL_Z - 0.065);
  });
}

function buildGreenhouse(body, m, cfg, key) {
  const { cowlZ, topZ } = cfg;
  const y0 = BELT_Y + 0.055;
  const y1 = ROOF_Y - 0.075;
  const aPillar = (y) => THREE.MathUtils.lerp(cowlZ, topZ, (y - BELT_Y) / (ROOF_Y - BELT_Y));
  const frontWindow = roundPoly([
    [-0.13, y0], [aPillar(y0) - 0.17, y0, 0.03], [aPillar(y1) - 0.11, y1, 0.05], [-0.13, y1],
  ], 0.045);
  const rearWindow = roundPoly([[-0.92, y0], [-0.29, y0], [-0.29, y1], [-0.92, y1]], 0.05);
  const quarterWindow = roundPoly([[-1.96, y0], [-1.12, y0], [-1.12, y1], [-1.93, y1]], 0.06);
  const quarter = key === 'mn128' ? m.trim : m.paint;
  const v = (z, y) => new THREE.Vector2(z, y);

  mirrored(body, (g) => {
    side(g, m.paint, [
      v(-1.02, BELT_Y), v(cowlZ, BELT_Y), v(topZ, ROOF_Y), v(-1.02, ROOF_Y),
    ], -0.05, 0, { holes: [frontWindow, rearWindow], bevel: 0.007 });
    const solid = key === 'mn300';
    side(g, quarter, [v(TAIL_Z, BELT_Y), v(-1.02, BELT_Y), v(-1.02, ROOF_Y), v(TAIL_Z + 0.05, ROOF_Y)],
      -0.05, 0, { holes: solid ? [] : [quarterWindow], bevel: 0.007 });
    if (!solid) side(g, m.glass, quarterWindow, -0.03, -0.028, { bevel: 0 });
    if (key !== 'mn128') side(g, m.glass, rearWindow, -0.03, -0.028, { bevel: 0 });
    // Black window seals
    for (const w of [frontWindow, rearWindow, ...(solid ? [] : [quarterWindow])]) {
      side(g, m.seam, ribbon([...w, w[0], w[1]], -0.011, 0.002), -0.03, 0.003, { bevel: 0 });
    }
  });

  // Windshield frame, leaning back between cowl and roof
  const rise = ROOF_Y - BELT_Y;
  const run = cowlZ - topZ;
  const h = Math.hypot(rise, run);
  const lean = new THREE.Group();
  lean.position.set(0, BELT_Y, cowlZ + 0.012);
  lean.rotation.x = -Math.atan2(run, rise);
  const bottomW = widthAt(BELT_Y, cowlZ);
  const opening = roundPoly([
    [-bottomW + 0.09, 0.07], [bottomW - 0.09, 0.07], [TOP_W - 0.07, h - 0.075], [-TOP_W + 0.07, h - 0.075],
  ], 0.05);
  add(lean, plateGeometry([
    v(-bottomW, 0), v(bottomW, 0), v(TOP_W, h), v(-TOP_W, h),
  ], 0.05, { holes: [opening], bevel: 0.012 }), m.paint);
  add(lean, plateGeometry(ribbon([...opening, opening[0], opening[1]], -0.022, 0.004), 0.03, { bevel: 0 }), m.seam, 0, 0, 0.003);
  add(lean, new THREE.ShapeGeometry(new THREE.Shape(opening)), m.glass, 0, 0, -0.02);
  for (const x of [0.36, -0.18]) {
    tube(lean, m.trim, [[x, 0.02, 0.03], [x - 0.1, 0.075, 0.035]], 0.011);
    tube(lean, m.trim, [[x + 0.16, 0.05, 0.026], [x - 0.34, 0.12, 0.026]], 0.009);
  }
  rbox(lean, m.trim, 0.16, 0.05, 0.03, 0, h - 0.13, -0.07);
  body.add(lean);

  // Rear window
  const rearFrame = add(body, plateGeometry([
    v(-0.8, BELT_Y), v(0.8, BELT_Y), v(TOP_W, ROOF_Y), v(-TOP_W, ROOF_Y),
  ], 0.05, { holes: [roundPoly([[-0.66, y0], [0.66, y0], [0.6, y1], [-0.6, y1]], 0.06)] }), quarter, 0, 0, TAIL_Z);
  rearFrame.rotation.y = Math.PI;
  add(body, new THREE.PlaneGeometry(1.32, 0.48), m.glass, 0, 1.87, TAIL_Z + 0.03);

  // Roof skin, softly crowned toward every edge
  const len = topZ - TAIL_Z + 0.03;
  const roof = add(body, plateGeometry(roundPoly(rectPoints(0, 0, TOP_W * 2 + 0.03, len), 0.09), 0.075, { bevel: 0.03 }),
    key === 'mn300' ? m.paint : key === 'mn128' ? m.trim : m.gloss, 0, ROOF_Y + 0.05, (topZ + TAIL_Z) / 2);
  roof.rotation.x = -Math.PI / 2;
}

function buildInterior(body, m) {
  rbox(body, m.seatDark, 1.42, 0.2, 0.26, 0, 1.52, 0.68, 0.06);
  const cushion = (x, z, dark) => {
    const face = dark ? m.seatDark : m.seat;
    rbox(body, m.seatDark, 0.44, 0.13, 0.46, x, 1.42, z, 0.05);
    const back = new THREE.Group();
    back.position.set(x, 1.45, z - 0.2);
    back.rotation.x = -0.18;
    rbox(back, m.seatDark, 0.44, 0.48, 0.11, 0, 0.25, 0, 0.05);
    rbox(back, face, 0.25, 0.42, 0.06, 0, 0.26, 0.045, 0.028);
    rbox(back, face, 0.24, 0.15, 0.09, 0, 0.57, 0, 0.04);
    body.add(back);
  };
  for (const x of [0.36, -0.36]) {
    cushion(x, 0.14, false);
    cushion(x, -0.72, false);
  }
  const wheel = add(body, new THREE.TorusGeometry(0.13, 0.017, 12, 36), m.gloss, 0.36, 1.68, 0.46);
  wheel.rotation.x = -0.45;
  rbox(body, m.gloss, 0.23, 0.035, 0.02, 0.36, 1.68, 0.46).rotation.x = -0.45;
}

function buildSideDetails(body, m, key) {
  mirrored(body, (g) => {
    seam(g, m, [[DOOR_Z, BELT_Y], [DOOR_Z, 0.9], [-0.21, 0.9], [-0.21, ROOF_Y - 0.03]], 0.06);
    seam(g, m, [[-0.21, 0.9], [-0.8, 0.9], [-1.02, 1.3], [-1.02, ROOF_Y - 0.03]], 0.09);
    for (const z of [-0.08, -0.88]) {
      side(g, m.seam, roundPoly(rectPoints(z, 1.45, 0.12, 0.07), 0.034), -0.004, 0.003, { bevel: 0 });
      rbox(g, m.gloss, 0.028, 0.034, 0.19, HALF_W + 0.026, 1.455, z, 0.014);
    }
    // Door mirror
    rbox(g, m.trim, 0.14, 0.05, 0.09, HALF_W + 0.05, 1.6, 0.6, 0.02);
    rbox(g, m.trim, 0.05, 0.12, 0.07, HALF_W + 0.09, 1.64, 0.6, 0.02);
    rbox(g, m.gloss, 0.2, 0.17, 0.12, HALF_W + 0.15, 1.77, 0.6, 0.032);
    // Side step
    if (key === 'mn128') {
      side(g, m.trim, rectPoints(0, 0.88, 1.5, 0.1), -0.01, 0.01, { bevel: 0.004 });
      rbox(g, m.trim, 0.12, 0.035, 1.6, HALF_W + 0.03, 0.8, 0, 0.012);
    } else {
      rbox(g, m.trim, 0.15, 0.045, 1.62, HALF_W + 0.06, 0.775, 0, 0.02);
      for (const z of [0.5, -0.1, -0.6]) rbox(g, m.trim, 0.3, 0.035, 0.09, HALF_W - 0.1, 0.755, z, 0.01);
    }
  });
}

function buildHood(body, m, o) {
  add(body, hoodGeometry(o), o.material || m.paint);
  // Height of the hood skin at (x, z), used to seat trim on it
  return (x, z) => {
    const t = (z - o.z0) / (o.z1 - o.z0);
    return hoodHeight(o, x / THREE.MathUtils.lerp(o.w0, o.w1, t), t);
  };
}

// Strip draped over the hood skin
function hoodRib(body, material, heightAt, x0, x1, z0, z1, w, h) {
  const n = 14;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const z = THREE.MathUtils.lerp(z0, z1, t);
    const x = THREE.MathUtils.lerp(x0, x1, t);
    const lift = h * Math.min(1, Math.sin(t * Math.PI) * 5);
    const y = heightAt(x, z);
    pos.push(x - w / 2 - h, y - 0.004, z, x - w / 2, y + lift, z, x + w / 2, y + lift, z, x + w / 2 + h, y - 0.004, z);
    if (i < n) {
      for (let k = 0; k < 3; k += 1) {
        const a = i * 4 + k;
        idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  add(body, geo, material);
}

function roundLamp(g, m, x, y, z, r, material = m.lens) {
  cyl(g, m.gloss, r * 1.12, r * 1.12, 0.07, 'z', x, y, z - 0.02);
  add(g, new THREE.TorusGeometry(r * 1.04, r * 0.1, 12, 40), m.trim, x, y, z + 0.015);
  const dome = add(g, new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), material, x, y, z + 0.012);
  dome.rotation.x = Math.PI / 2;
  dome.scale.y = 0.28;
  cyl(g, m.lamp, r * 0.5, r * 0.5, 0.012, 'z', x, y, z + 0.012 + r * 0.25, 28);
}

function addSpareWheel(body, m, style) {
  const spare = buildCrawlerWheel(m, style);
  spare.scale.setScalar(0.88);
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0, 1.47, TAIL_Z - 0.25);
  body.add(spare);
}

function canvasTexture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d'));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

function decal(parent, texture, w, h) {
  const mat = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.45, depthWrite: false });
  return add(parent, new THREE.PlaneGeometry(w, h), mat);
}

function buildMn128(body, m) {
  // Narrow engine bay that tapers to the grille, with open wings either side
  const hood = { z0: 0.84, z1: 1.94, y0: 1.575, y1: 1.485, w0: 0.768, w1: 0.565, drop: 0.055, crown: 0.022, nose: 0.05 };
  const top = buildHood(body, m, hood);
  mappedBox(body, m.paint, (x, y, z) => [
    x * (z > 0 ? 0.555 : 0.785), y > 0 ? (z > 0 ? 1.44 : 1.535) : 1.2, z > 0 ? 1.91 : 0.75,
  ]);
  mirrored(body, (g) => {
    // Flat-topped front wing, reaching in to the engine bay
    flare(g, m.trim, JEEP_WING, { band: 0.06, out: 0.25, from: -0.26, slope: 0.06 });
    flare(g, m.trim, REAR_ARCH, { band: 0.075, out: 0.25, slope: 0.08 });
    // Wing-tip running light and indicator
    const tip = new THREE.Group();
    tip.position.set(0.86, 1.215, AXLE_Z + 0.51);
    tip.rotation.x = -0.35;
    rbox(tip, m.lens, 0.17, 0.065, 0.025, -0.04, 0, 0.03, 0.01);
    rbox(tip, m.amber, 0.09, 0.068, 0.05, 0.1, 0, 0.02, 0.014);
    g.add(tip);
    // Side vent, exposed hinges, hood latch
    side(g, m.trim, roundPoly([[0.8, 1.42], [1.03, 1.42], [1.08, 1.33], [0.95, 1.33]], 0.015), -0.01, 0.012, { bevel: 0.004, width: jeepWidthAt });
    for (const z of [0.665, -0.245]) {
      for (const y of [1.36, 1.08]) {
        rbox(g, m.silver, 0.022, 0.06, 0.12, HALF_W + 0.01, y, z, 0.008);
        cyl(g, m.silver, 0.014, 0.014, 0.075, 'y', HALF_W + 0.024, y, z + 0.035, 12);
      }
    }
    rbox(g, m.trim, 0.03, 0.1, 0.07, 0.575, 1.43, 1.8, 0.012);
    rbox(g, m.trim, 0.05, 0.022, 0.09, 0.545, 1.49, 1.8, 0.01);
  });
  cyl(body, m.trim, 0.075, 0.08, 0.022, 'x', HALF_W + 0.008, 1.47, -1.86);
  for (const x of [-0.2, 0.2]) hoodRib(body, m.paint, top, x * 1.5, x, 0.98, 1.72, 0.09, 0.012);

  // Seven-slot grille
  const slots = Array.from({ length: 7 }, (_, i) =>
    roundPoly(rectPoints((i - 3) * 0.088, 1.27, 0.052, i === 0 || i === 6 ? 0.25 : 0.3), 0.024));
  const eyes = [0.425, -0.425].map((x) => circlePoints(x, 1.31, 0.098, 40));
  add(body, plateGeometry(roundPoly([
    [-0.5, 1.02, 0.08], [0.5, 1.02, 0.08], [0.575, 1.18, 0.08], [0.57, 1.47, 0.09], [-0.57, 1.47, 0.09], [-0.575, 1.18, 0.08],
  ]), 0.07, { holes: [...slots, ...eyes], bevel: 0.012 }), m.paint, 0, 0, 2.0);
  rbox(body, m.seam, 1.08, 0.4, 0.04, 0, 1.25, 1.967);
  for (const x of [0.425, -0.425]) {
    roundLamp(body, m, x, 1.31, 1.985, 0.082);
    cyl(body, m.trim, 0.028, 0.028, 0.02, 'z', x * 1.04, 1.12, 2.0);
  }

  // Stubby bumper, lower mesh and stinger bar
  add(body, plateGeometry(roundPoly([
    [-0.36, 0.76], [0.36, 0.76], [0.6, 0.9], [0.62, 0.99], [-0.62, 0.99], [-0.6, 0.9],
  ], 0.02), 0.24, { bevel: 0.02 }), m.trim, 0, 0, 2.28);
  add(body, plateGeometry(roundPoly([[-0.25, 0.64], [0.25, 0.64], [0.35, 0.77], [-0.35, 0.77]], 0.015), 0.05), m.trim, 0, 0, 2.2);
  for (let i = -3; i <= 3; i += 1) {
    for (const y of [0.675, 0.73]) rbox(body, m.seam, 0.05, 0.036, 0.012, i * 0.072, y, 2.2, 0.004);
  }
  for (const x of [0.25, -0.25]) {
    cyl(body, m.gloss, 0.07, 0.07, 0.08, 'z', x, 0.885, 2.3);
    add(body, new THREE.TorusGeometry(0.064, 0.012, 12, 36), m.gloss, x, 0.885, 2.342);
    cyl(body, m.lens, 0.05, 0.05, 0.02, 'z', x, 0.885, 2.335);
  }
  mirrored(body, (g) => bar(g, m.silver, [0.42, 0.79, 2.285], [0.57, 0.94, 2.285], 0.012));
  tube(body, m.gloss, [[-0.47, 0.98, 2.18], [-0.31, 1.24, 2.27], [-0.13, 1.51, 2.36], [0, 1.56, 2.375], [0.13, 1.51, 2.36], [0.31, 1.24, 2.27], [0.47, 0.98, 2.18]], 0.032);

  // Roof basket with flat posts and four spotlights
  const y0 = ROOF_Y + 0.13;
  const y1 = ROOF_Y + 0.36;
  const z0 = 0.44;
  const z1 = -2.0;
  const w = 0.64;
  for (const y of [y0, y1]) {
    for (const x of [w, -w]) rbox(body, m.trim, 0.035, 0.035, z0 - z1, x, y, (z0 + z1) / 2, 0.01);
    rbox(body, m.trim, w * 2, 0.035, 0.035, 0, y, z1, 0.01);
  }
  rbox(body, m.trim, w * 2, 0.035, 0.035, 0, y0, z0, 0.01);
  for (let i = 0; i <= 7; i += 1) {
    const z = 0.12 + (i / 7) * (z1 - 0.12);
    for (const x of [w, -w]) rbox(body, m.trim, 0.018, y1 - y0, 0.055, x, (y0 + y1) / 2, z, 0.006);
  }
  for (let i = 0; i <= 12; i += 1) rbox(body, m.trim, w * 2, 0.018, 0.07, 0, y0, z0 + (i / 12) * (z1 - z0), 0.006);
  for (const x of [-0.4, 0, 0.4]) rbox(body, m.trim, 0.018, y1 - y0, 0.055, x, (y0 + y1) / 2, z1, 0.006);
  for (const z of [0.2, -0.8, -1.8]) {
    for (const x of [0.52, -0.52]) rbox(body, m.trim, 0.06, 0.1, 0.12, x, ROOF_Y + 0.08, z, 0.015);
  }
  for (const x of [-0.45, -0.15, 0.15, 0.45]) roundLamp(body, m, x, y0 + 0.13, z0 + 0.03, 0.1);

  rbox(body, m.trim, 1.5, 0.17, 0.2, 0, 0.93, TAIL_Z - 0.09, 0.03);
  addSpareWheel(body, m, 'split');
}

function buildMn212(body, m, cfg) {
  const top = buildHood(body, m, cfg.hood);
  // Raised black clamshell with long ribs
  hoodRib(body, m.gloss, top, 0, 0, 0.95, 1.93, 1.12, 0.035);
  for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) {
    hoodRib(body, m.trim, (a, z) => top(0, z) + 0.032, x * 1.08, x, 1.0, 1.86, 0.1, 0.016);
  }
  rbox(body, m.gloss, 1.2, 0.045, 0.07, 0, 1.475, 1.955, 0.02);
  rbox(body, m.silver, 0.13, 0.024, 0.02, 0, 1.478, 1.99, 0.01);

  // Flat face with round lamps and three mesh bars
  add(body, plateGeometry(roundPoly([
    [-0.735, 1.02], [0.735, 1.02], [0.74, 1.45], [-0.74, 1.45],
  ], 0.045), 0.08, { bevel: 0.016 }), m.gloss, 0, 0, 1.985);
  for (const y of [1.36, 1.245, 1.13]) {
    add(body, plateGeometry(roundPoly(rectPoints(0, y, 0.74, 0.092), 0.028), 0.03, { bevel: 0.008 }), m.trim, 0, 0, 2.005);
    for (let r = 0; r < 2; r += 1) {
      for (let i = -8; i <= 8; i += 1) {
        cyl(body, m.seam, 0.017, 0.017, 0.006, 'z', (i + (r ? 0.5 : 0)) * 0.04 - (r ? 0.02 : 0), y + (r ? 0.018 : -0.018), 2.005, 6);
      }
    }
  }
  mirrored(body, (g) => {
    roundLamp(g, m, 0.54, 1.25, 1.99, 0.098, m.lamp);
    // Wing-top indicator, side marker, vent
    cyl(g, m.gloss, 0.042, 0.042, 0.1, 'z', 0.68, 1.49, 1.84);
    cyl(g, m.lens, 0.034, 0.034, 0.012, 'z', 0.68, 1.49, 1.893);
    side(g, m.gloss, roundPoly(rectPoints(1.79, 1.375, 0.19, 0.05), 0.018), -0.01, 0.014, { bevel: 0.005 });
    side(g, m.amber, rectPoints(1.79, 1.375, 0.11, 0.009), 0.012, 0.0165, { bevel: 0 });
    side(g, m.gloss, roundPoly([[0.76, 1.42], [0.88, 1.42], [0.88, 1.28], [0.8, 1.21], [0.76, 1.26]], 0.03), -0.01, 0.022, { bevel: 0.008 });
    flare(g, m.trim, FRONT_ARCH, { band: 0.085, out: 0.17, slope: 0.22, bevel: 0.024 });
    flare(g, m.trim, REAR_ARCH, { band: 0.085, out: 0.17, slope: 0.22, bevel: 0.024 });
    seam(g, m, [[1.93, 1.4], [0.72, 1.49]], 0);

    // Bumper corner with recessed pocket
    mappedBox(g, m.trim, (x, y, z) => [x > 0 ? 0.92 : 0.42, y > 0 ? 1.0 : 0.79, z > 0 ? (x > 0 ? 2.14 : 2.24) : 1.98]);
    const pocket = new THREE.Group();
    pocket.position.set(0.7, 0.895, 2.186);
    pocket.rotation.y = 0.197;
    add(pocket, plateGeometry(roundPoly(rectPoints(0, 0, 0.32, 0.115), 0.03), 0.02), m.gloss, 0, 0, 0.012);
    rbox(pocket, m.trim, 0.17, 0.055, 0.02, 0.01, 0, 0.018, 0.01);
    rbox(pocket, m.lens, 0.07, 0.035, 0.012, 0.05, 0, 0.026, 0.006);
    g.add(pocket);
    rbox(g, m.gloss, 0.045, 0.1, 0.03, 0.34, 0.92, 2.25, 0.01);
  });
  rbox(body, m.trim, 0.88, 0.21, 0.26, 0, 0.895, 2.12, 0.016);
  add(body, plateGeometry(roundPoly([[-0.34, 0.7], [0.34, 0.7], [0.46, 0.8], [-0.46, 0.8]], 0.02), 0.2), m.trim, 0, 0, 2.18);
  tube(body, m.silver, [[-0.16, 0.76, 2.19], [-0.13, 0.66, 2.25], [0, 0.625, 2.27], [0.13, 0.66, 2.25], [0.16, 0.76, 2.19]], 0.013);

  // Sunroof and ribbed rear roof
  rbox(body, m.gloss, 0.9, 0.012, 0.5, 0, ROOF_Y + 0.052, 0.08, 0.005);
  for (let i = -3; i <= 3; i += 1) rbox(body, m.trim, 0.11, 0.03, 1.62, i * 0.175, ROOF_Y + 0.055, -1.12, 0.013);
  mirrored(body, (g) => rbox(g, m.trim, 0.04, 0.045, 2.4, TOP_W - 0.02, ROOF_Y + 0.05, -0.82, 0.018));

  rbox(body, m.trim, 1.72, 0.2, 0.22, 0, 0.98, TAIL_Z - 0.09, 0.03);
  addSpareWheel(body, m, 'dish');
}

function topfireTexture() {
  return canvasTexture(2048, 256, (ctx) => {
    ctx.strokeStyle = '#fff';
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 31;
    ctx.lineJoin = 'round';
    const line = (...p) => {
      ctx.beginPath();
      p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    };
    const T = 62;
    const B = 218;
    const M = 146;
    line([20, T], [250, T]);
    line([135, T], [135, B]);
    // The O is broken by a skull
    line([335, T], [290, T], [275, T + 16], [275, B - 16], [290, B], [345, B]);
    line([465, T], [510, T], [525, T + 16], [525, B - 16], [510, B], [455, B]);
    ctx.beginPath();
    ctx.ellipse(400, 88, 58, 66, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(364, 130, 72, 52);
    for (const x of [366, 391, 416]) ctx.fillRect(x, 190, 18, 44);
    ctx.globalCompositeOperation = 'destination-out';
    for (const x of [377, 423]) {
      ctx.beginPath();
      ctx.ellipse(x, 104, 16, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(394, 132, 12, 18);
    ctx.globalCompositeOperation = 'source-over';
    line([600, B], [600, T], [800, T], [820, T + 18], [820, M - 14], [800, M + 4], [610, M + 4]);
    line([900, B], [900, T], [1130, T]);
    line([900, M], [1095, M]);
    line([1210, T], [1210, B]);
    line([1300, B], [1300, T], [1510, T], [1530, T + 18], [1530, M - 14], [1510, M + 4], [1310, M + 4]);
    line([1440, M + 4], [1530, B]);
    line([1850, T], [1625, T], [1625, B], [1850, B]);
    line([1625, M], [1820, M]);
  });
}

function buildMn300(body, m, cfg) {
  const top = buildHood(body, m, cfg.hood);
  // Raised hood scoops
  for (const [x, w, z] of [[0, 0.46, 1.72], [0.5, 0.18, 1.62], [-0.5, 0.18, 1.62]]) {
    hoodRib(body, m.paint, top, x, x, z - 0.24, z + 0.05, w, 0.026);
    for (let i = -1; i <= 1; i += 1) rbox(body, m.seam, w / 3.6, 0.014, 0.012, x + (i * w) / 3.2, top(x, z + 0.05) + 0.01, z + 0.052, 0.004);
  }
  mirrored(body, (g) => {
    const vent = rbox(g, m.gloss, 0.09, 0.022, 0.22, 0.62, top(0.62, 1.06) + 0.008, 1.06, 0.01);
    vent.rotation.x = 0.07;
    seam(g, m, [[1.93, 1.385], [0.72, 1.475]], 0);
  });

  // Black framed face: mesh panels between cross-guarded square lamps
  const windows = [0.2, -0.2].map((x) => roundPoly(rectPoints(x, 1.255, 0.35, 0.33), 0.03));
  const eyes = [0.57, -0.57].map((x) => roundPoly(rectPoints(x, 1.255, 0.29, 0.33), 0.035));
  add(body, plateGeometry(roundPoly(rectPoints(0, 1.255, 1.54, 0.43), 0.06), 0.09, { holes: [...windows, ...eyes], bevel: 0.016 }), m.gloss, 0, 0, 2.03);
  rbox(body, m.seam, 1.46, 0.38, 0.03, 0, 1.255, 1.95);
  for (const x of [0.2, -0.2]) {
    for (let i = -5; i <= 5; i += 1) rbox(body, m.trim, 0.011, 0.34, 0.02, x + i * 0.031, 1.255, 2.0, 0.004);
    for (let i = -4; i <= 4; i += 1) rbox(body, m.trim, 0.35, 0.011, 0.02, x, 1.255 + i * 0.035, 2.0, 0.004);
  }
  add(body, plateGeometry(roundPoly([[-0.022, 1.36], [0.022, 1.36], [0.022, 1.41], [-0.022, 1.41]], 0.02), 0.012, { bevel: 0.003 }), m.silver, 0, 0, 2.042);
  mirrored(body, (g) => {
    const x = 0.57;
    rbox(g, m.lens, 0.28, 0.32, 0.02, x, 1.255, 1.972, 0.01);
    rbox(g, m.lamp, 0.2, 0.09, 0.02, x, 1.345, 1.982, 0.01);
    rbox(g, m.lamp, 0.2, 0.09, 0.02, x, 1.165, 1.982, 0.01);
    rbox(g, m.amber, 0.28, 0.038, 0.024, x, 1.255, 1.984, 0.008);
    bar(g, m.gloss, [x - 0.14, 1.1, 2.025], [x + 0.14, 1.41, 2.025], 0.013);
    bar(g, m.gloss, [x - 0.14, 1.41, 2.025], [x + 0.14, 1.1, 2.025], 0.013);
    side(g, m.amber, roundPoly(rectPoints(1.88, 1.26, 0.09, 0.045), 0.01), -0.01, 0.018, { bevel: 0.005 });
    side(g, m.gloss, roundPoly(rectPoints(1.79, 1.26, 0.05, 0.05), 0.01), -0.01, 0.03, { bevel: 0.005 });

    flare(g, m.trim, FRONT_ARCH, { band: 0.15, out: 0.17, slope: 0.36, bevel: 0.02 });
    flare(g, m.trim, REAR_ARCH, { band: 0.15, out: 0.17, slope: 0.36, bevel: 0.02 });

    // Swept bumper wing with three round openings
    mappedBox(g, m.trim, (a, y, z) => [a > 0 ? 0.95 : 0.3, y > 0 ? 1.0 : (a > 0 ? 0.83 : 0.77), z > 0 ? (a > 0 ? 2.12 : 2.28) : 1.98]);
    const face = new THREE.Group();
    face.position.set(0.625, 0.9, 2.2);
    face.rotation.y = 0.241;
    [-0.2, 0, 0.18].forEach((fx, i) => {
      const r = [0.078, 0.064, 0.058][i];
      cyl(face, m.seam, r, r, 0.02, 'z', fx, 0, 0.003);
      add(face, new THREE.TorusGeometry(r, 0.012, 12, 36), m.gloss, fx, 0, 0.012);
      if (i === 0) rbox(face, m.trim, 0.018, r * 2, 0.02, fx, 0, 0.014, 0.006);
      else cyl(face, m.lens, r * 0.5, r * 0.5, 0.012, 'z', fx, 0, 0.012);
    });
    g.add(face);
    const hook = add(g, new THREE.TorusGeometry(0.034, 0.011, 10, 24), m.silver, 0.42, 0.72, 2.2);
    hook.rotation.y = 0.5;
    bar(g, m.trim, [0.36, 0.99, 2.16], [0.42, 1.08, 2.06], 0.012);
  });
  rbox(body, m.trim, 0.64, 0.22, 0.3, 0, 0.87, 2.13, 0.02);
  add(body, plateGeometry(roundPoly([[-0.4, 0.66], [0.4, 0.66], [0.56, 0.79], [-0.56, 0.79]], 0.02), 0.22), m.trim, 0, 0, 2.2);
  const plate = new THREE.Group();
  plate.position.set(0, 0.96, 2.295);
  rbox(plate, m.gloss, 0.46, 0.17, 0.03, 0, 0, 0, 0.012);
  decal(plate, canvasTexture(512, 192, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = '900 92px Arial, sans-serif';
    ctx.fillText('TOPFIRE', 256, 100, 440);
    ctx.fillRect(40, 122, 432, 40);
    ctx.fillStyle = '#111';
    ctx.font = '800 32px Arial, sans-serif';
    ctx.fillText('ULTIMATE CHALLENGE', 256, 154, 410);
  }), 0.42, 0.157).position.z = 0.0165;
  body.add(plate);

  // Livery reads left to right on both flanks
  const big = topfireTexture();
  const small = canvasTexture(768, 128, (ctx) => {
    ctx.fillStyle = '#fff';
    ctx.font = 'italic 900 84px Arial, sans-serif';
    ctx.fillText('XCEEDX', 230, 94, 500);
    ctx.lineWidth = 17;
    ctx.strokeStyle = '#fff';
    ctx.lineCap = 'round';
    for (const p of [[30, 28, 90, 62, 60, 106], [190, 28, 130, 62, 160, 106], [90, 62, 110, 74, 130, 62]]) {
      ctx.beginPath();
      ctx.moveTo(p[0], p[1]);
      ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]);
      ctx.stroke();
    }
  });
  for (const s of [1, -1]) {
    for (const [tex, w, h, y, z] of [[big, 1.56, 0.195, 1.265, -0.06], [small, 0.45, 0.075, 0.99, 0.3]]) {
      const d = decal(body, tex, w, h);
      d.position.set(s * (HALF_W + 0.005), y, z);
      d.rotation.y = (s * Math.PI) / 2;
    }
  }

  // Two-level black roof platform
  const deck = (pts, y, h) => {
    const p = add(body, plateGeometry(roundPoly(pts, 0.05), h, { bevel: 0.02 }), m.trim, 0, y, 0);
    p.rotation.x = -Math.PI / 2;
  };
  deck([[-0.56, -0.18], [0.56, -0.18], [0.62, 0.9], [-0.62, 0.9]], ROOF_Y + 0.13, 0.06);
  deck([[-0.68, 0.36], [0.68, 0.36], [0.7, 0.62], [0.7, 2.02], [-0.7, 2.02], [-0.7, 0.62]], ROOF_Y + 0.2, 0.09);
  for (const x of [-0.42, -0.14, 0.14, 0.42]) rbox(body, m.gloss, 0.16, 0.014, 1.2, x, ROOF_Y + 0.202, -1.28, 0.006);
  mirrored(body, (g) => {
    for (const z of [0.05, -0.75, -1.85]) rbox(g, m.trim, 0.06, 0.12, 0.14, 0.58, ROOF_Y + 0.08, z, 0.015);
    side(g, m.trim, roundPoly([[-1.5, ROOF_Y - 0.1], [-2.0, ROOF_Y - 0.1], [-2.0, ROOF_Y + 0.12], [-1.62, ROOF_Y + 0.12]], 0.02), 0, 0.025);
  });

  // Snorkel along the right windshield pillar
  const px = (y) => -widthAt(y, 0) - 0.05;
  tube(body, m.trim, [
    [px(1.5), 1.47, 1.2], [px(1.58), 1.57, cfg.cowlZ + 0.1], [px(1.9), 1.9, 0.66], [px(2.17), 2.2, 0.42], [px(2.2) + 0.03, 2.3, 0.26], [px(2.2) + 0.05, 2.32, 0.02],
  ], 0.042);
  cyl(body, m.gloss, 0.058, 0.058, 0.09, 'z', px(2.2) + 0.05, 2.32, 0);

  // Accessory panels in place of the quarter glass, with jerry cans
  mirrored(body, (g) => {
    side(g, m.gloss, roundPoly([[-2.02, BELT_Y + 0.03], [-1.1, BELT_Y + 0.03], [-1.1, ROOF_Y - 0.03], [-2.02, ROOF_Y - 0.03]], 0.06), 0.0, 0.025);
    for (const z of [-1.35, -1.78]) {
      const can = new THREE.Group();
      can.position.set(widthAt(1.86, z) + 0.1, 1.86, z);
      can.rotation.set(0, Math.PI / 2, 0);
      can.rotateX(-TUMBLEHOME);
      // Notched outline with a pressed X and hub
      add(can, plateGeometry(roundPoly([
        [-0.2, -0.21], [-0.07, -0.21], [-0.05, -0.18], [0.05, -0.18], [0.07, -0.21], [0.2, -0.21],
        [0.2, -0.07], [0.175, -0.05], [0.175, 0.05], [0.2, 0.07],
        [0.2, 0.21], [0.07, 0.21], [0.05, 0.18], [-0.05, 0.18], [-0.07, 0.21], [-0.2, 0.21],
        [-0.2, 0.07], [-0.175, 0.05], [-0.175, -0.05], [-0.2, -0.07],
      ], 0.022), 0.13, { bevel: 0.022 }), m.red, 0, 0, 0.06);
      for (const a of [Math.PI / 4, -Math.PI / 4]) rbox(can, m.red, 0.42, 0.06, 0.03, 0, 0, 0.06, 0.014).rotation.z = a;
      cyl(can, m.red, 0.07, 0.08, 0.035, 'z', 0, 0, 0.07);
      cyl(can, m.red, 0.03, 0.03, 0.05, 'z', 0, 0, 0.075);
      g.add(can);
    }
    side(g, m.seam, ribbon([...roundPoly(rectPoints(-1.62, 1.46, 0.2, 0.13), 0.02), new THREE.Vector2(-1.72, 1.4)], -0.003, 0.003), -0.004, 0.002, { bevel: 0 });
  });

  rbox(body, m.trim, 1.74, 0.2, 0.24, 0, 0.96, TAIL_Z - 0.09, 0.03);
  addSpareWheel(body, m, 'dish');
}

const HOODS = {
  mn212: { z0: 0.84, z1: 1.97, y0: 1.575, y1: 1.46, w0: 0.79, w1: 0.742, drop: 0.07, crown: 0.02, nose: 0.03 },
  mn300: { z0: 0.88, z1: 1.99, y0: 1.575, y1: 1.475, w0: 0.79, w1: 0.742, drop: 0.075, crown: 0.03, nose: 0.05 },
};
const BUILDERS = { mn128: buildMn128, mn212: buildMn212, mn300: buildMn300 };

export function buildCrawler(key, materials) {
  const cfg = { ...CRAWLER_VARIANTS[key], hood: HOODS[key] };
  const m = createPalette(materials, cfg);

  const chassis = buildCrawlerChassis(m, cfg.rim);
  const bodyGroup = new THREE.Group();
  buildLowerBody(bodyGroup, m, cfg, key);
  buildGreenhouse(bodyGroup, m, cfg, key);
  buildInterior(bodyGroup, m);
  buildSideDetails(bodyGroup, m, key);
  BUILDERS[key](bodyGroup, m, cfg);

  const headLight = new THREE.PointLight(0xffefd2, 1.2, 3, 1.6);
  headLight.position.set(0, 1.25, 2.6);
  bodyGroup.add(headLight);

  const root = new THREE.Group();
  root.add(chassis.chassisRoot, bodyGroup);

  return {
    root,
    bodyGroup,
    shocksGroup: chassis.shocksGroup,
    steeringBarGroup: chassis.steeringBarGroup,
    wheelSpinners: chassis.wheelSpinners,
    frontSteeringKnuckles: chassis.frontSteeringKnuckles,
    updateLights(dt, on) {
      headLight.intensity = THREE.MathUtils.lerp(headLight.intensity, on ? 1.2 : 0, dt * 10);
      m.lamp.emissiveIntensity = THREE.MathUtils.lerp(m.lamp.emissiveIntensity, on ? 1.6 : 0.04, dt * 10);
    },
  };
}
