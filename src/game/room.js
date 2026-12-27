// The workshop itself: concrete, steel and mud, weapons on the wall, neon, and the yard behind the door
import * as THREE from 'three';
import { Kit, propMaterial } from './props.js';
import { showpiece, surface } from './gear.js';
import { SKULL } from './icons.js';

export const DOOR_Z = -9;
const FRONT = 28; // the hall reaches behind the camera, which stands far back on tall screens
const HEAD = '"Saira Extra Condensed", "Saira Condensed", "Arial Narrow", Arial, sans-serif';
const DIRT = `"Rubik Dirt", ${HEAD}`;
const rnd = (k) => (Math.random() - 0.5) * k;

const picture = (canvas, colour = true) => {
  const tex = new THREE.CanvasTexture(canvas);
  if (colour) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};
const sheet = (w, h) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d')];
};

/* ---------- floor ---------- */

// Outline of a puddle or a lump of mud around a point
function blob(ctx, x, y, r, seed, stretch = 1) {
  ctx.beginPath();
  for (let i = 0; i <= 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    const k = r * (0.74 + 0.16 * Math.sin(a * 3 + seed) + 0.1 * Math.sin(a * 5 + seed * 2.3) + 0.06 * Math.sin(a * 9 + seed * 4.1));
    ctx.lineTo(x + Math.cos(a) * k * stretch, y + Math.sin(a) * k);
  }
  ctx.closePath();
}

// Damp concrete: a colour map, and a gloss map in which the puddles mirror the lights
function floorTextures() {
  const N = 1024;
  const [canvas, ctx] = sheet(N * 2, N * 2);
  const [gloss, wet] = sheet(N, N);
  ctx.scale(2, 2);
  ctx.fillStyle = '#4a4641';
  ctx.fillRect(0, 0, N, N);
  wet.fillStyle = '#00a800';
  wet.fillRect(0, 0, N, N);
  for (let i = 0; i < 2600; i += 1) {
    const [x, y, r] = [Math.random() * N, Math.random() * N, Math.random() ** 3 * 46 + 1];
    ctx.globalAlpha = 0.05 + Math.random() * 0.1;
    ctx.fillStyle = i % 2 ? '#1f1c19' : '#79726a';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
    wet.globalAlpha = 0.12;
    wet.fillStyle = i % 2 ? '#006a00' : '#00d000';
    wet.beginPath();
    wet.arc(x, y, r * 1.2, 0, 7);
    wet.fill();
  }
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = '#1c1916';
  ctx.lineWidth = 4;
  for (const p of [0, 256, 512, 768, 1024]) {
    ctx.strokeRect(p, -10, 0, 1050);
    ctx.strokeRect(-10, p, 1050, 0);
  }
  const mud = (x, y, r, seed, stretch, strength = 1) => {
    ctx.globalAlpha = 0.5 * strength;
    ctx.fillStyle = '#38271b';
    blob(ctx, x, y, r, seed, stretch);
    ctx.fill();
    ctx.globalAlpha = 0.45 * strength;
    ctx.fillStyle = '#4c3423';
    blob(ctx, x + r * 0.08, y - r * 0.06, r * 0.72, seed + 1, stretch);
    ctx.fill();
    wet.globalAlpha = 0.5 * strength;
    wet.fillStyle = '#007400';
    blob(wet, x, y, r, seed, stretch);
    wet.fill();
  };
  const puddle = (x, y, r, seed, stretch = 1.5) => {
    mud(x, y, r * 1.24, seed, stretch, 0.8);
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = '#2b1e15';
    blob(ctx, x, y, r, seed, stretch);
    ctx.fill();
    wet.globalAlpha = 1;
    wet.fillStyle = '#001400';
    blob(wet, x, y, r, seed, stretch);
    wet.fill();
  };
  const splatter = (x, y, r, count) => {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * 7;
      const far = Math.random() ** 0.6 * r;
      ctx.globalAlpha = 0.35 + Math.random() * 0.4;
      ctx.fillStyle = i % 3 ? '#38271b' : '#503725';
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * far, y + Math.sin(a) * far, 1 + Math.random() ** 3 * 9, 1 + Math.random() ** 3 * 6, a, 0, 7);
      ctx.fill();
    }
  };
  const [bare, plain] = sheet(N, N);
  const [bareGloss, plainWet] = sheet(N / 2, N / 2);
  // The floor in front of the bay stays free of paint
  mud(250, 210, 90, 2, 1.4, 0.7);
  mud(760, 520, 120, 5, 1.3, 0.6);
  puddle(300, 180, 46, 7);
  puddle(720, 330, 60, 3, 1.8);
  plain.drawImage(canvas, 0, 0, N, N);
  plainWet.drawImage(gloss, 0, 0, N / 2, N / 2);
  ctx.globalAlpha = 1;

  // Mud dragged in from the door, with the print of the tyres
  for (const [x, y, r, seed, st] of [[512, 60, 150, 1, 1.5], [470, 200, 90, 4, 0.9], [566, 280, 84, 6, 0.8], [512, 330, 120, 8, 1.2], [380, 640, 110, 3, 1.3], [660, 660, 96, 9, 1.2]]) mud(x, y, r, seed, st);
  for (const x of [468, 556]) {
    for (let y = -10; y < 400; y += 11) {
      const bend = Math.sin(y * 0.008) * 5;
      ctx.globalAlpha = 0.55 * (1 - y / 760);
      ctx.fillStyle = y % 22 ? '#1b120c' : '#5b3f2a';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(x + bend + side * 9, y);
        ctx.rotate(side * 0.5);
        ctx.fillRect(-9, -3, 18, 6);
        ctx.restore();
      }
    }
  }
  splatter(512, 160, 210, 420);
  splatter(512, 560, 330, 520);
  for (const [x, y, r, seed, st] of [[330, 470, 46, 2, 1.5], [716, 560, 58, 5, 1.6], [604, 742, 40, 8, 1.9], [420, 90, 34, 4, 2.1]]) puddle(x, y, r, seed, st);
  // Hazard ring around the turntable, worn by tyres
  ctx.globalAlpha = 0.9;
  for (let i = 0; i < 44; i += 1) {
    ctx.fillStyle = i % 2 ? '#15120f' : '#e08a1a';
    ctx.beginPath();
    const [a, b] = [(i / 44) * Math.PI * 2, ((i + 1) / 44) * Math.PI * 2];
    ctx.arc(512, 512, 176, a, b);
    ctx.arc(512, 512, 157, b - 0.05, a - 0.05, true);
    ctx.fill();
  }
  ctx.fillStyle = '#d9d0bf';
  ctx.font = `900 96px ${HEAD}`;
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.62;
  ctx.fillText('01', 318, 742);
  for (const y of [736, 772]) {
    ctx.beginPath();
    ctx.moveTo(490, y);
    ctx.lineTo(512, y - 24);
    ctx.lineTo(534, y);
    ctx.lineTo(534, y + 12);
    ctx.lineTo(512, y - 12);
    ctx.lineTo(490, y + 12);
    ctx.fill();
  }
  // Scuffs over the paint
  for (let i = 0; i < 900; i += 1) {
    const a = Math.random() * 7;
    const r = 150 + Math.random() * 34;
    ctx.globalAlpha = 0.25 + Math.random() * 0.45;
    ctx.fillStyle = i % 4 ? '#3b332c' : '#4c3423';
    ctx.fillRect(512 + Math.cos(a) * r, 512 + Math.sin(a) * r, 1 + Math.random() ** 2 * 8, 1 + Math.random() * 2.4);
  }
  return [[picture(canvas), picture(gloss, false)], [picture(bare), picture(bareGloss, false)]];
}

/* ---------- outside ---------- */

// Churned mud in front of the door; its wet ruts mirror the evening sky
function yardTexture() {
  const [canvas, ctx] = sheet(1024, 512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  [[0, '#4d2a1f'], [0.25, '#45291d'], [1, '#2a1c14']].forEach(([at, c]) => g.addColorStop(at, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 1700; i += 1) {
    const y = Math.random() ** 0.6 * 512;
    ctx.globalAlpha = (y / 512) * (0.08 + Math.random() * 0.16);
    ctx.fillStyle = i % 2 ? '#150d08' : '#6b442c';
    ctx.beginPath();
    ctx.ellipse(Math.random() * 1024, y, Math.random() ** 3 * 34 + 2, Math.random() ** 3 * 12 + 1, 0, 0, 7);
    ctx.fill();
  }
  // Ruts straight ahead to the track, and those of the cars that come and go sideways
  const rut = (width, path) => {
    for (const [c, w, a] of [['#120b07', width, 0.6], ['#e58a4c', width * 0.26, 0.42]]) {
      ctx.globalAlpha = a;
      ctx.strokeStyle = c;
      ctx.lineWidth = w;
      ctx.beginPath();
      path(c === '#120b07' ? 0 : width * 0.2);
      ctx.stroke();
    }
  };
  for (const wheel of [-22, 22]) {
    rut(13, (d) => { ctx.moveTo(512 + wheel + d, 512); ctx.bezierCurveTo(512 + wheel + d, 340, 512 + wheel * 0.9 + d, 160, 512 + wheel * 0.7 + d, 0); });
    for (const side of [-1, 1]) rut(8, (d) => { ctx.moveTo(512 + wheel + d, 512); ctx.bezierCurveTo(512 + wheel, 400, 512 + side * (90 - wheel * side), 330 + wheel, 512 + side * 560, 320 + wheel + d); });
  }
  for (const [x, y, r] of [[330, 250, 40], [690, 190, 34], [610, 400, 30], [400, 420, 26]]) {
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#1a100b';
    blob(ctx, x, y, r, x, 2.8);
    ctx.fill();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#d97b45';
    blob(ctx, x, y - r * 0.1, r * 0.72, x, 3);
    ctx.fill();
  }
  return picture(canvas);
}

// Last light over the arena: floodlights, a grandstand and smoke
function duskTexture() {
  const [canvas, ctx] = sheet(2048, 1024);
  ctx.scale(2, 2);
  const g = ctx.createLinearGradient(0, 0, 0, 380);
  [[0, '#191521'], [0.34, '#3b2230'], [0.6, '#8a3426'], [0.8, '#e2622a'], [0.93, '#ffb257'], [1, '#ffd58e']].forEach(([at, c]) => g.addColorStop(at, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 512);
  // Torn clouds
  for (let i = 0; i < 90; i += 1) {
    const y = 30 + Math.random() * 250;
    ctx.globalAlpha = 0.05 + Math.random() * 0.1;
    ctx.fillStyle = y > 190 ? (i % 2 ? '#ff9a55' : '#5a2422') : '#120e17';
    ctx.beginPath();
    ctx.ellipse(Math.random() * 1024, y, 40 + Math.random() * 150, 3 + Math.random() * 12, -0.05, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const sun = ctx.createRadialGradient(532, 352, 0, 532, 352, 210);
  [[0, 'rgba(255,244,205,1)'], [0.13, 'rgba(255,206,120,0.9)'], [1, 'rgba(255,120,40,0)']].forEach(([at, c]) => sun.addColorStop(at, c));
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 1024, 512);
  [['#6d2c20', 350, 26, 0.007], ['#3f1c16', 364, 16, 0.013]].forEach(([c, y, h, f], n) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, 512);
    for (let x = 0; x <= 1024; x += 6) ctx.lineTo(x, y - (Math.sin(x * f + n * 2) + Math.sin(x * f * 2.7 + n) * 0.5) * h);
    ctx.lineTo(1024, 512);
    ctx.fill();
  });
  // Grandstands left and right of the entrance to the track, with a crowd
  ctx.fillStyle = '#150d0b';
  for (const side of [-1, 1]) {
    const x = 512 + side * 60;
    ctx.beginPath();
    ctx.moveTo(x, 376);
    ctx.lineTo(x + side * 20, 356);
    ctx.lineTo(x + side * 220, 322);
    ctx.lineTo(x + side * 520, 318);
    ctx.lineTo(x + side * 520, 380);
    ctx.fill();
    ctx.fillRect(Math.min(x + side * 96, x + side * 330), 296, 234, 7);
    for (let i = 0; i < 5; i += 1) ctx.fillRect(x + side * (100 + i * 55), 298, 3, 40);
    for (let i = 0; i < 260; i += 1) {
      const d = 24 + Math.random() * 470;
      ctx.globalAlpha = 0.4 + Math.random() * 0.5;
      ctx.fillStyle = ['#b5502c', '#3a221c', '#e8a35e', '#5e2c20'][i % 4];
      ctx.beginPath();
      ctx.arc(x + side * d, 372 - Math.min(48, d * 0.24) * Math.random(), 1.8, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#150d0b';
  }
  // Masts of light
  for (const [x, h] of [[402, 150], [622, 142], [268, 176], [770, 170]]) {
    ctx.fillStyle = '#120b09';
    ctx.fillRect(x - 1.6, 376 - h, 3.2, h);
    ctx.fillRect(x - 17, 366 - h, 34, 15);
    ctx.fillStyle = '#fff6d8';
    for (let i = 0; i < 10; i += 1) ctx.fillRect(x - 15 + (i % 5) * 6.2, 368 - h + Math.floor(i / 5) * 6, 4.6, 4.4);
    const flare = ctx.createRadialGradient(x, 373 - h, 0, x, 373 - h, 74);
    [[0, 'rgba(255,240,205,0.85)'], [0.2, 'rgba(255,214,150,0.3)'], [1, 'rgba(255,190,110,0)']].forEach(([at, c]) => flare.addColorStop(at, c));
    ctx.fillStyle = flare;
    ctx.fillRect(x - 80, 290 - h, 160, 160);
  }
  ctx.fillStyle = '#4d2a1f';
  ctx.fillRect(0, 376, 1024, 136);
  return picture(canvas);
}

/* ---------- signs and screens ---------- */

const drawSkull = (ctx, x, y, size, fill) => {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 64, size / 64);
  ctx.fillStyle = fill;
  ctx.fill(new Path2D(SKULL), 'evenodd');
  ctx.restore();
};

// Light box over the door
function titleSign() {
  const [canvas, ctx] = sheet(2048, 300);
  ctx.fillStyle = '#0b0908';
  ctx.fillRect(0, 0, 2048, 300);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `400 230px ${DIRT}`;
  for (const [blur, alpha] of [[46, 0.8], [0, 1]]) {
    ctx.globalAlpha = alpha;
    ctx.shadowColor = '#ff5a14';
    ctx.shadowBlur = blur;
    ctx.fillStyle = blur ? '#ff6a1e' : '#ffe9cf';
    ctx.fillText('LUMPUR', 480, 164, 880);
    ctx.fillText('MAUT', 1610, 164, 640);
    drawSkull(ctx, 1086, 150, 236, blur ? '#ff6a1e' : '#ff7a2a');
  }
  return picture(canvas);
}

// Emblem sprayed on the wall, runs and overspray included
function mural() {
  const [canvas, ctx] = sheet(1024, 1024);
  drawSkull(ctx, 512, 450, 800, '#c9bda6');
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 700; i += 1) {
    ctx.globalAlpha = 0.06 + Math.random() * 0.2;
    ctx.fillStyle = i % 3 ? '#4a3527' : '#efe6d4';
    ctx.beginPath();
    ctx.arc(Math.random() * 1024, Math.random() * 1024, Math.random() ** 3 * 60 + 2, 0, 7);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#c9bda6';
  for (let i = 0; i < 16; i += 1) {
    const x = 300 + Math.random() * 424;
    const long = 30 + Math.random() ** 2 * 190;
    ctx.globalAlpha = 0.55 + Math.random() * 0.3;
    ctx.fillRect(x, 800, 3 + Math.random() * 6, long);
  }
  for (let i = 0; i < 500; i += 1) {
    const a = Math.random() * 7;
    const r = 330 + Math.random() ** 2 * 190;
    ctx.globalAlpha = 0.1 + Math.random() * 0.35;
    ctx.beginPath();
    ctx.arc(512 + Math.cos(a) * r, 450 + Math.sin(a) * r, Math.random() * 3.4, 0, 7);
    ctx.fill();
  }
  return picture(canvas);
}

function neon() {
  const [canvas, ctx] = sheet(1024, 300);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `900 190px ${HEAD}`;
  ctx.shadowColor = '#ff3a1a';
  for (const [w, blur, c] of [[16, 42, '#c4200c'], [9, 16, '#ff5a30'], [3.4, 0, '#fff0e2']]) {
    ctx.shadowBlur = blur;
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.strokeText('TANPA REM', 512, 150, 960);
  }
  return picture(canvas);
}

// Two monitors over the bench: a lap trace and a car check
function screens() {
  const [canvas, ctx] = sheet(1024, 288);
  ctx.fillStyle = '#07100f';
  ctx.fillRect(0, 0, 1024, 288);
  for (const x of [0, 520]) {
    ctx.strokeStyle = 'rgba(94,230,210,0.14)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 11; i += 1) ctx.strokeRect(x + 12 + i * 48, 52, 0, 222);
    for (let i = 0; i < 6; i += 1) ctx.strokeRect(x + 12, 52 + i * 44, 480, 0);
  }
  ctx.font = `800 34px ${HEAD}`;
  ctx.fillStyle = '#5ee6d2';
  ctx.fillText('PUTARAN TERBAIK', 14, 36);
  ctx.fillText('CEK MOBIL', 534, 36);
  ctx.lineWidth = 4;
  for (const [c, f, h] of [['#ff7a2a', 0.021, 54], ['#5ee6d2', 0.034, 34]]) {
    ctx.strokeStyle = c;
    ctx.beginPath();
    for (let x = 0; x <= 480; x += 6) ctx.lineTo(12 + x, 164 - (Math.sin(x * f) + Math.sin(x * f * 2.3) * 0.6) * h);
    ctx.stroke();
  }
  ['MESIN', 'BAN', 'SENJATA', 'BODI'].forEach((name, i) => {
    ctx.fillStyle = '#e9dfc8';
    ctx.fillText(name, 540, 96 + i * 52);
    ctx.fillStyle = 'rgba(233,223,200,0.16)';
    ctx.fillRect(700, 72 + i * 52, 300, 24);
    ctx.fillStyle = i === 3 ? '#ffb020' : '#ff6a1e';
    ctx.fillRect(700, 72 + i * 52, [264, 210, 288, 150][i], 24);
  });
  return picture(canvas);
}

// Light that spreads from a point; ring: around the turntable
function glowTexture(ring = false) {
  const [canvas, ctx] = sheet(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  (ring ? [[0, '#000000'], [0.6, '#000000'], [0.64, '#ff9a4a'], [0.72, '#7a3a14'], [0.86, '#1f0e05'], [1, '#000000']]
    : [[0, '#ffffff'], [0.3, '#5a5a5a'], [1, '#000000']]).forEach(([at, c]) => g.addColorStop(at, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return picture(canvas);
}
// Falls off along a beam of light, soft at its sides
function beamTexture() {
  const [canvas, ctx] = sheet(64, 256);
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, 'rgb(150,150,150)');
  g.addColorStop(0.5, 'rgb(50,50,50)');
  g.addColorStop(1, 'rgb(0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  return picture(canvas);
}

/* ---------- building ---------- */

const [WALL, RIB, RIB2, CONCRETE, BEAM, STEEL, ORANGE] = [0x4a4540, 0x3c4245, 0x343a3d, 0x59534c, 0x2b2f32, 0x83898c, 0xe0721a];

// Ceiling, beams and what hangs from them. The big lamp shines through all this, so none of it casts a shadow.
function roof(k) {
  const long = FRONT - DOOR_Z;
  const mid = (FRONT + DOOR_Z) / 2;
  k.box(20.4, 0.12, long + 0.4, 0x1c1d1f, 0, 7.6, mid);
  for (let z = -7.5; z < FRONT; z += 5) {
    // Lattice girders
    k.box(19.7, 0.12, 0.2, BEAM, 0, 7.2, z).box(19.7, 0.12, 0.2, BEAM, 0, 6.34, z);
    for (let i = 0; i < 12; i += 1) k.bar([-9.8 + i * 1.633, i % 2 ? 7.18 : 6.36, z], [-9.8 + (i + 1) * 1.633, i % 2 ? 6.36 : 7.18, z], 0.045, BEAM, 4);
  }
  for (const x of [-3.4, 3.4]) for (const z of [-4.5, 0.5, 5.5]) k.box(0.34, 0.1, 3.7, 0x17181a, x, 6.18, z).box(0.03, 0.5, 0.03, 0x17181a, x, 6.46, z);
  // Air duct with collars
  k.cyl(0.42, 0.42, long, 14, 0x6f767a, 8.3, 6.05, mid, { turn: [Math.PI / 2, 0, 0] });
  for (let z = -8; z < FRONT; z += 2.4) k.cyl(0.46, 0.46, 0.1, 14, 0x555c60, 8.3, 6.05, z, { turn: [Math.PI / 2, 0, 0] });
  // Travelling crane with a chain hoist
  k.box(19.6, 0.36, 0.22, ORANGE, 0, 5.72, -5.4).box(19.6, 0.06, 0.42, ORANGE, 0, 5.92, -5.4).box(19.6, 0.06, 0.42, ORANGE, 0, 5.52, -5.4);
  k.box(0.7, 0.5, 0.6, 0x2a2d30, 5.9, 5.2, -5.4).cyl(0.018, 0.018, 1.5, 5, STEEL, 5.86, 4.24, -5.4).cyl(0.018, 0.018, 1.5, 5, STEEL, 5.98, 4.24, -5.4).cyl(0.13, 0.13, 0.16, 10, 0xb8281a, 5.92, 3.45, -5.4).add(new THREE.TorusGeometry(0.13, 0.035, 6, 14, 4.4), STEEL, { at: [5.92, 3.2, -5.4], turn: [0, 0, 2.4] });
  k.cyl(0.02, 0.02, 1.1, 5, 0x1b1815, -6.6, 7.03, -5.2).cyl(0.09, 0.09, 0.08, 8, 0x35302b, -6.6, 7.5, -5.2);
}

// No two faces may share a plane where they overlap: they would flicker
function furnish(k) {
  const long = FRONT - DOOR_Z;
  const mid = (FRONT + DOOR_Z) / 2;
  // Side walls: a concrete kerb, ribbed steel, a painted line and pipes
  for (const side of [-1, 1]) {
    for (let i = 0, z = -8.8; z < FRONT; i += 1, z += 0.72) k.box(i % 2 ? 0.2 : 0.36, 6.4, 0.74, i % 2 ? RIB2 : RIB, side * 10, 4.4, z);
    k.box(0.62, 1.3, long, CONCRETE, side * 10, 0.65, mid).box(0.05, 0.13, long, ORANGE, side * 9.71, 1.12, mid);
    for (const [y, r, c] of [[4.95, 0.07, 0x8a3a1c], [5.2, 0.05, STEEL]]) k.cyl(r, r, long, 8, c, side * 9.66, y, mid, { turn: [Math.PI / 2, 0, 0] });
    for (let z = -6; z < FRONT; z += 4) k.box(0.3, 0.55, 0.12, BEAM, side * 9.72, 5.06, z);
  }
  // Back wall: cast panels between steel posts
  for (const side of [-1, 1]) {
    k.box(6.1, 4.6, 0.4, WALL, side * 6.95, 2.3, DOOR_Z); // ends where the lintel starts
    for (const [x, w] of [[5.9, 0.05], [7.9, 0.05]]) k.box(w, 4.6, 0.03, 0x211e1b, side * x, 2.31, DOOR_Z + 0.21);
    k.box(6.06, 0.5, 0.5, CONCRETE, side * 6.95, 0.25, DOOR_Z + 0.02);
    k.box(0.34, 4.7, 0.66, 0x24272a, side * 3.99, 2.35, DOOR_Z + 0.1).sign('stripes', 3.9, 0.3, side * 3.99, 2.3, DOOR_Z + 0.436, [0, 0, Math.PI / 2]);
    k.cyl(0.13, 0.15, 0.09, 12, 0x24272a, side * 3.99, 4.76, DOOR_Z + 0.24);
  }
  k.box(20, 3.1, 0.4, 0x3d3935, 0, 6.15, DOOR_Z).box(8.4, 0.34, 0.7, 0x24272a, 0, 4.72, DOOR_Z + 0.1);
  k.box(7.96, 1.32, 0.2, 0x17181a, 0, 5.72, DOOR_Z + 0.32);

  // Armoury: a board for the guns, a steel table with rockets and mines, crates
  k.box(4.9, 2.36, 0.09, 0x1d2022, -6.98, 2.9, DOOR_Z + 0.3).box(5.06, 0.08, 0.16, ORANGE, -6.98, 4.12, DOOR_Z + 0.32).box(5.06, 0.08, 0.16, 0x2b2f32, -6.98, 1.68, DOOR_Z + 0.32);
  for (const y of [2.16, 2.88, 3.6]) k.box(4.7, 0.045, 0.1, 0x3b4145, -6.98, y, DOOR_Z + 0.38);
  k.box(3.7, 0.1, 1.5, 0x3a3f42, -6.4, 1.02, -4.1).box(3.5, 0.02, 1.3, 0x6e1f16, -6.4, 1.082, -4.1);
  for (const [x, z] of [[-8.1, -4.72], [-4.7, -4.72], [-8.1, -3.48], [-4.7, -3.48]]) k.box(0.11, 0.97, 0.11, 0x24272a, x, 0.485, z);
  k.box(3.4, 0.05, 1.2, 0x2b2f32, -6.4, 0.3, -4.1);
  for (let i = 0; i < 3; i += 1) k.box(0.62, 0.36, 0.42, 0x50583a, -7.6 + i * 0.95, 0.51, -4.1).box(0.64, 0.05, 0.44, 0x394028, -7.6 + i * 0.95, 0.715, -4.1);
  for (const [x, z] of [[-5.75, -4.35], [-5.05, -4.4], [-5.4, -3.8]]) k.cyl(0.24, 0.32, 0.17, 6, 0x5d6a30, x, 1.177, z).cyl(0.07, 0.07, 0.09, 8, 0xe0421e, x, 1.307, z);
  k.box(1.15, 1.15, 1.15, 0x6b6d45, -9, 0.575, -7.5, { sign: 'peti' }).box(1.1, 1.1, 1.1, 0x5c5e3b, -9.05, 0.55, -6.1, { sign: 'peti', turn: [0, 0.18, 0] }).box(0.95, 0.95, 0.95, 0x6b6d45, -8.98, 1.625, -7.4, { sign: 'peti', turn: [0, 0.5, 0] });
  k.box(1.05, 0.88, 1, 0x6b6d45, -4.75, 0.44, -7.7, { sign: 'peti', turn: [0, -0.22, 0] });

  // Bench on the right: tool board, monitors, drawers
  k.box(0.1, 1.7, 4.6, 0x24363a, 9.62, 2.35, -2.4).box(1.25, 0.1, 5, 0x3a3f42, 9.05, 1.06, -2.4).box(1.05, 1, 0.1, 0x24272a, 9.05, 0.5, -4.8).box(1.05, 1, 0.1, 0x24272a, 9.05, 0.5, 0);
  k.box(1, 0.86, 1.5, 0xa82a18, 9.08, 0.5, -3.2);
  for (let i = 0; i < 3; i += 1) k.box(0.03, 0.22, 1.36, 0xc83a22, 8.57, 0.25 + i * 0.27, -3.2).box(0.05, 0.035, 0.7, 0xb9b4a8, 8.55, 0.31 + i * 0.27, -3.2);
  for (let i = 0; i < 8; i += 1) {
    const z = -4.35 + i * 0.42;
    k.box(0.05, 0.5 + (i % 3) * 0.2, 0.08, i % 4 === 1 ? 0xd0431f : 0xaeb2b4, 9.54, 2.5, z).box(0.08, 0.15, 0.19, 0x7d8386, 9.53, 2.8 + (i % 3) * 0.1, z);
  }
  k.box(0.09, 0.98, 3.2, 0x111214, 9.5, 3.86, -2.4);
  // Bench grinder, the source of the sparks back there
  k.box(0.3, 0.1, 0.24, 0x35302b, 9, 1.16, -1.2).cyl(0.13, 0.13, 0.34, 12, 0x3f6a72, 9, 1.33, -1.2, { turn: [1.57, 0, 0] });
  for (const z of [-1.44, -0.96]) k.cyl(0.17, 0.17, 0.06, 16, 0x9a948a, 9, 1.33, z, { turn: [1.57, 0, 0] });

  // Tyre rack beside the door, engine stand in front of it
  for (const x of [4.75, 9.05]) for (const z of [-8.55, -7.75]) k.box(0.09, 3.1, 0.09, 0x24272a, x, 1.55, z);
  for (const y of [0.42, 1.86]) for (const z of [-8.4, -7.9]) k.cyl(0.04, 0.04, 4.3, 8, STEEL, 6.9, y, z, { turn: [0, 0, Math.PI / 2] });
  k.box(1.3, 0.09, 0.9, 0xb8281a, 6.7, 0.24, -5.1).box(0.09, 0.9, 0.09, 0xb8281a, 6.15, 0.7, -5.1).box(0.09, 0.9, 0.09, 0xb8281a, 7.25, 0.7, -5.1).box(0.76, 0.58, 0.78, 0x3a3f42, 6.7, 1.0, -5.1).box(1.3, 0.1, 0.1, 0xb8281a, 6.7, 0.92, -5.1);
  for (const [x, z] of [[6.15, -5.45], [7.25, -5.45], [6.15, -4.75], [7.25, -4.75]]) k.cyl(0.1, 0.1, 0.07, 10, 0x15161a, x, 0.1, z, { turn: [0, 0, Math.PI / 2] });
  // Drums, gas bottles, compressor, stacks of old tyres
  for (const [x, z, n] of [[8.6, 3.6, 5], [8.7, 5.4, 4], [-8.7, 1.4, 4], [-8.6, 3.1, 2]]) {
    for (let i = 0; i < n; i += 1) k.add(new THREE.TorusGeometry(0.52, 0.24, 9, 20), 0x1f1d1b, { at: [x + rnd(0.12), 0.25 + i * 0.46, z + rnd(0.12)], turn: [Math.PI / 2, 0, 0] });
  }
  for (const [x, z, c] of [[-8.8, 5.2, 0x3f5a60], [-7.7, 5.7, 0xa82a18], [-8.9, -1.2, 0xe0721a], [-8.85, -0.05, 0x3f5a60]]) k.cyl(0.5, 0.5, 1.4, 18, c, x, 0.7, z, { shade: 0.15 }).cyl(0.53, 0.53, 0.07, 18, 0x1c1b1a, x, 0.48, z).cyl(0.53, 0.53, 0.07, 18, 0x1c1b1a, x, 0.95, z);
  for (const [x, c] of [[9.35, 0x2f6f9c], [8.95, 0xb3281c]]) k.cyl(0.18, 0.18, 1.5, 12, c, x, 0.75, 0.9).cyl(0.07, 0.12, 0.2, 10, 0xc9c0ae, x, 1.6, 0.9);
}

// Where the lamps shine from, in the colours of the car's reflections
function studio(renderer) {
  const scene = new THREE.Scene();
  const box = (w, h, d, color, x, y, z, side = THREE.FrontSide) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color, side }));
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  const bright = (m, k) => m.material.color.multiplyScalar(k);
  box(20, 8, 26, 0x2e2925, 0, 3.4, 4, THREE.BackSide);
  box(19.8, 0.1, 25.8, 0x2a231d, 0, -0.4, 4);
  for (const x of [-3.4, 3.4]) bright(box(0.5, 0.1, 13.5, 0xe8f0ff, x, 6.1, 1), 15);
  bright(box(0.1, 1.6, 9, 0xffe0bc, -9.7, 3.6, 4), 2.6);
  bright(box(0.1, 1, 9, 0xcfe2ff, 9.7, 4, 4), 2.6);
  bright(box(7.4, 4.4, 0.1, 0xff7a34, 0, 2.3, -8.8), 2.4);
  bright(box(7, 1.6, 0.1, 0xffead0, 0, 5, 16.6), 5);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const { texture } = pmrem.fromScene(scene, 0.015);
  pmrem.dispose();
  scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return texture;
}

/* ---------- all of it ---------- */

// Fills the scene; returns the parts that move or change their light
export function buildRoom(renderer, scene) {
  const material = propMaterial({}, undefined, { ROOM: '' });
  const mesh = (fill, cast = true) => {
    const k = new Kit();
    fill(k);
    const m = new THREE.Mesh(k.build(), material);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  };
  const lit = (map, w, h, at, turn = 0, more = {}) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, toneMapped: false, ...more }));
    m.position.set(...at);
    m.rotation.y = turn;
    scene.add(m);
    return m;
  };
  const added = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
  scene.environment = studio(renderer);

  const [bay, bare] = floorTextures();
  const ground = ([map, roughnessMap], z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(20, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughnessMap, roughness: 1, metalness: 0, envMapIntensity: 1.5 }));
    m.position.z = z;
    m.receiveShadow = true;
    return m;
  };
  const yard = new THREE.Mesh(new THREE.PlaneGeometry(40, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: yardTexture(), toneMapped: false }));
  yard.position.set(0, -0.02, DOOR_Z - 8);
  const dusk = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ map: duskTexture(), toneMapped: false }));
  dusk.position.set(0, 4.7, DOOR_Z - 16);
  scene.add(ground(bay, 0), ground(bare, 20), yard, dusk, mesh(furnish), mesh(roof, false));

  // Real parts for sale and spare: the same shapes the cars carry
  const show = (slot, level, frames, cast = true) => {
    for (const { bin, geo } of showpiece(slot, level, frames)) {
      const m = new THREE.Mesh(geo, surface(bin));
      m.castShadow = cast && bin !== 'glow';
      m.receiveShadow = true;
      scene.add(m);
    }
  };
  const hung = (x, y, scale) => ({ at: [x, y, DOOR_Z + 0.48], turn: [0, Math.PI / 2, 0], scale });
  show('gun', 0, [hung(-9.1, 2.98, 1.35)]);
  show('gun', 1, [hung(-7.5, 2.94, 1.35), hung(-9.1, 2.22, 1.35)]);
  show('gun', 2, [hung(-9.1, 3.62, 1.25)]);
  show('gun', 3, [hung(-7.5, 2.18, 1.2), hung(-7.3, 3.6, 1.15)]);
  show('launcher', 1, [{ at: [-7.35, 1.09, -4.15], turn: [0, 0.5, 0], scale: 1 }]);
  show('engine', 3, [{ at: [6.7, 1.28, -5.1], turn: [0, 0.5, 0], scale: 1.15 }]);
  const stack = (y, level) => show('tire', level, [0, 1, 2, 3].filter((i) => i % 3 === level - 1 || (level === 1 && i === 3)).map((i) => ({ at: [5.4 + i * 1.02, y, -8.05], turn: [0, -Math.PI / 2 + 0.12, 0], scale: 0.94 })));
  for (const level of [1, 2, 3]) {
    stack(0.86, level);
    stack(2.3, level);
  }

  /* ----- light you can see ----- */

  const sign = lit(titleSign(), 7.6, 1.113, [0, 5.72, DOOR_Z + 0.44]);
  lit(mural(), 3.5, 3.5, [6.9, 5.25, DOOR_Z + 0.215], 0, { transparent: true, toneMapped: true, color: 0x6b6258 });
  lit(neon(), 3.3, 0.967, [6.9, 3.72, DOOR_Z + 0.25], 0, added);
  lit(screens(), 3.04, 0.855, [9.44, 3.86, -2.4], -Math.PI / 2);
  const glow = glowTexture();
  const halo = (w, h, at, color, turn = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: glow, color, toneMapped: false, ...added }));
    m.position.set(...at);
    m.rotation.set(...turn);
    scene.add(m);
    return m;
  };
  const shine = halo(13, 4.6, [0, 5.4, DOOR_Z + 0.46], 0x8a3208);
  halo(5.6, 3.4, [6.9, 3.72, DOOR_Z + 0.27], 0x7a1608);
  // Tubes under the girders, their beams, and a line of light along each wall
  const tubes = new Kit();
  const cones = [];
  for (const x of [-3.4, 3.4]) {
    for (const z of [-4.5, 0.5, 5.5]) {
      tubes.box(0.2, 0.05, 3.5, 0xffffff, x, 6.11, z);
      const cone = new THREE.CylinderGeometry(1, 1, 5.6, 4, 1, true).rotateY(Math.PI / 4);
      const p = cone.attributes.position;
      for (let i = 0; i < p.count; i += 1) {
        const top = p.getY(i) > 0;
        p.setXYZ(i, x + Math.sign(p.getX(i)) * (top ? 0.12 : 1.5), top ? 6.05 : 0.5, z + Math.sign(p.getZ(i)) * (top ? 1.72 : 2.35));
      }
      cones.push(cone);
    }
  }
  const lamps = new THREE.Mesh(tubes.build(), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe6efff).multiplyScalar(1.5), toneMapped: false }));
  const beam = new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0x2a3036, side: THREE.DoubleSide, toneMapped: false, ...added });
  scene.add(lamps, ...cones.map((geo) => new THREE.Mesh(geo, beam)));
  for (const side of [-1, 1]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, FRONT - DOOR_Z), new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff7a2a : 0xbfe0ff, toneMapped: false }));
    line.position.set(side * 9.62, 1.36, (FRONT + DOOR_Z) / 2);
    scene.add(line);
  }

  /* ----- things that move ----- */

  const shutter = mesh((k) => {
    for (let i = 0; i < 15; i += 1) k.box(7.7, 0.33, i % 2 ? 0.1 : 0.16, i % 2 ? 0x3e4447 : 0x4b5256, 0, 0.165 + i * 0.31, 0);
    k.box(7.72, 0.14, 0.24, 0x24272a, 0, 0.04, 0).sign('stripes', 7.7, 0.3, 0, 0.33, 0.09);
  });
  shutter.position.z = DOOR_Z - 0.15;
  // Turntable on a scissor hoist: a round deck, crossed legs that open as it rises
  const deck = mesh((k) => {
    k.cyl(2.75, 2.75, 0.12, 64, 0x34373a, 0, 0, 0, { shade: 0.05 }).add(new THREE.TorusGeometry(2.75, 0.07, 6, 72), 0x1c1e20, { at: [0, 0.02, 0], turn: [Math.PI / 2, 0, 0] });
    for (const x of [-1.05, 1.05]) k.box(0.95, 0.05, 4.2, 0x565b5e, x, 0.07, 0);
    for (let i = 0; i < 12; i += 1) for (const x of [-1.05, 1.05]) k.box(0.85, 0.03, 0.06, 0x8b9194, x, 0.11, -1.9 + i * 0.345, { turn: [0, i % 2 ? 0.3 : -0.3, 0] });
    for (let i = 0; i < 24; i += 1) k.cyl(0.035, 0.035, 0.03, 6, 0x9aa0a3, Math.cos(i * 0.2618) * 2.52, 0.066, Math.sin(i * 0.2618) * 2.52);
  });
  const strip = new THREE.Mesh(new THREE.CylinderGeometry(2.835, 2.835, 0.045, 72, 1, true), new THREE.MeshBasicMaterial({ toneMapped: false }));
  strip.position.y = -0.02;
  deck.add(strip);
  const ring = new THREE.Mesh(new THREE.PlaneGeometry(8.9, 8.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(true), ...added }));
  ring.position.y = 0.012;
  const legs = [-1, 1].flatMap((side) => [-1, 1].map((lean) => {
    const leg = mesh((k) => k.box(0.16, 0.16, 3.2, ORANGE, 0, 0, 0));
    leg.position.x = side * 1.5 + lean * 0.1;
    leg.userData.lean = lean;
    return leg;
  }));
  const hoist = new THREE.Group();
  // Rails the legs stand on, hidden under the deck while it is down
  const base = mesh((k) => {
    k.cyl(2.55, 2.55, 0.03, 48, 0x24272a, 0, 0.015, 0);
    for (const x of [-1.5, 1.5]) k.box(0.5, 0.05, 3.5, 0x34373a, x, 0.035, 0).box(0.05, 0.1, 3.5, 0x67635b, x - 0.24, 0.06, 0).box(0.05, 0.1, 3.5, 0x67635b, x + 0.24, 0.06, 0);
  });
  hoist.add(deck, base, ...legs);
  // Fan in the wall over the bench, and a bare red lamp over the armoury
  const fan = mesh((k) => {
    k.cyl(0.16, 0.16, 0.2, 10, 0x24272a, 0, 0, 0, { turn: [0, 0, Math.PI / 2] });
    for (let i = 0; i < 5; i += 1) k.box(0.05, 0.74, 0.3, 0x5b6266, 0, Math.cos(i * 1.2566) * 0.46, Math.sin(i * 1.2566) * 0.46, { turn: [i * 1.2566, 0.5, 0] });
  }, false);
  fan.position.set(9.4, 3.6, 3.1);
  const cage = mesh((k) => {
    k.add(new THREE.TorusGeometry(1, 0.07, 6, 30), 0x24272a, { at: [9.36, 3.6, 3.1], turn: [0, Math.PI / 2, 0] });
    k.add(new THREE.TorusGeometry(0.5, 0.02, 5, 24), STEEL, { at: [9.3, 3.6, 3.1], turn: [0, Math.PI / 2, 0] });
    for (let i = 0; i < 4; i += 1) k.box(0.02, 2, 0.03, STEEL, 9.28, 3.6, 3.1, { turn: [i * 0.785, 0, 0] });
  }, false);
  const cord = new THREE.Group();
  cord.position.set(-6.6, 6.5, -5.2);
  const shade = mesh((k) => k.cyl(0.02, 0.02, 2.1, 5, 0x1b1815, 0, -1.05, 0).add(new THREE.ConeGeometry(0.55, 0.42, 18, 1, true), 0x24272a, { at: [0, -2.15, 0] }).add(new THREE.ConeGeometry(0.54, 0.41, 18, 1, true).scale(-1, 1, 1), 0xe08a5a, { at: [0, -2.16, 0] }), false);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff6a3c, toneMapped: false }));
  bulb.position.y = -2.32;
  cord.add(shade, bulb);
  // Warning lights on the door posts, dark until the door moves
  const beacons = [-1, 1].map((side) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshBasicMaterial({ color: 0x3a1206, toneMapped: false }));
    m.position.set(side * 3.99, 4.85, DOOR_Z + 0.24);
    return m;
  });
  // Air tool that swings in for a job
  const gun = mesh((k) => k.box(0.16, 0.34, 0.2, 0x24272a, 0, -0.2, 0.1).cyl(0.12, 0.12, 0.5, 10, ORANGE, 0, 0, 0, { turn: [1.57, 0, 0] }).cyl(0.05, 0.05, 0.26, 8, 0xc9c0ae, 0, 0, -0.36, { turn: [1.57, 0, 0] }), false);
  gun.visible = false;
  scene.add(ring, shutter, hoist, fan, cage, cord, gun, ...beacons);
  return { shutter, deck, strip, shine: ring, legs, hoist, base, fan, cord, gun, beacons, sign, signGlow: shine };
}
