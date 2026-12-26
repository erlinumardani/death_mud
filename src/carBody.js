// Spray Jet buggy body: alloy panels, roll cage, cockpit, lights and rear mist thruster.
import * as THREE from 'three';
import {
  add, bar, circlePoints, cyl, mirrored, plateGeometry, rbox, rectPoints, roundPoly, tube,
} from './shapes.js';

// Hood cross-sections, cockpit to nose: z, half width, y at edge, y at 45 %, y at center
const HOOD_ROWS = [
  [0.38, 0.49, 1.44, 1.54, 1.57],
  [0.64, 0.47, 1.42, 1.52, 1.55],
  [0.92, 0.43, 1.38, 1.47, 1.5],
  [1.14, 0.37, 1.33, 1.41, 1.43],
  [1.28, 0.3, 1.28, 1.34, 1.36],
];

function hoodRow(t) {
  const f = t * (HOOD_ROWS.length - 1);
  const i = Math.min(Math.floor(f), HOOD_ROWS.length - 2);
  const k = f - i;
  const at = (r, c) => HOOD_ROWS[THREE.MathUtils.clamp(r, 0, HOOD_ROWS.length - 1)][c];
  return HOOD_ROWS[0].map((_, c) => {
    const [p0, p1, p2, p3] = [at(i - 1, c), at(i, c), at(i + 1, c), at(i + 2, c)];
    return 0.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k ** 3);
  });
}

// Point on the hood skin; u runs -1..1 across, t 0..1 toward the nose
function hoodPoint(u, t) {
  const [z, w, edge, mid, center] = hoodRow(t);
  const q = 0.45 ** 2;
  const b = (center - edge - (center - mid) / q) / (1 - q);
  const a = center - edge - b;
  return [u * w, center - a * u * u - b * u ** 4, z];
}

function createHoodGeometry() {
  const nu = 40;
  const nt = 40;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let j = 0; j <= nt; j += 1) {
    for (let i = -1; i <= nu + 1; i += 1) {
      // The outermost columns fold down into a rolled flange
      const u = THREE.MathUtils.clamp((i / nu) * 2 - 1, -1, 1);
      const [x, y, z] = hoodPoint(u, j / nt);
      pos.push(x, i < 0 || i > nu ? y - 0.045 : y, z);
      uv.push((u + 1) / 2, 1 - j / nt);
      if (i <= nu && j < nt) {
        const a = j * (nu + 3) + i + 1;
        const d = a + nu + 3;
        idx.push(a, d, a + 1, a + 1, d, d + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Bevelled alloy plate with a decal skin whose texture spans w x h
function decalPlate(parent, points, w, h, plateMaterial, decalMaterial, rivetMaterial) {
  add(parent, plateGeometry(points, 0.036, { bevel: 0.009 }), plateMaterial);
  const skin = new THREE.ShapeGeometry(new THREE.Shape(points));
  const pos = skin.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    skin.attributes.uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
  }
  const face = add(parent, skin, decalMaterial, 0, 0, 0.0015);
  face.scale.set(0.975, 0.95, 1);
  if (rivetMaterial) {
    for (const x of [-0.42, -0.14, 0.14, 0.42]) {
      for (const y of [-0.42, 0.42]) {
        const rivet = add(parent, new THREE.SphereGeometry(0.0105, 12, 8), rivetMaterial, x * w, y * h, 0.002);
        rivet.scale.z = 0.6;
      }
    }
  }
}

function buildSeat(m, parent, x) {
  const seat = new THREE.Group();
  seat.position.set(x, 1.12, -0.32);
  rbox(seat, m.seat, 0.3, 0.09, 0.34, 0, 0.045, 0.03, 0.035);
  for (const s of [1, -1]) rbox(seat, m.chassisPlastic, 0.06, 0.13, 0.34, s * 0.145, 0.075, 0.03, 0.028).rotation.z = -s * 0.2;

  const back = new THREE.Group();
  back.position.set(0, 0.06, -0.12);
  back.rotation.x = -0.26;
  add(back, plateGeometry(roundPoly([
    [-0.15, 0], [0.15, 0], [0.165, 0.3], [0.1, 0.4], [0.085, 0.52], [-0.085, 0.52], [-0.1, 0.4], [-0.165, 0.3],
  ], 0.05), 0.06, { bevel: 0.02, holes: [-0.035, 0.035].map((hx) => roundPoly(rectPoints(hx, 0.4, 0.045, 0.028), 0.012)) }), m.chassisPlastic);
  // Quilted insert between the side bolsters
  for (let i = 0; i < 5; i += 1) rbox(back, m.seat, 0.19, 0.052, 0.03, 0, 0.07 + i * 0.056, 0.005, 0.014);
  for (const s of [1, -1]) {
    rbox(back, m.chassisPlastic, 0.05, 0.3, 0.1, s * 0.14, 0.18, 0.025, 0.024).rotation.y = -s * 0.25;
    // Harness runs from the shoulder slots to the central buckle
    tube(back, m.remoteRed, [[s * 0.035, 0.4, 0.002], [s * 0.05, 0.28, 0.03], [s * 0.03, 0.12, 0.036], [0, 0.03, 0.05]], 0.009);
  }
  cyl(back, m.chromeSpring, 0.02, 0.02, 0.018, 'z', 0, 0.035, 0.055, 20);
  seat.add(back);
  parent.add(seat);
}

function buildCockpit(body, m) {
  for (const x of [0.21, -0.21]) buildSeat(m, body, x);
  rbox(body, m.chassisPlastic, 0.1, 0.12, 0.7, 0, 1.16, -0.08, 0.03);
  bar(body, m.chromeSpring, [0, 1.2, 0.04], [0, 1.33, 0.0], 0.008);
  add(body, new THREE.SphereGeometry(0.022, 18, 12), m.remoteRed, 0, 1.34, -0.003);

  // Dashboard, instruments and steering wheel
  rbox(body, m.chassisPlastic, 0.86, 0.17, 0.2, 0, 1.33, 0.31, 0.04);
  rbox(body, m.chassisPlastic, 0.3, 0.09, 0.14, 0.21, 1.42, 0.31, 0.035);
  for (const [x, r] of [[0.16, 0.034], [0.26, 0.034], [0, 0.024], [-0.08, 0.024]]) {
    const y = r > 0.03 ? 1.415 : 1.36;
    const z = r > 0.03 ? 0.236 : 0.207;
    cyl(body, m.roofLedEmissive, r, r, 0.008, 'z', x, y, z, 28);
    add(body, new THREE.TorusGeometry(r, 0.005, 8, 28), m.chromeSpring, x, y, z - 0.004);
  }
  const wheel = new THREE.Group();
  wheel.position.set(0.21, 1.4, 0.13);
  wheel.rotation.x = 0.45;
  add(wheel, new THREE.TorusGeometry(0.088, 0.013, 14, 40), m.seat);
  for (let i = 0; i < 3; i += 1) {
    const spoke = new THREE.Group();
    spoke.rotation.z = (i / 3) * Math.PI * 2 + Math.PI / 6;
    rbox(spoke, m.darkMetal, 0.08, 0.018, 0.008, 0.044, 0, 0, 0.003);
    wheel.add(spoke);
  }
  cyl(wheel, m.gold, 0.022, 0.022, 0.02, 'z', 0, 0, 0, 24);
  body.add(wheel);
  bar(body, m.darkMetal, [0.21, 1.4, 0.14], [0.21, 1.33, 0.3], 0.013);

  // Fire extinguisher strapped behind the seats
  cyl(body, m.remoteRed, 0.042, 0.042, 0.26, 'x', 0, 1.2, -0.7, 28);
  for (const s of [1, -1]) {
    add(body, new THREE.SphereGeometry(0.042, 24, 12), m.remoteRed, s * 0.13, 1.2, -0.7);
    cyl(body, m.darkMetal, 0.045, 0.045, 0.02, 'x', s * 0.08, 1.2, -0.7, 28);
  }
  cyl(body, m.chromeSpring, 0.013, 0.016, 0.05, 'x', 0.185, 1.2, -0.7, 14);
}

function buildCage(body, m) {
  const c = m.rollCageBlack;
  const r = 0.026;
  const thin = 0.02;
  const cage = new THREE.Group();

  mirrored(cage, (g) => {
    // One continuous hoop: hood corner, A-pillar, roof rail, rear deck
    const path = roundPoly([[0.4, 1.48], [0.02, 2.02], [-0.82, 2.02], [-1.26, 1.52]], 0.09, false);
    const xAt = (z, y) => 0.38 + ((2.02 - y) / 0.54) * (z > -0.4 ? 0.08 : 0.065);
    for (let i = 1; i < path.length; i += 1) {
      bar(g, c, [xAt(path[i - 1].x, path[i - 1].y), path[i - 1].y, path[i - 1].x], [xAt(path[i].x, path[i].y), path[i].y, path[i].x], r);
    }
    bar(g, c, [0.47, 1.49, 0.38], [0.49, 1.49, -0.78], thin);
    bar(g, c, [0.485, 1.49, -0.34], [0.38, 2.02, -0.44], thin);
    bar(g, c, [0.49, 1.49, -0.74], [0.38, 2.02, -0.82], thin);
    bar(g, c, [0.485, 1.5, -0.72], [0.39, 1.98, -0.46], 0.014);
    bar(g, c, [0.46, 1.1, 0.44], [0.46, 1.12, -0.76], thin);
    // Front fender tube bends down to the nose
    tube(g, c, [[0.46, 1.48, 0.4], [0.45, 1.465, 0.75], [0.44, 1.43, 1.02], [0.38, 1.33, 1.24], [0.32, 1.24, 1.38]], thin);
    bar(g, c, [0.44, 1.44, 1.0], [0.34, 1.14, 0.92], thin);
    bar(g, c, [0.44, 1.43, 1.0], [0.33, 1.16, 1.24], 0.014);
    // Weld collars at the main nodes
    for (const p of [[0.46, 1.48, 0.4], [0.44, 1.44, 1.0], [0.49, 1.49, -0.74], [0.44, 1.52, -1.26]]) {
      add(g, new THREE.SphereGeometry(0.034, 18, 12), c, ...p);
    }
  });

  for (const [y, z, x, rad] of [[2.02, -0.02, 0.38, r], [1.48, 0.4, 0.46, thin], [2.02, -0.78, 0.38, r], [2.02, -0.42, 0.38, thin], [1.52, -1.26, 0.44, thin]]) {
    bar(cage, c, [x, y, z], [-x, y, z], rad);
  }
  bar(cage, c, [0.38, 2.0, -0.82], [-0.44, 1.52, -0.8], 0.014);
  bar(cage, c, [-0.38, 2.0, -0.82], [0.44, 1.52, -0.8], 0.014);

  // Front bull bar, perforated skid and recovery points
  tube(cage, c, [[0.36, 1.14, 1.32], [0.27, 1.19, 1.44], [0.15, 1.2, 1.47], [-0.15, 1.2, 1.47], [-0.27, 1.19, 1.44], [-0.36, 1.14, 1.32]], r, 0.3);
  tube(cage, c, [[0.32, 1.24, 1.38], [0.18, 1.3, 1.41], [-0.18, 1.3, 1.41], [-0.32, 1.24, 1.38]], thin, 0.3);
  for (const x of [-0.14, 0.14]) bar(cage, c, [x, 1.2, 1.465], [x, 1.3, 1.41], 0.014);
  const guard = add(cage, plateGeometry(roundPoly([[-0.2, -0.1], [0.2, -0.1], [0.27, 0.09], [-0.27, 0.09]], 0.025), 0.018, {
    bevel: 0.004, holes: [-0.15, -0.075, 0, 0.075, 0.15].map((x) => circlePoints(x, 0.005, 0.022, 20)),
  }), m.alloyBlack, 0, 1.085, 1.42);
  guard.rotation.x = 0.55;
  for (const x of [0.24, -0.24]) {
    const hook = add(cage, new THREE.TorusGeometry(0.03, 0.01, 10, 24, Math.PI * 1.6), m.remoteRed, x, 1.155, 1.475);
    hook.rotation.set(0, Math.PI / 2, 0.6);
  }
  body.add(cage);
}

function buildPanels(body, m) {
  // Floor tub and nose subframe
  rbox(body, m.chassisPlastic, 0.92, 0.08, 1.7, 0, 1.07, -0.04, 0.03);
  for (const x of [0.32, 0.21, 0.1, -0.1, -0.21, -0.32]) rbox(body, m.chassisPlastic, 0.025, 0.02, 0.5, x, 1.115, 0.02, 0.008);
  rbox(body, m.chassisPlastic, 0.62, 0.12, 0.54, 0, 1.18, 0.94, 0.03).rotation.x = 0.24;
  rbox(body, m.chassisPlastic, 0.72, 0.1, 0.68, 0, 1.34, 0.76, 0.04).rotation.x = 0.17;

  // Hood skin, scoop, louvres and quick-release pins
  const hoodMat = m.hoodDecal.clone();
  hoodMat.side = THREE.DoubleSide;
  add(body, createHoodGeometry(), hoodMat);
  const onHood = (u, t, lift = 0) => {
    const [x, y, z] = hoodPoint(u, t);
    return [x, y + lift, z];
  };
  const slope = (t) => {
    const a = hoodPoint(0, t - 0.02);
    const b = hoodPoint(0, t + 0.02);
    return Math.atan2(a[1] - b[1], b[2] - a[2]);
  };
  const scoop = new THREE.Group();
  scoop.position.set(...onHood(0, 0.52, 0.004));
  scoop.rotation.x = slope(0.52);
  rbox(scoop, m.alloyBlack, 0.17, 0.055, 0.26, 0, 0.012, -0.02, 0.024);
  rbox(scoop, m.darkMetal, 0.13, 0.03, 0.012, 0, 0.018, 0.108, 0.005);
  for (const x of [-0.044, -0.022, 0, 0.022, 0.044]) rbox(scoop, m.chassisPlastic, 0.005, 0.03, 0.012, x, 0.018, 0.112, 0.002);
  body.add(scoop);
  for (const s of [1, -1]) {
    for (let i = 0; i < 4; i += 1) {
      const t = 0.1 + i * 0.055;
      const vent = rbox(body, m.alloyBlack, 0.13, 0.012, 0.03, ...onHood(s * 0.58, t, 0.003), 0.005);
      vent.rotation.set(slope(t) - 0.25, 0, -s * 0.3);
    }
    for (const t of [0.08, 0.86]) {
      const p = onHood(s * 0.8, t, 0.004);
      cyl(body, m.chromeSpring, 0.02, 0.022, 0.008, 'y', ...p, 24);
      add(body, new THREE.SphereGeometry(0.009, 12, 8), m.chromeSpring, p[0], p[1] + 0.01, p[2]);
    }
  }

  // ROCK / MASTER MAX side plates
  for (const s of [1, -1]) {
    const side = new THREE.Group();
    side.position.set(s * 0.505, 1.29, -0.14);
    side.rotation.z = -s * 0.14;
    const plate = new THREE.Group();
    plate.rotation.y = (s * Math.PI) / 2;
    // Local x points rearward on the left and forward on the right
    const outline = [[-0.58, -0.09], [-0.47, -0.21], [0.5, -0.21], [0.58, -0.13], [0.58, 0.21], [-0.58, 0.21]].map(([x, y]) => [x * s, y]);
    decalPlate(plate, roundPoly(outline, 0.022), 1.16, 0.42, m.alloyBlack, s > 0 ? m.sideLeftDecal : m.sideRightDecal, m.chromeSpring);
    side.add(plate);
    body.add(side);

    // Louvred rear quarter plate
    const rear = new THREE.Group();
    rear.position.set(s * 0.485, 1.32, -1.02);
    rear.rotation.z = -s * 0.14;
    const quarter = [[-0.27, -0.18], [0.12, -0.18], [0.27, -0.02], [0.27, 0.18], [-0.27, 0.18]].map(([x, y]) => [x * s, y]);
    const slots = [0, 1, 2, 3].map((i) => {
      const x = (-0.17 + i * 0.075) * s;
      return roundPoly([[x - 0.035, -0.08], [x - 0.013, -0.08], [x + 0.035, 0.09], [x + 0.013, 0.09]], 0.006);
    });
    const mesh = add(rear, plateGeometry(roundPoly(quarter, 0.022), 0.03, { holes: slots, bevel: 0.007 }), m.alloyBlack);
    mesh.rotation.y = (s * Math.PI) / 2;
    body.add(rear);
  }

  // Roof plate
  const roof = new THREE.Group();
  roof.position.set(0, 2.066, -0.4);
  roof.rotation.x = -Math.PI / 2;
  decalPlate(roof, roundPoly([[-0.38, -0.36], [-0.32, -0.42], [0.32, -0.42], [0.38, -0.36], [0.38, 0.42], [-0.38, 0.42]], 0.025), 0.76, 0.84, m.alloyBlack, m.roofDecal, m.chromeSpring);
  body.add(roof);
}

function buildLights(body, m) {
  bar(body, m.rollCageBlack, [-0.34, 2.095, 0.02], [0.34, 2.095, 0.02], 0.016);
  const roofLedMeshes = [];
  for (const px of [-0.21, 0, 0.21]) {
    const pod = new THREE.Group();
    pod.position.set(px, 2.165, 0.04);
    rbox(pod, m.rollCageBlack, 0.165, 0.115, 0.075, 0, 0, 0, 0.018);
    for (let i = -3; i <= 3; i += 1) rbox(pod, m.darkMetal, 0.008, 0.1, 0.035, i * 0.021, 0, -0.05, 0.003);
    add(pod, plateGeometry(roundPoly(rectPoints(0, 0, 0.16, 0.11), 0.02), 0.014, {
      bevel: 0.004, holes: [roundPoly(rectPoints(0, 0, 0.134, 0.084), 0.012)],
    }), m.darkMetal, 0, 0, 0.05);
    rbox(pod, m.darkMetal, 0.132, 0.082, 0.006, 0, 0, 0.037, 0.002);
    // Six individual emitters behind the bezel
    for (const x of [-0.042, 0, 0.042]) {
      for (const y of [-0.021, 0.021]) {
        roofLedMeshes.push(rbox(pod, m.roofLedEmissive, 0.034, 0.034, 0.012, x, y, 0.041, 0.005));
      }
    }
    for (const s of [1, -1]) {
      rbox(pod, m.rollCageBlack, 0.008, 0.075, 0.03, s * 0.088, -0.03, 0, 0.003);
      cyl(pod, m.chromeSpring, 0.01, 0.01, 0.012, 'x', s * 0.095, 0, 0, 6);
    }
    body.add(pod);
  }

  // Blue headlights under the nose
  const frontLedMeshes = [];
  for (const s of [1, -1]) {
    const x = s * 0.16;
    cyl(body, m.rollCageBlack, 0.064, 0.05, 0.1, 'z', x, 1.245, 1.25, 32);
    add(body, new THREE.TorusGeometry(0.058, 0.009, 12, 36), m.chromeSpring, x, 1.245, 1.302);
    const lens = add(body, new THREE.SphereGeometry(0.048, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), m.blueLedEmissive, x, 1.245, 1.296);
    lens.rotation.x = Math.PI / 2;
    lens.scale.y = 0.45;
    frontLedMeshes.push(lens);
    bar(body, m.rollCageBlack, [x, 1.2, 1.26], [x, 1.13, 1.2], 0.014);
  }
  const frontBlueLight = new THREE.PointLight(0x1da8ff, 3.8, 3.8, 1.8);
  frontBlueLight.position.set(0, 1.22, 1.48);
  body.add(frontBlueLight);
  return { roofLedMeshes, frontLedMeshes, frontBlueLight };
}

// Revolve [radius, rearward] pairs about the thrust axis
function turned(parent, material, points, segments = 64) {
  const geo = new THREE.LatheGeometry(points.map(([r, d]) => new THREE.Vector2(r, d)), segments);
  geo.rotateX(-Math.PI / 2);
  return add(parent, geo, material);
}

function buildJet(body, m) {
  const jet = new THREE.Group();
  jet.position.set(0, 1.62, -1.24);
  jet.rotation.x = -0.14;

  // Barrel with intake lip, clamp bands and stepped nozzle
  const shell = m.chassisPlastic.clone();
  shell.side = THREE.DoubleSide;
  turned(jet, shell, [
    [0.15, -0.2], [0.2, -0.2], [0.232, -0.17], [0.25, -0.1], [0.255, 0.05], [0.262, 0.2], [0.262, 0.3], [0.25, 0.34], [0.243, 0.36],
  ]);
  for (const d of [-0.1, 0.06, 0.22]) {
    turned(jet, m.darkMetal, [[0.255, d - 0.02], [0.272, d - 0.016], [0.272, d + 0.016], [0.255, d + 0.02]]);
    rbox(jet, m.chromeSpring, 0.05, 0.022, 0.028, 0.19, 0.2, -d, 0.006).rotation.z = -0.8;
  }
  turned(jet, m.gold, [[0.262, 0.265], [0.27, 0.27], [0.27, 0.285], [0.262, 0.29]]);

  // Overlapping exhaust petals
  const petal = plateGeometry(roundPoly([[-0.036, 0], [0.036, 0], [0.028, 0.1], [-0.028, 0.1]], 0.008), 0.012, { bevel: 0.004 });
  for (let i = 0; i < 18; i += 1) {
    const holder = new THREE.Group();
    holder.rotation.z = (i / 18) * Math.PI * 2;
    const p = add(holder, petal, m.darkMetal, 0, 0.255, -0.335);
    p.rotation.x = -Math.PI / 2 - 0.16;
    jet.add(holder);
  }

  // Glowing ring, stator vanes and mist emitter cone
  turned(jet, m.darkMetal, [[0.232, 0.36], [0.226, 0.3], [0.226, 0.22]]).material = Object.assign(m.darkMetal.clone(), { side: THREE.DoubleSide });
  const redRing = add(jet, new THREE.TorusGeometry(0.19, 0.02, 16, 64), m.jetRedEmissive, 0, 0, -0.35);
  const innerRing = add(jet, new THREE.TorusGeometry(0.1, 0.009, 12, 48), m.jetRedEmissive, 0, 0, -0.335);
  cyl(jet, m.rollCageBlack, 0.225, 0.225, 0.02, 'z', 0, 0, -0.24, 48);
  for (let i = 0; i < 14; i += 1) {
    const holder = new THREE.Group();
    holder.rotation.z = (i / 14) * Math.PI * 2;
    rbox(holder, m.chromeSpring, 0.01, 0.12, 0.05, 0, 0.13, -0.29, 0.004).rotation.y = 0.6;
    jet.add(holder);
  }
  const emitterCore = turned(jet, m.jetRedEmissive, [[0.074, 0.26], [0.07, 0.3], [0.05, 0.35], [0.024, 0.385], [0, 0.395]], 40);
  const jetRedLight = new THREE.PointLight(0xff1e6e, 5.2, 4.4, 1.6);
  jetRedLight.position.set(0, 0, -0.52);
  jet.add(jetRedLight);

  // Water tank with ribs, level window, knurled cap and feed hoses
  rbox(jet, m.chassisPlastic, 0.42, 0.2, 0.5, 0, 0.26, 0.05, 0.05);
  for (const z of [-0.12, -0.02, 0.18]) rbox(jet, m.chassisPlastic, 0.436, 0.212, 0.022, 0, 0.26, z, 0.045);
  cyl(jet, m.darkMetal, 0.074, 0.082, 0.03, 'y', 0, 0.37, 0.08, 40);
  cyl(jet, m.remoteRed, 0.062, 0.064, 0.045, 'y', 0, 0.402, 0.08, 40);
  for (let i = 0; i < 20; i += 1) {
    const a = (i / 20) * Math.PI * 2;
    rbox(jet, m.remoteRed, 0.01, 0.042, 0.01, Math.cos(a) * 0.064, 0.402, 0.08 + Math.sin(a) * 0.064, 0.003);
  }
  rbox(jet, m.remoteRed, 0.085, 0.018, 0.02, 0, 0.43, 0.08, 0.007);
  for (const s of [1, -1]) {
    rbox(jet, m.darkMetal, 0.012, 0.075, 0.15, s * 0.213, 0.27, 0.08, 0.005);
    rbox(jet, m.fluid, 0.012, 0.05, 0.12, s * 0.217, 0.27, 0.08, 0.005);
    tube(jet, m.rollCageBlack, [[s * 0.13, 0.33, 0.29], [s * 0.2, 0.31, 0.38], [s * 0.27, 0.12, 0.34], [s * 0.262, 0.02, 0.16], [s * 0.24, 0.03, 0.06]], 0.016);
    cyl(jet, m.gold, 0.023, 0.023, 0.03, 'z', s * 0.13, 0.33, 0.3, 6);
    // Cradle down to the rear deck
    bar(jet, m.rollCageBlack, [s * 0.2, -0.16, 0.08], [s * 0.36, -0.12, 0.05], 0.02);
  }

  // Swept fins with lightening cut-outs, gold edge stripe and mounts
  const outline = [[-0.04, 0.1], [0.0, 0.0], [0.42, 0.05], [0.6, 0.36], [0.44, 0.42], [0.14, 0.26]];
  const cutouts = [
    roundPoly([[0.12, 0.08], [0.22, 0.095], [0.27, 0.23], [0.17, 0.2]], 0.018),
    roundPoly([[0.28, 0.105], [0.38, 0.12], [0.43, 0.28], [0.335, 0.26]], 0.018),
  ];
  mirrored(jet, (g) => {
    const fin = new THREE.Group();
    fin.position.set(0.45, -0.06, 0.02);
    fin.rotation.set(0, 0.12, -0.24);
    const face = new THREE.Group();
    face.rotation.y = Math.PI / 2;
    add(face, plateGeometry(roundPoly(outline, 0.02), 0.04, { holes: cutouts, bevel: 0.01 }), m.alloyBlack);
    const stripe = roundPoly([[0.455, 0.1], [0.475, 0.103], [0.575, 0.345], [0.545, 0.36]], 0.006);
    add(face, plateGeometry(stripe, 0.046, { bevel: 0.002 }), m.gold, 0, 0, 0.003);
    for (const [x, y] of [[0.05, 0.06], [0.05, 0.13]]) cyl(face, m.chromeSpring, 0.013, 0.013, 0.012, 'z', x, y, 0.004, 6);
    fin.add(face);
    g.add(fin);
    rbox(g, m.chassisPlastic, 0.2, 0.05, 0.12, 0.35, 0.02, -0.06, 0.015);
  });

  body.add(jet);
  return { jetAssembly: jet, jetRedLight, redJetMeshes: [redRing, innerRing, emitterCore] };
}

export function buildCarBody(baseMaterials) {
  const m = {
    ...baseMaterials,
    gold: new THREE.MeshStandardMaterial({ color: 0xd99a12, metalness: 0.85, roughness: 0.28 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.85 }),
    fluid: new THREE.MeshStandardMaterial({ color: 0xe04a9a, roughness: 0.15, emissive: 0x7a1248, emissiveIntensity: 0.5 }),
  };
  const bodyGroup = new THREE.Group();
  buildPanels(bodyGroup, m);
  buildCockpit(bodyGroup, m);
  buildCage(bodyGroup, m);
  const lights = buildLights(bodyGroup, m);
  const jet = buildJet(bodyGroup, m);
  return { bodyGroup, ...lights, ...jet };
}
