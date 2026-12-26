// Puts a circuit together: ground, barriers, buildings, scenery and everything that moves around it
import * as THREE from 'three';
import { seeded } from './tracks.js';
import { groundMaterial, paintGround } from './ground.js';
import { BUILDINGS, Kit, LOOSE, SMALL, fuelDrum, gateBanner, propMaterial, spectator, startGate } from './props.js';

// sun: direction towards the light. buildings are placed in this order around the lap.
export const THEMES = {
  desert: {
    ground: '#b06a32', dark: '#7b431d', light: '#cf9150', accent: '#a34f26', road: '#c08a52', rut: '#6b3f1f', grass: '#8d8a3c', slab: '#8f8674',
    close: 'cracked', relief: 1, clouds: 0.3, dust: '#e6c498', smoke: '#f4e3c8', rock: 0xa8643a, bush: 0x8c8a42, tuft: [0x8a7a30, 0xdcc668],
    cover: 0xcf9a5e, coverAmount: 0.3, barrier: 'rock', scenery: ['cactus', 'rock', 'bush', 'deadtree', 'tuft', 'tuft', 'bush'],
    sky: 0xffd9ae, bounce: 0x9a5a30, fill: 0.95, light1: 0xffd39a, power: 3, sun: [-0.74, 0.8, -0.42], weather: 'dust', haze: 'rgba(255, 176, 92, 0.13)',
    buildings: ['tank', 'poles', 'warung', 'pumpjack', 'containers', 'poles', 'windmill', 'tank', 'wreckVan', 'bensin', 'billboard', 'poles', 'pumpjack', 'tank'],
  },
  swamp: {
    ground: '#47542a', dark: '#2a3519', light: '#66743a', accent: '#5a4a28', road: '#7a5c39', rut: '#3f2a18', grass: '#5d7130', slab: '#69614e',
    close: 'grass', relief: 1, clouds: 0.34, dust: '#8a6a44', smoke: '#c9bfa6', rock: 0x5d6350, tuft: [0x3f5222, 0x93a04a],
    cover: 0x55662f, coverAmount: 0.45, barrier: 'log', scenery: ['tree', 'tree', 'bush', 'rock', 'reed', 'reed', 'deadtree', 'tuft'],
    sky: 0xd5e6dc, bounce: 0x3b4a26, fill: 1.25, light1: 0xe9efdb, power: 1.7, sun: [-0.4, 1, -0.35], weather: 'rain', haze: 'rgba(70, 110, 96, 0.2)', wet: true,
    buildings: ['stilts', 'boat', 'tower', 'torch', 'stilts', 'notice', 'warung', 'boat', 'torch', 'stilts', 'wreckVan', 'logpile', 'torch', 'tambal'], notice: 'ban',
  },
  quarry: {
    ground: '#7d6f63', dark: '#4f453e', light: '#a08d7b', accent: '#6b5648', road: '#9a7f63', rut: '#46392f', grass: '#6f7040', slab: '#8d857a',
    close: 'stone', relief: 1.1, clouds: 0.26, dust: '#d6bd9c', smoke: '#efdcc2', rock: 0x83776c, bush: 0x747442, tuft: [0x6b6532, 0xbcae66],
    cover: 0xb59a7c, coverAmount: 0.3, barrier: 'tyres', scenery: ['rock', 'rock', 'rock', 'crate', 'bush', 'tuft', 'pebble'],
    sky: 0xffcfa6, bounce: 0x5e4c42, fill: 0.85, light1: 0xffb270, power: 3.1, sun: [-0.86, 0.66, 0.1], weather: 'dust', haze: 'rgba(255, 122, 52, 0.15)', headlights: 0.35,
    buildings: ['excavator', 'heap', 'containers', 'notice', 'dumper', 'tank', 'heap', 'floodlight', 'excavator', 'tambal', 'dumper', 'heap', 'containers'], notice: 'tambang',
  },
  snow: {
    ground: '#d9e3ed', dark: '#a5b8ca', light: '#f8fbff', accent: '#c3d2e0', road: '#a2958a', rut: '#645649', grass: '#eef4fa', slab: '#a9b0b6',
    close: 'snow', relief: 0.8, clouds: 0.2, dust: '#f4f8fc', smoke: '#ffffff', rock: 0x7d8894, bush: 0x8fa3a0, tuft: [0x8a9a96, 0xeaf1f6],
    cover: 0xf3f8fd, coverAmount: 0.95, barrier: 'drift', scenery: ['snowpine', 'snowpine', 'snowpine', 'rock', 'bush', 'tuft'],
    sky: 0xdcecff, bounce: 0x9fb4cb, fill: 1, light1: 0xffeeda, power: 2, sun: [-0.7, 0.74, -0.3], weather: 'snow', haze: 'rgba(150, 190, 235, 0.12)',
    buildings: ['cabin', 'radio', 'logpile', 'snowcat', 'cabin', 'containers', 'torch', 'tower', 'cabin', 'snowcat', 'tank', 'torch', 'logpile'],
  },
  forest: {
    ground: '#4a6a30', dark: '#304a20', light: '#6f9046', accent: '#5e5a30', road: '#94704a', rut: '#4f371f', grass: '#5f8036', slab: '#7b7464',
    close: 'grass', relief: 1, clouds: 0.4, dust: '#c9a97c', smoke: '#e6d9bd', rock: 0x74776c, tuft: [0x46642a, 0xa6bf58],
    cover: 0x6f8f45, coverAmount: 0.22, barrier: 'log', scenery: ['pine', 'pine', 'pine', 'bush', 'rock', 'tuft', 'tuft', 'tree'],
    sky: 0xe2f0dc, bounce: 0x41562c, fill: 0.95, light1: 0xffe6b4, power: 2.7, sun: [-0.62, 0.86, -0.4], weather: 'leaves', haze: 'rgba(255, 224, 140, 0.09)',
    buildings: ['sawmill', 'logpile', 'cabin', 'notice', 'tower', 'logpile', 'warung', 'poles', 'sawmill', 'wreckVan', 'cabin', 'poles', 'logpile'], notice: 'sampah',
  },
  stadium: {
    ground: '#5c5148', dark: '#352e29', light: '#7d6f61', accent: '#4a3c33', road: '#8d6c4d', rut: '#3c2a1d', grass: '#5a5e34', slab: '#77716a',
    close: 'stone', relief: 1.1, clouds: 0, dust: '#c7ab8b', smoke: '#d9ccbb', rock: 0x6d655d, bush: 0x5a5e34, tuft: [0x4c4f2a, 0x8d8f52],
    cover: 0x7d6f61, coverAmount: 0.25, barrier: 'tyres', scenery: ['rock', 'crate', 'pebble', 'tuft', 'tuft'],
    sky: 0x6f86b8, bounce: 0x2a2430, fill: 0.62, light1: 0xc9dcff, power: 1.7, sun: [-0.45, 1, -0.4], weather: 'embers', haze: 'rgba(24, 28, 70, 0.3)', headlights: 1,
    buildings: ['tribune', 'floodlight', 'torch', 'tribune', 'bigscreen', 'torch', 'floodlight', 'tribune', 'torch', 'containers', 'tribune', 'floodlight', 'torch', 'tribune', 'tank'],
  },
};

const CELL = 58; // scenery is grouped in squares so that far-away parts are skipped
const UP = new THREE.Vector3(0, 1, 0);
const CROWD = ['#d8402c', '#f2a91c', '#17857d', '#efe3c4', '#3c6fae', '#e8748a', '#6fa84a', '#2a2623'];

// Buildings stand just behind the barrier, evenly spread around the lap
function placeBuildings(track, theme) {
  const rand = seeded(track.n * 7 + 11);
  const placed = [];
  theme.buildings.forEach((kind, i) => {
    const { r } = BUILDINGS[kind];
    const slot = ((i + 0.35) / theme.buildings.length) * track.n;
    for (let k = 0; k < 60; k += 1) {
      const s = slot + (rand() - 0.5) * (6 + k * 0.5);
      const side = (k + i) % 2 ? 1 : -1;
      const p = track.place(s, side * (track.limit + r + 1.6 + rand() * 3));
      if (track.locate(p.x, p.z).dist < track.limit + r + 1.2) continue;
      if (placed.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + r + 1.5)) continue;
      // Signs lean towards the camera, so buildings only turn a little
      placed.push({ kind, x: p.x, z: p.z, h: (rand() - 0.5) * 0.7, r });
      break;
    }
  });
  return placed;
}

function scatter(track, theme, area, buildings) {
  const rand = seeded(track.n * 17 + 3);
  const spots = {};
  const put = (kind, x, z, turn, scale) => {
    const key = `${kind}|${Math.floor(x / CELL)}|${Math.floor(z / CELL)}`;
    (spots[key] ??= []).push([x, z, turn, scale]);
  };
  const clear = (x, z, gap) => buildings.every((b) => Math.hypot(b.x - x, b.z - z) > b.r + gap);
  const paved = (s) => (track.paving ?? []).some(([style, a, b]) => {
    const at = track.wrap(s) / track.n;
    return style !== 'planks' && ((at >= a && at <= b) || at + 1 <= b);
  });
  // Barrier along both edges, left open where two stretches meet
  for (const side of [1, -1]) {
    let last = null;
    for (let s = 0; s < track.n; s += 0.4) {
      const p = track.place(s, side * (track.limit + 0.9));
      if (last && Math.hypot(p.x - last.x, p.z - last.z) < 2.75) continue;
      if (track.locate(p.x, p.z).dist < track.limit + 0.3) continue;
      last = p;
      const kind = paved(s) && theme.barrier !== 'log' ? 'jersey' : theme.barrier;
      const loose = kind === 'rock' || kind === 'drift';
      put(kind, p.x, p.z, kind === 'rock' ? rand() * 6 : p.h + (rand() - 0.5) * 0.06, kind === 'rock' ? 0.75 + rand() ** 2 * 0.85 : loose ? 1.2 + rand() * 0.5 : 1);
      // Rubble fills the gaps between boulders
      if (kind === 'rock') for (let i = 0; i < 2; i += 1) put(i ? 'pebble' : 'rock', p.x + (rand() - 0.5) * 2.6, p.z + (rand() - 0.5) * 2.6, rand() * 6, i ? 1 + rand() * 1.4 : 0.3 + rand() * 0.35);
      // Grass sprouts at the foot of the barrier
      for (let i = 0; i < 2; i += 1) {
        const q = track.place(s + rand() * 1.4, side * (track.limit - 0.3 - rand() * 1.7));
        if (rand() < 0.75) put('tuft', q.x, q.z, rand() * 6, 0.55 + rand() * 0.6);
      }
    }
  }
  // Boards on the outside of the tight bends
  for (let s = 0, wait = 0; s < track.n; s += 1, wait -= 1) {
    const c = track.nodes[s].curv;
    if (Math.abs(c) < 0.045 || wait > 0) continue;
    wait = 4;
    const p = track.place(s, -Math.sign(c) * (track.limit - 0.5));
    if (track.locate(p.x, p.z).dist > track.limit - 1.2) put(c > 0 ? 'chevronR' : 'chevronL', p.x, p.z, p.h + Math.PI, 1);
  }
  const big = { cactus: 1, pine: 1, snowpine: 1, tree: 1, deadtree: 1 };
  const small = { tuft: 1, reed: 1, pebble: 1 };
  for (let i = 0; i < 2300; i += 1) {
    const x = area.x + 4 + rand() * (area.w - 8);
    const z = area.z + 4 + rand() * (area.d - 8);
    const kind = theme.scenery[Math.floor(rand() * theme.scenery.length)];
    const room = track.locate(x, z).dist - track.limit;
    if (room < (big[kind] ? 3.4 : 2) || (room > 18 && rand() < 0.55) || !clear(x, z, big[kind] ? 1.2 : -0.6)) continue;
    const scale = kind === 'rock' ? 0.4 + rand() ** 2 * 2.3 : small[kind] ? 0.8 + rand() * 0.9 : 0.8 + rand() * 0.6;
    put(kind, x, z, rand() * 6.28, scale);
    if (kind === 'rock' && scale > 1) for (let k = 0; k < 3; k += 1) put('pebble', x + (rand() - 0.5) * 5, z + (rand() - 0.5) * 5, rand() * 6, 0.8 + rand());
  }
  // Pebbles and weeds on the verge, inside the barrier
  for (let i = 0; i < track.n * 0.8; i += 1) {
    const p = track.place(rand() * track.n, (rand() < 0.5 ? 1 : -1) * (track.half + 0.5 + rand() * 3));
    if (track.locate(p.x, p.z).dist < track.half) continue;
    put(rand() < 0.62 ? 'tuft' : 'pebble', p.x, p.z, rand() * 6, 0.35 + rand() * 0.5);
  }
  for (const b of track.boulders) put('rock', b.x, b.z, b.s, b.r * 1.08);
  return spots;
}

// Cones before jumps and boulders, crates and drums on the verge; cars send them flying
function placeLoose(track, buildings) {
  const rand = seeded(track.n * 5 + 9);
  const list = [];
  const put = (kind, s, lat) => {
    const p = track.place(s, lat);
    if (track.locate(p.x, p.z).dist < track.half - 1.2 && kind !== 'cone') return;
    if (track.drums.some((d) => Math.hypot(d.x - p.x, d.z - p.z) < 2.2) || list.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 1.3)) return;
    if (track.heightAt(track.wrap(s), lat) > 0) return;
    list.push({ kind, x: p.x, z: p.z, turn: rand() * 6 });
  };
  for (const f of track.features) {
    if (f.type !== 'jump' && f.type !== 'boulder') continue;
    for (let i = 0; i < 4; i += 1) for (const side of f.type === 'jump' ? [-1, 1] : [Math.sign(f.lat || 1)]) put('cone', f.s - f.half - 1.5 - i * 1.7, side * (track.half - 0.3 - i * 0.25));
  }
  const kinds = ['crate', 'drum', 'tyre', 'crate', 'tyre', 'drum'];
  for (let i = 0; i < track.n / 9; i += 1) {
    const s = rand() * track.n;
    if (Math.abs(track.delta(s, 0)) < 16) continue;
    const side = rand() < 0.5 ? 1 : -1;
    const kind = kinds[i % kinds.length];
    for (let k = 0; k <= rand() * 3; k += 1) put(kind, s + k * 1.1, side * (track.half + 1 + rand() * 2.2));
  }
  return list;
}

function addBuildings(group, buildings, theme, material, crowdMaterial) {
  const moving = [];
  const emitters = [];
  const geo = {};
  const m = new THREE.Matrix4();
  const seats = [];
  for (const b of buildings) {
    const def = BUILDINGS[b.kind];
    const parts = (geo[b.kind] ??= [def, ...(def.moving ?? [])].map((d) => {
      const k = new Kit();
      d.make(k, theme);
      return k.build();
    }));
    const root = new THREE.Group();
    root.position.set(b.x, 0, b.z);
    root.rotation.y = b.h;
    parts.forEach((g, i) => {
      const mesh = new THREE.Mesh(g, material);
      mesh.castShadow = mesh.receiveShadow = true;
      if (i) {
        const { at, move } = def.moving[i - 1];
        mesh.position.set(...at);
        moving.push({ mesh, move, shift: b.x });
      }
      root.add(mesh);
    });
    root.updateMatrixWorld(true);
    for (const e of def.emit ?? []) {
      const p = root.localToWorld(new THREE.Vector3(...e.at));
      emitters.push({ type: e.type, x: p.x, y: p.y, z: p.z, wait: 0 });
    }
    if (def.crowd) {
      for (let row = 0; row < 5; row += 1) {
        for (let i = 0; i < 20; i += 1) {
          if ((i * 7 + row * 5) % 9 === 0) continue;
          m.makeTranslation(-6.6 + i * 0.7, 0.9 + row * 0.9, 2.7 - row * 1.3).premultiply(root.matrixWorld);
          seats.push(m.clone());
        }
      }
    }
    group.add(root);
  }
  if (seats.length) {
    const crowd = new THREE.InstancedMesh(spectator(), crowdMaterial, seats.length);
    const c = new THREE.Color();
    seats.forEach((s, i) => {
      crowd.setMatrixAt(i, s);
      crowd.setColorAt(i, c.set(CROWD[(i * 5 + (i % 7)) % CROWD.length]));
    });
    group.add(crowd);
  }
  return { moving, emitters };
}

// Start gate: posts, banner and five lamps that count down
function addGate(group, track, material) {
  const p = track.place(0.6, 0);
  const gate = new THREE.Group();
  gate.position.set(p.x, 0, p.z);
  gate.rotation.y = p.h;
  const frame = new THREE.Mesh(startGate(track.half), material);
  const banner = new THREE.Mesh(gateBanner(track.half), material);
  banner.position.y = 7.05;
  // Lettering reads left to right on the screen
  if (Math.cos(p.h) < 0) banner.rotation.y = Math.PI;
  frame.castShadow = banner.castShadow = true;
  gate.add(frame, banner);
  const lamps = Array.from({ length: 5 }, (_, i) => {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), new THREE.MeshBasicMaterial({ color: 0x2a1512, toneMapped: false }));
    lamp.position.set((i - 2) * 1.7, 7, -1.5);
    gate.add(lamp);
    return lamp;
  });
  group.add(gate);
  return lamps;
}

// Strip that follows the height profile, sharing the painted ground
function bumpGeometry(track, f, area) {
  const across = 14;
  const along = Math.max(24, Math.ceil(f.half * 14));
  const wide = track.half + 1.6;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let i = 0; i <= along; i += 1) {
    const s = f.s + (i / along * 2 - 1) * f.half;
    for (let j = 0; j <= across; j += 1) {
      const lat = (j / across * 2 - 1) * wide;
      const p = track.place(s, lat);
      pos.push(p.x, track.heightAt(track.wrap(s), lat) + 0.015, p.z);
      uv.push((p.x - area.x) / area.w, 1 - (p.z - area.z) / area.d);
      if (i < along && j < across) {
        const a = i * (across + 1) + j;
        const b = a + across + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) {
    geo.setIndex(idx.map((_, i) => idx[i - (i % 3) + 2 - (i % 3)]));
    geo.computeVertexNormals();
  }
  return geo;
}

export function buildWorld(track, renderer, detail = 1) {
  const theme = THEMES[track.theme];
  const pad = 46;
  const { x0, x1, z0, z1 } = track.bounds;
  const area = { x: x0 - pad, z: z0 - pad, w: x1 - x0 + pad * 2, d: z1 - z0 + pad * 2 };
  const size = Math.min(renderer.capabilities.maxTextureSize, detail < 1 ? 2048 : 4096);
  const buildings = placeBuildings(track, theme);
  const pads = buildings.filter((b) => BUILDINGS[b.kind].pad).map((b) => {
    const [w, d] = BUILDINGS[b.kind].pad;
    return { ...b, w, d };
  });
  const { canvas, mask } = paintGround(track, theme, size, area, pads);
  const ground = groundMaterial(canvas, mask, theme, detail < 1 ? 4 : 8);
  const time = { value: 0 };
  const material = propMaterial(theme, time);
  const grass = propMaterial({ ...theme, coverAmount: theme.weather === 'snow' ? 0.6 : 0 }, time, { SWAY: '0.09' });
  const crowdMaterial = propMaterial({}, time, { CHEER: '' });

  const group = new THREE.Group();
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(area.w, area.d).rotateX(-Math.PI / 2), ground.material);
  plane.position.set(area.x + area.w / 2, 0, area.z + area.d / 2);
  plane.receiveShadow = true;
  group.add(plane);
  for (const f of track.bumps) {
    const bump = new THREE.Mesh(bumpGeometry(track, f, area), ground.material);
    bump.receiveShadow = bump.castShadow = true;
    group.add(bump);
  }

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const instanced = (geo, mat, list) => {
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, z, turn, scale, y = 0], i) => {
      m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(UP, turn), new THREE.Vector3(scale, scale, scale));
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const shapes = {};
  for (const [key, list] of Object.entries(scatter(track, theme, area, buildings))) {
    const kind = key.split('|')[0];
    const flimsy = kind === 'tuft' || kind === 'reed';
    if (flimsy && detail < 1) list.splice(Math.ceil(list.length * 0.5));
    const mesh = instanced((shapes[kind] ??= SMALL[kind](theme)), flimsy ? grass : material, list);
    if (flimsy || kind === 'pebble') mesh.castShadow = false;
  }
  const { moving, emitters } = addBuildings(group, buildings, theme, material, crowdMaterial);
  const lamps = addGate(group, track, material);
  const drums = instanced(fuelDrum(), material, track.drums.map((d) => [d.x, d.z, 0, 1]));
  drums.frustumCulled = false;

  const loose = placeLoose(track, buildings);
  const looseMeshes = {};
  for (const [kind, def] of Object.entries(LOOSE)) {
    const list = loose.filter((o) => o.kind === kind);
    if (!list.length) continue;
    const mesh = instanced(def.geo(), material, list.map((o) => [o.x, o.z, o.turn, 1, def.h]));
    mesh.frustumCulled = false;
    list.forEach((o, i) => Object.assign(o, { slot: i, r: def.r, h: def.h, mass: def.mass }));
    looseMeshes[kind] = mesh;
  }

  return {
    group, theme, area, emitters, drums, loose, looseMeshes, lamps,
    update(t) {
      time.value = ground.uniforms.time.value = t;
      for (const { mesh, move, shift } of moving) move(mesh, t + shift);
    },
    dispose() {
      const seen = new Set();
      group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry) seen.add(o.geometry);
        if (o.material) seen.add(o.material);
      });
      seen.forEach((o) => o.dispose());
      ground.dispose();
    },
  };
}
