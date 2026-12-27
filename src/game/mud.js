// Mud on the screens: painted textures for the style sheet, and the splash that hides the change from garage to race
const TAU = Math.PI * 2;
const rnd = (k) => (Math.random() - 0.5) * k;
const still = matchMedia('(prefers-reduced-motion: reduce)');

const sheet = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
};

// A thrown lump: ragged body, fingers pointing outwards, loose drops
function lump(ctx, x, y, r, reach = 1) {
  const seed = Math.random() * 9;
  ctx.beginPath();
  for (let i = 0; i <= 46; i += 1) {
    const a = (i / 46) * TAU;
    const finger = Math.max(0, Math.sin(a * 7 + seed * 3) * Math.sin(a * 4 + seed)) ** 2;
    const k = r * (0.72 + 0.12 * Math.sin(a * 3 + seed) + 0.07 * Math.sin(a * 9 + seed * 2) + finger * 0.62 * reach);
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.fill();
  for (let i = 0; i < 9 * reach; i += 1) {
    const a = Math.random() * TAU;
    const far = r * (1.1 + Math.random() * 0.95 * reach);
    const s = r * (0.03 + Math.random() ** 2 * 0.13);
    ctx.beginPath();
    ctx.ellipse(x + Math.cos(a) * far, y + Math.sin(a) * far, s * 1.9, s, a, 0, TAU);
    ctx.fill();
  }
}

// Lumps with a lit upper edge and a dark lower one, so that they look thick
function thick(w, h, draw, [low, body, high] = ['#120b07', '#3a271a', '#6a4a31']) {
  const [shape, s] = sheet(w, h);
  s.fillStyle = '#000';
  draw(s);
  const tint = (color) => {
    const [canvas, ctx] = sheet(w, h);
    ctx.drawImage(shape, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  };
  const [canvas, ctx] = sheet(w, h);
  ctx.drawImage(tint(low), 2, 4);
  ctx.drawImage(tint(high), 0, 0);
  // The body covers all but the lit edge
  const [inner, c] = sheet(w, h);
  c.drawImage(tint(body), 0, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(shape, 2, 3);
  c.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < (w * h) / 900; i += 1) {
    c.globalAlpha = 0.1 + Math.random() * 0.25;
    c.fillStyle = i % 2 ? '#1d120b' : '#5a3d28';
    c.beginPath();
    c.arc(Math.random() * w, Math.random() * h, Math.random() ** 3 * 9 + 0.6, 0, TAU);
    c.fill();
  }
  ctx.drawImage(inner, 0, 0);
  return canvas;
}

// Textures named in game.css; until they are ready the page shows plain colours
export function paintTextures() {
  const put = (name, canvas) => canvas.toBlob((blob) => {
    if (blob) document.documentElement.style.setProperty(`--${name}`, `url(${URL.createObjectURL(blob)})`);
  });
  const [grain, g] = sheet(180, 180);
  for (let i = 0; i < 5200; i += 1) {
    g.fillStyle = i % 2 ? 'rgba(255,236,206,0.055)' : 'rgba(0,0,0,0.16)';
    g.fillRect(Math.random() * 180, Math.random() * 180, 1 + Math.random() ** 4 * 3, 1);
  }
  put('grain', grain);
  put('splat', thick(560, 560, (s) => {
    lump(s, 300, 260, 128, 1.3);
    lump(s, 190, 360, 58, 1.2);
    lump(s, 420, 390, 34, 1.4);
    lump(s, 130, 170, 26, 1.4);
  }));
  put('spray', thick(720, 420, (s) => {
    for (let i = 0; i < 120; i += 1) {
      const a = Math.random() ** 1.6;
      s.beginPath();
      s.ellipse(20 + a * 690, 210 + rnd(60 + a * 340), 2 + Math.random() ** 3 * 22, 2 + Math.random() ** 3 * 9, rnd(0.6), 0, TAU);
      s.fill();
    }
    lump(s, 90, 220, 62, 1.3);
  }));
  // Lower edge of the top bar: mud that runs down in drips; repeats sideways
  // Painted larger and trimmed: the lit rim at the paper's edge would show as a line where the picture repeats
  const W = 1200;
  const trim = 12;
  const [drip, d] = sheet(W, 70);
  d.drawImage(thick(W + trim * 2, 70 + trim, (s) => {
    s.translate(trim, trim);
    s.beginPath();
    s.moveTo(-20, -20);
    for (let x = -20; x <= W + 20; x += 4) {
      const t = (x / W) * TAU;
      const wave = 15 + 5 * Math.sin(t * 5) + 4 * Math.sin(t * 13 + 1) + 2 * Math.sin(t * 31);
      const run = [0.07, 0.18, 0.225, 0.41, 0.57, 0.63, 0.82, 0.94].reduce((most, at, i) => Math.max(most, (18 + ((i * 37) % 26)) * Math.max(0, 1 - Math.abs(x / W - at) / (0.006 + (i % 3) * 0.003)) ** 0.5), 0);
      s.lineTo(x, wave + run);
    }
    s.lineTo(W + 20, -20);
    s.fill();
  }), -trim, -trim);
  put('drip', drip);
}

// Mud thrown at the screen, and the wiper that takes it off again
export class Splash {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  // Runs draw(0..1) over a time; also finishes in a page that stops drawing
  play(ms, draw) {
    const id = this.run = {};
    return new Promise((done) => {
      const t0 = performance.now();
      const end = () => {
        clearTimeout(backup);
        if (this.run === id) {
          draw(1);
          this.run = null;
        }
        done();
      };
      const backup = setTimeout(end, ms + 400);
      const step = () => {
        if (this.run !== id) return end();
        const k = (performance.now() - t0) / ms;
        if (k >= 1) return end();
        draw(k);
        return requestAnimationFrame(step);
      };
      step();
    });
  }

  open() {
    const { canvas } = this;
    // Half the pixels are plenty for mud
    canvas.width = Math.ceil(innerWidth / 2);
    canvas.height = Math.ceil(innerHeight / 2);
    canvas.hidden = false;
  }

  coat() {
    const { ctx, canvas: { width: w, height: h } } = this;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#1b120c';
    ctx.fillRect(0, 0, w, h);
    this.clods.forEach((c) => ctx.drawImage(c.tile, c.x - c.r, c.y - c.r, c.r * 2, c.r * 2));
  }

  throwAt() {
    const { width: w, height: h } = this.canvas;
    this.tiles ??= [0, 1, 2].map(() => thick(300, 300, (s) => lump(s, 150, 150, 76, 1), ['#0d0805', '#2b1c12', '#4b3322']));
    const size = Math.max(w, h);
    this.clods = Array.from({ length: 34 }, (_, i) => ({
      tile: this.tiles[i % 3], x: (((i * 0.618) % 1) + rnd(0.1)) * w, y: ((i % 7) / 6 + rnd(0.16)) * h, r: size * (0.13 + Math.random() * 0.2), at: (i / 34) * 0.62,
    }));
  }

  async cover() {
    this.open();
    this.throwAt();
    if (still.matches || document.hidden) return this.coat();
    const { ctx, canvas: { width: w, height: h } } = this;
    await this.play(430, (k) => {
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = Math.max(0, (k - 0.45) / 0.55) ** 1.5;
      ctx.fillStyle = '#1b120c';
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      for (const c of this.clods) {
        const t = Math.min(1, (k - c.at) / 0.16);
        if (t <= 0) continue;
        const r = c.r * (0.35 + 0.65 * (1 - (1 - t) ** 3));
        ctx.drawImage(c.tile, c.x - r, c.y - r, r * 2, r * 2);
      }
    });
    this.coat();
    return null;
  }

  // Hides a hard cut at once
  fill() {
    this.open();
    this.throwAt();
    this.coat();
  }

  async wipe() {
    const { canvas, ctx } = this;
    const { width: w, height: h } = canvas;
    if (!still.matches && !document.hidden) {
      const [copy, c] = sheet(w, h);
      c.drawImage(canvas, 0, 0);
      // The blade turns around a point below the middle of the screen
      const [x, y] = [w * 0.5, h * 1.25];
      const far = Math.hypot(w, h * 1.3);
      const from = -Math.PI + 0.12;
      await this.play(620, (k) => {
        const a = from + (1 - (1 - k) ** 2.2) * (Math.PI - 0.1);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(copy, 0, 0);
        ctx.globalCompositeOperation = 'destination-out';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, far, from - 0.6, a);
        ctx.fill();
        // Streaks the rubber leaves behind, thinning out
        ctx.globalCompositeOperation = 'source-over';
        ctx.lineCap = 'round';
        for (let i = 0; i < 7; i += 1) {
          ctx.globalAlpha = 0.5 * (1 - k);
          ctx.strokeStyle = '#2b1c12';
          ctx.lineWidth = 1 + (i % 3) * 2;
          ctx.beginPath();
          ctx.arc(x, y, far * (0.34 + i * 0.085), a - 0.5 - i * 0.05, a);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#0a0706';
        ctx.lineWidth = Math.max(5, w * 0.012);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
        ctx.stroke();
      });
    }
    ctx.globalCompositeOperation = 'source-over';
    canvas.hidden = true;
    canvas.width = canvas.height = 1;
  }
}
