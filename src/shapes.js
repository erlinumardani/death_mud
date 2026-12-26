// Geometry helpers shared by all vehicle builders.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = !material.transparent;
  mesh.receiveShadow = !material.transparent;
  parent.add(mesh);
  return mesh;
}

export function rbox(parent, material, w, h, d, x, y, z, r = 0.02) {
  const radius = Math.min(r, w * 0.49, h * 0.49, d * 0.49);
  return add(parent, new RoundedBoxGeometry(w, h, d, 3, radius), material, x, y, z);
}

export function cyl(parent, material, r1, r2, length, axis, x, y, z, segments = 32) {
  const geo = new THREE.CylinderGeometry(r1, r2, length, segments);
  if (axis === 'x') geo.rotateZ(-Math.PI / 2);
  if (axis === 'z') geo.rotateX(Math.PI / 2);
  return add(parent, geo, material, x, y, z);
}

// Smooth bent tube through the given points
export function tube(parent, material, points, radius, tension = 0.5) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', tension);
  const mesh = add(parent, new THREE.TubeGeometry(curve, points.length * 14, radius, 12), material);
  for (const p of [points[0], points[points.length - 1]]) {
    add(parent, new THREE.SphereGeometry(radius, 12, 8), material, ...p);
  }
  return mesh;
}

export function bar(parent, material, a, b, radius) {
  return tube(parent, material, [a, b], radius);
}

// Sample a polyline with rounded corners. Points are [x, y, radius?]
export function roundPoly(points, radius = 0.05, closed = true) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p = new THREE.Vector2(points[i][0], points[i][1]);
    if (!closed && (i === 0 || i === n - 1)) {
      out.push(p);
      continue;
    }
    const prev = new THREE.Vector2(...points[(i - 1 + n) % n].slice(0, 2)).sub(p);
    const next = new THREE.Vector2(...points[(i + 1) % n].slice(0, 2)).sub(p);
    const r = Math.min(points[i][2] ?? radius, prev.length() * 0.48, next.length() * 0.48);
    if (r <= 0) {
      out.push(p);
      continue;
    }
    const a = p.clone().add(prev.setLength(r));
    const b = p.clone().add(next.setLength(r));
    for (let k = 0; k <= 7; k += 1) {
      const t = k / 7;
      out.push(new THREE.Vector2(
        (1 - t) ** 2 * a.x + 2 * t * (1 - t) * p.x + t * t * b.x,
        (1 - t) ** 2 * a.y + 2 * t * (1 - t) * p.y + t * t * b.y
      ));
    }
  }
  return out;
}

export const rectPoints = (cx, cy, w, h) => [
  [cx - w / 2, cy - h / 2], [cx + w / 2, cy - h / 2],
  [cx + w / 2, cy + h / 2], [cx - w / 2, cy + h / 2],
];

export const circlePoints = (cx, cy, r, n = 32) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return new THREE.Vector2(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  });

// Band between two offsets of an open polyline (positive = right of travel)
export function ribbon(points, from, to) {
  const offset = (d) => points.map((p, i) => {
    const t0 = p.clone().sub(points[Math.max(i - 1, 0)]);
    const t1 = points[Math.min(i + 1, points.length - 1)].clone().sub(p);
    if (t0.lengthSq() === 0) t0.copy(t1);
    if (t1.lengthSq() === 0) t1.copy(t0);
    const t = t0.normalize().add(t1.normalize()).normalize();
    return new THREE.Vector2(p.x + t.y * d, p.y - t.x * d);
  });
  return [...offset(from), ...offset(to).reverse()];
}

function extrude(points, depth, bevel, holes) {
  // Accept plain [x, y] pairs as well as Vector2
  const shape = new THREE.Shape(points.map((p) => (Array.isArray(p) ? new THREE.Vector2(p[0], p[1]) : p)));
  shape.holes = holes.map((h) => new THREE.Path(h));
  return new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - bevel * 2, 0.0005),
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
  });
}

// Plate drawn in (x, y), front face at local z = 0
export function plateGeometry(points, depth, { bevel = 0.008, holes = [] } = {}) {
  const geo = extrude(points, depth, bevel, holes);
  geo.translate(0, 0, bevel - depth);
  return toCreasedNormals(geo, 0.6);
}

// Panel drawn in (z, y). It spans d0..d1 outward from the body skin widthAt(y, z), +X side.
export function sideGeometry(points, d0, d1, widthAt, { bevel = 0.008, holes = [], slope = 0 } = {}) {
  const geo = extrude(points, d1 - d0, bevel, holes);
  geo.rotateY(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const d = pos.getX(i) + d1 - bevel;
    const y = pos.getY(i);
    pos.setX(i, d + widthAt(y, pos.getZ(i)));
    // slope drops the outer edge, as on a fender flare
    pos.setY(i, y - slope * Math.max(d - d0, 0));
  }
  return toCreasedNormals(geo, 0.6);
}

// Box whose eight corners are given by fn(sx, sy, sz) with signs of +-1
export function mappedBox(parent, material, fn) {
  const geo = new THREE.BoxGeometry(2, 2, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    pos.setXYZ(i, ...fn(pos.getX(i), pos.getY(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();
  return add(parent, geo, material);
}

// Crowned hood skin: soft shoulders on both sides and a rolled nose
export function hoodHeight(o, u, t) {
  const roll = (v, p) => 1 - Math.sqrt(Math.max(0, 1 - Math.abs(v) ** p));
  return THREE.MathUtils.lerp(o.y0, o.y1, t) + o.crown * (1 - u * u) - o.drop * roll(u, 12) - o.nose * roll(t, 14);
}

export function hoodGeometry(o) {
  const nu = 40;
  const nv = 28;
  const pos = [];
  const idx = [];
  for (let j = 0; j <= nv; j += 1) {
    const t = Math.sin((j / nv) * Math.PI / 2);
    for (let i = 0; i <= nu; i += 1) {
      const u = Math.sin((i / nu - 0.5) * Math.PI);
      pos.push(u * THREE.MathUtils.lerp(o.w0, o.w1, t), hoodHeight(o, u, t), THREE.MathUtils.lerp(o.z0, o.z1, t));
      if (i < nu && j < nv) {
        const a = j * (nu + 1) + i;
        const b = a + nu + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Build once on the car's left (+X) and mirror to the right
export function mirrored(parent, build) {
  const left = new THREE.Group();
  build(left);
  const right = left.clone();
  right.scale.x = -1;
  parent.add(left, right);
}

// Coil centered on the origin, axis along Y
export class Helix extends THREE.Curve {
  constructor(radius, height, turns) {
    super();
    Object.assign(this, { radius, height, turns });
  }

  getPoint(t, target = new THREE.Vector3()) {
    const a = t * this.turns * Math.PI * 2;
    return target.set(Math.cos(a) * this.radius, (t - 0.5) * this.height, Math.sin(a) * this.radius);
  }
}
