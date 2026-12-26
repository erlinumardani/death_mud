import * as THREE from 'three';

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

function makeTexture(canvas, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function createHoodTexture() {
  const { canvas, ctx } = createCanvas(1024, 1024);

  // Deep glossy black metallic base with subtle center highlight
  const bg = ctx.createLinearGradient(0, 0, 1024, 1024);
  bg.addColorStop(0, '#0a0c10');
  bg.addColorStop(0.5, '#14171f');
  bg.addColorStop(1, '#090b0f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 1024);

  // Subtle brushed metal micro-lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 1024; i += 8) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(1024, i);
    ctx.stroke();
  }

  // Symmetric gold/yellow lightning & spear decals on left and right of hood
  const drawSideGraphic = (flipX) => {
    ctx.save();
    if (flipX) {
      ctx.translate(1024, 0);
      ctx.scale(-1, 1);
    }

    const goldGrad = ctx.createLinearGradient(80, 120, 440, 880);
    goldGrad.addColorStop(0, '#ffd84d');
    goldGrad.addColorStop(0.55, '#f2b705');
    goldGrad.addColorStop(1, '#c97b00');

    // Outer sharp spear
    ctx.fillStyle = goldGrad;
    ctx.beginPath();
    ctx.moveTo(110, 180);
    ctx.lineTo(310, 390);
    ctx.lineTo(240, 420);
    ctx.lineTo(410, 740);
    ctx.lineTo(235, 570);
    ctx.lineTo(275, 540);
    ctx.lineTo(95, 310);
    ctx.closePath();
    ctx.fill();

    // Inner bright yellow accent stripe
    ctx.fillStyle = '#ffe57f';
    ctx.beginPath();
    ctx.moveTo(285, 210);
    ctx.lineTo(435, 440);
    ctx.lineTo(395, 455);
    ctx.lineTo(465, 650);
    ctx.lineTo(340, 470);
    ctx.lineTo(375, 455);
    ctx.closePath();
    ctx.fill();

    // Thin white highlight pin-stripe
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(145, 220);
    ctx.lineTo(370, 620);
    ctx.stroke();

    ctx.restore();
  };

  drawSideGraphic(false);
  drawSideGraphic(true);

  // Center hood scoop vent graphic
  ctx.fillStyle = '#07080b';
  ctx.beginPath();
  ctx.moveTo(455, 520);
  ctx.lineTo(569, 520);
  ctx.lineTo(595, 860);
  ctx.lineTo(429, 860);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#333845';
  ctx.lineWidth = 4;
  ctx.stroke();

  return makeTexture(canvas, true);
}

function createSidePanelTexture(mirrorText = false) {
  const { canvas, ctx } = createCanvas(1024, 512);

  // Black alloy background
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#181b22');
  bg.addColorStop(0.5, '#0c0e13');
  bg.addColorStop(1, '#08090c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Panel edge bevel highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 1008, 496);

  ctx.save();
  if (mirrorText) {
    // Flip horizontal graphics so front-to-back flow matches both sides,
    // then unflip text separately so lettering remains readable!
    ctx.translate(1024, 0);
    ctx.scale(-1, 1);
  }

  // Aggressive diagonal gold racing slashes
  const slashGrad = ctx.createLinearGradient(120, 420, 920, 80);
  slashGrad.addColorStop(0, '#d98a00');
  slashGrad.addColorStop(0.5, '#f6c324');
  slashGrad.addColorStop(1, '#ffe57f');

  ctx.fillStyle = slashGrad;
  ctx.beginPath();
  ctx.moveTo(140, 430);
  ctx.lineTo(890, 95);
  ctx.lineTo(935, 130);
  ctx.lineTo(250, 445);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f2b705';
  ctx.beginPath();
  ctx.moveTo(270, 465);
  ctx.lineTo(860, 225);
  ctx.lineTo(885, 260);
  ctx.lineTo(380, 470);
  ctx.closePath();
  ctx.fill();

  // Sharp white accent line
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(200, 365);
  ctx.lineTo(870, 92);
  ctx.stroke();

  ctx.restore();

  // Text block ("ROCK" + "MASTER MAX") kept readable on both sides
  ctx.save();
  const textCenterX = mirrorText ? 470 : 554;
  ctx.translate(textCenterX, 245);
  ctx.rotate(mirrorText ? 0.24 : -0.24);
  ctx.transform(1, 0, -0.22, 1, 0, 0);

  ctx.font = '900 108px Impact, "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Dark outline shadow
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#07080b';
  ctx.strokeText('ROCK', 0, 0);

  // White inner border
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#f4f6fa';
  ctx.strokeText('ROCK', 0, 0);

  const textGrad = ctx.createLinearGradient(0, -50, 0, 50);
  textGrad.addColorStop(0, '#ffe87c');
  textGrad.addColorStop(0.5, '#f6be18');
  textGrad.addColorStop(1, '#c97b00');
  ctx.fillStyle = textGrad;
  ctx.fillText('ROCK', 0, 0);
  ctx.restore();

  // MASTER MAX badge
  ctx.save();
  const badgeX = mirrorText ? 790 : 210;
  ctx.fillStyle = '#f4c430';
  ctx.font = '800 24px "Arial Black", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MASTER', badgeX, 245);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 32px "Arial Black", sans-serif';
  ctx.fillText('MAX', badgeX, 280);
  ctx.restore();

  return makeTexture(canvas, true);
}

function createRoofTexture() {
  const { canvas, ctx } = createCanvas(512, 512);
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, 512, 512);

  // Gold angular roof chevrons
  ctx.fillStyle = '#f4c430';
  ctx.beginPath();
  ctx.moveTo(95, 60);
  ctx.lineTo(185, 60);
  ctx.lineTo(235, 380);
  ctx.lineTo(165, 380);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(417, 60);
  ctx.lineTo(327, 60);
  ctx.lineTo(277, 380);
  ctx.lineTo(347, 380);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffe57f';
  ctx.fillRect(246, 80, 20, 320);

  return makeTexture(canvas, true);
}

function createRubberBumpTexture() {
  const { canvas, ctx } = createCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i += 1) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 105 + Math.floor(Math.random() * 45);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = makeTexture(canvas, false);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

export function createMistTexture() {
  const { canvas, ctx } = createCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const puff = (cx, cy, r, alpha) => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.45, `rgba(255, 220, 255, ${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(255, 180, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };

  puff(128, 128, 118, 0.72);
  puff(98, 110, 74, 0.45);
  puff(158, 118, 72, 0.42);
  puff(124, 156, 68, 0.40);

  return makeTexture(canvas, true);
}

export function createCarMaterials() {
  const rubberBump = createRubberBumpTexture();

  const alloyBlack = new THREE.MeshPhysicalMaterial({
    color: 0x0e1015,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const hoodDecal = new THREE.MeshPhysicalMaterial({
    map: createHoodTexture(),
    metalness: 0.65,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
  });

  const sideLeftDecal = new THREE.MeshPhysicalMaterial({
    map: createSidePanelTexture(false),
    metalness: 0.62,
    roughness: 0.24,
    clearcoat: 0.95,
    clearcoatRoughness: 0.09,
  });

  const sideRightDecal = new THREE.MeshPhysicalMaterial({
    map: createSidePanelTexture(true),
    metalness: 0.62,
    roughness: 0.24,
    clearcoat: 0.95,
    clearcoatRoughness: 0.09,
  });

  const roofDecal = new THREE.MeshPhysicalMaterial({
    map: createRoofTexture(),
    metalness: 0.65,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const rollCageBlack = new THREE.MeshStandardMaterial({
    color: 0x0e0f12,
    metalness: 0.22,
    roughness: 0.52,
  });

  const chassisPlastic = new THREE.MeshStandardMaterial({
    color: 0x121418,
    metalness: 0.14,
    roughness: 0.64,
  });

  const tireRubber = new THREE.MeshStandardMaterial({
    color: 0x0c0d0f,
    metalness: 0.04,
    roughness: 0.88,
    bumpMap: rubberBump,
    bumpScale: 0.015,
  });

  const rimSilver = new THREE.MeshStandardMaterial({
    color: 0xd8dde6,
    metalness: 0.86,
    roughness: 0.24,
  });

  const chromeSpring = new THREE.MeshStandardMaterial({
    color: 0xe6ebf2,
    metalness: 0.94,
    roughness: 0.14,
  });

  const whiteLinkage = new THREE.MeshStandardMaterial({
    color: 0xe9edf2,
    metalness: 0.06,
    roughness: 0.38,
  });

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x2d323d,
    metalness: 0.78,
    roughness: 0.32,
  });

  const blueLedEmissive = new THREE.MeshStandardMaterial({
    color: 0x3bc2ff,
    emissive: new THREE.Color(0x009dff),
    emissiveIntensity: 3.4,
    roughness: 0.15,
    metalness: 0.1,
  });

  const roofLedEmissive = new THREE.MeshStandardMaterial({
    color: 0x9bd7ff,
    emissive: new THREE.Color(0x6ecbff),
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.1,
  });

  const jetRedEmissive = new THREE.MeshStandardMaterial({
    color: 0xff2a6d,
    emissive: new THREE.Color(0xff1457),
    emissiveIntensity: 3.2,
    roughness: 0.2,
    metalness: 0.1,
  });

  const remoteRed = new THREE.MeshStandardMaterial({
    color: 0xd81f2b,
    metalness: 0.18,
    roughness: 0.38,
  });

  return {
    alloyBlack,
    hoodDecal,
    sideLeftDecal,
    sideRightDecal,
    roofDecal,
    rollCageBlack,
    chassisPlastic,
    tireRubber,
    rimSilver,
    chromeSpring,
    whiteLinkage,
    darkMetal,
    blueLedEmissive,
    roofLedEmissive,
    jetRedEmissive,
    remoteRed,
  };
}
