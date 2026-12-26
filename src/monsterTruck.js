// Xinlehong 9145 monster truck with green and red liveries.
// Floor y = 0, front = +Z, the truck's left = +X.
import * as THREE from 'three';
import { aroundAxle, lathe, lugGeometry } from './chassisAndWheels.js';
import {
  Helix, add, bar, circlePoints, cyl, mappedBox, mirrored, plateGeometry, rbox, rectPoints, ribbon,
  roundPoly, sideGeometry, tube,
} from './shapes.js';

const TIRE_R = 0.62;
const AXLE_Z = 1.3;
const TRACK_X = 1.22;
const Z_MAX = 2.0;
const Z_MIN = -1.85;
const SIDE_Y0 = 0.8;
const SIDE_Y1 = 1.6;

export const LIVERIES = {
  green: { bright: '#00d492', main: '#00824f', deep: '#00291a' },
  red: { bright: '#ff1a08', main: '#b80306', deep: '#2e0000' },
};

const { clamp, lerp, smoothstep } = THREE.MathUtils;

/* ---------- body surface ---------- */

// Smooth curve through [z, value] keys sorted by z
function spline(keys) {
  const slope = (i) => {
    const a = keys[Math.max(i - 1, 0)];
    const b = keys[Math.min(i + 1, keys.length - 1)];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  return (z) => {
    let i = 0;
    while (i < keys.length - 2 && z > keys[i + 1][0]) i += 1;
    const [z0, v0] = keys[i];
    const [z1, v1] = keys[i + 1];
    const h = z1 - z0;
    const t = clamp((z - z0) / h, 0, 1);
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * h * slope(i)
      + (3 * t2 - 2 * t3) * v1 + (t3 - t2) * h * slope(i + 1);
  };
}

const topY = spline([[-1.85, 1.5], [-1.2, 1.53], [-0.6, 1.52], [0.1, 1.48], [0.7, 1.46], [1.25, 1.44], [1.7, 1.39], [2.0, 1.32]]);
const plan = spline([[-1.85, 0.62], [-1.3, 0.69], [-0.6, 0.62], [0, 0.6], [0.6, 0.63], [1.3, 0.71], [1.7, 0.69], [2.0, 0.62]]);
const sill = spline([[-1.85, 1.17], [-1.7, 1.13], [-0.85, 0.95], [-0.3, 0.88], [0.5, 0.87], [0.95, 0.9], [1.8, 1.0], [2.0, 1.0]]);
const ARCHES = [
  { z: 1.4, r: 0.46, y: 0.84, h: 0.43 },
  { z: -1.3, r: 0.46, y: 0.92, h: 0.39 },
];
const SHOULDER = 0.1;

function bottomY(z) {
  let y = sill(z);
  for (const a of ARCHES) {
    const k = (z - a.z) / a.r;
    if (Math.abs(k) < 1) y = Math.max(y, a.y + a.h * Math.sqrt(1 - k * k));
  }
  return y;
}

// Skin half width: waisted doors, tucked sills and flared arches
function skinX(y, z) {
  const rise = clamp((y - 0.88) / (topY(z) - SHOULDER - 0.88), 0, 1);
  let x = plan(z) - 0.075 * (1 - rise) ** 2 + 0.014 * Math.sin(rise * Math.PI);
  for (const a of ARCHES) {
    const edge = (Math.hypot((z - a.z) / a.r, Math.max(0, y - a.y) / a.h) - 1) * 0.42;
    x += 0.055 * Math.exp(-((Math.max(edge, 0) / 0.075) ** 2));
  }
  return x;
}

// The nose is bowed in plan, so the corners sweep back
const bow = (k, z) => z - 0.2 * k * k * smoothstep(z, 1.25, Z_MAX);

function sidePoint(t, z, side) {
  const y = lerp(bottomY(z), topY(z) - SHOULDER, t);
  return { p: [side * skinX(y, z), y, bow(1, z)], y, z };
}

function deckPoint(u, z) {
  const k = Math.abs(u);
  const x = u * skinX(topY(z) - SHOULDER, z);
  let y = topY(z) + 0.035 * (1 - u * u) - SHOULDER * (1 - Math.sqrt(Math.max(0, 1 - k ** 7)));
  // Muscular front wings and a sunken load bed
  y += 0.035 * Math.exp(-(((k - 0.74) / 0.16) ** 2)) * smoothstep(z, 0.6, 1.1) * (1 - smoothstep(z, 1.7, 2));
  y -= 0.15 * (1 - smoothstep(k, 0.72, 0.8)) * smoothstep(-z, 0.76, 0.83) * (1 - smoothstep(-z, 1.68, 1.75));
  return { p: [x, y, bow(u, z)], y, z, x };
}

function stations() {
  const zs = new Set();
  for (let i = 0; i <= 96; i += 1) zs.add(lerp(Z_MIN, Z_MAX, i / 96));
  for (const a of ARCHES) {
    for (let i = 0; i <= 44; i += 1) zs.add(clamp(a.z - a.r * Math.cos((i / 44) * Math.PI), Z_MIN, Z_MAX));
  }
  for (let i = 0; i <= 6; i += 1) {
    zs.add(-0.76 - i * 0.0117);
    zs.add(-1.68 - i * 0.0117);
  }
  return [...zs].sort((a, b) => a - b).filter((z, i, all) => i === 0 || z - all[i - 1] > 1e-4);
}

const DECK_U = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.66, 0.72, 0.74, 0.76, 0.78, 0.8, 0.85, 0.9, 0.94, 0.97, 0.985, 0.995];

function buildShellGeometry() {
  const zs = stations();
  const NS = 18;
  const columns = [];
  for (let i = 0; i <= NS; i += 1) columns.push({ region: 0, at: (z) => sidePoint(i / NS, z, 1) });
  for (const u of [...DECK_U].reverse()) columns.push({ region: 1, at: (z) => deckPoint(u, z) });
  for (const u of DECK_U.slice(1)) columns.push({ region: 1, at: (z) => deckPoint(-u, z) });
  for (let i = NS; i >= 0; i -= 1) columns.push({ region: 2, at: (z) => sidePoint(i / NS, z, -1) });

  const nc = columns.length;
  const pts = zs.flatMap((z) => columns.map((c) => c.at(z)));
  const idx = [];
  for (let j = 0; j < zs.length - 1; j += 1) {
    for (let c = 0; c < nc - 1; c += 1) {
      const a = j * nc + c;
      const region = columns[c].region === 0 && c < NS ? 0 : columns[c + 1].region === 2 && c >= nc - 1 - NS ? 2 : 1;
      idx.push([region, a, a + 1, a + nc], [region, a + 1, a + nc + 1, a + nc]);
    }
  }

  // Smooth normals come from the welded grid, then faces are split per livery texture
  const grid = new THREE.BufferGeometry();
  grid.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((q) => q.p), 3));
  grid.setIndex(idx.flatMap((f) => f.slice(1)));
  grid.computeVertexNormals();
  const n = grid.attributes.normal;

  const pos = [];
  const nor = [];
  const uv = [];
  const geo = new THREE.BufferGeometry();
  for (const region of [0, 1, 2]) {
    const start = pos.length / 3;
    for (const [r, ...face] of idx) {
      if (r !== region) continue;
      for (const i of face) {
        const q = pts[i];
        const along = (Z_MAX - q.z) / (Z_MAX - Z_MIN);
        pos.push(...q.p);
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        if (region === 1) uv.push(q.p[0] / 1.5 + 0.5, along);
        else uv.push(region === 0 ? along : 1 - along, (q.y - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0));
      }
    }
    geo.addGroup(start, pos.length / 3 - start, region);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

  // Flat caps close the nose and tail
  const cap = (row, flip) => {
    const loop = columns.map((_, c) => pts[row * nc + c].p);
    const center = [0, 1.18, loop[Math.floor(nc / 2)][2] - (flip ? 0.03 : -0.02)];
    const verts = [];
    for (let i = 0; i < loop.length; i += 1) {
      const a = loop[i];
      const b = loop[(i + 1) % loop.length];
      verts.push(...center, ...(flip ? b : a), ...(flip ? a : b));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.computeVertexNormals();
    return g;
  };
  return { shell: geo, nose: cap(zs.length - 1, false), tail: cap(0, true) };
}

/* ---------- printed livery ---------- */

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

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// Pointed paint streak from (x, y), running len along angle
function streak(ctx, x, y, len, width, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(len * 0.22, -width * 0.55);
  ctx.lineTo(len * 0.7, -width * 0.32);
  ctx.lineTo(len, 0);
  ctx.lineTo(len * 0.62, width * 0.2);
  ctx.lineTo(len * 0.5, width * 0.5);
  ctx.lineTo(len * 0.16, width * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const W = 2048;
const H = 512;
const px = (z) => ((Z_MAX - z) / (Z_MAX - Z_MIN)) * W;
const py = (y) => (1 - (y - SIDE_Y0) / (SIDE_Y1 - SIDE_Y0)) * H;

function sideTexture(c, flip) {
  return canvasTexture(W, H, (ctx) => {
    const rand = seeded(9145);
    ctx.save();
    if (flip) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    const base = ctx.createLinearGradient(0, 0, 0, H);
    base.addColorStop(0, c.main);
    base.addColorStop(0.5, c.deep);
    base.addColorStop(1, '#050606');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);
    // Streaks sweep up and back from the front wheel
    const tones = [c.bright, c.main, c.deep, '#050606', '#050606', '#050606'];
    for (let i = 0; i < 130; i += 1) {
      const x = px(1.25) + rand() * (px(-1.6) - px(1.25)) - 160;
      streak(ctx, x, 110 + rand() * 390, 170 + rand() * 420, 10 + rand() * 38, -0.32 - rand() * 0.12, tones[Math.floor(rand() * tones.length)]);
    }
    for (const [z, y, len, w] of [[0.72, 1.0, 620, 60], [0.4, 0.93, 640, 52], [0.86, 1.17, 380, 40], [-0.5, 1.2, 520, 56]]) {
      streak(ctx, px(z), py(y), len, w, -0.34, c.bright);
    }
    // Dark field behind the name, painted shoulder and tail
    streak(ctx, px(0.62), py(1.12), 760, 150, -0.3, 'rgba(4,8,8,0.82)');
    ctx.fillStyle = c.main;
    ctx.fillRect(0, 0, W, py(1.46));
    for (let i = 0; i < 16; i += 1) streak(ctx, px(1.9) + i * 118, py(1.46) + rand() * 18, 150, 20, -0.08, i % 2 ? c.bright : '#070808');
    // Black arch surrounds with a fine highlight
    for (const a of ARCHES) {
      for (const [grow, color] of [[0.182, 'rgba(255,255,255,0.75)'], [0.172, '#08090a']]) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(px(a.z), py(a.y), ((a.r + grow) / (Z_MAX - Z_MIN)) * W, ((a.h + grow * 0.7) / (SIDE_Y1 - SIDE_Y0)) * H, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Lettering keeps the same slope on both flanks but always reads forward
    const place = (z, y, draw) => {
      ctx.save();
      ctx.translate(flip ? W - px(z) : px(z), py(y));
      ctx.rotate(flip ? 0.27 : -0.27);
      draw();
      ctx.restore();
    };
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    place(-0.03, 1.235, () => {
      ctx.transform(1, 0, flip ? 0.1 : -0.1, 1, 0, 0);
      ctx.font = '900 112px "Arial Narrow", Impact, Arial, sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 16;
      ctx.strokeStyle = '#050606';
      ctx.strokeText('XINLEHONG', 0, 0, 560);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('XINLEHONG', 0, 0, 560);
    });
    place(-0.42, 1.09, () => {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.fillStyle = '#0a0b0c';
      ctx.beginPath();
      ctx.roundRect(-190, -27, 380, 54, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'italic 900 38px Arial, sans-serif';
      ctx.fillText('9145  4WD', 0, 3, 340);
    });
  });
}

function deckTexture(c) {
  return canvasTexture(1024, 2048, (ctx) => {
    // Canvas y runs nose (bottom) to tail (top) because v grows rearward
    const dy = (z) => (1 - (Z_MAX - z) / (Z_MAX - Z_MIN)) * 2048;
    const dx = (x) => (x / 1.5 + 0.5) * 1024;
    const rand = seeded(77);
    ctx.fillStyle = c.main;
    ctx.fillRect(0, 0, 1024, 2048);
    for (const s of [1, -1]) {
      const poly = (pts, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        pts.forEach(([x, z], i) => (i ? ctx.lineTo(dx(s * x), dy(z)) : ctx.moveTo(dx(s * x), dy(z))));
        ctx.closePath();
        ctx.fill();
      };
      // Mirrored so both halves of the hood match
      poly([[0.44, 2.0], [0.62, 1.8], [0.68, 1.3], [0.6, 0.7], [0.5, 0.75], [0.52, 1.3]], c.bright);
      poly([[0, 2.02], [0.31, 2.02], [0.4, 1.5], [0.44, 0.6], [0, 0.6]], 'rgba(255,255,255,0.9)');
      poly([[0, 2.02], [0.295, 2.02], [0.385, 1.5], [0.425, 0.6], [0, 0.6]], '#0a0b0d');
      poly([[0.2, 2.02], [0.25, 2.02], [0.33, 1.5], [0.3, 0.85], [0.27, 1.45]], c.bright);
      poly([[0.1, 2.02], [0.14, 2.02], [0.2, 1.45], [0.17, 0.95], [0.15, 1.4]], '#e8ecee');
      poly([[0.03, 1.9], [0.07, 1.95], [0.11, 1.35], [0.07, 1.0]], c.main);
      for (let i = 0; i < 26; i += 1) {
        const x = 0.4 + rand() * 0.26;
        const z = 0.6 + rand() * 1.2;
        const l = 0.16 + rand() * 0.34;
        const w = 0.012 + rand() * 0.03;
        poly([[x, z], [x + w, z + l * 0.4], [x + w * 0.3, z + l], [x - w * 0.5, z + l * 0.4]], [c.deep, '#080909', c.bright][i % 3]);
      }
      // Load bed and rail caps
      poly([[0, -0.72], [0.535, -0.72], [0.55, -1.77], [0, -1.77]], '#0b0c0e');
      for (let i = 0; i < 14; i += 1) {
        const z = -0.8 - rand() * 0.9;
        poly([[0.58, z], [0.62, z - 0.05], [0.61, z - 0.24], [0.57, z - 0.14]], i % 2 ? c.bright : c.deep);
      }
    }
  });
}

function roofTexture(c) {
  return canvasTexture(1024, 768, (ctx) => {
    ctx.fillStyle = c.bright;
    ctx.fillRect(0, 0, 1024, 768);
    const rand = seeded(31);
    for (let i = 0; i < 22; i += 1) {
      const right = i % 2;
      streak(ctx, right ? 830 + rand() * 60 : 20 + rand() * 60, 40 + rand() * 680, 90 + rand() * 60, 14, 0.5, i % 3 ? c.main : c.deep);
    }
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#0b0c0e';
    ctx.beginPath();
    ctx.moveTo(170, 60);
    ctx.lineTo(854, 60);
    ctx.lineTo(800, 710);
    ctx.lineTo(224, 710);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.main;
    ctx.fillRect(300, 210, 424, 300);
    ctx.fillStyle = '#111417';
    ctx.fillRect(316, 226, 392, 268);
    ctx.strokeStyle = 'rgba(235,240,242,0.85)';
    ctx.lineWidth = 7;
    for (let i = 0; i < 6; i += 1) ctx.strokeRect(340 + i * 58, 252, 40, 216);
    ctx.fillStyle = c.bright;
    ctx.fillRect(330, 340, 364, 34);
  });
}

function windowTexture() {
  return canvasTexture(1024, 384, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 1024, 384);
    g.addColorStop(0, '#2b2f33');
    g.addColorStop(0.45, '#8d9499');
    g.addColorStop(1, '#3a3f44');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1024, 384);
    // Printed roll cage and seat silhouettes
    ctx.lineCap = 'round';
    for (const [color, w] of [['#15181b', 20], ['#aeb4b8', 5]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      for (const l of [[430, 60, 350, 384], [430, 60, 740, 60], [390, 215, 790, 215], [740, 60, 830, 384], [585, 60, 585, 384]]) {
        ctx.beginPath();
        ctx.moveTo(l[0], l[1]);
        ctx.lineTo(l[2], l[3]);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#101214';
    for (const x of [455, 640]) {
      ctx.beginPath();
      ctx.roundRect(x, 130, 92, 270, 26);
      ctx.fill();
    }
    ctx.fillStyle = '#dfe4e6';
    for (let i = 0; i < 6; i += 1) ctx.fillRect(400 + i * 60, 24, 34, 16);
  });
}

/* ---------- body assembly ---------- */

const CAB = { y0: 1.42, y1: 1.89, w0: 0.565, w1: 0.44, f0: 0.8, f1: 0.2, r0: -0.74, r1: -0.42 };
const cabT = (y) => (y - CAB.y0) / (CAB.y1 - CAB.y0);
const cabWidth = (y) => lerp(CAB.w0, CAB.w1, cabT(y));

function buildCab(body, m) {
  // Tapered cabin with softly rounded corners
  const rows = 10;
  const pos = [];
  const idx = [];
  let count = 0;
  for (let j = 0; j <= rows; j += 1) {
    const t = j / rows;
    const w = lerp(CAB.w0, CAB.w1, t);
    const f = lerp(CAB.f0, CAB.f1, t);
    const r = lerp(CAB.r0, CAB.r1, t);
    const ring = roundPoly([[-w, r], [w, r], [w, f], [-w, f]], 0.06);
    count = ring.length;
    for (const p of ring) pos.push(p.x, lerp(CAB.y0, CAB.y1, t), p.y);
    if (j < rows) {
      for (let i = 0; i < count; i += 1) {
        const a = j * count + i;
        const b = j * count + ((i + 1) % count);
        idx.push(a, a + count, b, b, a + count, b + count);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  add(body, geo, m.blackDouble);

  // Crowned roof skin
  const roof = new THREE.PlaneGeometry(2, 2, 32, 24);
  const rp = roof.attributes.position;
  for (let i = 0; i < rp.count; i += 1) {
    const u = Math.sin((rp.getX(i) * Math.PI) / 2);
    const v = Math.sin((rp.getY(i) * Math.PI) / 2);
    const y = CAB.y1 - 0.004 + 0.06 * Math.sqrt(Math.max(0, (1 - u ** 6) * (1 - v ** 6))) - 0.012 * v * v;
    const round = 1 - 0.035 * u * u * v * v;
    rp.setXYZ(i, u * CAB.w1 * 1.012 * round, y, lerp(CAB.r1, CAB.f1, (1 - v * round) / 2));
  }
  roof.computeVertexNormals();
  add(body, roof, m.roof);

  // Smoked windshield and rear screen
  const screen = (z0, z1, dir, material) => {
    const g = new THREE.Group();
    const rise = CAB.y1 - CAB.y0;
    const h = Math.hypot(rise, z1 - z0);
    g.position.set(0, CAB.y0, z0);
    g.rotation.order = 'YXZ';
    if (dir < 0) g.rotation.y = Math.PI;
    g.rotation.x = -Math.atan2((z0 - z1) * dir, rise);
    const outline = roundPoly([
      [-CAB.w0 + 0.1, 0.09], [CAB.w0 - 0.1, 0.09], [CAB.w1 - 0.045, h - 0.035], [-CAB.w1 + 0.045, h - 0.035],
    ], 0.04);
    add(g, plateGeometry(outline, 0.012, { bevel: 0.003 }), material, 0, 0, 0.008);
    add(g, plateGeometry(ribbon([...outline, outline[0], outline[1]], -0.009, 0), 0.006, { bevel: 0 }), m.white, 0, 0, 0.0065);
    body.add(g);
  };
  screen(CAB.f0, CAB.f1, 1, m.smoke);
  screen(CAB.r0, CAB.r1, -1, m.smoke);

  // Side windows carry a printed cage graphic
  const outline = roundPoly([[0.5, 1.525], [0.4, 1.5], [-0.46, 1.5], [-0.36, 1.835], [0.165, 1.835]], 0.03);
  for (const s of [1, -1]) {
    const pane = new THREE.ShapeGeometry(new THREE.Shape(outline));
    const p = pane.attributes.position;
    for (let i = 0; i < p.count; i += 1) {
      const z = p.getX(i);
      const y = p.getY(i);
      pane.attributes.uv.setXY(i, (0.5 - z) / 0.96, (y - 1.5) / 0.335);
      p.setXYZ(i, s * (cabWidth(y) + 0.004), y, z);
    }
    pane.computeVertexNormals();
    add(body, pane, m.window);
  }
  mirrored(body, (g) => {
    const trim = (d0, d1, material, lift) =>
      add(g, sideGeometry(ribbon([...outline, outline[0], outline[1]], d0, d1), -0.004, lift, cabWidth, { bevel: 0 }), material);
    trim(-0.03, 0.004, m.black, 0.009);
    trim(-0.038, -0.03, m.white, 0.007);
  });
}

function buildNose(body, m) {
  // Bright grille with rows of round perforations
  const grille = new THREE.Group();
  grille.position.set(0, 1.215, 2.035);
  grille.rotation.x = -0.1;
  add(grille, plateGeometry(roundPoly([[-0.225, -0.1], [0.225, -0.1], [0.285, 0.1], [-0.285, 0.1]], 0.022), 0.05, { bevel: 0.01 }), m.chrome);
  const holes = [];
  for (let r = 0; r < 6; r += 1) {
    const y = -0.075 + r * 0.03;
    const half = 0.205 + r * 0.011;
    for (let x = -half + (r % 2) * 0.016; x <= half; x += 0.032) holes.push([x, y]);
  }
  const dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.0105, 0.0105, 0.004, 14).rotateX(Math.PI / 2), m.void, holes.length);
  holes.forEach(([x, y], i) => dots.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, 0.0005)));
  grille.add(dots);
  body.add(grille);

  mirrored(body, (g) => {
    // Headlight: dark pod, twin projectors and a yellow running strip
    const eye = new THREE.Group();
    eye.position.set(0.44, 1.215, 1.945);
    eye.rotation.set(-0.1, 0.5, 0, 'YXZ');
    add(eye, plateGeometry(roundPoly([[-0.155, -0.075], [0.1, -0.085], [0.2, 0.07], [0.17, 0.105], [-0.125, 0.075]], 0.015), 0.06, { bevel: 0.008 }), m.black);
    add(eye, plateGeometry(roundPoly([[-0.13, -0.055], [0.085, -0.064], [0.165, 0.06], [-0.108, 0.052]], 0.014), 0.012, { bevel: 0.003 }), m.lens, 0, 0, 0.008);
    for (const x of [-0.055, 0.04]) {
      cyl(eye, m.void, 0.038, 0.038, 0.008, 'z', x, -0.004, 0.01, 28);
      cyl(eye, m.lamp, 0.024, 0.024, 0.01, 'z', x, -0.004, 0.013, 24);
    }
    add(eye, plateGeometry(roundPoly([[0.092, -0.07], [0.108, -0.066], [0.19, 0.075], [0.165, 0.09], [0.02, 0.082], [0.022, 0.066], [0.15, 0.068]], 0.004), 0.012, { bevel: 0.002 }), m.yellow, 0, 0, 0.014);
    g.add(eye);

    // Wing of the bright lower bumper with a dark pocket
    const wing = new THREE.Group();
    wing.position.set(0.43, 1.035, 1.955);
    wing.rotation.y = 0.5;
    add(wing, plateGeometry(roundPoly([[-0.2, -0.055], [0.17, -0.06], [0.215, 0.075], [-0.2, 0.06]], 0.018), 0.07, { bevel: 0.012 }), m.chrome);
    add(wing, plateGeometry(roundPoly([[-0.055, -0.03], [0.13, -0.034], [0.15, 0.03], [-0.055, 0.028]], 0.012), 0.012, { bevel: 0.003 }), m.void, 0, 0, 0.006);
    add(wing, plateGeometry(ribbon(roundPoly([[-0.04, -0.018], [0.115, -0.02], [0.13, 0.018], [-0.04, 0.018]], 0.008).concat(new THREE.Vector2(-0.04, -0.01)), -0.003, 0.003), 0.004, { bevel: 0 }), m.chrome, 0, 0, 0.009);
    g.add(wing);
  });
  add(body, plateGeometry(roundPoly([[-0.27, -0.05], [0.27, -0.05], [0.25, 0.055], [-0.25, 0.055]], 0.016), 0.07, { bevel: 0.012 }), m.chrome, 0, 1.035, 2.045);
  rbox(body, m.void, 0.3, 0.028, 0.012, 0, 1.03, 2.045, 0.006);
}

function buildTail(body, m) {
  const gate = add(body, plateGeometry(roundPoly([[-0.5, 1.2], [0.5, 1.2], [0.54, 1.47], [-0.54, 1.47]], 0.03), 0.03), m.black, 0, 0, Z_MIN - 0.045);
  gate.rotation.y = Math.PI;
  mirrored(body, (g) => {
    rbox(g, m.tail, 0.07, 0.15, 0.03, 0.57, 1.36, Z_MIN - 0.02, 0.012);
    // Twin bed rails run from the cab to the tailgate
    for (const [x, y] of [[0.5, 1.585], [0.43, 1.6]]) {
      tube(g, m.black, [[x - 0.03, 1.56, -0.66], [x, y, -0.86], [x, y, -1.62], [x, 1.52, -1.77]], 0.013, 0.3);
    }
    for (const z of [-1.0, -1.3, -1.55]) bar(g, m.black, [0.5, 1.585, z], [0.5, 1.5, z], 0.011);
  });
  for (let i = -3; i <= 3; i += 1) rbox(body, m.trim, 0.045, 0.012, 0.8, i * 0.12, 1.406, -1.25, 0.005);
}

function buildBody(m) {
  const body = new THREE.Group();
  const { shell, nose, tail } = buildShellGeometry();
  const skin = new THREE.Mesh(shell, [m.sideLeft, m.deck, m.sideRight]);
  skin.castShadow = true;
  skin.receiveShadow = true;
  body.add(skin);
  body.add(new THREE.Mesh(shell, m.inside));
  add(body, nose, m.black);
  add(body, tail, m.black);

  // Raised black lip around each arch opening
  mirrored(body, (g) => {
    for (const a of ARCHES) {
      const pts = [];
      for (let i = 1; i < 24; i += 1) {
        const z = a.z - a.r * Math.cos((i / 24) * Math.PI);
        if (a.y + a.h * Math.sqrt(1 - ((z - a.z) / a.r) ** 2) < sill(z)) continue;
        const { p } = sidePoint(0, z, 1);
        pts.push([p[0], p[1], p[2]]);
      }
      tube(g, m.trim, pts, 0.017);
    }
  });

  buildCab(body, m);
  buildNose(body, m);
  buildTail(body, m);

  // Body posts with knurled caps and spring clips
  for (const [x, z] of [[0.27, 1.02], [-0.27, 1.02], [0.33, -1.42], [-0.33, -1.42]]) {
    const y = deckPoint(x / 0.7, z).y;
    cyl(body, m.trim, 0.024, 0.028, 0.15, 'y', x, y + 0.06, z, 20);
    cyl(body, m.trim, 0.046, 0.052, 0.022, 'y', x, y + 0.012, z, 28);
    cyl(body, m.trim, 0.033, 0.037, 0.05, 'y', x, y + 0.13, z, 14);
    add(body, new THREE.SphereGeometry(0.033, 20, 12), m.trim, x, y + 0.155, z);
    const clip = add(body, new THREE.TorusGeometry(0.03, 0.005, 8, 24), m.nickel, x + 0.045, y + 0.09, z);
    clip.rotation.x = Math.PI / 2;
  }
  return body;
}

/* ---------- wheels and chassis ---------- */

const crown = (x) => 0.592 - 0.115 * (Math.abs(x) / 0.25) ** 2.7;

function createWheelParts() {
  const lugs = [];
  for (const s of [1, -1]) {
    const phase = s > 0 ? 0 : 0.5;
    // Flame-shaped main lug, forked side lug, small filler
    lugs.push([lugGeometry([[0.012, -0.03], [0.06, 0.012], [0.12, 0.02], [0.17, -0.012], [0.24, -0.02], [0.246, 0.05], [0.18, 0.07], [0.12, 0.09], [0.05, 0.075], [0.012, 0.035]], 0.03, s, crown), phase]);
    lugs.push([lugGeometry([[0.045, 0.115], [0.11, 0.135], [0.17, 0.1], [0.242, 0.095], [0.242, 0.155], [0.18, 0.165], [0.11, 0.185], [0.055, 0.165]], 0.026, s, crown), phase]);
    lugs.push([lugGeometry([[0.008, 0.078], [0.036, 0.105], [0.034, 0.165], [0.008, 0.15]], 0.022, s, crown), phase]);
  }
  return { lugs };
}

function buildWheel(m, parts) {
  const wheel = new THREE.Group();
  const half = [[0.318, 0.19], [0.336, 0.222], [0.375, 0.245], [0.43, 0.253], [0.477, 0.247], [0.525, 0.213], [0.56, 0.158], [0.583, 0.09]];
  lathe(wheel, m.tire, [...half.map(([r, x]) => [r, -x]), [0.592, 0], ...[...half].reverse()], 80);
  for (const [geo, phase] of parts.lugs) aroundAxle(wheel, geo, m.tire, 18, phase);
  for (const s of [1, -1]) {
    const knob = new THREE.BoxGeometry(0.026, 0.06, 0.055);
    knob.translate(s * 0.248, 0.458, 0.02);
    aroundAxle(wheel, knob, m.tire, 18, s > 0 ? 0 : 0.5);
    for (const r of [0.35, 0.405]) {
      const ring = new THREE.TorusGeometry(r, 0.005, 6, 72);
      ring.rotateY(Math.PI / 2);
      add(wheel, ring, m.tire, s * (r < 0.4 ? 0.232 : 0.25), 0, 0);
    }
  }

  // Champagne beadlock ring over a black barrel
  lathe(wheel, m.barrel, [[0.325, -0.21], [0.31, -0.19], [0.28, -0.12], [0.262, 0.02], [0.268, 0.14], [0.275, 0.19]]);
  lathe(wheel, m.nickel, [[0.33, 0.19], [0.328, 0.236], [0.32, 0.243], [0.268, 0.24], [0.258, 0.23], [0.256, 0.165]]);
  const bolt = new THREE.CylinderGeometry(0.011, 0.011, 0.014, 12);
  bolt.rotateZ(Math.PI / 2);
  bolt.translate(0.244, 0.294, 0);
  aroundAxle(wheel, bolt, m.void, 12);

  // Five pairs of twisted blades dishing in to the hub
  const blade = (dir) => {
    const geo = plateGeometry(roundPoly([[dir * 0.004, 0.05], [dir * 0.036, 0.05], [dir * 0.05, 0.15], [dir * 0.09, 0.262], [dir * 0.03, 0.272], [dir * 0.014, 0.16]], 0.007), 0.04, { bevel: 0.006 });
    geo.rotateY(Math.PI / 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i += 1) p.setX(i, p.getX(i) + 0.09 + Math.max(0, p.getY(i) - 0.05) * 0.46);
    geo.computeVertexNormals();
    return geo;
  };
  aroundAxle(wheel, blade(1), m.nickel, 5);
  aroundAxle(wheel, blade(-1), m.nickel, 5);
  cyl(wheel, m.barrel, 0.255, 0.255, 0.02, 'x', -0.03, 0, 0, 48);
  cyl(wheel, m.nickel, 0.058, 0.074, 0.06, 'x', 0.085, 0, 0, 36);
  cyl(wheel, m.void, 0.043, 0.043, 0.02, 'x', 0.112, 0, 0, 28);
  cyl(wheel, m.nickel, 0.026, 0.028, 0.03, 'x', 0.122, 0, 0, 6);
  return wheel;
}

function buildShock(parent, m, top, bottom, front) {
  const a = new THREE.Vector3(...top);
  const b = new THREE.Vector3(...bottom);
  const len = a.distanceTo(b);
  const g = new THREE.Group();
  g.position.addVectors(a, b).multiplyScalar(0.5);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a.clone().sub(b).normalize());
  cyl(g, m.trim, 0.042, 0.042, len * 0.5, 'y', 0, len * 0.2, 0, 24);
  cyl(g, m.steel, 0.014, 0.014, len * 0.95, 'y', 0, 0, 0, 14);
  cyl(g, m.anodized, 0.058, 0.058, 0.07, 'y', 0, len * 0.4, 0, 28);
  cyl(g, m.steel, 0.034, 0.04, 0.07, 'y', 0, len * 0.47, 0, 24);
  cyl(g, m.trim, 0.08, 0.07, 0.025, 'y', 0, -len * 0.41, 0, 28);
  for (const y of [0.5, -0.5]) cyl(g, m.steel, 0.02, 0.02, 0.09, 'z', 0, y * len, 0, 14);
  add(g, new THREE.TubeGeometry(new Helix(0.071, len * 0.74, front ? 8 : 7), 190, 0.0125, 10), m.anodized, 0, -len * 0.025, 0);
  parent.add(g);
}

function buildChassis(m) {
  const root = new THREE.Group();
  const shocksGroup = new THREE.Group();
  const steeringBarGroup = new THREE.Group();
  const wheelSpinners = [];
  const frontSteeringKnuckles = [];

  // Tub with stepped sides, battery door and gear housings
  mappedBox(root, m.trim, (x, y, z) => [x * (y > 0 ? 0.4 : 0.3), y > 0 ? 0.76 : 0.47, z * 1.02]);
  rbox(root, m.trim, 0.62, 0.14, 1.5, 0, 0.82, 0, 0.03);
  mirrored(root, (g) => {
    rbox(g, m.trim, 0.12, 0.13, 1.3, 0.42, 0.75, 0, 0.03);
    for (let i = -4; i <= 4; i += 1) rbox(g, m.trim, 0.03, 0.17, 0.04, 0.475, 0.74, i * 0.14, 0.008);
    bar(g, m.trim, [0.34, 0.5, 0.95], [0.34, 0.5, -0.95], 0.025);
  });
  for (const s of [1, -1]) {
    const z = s * AXLE_Z;
    rbox(root, m.trim, 0.42, 0.34, 0.5, 0, 0.66, z, 0.05);
    for (const x of [-0.14, -0.05, 0.05, 0.14]) rbox(root, m.trim, 0.02, 0.36, 0.52, x, 0.66, z, 0.008);
    cyl(root, m.trim, 0.13, 0.13, 0.46, 'x', 0, 0.62, z, 32);
    // Shock tower
    const tower = add(root, plateGeometry(roundPoly([[-0.2, 0.7], [0.2, 0.7], [0.5, 1.12], [0.44, 1.2], [-0.44, 1.2], [-0.5, 1.12]], 0.03), 0.035, {
      holes: [circlePoints(0, 1.0, 0.08, 28), circlePoints(0.23, 1.07, 0.045, 24), circlePoints(-0.23, 1.07, 0.045, 24)],
    }), m.trim, 0, 0, z + s * 0.03);
    tower.receiveShadow = true;

    for (const side of [1, -1]) {
      // Lower and upper wishbones, dogbone axle and hub carrier
      for (const dz of [-0.17, 0.17]) {
        bar(root, m.trim, [side * 0.22, 0.5, z + dz], [side * 0.94, 0.52, z + dz * 0.35], 0.027);
        bar(root, m.trim, [side * 0.24, 0.76, z + dz * 0.8], [side * 0.92, 0.74, z + dz * 0.3], 0.017);
      }
      rbox(root, m.trim, 0.3, 0.025, 0.16, side * 0.66, 0.512, z, 0.01);
      bar(root, m.steel, [side * 0.22, 0.63, z], [side * 1.0, TIRE_R, z], 0.021);
      for (const x of [0.25, 0.92]) cyl(root, m.trim, 0.045, 0.045, 0.08, 'x', side * x, 0.625, z, 20);
      buildShock(shocksGroup, m, [side * 0.46, 1.17, z + s * 0.1], [side * 0.78, 0.55, z + s * 0.1], s > 0);

      const knuckle = new THREE.Group();
      knuckle.position.set(side * TRACK_X, TIRE_R, z);
      rbox(knuckle, m.trim, 0.09, 0.26, 0.15, -side * 0.28, 0, 0, 0.03);
      cyl(knuckle, m.trim, 0.06, 0.06, 0.24, 'x', -side * 0.16, 0, 0, 24);
      const wheel = buildWheel(m, m.wheelParts);
      if (side < 0) wheel.rotation.y = Math.PI;
      const spinner = new THREE.Group();
      spinner.add(wheel);
      knuckle.add(spinner);
      wheelSpinners.push(spinner);
      if (s > 0) frontSteeringKnuckles.push(knuckle);
      root.add(knuckle);
    }
  }
  bar(root, m.steel, [0, 0.62, 1.1], [0, 0.62, -1.1], 0.024);

  // Steering rods with silver ball joints
  for (const s of [1, -1]) {
    bar(steeringBarGroup, m.trim, [s * 0.18, 0.6, AXLE_Z + 0.27], [s * 0.88, 0.6, AXLE_Z + 0.17], 0.02);
    for (const p of [[s * 0.18, 0.6, AXLE_Z + 0.27], [s * 0.88, 0.6, AXLE_Z + 0.17]]) {
      cyl(steeringBarGroup, m.steel, 0.022, 0.022, 0.075, 'y', ...p, 14);
      add(steeringBarGroup, new THREE.SphereGeometry(0.036, 18, 12), m.trim, ...p);
    }
  }
  root.add(shocksGroup, steeringBarGroup);

  // Rear bumper and wheelie skid
  rbox(root, m.trim, 0.74, 0.12, 0.1, 0, 0.74, -1.82, 0.03);
  mirrored(root, (g) => {
    bar(g, m.trim, [0.2, 0.74, -1.8], [0.16, 0.68, -1.5], 0.03);
    bar(g, m.trim, [0.28, 0.7, -1.82], [0.2, 0.5, -1.45], 0.022);
  });
  return { root, shocksGroup, steeringBarGroup, wheelSpinners, frontSteeringKnuckles };
}

// Low front bumper with the framed twin-LED bar and its beams
function buildLightBar(root, m) {
  mirrored(root, (g) => {
    mappedBox(g, m.trim, (x, y, z) => [x > 0 ? 0.6 : 0, y > 0 ? 0.8 : (x > 0 ? 0.68 : 0.6), z > 0 ? (x > 0 ? 1.92 : 2.1) : 1.78]);
    mappedBox(g, m.trim, (x, y, z) => [x > 0 ? (y > 0 ? 0.42 : 0.24) : 0, y > 0 ? 0.66 : 0.47, (y > 0 ? 2.05 : 1.72) - (z > 0 ? 0 : 0.12)]);
    for (const x of [0.07, 0.15, 0.23]) {
      const slit = rbox(g, m.void, 0.024, 0.15, 0.014, x, 0.57, 1.895, 0.005);
      slit.rotation.set(1.05, 0, -0.15);
    }
    bar(g, m.trim, [0.32, 0.72, 1.86], [0.2, 0.68, 1.45], 0.03);
    cyl(g, m.steel, 0.034, 0.034, 0.05, 'z', 0.21, 0.51, 1.8, 24);
    cyl(g, m.void, 0.014, 0.014, 0.054, 'z', 0.21, 0.51, 1.802, 6);
  });

  const unit = new THREE.Group();
  unit.position.set(0, 0.84, 2.13);
  unit.rotation.x = -0.12;
  const frame = [[-0.37, -0.13], [0.37, -0.13], [0.4, -0.02], [0.32, 0.12], [-0.32, 0.12], [-0.4, -0.02]];
  add(unit, plateGeometry(roundPoly(frame, 0.02), 0.1, { bevel: 0.012 }), m.trim);
  add(unit, plateGeometry(roundPoly(frame.map(([x, y]) => [x * 0.91, y * 0.82]), 0.014), 0.012, { bevel: 0.003 }), m.steelBlue, 0, 0, 0.006);
  const beams = [];
  for (const x of [-0.17, 0.17]) {
    cyl(unit, m.void, 0.062, 0.062, 0.03, 'z', x, 0.028, 0.008, 32);
    add(unit, new THREE.TorusGeometry(0.056, 0.008, 10, 32), m.steel, x, 0.028, 0.024);
    const led = add(unit, new THREE.SphereGeometry(0.046, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), m.led, x, 0.028, 0.018);
    led.rotation.x = Math.PI / 2;
    led.scale.y = 0.5;
    const cone = new THREE.CylinderGeometry(0.17, 0.045, 0.95, 40, 1, true);
    cone.rotateX(Math.PI / 2);
    cone.translate(0, 0, 0.475);
    const beam = add(unit, cone, m.beam, x, 0.028, 0.035);
    beam.rotation.x = 0.16;
    beams.push(beam);
  }
  for (const [x, y] of [[-0.31, -0.075], [0.31, -0.075]]) cyl(unit, m.void, 0.016, 0.016, 0.012, 'z', x, y, 0.008, 16);
  root.add(unit);
  const light = new THREE.PointLight(0xbfe0ff, 3, 4, 1.6);
  light.position.set(0, 0.85, 2.7);
  root.add(light);
  return { light, beams };
}

/* ---------- transmitter, battery and charger ---------- */

function buildAccessories(m) {
  const set = new THREE.Group();
  const remote = new THREE.Group();
  mappedBox(remote, m.trim, (x, y, z) => [x * (y > 0 ? 0.2 : 0.26), y > 0 ? 0.13 : 0.01, z * (y > 0 ? 0.26 : 0.36)]);
  rbox(remote, m.black, 0.3, 0.03, 0.42, 0, 0.145, 0, 0.012);
  const grip = sideGeometry(roundPoly([
    [-0.13, 0.12], [0.12, 0.12], [0.07, 0.3], [0.05, 0.55], [0.09, 0.72], [0.14, 0.86], [-0.16, 0.86], [-0.15, 0.6], [-0.17, 0.35],
  ], 0.06), -0.095, 0.095, () => 0, { bevel: 0.035 });
  add(remote, grip, m.trim);
  const head = sideGeometry(roundPoly([[-0.52, 0.86], [-0.46, 0.8], [0.26, 0.82], [0.32, 0.96], [0.22, 1.08], [-0.2, 1.08], [-0.5, 0.95]], 0.05), -0.15, 0.15, () => 0, { bevel: 0.045 });
  add(remote, head, m.trim);
  const fin = sideGeometry(roundPoly([[0.12, 1.06], [0.24, 1.06], [0.36, 1.26], [0.22, 1.24]], 0.015), -0.05, 0.05, () => 0, { bevel: 0.01 });
  add(remote, fin, m.trim);
  const lamp = add(remote, new THREE.SphereGeometry(0.1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), m.tail, 0, 1.075, -0.02);
  lamp.scale.set(0.7, 0.35, 1);
  cyl(remote, m.tail, 0.034, 0.034, 0.025, 'y', 0, 1.0, -0.36, 24);
  for (const x of [-0.05, 0.05]) cyl(remote, m.void, 0.02, 0.02, 0.06, 'y', x, 1.075, -0.17, 18);
  const trigger = add(remote, new THREE.TorusGeometry(0.075, 0.015, 10, 28, Math.PI * 1.25), m.steel, 0, 0.74, 0.21);
  trigger.rotation.set(0, Math.PI / 2, 0);
  trigger.rotateZ(-2.2);
  // Foam steering wheel with bright spokes
  const wheel = new THREE.Group();
  wheel.position.set(0.24, 0.94, 0.16);
  lathe(wheel, m.tire, [[0.13, -0.08], [0.175, -0.085], [0.19, -0.06], [0.19, 0.06], [0.175, 0.085], [0.13, 0.08]], 48);
  lathe(wheel, m.steel, [[0.136, 0.07], [0.134, 0.092], [0.118, 0.092], [0.114, 0.06]], 48);
  cyl(wheel, m.void, 0.13, 0.13, 0.12, 'x', 0, 0, 0, 40);
  const spoke = new THREE.BoxGeometry(0.012, 0.11, 0.014);
  spoke.translate(0.074, 0.065, 0.012);
  aroundAxle(wheel, spoke, m.steel, 10);
  cyl(wheel, m.steel, 0.026, 0.026, 0.03, 'x', 0.076, 0, 0, 20);
  remote.add(wheel);
  remote.position.set(2.25, 0, -1.35);
  remote.rotation.y = 0.9;
  set.add(remote);

  // Battery in its dotted sleeve
  const dots = canvasTexture(512, 320, (ctx) => {
    ctx.fillStyle = '#0c0d0f';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#e8eaec';
    for (let r = 0; r < 13; r += 1) {
      for (let i = 0; i < 21; i += 1) {
        ctx.beginPath();
        ctx.arc(12 + i * 25 + (r % 2) * 12, 12 + r * 25, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
  const battery = new THREE.Group();
  rbox(battery, m.void, 0.52, 0.15, 0.32, 0, 0.078, 0, 0.04);
  const label = add(battery, new THREE.PlaneGeometry(0.47, 0.27), new THREE.MeshStandardMaterial({ map: dots, roughness: 0.7 }), 0, 0.1545, 0);
  label.rotation.x = -Math.PI / 2;
  tube(battery, m.tail, [[0.25, 0.09, 0.02], [0.36, 0.08, 0], [0.46, 0.03, -0.1], [0.58, 0.03, -0.16]], 0.011);
  tube(battery, m.trim, [[0.25, 0.09, -0.03], [0.35, 0.06, -0.06], [0.45, 0.03, -0.14], [0.57, 0.03, -0.19]], 0.011);
  rbox(battery, m.trim, 0.1, 0.045, 0.075, 0.62, 0.03, -0.185, 0.01).rotation.y = 0.35;
  battery.position.set(2.35, 0, -0.45);
  battery.rotation.y = 0.75;
  set.add(battery);

  // USB charging lead
  const lead = new THREE.Group();
  rbox(lead, m.trim, 0.2, 0.055, 0.1, 0, 0.03, 0, 0.018);
  rbox(lead, m.steel, 0.1, 0.028, 0.075, -0.145, 0.03, 0, 0.004);
  rbox(lead, m.white, 0.12, 0.002, 0.07, 0, 0.058, 0, 0.001);
  const coil = [[0.1, 0.02, 0]];
  for (let i = 0; i <= 30; i += 1) {
    const a = (i / 30) * Math.PI * 6 + 1.2;
    coil.push([0.12 + Math.cos(a) * 0.17, 0.016 + i * 0.0012, 0.22 + Math.sin(a) * 0.085]);
  }
  coil.push([-0.12, 0.02, 0.2]);
  tube(lead, m.trim, coil, 0.01);
  rbox(lead, m.trim, 0.09, 0.04, 0.05, -0.16, 0.022, 0.2, 0.01);
  lead.position.set(2.3, 0, 0.3);
  lead.rotation.y = 0.75;
  set.add(lead);
  return set;
}

/* ---------- public builder ---------- */

function createPalette() {
  const std = (color, roughness, metalness, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  // Glossy printed polycarbonate
  const print = () => new THREE.MeshPhysicalMaterial({
    // Filmic tone mapping greys out the ink, so the print skips it and uses plain color instead
    toneMapped: false, color: 0xe6e6e6, specularIntensity: 0.3, roughness: 0.5, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.15, envMapIntensity: 0.4,
  });
  const black = std(0x08090a, 0.2, 0.2);
  return {
    sideLeft: print(),
    sideRight: print(),
    deck: print(),
    roof: print(),
    inside: std(0x0a0b0c, 0.9, 0, { side: THREE.BackSide }),
    black,
    blackDouble: Object.assign(black.clone(), { side: THREE.DoubleSide }),
    trim: std(0x0e0f12, 0.52, 0.1),
    void: std(0x030304, 0.8, 0),
    white: std(0xe9ecee, 0.4, 0),
    chrome: std(0xaeb4ba, 0.24, 0.85),
    steel: std(0xb9bec4, 0.28, 0.9),
    steelBlue: std(0x6e7c93, 0.35, 0.7),
    nickel: std(0x7f7463, 0.26, 0.75),
    barrel: std(0x08090a, 0.28, 0.5, { side: THREE.DoubleSide }),
    tire: std(0x0c0c0e, 0.82, 0),
    anodized: std(0xc3070c, 0.3, 0.35),
    smoke: std(0x23272b, 0.16, 0.3),
    window: std(0xffffff, 0.25, 0.1, { map: windowTexture(), side: THREE.DoubleSide }),
    lens: std(0xb8bec4, 0.15, 0.7),
    yellow: std(0xffc400, 0.35, 0, { emissive: 0xffb000, emissiveIntensity: 0.35 }),
    tail: std(0xc40a0f, 0.35, 0, { emissive: 0x8a0004, emissiveIntensity: 0.4 }),
    lamp: std(0xf4f8ff, 0.2, 0, { emissive: 0xffffff, emissiveIntensity: 0.6 }),
    led: std(0xcfe6ff, 0.15, 0, { emissive: 0x5aa8ff, emissiveIntensity: 3 }),
    beam: new THREE.MeshBasicMaterial({
      map: canvasTexture(8, 128, (ctx) => {
        // Bright at the lamp, fading along the cone
        const g = ctx.createLinearGradient(0, 128, 0, 0);
        g.addColorStop(0, '#cfe4ff');
        g.addColorStop(0.35, '#4a5f7c');
        g.addColorStop(1, '#000000');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 8, 128);
      }),
      transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }),
    wheelParts: createWheelParts(),
  };
}

export function buildMonsterTruck() {
  const m = createPalette();
  const chassis = buildChassis(m);
  const bodyGroup = buildBody(m);
  const { light, beams } = buildLightBar(chassis.root, m);
  const accessories = buildAccessories(m);
  accessories.visible = false;

  const root = new THREE.Group();
  root.add(chassis.root, bodyGroup, accessories);

  const cache = {};
  function setLivery(name) {
    const c = LIVERIES[name];
    if (!c) return;
    cache[name] ||= {
      sideLeft: sideTexture(c, false), sideRight: sideTexture(c, true), deck: deckTexture(c), roof: roofTexture(c),
    };
    for (const [part, texture] of Object.entries(cache[name])) {
      m[part].map = texture;
      m[part].needsUpdate = true;
    }
  }
  setLivery('green');

  return {
    root,
    bodyGroup,
    accessories,
    setLivery,
    shocksGroup: chassis.shocksGroup,
    steeringBarGroup: chassis.steeringBarGroup,
    wheelSpinners: chassis.wheelSpinners,
    frontSteeringKnuckles: chassis.frontSteeringKnuckles,
    updateLights(dt, on) {
      const k = Math.min(1, dt * 10);
      light.intensity = lerp(light.intensity, on ? 3 : 0, k);
      m.led.emissiveIntensity = lerp(m.led.emissiveIntensity, on ? 3 : 0.05, k);
      m.lamp.emissiveIntensity = lerp(m.lamp.emissiveIntensity, on ? 0.6 : 0.02, k);
      m.beam.opacity = lerp(m.beam.opacity, on ? 0.4 : 0, k);
      for (const b of beams) b.visible = m.beam.opacity > 0.01;
    },
  };
}
