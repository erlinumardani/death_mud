// Plays what synth.js renders: one-shots with place and distance, loops, echoes of the surroundings.
// Rendering starts with the page, in a worker, so the first shot already has its sound.
const RATE = 44100;
const VOLUME = 0.8;

// How loud each sound sits in the mix. Every sound is rendered at full scale.
const LOUD = {
  shot: 0.42, hit: 0.4, ricochet: 0.2, dirt: 0.22, drum: 0.45, crash: 0.75, bump: 0.5, glass: 0.34, wood: 0.6, stone: 0.6, rubber: 0.6, snow: 0.6,
  explode: 1.15, boom: 0.95, pop: 0.42, launch: 0.6, smash: 0.6, land: 0.6, mine: 0.4, part: 0.55, zap: 0.24, alarm: 0.1,
  ammo: 0.42, repair: 0.42, turbo: 0.3, missile: 0.5, mines: 0.42, cash: 0.32, click: 0.22, deny: 0.34, count: 0.26, go: 0.36, lap: 0.3,
  win: 0.5, lose: 0.4, weld: 0.3, ratchet: 0.3, starter: 0.13, plate: 0.3, clank: 0.3, handbrake: 0.2, splash: 0.42,
};
// Sounds heard often come in several takes
const TAKES = { shot: 5, hit: 5, ricochet: 4, dirt: 3, crash: 4, bump: 4, glass: 2, wood: 2, stone: 3, rubber: 2, snow: 2, explode: 2, boom: 3, pop: 4, smash: 3, land: 2, part: 3, zap: 3, plate: 3 };
const ENGINE_RPM = [1100, 2400, 4200, 6500];
const LOOPS = ['gravel', 'asphalt', 'wet', 'frost', 'skid', 'squeal', 'jet', 'rocket', 'fire', 'steam', 'rattle', 'wind', 'rain', 'forest', 'arena', 'hall', 'shutter', 'hoist', 'table'];

let ctx = null;
let bus = null;
let muted = false;
let place = 'hall';
const store = new Map(); // key -> { channels, buffer }
const live = {}; // running one-shots per name
let running = 0;

/* ---------- rendering ---------- */

// Renders the jobs [name, variant] in a worker, one after the other
function farm(jobs, spare) {
  const keep = (key, channels) => {
    store.set(key, { channels, buffer: null });
    if (key === `echo/${place}#0`) setPlace(place);
  };
  try {
    const worker = new Worker(import.meta.url.replace('audio.js', 'synth.js'), { type: 'module' });
    let left = jobs.length;
    worker.onmessage = ({ data }) => {
      keep(data.key, data.channels);
      left -= 1;
      if (!left) worker.terminate();
    };
    worker.onerror = () => {
      worker.terminate();
      spare?.(jobs, keep);
    };
    for (const [name, variant] of jobs) worker.postMessage({ key: `${name}#${variant}`, name, variant });
  } catch {
    spare?.(jobs, keep);
  }
}

function renderAll() {
  const jobs = ['click', 'deny', 'cash', 'echo/hall', 'hall', 'starter', 'shutter', 'plate', 'clank', 'handbrake', 'table', 'hoist', 'weld', 'ratchet', 'count', 'go', 'splash'].map((name) => [name, 0]);
  const known = new Set(jobs.map(([n]) => n));
  const add = (name, variant = 0) => jobs.push([name, variant]);
  for (const name of Object.keys(LOUD)) if (!known.has(name) && !['win', 'lose'].includes(name)) add(name);
  for (const type of ['four', 'six', 'v8', 'race']) for (const rpm of ENGINE_RPM) add(`engine/${type}/${rpm}`);
  for (const name of LOOPS) if (!known.has(name) && name !== 'arena') add(name);
  for (const p of ['open', 'trees', 'stadium']) add(`echo/${p}`);
  for (const [name, n] of Object.entries(TAKES)) for (let v = 1; v < n; v += 1) add(name, v);
  for (const name of ['win', 'lose', 'arena']) add(name);

  // Without module workers the page renders in the gaps between frames
  farm(jobs, async (list, keep) => {
    const { render } = await import('./synth.js');
    for (const [name, variant] of list) {
      if (store.has(`${name}#${variant}`)) continue;
      await new Promise((done) => { setTimeout(done, 30); });
      keep(`${name}#${variant}`, render(name, variant));
    }
  });
}
renderAll();

// Music is made in a worker of its own, so that no effect has to wait for it. Browsers without them play none.
const ordered = new Set();
export function order(names) {
  const jobs = names.filter((n) => !ordered.has(n)).map((n) => [n, 0]);
  for (const [n] of jobs) ordered.add(n);
  if (jobs.length) farm(jobs);
}

function bufferOf(key) {
  const item = store.get(key);
  if (!item) return null;
  if (!item.buffer) {
    const { channels } = item;
    item.buffer = ctx.createBuffer(channels.length, channels[0].length, RATE);
    channels.forEach((c, i) => item.buffer.copyToChannel(c, i));
    item.channels = null;
  }
  return item.buffer;
}
export const recording = (name) => ctx && bufferOf(`${name}#0`);

/* ---------- output ---------- */

const gainNode = (value, to) => {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(to);
  return g;
};

// Must run inside a click or key press
export function startAudio() {
  if (ctx) {
    ctx.resume();
    return;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  // Echoes only work when the output runs at the rate they were rendered in
  ctx = new Ctx({ sampleRate: RATE });
  const limiter = ctx.createDynamicsCompressor();
  Object.entries({ threshold: -8, knee: 6, ratio: 12, attack: 0.002, release: 0.16 }).forEach(([k, v]) => { limiter[k].value = v; });
  limiter.connect(ctx.destination);
  const master = gainNode(muted ? 0 : VOLUME, limiter);
  const echo = ctx.createConvolver();
  echo.connect(gainNode(0.5, master));
  const effects = gainNode(1, master);
  bus = { master, echo, effects, engine: gainNode(1, master), around: gainNode(1, master), music: gainNode(1, master) };
  setPlace(place);
}

// Where music.js plugs in; null until the first click
export const output = () => ctx && { ctx, to: bus.music };

// No sound from a page nobody looks at
document.addEventListener('visibilitychange', () => {
  if (document.hidden) ctx?.suspend();
  else ctx?.resume();
});
// A phone call or another app may have stopped the sound; the next touch brings it back
for (const type of ['pointerdown', 'keydown']) {
  addEventListener(type, () => { if (ctx && ctx.state !== 'running') ctx.resume(); });
}

export function setMuted(value) {
  muted = value;
  if (ctx) bus.master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
}
export const isMuted = () => muted;

// Echoes: hall (garage), open, trees, stadium
export function setPlace(name) {
  place = name;
  const buffer = ctx?.sampleRate === RATE && bus && bufferOf(`echo/${name}#0`);
  if (buffer) bus.echo.buffer = buffer;
}

// A blast nearby drowns the engines for a moment, and the music a little
export function duck(amount) {
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const [b, share] of [[bus.engine, 1], [bus.around, 1], [bus.music, 0.55]]) {
    b.gain.cancelScheduledValues(t);
    b.gain.setTargetAtTime(1 - amount * share, t, 0.012);
    b.gain.setTargetAtTime(1, t + 0.16, 0.3);
  }
}

/* ---------- one-shots ---------- */

// pan -1..1, far 0 (here) .. 1 (at the edge of hearing), rate changes pitch and length
export function play(name, volume = 1, { pan = 0, far = 0, rate = 1, delay = 0, echo = 0.22 } = {}) {
  const loud = volume * (LOUD[name] ?? 0);
  if (!ctx || muted || ctx.state !== 'running' || loud < 0.008) return;
  if ((live[name] ?? 0) >= 6 || (running > 34 && loud < 0.25)) return;
  const takes = TAKES[name] ?? 1;
  const buffer = bufferOf(`${name}#${Math.floor(Math.random() * takes)}`) ?? bufferOf(`${name}#0`);
  if (!buffer) return;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.playbackRate.value = rate * (takes > 1 ? 0.94 + Math.random() * 0.12 : 1);
  let out = src;
  if (far > 0.08) {
    // Air swallows the high notes first
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    air.frequency.value = 15000 * (1 - far) ** 2 + 650;
    out = out.connect(air);
  }
  const gain = ctx.createGain();
  gain.gain.value = loud;
  out = out.connect(gain);
  if (ctx.createStereoPanner && Math.abs(pan) > 0.03) {
    const side = ctx.createStereoPanner();
    side.pan.value = Math.max(-0.85, Math.min(0.85, pan));
    out = out.connect(side);
  }
  out.connect(bus.effects);
  const send = gainNode(echo + far * 0.5, bus.echo);
  out.connect(send);
  live[name] = (live[name] ?? 0) + 1;
  running += 1;
  src.onended = () => {
    live[name] -= 1;
    running -= 1;
    out.disconnect();
    send.disconnect();
  };
  src.start(ctx.currentTime + delay + far * 0.09);
}

/* ---------- loops ---------- */

// Endless sound; silent until set() gives it a volume. to: 'engine' or 'around'; echo: share sent into the room
export class Loop {
  constructor(name, to = 'around', echo = 0) {
    this.key = `${name}#0`;
    this.to = to;
    this.echo = echo;
    this.at = { gain: 0, rate: 1, pan: 0, cut: 20000 };
  }

  start() {
    const buffer = ctx && bufferOf(this.key);
    if (!buffer) return false;
    this.src = ctx.createBufferSource();
    this.src.buffer = buffer;
    this.src.loop = true;
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 20000;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    let out = this.src.connect(this.filter).connect(this.gain);
    if (ctx.createStereoPanner) {
      this.side = ctx.createStereoPanner();
      out = out.connect(this.side);
    }
    out.connect(bus[this.to]);
    if (this.echo) out.connect(gainNode(this.echo, bus.echo));
    this.out = out;
    this.src.start(0, Math.random() * buffer.duration);
    return true;
  }

  set(gain, { rate = 1, pan = 0, cut = 20000, soft = 0.05 } = {}) {
    if (!this.src && (gain < 0.002 || !this.start())) return;
    const t = ctx.currentTime;
    const glide = (key, param, value, slack) => {
      if (Math.abs(this.at[key] - value) <= slack) return;
      this.at[key] = value;
      param.setTargetAtTime(value, t, soft);
    };
    glide('gain', this.gain.gain, gain < 0.002 ? 0 : gain, gain < 0.002 ? 0 : 0.002);
    glide('rate', this.src.playbackRate, rate, 0.002);
    glide('cut', this.filter.frequency, Math.min(20000, cut), 12);
    if (this.side) glide('pan', this.side.pan, Math.max(-0.85, Math.min(0.85, pan)), 0.01);
  }

  stop() {
    if (!this.src) return;
    const { src, out, gain } = this;
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    src.stop(ctx.currentTime + 0.5);
    src.onended = () => out.disconnect();
    this.src = null;
    this.at = { gain: 0, rate: 1, pan: 0, cut: 20000 };
  }
}

/* ---------- engines ---------- */

const MOTORS = {
  mn128: { type: 'four', idle: 900, red: 5600, gears: 4, loud: 0.9 },
  mn212: { type: 'six', idle: 780, red: 5000, gears: 4, loud: 0.95 },
  mn300: { type: 'six', idle: 700, red: 4700, gears: 5, loud: 1 },
  xlh9145: { type: 'v8', idle: 740, red: 5900, gears: 4, loud: 1.1 },
  batman: { type: 'v8', idle: 820, red: 6800, gears: 6, loud: 1.15 },
  spray: { type: 'race', idle: 1350, red: 9200, gears: 5, loud: 0.9 },
};

// An engine with a gearbox. Four recordings at fixed revs blend into any rev in between.
export class Engine {
  constructor(car, vmax, echo = 0) {
    this.motor = MOTORS[car];
    this.vmax = vmax;
    this.layers = ENGINE_RPM.map((rpm) => new Loop(`engine/${this.motor.type}/${rpm}`, 'engine', echo));
    this.rpm = this.motor.idle;
    this.gear = 0;
    this.shift = 0;
    this.load = 0;
    this.miss = 1;
    this.missT = 0;
  }

  topOf(gear) {
    return this.vmax * ((gear + 1) / this.motor.gears) ** 0.86;
  }

  // on: false lets it die. sick 0..1: how badly it misfires. Returns true at the moment the exhaust backfires.
  update(dt, { on = true, speed = 0, gas = 0, air = false, boost = false, sick = 0, volume = 1, pan = 0, far = 0, doppler = 1 }) {
    const { idle, red, gears, loud } = this.motor;
    const v = Math.abs(speed);
    const ratio = v / this.topOf(this.gear);
    this.shift = Math.max(0, this.shift - dt);
    let pop = false;
    if (!air && !this.shift) {
      if (ratio > 0.97 && this.gear < gears - 1 && gas > 0) {
        this.gear += 1;
        this.shift = 0.17;
        pop = Math.random() < 0.3 + sick * 0.4;
      } else if (this.gear > 0 && v < this.topOf(this.gear - 1) * 0.74) {
        this.gear -= 1;
        this.shift = 0.09;
      }
    }
    let target = idle + (red - idle) * Math.min(1.04, (v / this.topOf(this.gear)) * 0.97);
    // The clutch slips at a standstill; wheels in the air spin up freely
    if (this.gear === 0) target = Math.max(target, idle + (red - idle) * 0.42 * gas);
    if (air) target = Math.max(target, idle + (red - idle) * (0.25 + 0.72 * gas));
    if (boost) target *= 1.05;
    if (!on) target = 0;
    this.rpm += (target - this.rpm) * Math.min(1, dt * (target > this.rpm ? 9 : 6));
    const alive = Math.max(0, Math.min(1, (this.rpm - 190) / (idle * 0.55)));
    const want = this.shift || !on ? 0.12 : gas;
    if (this.load > 0.7 && want < 0.2 && this.rpm > red * 0.6 && !this.shift) pop ||= Math.random() < dt * 9 * (1 + sick);
    this.load += (want - this.load) * Math.min(1, dt * 14);

    // Misfires: cylinders drop out for a few strokes
    this.missT -= dt;
    if (this.missT <= 0) {
      const out = Math.random() < sick * 0.55;
      this.miss = out ? 0.25 + Math.random() * 0.4 : 1;
      this.missT = out ? 0.03 + Math.random() * 0.09 : 0.05 + Math.random() * 0.4 * (1.2 - sick);
    }
    const rpm = this.rpm * (0.94 + this.miss * 0.06) * (1 + Math.sin(performance.now() * 0.011) * 0.012 * (1 - this.load));
    const limiter = this.rpm > red * 0.985 && Math.sin(performance.now() * 0.09) > 0.2 ? 0.55 : 1;
    const gain = volume * loud * (0.36 + 0.64 * this.load) * (0.7 + 0.3 * (this.rpm / red)) * this.miss * limiter * alive;
    const cut = (620 + this.load * 2500 + this.rpm * (0.12 + this.load * 0.55)) * (1 - far * 0.75) * (0.55 + this.miss * 0.45);
    let i = ENGINE_RPM.findIndex((r) => r > rpm) - 1;
    if (i === -2) i = ENGINE_RPM.length - 2;
    i = Math.max(0, i);
    const mix = Math.max(0, Math.min(1, Math.log(rpm / ENGINE_RPM[i]) / Math.log(ENGINE_RPM[i + 1] / ENGINE_RPM[i])));
    this.layers.forEach((layer, k) => {
      const part = k === i ? Math.cos((mix * Math.PI) / 2) : k === i + 1 ? Math.sin((mix * Math.PI) / 2) : 0;
      layer.set(gain * part, { rate: (rpm / ENGINE_RPM[k]) * doppler, pan, cut, soft: 0.03 });
    });
    return pop;
  }

  quiet() {
    for (const l of this.layers) l.set(0);
  }

  stop() {
    for (const l of this.layers) l.stop();
  }
}
