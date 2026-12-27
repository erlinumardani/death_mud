// Scenery, buildings and signs, all built from simple shapes with one shared material
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { closeUps } from './ground.js';

/* ---------- painted signs ---------- */

const ATLAS = 1024;
const SIGNS = {
  plain: [4, 4, 24, 24],
  api: [0, 32, 320, 320], stripes: [352, 32, 320, 80], arrows: [352, 128, 320, 96], finish: [352, 240, 320, 80],
  banner: [0, 368, 1024, 128], bensin: [0, 512, 320, 160], ban: [336, 512, 320, 160], kopi: [672, 512, 320, 160],
  oli: [0, 688, 320, 160], awas: [336, 688, 160, 160], peti: [512, 688, 160, 160], keramat: [688, 688, 320, 160],
  screen: [688, 32, 320, 192], vent: [688, 240, 96, 96], tambang: [0, 864, 320, 144], sampah: [336, 864, 320, 144],
};

let atlas = null;
function signAtlas() {
  if (atlas) return atlas;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = ATLAS;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, ATLAS, ATLAS);
  const FACE = '"Rubik Dirt", "Saira Extra Condensed", "Arial Narrow", Arial, sans-serif';
  const PLAIN = '"Saira Condensed", "Arial Narrow", Arial, sans-serif';
  const on = (name, draw) => {
    const [x, y, w, h] = SIGNS[name];
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    draw(w, h);
    // Chips and stains
    for (let i = 0; i < 60; i += 1) {
      ctx.globalAlpha = 0.08 + Math.random() * 0.2;
      ctx.fillStyle = i % 2 ? '#4a2f1a' : '#d8c6a5';
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, 1 + Math.random() ** 3 * 14, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  };
  const fill = (color, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
  };
  const text = (t, x, y, size, color, face = FACE, weight = 400, max = 300) => {
    ctx.font = `${weight} ${size}px ${face}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(face === FACE ? t.toUpperCase() : t, x, y, max); // the display type only has capitals
  };
  const board = (name, back, front, big, small, trim) => on(name, (w, h) => {
    fill(trim, w, h);
    ctx.fillStyle = back;
    ctx.fillRect(9, 9, w - 18, h - 18);
    text(big, w / 2 + 3, h * 0.42 + 4, 58, 'rgba(0,0,0,0.45)', FACE, 400, w - 40);
    text(big, w / 2, h * 0.42, 58, front, FACE, 400, w - 40);
    text(small, w / 2, h * 0.77, 30, front, PLAIN, 700, w - 40);
  });
  const stripes = (w, h, a, b, step) => {
    fill(a, w, h);
    ctx.fillStyle = b;
    for (let x = -h; x < w + h; x += step * 2) {
      ctx.beginPath();
      ctx.moveTo(x, h);
      ctx.lineTo(x + step, h);
      ctx.lineTo(x + step + h, 0);
      ctx.lineTo(x + h, 0);
      ctx.fill();
    }
  };
  const flame = (x, y, s) => {
    ctx.fillStyle = '#1b1512';
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.bezierCurveTo(x + s * 0.2, y - s * 0.4, x + s * 0.75, y - s * 0.2, x + s * 0.55, y + s * 0.35);
    ctx.bezierCurveTo(x + s * 0.45, y + s * 0.7, x - s * 0.45, y + s * 0.7, x - s * 0.55, y + s * 0.3);
    ctx.bezierCurveTo(x - s * 0.7, y - s * 0.1, x - s * 0.2, y - s * 0.2, x, y - s);
    ctx.fill();
    ctx.fillRect(x - s * 0.62, y + s * 0.68, s * 1.24, s * 0.14);
  };
  on('api', (w, h) => {
    fill('#a5824c', w, h);
    ctx.strokeStyle = '#6d5230';
    ctx.lineWidth = 5;
    for (const x of [w * 0.32, w * 0.68]) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.fillStyle = '#1b1512';
    ctx.lineJoin = 'round';
    for (const [grow, c] of [[1, '#1b1512'], [0.86, '#f5b723']]) {
      ctx.fillStyle = ctx.strokeStyle = c;
      ctx.lineWidth = 12 * grow;
      ctx.beginPath();
      ctx.moveTo(w / 2, h * 0.46 - 88 * grow);
      ctx.lineTo(w / 2 + 92 * grow, h * 0.46 + 66 * grow);
      ctx.lineTo(w / 2 - 92 * grow, h * 0.46 + 66 * grow);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    flame(w / 2, h * 0.5, 44);
    text('MUDAH MELEDAK', w / 2, h * 0.79, 28, '#1b1512', PLAIN, 900);
    text('jangan parkir di sini', w / 2, h * 0.88, 21, '#1b1512', PLAIN, 700);
  });
  on('stripes', (w, h) => stripes(w, h, '#e6a61c', '#1d1814', 34));
  on('arrows', (w, h) => {
    fill('#b8281c', w, h);
    ctx.strokeStyle = '#f3e8d3';
    ctx.lineWidth = 26;
    for (let x = 34; x < w; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x + 38, h / 2);
      ctx.lineTo(x, h - 6);
      ctx.stroke();
    }
  });
  on('finish', (w, h) => {
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        ctx.fillStyle = (x + y) % 2 ? '#efe8da' : '#1b1713';
        ctx.fillRect(x * 20, y * 20, 20, 20);
      }
    }
  });
  on('banner', (w, h) => {
    fill('#a61f17', w, h);
    ctx.fillStyle = '#f2a91c';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillRect(0, h - 12, w, 12);
    for (const x of [90, w - 90]) {
      ctx.save();
      ctx.translate(x, h / 2);
      ctx.fillStyle = '#17756f';
      for (let i = 0; i < 8; i += 1) {
        ctx.rotate(Math.PI / 4);
        ctx.beginPath();
        ctx.ellipse(0, -26, 9, 22, 0, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = '#f2a91c';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, 7);
      ctx.fill();
      ctx.restore();
    }
    text('Lumpur Maut', w / 2 + 5, h / 2 + 9, 96, '#3c0b08', FACE, 400, 740);
    text('Lumpur Maut', w / 2, h / 2 + 3, 96, '#f7ecd2', FACE, 400, 740);
  });
  board('bensin', '#17756f', '#f7ecd2', 'Bensin', 'ECERAN, BISA UTANG', '#f2a91c');
  board('ban', '#f2a91c', '#5a130e', 'Tambal Ban', 'BUKA KALAU BANGUN', '#5a130e');
  board('kopi', '#7d1c15', '#f7ecd2', 'Kopi Pahit', 'SEPAHIT KALAH BALAPAN', '#e8dcc0');
  board('oli', '#22384f', '#f2c14b', 'Oli Mbah', 'LICIN SAMPAI TUA', '#c9bda2');
  board('keramat', '#e8dcc0', '#8a1c14', 'Suku Cadang', 'ASAL ADA', '#8a1c14');
  board('tambang', '#d8a21d', '#1d1814', 'Awas Ledakan', 'TAMBANG MASIH AKTIF', '#1d1814');
  board('sampah', '#3e5a34', '#efe3c4', 'Hutan Lindung', 'YANG DILINDUNGI POHONNYA', '#efe3c4');
  on('awas', (w, h) => {
    fill('#f0b21f', w, h);
    text('!', w / 2, h / 2 + 8, 150, '#1b1512', PLAIN, 900);
  });
  on('peti', (w, h) => {
    fill('#ffffff', w, h);
    ctx.strokeStyle = 'rgba(40,38,20,0.55)';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(10, 10);
    ctx.lineTo(w - 10, h - 10);
    ctx.stroke();
    text('AWAS', w / 2, h * 0.4, 38, 'rgba(30,28,14,0.8)', PLAIN, 900);
    text('PECAH', w / 2, h * 0.64, 38, 'rgba(30,28,14,0.8)', PLAIN, 900);
  });
  on('screen', (w, h) => {
    fill('#0d1b22', w, h);
    text('Gas', w / 2, h * 0.4, 92, '#ffb51f', FACE);
    text('ATAU PULANG', w / 2, h * 0.8, 38, '#7fe7dc', PLAIN, 900);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#000';
    for (let y = 0; y < h; y += 6) ctx.fillRect(0, y, w, 2);
  });
  on('vent', (w, h) => {
    fill('#6b665d', w, h);
    ctx.fillStyle = '#1b1815';
    for (let y = 12; y < h; y += 18) ctx.fillRect(10, y, w - 20, 9);
  });
  atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 8;
  return atlas;
}

/* ---------- material ---------- */

// theme.cover: colour that settles on everything facing up (snow, dust).
// defines: SWAY bends grass with the wind, CHEER makes a crowd hop, ROOM is for things seen from close by:
// the grime lies flat on every face and stays put on doors and lifts that move
export function propMaterial({ cover = 0xffffff, coverAmount: amount = 0 } = {}, time = { value: 0 }, defines = {}) {
  const grass = 'SWAY' in defines;
  const material = new THREE.MeshStandardMaterial({
    map: signAtlas(), vertexColors: true, flatShading: !grass, roughness: 0.88, side: grass ? THREE.DoubleSide : THREE.FrontSide,
  });
  Object.assign(material.defines, defines);
  const uniforms = {
    grime: { value: closeUps('stone')[0] }, cover: { value: new THREE.Color(cover) }, amount: { value: amount }, time,
  };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSpot; uniform float time;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef SWAY
          {
            vec4 root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            float w = sin(time * 2.1 + root.x * 0.31 + root.z * 0.23) + 0.5 * sin(time * 4.7 + root.x);
            transformed.x += w * SWAY * position.y;
            transformed.z += w * SWAY * 0.6 * position.y;
          }
        #endif
        #ifdef CHEER
          transformed.y += abs(sin(time * (5.0 + mod(float(gl_InstanceID), 5.0)) + float(gl_InstanceID))) * 0.35;
        #endif
        vec4 spot = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        #ifdef ROOM
          vSpot = spot.xyz;
        #else
          vSpot = (modelMatrix * spot).xyz;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSpot; uniform sampler2D grime; uniform vec3 cover; uniform float amount;`)
      .replace('#include <normal_fragment_maps>', `
        #ifdef ROOM
          vec3 side = abs(cross(dFdx(vSpot), dFdy(vSpot)));
          vec2 lie = side.y > max(side.x, side.z) ? vSpot.xz : side.x > side.z ? vSpot.zy : vSpot.xy;
          vec4 g1 = texture2D(grime, lie / 5.0, 3.0); // blurred: soot, not pebbles
          vec4 g2 = texture2D(grime, lie / 13.0 + 0.4, 2.0);
        #else
          vec4 g1 = texture2D(grime, (vSpot.xz + vSpot.y * vec2(0.71, 0.43)) / 7.0);
          vec4 g2 = texture2D(grime, vSpot.zy / 19.0 + 0.4);
        #endif
        #ifdef SWAY
          normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        #endif
        diffuseColor.rgb *= (0.62 + 0.76 * g1.g) * (0.8 + 0.4 * g2.r) * (0.72 + 0.28 * smoothstep(0.0, 1.6, vSpot.y));
        float top = dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        diffuseColor.rgb = mix(diffuseColor.rgb, cover, amount * smoothstep(0.55, 0.85, top) * smoothstep(0.3, 0.55, g2.r + 0.25 * g1.g));`);
  };
  return material;
}

/* ---------- shape kit ---------- */

export function lumpy(geo, amount, seed) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    // Same offset for coincident corners keeps the surface closed
    const h = Math.sin(p.getX(i) * 12.9 + p.getY(i) * 78.2 + p.getZ(i) * 37.7 + seed) * 43758.5;
    const k = 1 + (h - Math.floor(h) - 0.5) * amount;
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  return geo;
}

export class Kit {
  constructor() {
    this.list = [];
  }

  // shade: how much lighter the part gets per unit of height
  add(geo, color, { at = [0, 0, 0], turn = [0, 0, 0], sign = 'plain', shade = 0 } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const [sx, sy, sw, sh] = SIGNS[sign];
    const { position, uv } = g.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const u = sign === 'plain' ? 0.5 : uv.getX(i);
      const v = sign === 'plain' ? 0.5 : uv.getY(i);
      uv.setXY(i, (sx + 1 + u * (sw - 2)) / ATLAS, 1 - (sy + 1 + (1 - v) * (sh - 2)) / ATLAS);
    }
    if (turn[0] || turn[1] || turn[2]) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn, 'YXZ')));
    g.translate(...at);
    const c = new THREE.Color(color);
    const col = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i += 1) {
      const k = 1 + shade * (position.getY(i) - 0.5);
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.list.push(g);
    return this;
  }

  box(w, h, d, color, x, y, z, opts) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, { at: [x, y, z], ...opts });
  }

  cyl(r1, r2, h, seg, color, x, y, z, opts) {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, seg), color, { at: [x, y, z], ...opts });
  }

  // Straight bar from a to b
  bar(a, b, r, color, seg = 5) {
    const from = new THREE.Vector3(...a);
    const to = new THREE.Vector3(...b);
    const geo = new THREE.CylinderGeometry(r, r, from.distanceTo(to), seg);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize()));
    return this.add(geo, color, { at: from.add(to).multiplyScalar(0.5).toArray() });
  }

  // Flat sign facing +z before turning
  sign(name, w, h, x, y, z, turn = [0, 0, 0]) {
    return this.add(new THREE.PlaneGeometry(w, h), 0xffffff, { at: [x, y, z], turn, sign: name });
  }

  build() {
    return mergeGeometries(this.list);
  }
}

const kit = (fn) => {
  const k = new Kit();
  fn(k);
  return k.build();
};
const ico = (r, detail = 1) => new THREE.IcosahedronGeometry(r, detail);

/* ---------- small scenery, drawn in bulk ---------- */

// Skirt of branches: the hem alternates between tips and gaps
const skirt = (r, h, arms, seed) => {
  const geo = new THREE.ConeGeometry(r, h, arms * 2, 1, true);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    if (p.getY(i) > 0) continue;
    const n = Math.round((Math.atan2(p.getX(i), p.getZ(i)) / Math.PI) * arms + arms * 2);
    const k = n % 2 ? 0.62 : 0.94 + 0.12 * Math.sin(n * 2.3 + seed);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) - (n % 2 ? -0.22 : 0.12), p.getZ(i) * k);
  }
  return geo;
};
const conifer = (low, mid, top) => kit((k) => k
  .cyl(0.16, 0.28, 1.1, 7, 0x4a3420, 0, 0.55, 0)
  .add(skirt(2.1, 1.5, 9, 1), low, { at: [0, 1.35, 0], shade: 0.12 })
  .add(skirt(1.75, 1.45, 9, 2), low, { at: [0, 2.05, 0], turn: [0, 0.2, 0], shade: 0.08 })
  .add(skirt(1.4, 1.4, 8, 3), mid, { at: [0, 2.75, 0], turn: [0, 0.5, 0], shade: 0.05 })
  .add(skirt(1.02, 1.3, 7, 4), mid, { at: [0, 3.45, 0], turn: [0, 0.1, 0], shade: 0.04 })
  .add(skirt(0.62, 1.3, 6, 5), top, { at: [0, 4.15, 0] }));

const blade = (color, tip, count, height, spread) => {
  const pos = [];
  const col = [];
  const a = new THREE.Color(color);
  const b = new THREE.Color(tip);
  for (let i = 0; i < count; i += 1) {
    const t = (i / count) * 6.28 + i * 1.7;
    const r = 0.1 + ((i * 0.37) % 1) * 0.25;
    const h = height * (0.6 + ((i * 0.61) % 1) * 0.5);
    const [c, s] = [Math.cos(t), Math.sin(t)];
    pos.push(c * r - s * 0.07, 0, s * r + c * 0.07, c * r + s * 0.07, 0, s * r - c * 0.07, c * (r + spread * h), h, s * (r + spread * h));
    col.push(a.r, a.g, a.b, a.r, a.g, a.b, b.r, b.g, b.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 6).fill(0.012), 2));
  geo.attributes.uv.array.forEach((_, i, arr) => { if (i % 2) arr[i] = 0.985; });
  // Lit like the ground it grows from
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: count * 9 }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return geo;
};

export const SMALL = {
  // Broken blocks rather than round boulders
  rock: (t) => kit((k) => k.add(lumpy(ico(0.95, 1), 0.52, 3).scale(1.12, 0.78, 0.9), t.rock, { at: [0, 0.35, 0], shade: 0.38 })
    .add(lumpy(ico(0.55, 1), 0.5, 11).scale(1.1, 0.8, 1), t.rock, { at: [0.72, 0.22, 0.42], shade: 0.42 })),
  cactus: () => kit((k) => k
    .add(new THREE.CapsuleGeometry(0.36, 2.3, 4, 10), 0x4a7a3c, { at: [0, 1.4, 0], shade: 0.12 })
    .add(new THREE.CapsuleGeometry(0.21, 0.8, 3, 8), 0x568a45, { at: [0.8, 1.95, 0], shade: 0.12 })
    .add(new THREE.CapsuleGeometry(0.18, 0.5, 3, 8), 0x4a7a3c, { at: [0.45, 1.55, 0], turn: [0, 0, 1.57] })
    .add(new THREE.CapsuleGeometry(0.19, 0.6, 3, 8), 0x568a45, { at: [-0.7, 1.7, 0], shade: 0.12 })
    .add(new THREE.CapsuleGeometry(0.16, 0.4, 3, 8), 0x4a7a3c, { at: [-0.4, 1.3, 0], turn: [0, 0, 1.57] })
    .add(ico(0.15, 0), 0xe8748a, { at: [0.8, 2.6, 0] })),
  pine: () => conifer(0x2c5229, 0x3a6a33, 0x4e8443),
  snowpine: () => conifer(0x3d5d51, 0x6d8f8c, 0xdfe9f0),
  tree: () => kit((k) => k
    .cyl(0.2, 0.42, 2.6, 7, 0x4d3822, 0, 1.3, 0)
    .bar([0, 1.6, 0], [1.1, 2.8, 0.5], 0.12, 0x4d3822)
    .bar([0, 1.7, 0], [-1, 2.7, -0.6], 0.11, 0x4d3822)
    .add(lumpy(ico(1.75, 2), 0.24, 1), 0x44652a, { at: [0, 3.3, 0], shade: 0.09 })
    .add(lumpy(ico(1.25, 2), 0.26, 2), 0x55762f, { at: [1.25, 2.8, 0.6], shade: 0.09 })
    .add(lumpy(ico(1.15, 2), 0.26, 5), 0x3b5a24, { at: [-1.05, 2.7, -0.7], shade: 0.09 })
    .add(lumpy(ico(0.9, 1), 0.26, 7), 0x64863a, { at: [-0.4, 4, 0.9], shade: 0.05 })),
  bush: (t) => kit((k) => k
    .add(lumpy(ico(0.72, 2), 0.34, 4), t.bush ?? 0x66793a, { at: [0, 0.4, 0], shade: 0.35 })
    .add(lumpy(ico(0.5, 1), 0.36, 6), t.bush ?? 0x778a45, { at: [0.65, 0.3, 0.3], shade: 0.35 })
    .add(lumpy(ico(0.42, 1), 0.36, 9), t.bush ?? 0x5b6d33, { at: [-0.5, 0.25, 0.4], shade: 0.35 })),
  deadtree: () => kit((k) => {
    const c = 0x5a4636;
    k.cyl(0.16, 0.36, 3, 7, c, 0, 1.5, 0, { turn: [0.05, 0, 0.08] });
    k.bar([-0.1, 2.8, 0.1], [0.9, 4.6, 0.5], 0.13, c).bar([-0.1, 2.6, 0], [-1.3, 4.2, -0.4], 0.12, c)
      .bar([0.5, 3.8, 0.3], [1.9, 4.4, 0.1], 0.07, c).bar([-0.8, 3.5, -0.2], [-1.2, 5, 0.5], 0.07, c)
      .bar([0, 2, 0], [1.2, 2.9, -0.8], 0.08, c).bar([-1.3, 4.2, -0.4], [-2.3, 4.7, -0.6], 0.05, c).bar([0.9, 4.6, 0.5], [1, 5.6, 1.2], 0.05, c);
  }),
  log: () => kit((k) => k
    .cyl(0.42, 0.46, 2.7, 10, 0x5b3f25, 0, 0.42, 0, { turn: [Math.PI / 2, 0, 0], shade: 0.4 })
    .cyl(0.34, 0.34, 2.76, 10, 0xb58a58, 0, 0.42, 0, { turn: [Math.PI / 2, 0, 0] })
    .cyl(0.34, 0.38, 2.5, 10, 0x6b4a2c, 0.1, 1.1, 0.1, { turn: [Math.PI / 2, 0, 0], shade: 0.3 })
    .cyl(0.26, 0.26, 2.56, 10, 0xc19a66, 0.1, 1.1, 0.1, { turn: [Math.PI / 2, 0, 0] })
    .box(0.12, 1.5, 0.14, 0x3d2b18, 0.52, 0.75, 0.9).box(0.12, 1.5, 0.14, 0x3d2b18, -0.42, 0.75, -0.9)),
  tyres: () => kit((k) => {
    for (const i of [0, 1]) {
      for (const z of [-0.68, 0.68]) {
        k.add(new THREE.TorusGeometry(0.44, 0.22, 8, 16), i ? (z > 0 ? 0xd8d2c6 : 0xb3261e) : 0x24211f, { at: [0, 0.24 + i * 0.44, z], turn: [Math.PI / 2, 0, 0] });
      }
    }
  }),
  jersey: () => kit((k) => {
    const shape = new THREE.Shape([[-0.55, 0], [0.55, 0], [0.5, 0.28], [0.22, 0.6], [0.17, 1.15], [-0.17, 1.15], [-0.22, 0.6], [-0.5, 0.28]].map(([x, y]) => new THREE.Vector2(x, y)));
    k.add(new THREE.ExtrudeGeometry(shape, { depth: 2.6, bevelEnabled: false }).translate(0, 0, -1.3), 0x9d968a, { shade: 0.2 });
    k.sign('stripes', 2.3, 0.4, 0.21, 0.9, 0, [0, Math.PI / 2, 0]).sign('stripes', 2.3, 0.4, -0.21, 0.9, 0, [0, -Math.PI / 2, 0]);
  }),
  drift: () => kit((k) => k
    .add(lumpy(ico(1.2, 2), 0.2, 8).scale(1, 0.7, 1.35), 0xeaf1f8, { at: [0, 0.3, 0], shade: 0.08 })
    .add(lumpy(ico(0.7, 1), 0.28, 9), 0xdbe5ef, { at: [0.7, 0.3, 0.9], shade: 0.08 })),
  // Brown, so that nobody takes it for one of the green supply crates
  crate: () => kit((k) => k.box(1.5, 1.5, 1.5, 0x86633f, 0, 0.75, 0, { sign: 'peti', shade: 0.12 })
    .box(1.58, 0.13, 1.58, 0x563c26, 0, 0.07, 0)),
  // Dry grass and reeds; bend with the wind
  tuft: (t) => blade(t.tuft?.[0] ?? 0x5d6b2c, t.tuft?.[1] ?? 0xa3a955, 15, 1, 0.55),
  reed: () => blade(0x4d5a2a, 0x9aa65a, 13, 2.3, 0.18),
  pebble: (t) => kit((k) => k.add(lumpy(ico(0.3, 0), 0.4, 2).scale(1, 0.6, 1), t.rock, { at: [0, 0.08, 0], shade: 0.5 })
    .add(lumpy(ico(0.18, 0), 0.4, 5).scale(1, 0.6, 1), t.rock, { at: [0.45, 0.05, 0.2], shade: 0.5 })),
  // Bend boards, arrows to the driver's right or left
  chevronR: () => board(0),
  chevronL: () => board(Math.PI),
};
function board(flip) {
  return kit((k) => k.cyl(0.07, 0.07, 1.5, 6, 0x3d3832, -0.9, 0.75, 0).cyl(0.07, 0.07, 1.5, 6, 0x3d3832, 0.9, 0.75, 0)
    .box(2.7, 0.95, 0.08, 0x4b443c, 0, 1.45, 0, { turn: [-0.35, 0, 0] }).sign('arrows', 2.6, 0.86, 0, 1.45, 0.07, [-0.35, 0, flip]));
}

/* ---------- things that fly when a car hits them ---------- */

export const LOOSE = {
  cone: { r: 0.45, mass: 0.4, geo: () => kit((k) => k.box(0.72, 0.08, 0.72, 0x24211f, 0, -0.42, 0).add(new THREE.ConeGeometry(0.28, 0.9, 12), 0xf0601c, { at: [0, 0.05, 0] })
    .cyl(0.135, 0.175, 0.14, 12, 0xf6efe0, 0, 0.12, 0)), h: 0.46 },
  crate: { r: 0.8, mass: 1, geo: () => SMALL.crate().scale(0.8, 0.8, 0.8).translate(0, -0.6, 0), h: 0.6 },
  drum: { r: 0.6, mass: 1, geo: () => kit((k) => k.cyl(0.5, 0.5, 1.35, 14, 0x3f6a72, 0, 0, 0, { shade: 0.15 }).cyl(0.53, 0.53, 0.08, 14, 0x315057, 0, 0.24, 0).cyl(0.53, 0.53, 0.08, 14, 0x315057, 0, -0.24, 0)
    .cyl(0.42, 0.42, 0.04, 14, 0x2a454b, 0, 0.67, 0)), h: 0.68 },
  tyre: { r: 0.6, mass: 0.7, geo: () => kit((k) => k.add(new THREE.TorusGeometry(0.42, 0.22, 8, 16), 0x24211f, { turn: [Math.PI / 2, 0, 0] })), h: 0.23 },
};

// Fuel drum that explodes; matches the drums in the race simulation
export const fuelDrum = () => kit((k) => k.cyl(0.55, 0.55, 1.5, 16, 0xb3281c, 0, 0.75, 0, { shade: 0.2 }).cyl(0.58, 0.58, 0.09, 16, 0x8c1d14, 0, 0.48, 0).cyl(0.58, 0.58, 0.09, 16, 0x8c1d14, 0, 1.02, 0)
  .cyl(0.565, 0.565, 0.3, 16, 0xe9b024, 0, 0.75, 0).cyl(0.47, 0.47, 0.05, 16, 0x7a1a12, 0, 1.5, 0).cyl(0.1, 0.1, 0.08, 8, 0x2a2420, 0.25, 1.55, 0)
  .sign('awas', 0.6, 0.6, 0, 1.54, 0, [-Math.PI / 2, 0, 0]));

/* ---------- buildings ---------- */

const RUST = 0x9a4a2c;
const STEEL = 0x6f6a62;
const WOOD = 0x7b5b39;

function container(k, color, x, y, z, turn = 0, sign = null) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  const put = (px, py, pz) => [x + px * c + pz * s, y + py, z - px * s + pz * c];
  k.box(2.7, 2.7, 7, color, ...put(0, 1.35, 0), { turn: [0, turn, 0], shade: 0.08 });
  for (let i = -3; i <= 3; i += 1) k.box(2.82, 2.5, 0.22, color, ...put(0, 1.35, i * 1.02), { turn: [0, turn, 0], shade: 0.08 });
  for (const e of [-3.5, 3.5]) k.box(2.86, 2.86, 0.16, STEEL, ...put(0, 1.4, e), { turn: [0, turn, 0] });
  if (sign) k.sign(sign, 4, 2, ...put(0, 2.8, 0), [-Math.PI / 2, 0, turn]);
}

function roof(k, w, d, y, color, ridge = 1.1) {
  const slope = Math.atan2(ridge, w / 2);
  const len = Math.hypot(ridge, w / 2) + 0.35;
  for (const side of [1, -1]) {
    k.box(len, 0.12, d + 0.8, color, side * (w / 4 + 0.08), y + ridge / 2, 0, { turn: [0, 0, -side * slope] });
    for (let z = -d / 2; z <= d / 2; z += 0.9) k.box(len, 0.1, 0.16, color, side * (w / 4 + 0.08), y + ridge / 2 + 0.1, z, { turn: [0, 0, -side * slope], shade: 0.02 });
  }
}

const ladder = (k, x, z, h, turn = 0) => {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  for (const o of [-0.3, 0.3]) k.box(0.09, h, 0.09, STEEL, x + o * c, h / 2, z - o * s, {});
  for (let y = 0.4; y < h; y += 0.55) k.box(0.6, 0.07, 0.07, STEEL, x, y, z, { turn: [0, turn, 0] });
};

const mast = (k, h, w, color) => {
  for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.bar([x * w, 0, z * w], [x * w * 0.35, h, z * w * 0.35], 0.1, color);
  for (let i = 0; i < 4; i += 1) {
    const f = (t) => w * (1 - 0.65 * t);
    const [a, b] = [i / 4, (i + 1) / 4];
    k.bar([-f(a), a * h, -f(a)], [f(b), b * h, -f(b)], 0.055, color).bar([-f(a), a * h, f(a)], [f(b), b * h, f(b)], 0.055, color)
      .bar([-f(a), a * h, -f(a)], [-f(b), b * h, f(b)], 0.055, color).bar([f(a), a * h, -f(a)], [f(b), b * h, f(b)], 0.055, color);
  }
};

// r: clear radius, pad: slab size, emit: smoke, fire or light sources, moving: animated parts
export const BUILDINGS = {
  tank: { r: 8, pad: [16, 16], make: (k) => {
    k.cyl(5.3, 5.6, 6.6, 12, 0xa63c26, 0, 3.4, 0, { shade: 0.03 });
    for (const y of [0.5, 3.4, 6.5]) k.cyl(5.75, 5.75, 0.45, 12, y > 6 ? 0xc04a30 : 0x7c2a1b, 0, y, 0);
    k.cyl(4.9, 4.9, 0.3, 12, 0x9b7a48, 0, 6.75, 0);
    k.add(new THREE.CircleGeometry(4.6, 12), 0xffffff, { at: [0, 6.92, 0], turn: [-Math.PI / 2, 0, 0], sign: 'api' });
    ladder(k, 0, 5.75, 6.8);
    k.bar([5.2, 0.6, 1], [8.4, 0.6, 1], 0.28, STEEL, 8).bar([8.4, 0.6, 1], [8.4, 0.6, -5], 0.28, STEEL, 8);
    k.cyl(0.55, 0.55, 0.16, 10, 0xb3281c, 7, 1.15, 1).cyl(0.08, 0.08, 0.6, 6, STEEL, 7, 0.9, 1);
    k.box(0.7, 0.35, 0.7, 0x8a6a3c, -2.8, 7, 2.6);
  } },
  containers: { r: 6.4, pad: [12, 10], make: (k) => {
    container(k, 0x2d6f6c, -2.6, 0, 0, 0.04);
    container(k, 0xb0552a, 1.6, 0, -0.4, -0.09, 'keramat');
    container(k, 0xc79a3b, -1.6, 2.75, 0.4, 0.2, 'oli');
    k.box(1.4, 1.4, 1.4, 0x8d8f5c, 4.5, 0.7, 2.6, { sign: 'peti', turn: [0, 0.4, 0] }).box(1.2, 1.2, 1.2, 0x7d7f50, 4.4, 0.6, 1, { sign: 'peti', turn: [0, 0.1, 0] });
  } },
  pumpjack: { r: 6.5, pad: [6, 12], make: (k) => {
    k.box(2.4, 0.4, 9, 0x5f584f, 0, 0.2, 0);
    for (const x of [-0.8, 0.8]) k.bar([x, 0.4, 1.8], [x * 0.3, 5, 0.4], 0.16, 0xc7901e, 6).bar([x, 0.4, -1.2], [x * 0.3, 5, 0.4], 0.16, 0xc7901e, 6);
    k.box(1.7, 1.6, 2, 0x3f6a72, 0, 1.2, -3).cyl(0.2, 0.2, 2.2, 8, STEEL, 0, 1.2, 4.7);
  }, moving: [{ at: [0, 5.1, 0.4], make: (k) => {
    k.box(0.45, 0.6, 9, 0xd89c24, 0, 0, 0).box(0.7, 1.9, 0.9, 0xb3281c, 0, -0.2, 4.6).box(1.3, 1.5, 1.2, 0x4b443c, 0, -0.2, -3.9).bar([0, -0.6, 4.7], [0, -3, 4.7], 0.05, 0x2a2420);
  }, move: (o, t) => { o.rotation.x = Math.sin(t * 1.5) * 0.24; } }] },
  windmill: { r: 3.6, pad: [6, 6], make: (k) => {
    mast(k, 8.6, 1.7, 0x8b8377);
    k.cyl(1.5, 1.6, 1.8, 14, 0x9aa39c, 2.9, 1, 1.6, { shade: 0.15 });
  }, moving: [{ at: [0, 8.9, 0.5], make: (k) => {
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * 6.283;
      k.box(0.55, 1.7, 0.06, i % 2 ? 0xc9c0ae : 0xa84428, Math.cos(a) * 1.35, Math.sin(a) * 1.35, 0, { turn: [0, 0.35, a - 1.57] });
    }
    k.cyl(0.28, 0.28, 0.4, 10, STEEL, 0, 0, 0, { turn: [1.57, 0, 0] });
  }, move: (o, t) => { o.rotation.set(-0.35, 0, t * 2.4); } }] },
  warung: { r: 5.4, pad: [10, 9], make: (k) => {
    k.box(6.4, 2.7, 4.4, 0x9c7b50, 0, 1.35, -0.4, { shade: 0.1 });
    k.box(2.4, 1, 0.1, 0x2a2018, -1, 1.7, 1.84).box(1.2, 2, 0.1, 0x5a3b22, 1.9, 1, 1.84);
    for (let i = 0; i < 9; i += 1) k.box(7.4, 0.1, 0.5, i % 3 === 1 ? RUST : 0x9b8f82, 0, 3.15 - i * 0.055, -2.4 + i * 0.6, { turn: [0.1, 0, 0] });
    k.bar([-3.2, 0, 2.7], [-3.2, 2.7, 2.7], 0.08, WOOD).bar([3.2, 0, 2.7], [3.2, 2.7, 2.7], 0.08, WOOD);
    k.box(4, 2, 0.12, 0x4b3a26, 0, 4, 1.3, { turn: [-0.65, 0, 0] }).sign('kopi', 3.8, 1.85, 0, 4.03, 1.4, [-0.65, 0, 0]);
    k.box(2.4, 0.12, 0.6, WOOD, 0.4, 0.6, 3.5);
    for (const x of [-0.5, 1.3]) k.box(0.12, 0.6, 0.5, WOOD, x, 0.3, 3.5);
  }, emit: [{ type: 'steam', at: [-2, 3.6, -1] }] },
  bensin: { r: 5, pad: [11, 9], make: (k) => {
    for (const [x, z] of [[-3.4, -2], [3.4, -2], [3.4, 2], [-3.4, 2]]) k.cyl(0.14, 0.14, 4, 8, 0xe8dcc0, x, 2, z);
    k.box(8, 0.35, 5.4, 0xd9d0bd, 0, 4.1, 0).box(8.2, 0.5, 5.6, 0x17756f, 0, 3.95, 0);
    k.sign('bensin', 5, 2.5, 0, 4.3, 0, [-Math.PI / 2, 0, 0]);
    for (const x of [-1.4, 1.4]) k.box(0.9, 1.7, 0.6, 0xb3281c, x, 0.95, 0, { shade: 0.15 }).box(0.6, 0.4, 0.05, 0xf3e8d3, x, 1.4, 0.33);
    k.box(5, 0.24, 1.6, 0x9d968a, 0, 0.12, 0);
  } },
  tambal: { r: 5.2, pad: [10, 9], make: (k) => {
    k.box(5, 2.6, 4, 0x6d7f86, 0, 1.3, -0.6, { shade: 0.1 }).box(2.8, 2, 0.1, 0x231e1a, -0.4, 1, 1.42);
    for (let i = 0; i < 8; i += 1) k.box(5.8, 0.1, 0.55, i % 3 ? 0x8d8377 : RUST, 0, 3 - i * 0.05, -2.6 + i * 0.62, { turn: [0.09, 0, 0] });
    k.box(3.8, 1.95, 0.1, 0x4b3a26, 0, 3.9, 1.2, { turn: [-0.65, 0, 0] }).sign('ban', 3.6, 1.8, 0, 3.94, 1.3, [-0.65, 0, 0]);
    for (const [x, z, n] of [[3.6, 0.8, 5], [3.9, -0.8, 3], [-3.5, 1.7, 4], [2.6, 2.6, 2]]) {
      for (let i = 0; i < n; i += 1) k.add(new THREE.TorusGeometry(0.5, 0.23, 7, 14), 0x292523, { at: [x + (i % 2) * 0.09, 0.24 + i * 0.44, z], turn: [Math.PI / 2, 0, 0] });
    }
  } },
  wreckVan: { r: 3.4, make: (k) => {
    k.box(2.3, 1.3, 5, 0x5e4234, 0, 1, 0, { shade: 0.2 }).box(2.1, 0.9, 3, 0x4c362b, 0, 2, -0.6).box(1.8, 0.6, 0.06, 0x17130f, 0, 2, 0.95, { turn: [-0.35, 0, 0] });
    k.box(1.7, 0.05, 1.4, 0x33251d, 0, 1.68, 1.7, { turn: [-0.5, 0, 0] });
    for (const [x, z] of [[-1.15, 1.6], [1.15, -1.6]]) k.cyl(0.42, 0.42, 0.3, 12, 0x201c19, x, 0.42, z, { turn: [0, 0, 1.57] });
  }, emit: [{ type: 'smoke', at: [0, 1.9, 1.6] }] },
  poles: { r: 1.2, make: (k) => {
    k.cyl(0.14, 0.2, 8, 8, 0x5d4730, 0, 4, 0).box(3, 0.16, 0.16, 0x5d4730, 0, 7.4, 0).box(2.2, 0.14, 0.14, 0x5d4730, 0, 6.7, 0);
    for (const x of [-1.3, -0.5, 0.5, 1.3]) k.cyl(0.08, 0.1, 0.24, 6, 0xd8d8c8, x, 7.6, 0);
  } },
  billboard: { r: 4, make: (k) => {
    for (const x of [-2.6, 2.6]) k.cyl(0.16, 0.16, 4, 8, STEEL, x, 2, -0.6).bar([x, 0, -2.6], [x, 3.4, -0.7], 0.09, STEEL);
    k.box(7.4, 3.9, 0.2, 0x4a443c, 0, 3.6, 0, { turn: [-0.75, 0, 0] }).sign('oli', 7, 3.5, 0, 3.68, 0.1, [-0.75, 0, 0]);
  } },
  tower: { r: 3.4, pad: [6, 6], make: (k) => {
    for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.bar([x * 1.7, 0, z * 1.7], [x * 1.3, 5.2, z * 1.3], 0.13, WOOD);
    k.bar([-1.6, 0.6, 1.6], [1.4, 4.6, 1.4], 0.07, WOOD).bar([1.6, 0.6, -1.6], [-1.4, 4.6, -1.4], 0.07, WOOD).bar([1.6, 0.6, 1.6], [1.4, 4.6, -1.4], 0.07, WOOD);
    k.box(3.6, 0.2, 3.6, 0x8a6a44, 0, 5.2, 0).box(3.4, 1, 0.12, WOOD, 0, 5.8, 1.6).box(3.4, 1, 0.12, WOOD, 0, 5.8, -1.6).box(0.12, 1, 3.4, WOOD, 1.6, 5.8, 0).box(0.12, 1, 3.4, WOOD, -1.6, 5.8, 0);
    k.add(new THREE.ConeGeometry(3, 1.5, 4), 0x9a4a2c, { at: [0, 8, 0], turn: [0, 0.785, 0] });
    for (const [x, z] of [[-1.5, -1.5], [1.5, 1.5], [1.5, -1.5], [-1.5, 1.5]]) k.bar([x, 5.2, z], [x, 7.5, z], 0.07, WOOD);
  } },
  stilts: { r: 5.4, make: (k) => {
    for (const x of [-2.6, 0, 2.6]) for (const z of [-2, 2]) k.cyl(0.14, 0.18, 2, 6, 0x4b3826, x, 1, z);
    k.box(6.6, 0.22, 5.4, 0x6d5335, 0, 2, 0).box(4.8, 2.2, 3.4, 0x7d6642, 0, 3.2, -0.6, { shade: 0.08 }).box(1.1, 1.7, 0.1, 0x2b2118, 0.8, 2.95, 1.13);
    roof(k, 5.4, 4, 4.3, 0x6b7a4a);
    for (let i = 0; i < 8; i += 1) k.box(1.1, 0.12, 0.5, 0x7a5f3e, 0.8, 1.9 - i * 0.24, 3 + i * 0.5);
    k.bar([-3, 2, 2.6], [-3, 3, 2.6], 0.07, WOOD).bar([3, 2, 2.6], [3, 3, 2.6], 0.07, WOOD).bar([-3, 3, 2.6], [0, 3, 2.6], 0.06, WOOD);
  }, emit: [{ type: 'lamp', at: [-1.6, 3.6, 1.6] }] },
  boat: { r: 3, make: (k) => {
    k.add(new THREE.CylinderGeometry(1.1, 1.1, 5, 10, 1, true, Math.PI / 2, Math.PI).scale(1, 1, 0.7), 0x3f6a72, { at: [0, 0.8, 0], turn: [Math.PI / 2, 0, 0], shade: 0.4 });
    k.box(1.9, 0.12, 0.5, 0x8a6a44, 0, 0.7, 1).box(1.9, 0.12, 0.5, 0x8a6a44, 0, 0.7, -1).bar([1.4, 0.3, -1.6], [0.6, 1, 2.2], 0.05, WOOD);
  } },
  excavator: { r: 6, pad: [8, 10], make: (k) => {
    for (const x of [-1.5, 1.5]) k.box(0.9, 1.1, 5, 0x2a2623, x, 0.55, 0).cyl(0.55, 0.55, 0.94, 12, 0x3a3531, x, 0.55, 2.3, { turn: [0, 0, 1.57] }).cyl(0.55, 0.55, 0.94, 12, 0x3a3531, x, 0.55, -2.3, { turn: [0, 0, 1.57] });
    k.box(2.6, 0.5, 2.4, 0x3a3531, 0, 1.2, 0);
  }, moving: [{ at: [0, 1.4, 0], make: (k) => {
    k.box(3.2, 1.6, 4.2, 0xdba01e, 0, 0.9, -0.9, { shade: 0.12 }).box(1.3, 1.9, 1.8, 0xe5ac28, -0.8, 1.5, 1).box(1.1, 1, 0.06, 0x1c2a30, -0.8, 1.8, 1.93).sign('vent', 1.6, 1.2, 0.4, 1.72, -1.8, [-1.57, 0, 0]);
    k.bar([0.8, 1.2, 1], [0.8, 4.6, 4], 0.32, 0xdba01e, 6).bar([0.8, 4.6, 4], [0.8, 1.6, 6.4], 0.25, 0xdba01e, 6).bar([0.8, 1.4, 1.8], [0.8, 3.6, 3.6], 0.12, 0xc9c0ae, 6);
    k.box(1.5, 1.1, 1.1, 0x4b443c, 0.8, 1, 6.3, { turn: [0.5, 0, 0] });
  }, move: (o, t) => { o.rotation.y = Math.sin(t * 0.45) * 0.7; } }] },
  heap: { r: 7, make: (k, t) => {
    k.add(lumpy(new THREE.ConeGeometry(5.4, 3.8, 18, 4), 0.1, 4), t.rock, { at: [0, 1.8, 0], shade: 0.12 });
    k.add(lumpy(new THREE.ConeGeometry(3.4, 2.4, 14, 3), 0.12, 7), t.rock, { at: [4, 1.1, 2.6], shade: 0.16 });
    k.box(1.4, 0.3, 10, 0x5f584f, -4.4, 3, -1, { turn: [-0.42, 0.9, 0] }).box(1.1, 0.12, 10, 0x25211e, -4.4, 3.2, -1, { turn: [-0.42, 0.9, 0] });
    k.bar([-5.6, 0, -2], [-5.6, 2.6, -2], 0.12, 0xdba01e).bar([-2.4, 0, 1.2], [-2.4, 4, 1.2], 0.12, 0xdba01e);
  } },
  dumper: { r: 5, pad: [8, 11], make: (k) => {
    for (const x of [-1.6, 1.6]) for (const z of [2.2, -1.8]) k.cyl(1.05, 1.05, 0.9, 16, 0x26221f, x, 1.05, z, { turn: [0, 0, 1.57] }).cyl(0.5, 0.5, 0.94, 10, 0xdba01e, x, 1.05, z, { turn: [0, 0, 1.57] });
    k.box(2, 0.6, 7, 0x4b443c, 0, 1.4, 0).box(3.2, 1.4, 1.6, 0xdba01e, 0, 2.2, 3, { shade: 0.1 }).box(1.4, 1.2, 1.3, 0xe5ac28, -0.8, 3.4, 2.9).box(1.2, 0.7, 0.06, 0x1c2a30, -0.8, 3.5, 3.58);
    k.box(3.8, 0.3, 5, 0xc98f18, 0, 2.6, -1, { turn: [0.1, 0, 0] }).box(0.25, 1.4, 5, 0xdba01e, -1.9, 3.2, -1, { turn: [0.1, 0, 0] }).box(0.25, 1.4, 5, 0xdba01e, 1.9, 3.2, -1, { turn: [0.1, 0, 0] }).box(3.9, 0.25, 1.6, 0xdba01e, 0, 4.2, 2, { turn: [0.1, 0, 0] });
    k.add(lumpy(ico(1.8, 2), 0.2, 3).scale(0.95, 0.5, 1.25), 0x837b72, { at: [0, 3.2, -1], shade: 0.15 });
  } },
  sawmill: { r: 6.4, pad: [12, 10], make: (k) => {
    for (const x of [-4.4, 4.4]) for (const z of [-3, 0, 3]) k.cyl(0.16, 0.16, 3.4, 6, WOOD, x, 1.7, z);
    roof(k, 9.4, 7, 3.4, 0x8a4a32, 1.5);
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 4 - i; j += 1) {
      k.cyl(0.42, 0.42, 5, 9, 0x6b4a2c, 6.4 + (j + i * 0.5) * 0.86 - 1.2, 0.42 + i * 0.74, 0, { turn: [1.57, 0, 0], shade: 0.15 }).cyl(0.34, 0.34, 5.05, 9, 0xc19a66, 6.4 + (j + i * 0.5) * 0.86 - 1.2, 0.42 + i * 0.74, 0, { turn: [1.57, 0, 0] });
    }
  }, emit: [{ type: 'spark', at: [0, 1.4, 4.2] }] },
  logpile: { r: 4, make: (k) => {
    for (let i = 0; i < 4; i += 1) for (let j = 0; j < 5 - i; j += 1) {
      const x = (j + i * 0.5 - 2) * 1.04;
      k.cyl(0.5, 0.5, 6, 9, 0x63452a, x, 0.5 + i * 0.88, 0, { turn: [1.57, 0, 0], shade: 0.12 }).cyl(0.42, 0.42, 6.06, 9, 0xc79f69, x, 0.5 + i * 0.88, 0, { turn: [1.57, 0, 0] });
    }
  } },
  cabin: { r: 5.6, make: (k) => {
    for (let i = 0; i < 7; i += 1) k.box(6 + (i % 2) * 0.3, 0.4, 4.6 + ((i + 1) % 2) * 0.3, i % 2 ? 0x6d4c2e : 0x7d5936, 0, 0.2 + i * 0.4, 0);
    roof(k, 6.6, 5, 2.8, 0x5a3d28, 2);
    k.box(1, 1.8, 0.1, 0x3a2718, -1.2, 0.9, 2.48).box(1.1, 0.9, 0.1, 0xffc766, 1.3, 1.4, 2.48).box(0.9, 2.2, 0.9, 0x6f6a62, 2, 4.4, -1);
  }, emit: [{ type: 'chimney', at: [2, 5.6, -1] }] },
  radio: { r: 3, pad: [6, 6], make: (k) => {
    mast(k, 13, 1.6, 0xc23b28);
    k.box(2, 1.7, 1.6, 0x9aa39c, 2.6, 0.85, 1.4, { shade: 0.1 });
  }, emit: [{ type: 'beacon', at: [0, 13.2, 0] }] },
  snowcat: { r: 4, make: (k) => {
    for (const x of [-1.5, 1.5]) k.box(1.1, 0.9, 5.4, 0x26221f, x, 0.5, 0);
    k.box(2.6, 1.1, 5, 0xc23b28, 0, 1.4, 0, { shade: 0.1 }).box(2.4, 1.4, 2, 0xd04a34, 0, 2.6, 0.9).box(2.1, 0.8, 0.06, 0x1c2a30, 0, 2.7, 1.93).box(4.4, 1.2, 0.2, 0xdba01e, 0, 0.8, 3.4, { turn: [0.2, 0, 0] }).box(2.2, 0.3, 2.2, 0x4b443c, 0, 2, -1.4);
  } },
  tribune: { r: 8, pad: [16, 9], crowd: true, make: (k) => {
    for (let i = 0; i < 5; i += 1) k.box(14, 0.9 + i * 0.9, 1.3, i % 2 ? 0x6f6a62 : 0x837d73, 0, (0.9 + i * 0.9) / 2, 2.6 - i * 1.3);
    k.box(14.4, 0.5, 0.14, 0xffffff, 0, 1.15, 3.32).sign('banner', 14, 1.4, 0, 1, 3.42);
    for (const x of [-7, 0, 7]) k.bar([x, 0, -3.6], [x, 8, -3.6], 0.14, STEEL);
    k.box(15, 0.16, 3.4, 0x17756f, 0, 8, -2.4, { turn: [0.14, 0, 0] });
  } },
  floodlight: { r: 2.6, pad: [4, 4], make: (k) => {
    mast(k, 12, 1.1, STEEL);
    k.box(4.4, 2.2, 0.4, 0x3a3531, 0, 12.6, 0.2, { turn: [0.5, 0, 0] });
    for (let i = 0; i < 8; i += 1) k.cyl(0.4, 0.4, 0.2, 12, 0xffffff, (i % 4) * 1.05 - 1.57, 12.6 + (i < 4 ? 0.45 : -0.45), 0.5 + (i < 4 ? 0.25 : -0.22), { turn: [2.07, 0, 0] });
  }, emit: [{ type: 'flood', at: [0, 12.4, 0.8] }] },
  bigscreen: { r: 5, pad: [9, 4], make: (k) => {
    for (const x of [-3.4, 3.4]) k.box(0.5, 5, 0.5, STEEL, x, 2.5, -0.5);
    k.box(9, 5.4, 0.6, 0x2a2623, 0, 6, 0, { turn: [-0.8, 0, 0] }).sign('screen', 8.4, 4.9, 0, 6.24, 0.25, [-0.8, 0, 0]);
  } },
  torch: { r: 1.6, make: (k) => {
    k.cyl(0.65, 0.5, 1.6, 10, 0x4b443c, 0, 0.8, 0).cyl(0.72, 0.72, 0.16, 10, 0x2a2623, 0, 1.5, 0).cyl(0.6, 0.6, 0.06, 10, 0xff8a2a, 0, 1.6, 0);
  }, emit: [{ type: 'fire', at: [0, 1.7, 0] }] },
  flagpole: { r: 1.6, make: (k) => k.cyl(0.08, 0.1, 5, 8, 0xc9c0ae, 0, 2.5, 0).box(2.4, 1.3, 0.05, 0xb3281c, 1.25, 4.3, 0, { turn: [-0.5, 0, 0] }).box(2.4, 0.4, 0.06, 0xf2a91c, 1.25, 4.3, 0.02, { turn: [-0.5, 0, 0] }) },
  notice: { r: 3, make: (k, t) => k.cyl(0.12, 0.12, 2.6, 7, WOOD, -1.5, 1.3, 0).cyl(0.12, 0.12, 2.6, 7, WOOD, 1.5, 1.3, 0).box(4.6, 2.2, 0.12, 0x4b3a26, 0, 2.7, 0, { turn: [-0.75, 0, 0] }).sign(t.notice ?? 'ban', 4.4, 2, 0, 2.76, 0.07, [-0.75, 0, 0]) },
};

// Gate over the start line, spanning the given half width
export const startGate = (half) => kit((k) => {
  for (const side of [-1, 1]) {
    const x = side * (half + 1.7);
    k.box(1.9, 0.5, 1.9, 0x9d968a, x, 0.25, 0);
    for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) k.box(0.16, 6.6, 0.16, 0xd8a21d, x + a, 3.4, b);
    for (let y = 0.8; y < 6.4; y += 1) k.bar([x - 0.5, y, 0.5], [x + 0.5, y + 1, 0.5], 0.05, 0xd8a21d).bar([x + 0.5, y, -0.5], [x - 0.5, y + 1, -0.5], 0.05, 0xd8a21d);
  }
  const w = half * 2 + 5;
  k.box(w, 0.22, 0.22, 0xd8a21d, 0, 6.8, 0.5).box(w, 0.22, 0.22, 0xd8a21d, 0, 6.8, -0.5);
  for (let x = -w / 2; x < w / 2 - 0.5; x += 1) k.bar([x, 6.8, 0.5], [x + 1, 6.8, -0.5], 0.05, 0xd8a21d);
});
export const gateBanner = (half) => kit((k) => k.sign('banner', half * 2 + 1, 2.1, 0, 0, 0, [-Math.PI / 2, 0, 0]));
export const spectator = () => kit((k) => k.box(0.42, 0.62, 0.3, 0xffffff, 0, 0.35, 0).add(ico(0.19, 1), 0xb98a62, { at: [0, 0.84, 0] }));
