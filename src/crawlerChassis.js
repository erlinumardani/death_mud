// Solid-axle 4WD chassis and all-terrain wheels for the MN crawlers.
import * as THREE from 'three';
import { Helix, add, bar, cyl, plateGeometry, rbox, roundPoly } from './shapes.js';

export const TIRE_R = 0.54;
export const AXLE_Z = 1.5;
const TIRE_HALF_W = 0.205;
const TRACK_X = 0.86;
const RIM_R = 0.305;

function instanced(parent, geometry, material, transforms) {
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  const dummy = new THREE.Object3D();
  transforms.forEach(([x, r, angle, yaw, tilt], i) => {
    // Angle runs around the axle; yaw and tilt orient the block on the tread
    dummy.position.set(x, Math.cos(angle) * r, Math.sin(angle) * r);
    dummy.rotation.set(angle, 0, 0);
    dummy.rotateZ(tilt);
    dummy.rotateY(yaw);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
}

function buildTire(parent, m) {
  const w = TIRE_HALF_W;
  const half = [
    [RIM_R - 0.012, w * 0.74], [RIM_R + 0.012, w * 0.86], [0.35, w * 0.95], [0.40, w],
    [0.445, w * 0.985], [0.482, w * 0.92], [0.505, w * 0.8], [0.514, w * 0.55],
  ];
  const profile = [
    ...half.map(([r, x]) => new THREE.Vector2(r, -x)),
    new THREE.Vector2(0.517, 0),
    ...[...half].reverse().map(([r, x]) => new THREE.Vector2(r, x)),
  ];
  const geo = new THREE.LatheGeometry(profile, 72);
  geo.rotateZ(Math.PI / 2);
  add(parent, geo, m.tire);

  // Raised sidewall rings
  for (const s of [1, -1]) {
    for (const [r, x] of [[0.345, 0.94], [0.425, 0.995]]) {
      const ring = new THREE.TorusGeometry(r, 0.005, 6, 72);
      ring.rotateY(Math.PI / 2);
      add(parent, ring, m.tire, s * w * x, 0, 0);
    }
  }

  const stations = 34;
  const center = [];
  const mid = [];
  const shoulder = [];
  const side = [];
  for (let i = 0; i < stations; i += 1) {
    const a = (i / stations) * Math.PI * 2;
    const step = (Math.PI * 2) / stations;
    for (const s of [1, -1]) {
      const p = a + (s > 0 ? 0 : step * 0.5);
      center.push([s * 0.036, 0.522, p, s * 0.55, 0]);
      mid.push([s * 0.108, 0.519, p + step * 0.4, -s * 0.4, -s * 0.06]);
      shoulder.push([s * (i % 2 ? 0.17 : 0.163), 0.507, p, s * 0.12, -s * 0.42]);
      side.push([s * 0.198, 0.474, p + (i % 2 ? 0 : step * 0.12), 0, -s * 1.25]);
    }
  }
  instanced(parent, new THREE.BoxGeometry(0.066, 0.034, 0.056), m.tire, center);
  instanced(parent, new THREE.BoxGeometry(0.064, 0.034, 0.06), m.tire, mid);
  instanced(parent, new THREE.BoxGeometry(0.066, 0.04, 0.058), m.tire, shoulder);
  instanced(parent, new THREE.BoxGeometry(0.05, 0.022, 0.046), m.tire, side);
}

// Outer face points to +X. style 'split' = 8 forked spokes, 'dish' = 10 spokes set deep in the barrel
function buildRim(parent, m, style) {
  const split = style === 'split';
  const faceX = split ? 0.12 : 0.055;

  const barrel = new THREE.LatheGeometry([
    new THREE.Vector2(0.235, faceX - 0.05), new THREE.Vector2(split ? 0.268 : 0.245, faceX),
    new THREE.Vector2(0.282, 0.15), new THREE.Vector2(0.3, 0.172),
    new THREE.Vector2(0.318, 0.176), new THREE.Vector2(0.322, 0.16), new THREE.Vector2(0.3, 0.14),
  ], 64);
  barrel.rotateZ(-Math.PI / 2);
  add(parent, barrel, m.rimDouble);
  cyl(parent, m.trim, 0.29, 0.29, 0.22, 'x', faceX - 0.17, 0, 0, 40);

  const outline = split
    ? [[-0.027, 0.05], [0.027, 0.05], [0.084, 0.268], [0.036, 0.276], [0, 0.15], [-0.036, 0.276], [-0.084, 0.268]]
    : [[-0.024, 0.06], [0.024, 0.06], [0.046, 0.262], [-0.046, 0.262]];
  const spoke = plateGeometry(roundPoly(outline, 0.008), 0.045, { bevel: 0.007 });
  spoke.rotateY(Math.PI / 2);
  const count = split ? 8 : 10;
  for (let i = 0; i < count; i += 1) {
    add(parent, spoke, m.rim, faceX + 0.012, 0, 0).rotation.x = (i / count) * Math.PI * 2;
  }

  cyl(parent, m.rim, 0.07, 0.092, 0.06, 'x', faceX + 0.02, 0, 0);
  const cap = add(parent, new THREE.TorusGeometry(0.052, 0.008, 8, 28), m.rim, faceX + 0.052, 0, 0);
  cap.rotation.y = Math.PI / 2;
  cyl(parent, split ? m.silver : m.trim, 0.024, 0.027, 0.03, 'x', faceX + 0.06, 0, 0, 6);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    cyl(parent, m.trim, 0.008, 0.008, 0.02, 'x', faceX + 0.05, Math.cos(a) * 0.066, Math.sin(a) * 0.066, 6);
  }
}

export function buildCrawlerWheel(m, style) {
  const wheel = new THREE.Group();
  buildTire(wheel, m);
  buildRim(wheel, m, style);
  return wheel;
}

function buildShock(parent, m, top, bottom) {
  const a = new THREE.Vector3(...top);
  const b = new THREE.Vector3(...bottom);
  const len = a.distanceTo(b);
  const shock = new THREE.Group();
  shock.position.addVectors(a, b).multiplyScalar(0.5);
  shock.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
  cyl(shock, m.trim, 0.03, 0.03, len * 0.55, 'y', 0, len * 0.2, 0, 16);
  cyl(shock, m.silver, 0.012, 0.012, len * 0.9, 'y', 0, 0, 0, 12);
  for (const y of [0.4, -0.38]) cyl(shock, m.trim, 0.06, 0.06, 0.022, 'y', 0, len * y, 0, 20);
  add(shock, new THREE.TubeGeometry(new Helix(0.05, len * 0.76, 7), 126, 0.0095, 8), m.spring);
  parent.add(shock);
}

export function buildCrawlerChassis(m, rimStyle) {
  const root = new THREE.Group();
  const shocksGroup = new THREE.Group();
  const steeringBarGroup = new THREE.Group();
  const wheelSpinners = [];
  const frontSteeringKnuckles = [];

  // Ladder frame, transfer case and skid plate
  for (const s of [1, -1]) {
    rbox(root, m.trim, 0.09, 0.12, 3.9, s * 0.34, 0.83, 0);
    rbox(root, m.trim, 0.05, 0.2, 0.16, s * 0.4, 1.02, AXLE_Z - 0.08);
    rbox(root, m.trim, 0.05, 0.2, 0.16, s * 0.4, 1.02, -AXLE_Z + 0.08);
  }
  for (const z of [1.85, 0.75, -0.75, -1.85]) rbox(root, m.trim, 0.7, 0.07, 0.1, 0, 0.82, z);
  rbox(root, m.trim, 0.62, 0.05, 1.1, 0, 0.74, 0);
  rbox(root, m.trim, 0.3, 0.17, 0.42, 0, 0.68, 0.05, 0.04);
  cyl(root, m.darkMetal, 0.09, 0.09, 0.3, 'z', 0, 0.92, 1.1);

  for (const s of [1, -1]) {
    const z = s * AXLE_Z;
    // Axle tube, differential pumpkin and driveshaft
    cyl(root, m.trim, 0.05, 0.05, 1.36, 'x', 0, TIRE_R, z, 20);
    const diff = add(root, new THREE.SphereGeometry(0.13, 28, 20), m.trim, 0.1, TIRE_R, z);
    diff.scale.set(0.85, 1, 0.95);
    cyl(root, m.darkMetal, 0.085, 0.085, 0.04, 'z', 0.1, TIRE_R, z + s * 0.12, 20);
    bar(root, m.silver, [0.1, TIRE_R + 0.03, z - s * 0.12], [0, 0.67, s * 0.28], 0.024);
    for (const side of [1, -1]) {
      bar(root, m.trim, [side * 0.44, TIRE_R - 0.05, z - s * 0.06], [side * 0.3, 0.72, s * 0.5], 0.022);
      bar(root, m.trim, [side * 0.26, TIRE_R + 0.1, z - s * 0.04], [side * 0.3, 0.82, s * 0.62], 0.018);
      buildShock(shocksGroup, m, [side * 0.53, 1.27, z + s * 0.04], [side * 0.55, TIRE_R + 0.04, z]);

      const knuckle = new THREE.Group();
      knuckle.position.set(side * TRACK_X, TIRE_R, z);
      cyl(knuckle, m.trim, 0.075, 0.075, 0.16, 'x', -side * 0.2, 0, 0, 20);
      const wheel = buildCrawlerWheel(m, rimStyle);
      const spinner = new THREE.Group();
      // Turn the wheel so the rim face looks outward on both sides
      if (side < 0) wheel.rotation.y = Math.PI;
      spinner.add(wheel);
      knuckle.add(spinner);
      wheelSpinners.push(spinner);
      if (s > 0) frontSteeringKnuckles.push(knuckle);
      root.add(knuckle);
    }
  }

  // Exposed bright steering links ahead of the front axle
  bar(steeringBarGroup, m.silver, [-0.62, TIRE_R - 0.02, AXLE_Z + 0.2], [0.62, TIRE_R - 0.02, AXLE_Z + 0.2], 0.022);
  bar(steeringBarGroup, m.silver, [-0.34, TIRE_R + 0.17, AXLE_Z + 0.2], [0.6, TIRE_R + 0.07, AXLE_Z + 0.22], 0.019);
  for (const x of [-0.6, 0.6]) add(steeringBarGroup, new THREE.SphereGeometry(0.036, 14, 10), m.trim, x, TIRE_R - 0.02, AXLE_Z + 0.2);
  rbox(root, m.trim, 0.2, 0.13, 0.15, -0.3, 0.76, AXLE_Z + 0.2);
  root.add(steeringBarGroup, shocksGroup);

  return { chassisRoot: root, shocksGroup, steeringBarGroup, wheelSpinners, frontSteeringKnuckles };
}
