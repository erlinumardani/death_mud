// Off-road circuits and their geometry. No Three.js here, so races can be simulated headless.
// Ground plane is x (screen right) and z (screen down). `lat` is the offset to the driver's right.
const STEP = 1.5;

// speed: share of top speed kept, grip: share of tyre grip kept
export const SURFACES = {
  road: { speed: 1, grip: 1, bump: 0.15 },
  rough: { speed: 0.6, grip: 0.8, bump: 0.7 },
  mud: { speed: 0.58, grip: 0.5, bump: 0.35 },
  water: { speed: 0.5, grip: 0.65, bump: 0.3 },
  sand: { speed: 0.68, grip: 0.6, bump: 0.3 },
  ice: { speed: 1, grip: 0.2, bump: 0.05 },
  rocks: { speed: 0.66, grip: 0.85, bump: 1 },
};

// paving: old road surface under the dirt, [style, from, to]; looks only.
// Feature positions: at = share of the lap, len and w in units, lat = sideways offset
export const TRACKS = {
  debu: {
    name: 'Lembah Debu', theme: 'desert', width: 17, sky: 'Sore terik',
    paving: [['tarmac', 0.945, 1.075], ['tarmac', 0.47, 0.74]],
    points: [[-72, 28], [-74, -18], [-46, -44], [-6, -34], [28, -47], [66, -38], [80, -4], [62, 30], [28, 20], [0, 36], [-34, 50]],
    features: [
      { type: 'jump', at: 0.13, len: 11, h: 1.7 },
      { type: 'sand', at: 0.27, len: 20, w: 10, lat: 4 },
      { type: 'whoops', at: 0.4, len: 24, h: 0.55, n: 4 },
      { type: 'boulder', at: 0.52, lat: -3.5, r: 1.6 },
      { type: 'sand', at: 0.63, len: 18, w: 9, lat: -4 },
      { type: 'rocks', at: 0.78, len: 16, w: 9, lat: 4 },
      { type: 'jump', at: 0.9, len: 11, h: 1.5 },
    ],
  },
  rawa: {
    name: 'Rawa Lumpur', theme: 'swamp', width: 17, sky: 'Gerimis',
    paving: [['planks', 0.955, 1.05], ['planks', 0.6, 0.655]],
    points: [[-78, -34], [-34, -50], [8, -34], [44, -52], [84, -34], [80, 0], [48, 6], [30, 24], [44, 48], [26, 68], [-10, 62], [-34, 40], [-46, 12], [-78, 0]],
    features: [
      { type: 'mud', at: 0.1, len: 18, w: 11, lat: -3 },
      { type: 'water', at: 0.23, len: 12, w: 17, lat: 0 },
      { type: 'jump', at: 0.33, len: 10, h: 1.4 },
      { type: 'mud', at: 0.44, len: 20, w: 10, lat: 4 },
      { type: 'water', at: 0.57, len: 11, w: 17, lat: 0 },
      { type: 'boulder', at: 0.68, lat: 3.6, r: 1.5 },
      { type: 'mud', at: 0.77, len: 22, w: 10, lat: -4 },
      { type: 'whoops', at: 0.92, len: 18, h: 0.45, n: 3 },
    ],
  },
  tambang: {
    name: 'Tambang Karang', theme: 'quarry', width: 17, sky: 'Senja',
    paving: [['concrete', 0.985, 1.05], ['tarmac', 0.6, 0.735]],
    points: [[-74, -36], [-34, -46], [0, 0], [34, 46], [74, 36], [86, 0], [74, -36], [34, -46], [0, 0], [-34, 46], [-74, 36], [-86, 0]],
    features: [
      { type: 'rocks', at: 0.07, len: 16, w: 9, lat: 4 },
      { type: 'jump', at: 0.3, len: 11, h: 1.6 },
      { type: 'boulder', at: 0.38, lat: 4, r: 1.7 },
      { type: 'whoops', at: 0.46, len: 22, h: 0.55, n: 4 },
      { type: 'mud', at: 0.55, len: 14, w: 10, lat: -4 },
      { type: 'rocks', at: 0.77, len: 18, w: 10, lat: -3 },
      { type: 'boulder', at: 0.86, lat: -4, r: 1.6 },
      { type: 'jump', at: 0.95, len: 11, h: 1.5 },
    ],
  },
  beku: {
    name: 'Puncak Beku', theme: 'snow', width: 18, sky: 'Hujan salju',
    paving: [['tarmac', 0.95, 1.055], ['planks', 0.615, 0.648]],
    points: [[-84, -44], [-42, -54], [0, -46], [42, -54], [80, -46], [90, -24], [70, -8], [34, -12], [4, -10], [-6, 10], [16, 24], [66, 22], [88, 38], [74, 60], [34, 62], [-8, 54], [-50, 62], [-84, 46], [-78, 12], [-92, -16]],
    features: [
      { type: 'ice', at: 0.1, len: 26, w: 18, lat: 0 },
      { type: 'jump', at: 0.2, len: 11, h: 1.6 },
      { type: 'ice', at: 0.34, len: 16, w: 10, lat: 4 },
      { type: 'boulder', at: 0.46, lat: -4, r: 1.6 },
      { type: 'ice', at: 0.56, len: 18, w: 18, lat: 0 },
      { type: 'water', at: 0.68, len: 11, w: 18, lat: 0 },
      { type: 'whoops', at: 0.77, len: 20, h: 0.5, n: 3 },
      { type: 'rocks', at: 0.9, len: 14, w: 9, lat: 4 },
    ],
  },
  pinus: {
    name: 'Hutan Pinus', theme: 'forest', width: 16, sky: 'Pagi berawan',
    paving: [['tarmac', 0.94, 1.045], ['planks', 0.475, 0.525]],
    points: [[-80, 8], [-76, -34], [-40, -50], [-14, -28], [14, -26], [40, -50], [76, -44], [86, -8], [64, 12], [58, 42], [28, 58], [2, 40], [-20, 24], [-42, 34], [-58, 54], [-82, 42]],
    features: [
      { type: 'mud', at: 0.08, len: 14, w: 9, lat: 4 },
      { type: 'jump', at: 0.22, len: 10, h: 1.4 },
      { type: 'boulder', at: 0.33, lat: 3.6, r: 1.5 },
      { type: 'water', at: 0.44, len: 11, w: 16, lat: 0 },
      { type: 'rocks', at: 0.56, len: 14, w: 8, lat: -4 },
      { type: 'mud', at: 0.7, len: 16, w: 10, lat: 0 },
      { type: 'whoops', at: 0.86, len: 18, h: 0.5, n: 3 },
    ],
  },
  arena: {
    name: 'Arena Penghabisan', theme: 'stadium', width: 19, sky: 'Malam',
    paving: [['concrete', 0.95, 1.05]],
    points: [[-58, 0], [-48, -34], [-14, -40], [12, -28], [42, -36], [62, -8], [50, 26], [18, 34], [-10, 24], [-42, 32]],
    features: [
      { type: 'jump', at: 0.12, len: 11, h: 1.8 },
      { type: 'mud', at: 0.3, len: 14, w: 10, lat: 4 },
      { type: 'whoops', at: 0.47, len: 20, h: 0.6, n: 3 },
      { type: 'boulder', at: 0.6, lat: 0, r: 1.8 },
      { type: 'jump', at: 0.74, len: 11, h: 1.8 },
      { type: 'rocks', at: 0.9, len: 12, w: 10, lat: -3 },
    ],
  },
};

export const SHOULDER = 4; // rough strip between the road and the barrier

export const TERRAIN_NAMES = {
  mud: 'Lumpur', water: 'Genangan', sand: 'Pasir', ice: 'Es', rocks: 'Bebatuan', jump: 'Lompatan', whoops: 'Gundukan', boulder: 'Batu besar',
};

export function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

function sampleLoop(points) {
  const fine = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => points[(i + k + n) % n]);
    for (let j = 0; j < 60; j += 1) {
      const t = j / 60;
      fine.push([0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t
        + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
        + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  const at = [0];
  for (let i = 1; i <= fine.length; i += 1) {
    const p = fine[i - 1];
    const q = fine[i % fine.length];
    at.push(at[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1]));
  }
  const length = at[fine.length];
  const count = Math.round(length / STEP);
  const out = [];
  for (let i = 0, j = 0; i < count; i += 1) {
    const s = (i / count) * length;
    while (at[j + 1] < s) j += 1;
    const t = (s - at[j]) / (at[j + 1] - at[j]);
    const p = fine[j];
    const q = fine[(j + 1) % fine.length];
    out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
  }
  return { samples: out, length };
}

export function buildTrack(key) {
  const def = TRACKS[key];
  const { samples, length } = sampleLoop(def.points);
  const n = samples.length;
  const ds = length / n;
  const wrap = (i) => ((i % n) + n) % n;
  const nodes = samples.map(([x, z], i) => {
    const a = samples[wrap(i - 1)];
    const b = samples[wrap(i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x, z, tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l, curv: 0 };
  });
  // Signed curvature averaged over a few samples, positive when bending right
  const raw = nodes.map((p, i) => {
    const q = nodes[wrap(i + 1)];
    return (p.tx * q.tz - p.tz * q.tx) / ds;
  });
  nodes.forEach((p, i) => {
    let sum = 0;
    for (let k = -3; k <= 3; k += 1) sum += raw[wrap(i + k)];
    p.curv = sum / 7;
  });

  const half = def.width / 2;
  const features = def.features.map((f) => ({ w: def.width, lat: 0, len: 3, ...f, s: f.at * n, half: (f.len ?? 3) / ds / 2 }));
  const patches = features.filter((f) => SURFACES[f.type]);
  const bumps = features.filter((f) => f.h);
  const delta = (a, b) => {
    const d = wrap(a - b);
    return d > n / 2 ? d - n : d;
  };

  function place(s, lat = 0) {
    const i = Math.floor(s);
    const t = s - i;
    const p = nodes[wrap(i)];
    const q = nodes[wrap(i + 1)];
    const tx = p.tx + (q.tx - p.tx) * t;
    const tz = p.tz + (q.tz - p.tz) * t;
    return { x: p.x + (q.x - p.x) * t - tz * lat, z: p.z + (q.z - p.z) * t + tx * lat, tx, tz, h: Math.atan2(tx, tz) };
  }

  // Nearest point on the centre line; with a hint only the stretch around it is searched
  function locate(x, z, hint = null, reach = 14) {
    let best = 0;
    let bestD = Infinity;
    const from = hint === null ? 0 : Math.round(hint) - reach;
    const to = hint === null ? n - 1 : Math.round(hint) + reach;
    for (let i = from; i <= to; i += 1) {
      const p = nodes[wrap(i)];
      const d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = wrap(i);
      }
    }
    const p = nodes[best];
    const dx = x - p.x;
    const dz = z - p.z;
    const along = Math.max(-1, Math.min(1, (dx * p.tx + dz * p.tz) / ds));
    return { s: wrap(best + along), lat: -dx * p.tz + dz * p.tx, dist: Math.sqrt(bestD), node: p };
  }

  function surfaceAt(s, lat) {
    if (Math.abs(lat) > half) return 'rough';
    for (const f of patches) {
      const u = delta(s, f.s) / f.half;
      const v = (lat - f.lat) / (f.w / 2);
      if (Math.abs(u) < 1 && (f.w >= def.width || u * u + v * v < 1)) return f.type;
    }
    return 'road';
  }

  function heightAt(s, lat) {
    for (const f of bumps) {
      const u = (delta(s, f.s) / f.half + 1) / 2;
      if (u <= 0 || u >= 1) continue;
      const edge = 1 - smooth((Math.abs(lat) - half + 0.5) / 2);
      if (f.type === 'whoops') return f.h * edge * (0.5 - 0.5 * Math.cos(u * f.n * Math.PI * 2));
      return f.h * edge * (u < 0.72 ? smooth(u / 0.72) * 0.35 + (u / 0.72) * 0.65 : smooth((1 - u) / 0.28));
    }
    return 0;
  }

  const boulders = features.filter((f) => f.type === 'boulder').map((f) => ({ ...place(f.s, f.lat), r: f.r, s: f.s, lat: f.lat }));
  const drums = placeDrums({ n, ds, length, half, delta, place, heightAt, boulders });
  const xs = nodes.map((p) => p.x);
  const zs = nodes.map((p) => p.z);
  return {
    key, ...def, n, ds, length, nodes, half, limit: half + SHOULDER, features, bumps, boulders, drums,
    wrap, delta, place, locate, surfaceAt, heightAt,
    bounds: { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) },
  };
}

// Fuel drums in small groups on the verge, clear of jumps, boulders and the starting grid
function placeDrums({ n, ds, length, half, delta, place, heightAt, boulders }) {
  const rand = seeded(n * 13 + 5);
  const groups = Math.round(length / 58);
  const drums = [];
  for (let g = 0; g < groups; g += 1) {
    const from = ((g + 0.5) / groups) * n + (rand() - 0.5) * 8;
    const side = rand() < 0.5 ? 1 : -1;
    const size = 1 + Math.floor(rand() * 3);
    for (let k = 0; k < size; k += 1) {
      const s = from + (k * 1.7) / ds;
      const lat = side * (half + 0.3 + (k % 2) * 1.3);
      const start = delta(s, 0) * ds;
      if (heightAt(s, lat * 0.9) > 0 || (start > -26 && start < 12)) continue;
      const p = place(s, lat);
      if (boulders.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < 5)) continue;
      drums.push({ x: p.x, z: p.z, s, lat });
    }
  }
  return drums;
}
