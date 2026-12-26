// Ground of a circuit: one painted map for the layout, plus tiled close-up textures mixed in by the shader
import * as THREE from 'three';
import { seeded } from './tracks.js';

const N = 512;
const TILE = 11; // world units covered by one close-up tile
const PATCH = {
  mud: { color: '#3d2716', edge: '#2a1a0e', gloss: 70 },
  water: { color: '#2b5c62', edge: '#4d3a26', gloss: 26 },
  sand: { color: '#d8ae6a', edge: '#c99c5c', gloss: 240 },
  ice: { color: '#b4dcee', edge: '#eef8fd', gloss: 34 },
  rocks: { color: '#6d6259', edge: '#4d443d', gloss: 230 },
};
const PAVING = {
  tarmac: { color: '#63595a', dark: '#40393b', light: '#837779' },
  concrete: { color: '#8d867b', dark: '#5f584f', light: '#aaa397' },
  planks: { color: '#7d6242', dark: '#3d2d1c', light: '#9c7d57' },
};

/* ---------- close-up textures ---------- */

// Smooth noise that repeats at the tile edge
function cloud(rand, from, octaves) {
  const out = new Float32Array(N * N);
  let gain = 0.5;
  for (let o = 0, p = from; o < octaves; o += 1, p *= 2, gain *= 0.55) {
    const grid = Float32Array.from({ length: p * p }, () => rand());
    const cell = N / p;
    for (let y = 0; y < N; y += 1) {
      const gy = Math.floor(y / cell);
      let ty = y / cell - gy;
      ty *= ty * (3 - 2 * ty);
      const r0 = gy * p;
      const r1 = ((gy + 1) % p) * p;
      for (let x = 0; x < N; x += 1) {
        const gx = Math.floor(x / cell);
        let tx = x / cell - gx;
        tx *= tx * (3 - 2 * tx);
        const gx1 = (gx + 1) % p;
        const a = grid[r0 + gx] + (grid[r0 + gx1] - grid[r0 + gx]) * tx;
        const b = grid[r1 + gx] + (grid[r1 + gx1] - grid[r1 + gx]) * tx;
        out[y * N + x] += (a + (b - a) * ty) * gain;
      }
    }
  }
  return out;
}

// Dried-out clay: distance to the border between random cells
function cracks(rand, p, width) {
  const pts = Array.from({ length: p * p }, () => [rand(), rand()]);
  const out = new Float32Array(N * N);
  const cell = N / p;
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const gx = Math.floor(x / cell);
      const gy = Math.floor(y / cell);
      let d1 = 9;
      let d2 = 9;
      for (let j = -1; j <= 1; j += 1) {
        for (let i = -1; i <= 1; i += 1) {
          const q = pts[((gy + j + p) % p) * p + ((gx + i + p) % p)];
          const d = Math.hypot(gx + i + q[0] - x / cell, gy + j + q[1] - y / cell);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) d2 = d;
        }
      }
      out[y * N + x] = Math.min(1, (d2 - d1) / width);
    }
  }
  return out;
}

// Runs a canvas drawing as a height field; marks near an edge are repeated on the other side
function drawn(marks) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, N, N);
  marks((x, y, r, paint) => {
    for (const ox of [-N, 0, N]) {
      for (const oy of [-N, 0, N]) {
        if (x + ox + r < 0 || x + ox - r > N || y + oy + r < 0 || y + oy - r > N) continue;
        ctx.save();
        ctx.translate(x + ox, y + oy);
        paint(ctx);
        ctx.restore();
      }
    }
  });
  const { data } = ctx.getImageData(0, 0, N, N);
  return Float32Array.from({ length: N * N }, (_, i) => data[i * 4] / 255);
}

const stones = (rand, count, big) => drawn((stamp) => {
  for (let i = 0; i < count; i += 1) {
    const r = 1.4 + rand() ** 4 * big;
    const turn = rand() * 3;
    const tone = 130 + rand() * 90;
    stamp(rand() * N, rand() * N, r * 1.6, (ctx) => {
      ctx.rotate(turn);
      ctx.fillStyle = 'rgba(30,30,30,0.7)';
      ctx.beginPath();
      ctx.ellipse(r * 0.2, r * 0.25, r * 1.18, r * 0.92, 0, 0, 7);
      ctx.fill();
      const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r * 1.1);
      g.addColorStop(0, `rgb(${tone + 30},${tone + 30},${tone + 30})`);
      g.addColorStop(1, `rgb(${tone - 50},${tone - 50},${tone - 50})`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, r * 0.76, 0, 0, 7);
      ctx.fill();
    });
  }
});

const blades = (rand) => drawn((stamp) => {
  for (let i = 0; i < 7000; i += 1) {
    const l = 5 + rand() * 13;
    const lean = (rand() - 0.5) * 2.2;
    const tone = 50 + (i / 7000) * 110 + rand() * 60;
    const bend = (rand() - 0.5) * 9;
    stamp(rand() * N, rand() * N, 20, (ctx) => {
      ctx.rotate(lean);
      ctx.strokeStyle = `rgb(${tone},${tone},${tone})`;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(0, -l * 0.6, bend, -l);
      ctx.stroke();
    });
  }
});

const RECIPES = {
  cracked(rand) {
    const soft = cloud(rand, 4, 6);
    const big = cracks(rand, 5, 0.07);
    const small = cracks(rand, 13, 0.12);
    const where = cloud(rand, 3, 3);
    const grit = stones(rand, 700, 6);
    return soft.map((v, i) => v * 0.75 + big[i] * 0.3 * (0.25 + where[i]) + small[i] * 0.16 * where[i] + (grit[i] - 0.44) * 0.35);
  },
  grass(rand) {
    const soft = cloud(rand, 4, 5);
    return blades(rand).map((v, i) => v * 0.8 + soft[i] * 0.4);
  },
  stone(rand) {
    const soft = cloud(rand, 4, 6);
    const split = cracks(rand, 9, 0.12);
    return stones(rand, 1900, 13).map((v, i) => v * 0.55 + soft[i] * 0.5 + split[i] * 0.12);
  },
  snow(rand) {
    const soft = cloud(rand, 3, 6);
    return soft.map((v) => 0.35 + v * 0.45);
  },
  road(rand) {
    const soft = cloud(rand, 5, 6);
    return stones(rand, 2600, 5).map((v, i) => v * 0.5 + soft[i] * 0.55);
  },
};

const cache = {};
// Two tiles: shades (ground, road, -, large clouds) and slopes (ground xz, road xz)
export function closeUps(kind) {
  if (cache[kind]) return cache[kind];
  const rand = seeded(4711);
  const fields = [RECIPES[kind](rand), RECIPES.road(rand)];
  const large = cloud(rand, 3, 4);
  const shade = new Uint8Array(N * N * 4);
  const slope = new Uint8Array(N * N * 4);
  const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
  fields.forEach((h, f) => {
    let mean = 0;
    for (const v of h) mean += v / (N * N);
    for (let y = 0; y < N; y += 1) {
      const up = ((y + N - 1) % N) * N;
      const down = ((y + 1) % N) * N;
      for (let x = 0; x < N; x += 1) {
        const i = y * N + x;
        const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
        const dz = h[down + x] - h[up + x];
        shade[i * 4 + f] = byte(0.5 + (h[i] - mean) * 1.05);
        slope[i * 4 + f * 2] = byte(0.5 - dx * 1.6);
        slope[i * 4 + f * 2 + 1] = byte(0.5 - dz * 1.6);
      }
    }
  });
  for (let i = 0; i < N * N; i += 1) shade[i * 4 + 3] = byte(large[i]);
  cache[kind] = [shade, slope].map((data) => {
    const tex = new THREE.DataTexture(data, N, N);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  });
  return cache[kind];
}

// Speckled stain with a broken outline, one canvas per colour and shape
const stains = new Map();
let stainShapes = null;
function stain(color, shape) {
  const key = `${color}${shape}`;
  if (stains.has(key)) return stains.get(key);
  stainShapes ??= [11, 23, 37, 51].map((seed) => cloud(seeded(seed), 5, 6));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const [r, g, b] = new THREE.Color(color).convertLinearToSRGB().toArray().map((v) => v * 255);
  const img = ctx.createImageData(128, 128);
  for (let y = 0; y < 128; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const d = Math.hypot(x - 64, y - 64) / 64;
      const n = stainShapes[shape][y * 4 * N + x * 4];
      const a = Math.max(0, Math.min(1, (n - 0.2 - d * 0.62) * 5.5)) * Math.max(0, 1 - d ** 3);
      img.data.set([r, g, b, a * 255], (y * 128 + x) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  stains.set(key, canvas);
  return canvas;
}

/* ---------- layout map ---------- */

// pads: concrete slabs under buildings, { x, z, h, w, d }
export function paintGround(track, theme, size, area, pads) {
  const k = size / Math.max(area.w, area.d);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(area.w * k);
  canvas.height = Math.round(area.d * k);
  const ctx = canvas.getContext('2d');
  // Second map: red = road, green = roughness, blue = open water
  const mask = document.createElement('canvas');
  mask.width = canvas.width / 4;
  mask.height = canvas.height / 4;
  const mtx = mask.getContext('2d');
  mtx.fillStyle = 'rgb(0,240,0)';
  mtx.fillRect(0, 0, mask.width, mask.height);
  for (const [c, s] of [[ctx, k], [mtx, k / 4]]) {
    c.scale(s, s);
    c.translate(-area.x, -area.z);
    c.lineJoin = 'round';
  }
  const rand = seeded(track.n * 31 + 7);
  const { half, limit, ds } = track;

  const blot = (x, z, r, color, alpha, flat = 0.6) => {
    if (r > 0.55 && flat === 0.6) {
      // Larger stains use a ragged stamp, so they never read as discs
      const stamp = stain(color, Math.floor(rand() * 4));
      ctx.save();
      ctx.globalAlpha = Math.min(1, alpha * 1.7);
      ctx.translate(x, z);
      ctx.rotate(rand() * 6.28);
      ctx.drawImage(stamp, -r * 1.5, -r * 1.1, r * 3, r * 2.2);
      ctx.restore();
      return;
    }
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, z, r, r * flat, rand() * 3, 0, 7);
    ctx.fill();
  };
  // Stroke that follows the track from s0 to s1
  const trace = (c, s0, s1, lat, jitter = 0) => {
    const path = new Path2D();
    let wobble = 0;
    const loop = s1 - s0 >= track.n;
    for (let s = s0; s <= s1; s += 1) {
      wobble = loop && s > s1 - 12 ? wobble * 0.7 : wobble * 0.92 + (rand() - 0.5) * jitter;
      const p = track.place(s, (typeof lat === 'function' ? lat(s) : lat) + wobble);
      if (s === s0) path.moveTo(p.x, p.z);
      else path.lineTo(p.x, p.z);
    }
    c.stroke(path);
  };
  const line = (lat, width, color, alpha, jitter = 0, s0 = 0, s1 = track.n) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    trace(ctx, s0, s1, lat, jitter);
  };
  const crack = (x, z, length, color, alpha, width) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let a = rand() * 6.28;
    ctx.moveTo(x, z);
    for (let l = 0; l < length; l += 0.7) {
      a += (rand() - 0.5) * 1.3;
      x += Math.cos(a) * 0.7;
      z += Math.sin(a) * 0.7;
      ctx.lineTo(x, z);
    }
    ctx.stroke();
  };

  /* open country */
  ctx.fillStyle = theme.ground;
  ctx.fillRect(area.x, area.z, area.w, area.d);
  const anywhere = () => [area.x + rand() * area.w, area.z + rand() * area.d];
  for (let i = 0; i < 260; i += 1) blot(...anywhere(), 6 + rand() * 16, [theme.dark, theme.light, theme.accent ?? theme.dark][i % 3], 0.07 + rand() * 0.08);
  for (let i = 0; i < 1500; i += 1) blot(...anywhere(), 1 + rand() * 5, rand() < 0.5 ? theme.dark : theme.light, 0.05 + rand() * 0.11);
  if (theme.close === 'cracked') for (let i = 0; i < 420; i += 1) crack(...anywhere(), 4 + rand() * 13, '#4c260f', 0.32, 0.09 + rand() * 0.14);
  for (let i = 0; i < 900; i += 1) blot(...anywhere(), 0.3 + rand() * 1.4, theme.grass, 0.18 + rand() * 0.25);

  /* slabs under buildings */
  for (const p of pads) {
    for (const [c, w, d] of [[ctx, p.w, p.d], [mtx, p.w, p.d]]) {
      c.save();
      c.translate(p.x, p.z);
      c.rotate(-p.h);
      if (c === mtx) {
        c.fillStyle = 'rgb(255,215,0)';
        c.fillRect(-w / 2, -d / 2, w, d);
      } else {
        c.globalAlpha = 0.45;
        c.fillStyle = theme.dark;
        c.fillRect(-w / 2 - 0.9, -d / 2 - 0.9, w + 1.8, d + 1.8);
        c.globalAlpha = 1;
        c.fillStyle = theme.slab ?? '#857d70';
        c.fillRect(-w / 2, -d / 2, w, d);
        c.globalAlpha = 0.5;
        c.strokeStyle = '#3e3a34';
        c.lineWidth = 0.16;
        c.beginPath();
        for (let x = -w / 2 + 4; x < w / 2; x += 4) c.rect(x, -d / 2, 0, d);
        for (let z = -d / 2 + 4; z < d / 2; z += 4) c.rect(-w / 2, z, w, 0);
        c.stroke();
        c.beginPath();
        c.rect(-w / 2, -d / 2, w, d);
        c.clip();
        for (let i = 0; i < 26; i += 1) {
          const x = (rand() - 0.5) * w;
          const z = (rand() - 0.5) * d;
          blot(x, z, 0.6 + rand() * 2.6, ['#39322b', '#6b6b4a', '#b4ab9b'][i % 3], 0.13 + rand() * 0.18);
          if (i % 4 === 0) crack(x, z, 5, '#2d2822', 0.55, 0.1);
        }
      }
      c.restore();
    }
  }

  /* road */
  line(0, limit * 2 + 2, theme.dark, 0.32);
  line(0, half * 2 + 3, theme.dark, 0.34, 0.3);
  for (let i = 0; i < 4; i += 1) line(0, half * 2 + 0.6 - i * 0.7, theme.road, 0.5, 0.4);
  line(0, half * 1.2, theme.road, 0.6, 0.5);
  mtx.strokeStyle = 'rgb(255,235,0)';
  for (const [w, a] of [[1.6, 0.3], [0.6, 0.45], [-0.4, 0.8]]) {
    mtx.globalAlpha = a;
    mtx.lineWidth = half * 2 + w;
    trace(mtx, 0, track.n, 0);
  }
  mtx.globalAlpha = 1;
  for (let i = 0; i < track.n * 9; i += 1) {
    const p = track.place(rand() * track.n, (rand() * 2 - 1) * (half + 1));
    blot(p.x, p.z, 0.12 + rand() ** 4 * 1.3, rand() < 0.55 ? theme.rut : theme.light, 0.1 + rand() * 0.16);
  }
  for (const lat of [-4.8, -2.6, 2.4, 4.9]) {
    line(lat, 1.1, theme.rut, 0.15, 0.55);
    line(lat, 0.45, theme.rut, 0.28, 0.45);
  }

  /* old paving, half buried again */
  for (const [style, at0, at1] of track.paving ?? []) {
    const look = PAVING[style];
    const s0 = Math.round(at0 * track.n);
    const s1 = Math.round(at1 * track.n);
    const edge = [];
    for (const side of [-1, 1]) {
      const row = [];
      for (let s = s0; s <= s1; s += 0.6) row.push(track.place(s, side * (half - 0.35 + (style === 'planks' ? 0 : (rand() - 0.5) * 0.7))));
      // Broken off unevenly where the paving ends
      const across = [];
      if (style !== 'planks') for (let lat = -half + 0.9; lat < half; lat += 0.7 + rand() * 0.8) across.push(track.place((side < 0 ? s1 : s0) + (rand() - 0.5) * 1.3, side < 0 ? lat : -lat));
      edge.push(...(side < 0 ? row : row.reverse()), ...across);
    }
    const shape = new Path2D();
    edge.forEach((p, i) => (i ? shape.lineTo(p.x, p.z) : shape.moveTo(p.x, p.z)));
    shape.closePath();
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = look.dark;
    ctx.lineWidth = 0.7;
    ctx.stroke(shape);
    ctx.globalAlpha = 1;
    ctx.fillStyle = look.color;
    ctx.fill(shape);
    mtx.fillStyle = `rgb(${style === 'planks' ? 120 : 255},${style === 'tarmac' ? 205 : 220},0)`;
    mtx.fill(shape);
    ctx.save();
    ctx.clip(shape);
    const spot = () => track.place(s0 + rand() * (s1 - s0), (rand() * 2 - 1) * half);
    if (style === 'planks') {
      for (let s = s0; s < s1; s += 0.62 / ds) {
        const a = track.place(s, -half);
        const b = track.place(s, half);
        const w = 0.5 + rand() * 0.06;
        ctx.globalAlpha = 0.25 + rand() * 0.4;
        ctx.strokeStyle = rand() < 0.5 ? look.light : '#5f4a30';
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(a.x, a.z);
        ctx.lineTo(b.x, b.z);
        ctx.stroke();
        const c = track.place(s + 0.31 / ds, -half);
        const d = track.place(s + 0.31 / ds, half);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#1f150c';
        ctx.lineWidth = 0.1;
        ctx.beginPath();
        ctx.moveTo(c.x, c.z);
        ctx.lineTo(d.x, d.z);
        ctx.stroke();
      }
    } else {
      const area2 = (s1 - s0) * ds;
      for (let i = 0; i < area2 * 1.6; i += 1) {
        const p = spot();
        blot(p.x, p.z, 0.8 + rand() * 3, rand() < 0.6 ? look.dark : look.light, 0.08 + rand() * 0.14);
      }
      for (let i = 0; i < area2 * 0.7; i += 1) {
        const p = spot();
        crack(p.x, p.z, 2 + rand() * 7, '#241e1c', 0.65, 0.07 + rand() * 0.09);
      }
      if (style === 'tarmac') {
        line(-half + 1.1, 0.3, '#f0a024', 0.85, 0, s0, s1);
        line(half - 1.1, 0.24, '#e9e2d4', 0.75, 0, s0, s1);
        for (let s = s0; s < s1; s += 6) line(0, 0.22, '#e9e2d4', 0.7, 0, s, s + 3);
      } else {
        for (let s = s0; s < s1; s += 5 / ds) {
          const a = track.place(s, -half);
          const b = track.place(s, half);
          ctx.globalAlpha = 0.7;
          ctx.strokeStyle = '#3b352e';
          ctx.lineWidth = 0.14;
          ctx.beginPath();
          ctx.moveTo(a.x, a.z);
          ctx.lineTo(b.x, b.z);
          ctx.stroke();
        }
      }
      // Dirt blown back over the edges and the broken ends
      for (let i = 0; i < area2 * 3.4; i += 1) {
        const end = rand() < 0.22;
        const s = end ? (rand() < 0.5 ? s0 + rand() ** 2 * 7 : s1 - rand() ** 2 * 7) : s0 + rand() * (s1 - s0);
        const lat = end ? (rand() * 2 - 1) * half : (rand() < 0.5 ? 1 : -1) * (half - rand() ** 2 * 3.4);
        const p = track.place(s, lat);
        blot(p.x, p.z, 0.4 + rand() * 1.7, theme.road, 0.16 + rand() * 0.26);
      }
    }
    ctx.restore();
  }

  /* rubber on the way into every bend */
  for (let s = 0; s < track.n; s += 5) {
    const c = track.nodes[s].curv;
    if (Math.abs(c) < 0.028) continue;
    for (let i = 0; i < 2; i += 1) {
      const from = s - 6 + Math.floor(rand() * 9);
      const length = 5 + Math.floor(rand() * 9);
      const lat = Math.sign(c) * (rand() * 5 - 1.5);
      const drift = -Math.sign(c) * (0.12 + rand() * 0.25);
      for (const w of [0, 1.9]) line((q) => lat + w + (q - from) * drift, 0.42, '#1c140f', 0.2, 0, from, from + length);
    }
  }

  /* greenery creeping in from the verge */
  for (let i = 0; i < track.n * 5; i += 1) {
    const side = rand() < 0.5 ? 1 : -1;
    const p = track.place(rand() * track.n, side * (half + 0.2 + rand() ** 1.6 * 4.6));
    blot(p.x, p.z, 0.25 + rand() * 0.9, rand() < 0.7 ? theme.grass : theme.dark, 0.2 + rand() * 0.3);
  }

  /* surface patches with ragged edges */
  for (const f of track.features) {
    const look = PATCH[f.type];
    if (!look) continue;
    const seeds = Array.from({ length: 48 }, () => 0.92 + rand() * 0.16);
    const full = f.w >= track.width;
    const blob = (grow) => {
      const path = new Path2D();
      const pts = seeds.map((r, i) => {
        const a = (i / seeds.length) * Math.PI * 2;
        const c = Math.cos(a);
        const q = Math.sin(a);
        // Full-width patches are squared off so they reach both verges
        const m = full ? 1 / Math.max(Math.abs(c), Math.abs(q)) ** 0.8 : 1;
        return track.place(f.s + c * f.half * r * grow * m, f.lat + (q * f.w * r * grow * m) / 2);
      });
      // Curves through the midpoints keep the shoreline soft
      pts.forEach((p, i) => {
        const q = pts[(i + 1) % pts.length];
        const mid = [(p.x + q.x) / 2, (p.z + q.z) / 2];
        if (i) path.quadraticCurveTo(p.x, p.z, ...mid);
        else path.moveTo(...mid);
      });
      path.quadraticCurveTo(pts[0].x, pts[0].z, (pts[0].x + pts[1].x) / 2, (pts[0].z + pts[1].z) / 2);
      path.closePath();
      return path;
    };
    ctx.fillStyle = look.edge;
    for (const [grow, alpha] of [[1.16, 0.22], [1.1, 0.3], [1.04, 0.5]]) {
      ctx.globalAlpha = alpha;
      ctx.fill(blob(grow));
    }
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = look.color;
    ctx.fill(blob(1));
    mtx.fillStyle = `rgb(${f.type === 'ice' ? 60 : 255},${look.gloss},${f.type === 'water' ? 255 : 0})`;
    mtx.fill(blob(0.98));
    if (f.type === 'water') {
      ctx.fillStyle = '#123c45';
      for (const [grow, alpha] of [[0.86, 0.3], [0.68, 0.35], [0.48, 0.4]]) {
        ctx.globalAlpha = alpha;
        ctx.fill(blob(grow));
      }
      continue;
    }
    ctx.save();
    ctx.clip(blob(1));
    for (let i = 0; i < 110; i += 1) {
      const p = track.place(f.s + (rand() * 2 - 1) * f.half, f.lat + (rand() - 0.5) * f.w);
      if (f.type === 'rocks') {
        const r = 0.3 + rand() * 0.9;
        blot(p.x + 0.14, p.z + 0.2, r * 1.05, '#2c2621', 0.8, 0.75);
        blot(p.x, p.z, r * 0.92, ['#9b8f83', '#857a6f', '#aea297'][i % 3], 0.95, 0.75);
        blot(p.x - r * 0.2, p.z - r * 0.22, r * 0.4, '#cfc4b6', 0.5, 0.7);
      } else if (f.type === 'ice') {
        crack(p.x, p.z, 2 + rand() * 6, '#ffffff', 0.5, 0.06);
      } else if (f.type === 'mud') {
        blot(p.x, p.z, 0.5 + rand() * 1.6, rand() < 0.6 ? '#22140a' : '#5d3f25', 0.25 + rand() * 0.2, 0.4);
      } else {
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = rand() < 0.5 ? '#a87a3e' : '#f3d9a0';
        ctx.lineWidth = 0.14;
        ctx.beginPath();
        ctx.arc(p.x, p.z + 3, 3.4, 4.2, 5.2);
        ctx.stroke();
      }
    }
    ctx.restore();
    if (f.type === 'mud') {
      ctx.lineCap = 'round';
      for (const lat of [-3.6, -1.7, 1.6, 3.5]) line(f.lat + lat, 0.7, '#1e1108', 0.4, 0.5, Math.round(f.s - f.half * 1.2), Math.round(f.s + f.half * 1.25));
      ctx.lineCap = 'butt';
    }
  }

  /* warning chevrons on the jumps, chequers on the line */
  for (const f of track.bumps) {
    if (f.type !== 'jump') continue;
    for (let i = 0; i < 3; i += 1) {
      const s = f.s - f.half * 0.75 + i * (f.half * 0.42);
      ctx.beginPath();
      for (const [j, lat] of [-half + 1.6, 0, half - 1.6].entries()) {
        const p = track.place(s + (j === 1 ? 1.2 : 0), lat);
        if (j) ctx.lineTo(p.x, p.z);
        else ctx.moveTo(p.x, p.z);
      }
      ctx.globalAlpha = 0.78;
      ctx.strokeStyle = i % 2 ? '#221a12' : '#ffb51f';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    for (let i = 0; i < 40; i += 1) {
      const p = track.place(f.s + (rand() * 2 - 1.1) * f.half, (rand() * 2 - 1) * half);
      blot(p.x, p.z, 0.3 + rand(), theme.road, 0.2);
    }
  }
  const tiles = 14;
  for (let r = 0; r < 3; r += 1) {
    for (let i = 0; i < tiles; i += 1) {
      const w = (half * 2) / tiles;
      const p = track.place((r - 1) * (w / ds), -half + (i + 0.5) * w);
      ctx.save();
      ctx.translate(p.x, p.z);
      ctx.rotate(-p.h);
      ctx.globalAlpha = 0.82 + rand() * 0.14;
      ctx.fillStyle = (r + i) % 2 ? '#ece5d6' : '#1b1713';
      ctx.fillRect(-w / 2, -w / 2, w, w);
      ctx.restore();
    }
  }
  // Starting boxes, staggered like the grid
  ctx.strokeStyle = '#ece5d6';
  ctx.lineWidth = 0.2;
  for (let i = 0; i < 4; i += 1) {
    const p = track.place(-5 - i * 3.4, i % 2 ? 3.6 : -3.6);
    ctx.save();
    ctx.translate(p.x, p.z);
    ctx.rotate(-p.h);
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo(-1.7, 0.6);
    ctx.lineTo(-1.7, 2.6);
    ctx.lineTo(1.7, 2.6);
    ctx.lineTo(1.7, 0.6);
    ctx.stroke();
    ctx.restore();
  }
  return { canvas, mask };
}

/* ---------- material ---------- */

export function groundMaterial(canvas, mask, theme, anisotropy) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  const roughnessMap = new THREE.CanvasTexture(mask);
  const [shade, slope] = closeUps(theme.close);
  const uniforms = {
    shade: { value: shade }, slope: { value: slope }, time: { value: 0 },
    clouds: { value: theme.clouds ?? 0.25 }, relief: { value: theme.relief ?? 0.9 },
  };
  const material = new THREE.MeshStandardMaterial({ map, roughnessMap, roughness: 1, metalness: 0 });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vGround;
        uniform sampler2D shade; uniform sampler2D slope;
        uniform float time; uniform float clouds; uniform float relief;
        vec3 kind;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        kind = texture2D(roughnessMap, vRoughnessMapUv).rgb;
        vec4 near = texture2D(shade, vGround / ${TILE.toFixed(1)});
        vec4 far = texture2D(shade, vGround.yx / 37.0 + 0.31);
        float tone = mix(near.r, near.g, kind.r);
        float wide = mix(far.r, far.g, kind.r);
        float light = (0.42 + 1.16 * tone) * (0.78 + 0.44 * wide);
        diffuseColor.rgb *= mix(light, 1.0, kind.b);
        float sky = texture2D(shade, vGround / 210.0 + time * vec2(0.0065, 0.004)).a;
        diffuseColor.rgb *= 1.0 - clouds * smoothstep(0.44, 0.6, sky);`)
      .replace('#include <normal_fragment_maps>', `
        vec4 lean = texture2D(slope, vGround / ${TILE.toFixed(1)}) * 2.0 - 1.0;
        vec2 tilt = mix(lean.xy, lean.zw, kind.r) * relief * (1.0 - kind.b);
        if (kind.b > 0.02) {
          vec4 w1 = texture2D(slope, vGround / 17.0 + time * vec2(0.021, 0.013)) * 2.0 - 1.0;
          vec4 w2 = texture2D(slope, vGround.yx / 12.0 - time * vec2(0.017, 0.024)) * 2.0 - 1.0;
          tilt += kind.b * (0.05 * vec2(sin(vGround.x * 1.7 + time * 1.9), cos(vGround.y * 1.9 - time * 1.6)) + 0.1 * (w1.zw + w2.zw));
        }
        normal = normalize(normal + (viewMatrix * vec4(tilt.x, 0.0, tilt.y, 0.0)).xyz);`);
  };
  return {
    material, uniforms,
    dispose() {
      map.dispose();
      roughnessMap.dispose();
      material.dispose();
    },
  };
}
