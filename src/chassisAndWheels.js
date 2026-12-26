// Spray Jet running gear: monster wheels, solid axles, 4-link suspension and steering.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Helix, add, bar, cyl, plateGeometry, rbox, rectPoints, circlePoints, roundPoly } from './shapes.js';

export const TIRE_RADIUS = 0.72;
export const FRONT_AXLE_Z = 1.36;
export const REAR_AXLE_Z = -1.34;
export const TRACK_HALF_X = 1.24;

const LUGS = 18;

// Repeat a geometry evenly around the wheel axle (X)
export function aroundAxle(parent, geometry, material, count, phase = 0) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < count; i += 1) {
    mesh.setMatrixAt(i, matrix.makeRotationX(((i + phase) / count) * Math.PI * 2));
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function lathe(parent, material, points, segments = 72) {
  const geo = new THREE.LatheGeometry(points.map(([r, x]) => new THREE.Vector2(r, x)), segments);
  geo.rotateZ(-Math.PI / 2);
  return add(parent, geo, material);
}

const crownRadius = (x) => 0.668 - 0.055 * (Math.abs(x) / 0.3) ** 3;

// Tread lug outlined in (across, around) and wrapped onto the tire crown
export function lugGeometry(outline, height, mirror, crown = crownRadius) {
  const pts = outline.map(([x, t]) => [mirror * x, t]);
  const geo = plateGeometry(roundPoly(pts, 0.012), height + 0.03, { bevel: 0.009 });
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const r = crown(x) + height + pos.getZ(i);
    const a = pos.getY(i) / 0.69;
    pos.setXYZ(i, x, Math.cos(a) * r, Math.sin(a) * r);
  }
  // (x, y, z) -> (x, radial, tangential) reverses handedness, so flip the triangles
  for (let i = 0; i < pos.count; i += 3) {
    const [x, y, z] = [pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)];
    pos.setXYZ(i + 1, pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2));
    pos.setXYZ(i + 2, x, y, z);
  }
  return toCreasedNormals(geo, 0.35);
}

function sidewallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  ctx.translate(512, 512);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 74px "Arial Black", Arial, sans-serif';
  for (const [text, start] of [['ROCK', -Math.PI / 2], ['MASTER MAX', Math.PI / 2]]) {
    [...text].forEach((ch, i) => {
      ctx.save();
      ctx.rotate(start + (i - (text.length - 1) / 2) * 0.175 + Math.PI / 2);
      ctx.fillText(ch, 0, -452);
      ctx.restore();
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createWheelParts(m) {
  // Dark barrel so the silver spokes and lip read clearly
  const doubleRim = m.darkMetal.clone();
  doubleRim.side = THREE.DoubleSide;
  const rows = [];
  for (const s of [1, -1]) {
    // Long directional lug from the center line out over the shoulder
    rows.push([lugGeometry([
      [0.022, -0.035], [0.1, -0.012], [0.2, 0.02], [0.292, 0.028], [0.292, 0.122], [0.19, 0.115], [0.1, 0.086], [0.022, 0.058],
    ], 0.052, s), s > 0 ? 0 : 0.5]);
    // Short shoulder block between the long lugs
    rows.push([lugGeometry([[0.178, 0.158], [0.284, 0.164], [0.284, 0.224], [0.178, 0.216]], 0.042, s), s > 0 ? 0 : 0.5]);
  }
  const bite = new THREE.BoxGeometry(0.03, 0.085, 0.07);
  return {
    rows,
    bite,
    doubleRim,
    lettering: new THREE.MeshStandardMaterial({
      map: sidewallTexture(), transparent: true, depthWrite: false, color: 0x8d9198, roughness: 0.8,
    }),
  };
}

// Rim face looks toward +X
function buildOffroadWheel(m, parts) {
  const wheel = new THREE.Group();

  // Carcass with bulged sidewalls and rim protector ribs
  const half = [
    [0.372, 0.235], [0.392, 0.268], [0.43, 0.29], [0.48, 0.303], [0.54, 0.306], [0.585, 0.3], [0.615, 0.285], [0.64, 0.24], [0.66, 0.15],
  ];
  lathe(wheel, m.tireRubber, [
    ...half.map(([r, x]) => [r, -x]), [0.668, 0], ...[...half].reverse(),
  ], 80);
  for (const s of [1, -1]) {
    for (const [r, x] of [[0.418, 0.287], [0.572, 0.303]]) {
      const ring = new THREE.TorusGeometry(r, 0.006, 8, 80);
      ring.rotateY(Math.PI / 2);
      add(wheel, ring, m.tireRubber, s * x, 0, 0);
    }
    const bite = parts.bite.clone();
    bite.rotateZ(s * 0.1);
    bite.translate(s * 0.298, 0.608, 0.052);
    aroundAxle(wheel, bite, m.tireRubber, LUGS, s > 0 ? 0 : 0.5);
  }
  for (const [geo, phase] of parts.rows) aroundAxle(wheel, geo, m.tireRubber, LUGS, phase);
  const text = new THREE.RingGeometry(0.43, 0.56, 72);
  text.rotateY(Math.PI / 2);
  add(wheel, text, parts.lettering, 0.312, 0, 0);

  // Stepped barrel and bolted beadlock ring
  lathe(wheel, parts.doubleRim, [
    [0.388, -0.262], [0.372, -0.24], [0.345, -0.2], [0.33, -0.05], [0.33, 0.12], [0.342, 0.19], [0.352, 0.225],
  ]);
  lathe(wheel, m.rimSilver, [
    [0.346, 0.215], [0.348, 0.262], [0.354, 0.272], [0.4, 0.274], [0.41, 0.266], [0.412, 0.24],
  ]);
  const groove = new THREE.TorusGeometry(0.36, 0.004, 6, 72);
  groove.rotateY(Math.PI / 2);
  add(wheel, groove, m.darkMetal, 0.273, 0, 0);
  const bolt = new THREE.CylinderGeometry(0.0135, 0.0135, 0.02, 6);
  bolt.rotateZ(Math.PI / 2);
  bolt.translate(0.28, 0.383, 0);
  aroundAxle(wheel, bolt, m.darkMetal, 14);

  // Seven dished spokes, each with a raised spine
  const spoke = (outline, depth, lift) => {
    const geo = plateGeometry(roundPoly(outline, 0.012), depth, { bevel: 0.01 });
    geo.rotateY(Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      pos.setX(i, pos.getX(i) + 0.125 + lift + Math.max(0, pos.getY(i) - 0.08) * 0.3);
    }
    return toCreasedNormals(geo, 0.6);
  };
  aroundAxle(wheel, spoke([[-0.045, 0.06], [0.045, 0.06], [0.036, 0.18], [0.062, 0.342], [-0.062, 0.342], [-0.036, 0.18]], 0.05, 0), m.rimSilver, 7);
  aroundAxle(wheel, spoke([[-0.014, 0.1], [0.014, 0.1], [0.022, 0.325], [-0.022, 0.325]], 0.03, 0.014), m.rimSilver, 7);

  // Hub, lug nuts, drilled brake disc
  cyl(wheel, m.rimSilver, 0.095, 0.115, 0.07, 'x', 0.115, 0, 0, 40);
  cyl(wheel, m.darkMetal, 0.044, 0.05, 0.04, 'x', 0.162, 0, 0, 28);
  cyl(wheel, m.chromeSpring, 0.026, 0.028, 0.03, 'x', 0.19, 0, 0, 6);
  const nut = new THREE.CylinderGeometry(0.012, 0.012, 0.03, 6);
  nut.rotateZ(Math.PI / 2);
  nut.translate(0.158, 0.072, 0);
  aroundAxle(wheel, nut, m.chromeSpring, 5);
  const holes = [];
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    const r = i % 2 ? 0.225 : 0.19;
    holes.push(circlePoints(Math.cos(a) * r, Math.sin(a) * r, 0.01, 10));
  }
  const disc = plateGeometry(circlePoints(0, 0, 0.255, 56), 0.018, { holes, bevel: 0.002 });
  disc.rotateY(Math.PI / 2);
  add(wheel, disc, m.darkMetal, 0.0, 0, 0);
  return wheel;
}

function linkRod(parent, m, a, b, radius, material) {
  bar(parent, material, a, b, radius);
  // Rod-end bearing at each end
  for (const p of [a, b]) {
    add(parent, new THREE.SphereGeometry(radius * 1.55, 18, 12), material, ...p);
    cyl(parent, m.chromeSpring, radius * 0.6, radius * 0.6, radius * 4, 'y', ...p, 8);
  }
}

function buildCoilover(parent, m, top, bottom) {
  const a = new THREE.Vector3(...top);
  const b = new THREE.Vector3(...bottom);
  const len = a.distanceTo(b);
  const g = new THREE.Group();
  g.position.addVectors(a, b).multiplyScalar(0.5);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());

  cyl(g, m.darkMetal, 0.034, 0.034, len * 0.5, 'y', 0, len * 0.21, 0, 24);
  for (let i = 0; i < 9; i += 1) {
    const thread = new THREE.TorusGeometry(0.0345, 0.0025, 6, 24);
    thread.rotateX(Math.PI / 2);
    add(g, thread, m.darkMetal, 0, len * 0.4 - i * 0.012, 0);
  }
  cyl(g, m.gold, 0.044, 0.044, 0.045, 'y', 0, len * 0.455, 0, 24);
  cyl(g, m.gold, 0.066, 0.066, 0.02, 'y', 0, len * 0.385, 0, 28);
  cyl(g, m.gold, 0.062, 0.05, 0.028, 'y', 0, -len * 0.365, 0, 28);
  cyl(g, m.chromeSpring, 0.014, 0.014, len * 0.55, 'y', 0, -len * 0.2, 0, 16);
  for (const y of [0.5, -0.5]) {
    const eye = new THREE.TorusGeometry(0.026, 0.012, 10, 24);
    eye.rotateY(Math.PI / 2);
    add(g, eye, m.rollCageBlack, 0, y * len, 0);
    cyl(g, m.chromeSpring, 0.014, 0.014, 0.08, 'x', 0, y * len, 0, 12);
  }
  const height = len * 0.72;
  add(g, new THREE.TubeGeometry(new Helix(0.055, height, 8), 200, 0.0105, 10), m.chromeSpring, 0, len * 0.01, 0);
  parent.add(g);
}

function buildAxle(m, dir) {
  const g = new THREE.Group();
  for (const s of [1, -1]) {
    // Tube steps down toward the hub and carries a gusset
    cyl(g, m.chassisPlastic, 0.062, 0.062, 0.62, 'x', s * 0.62, 0, 0, 28);
    cyl(g, m.chassisPlastic, 0.09, 0.09, 0.14, 'x', s * 0.3, 0, 0, 28);
    cyl(g, m.darkMetal, 0.076, 0.076, 0.03, 'x', s * 0.5, 0, 0, 28);
    rbox(g, m.chassisPlastic, 0.4, 0.1, 0.022, s * 0.44, 0.075, 0, 0.008);
    // Lower shock mount
    rbox(g, m.chassisPlastic, 0.09, 0.13, 0.1, s * 0.72, 0.04, 0, 0.02);
    // C-hub yoke and kingpins
    rbox(g, m.chassisPlastic, 0.1, 0.26, 0.13, s * 0.92, 0, 0, 0.03);
    for (const y of [0.14, -0.14]) cyl(g, m.chromeSpring, 0.022, 0.022, 0.03, 'y', s * 0.95, y, 0, 6);
  }
  // Ribbed gearbox, differential cover and bolts
  rbox(g, m.chassisPlastic, 0.46, 0.25, 0.34, 0, 0, dir * 0.03, 0.045);
  for (const x of [-0.16, -0.08, 0, 0.08, 0.16]) rbox(g, m.chassisPlastic, 0.018, 0.275, 0.365, x, 0, dir * 0.03, 0.008);
  const dome = add(g, new THREE.SphereGeometry(0.145, 36, 20), m.chassisPlastic, 0, 0, dir * 0.19);
  dome.scale.z = 0.55;
  cyl(g, m.darkMetal, 0.162, 0.162, 0.025, 'z', 0, 0, dir * 0.205, 40);
  for (let i = 0; i < 8; i += 1) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    cyl(g, m.chromeSpring, 0.011, 0.011, 0.02, 'z', Math.cos(a) * 0.148, Math.sin(a) * 0.148, dir * 0.222, 6);
  }
  return g;
}

export function buildChassisAndWheels(baseMaterials) {
  const m = {
    ...baseMaterials,
    gold: new THREE.MeshStandardMaterial({ color: 0xd99a12, metalness: 0.85, roughness: 0.28 }),
  };
  const root = new THREE.Group();
  const wheelSpinners = [];
  const frontSteeringKnuckles = [];

  // 1. Slotted skid plate, battery tray and side rails
  const slots = [-0.42, -0.21, 0, 0.21, 0.42].flatMap((y) =>
    [-0.2, 0.2].map((x) => roundPoly(rectPoints(x, y, 0.2, 0.06), 0.029)));
  const skid = add(root, plateGeometry(roundPoly([
    [-0.38, -0.6], [-0.26, -0.72], [0.26, -0.72], [0.38, -0.6], [0.38, 0.6], [0.26, 0.72], [-0.26, 0.72], [-0.38, 0.6],
  ], 0.03), 0.04, { holes: slots, bevel: 0.01 }), m.darkMetal, 0, 0.72, 0);
  skid.rotation.x = Math.PI / 2;
  rbox(root, m.chassisPlastic, 0.72, 0.1, 1.38, 0, 0.79, 0, 0.03);
  rbox(root, m.chassisPlastic, 0.62, 0.17, 1.0, 0, 0.91, 0, 0.04);
  for (const s of [1, -1]) {
    bar(root, m.rollCageBlack, [s * 0.42, 0.84, 0.7], [s * 0.42, 0.84, -0.7], 0.026);
    for (const z of [-0.5, 0, 0.5]) rbox(root, m.chassisPlastic, 0.1, 0.05, 0.07, s * 0.38, 0.84, z, 0.012);
    for (let i = -4; i <= 4; i += 1) rbox(root, m.chassisPlastic, 0.02, 0.13, 0.035, s * 0.312, 0.91, i * 0.1, 0.006);
    // Upright frames tie the lower tray to the buggy tub
    for (const z of [0.52, -0.52]) bar(root, m.rollCageBlack, [s * 0.36, 0.84, z], [s * 0.4, 1.06, z * 0.92], 0.022);
  }
  for (const s of [1, -1]) {
    const ramp = rbox(root, m.darkMetal, 0.52, 0.035, 0.36, 0, 0.8, s * 0.84, 0.012);
    ramp.rotation.x = -s * 0.4;
    for (const x of [-0.16, 0, 0.16]) {
      const rib = rbox(root, m.chassisPlastic, 0.03, 0.05, 0.36, x, 0.8, s * 0.84, 0.01);
      rib.rotation.x = -s * 0.4;
    }
  }

  // 2. Axles
  const front = buildAxle(m, 1);
  front.position.set(0, TIRE_RADIUS, FRONT_AXLE_Z);
  const rear = buildAxle(m, -1);
  rear.position.set(0, TIRE_RADIUS, REAR_AXLE_Z);
  root.add(front, rear);

  // Steering servo on top of the front gearbox
  rbox(front, m.chassisPlastic, 0.3, 0.13, 0.19, 0, 0.19, 0.04, 0.018);
  rbox(front, m.darkMetal, 0.4, 0.018, 0.12, 0, 0.2, 0.04, 0.006);
  rbox(front, m.gold, 0.2, 0.004, 0.1, 0, 0.256, 0.04, 0.002);
  cyl(front, m.chromeSpring, 0.03, 0.03, 0.05, 'z', 0.07, 0.19, 0.155, 20);
  rbox(front, m.whiteLinkage, 0.05, 0.2, 0.022, 0.07, 0.12, 0.18, 0.01);

  // Signature white cranked tie rods
  const steeringBarGroup = new THREE.Group();
  for (const s of [1, -1]) {
    const inner = [s * 0.16, -0.09, 0.34];
    const elbow = [s * 0.62, -0.12, 0.25];
    const outer = [s * 0.88, -0.07, 0.09];
    linkRod(steeringBarGroup, m, inner, elbow, 0.03, m.whiteLinkage);
    linkRod(steeringBarGroup, m, elbow, outer, 0.028, m.whiteLinkage);
  }
  bar(steeringBarGroup, m.whiteLinkage, [-0.16, -0.09, 0.34], [0.16, -0.09, 0.34], 0.024);
  front.add(steeringBarGroup);

  // Rear motor with finned can, end bell and leads
  cyl(rear, m.darkMetal, 0.105, 0.105, 0.3, 'x', 0.05, 0.22, 0.02, 36);
  for (let i = 0; i < 9; i += 1) cyl(rear, m.chassisPlastic, 0.114, 0.114, 0.012, 'x', -0.05 + i * 0.025, 0.22, 0.02, 36);
  cyl(rear, m.gold, 0.1, 0.1, 0.035, 'x', 0.215, 0.22, 0.02, 36);
  cyl(rear, m.chromeSpring, 0.018, 0.018, 0.05, 'x', 0.25, 0.22, 0.02, 14);
  bar(rear, m.remoteRed, [0.21, 0.28, 0.06], [0.12, 0.34, 0.34], 0.012);
  bar(rear, m.rollCageBlack, [0.21, 0.28, 0.02], [0.06, 0.34, 0.34], 0.012);

  // 3. Drive shafts with universal joints, and the 4-link suspension arms
  for (const s of [1, -1]) {
    const z = s > 0 ? FRONT_AXLE_Z : REAR_AXLE_Z;
    const a = [0, TIRE_RADIUS + 0.02, z - s * 0.18];
    const b = [0, 0.84, s * 0.66];
    bar(root, m.chromeSpring, a, b, 0.026);
    for (const p of [a, b]) add(root, new THREE.SphereGeometry(0.048, 18, 12), m.darkMetal, ...p);
    for (const side of [1, -1]) {
      linkRod(root, m, [side * 0.34, 0.74, s * 0.58], [side * 0.6, TIRE_RADIUS - 0.09, z - s * 0.08], 0.026, m.rollCageBlack);
      linkRod(root, m, [side * 0.24, 0.94, s * 0.5], [side * 0.3, TIRE_RADIUS + 0.15, z - s * 0.08], 0.021, m.rollCageBlack);
    }
  }

  // 4. Coilovers
  const shocksGroup = new THREE.Group();
  for (const side of [1, -1]) {
    buildCoilover(shocksGroup, m, [side * 0.44, 1.41, 0.98], [side * 0.72, TIRE_RADIUS + 0.12, FRONT_AXLE_Z - 0.03]);
    // Rear shocks hang outside the quarter plates on a cross pin
    buildCoilover(shocksGroup, m, [side * 0.6, 1.4, -1.0], [side * 0.74, TIRE_RADIUS + 0.12, REAR_AXLE_Z + 0.03]);
    cyl(shocksGroup, m.darkMetal, 0.018, 0.018, 0.2, 'x', side * 0.53, 1.4, -1.0, 16);
  }
  root.add(shocksGroup);

  // 5. Wheels on steering knuckles
  const parts = createWheelParts(m);
  for (const [z, isFront] of [[FRONT_AXLE_Z, true], [REAR_AXLE_Z, false]]) {
    for (const s of [1, -1]) {
      const knuckle = new THREE.Group();
      knuckle.position.set(s * TRACK_HALF_X, TIRE_RADIUS, z);
      cyl(knuckle, m.darkMetal, 0.07, 0.07, 0.3, 'x', -s * 0.16, 0, 0, 24);
      rbox(knuckle, m.gold, 0.075, 0.17, 0.09, -s * 0.01, 0.04, -0.215, 0.022);
      const wheel = buildOffroadWheel(m, parts);
      if (s < 0) wheel.rotation.y = Math.PI;
      const spinner = new THREE.Group();
      spinner.add(wheel);
      knuckle.add(spinner);
      wheelSpinners.push(spinner);
      if (isFront) frontSteeringKnuckles.push(knuckle);
      root.add(knuckle);
    }
  }

  return { chassisRoot: root, shocksGroup, steeringBarGroup, wheelSpinners, frontSteeringKnuckles };
}
