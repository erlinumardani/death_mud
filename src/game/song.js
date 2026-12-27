// The house band: drums, two distorted guitars, bass and a lead. It plays from the tablature below and is
// recorded in blocks of two bars, which music.js strings together without a gap. Runs inside the sound worker.

const STEPS = 32; // sixteenths in a block
const LOW = 73.416; // the open low string, D2; numbers in the tablature are semitones above it

/* ---------- the songs ---------- */

// Guitar: 0 rings, 0m is muted with the palm, 0/ slides in from below, 0~ wavers, a dot holds on, a dash is silence.
// Drums: X hard, x normal, o soft.
export const SONGS = {
  // Fast and heavy: galloping verse, wide chorus, half-time stomp, breakdown on toms and anvil
  race: {
    bpm: 152, swing: 0,
    riffs: {
      gallop: '0m . 0m 0m 0m . 0m 0m 3 . . 5 . . 3 . | 0m . 0m 0m 0m . 0m 0m 6 . . 5 . . 3 .',
      climb: '0m . 0m 0m 0m . 0m 0m 3 . . 5 . . 3 . | 0m . 0m 0m 0m . 0m 0m 8 . . 6 . . 5 .',
      wideA: '0 . 0 . 0 . 0 . 0 . 0 . 0 . 0 . | 8 . 8 . 8 . 8 . 8 . 8 . 8 . 7 .',
      wideB: '3 . 3 . 3 . 3 . 3 . 3 . 3 . 5 . | 10 . 10 . 10 . 10 . 10 . 10 . 10 . 10 .',
      stomp: '0 . . . . . 0m 0m 1 . . . . . 0m 0m | 0 . . . . . 0m 0m 3 . . . 1 . . .',
      stabs: '0 . . - - - 0m 0m 0m 0m - - 0m 0m 0m 0m | 0 . . - - - 1 . . - - - 3 . 1 .',
    },
    leads: {
      leadA: '31/ . . . . . 36 . 39~ . . . 38 . 36 . | 36~ . . . . . 34 . 32 . . . 31 . 32 .',
      leadB: '34/ . . . . . 31 . 34~ . . . 36 . 34 . | 38~ . . . 34 . 38 . 41~ . . . 38 . . .',
    },
    drums: {
      drive: { kick: 'X.xx..xxX..x..x.X.xx..xxX..x..x.', snare: '....X.......X.......X.......X..o', hat: 'X.x.X.x.X.x.X.x.X.x.X.x.X.x.X.x.' },
      wide: { kick: 'X...x.x.X...x.x.X...x.x.X...x.x.', snare: '....X.......X.......X.......X...', open: 'X...X...X...X...X...X...X...X...' },
      fierce: { kick: 'XxxxXxxxXxxxXxxxXxxxXxxxXxxxXxxx', snare: '....X.......X.......X.......X...', open: 'X...X...X...X...X...X...X...X...' },
      half: { kick: 'X.....xxX.....x.X.....xxX...x...', snare: '........X...............X.......', open: 'X...x...X...x...X...x...X...x...', anvil: '............................X...' },
      fill: { kick: 'X.xx..xxX..x..x.X...x...x...x...', snare: '....X.......X.......X...XxXx....', tomA: '............................XX..', tomB: '..............................XX', hat: 'X.x.X.x.X.x.X.x.X.x.....' },
      toms: { kick: 'X.......X.......X.......X.......', tomB: 'X..x..x.X..x..x.X..x..x.X..x....', tomA: '............................x.xX', anvil: '....X.......X.......X.......X...' },
    },
    gain: { riffs: 0.44, leads: 0.24, drums: 0.8 },
    // Blocks that sound together; '!' opens a section with the cymbals
    intro: ['toms stabs'],
    order: [
      '! drive gallop', 'drive climb', 'drive gallop', 'fill climb',
      '! wide wideA', 'wide wideB', 'wide wideA leadA', 'fill wideB leadB',
      '! half stomp', 'half stomp', 'half stomp', 'fill stomp',
      '! drive gallop', 'fill climb',
      '! wide wideA leadA', 'wide wideB leadB', 'wide wideA leadA', 'fill wideB leadB',
      '! toms stabs', 'toms stabs',
    ],
    // On the last lap the drummer lets go
    fierce: { drive: 'fierce', wide: 'fierce', half: 'wide' },
  },
  // Slow swamp blues for the garage: boots on the floor, hand claps, a chain, one dirty guitar
  garage: {
    bpm: 84, swing: 0.17,
    riffs: {
      walk: '0/ . . 0m . . 3 . 5 . . 3 . . 0 . | 0 . . 0m . . 3 . 5/ . 6 5 3 . 0 .',
      answer: '0/ . . 0m . . 3 . 5 . . 3 . . 0 . | 10/ . . 7 . . 5 . 3~ . . . 0 . -2 .',
      lift: '5/ . . 5m . . 8 . 10 . . 8 . . 5 . | 5 . . 5m . . 8 . 10/ . 8 . 5 . 3 .',
      haze: '0~ . . . . . . . . . . . 7 . . . | 3~ . . . . . . . 5/ . . . . . . .',
    },
    leads: {},
    drums: {
      boots: { stomp: 'X.......x.x.....X.......x.x...x.', clap: '....X.......X.......X.......X...', chain: 'o.x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.' },
      turn: { stomp: 'X.......x.x.....X.......x.x.x.x.', clap: '....X.......X.......X.......X.xX', chain: 'o.x.o.x.o.x.o.x.o.x.o.x.o.x.....', anvil: '............X...................' },
    },
    gain: { riffs: 0.5, leads: 0, drums: 0.72 },
    intro: ['haze'],
    order: ['boots walk', 'boots answer', 'boots walk', 'turn answer', 'boots lift', 'turn answer', 'boots walk', 'turn answer', 'haze', 'boots haze'],
  },
};
// Exact length of a block, a whole number of samples
export const samplesOf = (song, rate) => Math.round((STEPS * 15 * rate) / SONGS[song].bpm);
// Every recording a song needs, in the order it needs them
export function partsOf(song) {
  const { intro, order, fierce = {} } = SONGS[song];
  const words = [...intro, ...order, ...Object.values(fierce)].flatMap((line) => line.split(' '));
  return [...new Set(words)].map((w) => `music/${song}/${w === '!' ? 'hit' : w}`);
}

const TUNING = { m: 'mute', '/': 'slide', '~': 'waver' };
// '3/ . .' becomes { step, hold, note, how }
function read(text) {
  const notes = [];
  text.split('|').join(' ').trim().split(/\s+/).forEach((token, step) => {
    if (token === '.') { if (notes.at(-1)?.open) notes.at(-1).hold += 1; return; }
    if (notes.length) notes.at(-1).open = false;
    if (token === '-') return;
    const [, note, how] = token.match(/^(-?\d+)([m/~]?)$/);
    notes.push({ step, hold: 1, note: Number(note), how: TUNING[how], open: true });
  });
  return notes;
}

/* ---------- the band ---------- */

// kit: the building blocks of synth.js
export function block(name, kit) {
  const { RATE, between, decay, drive, filter, mix, noise, reseed, shape, silence, snap, strike, thump, plate } = kit;
  const [, title, part] = name.split('/');
  const song = SONGS[title];
  const length = samplesOf(title, RATE) / RATE;
  const beat = length / STEPS;
  const when = (step) => (step + (step % 2 ? song.swing : 0)) * beat;
  const pitch = (note) => LOW * 2 ** (note / 12);
  reseed(name);

  // Plucked string: a pulse runs up and down it and loses its edge on the way
  function pluck(out, at, seconds, f, gain, { tau = 1.8, soft = 0.3, pick = 0.17, scrape = 0.25, slide = 0, waver = 0 } = {}) {
    const start = Math.max(0, Math.round(at * RATE));
    const n = Math.min(Math.round(seconds * RATE), out.length - start);
    const period = RATE / f;
    const round = Math.round(period);
    const edge = Math.max(2, Math.round(round * pick));
    const size = Math.ceil(period * 1.4) + 4;
    const line = new Float32Array(size);
    let dull = 0;
    for (let i = 0; i < size; i += 1) {
      const u = i % round;
      dull += ((u < edge ? 1 : -edge / (round - edge)) + between(-scrape, scrape) - dull) * 0.6;
      line[i] = dull;
    }
    const loss = Math.exp(-period / (tau * RATE));
    let was = 0;
    let w = 0;
    let length = period - soft;
    for (let i = 0; i < n; i += 1) {
      if (i % 16 === 0) {
        const t = i / RATE;
        const bend = (slide ? slide * Math.exp(-t / 0.035) : 0) + (waver ? waver * Math.sin(t * 34) * Math.min(1, Math.max(0, t - 0.12) / 0.2) : 0);
        length = period / 2 ** (bend / 12) - soft;
      }
      const back = w - length + size * 2;
      const a = Math.floor(back);
      const u = back - a;
      const r = line[a % size] * (1 - u) + line[(a + 1) % size] * u;
      const y = r * (1 - soft) + was * soft;
      was = r;
      line[w] = y * loss;
      w = (w + 1) % size;
      out[start + i] += y * gain * Math.min(1, i / 24, (n - i) / 380);
    }
  }

  // Valve amplifier and a closed cabinet. The distortion runs at twice the rate, or its overtones fold back as a whistle.
  function amp(x, gain) {
    filter(x, 'high', 115);
    filter(x, 'peak', 760, 0.6, 6);
    const up = new Float32Array(x.length * 2);
    for (let i = 0; i < x.length; i += 1) {
      up[i * 2] = x[i];
      up[i * 2 + 1] = (x[i] + (x[i + 1] ?? 0)) / 2;
    }
    for (let i = 0; i < up.length; i += 1) up[i] = Math.tanh(up[i] * gain + 0.12) - 0.119;
    filter(up, 'low', 3300);
    for (let i = 0; i < up.length; i += 1) up[i] = Math.tanh(up[i] * 2.1);
    filter(filter(up, 'low', 8200), 'low', 8200);
    for (let i = 0; i < x.length; i += 1) x[i] = up[i * 2];
    filter(x, 'high', 84);
    filter(x, 'peak', 128, 1.1, 4);
    filter(x, 'peak', 420, 0.8, -5);
    filter(x, 'peak', 2700, 0.9, 5);
    return filter(filter(x, 'low', 5400, 0.9), 'low', 7600, 0.6);
  }

  // Echoes of a small hall
  function hall(x, seconds, spread) {
    const out = new Float32Array(x.length);
    for (const d0 of [1117, 1277, 1422, 1557, 1693]) {
      const d = d0 + spread;
      const back = 10 ** ((-3 * d) / RATE / seconds);
      const line = new Float32Array(d);
      let dull = 0;
      for (let i = 0; i < x.length; i += 1) {
        const y = line[i % d];
        dull += (y - dull) * 0.55;
        line[i % d] = x[i] + dull * back;
        out[i] += y * 0.2;
      }
    }
    for (const d of [225 + spread, 556 + spread]) {
      const line = new Float32Array(d);
      for (let i = 0; i < out.length; i += 1) {
        const y = line[i % d];
        line[i % d] = out[i] + y * 0.5;
        out[i] = y - out[i] * 0.5;
      }
    }
    return out;
  }

  /* ----- guitars and bass ----- */

  function riff(text) {
    const notes = read(text);
    const tail = 0.22;
    const heavy = title === 'race';
    const chord = heavy ? [[1, 1], [1.4983, 0.75], [2, 0.6]] : [[1, 1], [2, 0.22]];
    // The same part played twice, one take per side: that makes it wide
    const sides = [0, 1].map((side) => {
      const x = silence(length + tail);
      for (const { step, hold, note, how } of notes) {
        const at = when(step) + between(0, 0.005);
        const seconds = how === 'mute' ? Math.min(beat * 1.02 * hold, 0.17) : beat * hold - 0.004;
        for (const [ratio, gain] of chord) {
          pluck(x, at + (ratio - 1) * 0.003, seconds, pitch(note) * ratio * (side ? 1.0016 : 0.9984), gain * between(0.9, 1.08) * (how === 'mute' ? 1.1 : 0.9), {
            tau: how === 'mute' ? 0.085 : 2.2, soft: how === 'mute' ? 0.5 : 0.28, slide: how === 'slide' ? -2 : 0, waver: how === 'waver' ? 0.16 : 0, pick: side ? 0.15 : 0.19,
          });
        }
      }
      return amp(x, heavy ? 7.5 : 1.7);
    });
    const deep = silence(length + tail);
    for (const { step, hold, note, how } of notes) {
      const low = note > 7 ? note - 12 : note;
      pluck(deep, when(step), (how === 'mute' ? Math.min(hold, 1.6) : hold) * beat - 0.006, pitch(low) / 2, 0.8, { tau: 1.1, soft: 0.42, pick: 0.24, scrape: 0.12, slide: how === 'slide' ? -2 : 0 });
    }
    filter(deep, 'high', 32);
    const growl = drive(filter(deep.slice(), 'high', 140), heavy ? 5 : 2.4);
    filter(filter(growl, 'low', 2300), 'peak', 850, 0.8, 4);
    drive(filter(deep, 'low', 230), 1.6);
    const width = heavy ? 0.12 : 0.55;
    return sides.map((x, side) => {
      const out = silence(length + tail);
      mix(out, x, heavy ? 0.62 : 0.6);
      mix(out, sides[1 - side], width * 0.62);
      mix(out, deep, 0.62);
      mix(out, growl, heavy ? 0.2 : 0.14);
      if (!heavy) mix(out, hall(x, 1.1, side * 23), 0.3);
      return out;
    });
  }

  function lead(text) {
    const tail = 1.1;
    const x = silence(length + tail);
    for (const { step, hold, note, how } of read(text)) pluck(x, when(step), beat * hold - 0.003, pitch(note), 1, { tau: 3.4, soft: 0.2, scrape: 0.15, pick: 0.28, slide: how === 'slide' ? -2 : 0, waver: how === 'waver' ? 0.3 : 0 });
    amp(x, 5.5);
    // Repeats three sixteenths later, thrown from side to side
    const gap = Math.round(beat * 3 * RATE);
    return [0, 1].map((side) => {
      const out = x.slice();
      for (let k = 1; k <= 4; k += 1) {
        const g = 0.36 * 0.55 ** (k - 1) * (k % 2 === side ? 1 : 0.35);
        for (let i = gap * k; i < out.length; i += 1) out[i] += x[i - gap * k] * g;
      }
      return mix(out, hall(x, 1.3, side * 23), 0.3);
    });
  }

  /* ----- drums ----- */

  const metal = (out, low, count, ring, gain) => strike(out, 0, Array.from({ length: count }, (_, i) => [low * (1 + i * 0.37 + between(0, 0.3)), between(0.4, 1), ring * between(0.5, 1.1)]), gain / count);
  const DRUMS = {
    kick() {
      const x = silence(0.42);
      thump(x, 0, 190, 47, 0.085, 1.15, 0.016);
      snap(x, 0, 0.0025, 5200, 0.9);
      snap(x, 0, 0.012, 1500, 0.5);
      return filter(drive(x, 2.2), 'peak', 330, 0.8, -6);
    },
    snare() {
      const x = silence(0.5);
      thump(x, 0, 290, 186, 0.055, 0.75, 0.012);
      strike(x, 0, [[331, 0.35, 0.05], [482, 0.22, 0.035], [760, 0.12, 0.02]]);
      mix(x, shape(filter(filter(noise(0.5), 'high', 1300), 'peak', 3800, 0.6, 5), (t) => 0.75 * Math.exp(-t / 0.085) + 0.6 * Math.exp(-t / 0.012)), 0.95);
      mix(x, shape(filter(noise(0.3), 'band', 1100, 0.7), decay(0.05)), 0.9);
      return drive(x, 2.1);
    },
    hat: () => shape(filter(filter(noise(0.12), 'high', 7200), 'peak', 9800, 1, 6), decay(0.022)),
    open: () => {
      const x = shape(filter(noise(0.62), 'high', 5600), (t) => Math.exp(-t / 0.15));
      metal(x, 3900, 9, 0.14, 1.6);
      return x;
    },
    tomA: () => drive(shape(thumped(150, 0.13), (t) => Math.min(1, (0.6 - t) / 0.1)), 1.8),
    tomB: () => drive(shape(thumped(92, 0.17), (t) => Math.min(1, (0.6 - t) / 0.1)), 1.8),
    // A length of rail on an anvil
    anvil() {
      const x = silence(1);
      strike(x, 0, [[612, 0.8, 0.2], [617, 0.6, 0.24], [1689, 0.7, 0.16], [3305, 0.45, 0.1], [5466, 0.25, 0.05]], 0.5);
      snap(x, 0, 0.0016, 8200, 0.7);
      return x;
    },
    // Boot on a wooden floor, hand claps, a chain dragged over concrete
    stomp() {
      const x = silence(0.5);
      thump(x, 0, 120, 52, 0.075, 1, 0.02);
      strike(x, 0.002, [[143, 0.4, 0.05], [236, 0.3, 0.035], [391, 0.16, 0.02]]);
      snap(x, 0, 0.011, 1100, 0.9);
      return drive(x, 1.7);
    },
    clap() {
      const x = silence(0.42);
      for (const t of [0, 0.011, 0.019, 0.03]) snap(x, t + between(0, 0.003), t > 0.02 ? 0.045 : 0.006, between(1250, 1600), 1.7, 'band', 1.1);
      return drive(x, 1.4);
    },
    chain() {
      const x = silence(0.2);
      for (let i = 0; i < 7; i += 1) strike(x, between(0, 0.06), plate(between(2300, 4300), 3, 0.014, 0.4), between(0.1, 0.4));
      return filter(x, 'high', 2200);
    },
  };
  function thumped(f, tau) {
    const x = silence(0.6);
    thump(x, 0, f * 1.6, f, tau, 1, 0.03);
    snap(x, 0, 0.004, 5200, 1.1);
    return x;
  }
  // [loudness, place between left 0 and right 1, share sent to the hall]
  const DESK = {
    kick: [0.86, 0.5, 0.04], snare: [0.7, 0.47, 0.3], hat: [0.2, 0.68, 0.05], open: [0.17, 0.34, 0.12], tomA: [0.62, 0.36, 0.35], tomB: [0.72, 0.64, 0.35],
    anvil: [0.36, 0.72, 0.7], stomp: [0.85, 0.5, 0.16], clap: [0.62, 0.56, 0.5], chain: [0.6, 0.7, 0.2],
  };
  const FORCE = { X: 1, x: 0.74, o: 0.38 };

  function drums(pattern) {
    const tail = 0.75;
    const out = [silence(length + tail), silence(length + tail)];
    const send = silence(length + tail);
    for (const [drum, steps] of Object.entries(pattern)) {
      const [loud, place, wet] = DESK[drum];
      const takes = [DRUMS[drum](), DRUMS[drum](), DRUMS[drum]()];
      [...steps].forEach((s, step) => {
        if (!FORCE[s]) return;
        const x = takes[Math.floor(between(0, 3))];
        const g = FORCE[s] * loud * between(0.93, 1.05);
        const at = when(step) + between(0, 0.0025);
        mix(out[0], x, g * Math.cos((place * Math.PI) / 2) * 1.41, at);
        mix(out[1], x, g * Math.sin((place * Math.PI) / 2) * 1.41, at);
        mix(send, x, g * wet, at);
      });
    }
    return out.map((x, side) => mix(x, hall(send, title === 'race' ? 0.9 : 0.7, side * 23), 1));
  }

  // Two cymbals and the floor: opens a new section
  function hit() {
    return [0, 1].map(() => {
      const x = shape(filter(noise(2.3), 'high', 3300), (t) => 0.7 * Math.exp(-t / 0.5) + 0.5 * Math.exp(-t / 0.05));
      metal(x, 2300, 18, 0.7, 2.2);
      const low = silence(2.3);
      thump(low, 0, 90, 36, 0.3, 1.4, 0.08);
      return shape(mix(shape(x, () => 0.3), low, 0.8), (t) => Math.min(1, (2.3 - t) / 0.5));
    });
  }

  const kind = part === 'hit' ? 'hit' : ['riffs', 'leads', 'drums'].find((k) => song[k][part]);
  const made = { riffs: riff, leads: lead, drums, hit }[kind](song[kind]?.[part]);
  const gain = kind === 'hit' ? 0.42 : song.gain[kind];
  // Fixed gains: every block must sit equally loud beside its neighbours. The last moments fade, never click.
  return made.map((x) => {
    const n = x.length;
    for (let i = 0; i < n; i += 1) x[i] = Math.tanh(x[i] * gain * 1.15) * Math.min(1, (n - i) / 2200);
    return x;
  });
}
