// Turns the detailed showcase models into light race meshes.
// Vertices closer than a pixel in the race view are welded and plain materials share one mesh.
import * as THREE from 'three';
import { createCarMaterials } from '../materials.js';
import { buildChassisAndWheels } from '../chassisAndWheels.js';
import { buildCarBody } from '../carBody.js';
import { buildCrawler } from '../crawlers.js';
import { buildMonsterTruck } from '../monsterTruck.js';
import { buildBatCar } from '../batCar.js';
import { Wear } from './wear.js';
import { Gear, NO_GEAR, raceGear, surface } from './gear.js';

const CELL = 0.05;
let materials;
const detailed = {};
const light = {};

// Parts that fall off, first lost first. A mesh belongs to a part when it lies inside one of the boxes:
// [|x| from, to, y from, to, z from, to]
const LOOSE_PARTS = {
  mn128: [[0, 0.9, 0, 1, 1.9, 9], [0, 9, 2.16, 9, -9, 9], [0, 0.5, 0.9, 2, -9, -2.14]],
  mn212: [[0, 9, 0, 1, 1.9, 9], [0, 9, 2.16, 9, -9, 9], [0, 0.5, 0.9, 2, -9, -2.14]],
  mn300: [[0, 9, 0, 1.06, 1.9, 9], [0, 9, 2.05, 9, -9, 1], [0, 0.5, 0.9, 2, -9, -2.14]],
  xlh9145: [[0, 1.5, 0.4, 1.06, 1.75, 9], [0.3, 0.7, 1.25, 1.7, -1.9, -0.6], [0.6, 0.95, 0.9, 1.4, -1.75, 1.75]],
  batman: [[0, 0.9, 0, 0.35, 1.55, 9], [0, 9, 0.95, 9, -9, -0.45], [0, 0.4, 0.55, 1.25, -9, -0.95]],
  spray: [[0, 0.4, 2.09, 9, -9, 9], [0, 0.4, 2, 2.08, -9, 9], [0, 0.6, 1.3, 2.1, -2, -0.8]],
};

// Sorts the body's meshes into parts and gives them materials that can wear.
// mesh.userData: part (1..3, unset for the rest) and clean (the original material)
function prepare(key, model) {
  const { root, wheelSpinners } = model;
  const wheels = new Set(wheelSpinners);
  const wear = new Wear();
  const parts = LOOSE_PARTS[key].map(() => []);
  const box = new THREE.Box3();
  root.updateMatrixWorld(true);
  const visit = (o) => {
    if (wheels.has(o)) return;
    if (o.isMesh) {
      box.setFromObject(o);
      const wide = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
      const near = box.min.x * box.max.x < 0 ? 0 : Math.min(Math.abs(box.min.x), Math.abs(box.max.x));
      const n = LOOSE_PARTS[key].findIndex(([x0, x1, y0, y1, z0, z1]) => near >= x0 && wide <= x1
        && box.min.y >= y0 && box.max.y <= y1 && box.min.z >= z0 && box.max.z <= z1);
      if (n >= 0) {
        o.userData.part = n + 1;
        parts[n].push(o);
      }
      o.userData.clean = o.material;
      const worn = (m) => (m?.isMeshStandardMaterial && m.blending === THREE.NormalBlending ? wear.material(m) : m);
      o.material = Array.isArray(o.material) ? o.material.map(worn) : worn(o.material);
    }
    o.children.forEach(visit);
  };
  visit(root);
  wear.cold = true;
  // Lamps are switched here; their light comes from the garage, so that a second car needs no new shaders
  const lamps = [];
  const glows = [];
  root.traverse((o) => {
    if (o.isPointLight) lamps.push({ o, at: new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), color: o.color, intensity: o.intensity, distance: o.distance, decay: o.decay });
    else if (o.material?.blending === THREE.AdditiveBlending) glows.push({ o, opacity: o.material.opacity });
  });
  for (const { o } of lamps) o.removeFromParent();
  lamps.sort((a, b) => b.at.z - a.at.z);
  const hubs = wheelSpinners.map((w) => new THREE.Vector3().setFromMatrixPosition(w.matrixWorld));
  Object.assign(model, {
    wear,
    lamps,
    axles: { front: Math.max(...hubs.map((h) => h.z)), rear: Math.min(...hubs.map((h) => h.z)), radius: hubs[0].y, radii: hubs.map((h) => h.y) },
    // 0 off .. 1 on
    setLights(k) {
      wear.u.uGlow.value = 0.06 + 0.94 * k;
      for (const { o, opacity } of glows) {
        o.visible = k > 0.02;
        o.material.opacity = opacity * k;
      }
    },
    // Straight wheels, level body
    rest() {
      model.bodyGroup.position.y = 0;
      model.bodyGroup.rotation.set(0, 0, 0);
      model.shocksGroup.position.y = 0;
      model.shocksGroup.scale.y = 1;
      model.steeringBarGroup.position.x = 0;
      for (const k of model.frontSteeringKnuckles) k.rotation.y = 0;
    },
    lost: 0,
    setLost(n) {
      model.lost = n;
      parts.forEach((list, i) => list.forEach((o) => { o.visible = i >= n; }));
      model.gear?.settle(n);
    },
  });
  // Weapons and tyres hang on nodes that line up with the car whatever way the parts under them are turned
  const node = (parent, at) => {
    const n = new THREE.Group();
    n.userData.gear = true;
    new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(new THREE.Matrix4().makeTranslation(at.x, at.y, at.z)).decompose(n.position, n.quaternion, n.scale);
    parent.add(n);
    return n;
  };
  model.gear = new Gear(key, node(model.bodyGroup, new THREE.Vector3()), wheelSpinners.map((w, i) => ({ node: node(w, hubs[i]), side: Math.sign(hubs[i].x) })), (m) => wear.material(m));
  return model;
}

// Full-detail model for the garage, built on first use
export function getShowModel(key) {
  return (detailed[key] ??= prepare(key, buildModel(key)));
}

function buildModel(key) {
  materials ??= createCarMaterials();
  if (key === 'spray') {
    const chassis = buildChassisAndWheels(materials);
    const body = buildCarBody(materials);
    const root = new THREE.Group();
    root.add(chassis.chassisRoot, body.bodyGroup);
    return { ...chassis, root, bodyGroup: body.bodyGroup };
  }
  if (key === 'xlh9145') {
    const truck = buildMonsterTruck();
    truck.setLivery('red');
    return truck;
  }
  if (key === 'batman') return buildBatCar();
  return buildCrawler(key, materials);
}

const plain = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.8 }),
  paint: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.25, clearcoat: 0.5 }),
  matteDouble: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }),
};

function bucketFor(m) {
  const glows = m.emissive && m.emissiveIntensity > 0.2 && m.emissive.getHex() !== 0;
  if (m.map || glows || m.transparent) return m;
  // Body panels and the buggy's cage take the driver's colour
  if (m.isMeshPhysicalMaterial || m === materials.rollCageBlack) return plain.paint;
  if (m.side === THREE.DoubleSide) return plain.matteDouble;
  return m.metalness > 0.5 ? plain.metal : plain.matte;
}

class Welder {
  constructor() {
    this.buckets = new Map();
  }

  addMesh(mesh, matrix) {
    const own = mesh.userData.clean ?? mesh.material;
    const list = Array.isArray(own) ? own : [own];
    const geo = mesh.geometry;
    const total = geo.index ? geo.index.count : geo.attributes.position.count;
    const groups = Array.isArray(own) && geo.groups.length ? geo.groups : [{ start: 0, count: total, materialIndex: 0 }];
    for (const g of groups) {
      const m = list[g.materialIndex ?? 0];
      if (!m || m.side === THREE.BackSide || m.blending === THREE.AdditiveBlending || !m.isMeshStandardMaterial) continue;
      this.addRange(geo, g.start, Math.min(g.count, total - g.start), matrix, m, mesh.userData.part ?? 0);
    }
  }

  addRange(geo, start, count, matrix, m, part) {
    const target = bucketFor(m);
    let b = this.buckets.get(target);
    if (!b) this.buckets.set(target, (b = { cells: new Map(), points: [], seen: new Set(), zones: [0, 1, 2, 3].map(() => ({ pos: [], nor: [], uv: [], col: [] })) }));
    const zone = b.zones[part];
    const { position, normal, uv } = geo.attributes;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const flip = matrix.determinant() < 0;
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const rep = [0, 0, 0];
    const src = [0, 0, 0];
    for (let i = start; i + 2 < start + count; i += 3) {
      for (let k = 0; k < 3; k += 1) {
        const at = i + (flip ? 2 - k : k);
        src[k] = geo.index ? geo.index.getX(at) : at;
        p.fromBufferAttribute(position, src[k]).applyMatrix4(matrix);
        const cell = ((Math.round(p.x / CELL) + 512) * 1024 + Math.round(p.y / CELL) + 512) * 1024 + Math.round(p.z / CELL) + 512;
        let r = b.cells.get(cell);
        if (r === undefined) {
          r = b.points.length / 3;
          b.cells.set(cell, r);
          b.points.push(p.x, p.y, p.z);
        }
        rep[k] = r;
      }
      if (rep[0] === rep[1] || rep[1] === rep[2] || rep[0] === rep[2]) continue;
      // Same three cells with the same winding is the same triangle
      const f = rep.indexOf(Math.min(...rep));
      const key = rep[f] * 2 ** 34 + rep[(f + 1) % 3] * 2 ** 17 + rep[(f + 2) % 3];
      if (b.seen.has(key)) continue;
      b.seen.add(key);
      for (let k = 0; k < 3; k += 1) {
        zone.pos.push(b.points[rep[k] * 3], b.points[rep[k] * 3 + 1], b.points[rep[k] * 3 + 2]);
        n.fromBufferAttribute(normal, src[k]).applyMatrix3(normalMatrix).normalize();
        zone.nor.push(n.x, n.y, n.z);
        zone.uv.push(uv ? uv.getX(src[k]) : 0, uv ? uv.getY(src[k]) : 0);
        zone.col.push(m.color.r, m.color.g, m.color.b);
      }
    }
  }

  build() {
    return [...this.buckets].map(([material, { zones }]) => {
      // The part that falls off first comes last, so a car without it just draws fewer triangles
      const order = [zones[0], zones[3], zones[2], zones[1]];
      const all = (key) => order.flatMap((z) => z[key]);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(all('pos'), 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(all('nor'), 3));
      if (material.map) geo.setAttribute('uv', new THREE.Float32BufferAttribute(all('uv'), 2));
      if (material.vertexColors) geo.setAttribute('color', new THREE.Float32BufferAttribute(all('col'), 3));
      const sizes = order.map((z) => z.pos.length / 3);
      const cut = (start, count) => {
        const g = new THREE.BufferGeometry();
        Object.assign(g.attributes, geo.attributes);
        g.setDrawRange(start, count);
        g.boundingSphere = geo.boundingSphere;
        return g;
      };
      geo.computeBoundingSphere();
      const upTo = (n) => sizes.slice(0, n).reduce((a, c) => a + c, 0);
      // levels[n]: n parts lost. pieces[n]: the part that falls off as number n + 1
      const levels = [geo, cut(0, upTo(3)), cut(0, upTo(2)), cut(0, upTo(1))];
      const pieces = [3, 2, 1].map((i) => (sizes[i] ? cut(upTo(i), sizes[i]) : null));
      return { geo, material, levels, pieces };
    }).filter(({ geo }) => geo.attributes.position.count);
  }
}

function weld(root, base, skip) {
  const welder = new Welder();
  const inverse = base.clone().invert();
  const matrix = new THREE.Matrix4();
  const instance = new THREE.Matrix4();
  const visit = (o) => {
    if (!o.visible || skip.has(o) || o.userData.gear) return;
    if (o.isMesh && o.geometry.attributes.normal) {
      matrix.multiplyMatrices(inverse, o.matrixWorld);
      if (o.isInstancedMesh) {
        for (let i = 0; i < o.count; i += 1) {
          o.getMatrixAt(i, instance);
          welder.addMesh(o, instance.premultiply(matrix));
        }
      } else welder.addMesh(o, matrix);
    }
    o.children.forEach(visit);
  };
  visit(root);
  return welder.build();
}

function bake(key) {
  const model = getShowModel(key);
  const { root, wheelSpinners, steerParts = [] } = model;
  const parent = root.parent;
  const { lost } = model;
  model.setLost(0);
  model.rest();
  const { y: rise } = root.position;
  root.position.y = 0;
  root.removeFromParent();
  root.updateMatrixWorld(true);
  const wheels = wheelSpinners.map((spinner) => {
    const center = new THREE.Vector3().setFromMatrixPosition(spinner.matrixWorld);
    return { center, base: new THREE.Matrix4().makeTranslation(center.x, center.y, center.z), spinner };
  });
  const body = weld(root, new THREE.Matrix4(), new Set([...wheelSpinners, ...steerParts]));
  // Front and rear wheels of one side share a mesh
  const sides = {};
  for (const w of wheels) sides[Math.sign(w.center.x)] ??= weld(w.spinner, w.base, new Set());
  // Mudguards that turn with the front wheels
  const guards = {};
  for (const part of steerParts) {
    const wheel = wheels.find((w) => w.spinner.parent === part.parent);
    guards[Math.sign(wheel.center.x)] = weld(part, wheel.base, new Set());
  }
  root.position.y = rise;
  parent?.add(root);
  model.setLost(lost);
  const rivalSkins = new Map();
  if (model.setLivery) {
    model.setLivery('green');
    for (const { material } of body) if (material.isMeshPhysicalMaterial && material.map) rivalSkins.set(material, material.clone());
    model.setLivery('red');
  }
  const front = Math.max(...body.map(({ geo }) => { geo.computeBoundingBox(); return geo.boundingBox.max.z; }));
  return { rivalSkins, body, sides, guards, front, wheels: wheels.map((w) => w.center) };
}

// Race car, repainted when a colour is given, with the parts of its upgrades (see gear.js):
// { group, body, wheels: [{ steer, spin, front }], barrels, pod, muzzles, front, wear, setLost(n), piece(n) }
export function createRaceCar(key, color = null, gear = NO_GEAR) {
  const baked = (light[key] ??= bake(key));
  let paint = plain.paint;
  if (color) {
    paint = plain.paint.clone();
    paint.vertexColors = false;
    paint.color.set(color).multiplyScalar(0.62);
  }
  const skin = (material) => (material === plain.paint ? paint : (color && baked.rivalSkins.get(material)) || material);
  const make = (parts, dress = (m) => m) => {
    const g = new THREE.Group();
    for (const { geo, material } of parts) {
      const mesh = new THREE.Mesh(geo, dress(skin(material)));
      mesh.castShadow = !material.transparent;
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  };
  const kit = raceGear(key, gear);
  const group = new THREE.Group();
  group.rotation.order = 'YXZ';
  const wear = new Wear(1 + Math.random() * 9);
  const worn = (m) => wear.material(m);
  const body = make(baked.body, worn);
  const shell = [...body.children];
  const skins = baked.body.map(({ material }) => skin(material));
  group.add(body);
  const wheels = baked.wheels.map((center) => {
    const steer = new THREE.Group();
    steer.position.copy(center);
    const spin = make(baked.sides[Math.sign(center.x)]);
    if (kit.tyre) {
      const tyre = new THREE.Mesh(kit.tyre, surface('matte'));
      tyre.castShadow = true;
      if (center.x < 0) tyre.rotation.y = Math.PI;
      spin.add(tyre);
    }
    steer.add(spin);
    const guard = center.z > 0 && baked.guards[Math.sign(center.x)];
    if (guard) steer.add(make(guard, worn));
    group.add(steer);
    return { steer, spin, front: center.z > 0, x: center.x, z: center.z, radius: center.y };
  });
  const arm = (geo, to = body, bin = 'metal') => {
    const mesh = new THREE.Mesh(geo, bin === 'glow' ? surface(bin) : worn(surface(bin)));
    mesh.castShadow = bin !== 'glow';
    to.add(mesh);
    return mesh;
  };
  for (const { bin, geo } of kit.body) arm(geo, body, bin);
  const barrels = kit.barrels.map(({ geo, at, s }) => {
    const mesh = arm(geo);
    mesh.position.set(...at);
    mesh.scale.setScalar(s);
    return mesh;
  });
  // The rockets are drawn apart from the launcher, which stays when they are used up
  const launcher = arm(kit.launcher, body, 'matte');
  const pod = arm(kit.load, launcher, 'matte');
  launcher.position.y = kit.roof[0];
  const { front } = baked;
  Object.assign(wear.size, { x: Math.max(...baked.wheels.map((w) => Math.abs(w.x))) * 0.95, z: front - 0.15 });
  return {
    group, body, wheels, barrels, pod, launcher, muzzles: kit.muzzles, front, wear,
    hood: kit.hood,
    setLost(n) {
      shell.forEach((mesh, i) => { mesh.geometry = baked.body[i].levels[n]; });
      launcher.position.y = kit.roof[n];
    },
    // The part that falls off as number n + 1, turning around its own middle
    piece(n) {
      const box = new THREE.Box3();
      const v = new THREE.Vector3();
      const list = baked.body.map(({ pieces }, i) => ({ geo: pieces[n], base: skins[i], mesh: shell[i] })).filter((p) => p.geo);
      if (!list.length) return null;
      // Scratches must travel with the part, so it gets its own set
      const own = new Wear(n * 2.7 + 1);
      own.u.uScratch.value = 0.75;
      own.u.uSoot.value = wear.u.uSoot.value;
      for (const { geo: { attributes: { position }, drawRange: { start, count } } } of list) {
        for (let i = start; i < start + count; i += 1) box.expandByPoint(v.fromBufferAttribute(position, i));
      }
      const middle = box.getCenter(new THREE.Vector3());
      const group = new THREE.Group();
      for (const { geo, base, mesh } of list) {
        const m = new THREE.Mesh(geo, own.material(base));
        m.position.copy(middle).negate();
        m.castShadow = mesh.castShadow;
        group.add(m);
      }
      return { group, middle, size: box.getSize(new THREE.Vector3()), wear: own };
    },
  };
}
