// Renders every sound of the game from physical building blocks: blast waves, struck metal, crackling
// fire, exhaust pulses in a pipe. Pure arithmetic without browser calls; the page runs it in a worker.
export const RATE = 44100;
const TAU = Math.PI * 2;

/* ---------- building blocks ---------- */

let rand = Math.random;
function reseed(text) {
  let a = 2166136261;
  for (const c of text) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (a, b) => a + rand() * (b - a);
const silence = (seconds) => new Float32Array(Math.round(seconds * RATE));
const decay = (tau) => (t) => Math.exp(-t / tau);

function noise(seconds) {
  const x = silence(seconds);
  for (let i = 0; i < x.length; i += 1) x[i] = rand() * 2 - 1;
  return x;
}
// Deep noise, falling 6 dB per octave
function brown(seconds) {
  const x = silence(seconds);
  let y = 0;
  for (let i = 0; i < x.length; i += 1) {
    y = y * 0.996 + (rand() * 2 - 1) * 0.09;
    x[i] = y;
  }
  return x;
}
function pink(seconds) {
  const x = silence(seconds);
  let a = 0;
  let b = 0;
  let c = 0;
  for (let i = 0; i < x.length; i += 1) {
    const w = rand() * 2 - 1;
    a = 0.99765 * a + w * 0.099046;
    b = 0.963 * b + w * 0.2965164;
    c = 0.57 * c + w * 1.0526913;
    x[i] = (a + b + c + w * 0.1848) * 0.25;
  }
  return x;
}

const shape = (x, gain) => {
  for (let i = 0; i < x.length; i += 1) x[i] *= gain(i / RATE);
  return x;
};
function mix(out, x, gain = 1, at = 0) {
  const start = Math.round(at * RATE);
  const n = Math.min(x.length, out.length - start);
  for (let i = 0; i < n; i += 1) out[start + i] += x[i] * gain;
  return out;
}

// Second-order filter; the frequency may be a function of time
function filter(x, type, freq, q = 0.707, gain = 0) {
  const moving = typeof freq === 'function';
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let a1 = 0;
  let a2 = 0;
  const set = (f) => {
    const w = (TAU * Math.min(Math.max(f, 12), RATE * 0.46)) / RATE;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    const A = 10 ** (gain / 40);
    let a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
    if (type === 'low') [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
    else if (type === 'high') [b0, b1, b2] = [(1 + cos) / 2, -1 - cos, (1 + cos) / 2];
    else if (type === 'band') [b0, b1, b2] = [alpha, 0, -alpha];
    else {
      [b0, b1, b2] = [1 + alpha * A, -2 * cos, 1 - alpha * A];
      a0 = 1 + alpha / A;
      a2 = 1 - alpha / A;
    }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  };
  if (!moving) set(freq);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i += 1) {
    if (moving && i % 32 === 0) set(freq(i / RATE));
    const v = x[i];
    const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y;
    x[i] = y;
  }
  return x;
}

// Soft clipping: loud sounds get dense instead of merely louder
function drive(x, k) {
  const top = Math.tanh(k);
  for (let i = 0; i < x.length; i += 1) x[i] = Math.tanh(x[i] * k) / top;
  return x;
}
function level(x, peak = 0.95) {
  const list = Array.isArray(x) ? x : [x];
  let top = 1e-6;
  for (const c of list) for (let i = 0; i < c.length; i += 1) top = Math.max(top, Math.abs(c[i]));
  for (const c of list) {
    for (let i = 0; i < c.length; i += 1) c[i] *= peak / top;
    // Never end on a click
    const n = Math.min(c.length, 900);
    for (let i = 0; i < n; i += 1) c[c.length - 1 - i] *= i / n;
  }
  return x;
}

// Pressure wave of a blast: a hard front, then a pull below normal pressure
function blast(out, at, tau, gain) {
  const start = Math.round(at * RATE);
  const n = Math.min(Math.round(tau * 8 * RATE), out.length - start);
  for (let i = 0; i < n; i += 1) {
    const u = i / RATE / tau;
    out[start + i] += gain * (1 - u) * Math.exp(-u);
  }
}
// Struck object: a sum of ringing tones, each [frequency, gain, decay time]
function strike(out, at, modes, gain = 1) {
  const start = Math.round(at * RATE);
  for (const [f, a, d] of modes) {
    if (f > RATE * 0.45) continue;
    const r = Math.exp(-1 / (d * RATE));
    const w = (TAU * f) / RATE;
    const k = 2 * r * Math.cos(w);
    let y1 = 0;
    let y2 = -(a * gain * Math.sin(w)) / r;
    const n = Math.min(Math.round(d * 7 * RATE), out.length - start);
    for (let i = 0; i < n; i += 1) {
      const y = k * y1 - r * r * y2;
      y2 = y1;
      y1 = y;
      out[start + i] += y;
    }
  }
}
// Falling tone, the weight behind an impact
function thump(out, at, from, to, tau, gain, drop = tau * 0.6) {
  const start = Math.round(at * RATE);
  const n = Math.min(Math.round(tau * 7 * RATE), out.length - start);
  let phase = 0;
  for (let i = 0; i < n; i += 1) {
    const t = i / RATE;
    phase += (TAU * (to + (from - to) * Math.exp(-t / drop))) / RATE;
    out[start + i] += Math.sin(phase) * gain * Math.exp(-t / tau) * Math.min(1, i / 40);
  }
}
function snap(out, at, seconds, freq, gain, type = 'low', q = 0.707) {
  const x = filter(noise(seconds * 5), type, freq, q);
  mix(out, shape(x, decay(seconds)), gain, at);
}
const plate = (f0, count, ring, damp = 0.55) => Array.from({ length: count }, (_, i) => {
  const ratio = 1 + i * 0.62 + i * i * 0.11 + between(-0.12, 0.12);
  return [f0 * ratio, between(0.45, 1) / (1 + i * 0.28), ring * between(0.6, 1.2) / (1 + i * damp)];
});
// A shower of small impacts: lots at first, fewer later
function shower(out, at, seconds, count, make, bunch = 1.8) {
  for (let i = 0; i < count; i += 1) {
    const u = rand() ** bunch;
    make(at + u * seconds, (1 - u) ** 1.2 * between(0.3, 1));
  }
}
const scrap = (out, low, high, ring) => (t, g) => {
  const f = low * (high / low) ** rand();
  strike(out, t, [[f, 1, ring * between(0.2, 1)], [f * between(1.3, 1.7), 0.7, ring * between(0.2, 0.7)], [f * between(2.1, 2.9), 0.5, ring * between(0.1, 0.4)]], g);
};
// Slow random movement between 0 and 1
function wander(seconds, speed) {
  const x = silence(seconds);
  let a = rand();
  let b = rand();
  const step = RATE / speed;
  for (let i = 0; i < x.length; i += 1) {
    const u = (i % step) / step;
    if (i && Math.floor(i / step) !== Math.floor((i - 1) / step)) [a, b] = [b, rand()];
    x[i] = a + (b - a) * u * u * (3 - 2 * u);
  }
  return x;
}
const times = (x, y) => {
  for (let i = 0; i < x.length; i += 1) x[i] *= y[i];
  return x;
};
// Folds the end over the start so that the loop has no seam
function loop(x, fade = 0.25) {
  const one = (c) => {
    const f = Math.round(fade * RATE);
    const n = c.length - f;
    const y = c.slice(0, n);
    for (let i = 0; i < f; i += 1) {
      const u = i / f;
      y[i] = c[i] * Math.sqrt(u) + c[n + i] * Math.sqrt(1 - u);
    }
    return y;
  };
  return Array.isArray(x) ? x.map(one) : one(x);
}
function even(x, rms = 0.2) {
  const list = Array.isArray(x) ? x : [x];
  let sum = 0;
  for (const c of list) for (let i = 0; i < c.length; i += 1) sum += c[i] * c[i];
  const k = rms / Math.sqrt(sum / (list.length * list[0].length) + 1e-9);
  for (const c of list) for (let i = 0; i < c.length; i += 1) c[i] = Math.tanh(c[i] * k * 1.05) / 1.05;
  return x;
}
// Hum of a machine: harmonics [number, gain] whose pitch and strength never quite hold still
function hum(seconds, f, parts, wobble) {
  const out = silence(seconds);
  const bend = wander(seconds, 7);
  const swell = wander(seconds, 4);
  let phase = rand();
  for (let i = 0; i < out.length; i += 1) {
    phase += (f * (1 + (bend[i] - 0.5) * 2 * wobble)) / RATE;
    let y = 0;
    for (const [n, a] of parts) y += Math.sin(TAU * phase * n + n) * a;
    out[i] = y * (0.8 + swell[i] * 0.4);
  }
  return out;
}
const stereo = (make) => [make(0), make(1)];

/* ---------- engines ---------- */

// fire: moment of every ignition in one cycle, split over two exhaust banks
const ENGINES = {
  four: { fire: [[0, 0.5], [0.25, 0.75]], pipe: 0.0052, back: 0.5, puff: 0.0017, rasp: 0.4, top: 3400, body: [[165, 7], [520, 4], [1350, 4]], uneven: 0.09 },
  six: { fire: [[0, 1 / 3, 2 / 3], [1 / 6, 0.5, 5 / 6]], pipe: 0.0066, back: 0.55, puff: 0.0019, rasp: 0.34, top: 2900, body: [[125, 8], [430, 5], [1050, 3]], uneven: 0.08 },
  // Cross-plane order: each bank fires at odd intervals, which gives the burble
  v8: { fire: [[0, 0.375, 0.625, 0.75], [0.125, 0.25, 0.5, 0.875]], pipe: 0.0081, back: 0.62, puff: 0.0022, rasp: 0.38, top: 2700, body: [[88, 8], [260, 5], [880, 4]], uneven: 0.12 },
  race: { fire: [[0, 0.25, 0.5, 0.75], [0.125, 0.375, 0.625, 0.875]], pipe: 0.0043, back: 0.5, puff: 0.0012, rasp: 0.5, top: 5200, body: [[210, 6], [760, 6], [2100, 5]], uneven: 0.06 },
};

function engine(type, rpm) {
  const e = ENGINES[type];
  const cycle = 120 / rpm;
  const cycles = Math.max(3, Math.round(1.5 / cycle));
  const n = Math.round(cycles * cycle * RATE);
  const hiss = Float32Array.from({ length: n }, () => rand() * 2 - 1);
  const out = new Float32Array(n * 2);
  const tau = e.puff * (0.75 + 0.5 * Math.min(1, 1800 / rpm));
  e.fire.forEach((moments, bank) => {
    const x = new Float32Array(n * 2);
    const strength = moments.map(() => 1 + between(-1, 1) * e.uneven);
    for (let c = 0; c < cycles; c += 1) {
      moments.forEach((m, k) => {
        const slip = between(-1, 1) * 0.004;
        const power = strength[k] * (1 + between(-1, 1) * 0.09);
        // Written twice: the second lap has settled filters and loops without a seam
        for (const lap of [0, n]) {
          const start = Math.max(0, Math.round(((c + m + slip) / cycles) * n) + lap);
          const len = Math.round(tau * 9 * RATE);
          for (let i = 0; i < len && start + i < x.length; i += 1) {
            const u = i / RATE / tau;
            const push = u * Math.exp(1 - u);
            const pull = (u / 3.2) * Math.exp(1 - u / 3.2);
            x[start + i] += power * (push * (1 + hiss[(start + i) % n] * e.rasp) - pull * 0.42);
          }
        }
      });
    }
    // Exhaust pipe: every pulse comes back inverted and duller
    const d = Math.round(e.pipe * (bank ? 1.13 : 1) * RATE);
    let dull = 0;
    for (let i = d; i < x.length; i += 1) {
      dull += (x[i - d] - dull) * 0.55;
      x[i] -= dull * e.back;
    }
    mix(out, x, bank ? 0.82 : 1);
  });
  // Valves, chain and intake air
  const air = filter(Float32Array.from({ length: n * 2 }, (_, i) => hiss[i % n]), 'band', 700 + rpm * 0.12, 0.8);
  mix(out, air, 0.16 + rpm / 26000);
  const ticks = e.fire.flat().length * cycles;
  for (let i = 0; i < ticks * 2; i += 1) {
    const f = 2600 + ((i * 7919) % 11) * 190;
    strike(out, ((i + 0.37) * n) / ticks / RATE, [[f, 0.05, 0.0016], [f * 1.6, 0.035, 0.001]]);
  }
  for (const [f, g] of e.body) filter(out, 'peak', f, 1.1, g);
  filter(out, 'peak', 330, 0.7, 5);
  filter(out, 'low', e.top + rpm * 0.35, 0.7);
  filter(out, 'high', 78, 0.7);
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  for (let i = 0; i < out.length; i += 1) out[i] /= top;
  return even(drive(out, 1.9).slice(n), 0.22);
}

/* ---------- impacts and weapons ---------- */

function explosion(k) {
  const long = 1.4 + k * 1.1;
  const deep = silence(long);
  thump(deep, 0, 118, 38, 0.24 * k + 0.06, 0.62, 0.1);
  blast(deep, 0, 0.0032 * k, 1.5);
  return level(stereo(() => {
    const out = silence(long);
    mix(out, deep);
    snap(out, 0, 0.018, 9000, 1.5);
    mix(out, shape(filter(noise(long), 'low', (t) => 420 + 6500 * Math.exp(-t / (0.13 * k)), 0.8), (t) => Math.min(1, t / 0.004) * Math.exp(-t / (0.27 * k))), 2.6);
    const roll = wander(long, 11);
    mix(out, shape(filter(filter(brown(long), 'low', 420), 'high', 65), (t) => (0.35 + roll[Math.min(roll.length - 1, Math.floor(t * RATE))]) * Math.exp(-t / (0.62 * k))), 1.3);
    // Burning gas crackles while it rises
    const gate = noise(long);
    const fizz = filter(noise(long), 'high', 1100);
    for (let i = 0; i < fizz.length; i += 1) if (gate[i] < 0.93) fizz[i] = 0;
    mix(out, shape(filter(fizz, 'low', 6200), decay(0.42 * k)), 1.4);
    filter(out, 'high', 42);
    drive(out, 2.1);
    // Dirt and scrap come down again
    shower(out, 0.28, long - 0.5, 70 * k, (t, g) => snap(out, t, between(0.002, 0.008), between(900, 3800), g * 0.1), 1.2);
    shower(out, 0.35, long - 0.7, 10 * k, (t, g) => scrap(out, 420, 2600, 0.05)(t, g * 0.09), 1.1);
    return out;
  }));
}

function crash(size) {
  const out = silence(0.55 + size * 0.95);
  thump(out, 0, 125, 41, 0.05 + size * 0.06, 1.1);
  blast(out, 0, 0.0045, 0.8);
  snap(out, 0, 0.045, 320, 1.4);
  strike(out, 0.002, plate(between(105, 150), 8, 0.12 + size * 0.09, 0.3), 0.3);
  // Sheet metal folds in many small jumps
  shower(out, 0.004, 0.16 + size * 0.34, 18 + size * 62, scrap(out, 230, 4600, 0.035), 1.7);
  const tear = filter(noise(out.length / RATE), 'band', (t) => 2700 * Math.exp(-t / 0.4) + 500, 1.1);
  const grab = wander(out.length / RATE, 130);
  mix(out, shape(times(tear, grab), decay(0.05 + size * 0.1)), 0.9 * size);
  drive(out, 1.7);
  if (size > 0.6) shower(out, 0.3, out.length / RATE - 0.45, 12, (t, g) => scrap(out, 700, 3600, 0.05)(t, g * 0.12), 1.2);
  return level(filter(out, 'high', 38));
}

function sheetFall(out, at, gain, f0) {
  strike(out, at, plate(f0, 9, 0.16, 0.25), gain * 0.4);
  snap(out, at, 0.004, 5200, gain * 0.5);
  shower(out, at, 0.05, 7, (t, g) => scrap(out, 500, 3800, 0.03)(t, g * gain * 0.35));
}

function woodCrack(out, at, gain) {
  snap(out, at, between(0.002, 0.005), between(2400, 5200), gain);
  const f = between(260, 620);
  strike(out, at, [[f, 0.8, 0.028], [f * 1.7, 0.6, 0.02], [f * 2.6, 0.5, 0.014], [f * 4.1, 0.3, 0.008]], gain * 0.7);
}

// Horn: several reeds, a slow start and the honk of the bell
function horn(seconds, notes) {
  const out = silence(seconds);
  for (const f of notes) {
    let phase = rand();
    const x = silence(seconds);
    for (let i = 0; i < x.length; i += 1) {
      const t = i / RATE;
      const pitch = f * (0.94 + 0.06 * Math.min(1, t / 0.07)) * (1 + 0.003 * Math.sin(t * 31 + f)) * (t > seconds - 0.12 ? 0.985 : 1);
      phase = (phase + pitch / RATE) % 1;
      x[i] = (phase < 0.38 ? 1 - phase * 1.5 : -0.55 + phase * 0.3) + (rand() - 0.5) * 0.12;
    }
    mix(out, x, 1 / notes.length);
  }
  filter(out, 'peak', 950, 1.2, 9);
  filter(out, 'peak', 2300, 1.4, 6);
  filter(out, 'low', 4300);
  filter(out, 'high', 210);
  shape(out, (t) => Math.min(1, t / 0.028) * Math.min(1, (seconds - t) / 0.11));
  return drive(out, 1.5);
}

// A crowd is many throats: each a buzzing voice through two vowel resonances
function crowd(seconds, voices, { from, to, open, swell }) {
  return stereo(() => {
    const out = silence(seconds);
    for (let v = 0; v < voices; v += 1) {
      const x = silence(seconds);
      const base = between(150, 390);
      const late = between(0, 0.35);
      const sway = between(3.5, 6.5);
      let phase = rand();
      for (let i = 0; i < x.length; i += 1) {
        const t = i / RATE;
        const f = base * (from + (to - from) * Math.min(1, t / seconds)) * (1 + 0.02 * Math.sin(t * sway * TAU + v));
        phase = (phase + f / RATE) % 1;
        x[i] = ((1 - phase) ** 3 - 0.25) * Math.max(0, Math.min(1, (t - late) / 0.12)) + (rand() - 0.5) * 0.1;
      }
      const a = filter(x.slice(), 'band', open[0] * between(0.85, 1.15), 5);
      const b = filter(x, 'band', open[1] * between(0.9, 1.12), 7);
      mix(out, a, 1);
      mix(out, b, 0.55);
    }
    const breath = filter(pink(seconds), 'band', 1300, 0.6);
    mix(out, breath, voices * 0.05);
    return shape(out, swell);
  });
}
const claps = (out, seconds, count, gain) => shower(out, 0.1, seconds - 0.4, count, (t) => snap(out, t, 0.006, between(900, 1700), gain * between(0.4, 1), 'band', 1.4), 1.1);

const latch = (out, at, f, gain) => {
  snap(out, at, 0.0025, 6000, gain * 0.8);
  strike(out, at, plate(f, 6, 0.024, 0.4), gain * 0.6);
};
function beep(out, at, f, seconds, gain) {
  const start = Math.round(at * RATE);
  for (let i = 0; i < seconds * RATE; i += 1) {
    const t = i / RATE;
    const s = Math.sin(TAU * f * t);
    out[start + i] += Math.tanh(s * 2.4) * gain * Math.min(1, t / 0.003, (seconds - t) / 0.006);
  }
}

/* ---------- the sounds ---------- */

const SOUNDS = {
  shot() {
    const out = silence(0.5);
    blast(out, 0, between(0.0005, 0.0007), 1.5);
    blast(out, 0.0004, between(0.0016, 0.0022), 1);
    snap(out, 0, 0.011, 8800, 1.9);
    thump(out, 0, 230, 88, 0.026, 0.75, 0.012);
    mix(out, shape(filter(noise(0.4), 'low', (t) => 520 + 4200 * Math.exp(-t / 0.028)), decay(0.038)), 1.7);
    filter(out, 'high', 95);
    drive(out, 2.6);
    // Bolt slams forward, then the shot returns from the surroundings
    latch(out, 0.021 + rand() * 0.006, between(1500, 2100), 0.13);
    mix(out, shape(filter(noise(0.42), 'band', 820, 0.6), decay(0.1)), 0.45, 0.03);
    return level(out);
  },
  hit() {
    const out = silence(0.4);
    snap(out, 0, 0.0014, 9500, 1.1, 'high');
    strike(out, 0, plate(between(430, 980), 8, 0.075, 0.42), 0.55);
    thump(out, 0, 230, 92, 0.028, 0.7);
    snap(out, 0, 0.012, 2600, 0.5);
    shower(out, 0.01, 0.12, 5, scrap(out, 1800, 6500, 0.012));
    return level(drive(out, 1.6));
  },
  ricochet() {
    const out = silence(0.75);
    const f0 = between(3600, 5400);
    const f1 = f0 * between(0.32, 0.5);
    const glide = (t) => f1 + (f0 - f1) * Math.exp(-t / 0.2);
    let phase = 0;
    const whine = silence(0.75);
    for (let i = 0; i < whine.length; i += 1) {
      const t = i / RATE;
      phase += (TAU * glide(t) * (1 + 0.012 * Math.sin(t * 190))) / RATE;
      whine[i] = Math.sin(phase);
    }
    mix(out, shape(whine, (t) => Math.min(1, t / 0.006) * Math.exp(-t / 0.13)), 0.42);
    mix(out, shape(filter(noise(0.75), 'band', glide, 14), (t) => Math.min(1, t / 0.004) * Math.exp(-t / 0.15)), 3);
    snap(out, 0, 0.0016, 9000, 0.7, 'high');
    return level(out);
  },
  dirt() {
    const out = silence(0.35);
    thump(out, 0, 190, 90, 0.012, 0.35);
    snap(out, 0, 0.02, 2400, 1.5);
    shower(out, 0.01, 0.24, 26, (t, g) => snap(out, t, 0.0015, between(1500, 5200), g * 0.35), 1.6);
    return level(out);
  },
  // Mud against the windscreen: wet slaps in quick succession, then drops
  splash() {
    const out = silence(1);
    const slap = (at, size, g) => {
      thump(out, at, 150 * size, 58, 0.03, 0.55 * g);
      mix(out, shape(filter(noise(0.16), 'band', (t) => 420 + 1900 * size * Math.exp(-t / 0.03), 1.1), (t) => Math.min(1, t / 0.003) * Math.exp(-t / 0.045)), 1.5 * g, at);
    };
    for (let i = 0; i < 9; i += 1) slap(i * 0.042 + rand() * 0.02, between(0.7, 1.3), i === 0 ? 1 : between(0.35, 0.85));
    shower(out, 0.12, 0.7, 34, (t, g) => mix(out, shape(filter(noise(0.03), 'band', between(900, 3400), 2.4), decay(0.007)), g * 0.4, t), 1.4);
    return level(drive(out, 1.3));
  },
  drum() {
    const out = silence(1.1);
    snap(out, 0, 0.002, 7000, 0.8);
    strike(out, 0, [[91, 1, 0.3], [148, 0.9, 0.26], [217, 0.8, 0.22], [305, 0.6, 0.18], [432, 0.5, 0.15], [628, 0.4, 0.1], [917, 0.35, 0.07], [1380, 0.3, 0.045]].map(([f, a, d]) => [f * between(0.97, 1.03), a, d]), 0.6);
    return level(drive(out, 1.4));
  },
  crash: () => crash(1),
  bump: () => crash(0.3),
  glass() {
    const out = silence(1.1);
    snap(out, 0, 0.007, 3200, 1, 'high');
    shower(out, 0, 0.12, 26, scrap(out, 2600, 9500, 0.02), 1.4);
    shower(out, 0.05, 0.8, 42, (t, g) => scrap(out, 3300, 10500, 0.06)(t, g * 0.5), 1.8);
    return level(out);
  },
  wood() {
    const out = silence(0.8);
    thump(out, 0, 130, 54, 0.055, 1);
    strike(out, 0, [[168, 0.9, 0.05], [262, 0.8, 0.042], [417, 0.6, 0.03], [655, 0.5, 0.02], [980, 0.35, 0.012]], 0.7);
    for (const t of [0, 0.014, 0.034, 0.07]) woodCrack(out, t + rand() * 0.008, 0.7 - t * 5);
    shower(out, 0.08, 0.5, 9, (t, g) => woodCrack(out, t, g * 0.16));
    return level(drive(out, 1.4));
  },
  stone() {
    const out = silence(0.8);
    thump(out, 0, 135, 58, 0.045, 0.75);
    snap(out, 0, 0.026, 3400, 2);
    for (const t of [0.012, 0.03]) snap(out, t, 0.008, 2200, 0.9);
    strike(out, 0, [[620, 0.3, 0.012], [1130, 0.25, 0.009], [1870, 0.2, 0.006]], 0.6);
    drive(out, 1.6);
    shower(out, 0.03, 0.6, 40, (t, g) => snap(out, t, 0.0022, between(1200, 4500), g * 0.5), 1.7);
    return level(out);
  },
  rubber() {
    const out = silence(0.55);
    thump(out, 0, 150, 66, 0.075, 1.1);
    thump(out, 0.05, 118, 72, 0.06, 0.5);
    snap(out, 0, 0.03, 1100, 1.4);
    return level(out);
  },
  snow() {
    const out = silence(0.7);
    thump(out, 0, 120, 60, 0.045, 0.45);
    mix(out, shape(filter(noise(0.7), 'low', (t) => 700 + 2300 * Math.exp(-t / 0.08)), decay(0.1)), 1.8);
    shower(out, 0.01, 0.4, 60, (t, g) => snap(out, t, 0.0016, between(2200, 5000), g * 0.16));
    return level(out);
  },
  explode: () => explosion(1.15),
  boom: () => explosion(0.62),
  pop() {
    const out = silence(0.4);
    blast(out, 0, between(0.0026, 0.0036), 1.2);
    snap(out, 0, 0.016, 1900, 1);
    strike(out, 0, [[96, 0.8, 0.05], [193, 0.7, 0.04], [291, 0.5, 0.03], [420, 0.35, 0.02]], 0.6);
    return level(drive(out, 2.2));
  },
  launch() {
    const out = silence(1.7);
    blast(out, 0, 0.004, 1);
    thump(out, 0, 120, 48, 0.07, 0.8);
    const jet = filter(noise(1.7), 'low', (t) => 900 + 5200 * Math.min(1, t / 0.05) * Math.exp(-t / 0.42), 0.8);
    // Rocket exhaust tears the air: sharp peaks on one side only
    for (let i = 0; i < jet.length; i += 1) jet[i] = jet[i] > 0 ? jet[i] * 1.8 : jet[i] * 0.7;
    mix(out, shape(jet, (t) => Math.min(1, t / 0.018) * Math.exp(-t / 0.38)), 1.5);
    mix(out, shape(filter(brown(1.7), 'low', 190), (t) => Math.min(1, t / 0.03) * Math.exp(-t / 0.4)), 1.5);
    return level(drive(filter(out, 'high', 50), 1.8));
  },
  smash() {
    const out = silence(0.95);
    thump(out, 0, 150, 70, 0.035, 0.8);
    for (let i = 0; i < 6; i += 1) woodCrack(out, i * 0.011 + rand() * 0.01, 0.8 - i * 0.08);
    shower(out, 0.06, 0.7, 18, (t, g) => woodCrack(out, t, g * 0.3), 1.5);
    return level(drive(out, 1.4));
  },
  land() {
    const out = silence(0.75);
    thump(out, 0, 125, 52, 0.06, 0.95);
    snap(out, 0, 0.034, 900, 1.6);
    strike(out, 0.03, plate(230, 6, 0.045, 0.4), 0.6);
    strike(out, 0.085, plate(290, 5, 0.03, 0.4), 0.35);
    shower(out, 0.03, 0.35, 11, (t, g) => scrap(out, 600, 3200, 0.02)(t, g * 0.2));
    shower(out, 0, 0.3, 30, (t, g) => snap(out, t, 0.002, between(1000, 3600), g * 0.2));
    return level(drive(out, 1.5));
  },
  mine() {
    const out = silence(0.55);
    latch(out, 0, 620, 0.9);
    thump(out, 0.035, 140, 66, 0.035, 0.9);
    snap(out, 0.035, 0.016, 1300, 0.6);
    for (const t of [0.2, 0.33]) beep(out, t, 2850, 0.055, 0.2);
    return level(out);
  },
  // A part tears off, falls and bounces
  part() {
    const out = silence(1.5);
    const grab = wander(0.3, 170);
    mix(out, shape(times(filter(noise(0.3), 'band', (t) => 1500 + 2600 * t / 0.3, 2.2), grab), (t) => Math.min(1, t / 0.01) * Math.exp(-t / 0.09)), 2.6);
    sheetFall(out, 0.02, 1, between(190, 260));
    const f = between(240, 330);
    let gap = between(0.3, 0.36);
    let t = 0.1 + gap;
    for (let g = 0.75; g > 0.08; g *= 0.58) {
      sheetFall(out, t, g, f * between(0.96, 1.05));
      gap *= 0.62;
      t += gap;
    }
    return level(drive(out, 1.3));
  },
  zap() {
    const out = silence(0.32);
    const x = filter(noise(0.32), 'high', 2400);
    let on = 0;
    for (let i = 0; i < x.length; i += 1) {
      if (i % 90 === 0) on = rand() < 0.42 ? between(0.4, 1) : 0;
      x[i] *= on;
    }
    mix(out, shape(x, decay(0.075)), 1.4);
    shower(out, 0, 0.2, 7, (t, g) => blast(out, t, 0.0004, g));
    return level(out);
  },
  alarm() {
    const out = silence(0.4);
    for (const t of [0, 0.14]) beep(out, t, 1180, 0.09, 0.6);
    filter(out, 'band', 1500, 0.7);
    return level(out);
  },
  ammo() {
    const out = silence(0.5);
    mix(out, shape(filter(noise(0.09), 'band', 3000, 1.2), (t) => Math.sin((t / 0.09) * Math.PI)), 0.5);
    latch(out, 0.085, 980, 0.8);
    latch(out, 0.2, 760, 1);
    shower(out, 0.21, 0.12, 5, (t, g) => scrap(out, 2200, 5600, 0.02)(t, g * 0.25));
    return level(out);
  },
  repair() {
    const out = silence(0.6);
    for (let i = 0; i < 8; i += 1) latch(out, i * 0.034 + rand() * 0.004, 1900 + i * 25, 0.4);
    latch(out, 0.33, 520, 1);
    return level(out);
  },
  turbo() {
    const out = silence(0.7);
    latch(out, 0, 1300, 0.4);
    mix(out, shape(filter(noise(0.7), 'high', (t) => 1400 + 3600 * Math.min(1, t / 0.2)), (t) => Math.min(1, t / 0.012) * Math.exp(-t / 0.15)), 1);
    return level(out);
  },
  missile() {
    const out = silence(0.6);
    latch(out, 0, 340, 0.9);
    thump(out, 0.02, 150, 78, 0.05, 0.6);
    latch(out, 0.19, 560, 1);
    return level(out);
  },
  mines() {
    const out = silence(0.5);
    for (const t of [0, 0.09, 0.17]) latch(out, t, between(520, 700), 0.8);
    beep(out, 0.29, 2850, 0.05, 0.16);
    return level(out);
  },
  cash() {
    const out = silence(1.1);
    latch(out, 0, 700, 0.6);
    // Drawer bell, then coins on coins
    strike(out, 0.055, [[2093, 1, 0.3], [4216, 0.6, 0.2], [5510, 0.4, 0.13], [7920, 0.25, 0.08]], 0.28);
    shower(out, 0.07, 0.5, 13, (t, g) => {
      const f = between(3100, 5200);
      strike(out, t, [[f, 1, 0.055], [f * 1.38, 0.8, 0.045], [f * 1.94, 0.6, 0.03], [f * 2.46, 0.4, 0.02]], g * 0.3);
    }, 1.3);
    return level(out);
  },
  click() {
    const out = silence(0.12);
    snap(out, 0, 0.0012, 5200, 0.7);
    strike(out, 0, [[1850, 0.7, 0.004], [3150, 0.5, 0.003], [420, 0.8, 0.008]], 0.7);
    snap(out, 0.042, 0.001, 6500, 0.35);
    strike(out, 0.042, [[2300, 0.5, 0.003]], 0.4);
    return level(out);
  },
  deny() {
    const out = silence(0.4);
    for (const t of [0, 0.12]) {
      strike(out, t, [[122, 1, 0.045], [187, 0.7, 0.035], [305, 0.4, 0.02]], 0.8);
      snap(out, t, 0.006, 900, 0.7);
    }
    return level(out);
  },
  count() {
    const out = silence(0.34);
    beep(out, 0, 523, 0.24, 0.8);
    filter(out, 'peak', 1600, 1, 6);
    return level(filter(filter(out, 'high', 320), 'low', 4200));
  },
  go: () => level(horn(1.05, [311, 370, 466])),
  lap() {
    const out = silence(2);
    for (const [t, g] of [[0, 1], [0.2, 0.85]]) {
      strike(out, t, [[0.5, 0.5, 1.2], [1, 1, 0.8], [1.19, 0.7, 0.6], [1.5, 0.5, 0.5], [2.01, 0.7, 0.36], [2.66, 0.4, 0.2], [3.02, 0.35, 0.15], [4.17, 0.25, 0.08]].map(([k, a, d]) => [k * 1040, a, d]), g * 0.4);
      snap(out, t, 0.002, 7000, g * 0.4);
    }
    return level(out);
  },
  win() {
    const [l, r] = crowd(3.8, 26, { from: 1.05, to: 1, open: [820, 1350], swell: (t) => Math.min(1, t / 0.35) * Math.min(1, (3.8 - t) / 1.6) });
    level([l, r], 0.62);
    for (const c of [l, r]) claps(c, 3.6, 210, 0.16);
    for (const [t, d] of [[0.15, 0.28], [0.52, 0.28], [0.89, 0.95]]) {
      const h = horn(d, [370, 466, 554]);
      mix(l, h, 0.34, t);
      mix(r, h, 0.28, t);
    }
    return level([l, r]);
  },
  lose: () => level(crowd(2.1, 20, { from: 1.05, to: 0.72, open: [520, 920], swell: (t) => Math.min(1, t / 0.18) * Math.min(1, (2.1 - t) / 1.1) }), 0.7),
  weld() {
    const out = silence(1.7);
    const x = filter(filter(noise(1.7), 'high', 800), 'peak', 3600, 0.9, 8);
    const gate = wander(1.7, 60);
    for (let i = 0; i < x.length; i += 1) x[i] *= (0.25 + Math.abs(Math.sin((Math.PI * 100 * i) / RATE)) ** 2) * (gate[i] > 0.18 ? 1 : 0.15);
    mix(out, shape(x, (t) => Math.min(1, t / 0.02) * (t > 1.5 ? 0 : 1)), 0.45);
    shower(out, 0, 1.5, 150, (t, g) => blast(out, t, between(0.0002, 0.0008), g * 0.9), 1);
    shower(out, 0.2, 1.4, 16, (t, g) => scrap(out, 3000, 7000, 0.012)(t, g * 0.2), 1);
    return level(out);
  },
  ratchet() {
    const out = silence(1.85);
    for (let k = 0; k < 4; k += 1) {
      const at = k * 0.42;
      const whine = silence(0.36);
      let phase = 0;
      for (let i = 0; i < whine.length; i += 1) {
        const t = i / RATE;
        phase = (phase + (150 + 130 * Math.min(1, t / 0.08)) / RATE) % 1;
        whine[i] = phase * 2 - 1;
      }
      mix(out, shape(filter(whine, 'band', 1250, 0.9), (t) => Math.min(1, t / 0.03) * Math.min(1, (0.36 - t) / 0.05)), 0.5, at);
      mix(out, shape(filter(noise(0.42), 'high', 1900), (t) => (t < 0.32 ? 0.35 : 0.8 * Math.exp(-(t - 0.32) / 0.03)) * Math.min(1, t / 0.02)), 0.4, at);
      for (let i = 0; i < 9; i += 1) {
        const t = at + 0.05 + i * 0.031;
        strike(out, t, plate(between(740, 820), 6, 0.018, 0.35), 0.5);
        snap(out, t, 0.003, 4200, 0.6);
      }
    }
    return level(drive(out, 1.5));
  },
  // Solenoid, then the starter grinds against the compression of one cylinder after the other
  starter() {
    const out = silence(1);
    latch(out, 0, 260, 0.75);
    thump(out, 0, 130, 80, 0.02, 0.3);
    const from = 0.045;
    const to = 0.62;
    const beat = 0.112;
    const x = silence(1);
    const air = noise(1);
    let phase = 0;
    for (let i = 0; i < x.length; i += 1) {
      const t = i / RATE - from;
      if (t < 0) continue;
      const push = 0.5 - 0.5 * Math.cos((TAU * t) / beat); // 1 where the piston resists
      const over = Math.max(0, i / RATE - to);
      // Once the engine fires, the pinion lets go and runs out
      const f = over ? 520 * Math.exp(-over / 0.16) + 130 : (235 - 70 * push) * Math.min(1, 0.45 + t / 0.05);
      phase = (phase + f / RATE) % 1;
      const gain = Math.min(1, t / 0.012) * (over ? 0.4 * Math.exp(-over / 0.075) : 0.62 + 0.38 * push);
      x[i] = ((phase * 2 - 1) * 0.5 + (phase < 0.3 ? 0.35 : -0.15) + air[i] * (0.6 + 0.5 * push)) * gain;
    }
    filter(x, 'peak', 720, 1.3, 9);
    filter(x, 'peak', 1850, 1.6, 7);
    filter(filter(x, 'low', 3600), 'high', 170);
    mix(out, drive(x, 1.6), 0.6);
    for (let t = from + beat / 2; t < to; t += beat) {
      thump(out, t, 92, 58, 0.026, 0.55);
      snap(out, t, 0.016, 700, 0.4);
    }
    return level(drive(out, 1.3));
  },
  // A tyre rolls onto the steel turntable
  plate() {
    const out = silence(0.7);
    thump(out, 0, 118, 66, 0.042, 0.6);
    snap(out, 0, 0.02, 900, 1.5);
    strike(out, 0.004, [[84, 0.4, 0.1], [131, 0.55, 0.1], [187, 0.7, 0.085], [274, 0.7, 0.07], [421, 0.6, 0.05], [655, 0.4, 0.034], [980, 0.25, 0.02]].map(([f, a, d]) => [f * between(0.95, 1.05), a, d]), 0.42);
    // The plate rattles in its bearing
    for (let t = between(0.03, 0.045), g = 0.2; g > 0.03; g *= 0.6) {
      strike(out, t, plate(between(300, 360), 5, 0.02, 0.4), g);
      snap(out, t, 0.004, 1800, g);
      t += between(0.026, 0.044);
    }
    return level(filter(out, 'low', 4200));
  },
  // Shutter or hoist reaches its stop, and the slats shiver
  clank() {
    const out = silence(0.8);
    thump(out, 0, 105, 60, 0.045, 0.5);
    snap(out, 0, 0.016, 1500, 1.3);
    strike(out, 0, plate(between(205, 235), 10, 0.08, 0.3), 0.5);
    shower(out, 0.015, 0.34, 22, (t, g) => scrap(out, 420, 2400, 0.024)(t, g * 0.28), 1.6);
    return level(filter(drive(out, 1.3), 'low', 5200));
  },
  handbrake() {
    const out = silence(0.42);
    for (let i = 0; i < 6; i += 1) {
      const t = 0.01 + i * 0.034 + rand() * 0.004;
      snap(out, t, 0.0014, 4800, 0.4);
      strike(out, t, [[1240 + i * 40, 0.6, 0.006], [2380, 0.4, 0.004], [540, 0.5, 0.009]], 0.5 + i * 0.05);
    }
    thump(out, 0.23, 170, 95, 0.02, 0.4);
    snap(out, 0.23, 0.008, 1100, 0.4);
    return level(out);
  },

  /* ----- loops ----- */

  // Every part of a machine is brought to the same strength first, so that the numbers below are its real share.
  // Roller shutter: chain motor, slats running over the drum, the whole curtain rustling
  shutter() {
    const long = 2.65;
    const beat = 0.08;
    const x = even(filter(hum(long, 100, [[1, 0.5], [2, 0.34], [3, 0.12], [4, 0.08]], 0.006), 'low', 520), 0.055);
    mix(x, even(times(filter(noise(long), 'band', 640, 7), wander(long, 9).map((v) => 0.5 + v * 0.6))), 0.34);
    const rustle = filter(filter(noise(long), 'band', 1500, 0.55), 'low', 4200);
    for (let i = 0; i < rustle.length; i += 1) rustle[i] *= 0.3 + 0.7 * Math.exp(-(((i / RATE) % beat) / beat) * 3.2);
    mix(x, even(times(rustle, wander(long, 5).map((v) => 0.6 + v * 0.7))), 0.6);
    const slats = silence(long);
    for (let t = 0.002; t < long - 0.05; t += beat) {
      const at = t + rand() * 0.012;
      const g = between(0.35, 1);
      strike(slats, at, plate(between(330, 460), 7, 0.02, 0.4), g);
      snap(slats, at, 0.006, 2600, g);
    }
    mix(x, even(slats), 0.75);
    return even(loop(x));
  },
  // Hydraulic power pack: motor, gear pump, oil rushing through the hose
  hoist() {
    const long = 2.45;
    const x = even(hum(long, 100, [[1, 0.5], [2, 0.4], [3, 0.16]], 0.005), 0.07);
    mix(x, even(filter(hum(long, 318, [[1, 0.5], [2, 0.36], [3, 0.24], [4, 0.14]], 0.014), 'low', 1500)), 0.3);
    mix(x, even(times(filter(noise(long), 'band', 820, 0.9), wander(long, 24).map((v) => 0.6 + v * 0.6))), 0.7);
    mix(x, even(filter(filter(noise(long), 'high', 1900), 'low', 5200)), 0.22);
    return even(loop(x));
  },
  // Turntable: a heavy plate on rollers, pulled by a small geared motor
  table() {
    const long = 3.3;
    const x = even(times(filter(filter(brown(long), 'low', 300), 'high', 75), wander(long, 6).map((v) => 0.7 + v * 0.6)), 0.13);
    mix(x, even(times(filter(noise(long), 'band', 430, 4), wander(long, 11).map((v) => 0.5 + v * 0.6))), 0.5);
    mix(x, even(filter(noise(long), 'band', 1250, 1)), 0.16);
    // Rollers pass the joints in the rail
    for (let t = 0.05; t < long - 0.1; t += 0.43) {
      thump(x, t + rand() * 0.02, 105, 74, 0.03, 0.2);
      snap(x, t + rand() * 0.02, 0.01, 900, 0.3);
    }
    return even(loop(x), 0.18);
  },

  gravel() {
    const x = filter(filter(pink(2.5), 'low', 1100), 'high', 170);
    shower(x, 0, 2.45, 620, (t, g) => snap(x, t, between(0.0008, 0.003), between(900, 5200), g * 0.55), 1);
    return even(loop(x));
  },
  asphalt() {
    const x = filter(filter(pink(2.2), 'peak', 820, 0.8, 9), 'low', 3200);
    return even(loop(times(x, wander(2.2, 26).map((v) => 0.75 + v * 0.4))));
  },
  wet() {
    const x = filter(noise(2.4), 'band', 1500, 0.5);
    times(x, wander(2.4, 34).map((v) => 0.3 + v));
    // Drops and bubbles
    shower(x, 0, 2.3, 150, (t, g) => thump(x, t, between(700, 1500), between(300, 600), 0.012, g * 0.45), 1);
    return even(loop(x));
  },
  frost() {
    const x = filter(noise(2.3), 'band', 3000, 0.7);
    for (let i = 0; i < x.length; i += 1) x[i] *= 0.3;
    shower(x, 0, 2.25, 480, (t, g) => snap(x, t, between(0.001, 0.004), between(1800, 6000), g * 0.6, 'band', 1.2), 1);
    return even(loop(x));
  },
  skid() {
    const x = filter(noise(2.1), 'band', 1100, 0.7);
    times(x, wander(2.1, 48).map((v) => 0.35 + v));
    shower(x, 0, 2, 320, (t, g) => snap(x, t, 0.002, between(1600, 5200), g * 0.5), 1);
    return even(loop(x));
  },
  squeal() {
    const out = silence(2);
    for (const f of [870, 1130, 1420]) {
      const bend = wander(2, 13);
      const wave = silence(2);
      let phase = 0;
      for (let i = 0; i < wave.length; i += 1) {
        phase += (TAU * f * (0.95 + bend[i] * 0.1)) / RATE;
        wave[i] = Math.tanh(Math.sin(phase) * 2);
      }
      mix(out, times(wave, wander(2, 21)), 0.4);
    }
    mix(out, filter(noise(2), 'band', 1700, 1), 0.5);
    return even(loop(out));
  },
  jet() {
    const x = filter(noise(2), 'band', 950, 0.5);
    mix(x, filter(filter(brown(2), 'low', 340), 'high', 90), 0.35);
    for (let i = 0; i < x.length; i += 1) x[i] = x[i] > 0 ? x[i] * 1.6 : x[i] * 0.8;
    const whine = silence(2);
    let phase = 0;
    for (let i = 0; i < whine.length; i += 1) whine[i] = Math.sin((phase += (TAU * (3150 + 20 * Math.sin(i / 900))) / RATE));
    return even(loop(mix(x, whine, 0.05)));
  },
  rocket() {
    const x = filter(noise(1.9), 'low', 3400);
    for (let i = 0; i < x.length; i += 1) x[i] = x[i] > 0 ? x[i] * 1.8 : x[i] * 0.7;
    times(x, wander(1.9, 70).map((v) => 0.6 + v * 0.7));
    return even(loop(mix(x, filter(filter(brown(1.9), 'low', 300), 'high', 80), 0.5)));
  },
  fire() {
    const x = filter(filter(brown(3.2), 'low', 520), 'high', 110);
    times(x, wander(3.2, 7).map((v) => 0.16 + v * 0.3));
    mix(x, filter(noise(3.2), 'band', 1100, 0.5), 0.07);
    // Snapping embers come in clusters
    for (let k = 0; k < 30; k += 1) shower(x, rand() * 2.9, 0.16, 7, (t, g) => snap(x, t, between(0.0006, 0.003), between(1500, 6500), g * 1.5, 'band', 1), 1.3);
    return even(loop(x));
  },
  steam() {
    const x = filter(filter(noise(2.2), 'high', 2300), 'peak', 5200, 0.8, 6);
    return even(loop(times(x, wander(2.2, 9).map((v) => 0.65 + v * 0.5))));
  },
  rattle() {
    const x = silence(2.4);
    for (let t = 0.02; t < 2.3; t += between(0.03, 0.12)) scrap(x, 420, 3600, 0.02)(t, between(0.15, 0.9));
    mix(x, filter(times(noise(2.4), wander(2.4, 90)), 'band', 2100, 1.6), 0.1);
    return even(loop(x), 0.14);
  },
  wind() {
    return even(loop(stereo(() => {
      const gust = wander(6.5, 0.9);
      const x = filter(brown(6.5), 'band', (t) => 210 + 380 * gust[Math.min(gust.length - 1, Math.floor(t * RATE))], 0.9);
      return times(x, gust.map((v) => 0.35 + v * v));
    }), 0.9));
  },
  rain() {
    return even(loop(stereo(() => {
      const x = filter(filter(noise(4.6), 'high', 900), 'low', 7500);
      for (let i = 0; i < x.length; i += 1) x[i] *= 0.16;
      shower(x, 0, 4.5, 1500, (t, g) => snap(x, t, between(0.0006, 0.002), between(1200, 7000), g * 0.5), 1);
      shower(x, 0, 4.5, 60, (t, g) => thump(x, t, between(900, 1700), between(500, 800), 0.01, g * 0.35), 1);
      return x;
    }), 0.6));
  },
  // Leaves in the wind and a few birds
  forest() {
    return even(loop(stereo((side) => {
      const x = times(filter(noise(8.6), 'band', 2600, 0.5), wander(8.6, 1.3).map((v) => 0.06 + v * 0.16));
      for (let k = 0; k < 7; k += 1) {
        const at = between(0.2, 7.6);
        const f = between(2600, 4600);
        const notes = 2 + Math.floor(rand() * 5);
        const far = between(0.08, 0.26) * (k % 2 === side ? 1 : 0.35);
        for (let n = 0; n < notes; n += 1) {
          const from = Math.round((at + n * between(0.1, 0.13)) * RATE);
          const bend = between(-900, 1100);
          let phase = 0;
          const len = Math.round(between(0.05, 0.09) * RATE);
          for (let i = 0; i < len && from + i < x.length; i += 1) {
            phase += (TAU * (f + bend * (i / len))) / RATE;
            x[from + i] += Math.sin(phase) * Math.sin((i / len) * Math.PI) * far;
          }
        }
      }
      return x;
    }), 0.9));
  },
  arena() {
    const x = crowd(6.2, 16, { from: 0.8, to: 0.8, open: [560, 1100], swell: () => 1 });
    return even(loop(x.map((c) => {
      times(c, wander(6.2, 1.6).map((v) => 0.4 + v));
      claps(c, 6, 130, 0.9);
      return c;
    }), 0.9));
  },
  // Evening air in a big shed: outside wind, a slow ceiling fan, a faint lamp hum
  hall() {
    return even(loop(stereo(() => {
      const x = even(filter(filter(brown(3.6), 'low', 240), 'high', 70), 0.12);
      const fan = filter(noise(3.6), 'band', 420, 0.6);
      for (let i = 0; i < fan.length; i += 1) fan[i] *= 0.4 + 0.6 * (0.5 - 0.5 * Math.cos((TAU * 2 * i) / RATE)) ** 2;
      mix(x, even(fan), 0.5);
      return mix(x, even(hum(3.6, 100, [[1, 0.5], [2, 0.3], [3, 0.1]], 0.004)), 0.12);
    }), 0.6));
  },
};

// Echoes of a place: [first echoes (delay, strength)], tail length, brightness
const PLACES = {
  hall: { early: [[0.011, 0.7], [0.019, 0.6], [0.027, 0.5], [0.041, 0.35]], tail: 0.42, tone: 4200, wet: 0.5 },
  open: { early: [[0.16, 0.5], [0.29, 0.3], [0.47, 0.18]], tail: 0.55, tone: 1600, wet: 0.16 },
  trees: { early: [[0.05, 0.4], [0.083, 0.36], [0.12, 0.3], [0.17, 0.24], [0.23, 0.18]], tail: 0.8, tone: 2400, wet: 0.24 },
  stadium: { early: [[0.09, 0.5], [0.15, 0.45], [0.21, 0.4], [0.32, 0.3]], tail: 1.25, tone: 3000, wet: 0.34 },
};
function echo(place) {
  const { early, tail, tone, wet } = PLACES[place];
  return stereo((side) => {
    const x = silence(tail * 1.7 + 0.2);
    mix(x, shape(filter(noise(tail * 1.7), 'low', tone), decay(tail / 3.2)), wet, 0.012);
    for (const [t, g] of early) mix(x, shape(filter(noise(0.012), 'low', tone * 1.6), decay(0.003)), g * 1.6, t * (side ? 1.07 : 1));
    return x;
  });
}

// Names: 'shot', 'engine/v8/2400', 'echo/hall'. Another variant gives a slightly different take.
export function render(name, variant = 0) {
  reseed(`${name}#${variant}`);
  const [kind, a, b] = name.split('/');
  const made = kind === 'engine' ? engine(a, Number(b)) : kind === 'echo' ? echo(a) : SOUNDS[kind]();
  return Array.isArray(made) ? made : [made];
}
export const SOUND_NAMES = Object.keys(SOUNDS);

// What the band in song.js builds its instruments from
export const KIT = { RATE, between, decay, drive, filter, mix, noise, plate, reseed, shape, silence, snap, strike, thump };

// Inside a worker: answer requests. Import maps do not reach in here, so the address carries the version along.
if (typeof WorkerGlobalScope !== 'undefined' && globalThis instanceof WorkerGlobalScope) {
  let band = null; // asked for once, which also keeps the jobs in their order
  globalThis.onmessage = async ({ data: { key, name, variant } }) => {
    if (name.startsWith('music/')) band ??= import(import.meta.url.replace('synth.js', 'song.js'));
    const channels = name.startsWith('music/') ? (await band).block(name, KIT) : render(name, variant);
    globalThis.postMessage({ key, channels }, channels.map((c) => c.buffer));
  };
}
