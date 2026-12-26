// Smoke, fire, sparks, debris, decals and light flashes, shared by the race and the garage
import * as THREE from 'three';

const rnd = (k) => (Math.random() - 0.5) * k;
const { lerp } = THREE.MathUtils;

/* ---------- sprite sheet, 4 x 4 cells ---------- */

const CELL = 256;
export const FRAME = { smoke: 0, flame: 4, star: 6, glow: 7, streak: 8, ring: 9, scorch: 10, drop: 11, flake: 12, leaf: 13, cone: 14, beam: 15 };

let sheet = null;
function spriteSheet() {
  if (sheet) return sheet;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CELL * 4;
  const ctx = canvas.getContext('2d');
  const cell = (i, draw) => {
    ctx.save();
    ctx.translate((i % 4) * CELL + CELL / 2, Math.floor(i / 4) * CELL + CELL / 2);
    ctx.beginPath();
    ctx.rect(-CELL / 2, -CELL / 2, CELL, CELL);
    ctx.clip();
    draw(CELL / 2 - 5);
    ctx.restore();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  };
  const radial = (r, stops, x = 0, y = 0) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([at, c]) => g.addColorStop(at, c));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  };
  // Keeps a soft round outline whatever was drawn
  const vignette = (r, from) => {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-in';
    const g = ctx.createRadialGradient(0, 0, r * from, 0, 0, r);
    g.addColorStop(0, '#000');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(-CELL / 2, -CELL / 2, CELL, CELL);
  };
  // Billowing puffs, lit from the upper left
  for (let n = 0; n < 4; n += 1) {
    cell(FRAME.smoke + n, (r) => {
      radial(r * 0.8, [[0, 'rgba(205,205,205,0.8)'], [0.6, 'rgba(190,190,190,0.5)'], [1, 'rgba(180,180,180,0)']]);
      for (let i = 0; i < 46; i += 1) {
        const a = Math.random() * 6.28;
        const d = Math.sqrt(Math.random()) * r * 0.62;
        const x = Math.cos(a) * d;
        const y = Math.sin(a) * d;
        const s = r * (0.16 + Math.random() * 0.2);
        const lit = 0.5 - (x + y * 1.3) / (r * 2.6);
        const tone = (v) => Math.max(120, Math.min(255, Math.round(v)));
        const hi = tone(200 + lit * 90);
        const lo = tone(140 + lit * 100);
        const g = ctx.createRadialGradient(x - s * 0.35, y - s * 0.4, 0, x, y, s);
        g.addColorStop(0, `rgba(${hi},${hi},${hi},0.75)`);
        g.addColorStop(0.7, `rgba(${lo},${lo},${lo},0.35)`);
        g.addColorStop(1, `rgba(${lo},${lo},${lo},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, s, 0, 7);
        ctx.fill();
      }
      vignette(r, 0.35);
    });
  }
  for (let n = 0; n < 2; n += 1) {
    cell(FRAME.flame + n, (r) => {
      radial(r * 0.78, [[0, 'rgba(255,255,255,0.95)'], [0.4, 'rgba(225,225,225,0.7)'], [1, 'rgba(170,170,170,0)']]);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i += 1) {
        const a = Math.random() * 6.28;
        const d = Math.random() * r * 0.66;
        radial(r * (0.1 + Math.random() * 0.17), [[0, 'rgba(255,255,255,0.28)'], [1, 'rgba(255,255,255,0)']], Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 16; i += 1) {
        const a = Math.random() * 6.28;
        const d = r * (0.35 + Math.random() * 0.6);
        radial(r * (0.08 + Math.random() * 0.16), [[0, 'rgba(0,0,0,0.6)'], [1, 'rgba(0,0,0,0)']], Math.cos(a) * d, Math.sin(a) * d);
      }
      vignette(r, 0.4);
    });
  }
  cell(FRAME.star, (r) => {
    radial(r * 0.6, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.75)'], [1, 'rgba(255,255,255,0)']]);
    for (let i = 0; i < 9; i += 1) {
      const a = (i / 9) * 6.28 + Math.random() * 0.4;
      const l = r * (0.55 + Math.random() * 0.42);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.moveTo(Math.cos(a + 1.57) * r * 0.09, Math.sin(a + 1.57) * r * 0.09);
      ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      ctx.lineTo(Math.cos(a - 1.57) * r * 0.09, Math.sin(a - 1.57) * r * 0.09);
      ctx.fill();
    }
  });
  cell(FRAME.glow, (r) => radial(r, [[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,0.55)'], [0.5, 'rgba(255,255,255,0.18)'], [1, 'rgba(255,255,255,0)']]));
  cell(FRAME.streak, (r) => {
    ctx.scale(0.24, 1);
    radial(r, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]);
  });
  cell(FRAME.ring, (r) => radial(r, [[0, 'rgba(255,255,255,0)'], [0.66, 'rgba(255,255,255,0.04)'], [0.86, 'rgba(255,255,255,0.9)'], [0.93, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]));
  cell(FRAME.scorch, (r) => {
    radial(r * 0.72, [[0, 'rgba(255,255,255,0.95)'], [0.6, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]);
    for (let i = 0; i < 38; i += 1) {
      const a = Math.random() * 6.28;
      const d = r * (0.35 + Math.random() * 0.45);
      ctx.save();
      ctx.rotate(a);
      ctx.translate(d, 0);
      ctx.scale(2.4, 0.5);
      radial(r * (0.05 + Math.random() * 0.1), [[0, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]);
      ctx.restore();
    }
  });
  cell(FRAME.drop, (r) => radial(r * 0.5, [[0, 'rgba(255,255,255,1)'], [0.6, 'rgba(215,215,215,0.9)'], [1, 'rgba(160,160,160,0)']]));
  cell(FRAME.flake, (r) => radial(r * 0.7, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']]));
  cell(FRAME.leaf, (r) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.8);
    ctx.quadraticCurveTo(r * 0.55, 0, 0, r * 0.8);
    ctx.quadraticCurveTo(-r * 0.55, 0, 0, -r * 0.8);
    ctx.fill();
  });
  // Headlight pool: narrow at the top, spreading downwards
  cell(FRAME.cone, (r) => {
    for (let i = 0; i < 40; i += 1) {
      const t = i / 40;
      ctx.save();
      ctx.translate(0, lerp(-r * 0.82, r * 0.45, t));
      ctx.scale(0.2 + t * 0.75, 0.42);
      radial(r * 0.55, [[0, `rgba(255,255,255,${0.16 * (1 - t * 0.75)})`], [1, 'rgba(255,255,255,0)']]);
      ctx.restore();
    }
  });
  cell(FRAME.beam, (r) => {
    const g = ctx.createLinearGradient(-r, 0, r, 0);
    g.addColorStop(0, 'transparent');
    g.addColorStop(0.5, '#fff');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(-r, -CELL / 2, r * 2, CELL);
  });
  sheet = new THREE.CanvasTexture(canvas);
  sheet.premultiplyAlpha = true;
  sheet.anisotropy = 4;
  return sheet;
}

/* ---------- sprites ---------- */

const swatch = new THREE.Color();
const swatches = new Map();
// Colours as plain screen values: the sprites are blended after tone mapping
function rgb(color) {
  let c = swatches.get(color);
  if (!c) {
    swatch.set(color).convertLinearToSRGB();
    swatches.set(color, (c = [swatch.r, swatch.g, swatch.b]));
  }
  return c;
}

function spriteMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { sheet: { value: spriteSheet() } },
    vertexShader: `
      attribute vec4 spot; attribute vec4 tint; attribute vec4 look; attribute vec3 aim;
      varying vec2 vUv; varying vec4 vTint; varying float vGlow;
      // look: turn, frame, glow (0 covers, 1 adds light), stretch (-1 lies flat on the ground)
      void main() {
        vTint = tint; vGlow = look.z;
        float c = cos(look.x), s = sin(look.x);
        vec2 q = position.xy;
        vUv = (vec2(mod(look.y, 4.0), 3.0 - floor(look.y / 4.0)) + clamp(q + 0.5, 0.01, 0.99)) / 4.0;
        if (look.w < 0.0) {
          vec2 p = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * spot.w;
          gl_Position = projectionMatrix * viewMatrix * vec4(spot.x + p.x, spot.y, spot.z - p.y, 1.0);
          return;
        }
        vec4 mv = viewMatrix * vec4(spot.xyz, 1.0);
        if (look.w > 0.0) {
          vec2 dir = (mat3(viewMatrix) * aim).xy;
          float l = length(dir);
          dir = l > 0.0001 ? dir / l : vec2(0.0, 1.0);
          mv.xy += (dir * q.y * look.w + vec2(-dir.y, dir.x) * q.x) * spot.w;
        } else {
          // Pulled towards the camera so puffs do not cut into the ground
          mv.xyz += normalize(-mv.xyz) * min(spot.w * 0.4, 2.5);
          mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * spot.w;
        }
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D sheet; varying vec2 vUv; varying vec4 vTint; varying float vGlow;
      void main() {
        vec4 t = texture2D(sheet, vUv);
        float a = t.a * vTint.a;
        if (a < 0.004) discard;
        gl_FragColor = vec4(t.rgb * vTint.rgb * vTint.a, a * (1.0 - vGlow));
      }`,
  });
}

// One draw call for up to `max` sprites
class SpriteBatch {
  constructor(max) {
    this.max = max;
    const geo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    geo.index = plane.index;
    geo.setAttribute('position', plane.attributes.position);
    this.spot = new Float32Array(max * 4);
    this.tint = new Float32Array(max * 4);
    this.look = new Float32Array(max * 4);
    this.aim = new Float32Array(max * 3);
    for (const [name, size] of [['spot', 4], ['tint', 4], ['look', 4], ['aim', 3]]) {
      geo.setAttribute(name, new THREE.InstancedBufferAttribute(this[name], size).setUsage(THREE.DynamicDrawUsage));
    }
    this.mesh = new THREE.Mesh(geo, spriteMaterial());
    this.mesh.frustumCulled = false;
    this.count = 0;
  }

  put(x, y, z, size, r, g, b, a, turn, frame, glow, stretch, ax = 0, ay = 0, az = 0) {
    if (this.count >= this.max) return;
    const i = this.count * 4;
    const k = this.count * 3;
    this.count += 1;
    this.spot[i] = x; this.spot[i + 1] = y; this.spot[i + 2] = z; this.spot[i + 3] = size;
    this.tint[i] = r; this.tint[i + 1] = g; this.tint[i + 2] = b; this.tint[i + 3] = a;
    this.look[i] = turn; this.look[i + 1] = frame; this.look[i + 2] = glow; this.look[i + 3] = stretch;
    this.aim[k] = ax; this.aim[k + 1] = ay; this.aim[k + 2] = az;
  }

  flush() {
    const geo = this.mesh.geometry;
    geo.instanceCount = this.count;
    for (const [name, size] of [['spot', 4], ['tint', 4], ['look', 4], ['aim', 3]]) {
      const attr = geo.attributes[name];
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, Math.max(1, this.count) * size);
      attr.needsUpdate = true;
    }
    this.count = 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/* ---------- effects ---------- */

const CHIPS = 260;

export class Effects {
  // density scales every cloud; 1 on a computer, less on a phone
  constructor(scene, { density = 1, floor = () => 0, lights = 2 } = {}) {
    this.scene = scene;
    this.density = density;
    this.floor = floor;
    this.parts = [];
    this.batch = new SpriteBatch(Math.round(3200 * density) + 400);
    this.batch.mesh.renderOrder = 6;
    this.marks = new SpriteBatch(210);
    this.marks.mesh.renderOrder = 1;
    this.scars = [];
    this.drips = [];
    scene.add(this.marks.mesh, this.batch.mesh);

    const chip = new THREE.BoxGeometry(1, 1, 1);
    this.chips = new THREE.InstancedMesh(chip, new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.2 }), CHIPS);
    this.chips.frustumCulled = false;
    this.chips.castShadow = true;
    this.chips.setColorAt(0, swatch.set('#fff'));
    this.chipList = Array.from({ length: CHIPS }, () => ({ life: 0 }));
    this.nextChip = 0;
    this.dummy = new THREE.Object3D();
    this.dummy.scale.setScalar(0);
    this.dummy.updateMatrix();
    for (let i = 0; i < CHIPS; i += 1) this.chips.setMatrixAt(i, this.dummy.matrix);
    scene.add(this.chips);

    // A fixed set of lights: adding lights later would rebuild every shader
    this.lamps = Array.from({ length: lights }, () => {
      const light = new THREE.PointLight(0xffa050, 0, 34, 1.6);
      scene.add(light);
      return { light, life: 0, full: 1, power: 0 };
    });
    this.fires = [];
  }

  // o: { v:[x,y,z], from, to, size, grow, life, alpha, frame, turn, spin, glow, gravity, drag, stretch, flat, fadeIn, bounce }
  add(x, y, z, o) {
    if (this.parts.length > this.batch.max) this.parts.shift();
    const [vx, vy, vz] = o.v ?? [0, 0, 0];
    const c0 = rgb(o.from ?? '#ffffff');
    this.parts.push({
      x, y, z, vx, vy, vz, c0, c1: o.to ? rgb(o.to) : c0, size: o.size ?? 1, grow: o.grow ?? 0, life: o.life, full: o.life, alpha: o.alpha ?? 1,
      frame: o.frame ?? FRAME.smoke + Math.floor(Math.random() * 4), turn: o.turn ?? rnd(1), spin: o.spin ?? 0, glow: o.glow ?? 0,
      gravity: o.gravity ?? 0, drag: o.drag ?? 0, stretch: o.flat ? -1 : o.stretch ?? 0, fadeIn: o.fadeIn ?? 0, bounce: o.bounce ?? false,
    });
  }

  chip(x, y, z, v, color, size, life = 2.2, trail = null) {
    const c = this.chipList[this.nextChip];
    Object.assign(c, {
      x, y, z, vx: v[0], vy: v[1], vz: v[2], size, life, trail, rx: rnd(6), ry: rnd(6), rz: rnd(6), sx: rnd(18), sy: rnd(18), sz: rnd(18), wait: 0,
    });
    this.chips.setColorAt(this.nextChip, swatch.set(color));
    this.chips.instanceColor.needsUpdate = true;
    this.nextChip = (this.nextChip + 1) % CHIPS;
  }

  flash(x, y, z, power, life, color = 0xffa050) {
    const lamp = this.lamps.reduce((a, b) => (b.life / b.full * b.power < a.life / a.full * a.power ? b : a), this.lamps[0]);
    if (!lamp) return;
    lamp.light.position.set(x, y, z);
    lamp.light.color.set(color);
    Object.assign(lamp, { life, full: life, power });
  }

  scar(x, y, z, size, alpha = 0.75, color = '#140d09') {
    this.scars.push({ x, y, z, size, alpha, turn: rnd(6), c: rgb(color) });
    if (this.scars.length > 120) this.scars.shift();
  }

  // Oil from a leaking engine; kept apart so that it never pushes out the scorch marks
  drip(x, y, z, size) {
    this.drips.push({ x, y, z, size, turn: rnd(6) });
    if (this.drips.length > 80) this.drips.shift();
  }

  burn(x, y, z, life, size = 1) {
    this.fires.push({ x, y, z, life, full: life, size, wait: 0 });
  }

  /* ----- recipes ----- */

  flame(x, y, z, size, push = [0, 0, 0]) {
    this.add(x, y, z, { v: [push[0] + rnd(1.2), push[1] + 2.6 + rnd(1.4), push[2] + rnd(1.2)], from: '#ffc45e', to: '#c92a06', size: size * 1.15, grow: -size * 0.45, life: 0.42 + Math.random() * 0.25, alpha: 0.9, frame: FRAME.flame + (Math.random() < 0.5 ? 1 : 0), turn: rnd(6), spin: rnd(3), glow: 0.88, fadeIn: 0.12 });
  }

  soot(x, y, z, size, dark = '#2b2522', alpha = 0.55) {
    this.add(x, y, z, { v: [rnd(1.2) + 0.8, 3.4 + rnd(1), rnd(1.2) - 0.6], from: dark, to: '#5d554d', size, grow: size * 2.2, life: 1.5 + Math.random() * 0.9, alpha, spin: rnd(0.8), drag: 0.6, fadeIn: 0.12 });
  }

  sparks(x, y, z, count, speed, dir = [0, 0, 0], color = '#ffd27a') {
    for (let i = 0; i < count * this.density; i += 1) {
      this.add(x, y, z, { v: [dir[0] + rnd(speed), dir[1] + Math.random() * speed * 0.55, dir[2] + rnd(speed)], from: '#fff6d8', to: color, size: 0.2 + Math.random() * 0.14, life: 0.22 + Math.random() * 0.4, frame: FRAME.streak, stretch: 5, glow: 1, gravity: 26, drag: 0.8, bounce: true });
    }
  }

  dust(x, y, z, size, color, v = [0, 1, 0], alpha = 0.4, life = 1.3) {
    this.add(x, y, z, { v, from: color, size, grow: size * 1.9, life: life * (0.75 + Math.random() * 0.5), alpha, drag: 1.7, spin: rnd(0.9), fadeIn: 0.1 });
  }

  splash(x, y, z, count, v, color, size = 0.5) {
    for (let i = 0; i < count; i += 1) {
      this.add(x + rnd(0.8), y, z + rnd(0.8), { v: [v[0] + rnd(6), v[1] + Math.random() * 5, v[2] + rnd(6)], from: color, size: size * (0.5 + Math.random()), life: 0.45 + Math.random() * 0.3, frame: FRAME.drop, gravity: 20, stretch: 1.5, alpha: 0.9 });
    }
  }

  muzzle(x, y, z, dx, dz) {
    this.add(x + dx * 0.8, y, z + dz * 0.8, { from: '#fff3c0', to: '#ff9a2a', size: 2 + Math.random() * 0.9, life: 0.06, frame: FRAME.star, turn: rnd(6), glow: 1 });
    this.add(x + dx * 1.7, y, z + dz * 1.7, { v: [dx, 0, dz], from: '#ffe08a', to: '#ff7a1a', size: 0.8, stretch: 3.6, life: 0.06, frame: FRAME.streak, glow: 1 });
    this.add(x + dx * 2, 0.14, z + dz * 2, { from: '#ffb84a', size: 7, life: 0.07, frame: FRAME.glow, flat: true, glow: 1, alpha: 0.4 });
    if (Math.random() < 0.5) this.dust(x + dx, y, z + dz, 0.6, '#d9d0c2', [dx * 4, 1.4, dz * 4], 0.28, 0.5);
    // Brass goes out to the side
    this.chip(x, y, z, [dz * 5 + rnd(2), 4 + rnd(2), -dx * 5 + rnd(2)], '#d9a637', [0.09, 0.09, 0.26], 0.9);
  }

  // size 1 is a mine, 2 a car
  explosion(x, y, z, k, ground = '#8a6a48') {
    const n = (count) => Math.round(count * k * this.density);
    y = Math.max(y, 0.3);
    this.add(x, y + 1, z, { from: '#fff0c8', to: '#ff9c3c', size: 11 * k ** 0.8, life: 0.11, frame: FRAME.glow, glow: 1, alpha: 0.8 });
    this.add(x, y + 1, z, { from: '#fff4cc', to: '#ff9a30', size: 7.5 * k ** 0.8, life: 0.1, frame: FRAME.star, turn: rnd(6), glow: 1 });
    this.add(x, 0.16, z, { from: '#ffdca0', to: '#c2873f', size: 2, grow: 15 * k, life: 0.42, frame: FRAME.ring, flat: true, glow: 0.7, alpha: 0.75 });
    this.add(x, 0.14, z, { from: '#ff9a3a', to: '#a82c08', size: 15 * k ** 0.8, life: 0.7, frame: FRAME.glow, flat: true, glow: 1, alpha: 0.45 });
    for (let i = 0; i < n(15); i += 1) {
      const a = Math.random() * 6.28;
      const s = (2 + Math.random() * 7) * Math.sqrt(k);
      this.add(x + rnd(2), y + 1, z + rnd(2), { v: [Math.cos(a) * s, 3 + Math.random() * 6, Math.sin(a) * s], from: i % 4 ? '#2a2320' : '#6b4a35', to: '#6a625a', size: 2.4 * k ** 0.5, grow: 4.6, life: 1.4 + Math.random() * 1.6, alpha: 0.72, drag: 1.9, spin: rnd(1), fadeIn: 0.16 });
    }
    for (let i = 0; i < n(20); i += 1) {
      const a = Math.random() * 6.28;
      const s = (5 + Math.random() * 13) * Math.sqrt(k);
      this.add(x + rnd(1.2), y + 0.7 + Math.random(), z + rnd(1.2), { v: [Math.cos(a) * s, 2 + Math.random() * 9, Math.sin(a) * s], from: i % 3 ? '#ffb347' : '#ffd98a', to: i % 3 ? '#a81f04' : '#f0600f', size: (2.8 + Math.random() * 2) * k ** 0.6, grow: 2.6, life: 0.45 + Math.random() * 0.5, frame: FRAME.flame + (i % 2), turn: rnd(6), spin: rnd(4), glow: 0.72, drag: 3.4 });
    }
    for (let i = 0; i < n(12); i += 1) {
      const a = Math.random() * 6.28;
      this.dust(x, 0.4, z, 2.2, ground, [Math.cos(a) * 15, 1.2, Math.sin(a) * 15], 0.42, 1.2);
    }
    this.sparks(x, y + 0.8, z, 22 * k, 34);
    for (let i = 0; i < n(9); i += 1) {
      this.chip(x + rnd(1.5), y + 0.8, z + rnd(1.5), [rnd(24), 8 + Math.random() * 11, rnd(24)], ['#241c17', '#4b3a2c', '#7b5b3a'][i % 3], [0.2 + Math.random() * 0.4, 0.1 + Math.random() * 0.2, 0.3 + Math.random() * 0.5], 2.6, i % 3 === 0 ? 'fire' : null);
    }
    if (y < 1.6) this.scar(x, 0.07, z, 7.5 * k ** 0.7);
    this.flash(x, y + 4.5, z, 210 * k ** 0.7, 0.5);
  }

  splinters(x, y, z, vx, vz, colors, count = 9) {
    for (let i = 0; i < count; i += 1) {
      this.chip(x + rnd(1), y + 0.5 + Math.random(), z + rnd(1), [vx + rnd(9), 4 + Math.random() * 6, vz + rnd(9)], colors[i % colors.length], [0.12 + Math.random() * 0.12, 0.08, 0.5 + Math.random() * 0.7], 1.8);
    }
  }

  /* ----- per frame ----- */

  update(dt) {
    const { batch } = this;
    let alive = 0;
    for (const f of this.fires) {
      f.life -= dt;
      f.wait -= dt;
      if (f.wait > 0) continue;
      f.wait = 0.05 / this.density;
      const s = f.size * Math.min(1, f.life / f.full + 0.35);
      this.flame(f.x + rnd(s), f.y + 0.3, f.z + rnd(s), 1.5 * s);
      if (Math.random() < 0.3) this.soot(f.x, f.y + 1.4, f.z, 0.8 * s, '#2a2421', 0.4);
    }
    this.fires = this.fires.filter((f) => f.life > 0);
    for (const p of this.parts) {
      p.life -= dt;
      if (p.life <= 0) continue;
      this.parts[alive] = p;
      alive += 1;
      const keep = p.drag ? Math.exp(-p.drag * dt) : 1;
      p.vx *= keep;
      p.vz *= keep;
      p.vy = p.vy * keep - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.gravity && p.y < 0.06) {
        if (p.bounce) {
          p.y = 0.06;
          p.vy *= -0.4;
        } else {
          p.life = 0;
          continue;
        }
      }
      p.turn += p.spin * dt;
      const t = p.life / p.full;
      const age = 1 - t;
      const size = p.size + p.grow * (1 - t * t);
      const a = p.alpha * (p.fadeIn && age < p.fadeIn ? age / p.fadeIn : Math.min(1, t * 1.6));
      batch.put(p.x, p.y, p.z, size, lerp(p.c0[0], p.c1[0], age), lerp(p.c0[1], p.c1[1], age), lerp(p.c0[2], p.c1[2], age), a, p.turn, p.frame, p.glow, p.stretch, p.vx, p.vy, p.vz);
    }
    this.parts.length = alive;
    batch.flush();
    for (const s of this.scars) this.marks.put(s.x, s.y, s.z, s.size, s.c[0], s.c[1], s.c[2], s.alpha, s.turn, FRAME.scorch, 0, -1);
    for (const s of this.drips) this.marks.put(s.x, s.y, s.z, s.size, 0.03, 0.022, 0.016, 0.85, s.turn, FRAME.glow, 0, -1);
    this.marks.flush();
    this.updateChips(dt);
    for (const lamp of this.lamps) {
      lamp.life = Math.max(0, lamp.life - dt);
      lamp.light.intensity = lamp.power * (lamp.life / lamp.full) ** 2;
    }
  }

  updateChips(dt) {
    const d = this.dummy;
    this.chipList.forEach((c, i) => {
      if (c.life <= 0) return;
      c.life -= dt;
      c.vy -= 24 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      const floor = this.floor(c.x, c.z) + 0.08;
      if (c.y < floor) {
        c.y = floor;
        c.vy = Math.abs(c.vy) > 2 ? -c.vy * 0.36 : 0;
        const rub = c.vy ? 0.62 : 0.8;
        c.vx *= rub;
        c.vz *= rub;
        c.sx *= rub;
        c.sy *= rub;
        c.sz *= rub;
      }
      c.rx += c.sx * dt;
      c.ry += c.sy * dt;
      c.rz += c.sz * dt;
      if (c.trail && (c.wait -= dt) <= 0 && c.vy) {
        c.wait = 0.04;
        this.flame(c.x, c.y, c.z, 0.8);
        this.soot(c.x, c.y, c.z, 0.5, '#3a322d', 0.4);
      }
      d.position.set(c.x, c.y, c.z);
      d.rotation.set(c.rx, c.ry, c.rz);
      const k = c.life > 0 ? Math.min(1, c.life * 3) : 0;
      d.scale.set(c.size[0] * k, c.size[1] * k, c.size[2] * k);
      d.updateMatrix();
      this.chips.setMatrixAt(i, d.matrix);
    });
    this.chips.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.batch.dispose();
    this.marks.dispose();
    this.chips.geometry.dispose();
    this.chips.material.dispose();
    this.chips.dispose();
  }
}
