// Black water-mist RC car with angular armour, twin nose guns, folded rear wings and a glowing jet.
// Floor y = 0, front = +Z, the car's left = +X. Drawn in the photo's proportions, then scaled to its place on the turntable.
import * as THREE from 'three';
import { aroundAxle, lathe, lugGeometry } from './chassisAndWheels.js';
import { add, bar, cyl, mappedBox, mirrored, plateGeometry, rbox, roundPoly, sideGeometry } from './shapes.js';

const SCALE = 0.88;
const TIRE_R = 0.56;
const AXLE_Z = 1.47;
const TRACK_X = 1.07;
export const NOZZLE = new THREE.Vector3(0, 1.02 * SCALE, -1.98 * SCALE);

const { lerp } = THREE.MathUtils;
const V = (p) => new THREE.Vector3(...p);

/* ---------- faceted panels ---------- */

function flat(positions) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

// Plate through the given corners, its face turned towards `out`, with a thin bevel that catches the light
function slab(parent, material, corners, out, t = 0.05, b = 0.009) {
  let P = corners.map(V);
  const n = new THREE.Vector3();
  P.forEach((p, i) => {
    const q = P[(i + 1) % P.length];
    n.x += (p.y - q.y) * (p.z + q.z);
    n.y += (p.z - q.z) * (p.x + q.x);
    n.z += (p.x - q.x) * (p.y + q.y);
  });
  n.normalize();
  if (n.dot(V(out)) < 0) {
    P = P.reverse();
    n.negate();
  }
  const u = P[1].clone().sub(P[0]);
  u.addScaledVector(n, -u.dot(n)).normalize();
  const v = n.clone().cross(u);
  const flatPts = P.map((p) => new THREE.Vector2(p.dot(u), p.dot(v)));
  const inner = P.map((p, i) => {
    const edge = (a, c) => c.clone().sub(a).normalize();
    const e0 = edge(flatPts[(i + P.length - 1) % P.length], flatPts[i]);
    const e1 = edge(flatPts[i], flatPts[(i + 1) % P.length]);
    const m = new THREE.Vector2(-e0.y - e1.y, e0.x + e1.x);
    m.multiplyScalar(b / Math.max(0.35, 1 + e0.dot(e1)));
    return p.clone().addScaledVector(u, m.x).addScaledVector(v, m.y);
  });
  const rim = P.map((p) => p.clone().addScaledVector(n, -b));
  const base = P.map((p) => p.clone().addScaledVector(n, -t));
  const pos = [];
  const tri = (...pts) => pts.forEach((p) => pos.push(p.x, p.y, p.z));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(flatPts, [])) {
    tri(inner[i], inner[j], inner[k]);
    tri(base[i], base[k], base[j]);
  }
  for (let i = 0; i < P.length; i += 1) {
    const j = (i + 1) % P.length;
    tri(rim[i], rim[j], inner[j]);
    tri(rim[i], inner[j], inner[i]);
    tri(base[i], base[j], rim[j]);
    tri(base[i], rim[j], rim[i]);
  }
  return add(parent, flat(pos), material);
}

// Fills in the one coordinate left open so that the point lies in the plane of three others
function onPlane([a, b, c], p) {
  const n = V(b).sub(V(a)).cross(V(c).sub(V(a)));
  const k = p.indexOf(null);
  const rest = [0, 1, 2].filter((i) => i !== k).reduce((sum, i) => sum + n.getComponent(i) * (p[i] - a[i]), 0);
  return p.map((v, i) => (i === k ? a[k] - rest / n.getComponent(k) : v));
}

const flipX = (p) => [-p[0], p[1], p[2]];

// The same plate across the middle of the car: give the +X corners from front to rear
function centre(parent, material, half, out, t, b) {
  return slab(parent, material, [...half, ...half.map(flipX).reverse()], out, t, b);
}

// Hull from cross-sections [z, [x, y]...] listed bottom centre to top centre
function loft(parent, material, sections) {
  const pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const rows = sections.map(([z, ...pts]) => pts.map(([x, y]) => [x, y, z]));
  for (let j = 0; j < rows.length - 1; j += 1) {
    const [f, r] = [rows[j], rows[j + 1]];
    for (let i = 0; i < f.length - 1; i += 1) {
      quad(f[i], r[i], r[i + 1], f[i + 1]);
      quad(...[f[i], f[i + 1], r[i + 1], r[i]].map(flipX));
    }
  }
  for (const [row, front] of [[rows[0], true], [rows[rows.length - 1], false]]) {
    for (let i = 0; i < row.length - 1; i += 1) {
      const cap = [row[i], row[i + 1], flipX(row[i + 1]), flipX(row[i])];
      quad(...(front ? cap : cap.reverse()));
    }
  }
  return add(parent, flat(pos), material);
}

// Panel drawn in (z, y) between two distances from the middle of the car
const side = (parent, material, points, x0, x1, options) => add(parent, sideGeometry(points, x0, x1, () => 0, options), material);

const box = (parent, material, x0, x1, y0, y1, z0, z1, r = 0.012) =>
  rbox(parent, material, x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, r);

/* ---------- nose, hood and guns ---------- */

const hoodY = (z, lift = 0) => 1 + (2.08 - z) * 0.178 + lift;
const onHood = (points, lift = 0) => points.map(([x, z]) => [x, hoodY(z, lift), z]);
const UP = [0, 1, 0.2];

function buildNose(body, m) {
  // Middle panel, yellow cross bar and the two stripes running to the nose
  centre(body, m.panel, onHood([[0.3, 2.1], [0.38, 1.95], [0.32, 1.4]], 0.02), UP);
  centre(body, m.paint, onHood([[0.38, 1.52], [0.33, 1.32]], 0.05), UP, 0.06);
  centre(body, m.yellow, onHood([[0.2, 1.49], [0.175, 1.355]], 0.056), UP, 0.02, 0.003);
  // Deep air intake under the cowl
  centre(body, m.void, onHood([[0.3, 1.34], [0.25, 1.0]], 0.004), UP, 0.02);
  centre(body, m.void, [[0.25, 1.15, 1.03], [0.25, 1.35, 1.03]], [0, 0, 1], 0.02);
  centre(body, m.panel, [[0.235, 1.365, 1.08], [0.29, 1.41, 0.92], [0.42, 1.5, 0.66]], [0, 1, 0.4]);
  centre(body, m.void, [[0.2, 1.382, 1.035], [0.2, 1.386, 1.02]], [0, 1, 0.4], 0.01, 0.001);

  mirrored(body, (g) => {
    slab(g, m.yellow, onHood([[0.17, 1.53], [0.255, 1.53], [0.262, 1.74], [0.305, 2.07], [0.272, 2.07], [0.222, 1.78], [0.205, 1.8]], 0.027), UP, 0.02, 0.003);
    slab(g, m.void, onHood([[0.282, 1.8], [0.288, 1.8], [0.317, 2.06], [0.31, 2.06]], 0.024), UP, 0.01, 0.001);
    // Raised arm beside the intake
    slab(g, m.paint, [[0.3, hoodY(1.4, 0.06), 1.4], [0.44, hoodY(1.36, 0.05), 1.36], [0.38, 1.43, 0.88], [0.255, 1.42, 0.93]], UP, 0.11);
    // Hood flanks
    slab(g, m.paint, [[0.4, 1.02, 2.09], [0.62, 0.93, 2.12], [0.66, 1.08, 1.66], [0.44, 1.14, 1.4], [0.4, 1.045, 1.93]], [0.3, 1, 0], 0.07);
    slab(g, m.paint, [[0.45, 1.15, 1.38], [0.66, 1.09, 1.64], [0.76, 1.25, 1.12], [0.8, 1.36, 0.72], [0.46, 1.49, 0.66], [0.4, 1.38, 0.9]], [0.3, 1, 0], 0.07);
    slab(g, m.void, [[0.52, 1.225, 1.2], [0.7, 1.255, 1.05], [0.72, 1.282, 0.98], [0.52, 1.262, 1.1]], [0.3, 1, 0], 0.03, 0.001);
    // Step marks at the front corners
    for (const [x, z] of [[0.47, 2.0], [0.49, 1.93], [0.51, 1.86]]) {
      slab(g, m.void, [[x, 1.115 - x * 0.18 + (2 - z) * 0.14, z], [x + 0.08, 1.082 - x * 0.18 + (2 - z) * 0.15, z], [x + 0.08, 1.084 - x * 0.18 + (2 - z) * 0.15, z - 0.012], [x, 1.117 - x * 0.18 + (2 - z) * 0.14, z - 0.012]], UP, 0.012, 0.001);
    }

    // Stepped blocks over the lamps
    mappedBox(g, m.paint, (x, y, z) => [x > 0 ? 0.555 : 0.36, y > 0 ? (z > 0 ? 0.92 : 1.01) : 0.73, z > 0 ? 2.38 : 2.05]);
    mappedBox(g, m.paint, (x, y, z) => [x > 0 ? 0.74 : 0.565, y > 0 ? (z > 0 ? 0.9 : 0.97) - (x > 0 ? 0.03 : 0) : 0.73, z > 0 ? (x > 0 ? 2.2 : 2.27) : 2.0]);
    // Faceted cheek armour
    slab(g, m.panel, [[0.45, 0.7, 2.4], [0.72, 0.7, 2.22], [0.66, 0.42, 2.33], [0.5, 0.36, 2.44]], [0.2, 0, 1], 0.16);
    slab(g, m.panel, [[0.72, 0.7, 2.22], [0.77, 0.66, 1.98], [0.72, 0.36, 1.98], [0.66, 0.42, 2.33]], [1, 0, 0.3], 0.06);
    slab(g, m.paint, [[0.5, 0.36, 2.44], [0.66, 0.42, 2.33], [0.72, 0.36, 1.98], [0.54, 0.34, 2.1]], [0.2, -1, 0.3], 0.03);
    // Struts between bumper and nose
    bar(g, m.trim, [0.12, 0.62, 2.1], [0.2, 0.32, 2.5], 0.02);
    bar(g, m.trim, [0.38, 0.6, 2.1], [0.42, 0.3, 2.32], 0.02);

    // Guns
    mappedBox(g, m.paint, (x, y, z) => [x > 0 ? 0.295 : 0.095, y > 0 ? (x > 0 ? 1.235 : 1.27) : 1.05, z > 0 ? 2.42 : (y > 0 ? 1.88 : 1.8)]);
    mappedBox(g, m.trim, (x, y, z) => [x > 0 ? 0.31 : 0.2, y > 0 ? 1.2 : 1.1, z > 0 ? 2.3 : 2.06]);
    mappedBox(g, m.paint, (x, y, z) => [(x > 0 ? 0.25 : 0.12) + (z > 0 ? (x > 0 ? -0.015 : 0.015) : 0), y > 0 ? (z > 0 ? 1.215 : 1.24) : 1.11, z > 0 ? 2.68 : 2.4]);
    box(g, m.trim, 0.15, 0.22, 1.25, 1.29, 2.0, 2.22);
    box(g, m.trim, 0.165, 0.205, 1.24, 1.275, 2.3, 2.4, 0.006);
    cyl(g, m.steel, 0.03, 0.03, 0.26, 'z', 0.185, 1.165, 2.76, 20);
    cyl(g, m.trim, 0.04, 0.04, 0.05, 'z', 0.185, 1.165, 2.69, 20);
    cyl(g, m.void, 0.017, 0.017, 0.004, 'z', 0.185, 1.165, 2.891, 16);
  });

  // Middle block, wedge between the guns and their mount
  mappedBox(body, m.paint, (x, y, z) => [x * (z > 0 ? 0.13 : 0.19), y > 0 ? (z > 0 ? 0.93 : 1.0) : 0.66, z > 0 ? 2.5 : 2.05]);
  mappedBox(body, m.panel, (x, y, z) => [x * (z > 0 ? 0.075 : 0.12), y > 0 ? (z > 0 ? 1.07 : 1.17) : 0.98, z > 0 ? 2.6 : 2.2]);
  mappedBox(body, m.trim, (x, y, z) => [x * 0.24, y > 0 ? 1.09 : 0.94, z > 0 ? 2.42 : 1.92]);
  for (let i = 0; i < 4; i += 1) box(body, m.trim, -0.46, 0.46, 0.4 + i * 0.075, 0.425 + i * 0.075, 2.06, 2.17, 0.006);

  // Splitter with its open frame over a dark undertray
  box(body, m.void, -0.55, 0.55, 0.17, 0.2, 1.8, 2.36);
  box(body, m.void, -0.32, 0.32, 0.17, 0.2, 2.3, 2.55);
  box(body, m.void, -0.6, 0.6, 0.2, 0.46, 1.8, 2.08);
  const lip = [[-0.36, 2.62], [0.36, 2.62], [0.67, 2.3], [0.7, 1.96], [-0.7, 1.96], [-0.67, 2.3]];
  const hole = [[-0.27, 2.49], [0.27, 2.49], [0.5, 2.26], [0.5, 2.1], [-0.5, 2.1], [-0.5, 2.26]].map(([x, z]) => new THREE.Vector2(x, z));
  const splitter = plateGeometry(roundPoly(lip, 0.01), 0.21, { bevel: 0.016, holes: [hole] });
  splitter.rotateX(Math.PI / 2);
  add(body, splitter, m.paint, 0, 0.15, 0);
}

/* ---------- cockpit ---------- */

const ROOF = { x: 0.59, z: 0.83, mid: -0.21 };
const brimY = (z) => (z > -0.1 ? lerp(1.6, 1.655, (z + 0.1) / 0.7) : lerp(1.6, 1.55, (-0.1 - z) / 0.9));
function roofY(x, z) {
  const r = Math.min(1, Math.hypot(x / ROOF.x, (z - ROOF.mid) / ROOF.z));
  return brimY(z) + 0.125 * (1 - r ** 2.3);
}

// Smooth skin between closed rings of points
function skin(parent, material, rings, keep = () => true) {
  const n = rings[0].length;
  const pos = rings.flat(2);
  const idx = [];
  for (let j = 0; j < rings.length - 1; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const k = (i + 1) % n;
      if (!keep(rings[j][i], rings[j][k])) continue;
      const [a, b, c, d] = [j * n + i, j * n + k, (j + 1) * n + k, (j + 1) * n + i];
      idx.push(a, b, c, a, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return add(parent, geo, material);
}

const SEG = 72;
const ring = (fn) => Array.from({ length: SEG }, (_, i) => {
  // Counter-clockwise seen from above
  const a = (i / SEG) * Math.PI * 2;
  return fn(Math.sin(a), Math.cos(a));
});

// Strip painted on the roof along a path of [x, z, width]
function drape(parent, material, path, lift = 0.004) {
  const pts = [];
  path.forEach((p, i) => {
    if (!i) return pts.push(p);
    const q = path[i - 1];
    for (let k = 1; k <= 8; k += 1) pts.push(q.map((v, c) => lerp(v, p[c], k / 8)));
    return null;
  });
  const pos = [];
  const idx = [];
  pts.forEach(([x, z, w], i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = ((b[1] - a[1]) / l) * w * 0.5;
    const nz = (-(b[0] - a[0]) / l) * w * 0.5;
    for (const s of [1, -1]) pos.push(x + nx * s, roofY(x + nx * s, z + nz * s) + lift, z + nz * s);
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) {
    geo.setIndex(idx.reverse());
    geo.computeVertexNormals();
  }
  return add(parent, geo, material);
}

function buildCockpit(body, m) {
  const sill = (grow) => ring((s, c) => [s * (0.62 + grow), 1.5 - 0.05 * Math.max(0, c), -0.08 + c * (0.86 + grow)]);
  const brim = (r, dy) => ring((s, c) => {
    const z = ROOF.mid + c * ROOF.z * r;
    return [s * ROOF.x * r, brimY(z) + dy, z];
  });
  // Smooth collar from the hood up to the window sill
  skin(body, m.paint, [
    ring((s, c) => [s * 0.84, 1.33 - 0.03 * c, -0.03 + c * 1.02]),
    ring((s, c) => [s * 0.75, 1.44 - 0.04 * c, -0.06 + c * 0.95]),
    sill(0.02),
    sill(-0.01),
  ]);
  const glazed = (p, q) => Math.min(p[2], q[2]) > -0.34;
  skin(body, m.paint, [sill(0), brim(0.92, -0.045)], (p, q) => !glazed(p, q));
  skin(body, m.glass, [sill(0), brim(0.92, -0.045)], glazed);
  skin(body, m.void, [sill(-0.05), brim(0.84, -0.05)], glazed);
  // Slim window posts
  mirrored(body, (g) => {
    bar(g, m.paint, [0.28, 1.455, 0.69], [0.25, 1.6, 0.48], 0.013);
    bar(g, m.trim, [0.605, 1.495, 0.12], [0.53, 1.565, -0.08], 0.009);
    bar(g, m.paint, [0.6, 1.5, -0.33], [0.54, 1.55, -0.35], 0.02);
  });

  // Domed roof over a sharp brim
  const domes = [];
  for (let k = 0; k <= 12; k += 1) {
    const r = Math.cos((k / 12) * Math.PI * 0.5 * 0.999);
    domes.push(ring((s, c) => {
      const x = s * ROOF.x * r;
      const z = ROOF.mid + c * ROOF.z * r;
      return [x, roofY(x, z), z];
    }));
  }
  skin(body, m.paint, [brim(0.9, -0.05), brim(0.985, -0.045), brim(1.005, -0.02), ...domes]);
  // Yellow line: up the middle, then stepping down to both sides
  drape(body, m.yellow, [[0, 0.585, 0.04], [0, -0.1, 0.062]]);
  drape(body, m.seam, [[-0.058, 0.55, 0.012], [-0.06, -0.06, 0.012]]);
  drape(body, m.seam, [[0.058, 0.55, 0.012], [0.06, -0.06, 0.012]]);
  mirrored(body, (g) => {
    drape(g, m.yellow, [[-0.01, -0.08, 0.075], [0.09, -0.12, 0.07], [0.15, -0.24, 0.07], [0.32, -0.27, 0.072], [0.52, -0.42, 0.075]]);
    drape(g, m.seam, [[0, -0.15, 0.012], [0.07, -0.17, 0.012], [0.13, -0.3, 0.012], [0.31, -0.33, 0.012], [0.5, -0.47, 0.012]]);
    drape(g, m.seam, [[0, -0.62, 0.01], [0.47, -0.56, 0.01]]);
    for (let i = 0; i < 6; i += 1) {
      const a = 2.28 + i * 0.12;
      drape(g, m.void, [0.7, 0.93].map((r) => [Math.sin(a) * ROOF.x * r, ROOF.mid + Math.cos(a) * ROOF.z * r, 0.022]));
    }
  });
}

/* ---------- flanks ---------- */

const OUT = [1, 0, 0];

function buildFlanks(body, m) {
  mirrored(body, (g) => {
    // Shoulder armour from the hood edge to the cockpit
    slab(g, m.paint, [[0.6, 1.07, 1.8], [0.68, 1.25, 1.24], [0.9, 1.22, 1.17]], [0.2, 1, 0], 0.05);
    slab(g, m.paint, [[0.68, 1.25, 1.24], [0.78, 1.41, 0.58], [0.94, 1.31, 0.7], [0.9, 1.22, 1.17]], [0.3, 1, 0], 0.05);
    slab(g, m.paint, [[0.6, 1.07, 1.8], [0.9, 1.22, 1.17], [0.88, 1.07, 1.19], [0.62, 0.97, 1.76]], [1, 0, 0.5], 0.05);
    slab(g, m.paint, [[0.9, 1.22, 1.17], [0.94, 1.31, 0.7], [0.93, 1.14, 0.68], [0.88, 1.07, 1.19]], OUT, 0.05);
    slab(g, m.paint, [[0.78, 1.41, 0.58], [0.94, 1.31, 0.7], [0.93, 1.14, 0.68], [0.78, 1.18, 0.5]], [0.3, 0, -1], 0.04);
    mappedBox(g, m.paint, (x, y, z) => [x > 0 ? (y > 0 ? 0.93 : 0.96) : 0.72, y > 0 ? (z > 0 ? 1.27 : 1.32) : 1.12, z > 0 ? 1.1 : 0.84]);
    for (const [z, y] of [[1.5, 1.1], [1.36, 1.135]]) {
      slab(g, m.void, [[0.775, y, z], [0.832, y + 0.02, z - 0.105], [0.832, y - 0.035, z - 0.105], [0.775, y - 0.045, z]], [1, 0, 0.5], 0.02, 0.001);
    }

    // Side scoop: lip, dark throat with a vane, and the grey cowling behind it
    const tip = [0.79, 1.37, 0.62];
    slab(g, m.panel, [tip, [1.0, 1.27, 0.06], [0.98, 1.27, -0.26], [0.74, 1.3, -0.26], [0.72, 1.36, 0.45]], [0, 1, 0], 0.05);
    slab(g, m.paint, [tip, [1.0, 1.27, 0.06], [0.98, 1.27, -0.26], [0.82, 1.14, -0.3], [0.8, 1.2, 0.4]], [1, -0.6, 0], 0.04);
    slab(g, m.void, [[0.77, 1.37, 0.5], [0.77, 1.5, -0.02], [0.77, 1.46, -0.28], [0.77, 1.28, -0.28]], OUT, 0.02, 0.001);
    slab(g, m.trim, [[0.78, 1.3, 0.1], [0.95, 1.275, 0.04], [0.86, 1.46, -0.14], [0.78, 1.47, -0.08]], [0, 0, 1], 0.025, 0.004);
    slab(g, m.panel, [tip, [0.83, 1.5, -0.04], [0.66, 1.56, -0.1], [0.68, 1.5, 0.3]], [0.3, 1, 0], 0.045);
    slab(g, m.panel, [[0.83, 1.5, -0.04], [0.92, 1.47, -0.15], [0.86, 1.46, -0.86], [0.6, 1.56, -0.88], [0.62, 1.565, -0.1]], [0.2, 1, 0], 0.05);
    slab(g, m.panel, [[0.92, 1.47, -0.15], [1.02, 1.28, -0.27], [0.9, 1.2, -0.62], [0.86, 1.46, -0.86]], [1, 0.3, 0], 0.05);
    slab(g, m.paint, [[1.02, 1.28, -0.27], [0.9, 1.2, -0.62], [0.8, 1.12, -0.4], [0.82, 1.15, -0.28]], [0.5, -1, 0], 0.04);

    // Emblem panel with its triangular vent, the slope above and the chin below
    const vent = [[-0.24, 0.775], [-0.58, 0.715], [-0.58, 0.92]].map(([z, y]) => new THREE.Vector2(z, y));
    side(g, m.paint, [[0.38, 1.12], [0.33, 0.86], [-0.96, 0.61], [-1.0, 1.0]], 0.8, 0.87, { bevel: 0.012, holes: [vent] });
    side(g, m.void, [[-0.2, 0.76], [-0.62, 0.69], [-0.62, 0.95]], 0.77, 0.8, { bevel: 0 });
    slab(g, m.trim, [[0.8, 0.8, -0.38], [0.86, 0.77, -0.36], [0.86, 0.75, -0.42], [0.8, 0.9, -0.5]], [0, 0, 1], 0.02, 0.003);
    slab(g, m.paint, [[0.86, 1.13, 0.38], [0.86, 1.01, -1.0], [0.72, 1.2, -1.0], [0.74, 1.24, 0.34]], [1, 1, 0], 0.05);
    slab(g, m.panel, [[0.868, 0.85, 0.325], [0.868, 0.755, -0.165], [0.77, 0.53, -0.165], [0.78, 0.63, 0.29]], [1, -0.6, 0], 0.05);
    slab(g, m.panel, [[0.868, 0.752, -0.18], [0.868, 0.605, -0.95], [0.77, 0.41, -0.86], [0.77, 0.525, -0.18]], [1, -0.6, 0], 0.05);
    slab(g, m.paint, [[0.77, 0.63, 0.3], [0.77, 0.41, -0.86], [0.6, 0.32, -0.9], [0.6, 0.4, 0.6]], [0.6, -1, 0], 0.05);
    // Tapered pylon ahead of the rear wheel
    slab(g, m.paint, [[0.78, 1.36, -0.86], [0.74, 1.32, -1.1], [0.93, 0.99, -1.13], [0.93, 1.03, -0.67]], OUT, 0.06);

    // Fairing behind the front wheel, louvred box and pipes
    slab(g, m.trim, [[0.66, 1.0, 1.2], [0.9, 1.04, 0.66], [0.9, 0.9, 0.4], [0.72, 0.42, 0.66], [0.62, 0.42, 1.08]], [1, 0, 0.3], 0.06);
    slab(g, m.trim, [[0.9, 0.9, 0.4], [0.72, 0.42, 0.66], [0.68, 0.44, 0.3], [0.8, 0.8, 0.3]], [1, 0, -0.3], 0.04);
    box(g, m.trim, 0.72, 0.9, 0.9, 1.1, 0.4, 0.62);
    for (const y of [0.94, 1.0, 1.06]) box(g, m.void, 0.89, 0.905, y, y + 0.03, 0.42, 0.6, 0.004);
    const louvre = new THREE.Group();
    louvre.position.set(0.84, 0.66, 0.3);
    louvre.rotation.x = -0.12;
    rbox(louvre, m.trim, 0.24, 0.12, 0.44, 0, 0, 0, 0.012);
    for (let i = 0; i < 7; i += 1) rbox(louvre, m.paint, 0.2, 0.03, 0.03, 0.012, 0.068, -0.18 + i * 0.06, 0.006);
    g.add(louvre);
    for (const [y, z] of [[0.5, 0.52], [0.48, 0.2]]) {
      cyl(g, m.trim, 0.055, 0.055, 0.2, 'x', 0.8, y, z, 24);
      cyl(g, m.void, 0.032, 0.032, 0.012, 'x', 0.902, y, z, 20);
    }
    bar(g, m.trim, [0.86, 0.5, 0.52], [0.86, 0.48, 0.2], 0.018);
    bar(g, m.trim, [0.86, 0.48, 0.2], [0.84, 0.6, -0.04], 0.018);
  });
  buildEmblem(body, m);
}

function buildEmblem(body, m) {
  const oval = (a, b) => Array.from({ length: 48 }, (_, i) => [Math.cos((i / 48) * Math.PI * 2) * a, Math.sin((i / 48) * Math.PI * 2) * b]);
  const half = [
    [0, 0.045], [0.014, 0.045], [0.022, 0.07], [0.034, 0.04], [0.06, 0.036], [0.066, 0.075], [0.12, 0.052], [0.152, 0.01], [0.142, -0.036],
    [0.108, -0.02], [0.086, -0.046], [0.056, -0.028], [0.03, -0.05], [0, -0.078],
  ];
  const bat = [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];
  for (const s of [1, -1]) {
    const badge = new THREE.Group();
    badge.position.set(s * 0.871, 0.965, 0.07);
    badge.rotation.set(0, (s * Math.PI) / 2, 0);
    badge.rotateZ(s * -0.07);
    add(badge, plateGeometry(oval(0.2, 0.112), 0.012, { bevel: 0.002 }), m.void, 0, 0, 0.004);
    add(badge, plateGeometry(oval(0.186, 0.099), 0.01, { bevel: 0.002 }), m.yellow, 0, 0, 0.008);
    add(badge, plateGeometry(bat, 0.008, { bevel: 0 }), m.void, 0, 0, 0.011);
    body.add(badge);
  }
}

/* ---------- wings, fenders and jet ---------- */

function buildWings(body, m) {
  mirrored(body, (g) => {
    const P1 = [0.68, 1.9, -0.6];
    const P2 = [0.46, 1.97, -0.55];
    const P5 = [1.1, 2.0, -1.7];
    const P6 = [0.93, 1.78, -1.12];
    const P8 = [0.86, 1.43, -0.6];
    // The remaining corners follow from flat facets
    const P3 = onPlane([P1, P2, P6], [0.55, null, -1.12]);
    const P4 = onPlane([P3, P5, P6], [0.83, null, -1.66]);
    const P7 = onPlane([P1, P6, P8], [null, 1.43, -1.05]);
    slab(g, m.panel, [P1, P6, P7, P8], OUT, 0.055, 0.012);
    slab(g, m.panel, [P1, P2, P3, P6], [0.6, 1, 0], 0.055, 0.012);
    slab(g, m.panel, [P3, P4, P5, P6], [0.6, 1, 0], 0.055, 0.012);
    slab(g, m.paint, [P2, P1, P8, [0.72, 1.5, -0.56]], [0, 0, 1], 0.05);
    // Posts under the wing
    slab(g, m.paint, [[0.76, 1.76, -1.26], [0.84, 1.88, -1.6], [0.76, 1.12, -1.66], [0.74, 1.12, -1.36]], OUT, 0.07);
    cyl(g, m.trim, 0.035, 0.035, 0.7, 'y', 0.68, 1.46, -1.3, 20);
    slab(g, m.paint, [[0.62, 1.5, -0.75], [0.62, 1.84, -0.72], [0.66, 1.76, -1.05], [0.66, 1.4, -1.0]], OUT, 0.05);
  });
  // Raised tail behind the cockpit and the deck between the wings
  centre(body, m.paint, [[0.48, 1.9, -0.64], [0.54, 1.86, -1.15], [0.34, 1.84, -1.32]], [0, 1, 0.1], 0.07);
  centre(body, m.panel, [[0.24, 1.915, -0.72], [0.3, 1.89, -1.1]], [0, 1, 0.1], 0.05);
  mappedBox(body, m.trim, (x, y, z) => [x * (y > 0 ? 0.42 : 0.56), y > 0 ? 1.86 : 1.38, z > 0 ? (y > 0 ? -0.76 : -0.84) : (y > 0 ? -1.18 : -1.34)]);
}

function buildRearFenders(body, m) {
  const arch = [[-2.07, 0.6], [-2.06, 0.74], [-1.98, 0.89], [-1.84, 1.04], [-1.67, 1.14], [-1.47, 1.175], [-1.25, 1.13], [-1.07, 1.01], [-1.0, 0.9]];
  const crest = [[-0.95, 0.9], [-0.97, 1.1], [-1.15, 1.25], [-1.5, 1.31], [-1.88, 1.15], [-2.42, 0.78], [-2.16, 0.58]];
  mirrored(body, (g) => {
    side(g, m.paint, [...crest, ...arch], 0.93, 1.25, { bevel: 0.014 });
    // Outer shell with the window that shows the tyre
    const window = roundPoly([[-1.05, 0.92], [-1.1, 1.06], [-1.29, 1.18], [-1.52, 1.22], [-1.79, 1.1], [-1.81, 0.74], [-1.7, 0.63, 0.08], [-1.55, 0.62]], 0.02);
    side(g, m.paint, [...crest, [-1.95, 0.55], [-1.6, 0.52], [-1.16, 0.58]], 1.25, 1.295, { bevel: 0.01, holes: [window] });
    // Folded lower front with the arm that carries the hub cap
    slab(g, m.paint, [[1.26, 0.93, -0.96], [1.345, 0.61, -1.18], [1.12, 0.4, -0.98], [1.0, 0.5, -0.9], [0.96, 1.05, -0.94]], [0.6, 0, 1], 0.05);
    slab(g, m.paint, [[1.345, 0.61, -1.18], [1.315, 0.24, -1.23], [1.08, 0.34, -1.0], [1.12, 0.4, -0.98]], [0.6, -0.2, 1], 0.05);
    slab(g, m.paint, [[1.26, 0.93, -0.96], [1.345, 0.61, -1.18], [1.32, 0.6, -1.56], [1.292, 0.64, -1.5]], [1, 0.4, 0], 0.04);
    slab(g, m.paint, [[1.345, 0.61, -1.18], [1.315, 0.24, -1.23], [1.32, 0.42, -1.68], [1.33, 0.55, -1.68]], OUT, 0.05);
    cyl(g, m.trim, 0.09, 0.09, 0.07, 'x', 1.325, 0.485, -1.67, 32);
    // Trailing arm to the body
    mappedBox(g, m.trim, (x, y, z) => [x > 0 ? 0.98 : 0.6, y > 0 ? 1.0 : 0.46, z > 0 ? -0.88 : -1.02]);
    mappedBox(g, m.trim, (x, y, z) => [x > 0 ? 0.84 : 0.3, y > 0 ? 0.8 : 0.4, z > 0 ? -1.2 : -1.72]);
    add(g, new THREE.SphereGeometry(0.17, 28, 18), m.trim, 0.6, 1.06, -1.42);
    slab(g, m.paint, [[0.44, 1.32, -1.0], [0.74, 1.24, -1.05], [0.72, 1.0, -1.66], [0.42, 1.05, -1.6]], [0.3, 1, -0.3], 0.05);
  });
}

function buildJet(body, m) {
  const y = 1.02;
  cyl(body, m.trim, 0.3, 0.33, 0.62, 'z', 0, y, -1.46, 40);
  for (const z of [-1.3, -1.48, -1.66]) cyl(body, m.paint, 0.345, 0.345, 0.05, 'z', 0, y, z, 40);
  const bell = (points, material) => {
    const geo = new THREE.LatheGeometry(points.map(([r, z]) => new THREE.Vector2(r, z)), 56);
    geo.rotateX(Math.PI / 2);
    return add(body, geo, material, 0, y, 0);
  };
  bell([[0.31, -1.7], [0.31, -1.92], [0.295, -1.95], [0.265, -1.95]].reverse(), m.chrome);
  bell([[0.265, -1.95], [0.255, -1.9], [0.2, -1.74], [0.02, -1.72]].reverse(), m.chromeDouble);
  const halo = add(body, new THREE.TorusGeometry(0.262, 0.016, 12, 56), m.jet, 0, y, -1.945);
  halo.castShadow = false;
  cyl(body, m.jet, 0.17, 0.17, 0.01, 'z', 0, y, -1.735, 36);
  cyl(body, m.trim, 0.05, 0.075, 0.09, 'z', 0, y, -1.77, 24);
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    rbox(body, m.jet, 0.014, 0.03, 0.05, Math.cos(a) * 0.24, y + Math.sin(a) * 0.24, -1.9, 0.004).rotation.z = a - Math.PI / 2;
  }

  // Stepped tail and its two red LEDs
  mirrored(body, (g) => {
    mappedBox(g, m.paint, (x, yy, z) => [x > 0 ? 0.28 : 0, yy > 0 ? 0.7 : 0.4, z > 0 ? -1.6 : (yy > 0 ? -1.86 : -1.76)]);
    mappedBox(g, m.panel, (x, yy, z) => [x > 0 ? 0.52 : 0.29, yy > 0 ? 0.74 : 0.36, z > 0 ? -1.55 : (yy > 0 ? -1.8 : -1.7)]);
    mappedBox(g, m.paint, (x, yy, z) => [x > 0 ? 0.74 : 0.53, yy > 0 ? 0.68 : 0.42, z > 0 ? -1.5 : -1.72]);
    slab(g, m.void, [[0.32, 0.6, -1.783], [0.48, 0.63, -1.787], [0.48, 0.57, -1.773], [0.32, 0.575, -1.773]], [0, 0, -1], 0.01, 0.001);
    slab(g, m.void, [[0.56, 0.6, -1.725], [0.71, 0.6, -1.725], [0.71, 0.5, -1.725], [0.56, 0.5, -1.725]], [0, 0, -1], 0.01, 0.001);
    slab(g, m.paint, [[0.34, 1.02, -1.62], [0.52, 1.0, -1.66], [0.54, 0.74, -1.76], [0.3, 0.72, -1.78]], [0, 0, -1], 0.08);
    cyl(g, m.trim, 0.045, 0.045, 0.04, 'z', 0.43, 0.88, -1.72, 24);
    cyl(g, m.jet, 0.028, 0.028, 0.02, 'z', 0.43, 0.88, -1.742, 20);
  });
}

/* ---------- wheels ---------- */

function buildWheel(m, lugs, w) {
  const wheel = new THREE.Group();
  const half = [[0.425, w * 0.78], [0.44, w * 0.93], [0.48, w], [0.52, w * 0.98], [0.545, w * 0.86], [0.552, w * 0.6]];
  lathe(wheel, m.tire, [...half.map(([r, x]) => [r, -x]), [0.552, 0], ...[...half].reverse()], 80);
  for (const [geo, phase] of lugs) aroundAxle(wheel, geo, m.tire, 26, phase);
  // Silver rim with five pairs of leaf-shaped spokes
  lathe(wheel, m.barrel, [[0.43, -w * 0.8], [0.4, -w * 0.7], [0.37, 0], [0.385, w * 0.6], [0.4, w * 0.8]]);
  lathe(wheel, m.rim, [[0.43, w * 0.78], [0.436, w * 0.96], [0.425, w * 1.01], [0.405, w * 0.98], [0.39, w * 0.86], [0.382, w * 0.55]]);
  const spoke = (dir) => {
    const geo = plateGeometry(roundPoly([
      [dir * 0.006, 0.05], [dir * 0.042, 0.055], [dir * 0.052, 0.14], [dir * 0.105, 0.24], [dir * 0.128, 0.345], [dir * 0.12, 0.385], [dir * 0.085, 0.392], [dir * 0.06, 0.29], [dir * 0.02, 0.17],
    ], 0.012), 0.05, { bevel: 0.011 });
    geo.rotateY(Math.PI / 2);
    const p = geo.attributes.position;
    // Dished towards the hub
    for (let i = 0; i < p.count; i += 1) p.setX(i, p.getX(i) + w * 0.62 + Math.max(0, p.getY(i) - 0.06) * 0.17);
    geo.computeVertexNormals();
    return geo;
  };
  aroundAxle(wheel, spoke(1), m.rim, 5);
  aroundAxle(wheel, spoke(-1), m.rim, 5);
  cyl(wheel, m.void, 0.375, 0.375, 0.02, 'x', w * 0.1, 0, 0, 48);
  cyl(wheel, m.rim, 0.075, 0.09, 0.07, 'x', w * 0.62, 0, 0, 36);
  const bolt = new THREE.CylinderGeometry(0.013, 0.013, 0.03, 14);
  bolt.rotateZ(Math.PI / 2);
  bolt.translate(w * 0.62 + 0.04, 0.052, 0);
  aroundAxle(wheel, bolt, m.steel, 5, 0.5);
  cyl(wheel, m.steel, 0.028, 0.032, 0.05, 'x', w * 0.62 + 0.045, 0, 0, 24);
  return wheel;
}

// Front mudguard with its ribbed crown and the arm over the hub; it turns with the wheel
function buildFrontFender(m) {
  const g = new THREE.Group();
  g.position.set(-TRACK_X, -TIRE_R, -AXLE_Z);
  const outer = [[1.3, 1.2], [1.5, 1.232], [1.72, 1.185], [1.93, 1.03], [2.07, 0.86], [2.13, 0.7], [2.13, 0.36]];
  const inner = [[2.075, 0.34], [2.07, 0.56], [2.04, 0.755], [1.93, 0.95], [1.75, 1.095], [1.5, 1.16], [1.3, 1.135]];
  side(g, m.paint, [...outer, ...inner], 0.9, 1.29, { bevel: 0.014 });
  side(g, m.paint, [[1.36, 1.215], [1.5, 1.26], [1.7, 1.215], [1.8, 1.135], [1.72, 1.1], [1.5, 1.18], [1.36, 1.16]], 0.98, 1.31, { bevel: 0.012 });
  // Ribs run across the crown
  for (let i = 0; i < 6; i += 1) {
    const t = i / 5;
    const rib = rbox(g, m.paint, 0.35, 0.03, 0.026, 1.115, lerp(1.1, 0.875, t), lerp(1.87, 2.07, t), 0.008);
    rib.rotation.x = lerp(0.72, 0.95, t);
  }
  const cap = Array.from({ length: 15 }, (_, i) => {
    const a = -Math.PI / 2 - (i / 14) * Math.PI;
    return [1.4 + Math.cos(a) * 0.175, 0.465 + Math.sin(a) * 0.175];
  });
  side(g, m.paint, [
    [2.135, 0.7], [2.135, 0.36], [2.0, 0.3], ...cap, [1.78, 0.645], [1.88, 0.67], [1.945, 0.74], [1.96, 0.86], [1.95, 1.0], [2.07, 0.87],
  ], 1.28, 1.325, { bevel: 0.012 });
  mappedBox(g, m.trim, (x, y, z) => [x > 0 ? 0.92 : 0.84, y > 0 ? 0.76 : 0.38, AXLE_Z + z * 0.12]);
  return g;
}

function buildWheels(root, m) {
  const parts = [];
  const lugsFor = (w) => [1, -1].flatMap((s) => {
    const crown = () => 0.546;
    return [
      [lugGeometry([[0.008, -0.05], [w * 0.55, -0.02], [w * 0.55, 0.09], [0.008, 0.06]], 0.014, s, crown), s > 0 ? 0 : 0.5],
      [lugGeometry([[w * 0.62, -0.015], [w * 0.93, 0.0], [w * 0.93, 0.11], [w * 0.62, 0.095]], 0.004, s, crown), s > 0 ? 0 : 0.5],
    ];
  });
  const wheelSpinners = [];
  const frontSteeringKnuckles = [];
  for (const [z, w] of [[AXLE_Z, 0.165], [-AXLE_Z, 0.185]]) {
    const lugs = lugsFor(w);
    for (const s of [1, -1]) {
      const knuckle = new THREE.Group();
      knuckle.position.set(s * (TRACK_X + 0.165 - w), TIRE_R, z);
      const spinner = new THREE.Group();
      const wheel = buildWheel(m, lugs, w);
      if (s < 0) wheel.rotation.y = Math.PI;
      spinner.add(wheel);
      knuckle.add(spinner);
      wheelSpinners.push(spinner);
      if (z > 0) {
        const fender = new THREE.Group();
        fender.add(buildFrontFender(m));
        fender.scale.x = s;
        knuckle.add(fender);
        parts.push(fender);
        frontSteeringKnuckles.push(knuckle);
      }
      root.add(knuckle);
    }
  }
  return { wheelSpinners, frontSteeringKnuckles, steerParts: parts };
}

function buildSuspension(root, m) {
  const shocksGroup = new THREE.Group();
  const steeringBarGroup = new THREE.Group();
  mirrored(root, (g) => {
    for (const dz of [-0.2, 0.2]) {
      bar(g, m.trim, [0.5, 0.48, AXLE_Z + dz], [0.88, 0.5, AXLE_Z + dz * 0.4], 0.028);
      bar(g, m.trim, [0.5, 0.74, AXLE_Z + dz * 0.8], [0.88, 0.7, AXLE_Z + dz * 0.3], 0.02);
    }
    cyl(g, m.steel, 0.03, 0.03, 0.4, 'x', 0.7, TIRE_R, -AXLE_Z, 20);
  });
  mirrored(shocksGroup, (g) => {
    bar(g, m.trim, [0.56, 0.9, AXLE_Z], [0.8, 0.52, AXLE_Z], 0.05);
    for (let i = 0; i < 6; i += 1) {
      const t = 0.15 + i * 0.13;
      const coil = add(g, new THREE.TorusGeometry(0.062, 0.012, 8, 24), m.steel, lerp(0.56, 0.8, t), lerp(0.9, 0.52, t), AXLE_Z);
      coil.rotation.set(Math.PI / 2, 0.56, 0);
    }
  });
  bar(steeringBarGroup, m.trim, [-0.86, 0.6, AXLE_Z + 0.24], [0.86, 0.6, AXLE_Z + 0.24], 0.022);
  root.add(shocksGroup, steeringBarGroup);
  return { shocksGroup, steeringBarGroup };
}

/* ---------- transmitter ---------- */

function buildRemote(m) {
  const pad = new THREE.Group();
  const half = [[0, 0.44], [0.15, 0.44], [0.2, 0.47, 0.03], [0.34, 0.43, 0.08], [0.46, 0.28, 0.1], [0.52, 0.04, 0.12], [0.5, -0.17, 0.09], [0.39, -0.26, 0.09], [0.27, -0.19, 0.08], [0.19, -0.07, 0.05], [0, -0.07]];
  const outline = roundPoly([...half.slice(1, -1), ...half.slice(1, -1).reverse().map(([x, y, r]) => [-x, y, r])], 0.04);
  add(pad, plateGeometry(outline, 0.24, { bevel: 0.055 }), m.remote);
  add(pad, plateGeometry(roundPoly([[-0.13, 0.36], [0.13, 0.36], [0.11, 0.2], [0.13, -0.05], [-0.13, -0.05], [-0.11, 0.2]], 0.015), 0.03, { bevel: 0.006 }), m.panel, 0, 0, 0.012);
  cyl(pad, m.void, 0.014, 0.014, 0.006, 'z', 0, 0.3, 0.013, 18);
  cyl(pad, m.trim, 0.066, 0.066, 0.02, 'z', 0, 0.09, 0.014, 36);
  cyl(pad, m.remote, 0.054, 0.056, 0.03, 'z', 0, 0.09, 0.022, 36);
  for (const s of [1, -1]) {
    const stick = new THREE.Group();
    stick.position.set(s * 0.29, 0.21, 0);
    add(stick, new THREE.TorusGeometry(0.135, 0.022, 14, 48), m.trim, 0, 0, 0.004);
    cyl(stick, m.trim, 0.13, 0.13, 0.03, 'z', 0, 0, -0.004, 40);
    rbox(stick, m.void, 0.155, 0.155, 0.02, 0, 0, 0.008, 0.02);
    // Left lever moves up and down, right lever sideways
    if (s > 0) stick.rotation.z = Math.PI / 2;
    cyl(stick, m.red, 0.062, 0.062, 0.066, 'x', 0, 0, -0.022, 32).scale.y = 1.12;
    add(stick, new THREE.SphereGeometry(0.03, 20, 14), m.red, 0, 0, 0.044);
    for (const x of [-0.055, 0.055]) rbox(stick, m.trim, 0.026, 0.13, 0.024, x, 0, 0.012, 0.008);
    pad.add(stick);
  }
  cyl(pad, m.trim, 0.04, 0.05, 0.03, 'y', 0, 0.44, -0.11, 24);
  cyl(pad, m.trim, 0.015, 0.018, 0.78, 'y', 0, 0.83, -0.11, 16);
  cyl(pad, m.red, 0.029, 0.029, 0.08, 'y', 0, 1.22, -0.11, 20);
  add(pad, new THREE.SphereGeometry(0.029, 20, 12), m.red, 0, 1.26, -0.11);
  pad.position.set(2.15, 0.26, -1.05);
  pad.rotation.set(-0.12, 0.8, 0, 'YXZ');
  const set = new THREE.Group();
  set.add(pad);
  return set;
}

/* ---------- public builder ---------- */

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.translate(128, 128);
  const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, 60);
  soft.addColorStop(0, 'rgba(255,255,255,1)');
  soft.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  soft.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = soft;
  ctx.fillRect(-128, -128, 256, 256);
  // Star of thin rays
  for (let i = 0; i < 8; i += 1) {
    ctx.save();
    ctx.rotate((i / 8) * Math.PI * 2 + 0.2);
    const l = i % 2 ? 78 : 124;
    const ray = ctx.createLinearGradient(0, 0, l, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0.8)');
    ray.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(0, -3);
    ctx.lineTo(l, 0);
    ctx.lineTo(0, 3);
    ctx.fill();
    ctx.restore();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createPalette() {
  const std = (color, roughness, metalness, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  // Satin moulded plastic: the body in black, its broad panels a shade lighter
  const satin = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, metalness: 0.12, clearcoat: 0.22, clearcoatRoughness: 0.42 });
  const chrome = std(0xc4c9ce, 0.16, 0.95);
  return {
    paint: satin(0x1b1c1f),
    panel: satin(0x34363a),
    trim: std(0x101114, 0.55, 0.1),
    void: std(0x040405, 0.85, 0),
    seam: std(0x050506, 0.8, 0),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x07090b, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.86, envMapIntensity: 0.4 }),
    yellow: std(0xdc9200, 0.8, 0, { envMapIntensity: 0.3 }),
    steel: std(0xa9afb5, 0.28, 0.85),
    chrome,
    chromeDouble: Object.assign(chrome.clone(), { side: THREE.DoubleSide }),
    rim: std(0xb4b8bd, 0.3, 0.75),
    barrel: std(0x2a2c30, 0.4, 0.6, { side: THREE.DoubleSide }),
    tire: std(0x0d0d0f, 0.8, 0),
    remote: std(0x1d1f22, 0.48, 0.1),
    red: std(0xd01318, 0.32, 0),
    lamp: std(0xffffff, 0.2, 0, { emissive: 0xf2f7ff, emissiveIntensity: 3 }),
    jet: std(0xff5a24, 0.35, 0, { emissive: 0xff3a10, emissiveIntensity: 2.6 }),
  };
}

export function buildBatCar() {
  const m = createPalette();
  const car = new THREE.Group();
  car.scale.setScalar(SCALE);
  const body = new THREE.Group();

  loft(body, m.trim, [
    [2.12, [0, 0.4], [0.5, 0.4], [0.6, 0.5], [0.6, 0.86], [0.4, 0.96], [0, 0.96]],
    [1.65, [0, 0.33], [0.54, 0.33], [0.6, 0.52], [0.62, 1.02], [0.44, 1.06], [0, 1.04]],
    [1.1, [0, 0.31], [0.52, 0.31], [0.6, 0.55], [0.72, 1.17], [0.46, 1.13], [0, 1.12]],
    [1.0, [0, 0.31], [0.52, 0.31], [0.62, 0.55], [0.74, 1.2], [0.46, 1.28], [0, 1.3]],
    [0.6, [0, 0.31], [0.55, 0.31], [0.66, 0.55], [0.78, 1.32], [0.5, 1.4], [0, 1.4]],
    [-0.5, [0, 0.33], [0.6, 0.33], [0.74, 0.5], [0.74, 1.24], [0.6, 1.48], [0, 1.5]],
    [-1.0, [0, 0.36], [0.6, 0.36], [0.7, 0.5], [0.7, 1.15], [0.52, 1.42], [0, 1.45]],
    [-1.56, [0, 0.42], [0.46, 0.42], [0.54, 0.55], [0.48, 0.95], [0.34, 1.0], [0, 1.0]],
  ]);
  buildNose(body, m);
  buildCockpit(body, m);
  buildFlanks(body, m);
  buildWings(body, m);
  buildRearFenders(body, m);
  buildJet(body, m);

  // Headlights with a starry glare
  const glare = [];
  const flare = glowTexture();
  for (const s of [1, -1]) {
    cyl(body, m.trim, 0.085, 0.085, 0.3, 'z', s * 0.265, 0.79, 2.25, 32);
    cyl(body, m.chrome, 0.072, 0.072, 0.02, 'z', s * 0.265, 0.79, 2.4, 32);
    const bulb = add(body, new THREE.SphereGeometry(0.058, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.lamp, s * 0.265, 0.79, 2.402);
    bulb.rotation.x = Math.PI / 2;
    bulb.scale.y = 0.5;
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: flare, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    star.position.set(s * 0.265, 0.79, 2.5);
    star.scale.setScalar(0.62);
    body.add(star);
    glare.push(star);
  }
  const light = new THREE.PointLight(0xe8f1ff, 3, 4, 1.6);
  light.position.set(0, 0.75, 3.0);
  const jetLight = new THREE.PointLight(0xff4a18, 0, 1.7, 1.4);
  jetLight.position.set(0, 1.02, -2.4);
  body.add(light, jetLight);

  const { wheelSpinners, frontSteeringKnuckles, steerParts } = buildWheels(car, m);
  const { shocksGroup, steeringBarGroup } = buildSuspension(car, m);
  car.add(body);

  const accessories = buildRemote(m);
  accessories.visible = false;
  const root = new THREE.Group();
  root.add(car, accessories);

  let time = 0;
  return {
    root,
    bodyGroup: body,
    accessories,
    shocksGroup,
    steeringBarGroup,
    wheelSpinners,
    frontSteeringKnuckles,
    steerParts,
    updateLights(dt, on) {
      const k = Math.min(1, dt * 10);
      light.intensity = lerp(light.intensity, on ? 3 : 0, k);
      m.lamp.emissiveIntensity = lerp(m.lamp.emissiveIntensity, on ? 3 : 0.04, k);
      for (const star of glare) {
        star.material.opacity = lerp(star.material.opacity, on ? 1 : 0, k);
        star.visible = star.material.opacity > 0.01;
      }
    },
    updateJet(dt, on) {
      time += dt;
      const k = Math.min(1, dt * 10);
      const pulse = Math.sin(time * 14);
      m.jet.emissiveIntensity = lerp(m.jet.emissiveIntensity, on ? 2.8 + pulse * 0.4 : 0.12, k);
      jetLight.intensity = lerp(jetLight.intensity, on ? 5 + pulse * 0.8 : 0, k);
    },
  };
}
