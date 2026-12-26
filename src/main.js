import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createCarMaterials } from './materials.js';
import { buildChassisAndWheels } from './chassisAndWheels.js';
import { buildCarBody } from './carBody.js';
import { createSprayJetSystem } from './sprayJet.js';
import { buildRcController } from './rcController.js';
import { buildCrawler, CRAWLER_VARIANTS } from './crawlers.js';
import { buildMonsterTruck, LIVERIES } from './monsterTruck.js';
import { buildBatCar, NOZZLE } from './batCar.js';

const canvas = document.getElementById('scene-canvas');

// Renderer setup
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

// Scene & Studio Environment reflections (makes metallic alloy & chrome springs pop)
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1017);
scene.fog = new THREE.FogExp2(0x0d1017, 0.042);

const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envRT = pmremGenerator.fromScene(new RoomEnvironment(renderer), 0.04);
scene.environment = envRT.texture;

// Camera & OrbitControls
const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.1,
  80
);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 2.6;
controls.maxDistance = 11.5;
controls.maxPolarAngle = Math.PI * 0.495;
controls.target.set(0, 1.05, 0);

const CAMERA_PRESETS = {
  hero: { pos: new THREE.Vector3(4.05, 2.38, 4.35), target: new THREE.Vector3(-0.18, 0.96, -0.05) },
  front: { pos: new THREE.Vector3(0.0, 1.48, 4.75), target: new THREE.Vector3(0, 1.05, 0.35) },
  side: { pos: new THREE.Vector3(4.85, 1.45, 0.0), target: new THREE.Vector3(0, 1.02, 0) },
  rear: { pos: new THREE.Vector3(-2.75, 2.02, -4.45), target: new THREE.Vector3(-0.1, 1.32, -0.85) },
  top: { pos: new THREE.Vector3(0.01, 5.45, 0.60), target: new THREE.Vector3(0, 0.9, 0) },
};

// The crawlers are taller and longer; the hero angle follows their product photo
const CRAWLER_PRESETS = {
  hero: { pos: new THREE.Vector3(5.7, 2.75, 5.7), target: new THREE.Vector3(-0.12, 1.08, 0.12) },
  front: { pos: new THREE.Vector3(0, 1.75, 8.4), target: new THREE.Vector3(0, 1.15, 0) },
  side: { pos: new THREE.Vector3(8.8, 1.6, 0), target: new THREE.Vector3(0, 1.1, 0) },
  rear: { pos: new THREE.Vector3(-5.2, 2.95, -6.3), target: new THREE.Vector3(0, 1.12, -0.1) },
  top: { pos: new THREE.Vector3(0.01, 9.7, 0.6), target: new THREE.Vector3(0, 0.9, 0) },
};

const MONSTER_PRESETS = {
  hero: { pos: new THREE.Vector3(5.2, 2.55, 5.7), target: new THREE.Vector3(-0.12, 0.86, 0.12) },
  front: { pos: new THREE.Vector3(0, 1.45, 8.2), target: new THREE.Vector3(0, 0.92, 0) },
  side: { pos: new THREE.Vector3(8.2, 1.4, 0), target: new THREE.Vector3(0, 0.9, 0) },
  rear: { pos: new THREE.Vector3(-4.7, 2.8, -5.9), target: new THREE.Vector3(0, 0.88, -0.1) },
  top: { pos: new THREE.Vector3(0.01, 9.0, 0.6), target: new THREE.Vector3(0, 0.8, 0) },
};

// Raised three-quarter view of the product photo
const BAT_PRESETS = {
  hero: { pos: new THREE.Vector3(6.75, 4.85, 5.5), target: new THREE.Vector3(-0.1, 0.78, 0.05) },
  front: { pos: new THREE.Vector3(0, 2.1, 8.4), target: new THREE.Vector3(0, 0.88, 0) },
  side: { pos: new THREE.Vector3(8.7, 1.6, 0), target: new THREE.Vector3(0, 0.88, 0) },
  rear: { pos: new THREE.Vector3(-4.6, 2.9, -6.3), target: new THREE.Vector3(0, 0.95, -0.35) },
  top: { pos: new THREE.Vector3(0.01, 9.6, 0.6), target: new THREE.Vector3(0, 0.8, 0) },
};

// Initial Hero 3/4 view matching product photo angle
camera.position.copy(CAMERA_PRESETS.hero.pos);
controls.target.copy(CAMERA_PRESETS.hero.target);
controls.update();

// Studio Lighting
const hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x1a1e28, 0.75);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
keyLight.position.set(4.5, 7.5, 5.0);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 20;
keyLight.shadow.camera.left = -4;
keyLight.shadow.camera.right = 4;
keyLight.shadow.camera.top = 4;
keyLight.shadow.camera.bottom = -4;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x88b4ff, 1.15);
rimLight.position.set(-5.0, 4.0, -4.5);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xffe6c7, 0.55);
fillLight.position.set(-4.0, 2.5, 3.5);
scene.add(fillLight);

// Studio Turntable Floor
const floorGroup = new THREE.Group();
const groundMesh = new THREE.Mesh(
  new THREE.CircleGeometry(18, 64),
  new THREE.MeshStandardMaterial({
    color: 0x12151e,
    roughness: 0.78,
    metalness: 0.15,
  })
);
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.receiveShadow = true;
floorGroup.add(groundMesh);

// Turntable Accent Ring
const ringMesh = new THREE.Mesh(
  new THREE.RingGeometry(2.52, 2.60, 72),
  new THREE.MeshBasicMaterial({
    color: 0xf4c430,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
  })
);
ringMesh.rotation.x = -Math.PI / 2;
ringMesh.position.y = 0.003;
floorGroup.add(ringMesh);

const innerDisk = new THREE.Mesh(
  new THREE.CircleGeometry(2.52, 72),
  new THREE.MeshStandardMaterial({
    color: 0x181c27,
    roughness: 0.55,
    metalness: 0.35,
  })
);
innerDisk.rotation.x = -Math.PI / 2;
innerDisk.position.y = 0.001;
innerDisk.receiveShadow = true;
floorGroup.add(innerDisk);

const gridHelper = new THREE.GridHelper(16, 24, 0x2a3142, 0x1c212e);
gridHelper.position.y = 0.002;
floorGroup.add(gridHelper);
scene.add(floorGroup);

// Build Materials & RC Car Assembly
const materials = createCarMaterials();
const carRoot = new THREE.Group();

const {
  chassisRoot,
  shocksGroup,
  steeringBarGroup,
  wheelSpinners,
  frontSteeringKnuckles,
} = buildChassisAndWheels(materials);

const {
  bodyGroup,
  frontBlueLight,
  jetRedLight,
  frontLedMeshes,
  roofLedMeshes,
  redJetMeshes,
} = buildCarBody(materials);

carRoot.add(chassisRoot);
carRoot.add(bodyGroup);
scene.add(carRoot);

// Spray Jet Mist Particle System
const sprayJet = createSprayJetSystem(new THREE.Vector3(0, 1.66, -1.62));
carRoot.add(sprayJet.group);

// Optional Pistol-Grip RC Transmitter
const rcController = buildRcController(materials);
rcController.position.set(2.25, 0, -1.25);
rcController.rotation.y = 0.55;
rcController.visible = false;
scene.add(rcController);

// Every selectable model; vehicles other than the Spray Jet are built on first use
const MODELS = {
  spray: { title: 'Mobil RC Spray Jet 3D', brand: 'SNAPZY • BODY ALLOY PREMIUM', presets: CAMERA_PRESETS },
  xlh9145: {
    title: 'Xinlehong 9145 3D',
    brand: 'XINLEHONG • 4WD 2.4GHZ',
    presets: MONSTER_PRESETS,
    build: buildMonsterTruck,
  },
  batman: {
    title: 'GPT Mobil Batman',
    brand: 'MOBIL SEMPROT • KABUT AIR',
    presets: BAT_PRESETS,
    build() {
      const car = buildBatCar();
      const mist = createSprayJetSystem(NOZZLE, [0xff5a2a, 0xffa184, 0xf3e4e0]);
      car.root.add(mist.group);
      car.updateSpray = (dt, on) => {
        car.updateJet(dt, on);
        mist.update(dt, on, car.bodyGroup.position.y);
      };
      return car;
    },
  },
};
for (const [key, { name }] of Object.entries(CRAWLER_VARIANTS)) {
  MODELS[key] = {
    title: `RC Offroad ${name} 3D`,
    brand: 'MN MODEL • 4WD 2.4GHZ',
    presets: CRAWLER_PRESETS,
    build: () => buildCrawler(key, materials),
  };
}

const sprayVehicle = {
  root: carRoot,
  bodyGroup,
  shocksGroup,
  steeringBarGroup,
  wheelSpinners,
  frontSteeringKnuckles,
};
const vehicles = { spray: sprayVehicle };
let vehicle = sprayVehicle;

// Interactive State
const state = {
  model: 'spray',
  livery: 'green',
  sprayOn: true,
  lightsOn: true,
  driveOn: false,
  remoteOn: false,
  autoRotate: false,
  bounceOn: false,
  steerDeg: 0,
  camTransition: null,
};

// UI Bindings
const btnSpray = document.getElementById('btn-spray');
const btnLights = document.getElementById('btn-lights');
const btnDrive = document.getElementById('btn-drive');
const btnRemote = document.getElementById('btn-remote');
const btnAutoRotate = document.getElementById('btn-autorotate');
const btnBounce = document.getElementById('btn-bounce');
const steerSlider = document.getElementById('steer-slider');
const steerValue = document.getElementById('steer-value');
const camButtons = document.querySelectorAll('.cam-btn[data-cam]');

function setToggle(btn, isOn) {
  btn.classList.toggle('active', isOn);
  btn.setAttribute('aria-pressed', String(isOn));
}

btnSpray.addEventListener('click', () => {
  state.sprayOn = !state.sprayOn;
  setToggle(btnSpray, state.sprayOn);
});

btnLights.addEventListener('click', () => {
  state.lightsOn = !state.lightsOn;
  setToggle(btnLights, state.lightsOn);
});

btnDrive.addEventListener('click', () => {
  state.driveOn = !state.driveOn;
  setToggle(btnDrive, state.driveOn);
});

// Models with their own transmitter show that one instead of the generic remote
function updateRemote() {
  rcController.visible = state.remoteOn && !vehicle.accessories;
  if (vehicle.accessories) vehicle.accessories.visible = state.remoteOn;
}

btnRemote.addEventListener('click', () => {
  state.remoteOn = !state.remoteOn;
  updateRemote();
  setToggle(btnRemote, state.remoteOn);
  if (state.remoteOn) {
    state.camTransition = {
      startPos: camera.position.clone(),
      startTarget: controls.target.clone(),
      endPos: state.model === 'spray' ? new THREE.Vector3(4.85, 2.65, 4.95) : new THREE.Vector3(6.9, 3.2, 6.5),
      endTarget: new THREE.Vector3(0.25, 0.96, -0.28),
      progress: 0,
    };
  }
});

btnAutoRotate.addEventListener('click', () => {
  state.autoRotate = !state.autoRotate;
  controls.autoRotate = state.autoRotate;
  controls.autoRotateSpeed = 1.6;
  setToggle(btnAutoRotate, state.autoRotate);
});

btnBounce.addEventListener('click', () => {
  state.bounceOn = !state.bounceOn;
  setToggle(btnBounce, state.bounceOn);
});

steerSlider.addEventListener('input', (e) => {
  state.steerDeg = Number(e.target.value);
  steerValue.textContent = `${state.steerDeg}°`;
});

function goToPreset(presetKey) {
  const longLens = state.model !== 'spray';
  const preset = MODELS[state.model].presets[presetKey];
  if (!preset) return;
  camButtons.forEach((b) => b.classList.toggle('active', b.dataset.cam === presetKey));
  const endPos = preset.pos.clone();
  const endTarget = preset.target.clone();
  if (longLens) {
    // Back off in narrow windows so the whole car stays in frame
    const fit = THREE.MathUtils.clamp(1.3 / camera.aspect, 1, 1.75);
    endPos.sub(endTarget).multiplyScalar(fit).add(endTarget);
  }
  // A longer lens gives these models the flatter perspective of the product photo
  controls.maxDistance = longLens ? 17 : 11.5;
  camera.fov = longLens ? 31 : 42;
  camera.updateProjectionMatrix();
  state.camTransition = {
    startPos: camera.position.clone(),
    startTarget: controls.target.clone(),
    endPos,
    endTarget,
    progress: 0,
  };
}

camButtons.forEach((btn) => {
  btn.addEventListener('click', () => goToPreset(btn.dataset.cam));
});

const modelButtons = document.querySelectorAll('.model-btn');
const rearCamButton = document.querySelector('.cam-btn[data-cam="rear"]');
const brandSub = document.querySelector('.brand-sub');
const brandTitle = document.querySelector('.brand-text h1');

const liveryRow = document.getElementById('livery-row');
const liveryButtons = document.querySelectorAll('.livery-btn');

function updateHash() {
  const suffix = state.model === 'xlh9145' && state.livery !== 'green' ? `-${state.livery}` : '';
  history.replaceState(null, '', state.model === 'spray' ? location.pathname : `#${state.model}${suffix}`);
}

function selectLivery(name) {
  if (!LIVERIES[name]) return;
  state.livery = name;
  vehicles.xlh9145?.setLivery(name);
  liveryButtons.forEach((b) => setToggle(b, b.dataset.livery === name));
  updateHash();
}

function selectModel(key) {
  const model = MODELS[key];
  if (!model) return;
  if (!vehicles[key]) {
    vehicles[key] = model.build();
    vehicles[key].setLivery?.(state.livery);
    scene.add(vehicles[key].root);
  }
  vehicle.root.visible = false;
  vehicle = vehicles[key];
  vehicle.root.visible = true;
  state.model = key;
  updateRemote();

  const sprays = key === 'spray' || !!vehicle.updateSpray;
  brandSub.textContent = model.brand;
  brandTitle.textContent = model.title;
  document.title = `${model.title} — Model Three.js`;
  btnSpray.hidden = !sprays;
  liveryRow.hidden = !vehicle.setLivery;
  rearCamButton.textContent = sprays ? 'Spray Jet' : 'Belakang';
  modelButtons.forEach((b) => b.classList.toggle('active', b.dataset.model === key));
  updateHash();
  goToPreset('hero');
}

modelButtons.forEach((btn) => {
  btn.addEventListener('click', () => selectModel(btn.dataset.model));
});
liveryButtons.forEach((btn) => {
  btn.addEventListener('click', () => selectLivery(btn.dataset.livery));
});

function openFromHash() {
  const [key, livery = 'green'] = location.hash.slice(1).split('-');
  if (!MODELS[key]) return;
  selectModel(key);
  selectLivery(livery);
}
window.addEventListener('hashchange', openFromHash);
openFromHash();

// Resize handler
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Animation Loop
const clock = new THREE.Clock();
let elapsed = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  // Smooth camera preset transition
  if (state.camTransition) {
    state.camTransition.progress = Math.min(1, state.camTransition.progress + dt * 2.4);
    const t = 1 - Math.pow(1 - state.camTransition.progress, 3);
    camera.position.lerpVectors(state.camTransition.startPos, state.camTransition.endPos, t);
    controls.target.lerpVectors(state.camTransition.startTarget, state.camTransition.endTarget, t);
    if (state.camTransition.progress >= 1) {
      state.camTransition = null;
    }
  }

  // Front Steering Angle + White Tie-Rod lateral shift
  const steerRad = THREE.MathUtils.degToRad(state.steerDeg);
  const { bodyGroup, shocksGroup, steeringBarGroup, wheelSpinners } = vehicle;
  for (const knuckle of vehicle.frontSteeringKnuckles) {
    knuckle.rotation.y = THREE.MathUtils.lerp(knuckle.rotation.y, -steerRad, dt * 10);
  }
  steeringBarGroup.position.x = THREE.MathUtils.lerp(
    steeringBarGroup.position.x,
    Math.sin(steerRad) * 0.09,
    dt * 10
  );

  // Wheel rotation when Drive is active
  if (state.driveOn) {
    const spinSpeed = 6.2;
    for (const wheel of wheelSpinners) {
      wheel.rotation.x += spinSpeed * dt;
    }
  }

  // Crawler suspension bounce / articulation
  let bodyBounceY = 0;
  let bodyPitch = 0;
  if (state.bounceOn) {
    bodyBounceY = Math.sin(elapsed * 4.5) * 0.055;
    bodyPitch = Math.sin(elapsed * 2.25) * 0.025;
  } else if (state.driveOn) {
    bodyBounceY = Math.sin(elapsed * 11) * 0.014;
  }

  bodyGroup.position.y = THREE.MathUtils.lerp(bodyGroup.position.y, bodyBounceY, dt * 12);
  bodyGroup.rotation.x = THREE.MathUtils.lerp(bodyGroup.rotation.x, bodyPitch, dt * 12);
  shocksGroup.position.y = bodyGroup.position.y * 0.45;
  shocksGroup.scale.y = 1 - bodyGroup.position.y * 0.25;

  // Headlights & Roof LEDs
  const targetLight = state.lightsOn ? 1 : 0;
  frontBlueLight.intensity = THREE.MathUtils.lerp(frontBlueLight.intensity, targetLight * 4.2, dt * 10);
  materials.blueLedEmissive.emissiveIntensity = THREE.MathUtils.lerp(
    materials.blueLedEmissive.emissiveIntensity,
    state.lightsOn ? 3.5 : 0.15,
    dt * 10
  );
  materials.roofLedEmissive.emissiveIntensity = THREE.MathUtils.lerp(
    materials.roofLedEmissive.emissiveIntensity,
    state.lightsOn ? 2.2 : 0.1,
    dt * 10
  );
  for (const m of frontLedMeshes) {
    m.scale.setScalar(state.lightsOn ? 1.0 : 0.92);
  }
  for (const m of roofLedMeshes) {
    m.visible = true;
  }

  // Rear Spray Jet Red/Magenta LED & Mist Particles
  const jetPulse = state.sprayOn ? 4.8 + Math.sin(elapsed * 14) * 0.8 : 0.15;
  jetRedLight.intensity = THREE.MathUtils.lerp(jetRedLight.intensity, jetPulse, dt * 10);
  materials.jetRedEmissive.emissiveIntensity = THREE.MathUtils.lerp(
    materials.jetRedEmissive.emissiveIntensity,
    state.sprayOn ? 3.2 + Math.sin(elapsed * 14) * 0.4 : 0.2,
    dt * 10
  );
  for (const m of redJetMeshes) {
    m.visible = true;
  }

  vehicle.updateLights?.(dt, state.lightsOn);
  vehicle.updateSpray?.(dt, state.sprayOn);
  sprayJet.update(dt, state.sprayOn, sprayVehicle.bodyGroup.position.y);

  controls.update();
  renderer.render(scene, camera);
}

animate();
