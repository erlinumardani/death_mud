// Game shell: switches between garage and race, runs the loop, saves the career
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TIERS, gearOf, makeEntrants, newCareer, revive, settleRace, sloganOf } from './career.js';
import { CAR_KEYS } from './cars.js';
import { TRACKS, buildTrack } from './tracks.js';
import { DT, Race } from './race.js';
import { createRaceCar } from './vehicles.js';
import { Garage } from './garage.js';
import { RaceView } from './raceView.js';
import { Hud } from './hud.js';
import { Controls } from './controls.js';
import { PAUSE, RESPAWN } from './gamepad.js';
import { Menu } from './menu.js';
import { SUPPLY } from './icons.js';
import { RaceSound } from './raceSound.js';
import { onFull, toggleFull } from './fullscreen.js';
import { isMuted, play, setMuted, startAudio } from './audio.js';
import { breakLoose, goFierce, muffle, musicOn, playSong, setMusic, stopSong } from './music.js';
import { Splash, paintTextures } from './mud.js';

const SHOWPIECE = { gun: 3, launcher: 3, engine: 3, tire: 3, armor: 2 }; // what a newcomer can dream of
const SAVE_KEY = 'lumpur-maut-karier';
const TEMPO = { rawa: 0.94, tambang: 0.97, pinus: 1.03, arena: 1.06 }; // the race song leans towards the place
const canvas = document.getElementById('view');
const loading = document.getElementById('loading');
const skip = document.getElementById('skip');
const splash = new Splash(document.getElementById('splash'));
paintTextures();

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

// Signs are painted with the page fonts; a slow connection must not hold up the race
const fonts = Promise.race([
  Promise.all(['40px "Rubik Dirt"', '700 40px "Saira Condensed"', '900 40px "Saira Extra Condensed"', '800 40px "Saira Extra Condensed"'].map((f) => document.fonts.load(f, 'LUMPUR'))).catch(() => {}),
  new Promise((done) => { setTimeout(done, 3000); }),
]);

await fonts;
const garage = new Garage(renderer);

/* ---------- state ---------- */

let career = load();
let mode = 'menu'; // menu | race | paused
let session = null; // { offer, race, view, hud, sound }

function load() {
  try {
    const c = JSON.parse(localStorage.getItem(SAVE_KEY));
    return c?.version === 1 && CAR_KEYS.includes(c.car) ? revive(c) : null;
  } catch {
    return null;
  }
}
function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(career));
  } catch {
    // Private windows may refuse storage; the game still runs
  }
}

const switchSound = () => { setMuted(!isMuted()); menu.sync(); };
const switchMusic = () => { setMusic(!musicOn()); menu.sync(); };
const fill = async () => { if (!await toggleFull()) play('deny'); };
const controls = new Controls(document.getElementById('touch'), {
  pause: () => setPaused(true),
  full: fill,
  lost: () => { if (mode === 'race') setPaused(true); },
});
const menu = new Menu(document.getElementById('menu'), {
  start(name, difficulty) {
    startAudio();
    career = newCareer(name, difficulty);
    save();
    menu.garage(career, 'race');
  },
  resume() {
    startAudio();
    menu.garage(career, 'race');
  },
  career: () => career,
  title: () => menu.title(career),
  race: startRace,
  save,
  stage: (shot, focus) => garage.show(shot, focus),
  showCar: (key, hp, gear) => garage.park(key, hp, false, gear),
  work: (part) => garage.work(part),
  mute: switchSound,
  music: switchMusic,
  unpause: () => setPaused(false),
  togglePad: () => controls.togglePad(),
  padShown: () => (controls.touch ? controls.padShown : null),
  full: fill,
  respawn() {
    setPaused(false);
    respawnPlayer();
  },
  quit() {
    const { race } = session;
    race.player.finished = false;
    race.player.hp = 0.01;
    race.damage(race.player, 99, null);
    finishRace();
  },
});

const nextFrame = () => new Promise((done) => {
  // A timer backs up the frame callback, which stops in hidden tabs
  const t = setTimeout(done, 120);
  requestAnimationFrame(() => { clearTimeout(t); setTimeout(done, 0); });
});

async function startRace(offer) {
  if (mode !== 'menu') return;
  mode = 'leaving';
  startAudio();
  stopSong(2.4);
  menu.hide();
  skip.hidden = garage.still;
  await garage.leave();
  skip.hidden = true;
  play('splash');
  await splash.cover();
  const entrants = makeEntrants(career, offer);
  const toughest = entrants.filter((e) => !e.player).sort((x, y) => y.skill - x.skill)[0];
  loading.innerHTML = '<p></p><b></b><q></q><small></small><i></i>';
  const [tier, name, quote, by] = loading.children;
  tier.textContent = `${TIERS[offer.tier].name}, ${TIERS[offer.tier].laps} putaran`;
  name.textContent = TRACKS[offer.track].name;
  quote.textContent = sloganOf(toughest.id);
  by.textContent = `di bak ${toughest.name}`;
  loading.className = 'over';
  loading.hidden = false;
  await nextFrame();
  // One car model per frame keeps the page responsive
  for (const key of new Set(entrants.map((e) => e.car))) {
    createRaceCar(key);
    await nextFrame();
  }
  const race = new Race({ track: buildTrack(offer.track), entrants, laps: TIERS[offer.tier].laps });
  const view = new RaceView(renderer, environment, race);
  const hud = new Hud(document.getElementById('hud'), race, {
    track: race.track.name, haze: view.theme.haze, tips: career.round <= 2 && !controls.touch,
  });
  garage.hush();
  session = { offer, race, view, hud, sound: new RaceSound(race, view) };
  renderer.compile(view.scene, view.camera);
  // The first picture is ready before the wiper clears the view
  view.update(0, 1);
  view.render();
  await nextFrame();
  loading.hidden = true;
  controls.enable(true);
  mode = 'race';
  lag = 0;
  slow = 0;
  splash.wipe();
  playSong('race', { rate: TEMPO[offer.track], wait: true });
}

function setPaused(on) {
  if (!session || (mode !== 'race' && mode !== 'paused')) return;
  mode = on ? 'paused' : 'race';
  controls.enable(!on);
  muffle(on);
  if (on) {
    session.sound.hush();
    menu.pause();
  } else menu.hide();
}

function respawnPlayer() {
  const { race } = session;
  const p = race.player;
  if (mode === 'race' && race.countdown <= 0 && !p.dead && !p.finished) race.respawn(p);
}

function finishRace() {
  const { offer, race, view, hud, sound } = session;
  const p = race.player;
  race.rank();
  controls.enable(false);
  sound.dispose();
  stopSong(0.7);
  muffle(false);
  hud.close();
  const report = settleRace(career, offer, {
    order: race.order.map((c) => c.id), wrecked: p.dead, hp: p.hp, cash: p.cash, kills: p.kills,
  });
  save();
  // Whoever is still firing at the finish must not skip the result
  controls.gamepads.swallow(700);
  fitResolution(1);
  play(p.dead || p.place > 2 ? 'lose' : 'win');
  splash.fill();
  view.dispose();
  session = null;
  mode = 'menu';
  garage.back();
  garage.park(career.car, career.hp, true, gearOf(career));
  menu.result(career, report, race.order);
  playSong('garage', { delay: 3.5 }); // the crowd has its say first
  splash.wipe();
}

/* ---------- race events ---------- */

const PICKUP_NOTE = { ammo: 'Peluru', missile: '+1 rudal', turbo: 'Turbo', repair: 'Bodi diperbaiki', cash: '+$60', mines: 'Ranjau' };

function handleEvents() {
  const { race, view, hud, sound } = session;
  for (const e of race.events) {
    view.handle(e);
    sound.handle(e);
    if (e.type === 'count') {
      hud.big(e.n > 0 ? e.n : 'Gas!', e.n > 0 ? 'count' : 'count go');
      if (e.n === 0) breakLoose();
    } else if (e.type === 'lap' && e.car.player) {
      hud.big(e.lap === race.laps ? 'Putaran terakhir' : `Putaran ${e.lap}`);
      if (e.lap === race.laps) goFierce();
    } else if (e.type === 'finish') {
      if (e.car.player) hud.big(e.place === 1 ? 'Juara!' : `Finis ke-${e.place}`, 'go');
      else hud.feed(`${e.car.name} finis ke-${e.place}`);
    } else if (e.type === 'wreck') {
      if (e.car.player) {
        hud.big('Hancur!', 'bad');
        stopSong(1.6);
      } else if (e.killer?.player) hud.big(`${e.car.name} hancur!`, 'go');
      hud.feed(e.killer ? `${e.killer.name} menghancurkan ${e.car.name}` : `${e.car.name} hancur`, e.killer?.color);
    } else if (e.type === 'pickup') {
      if (e.car.player) hud.feed(PICKUP_NOTE[e.kind], SUPPLY[e.kind].color);
    } else if (e.type === 'break' && e.car.player) {
      hud.damaged(e.stage);
    }
  }
  race.events.length = 0;
}

/* ---------- loop ---------- */

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  garage.resize(innerWidth, innerHeight);
  session?.view.resize();
}

// Drops the drawing resolution when a race cannot keep up, instead of letting it stutter
const FULL = renderer.getPixelRatio();
let scale = 1;
let slow = 0;
function fitResolution(next) {
  if (next === scale) return;
  scale = next;
  renderer.setPixelRatio(FULL * scale);
  resize();
}
function watchSpeed(dt) {
  slow = Math.max(0, slow + (dt > 0.026 ? dt : -dt * 0.6));
  if (slow > 1.6 && FULL * scale > 0.8) {
    slow = 0;
    fitResolution(scale * 0.8);
  }
}
addEventListener('resize', resize);
resize();

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  const plain = !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey;
  if (e.code === 'KeyN' && plain) switchSound();
  if (e.code === 'KeyB' && plain) switchMusic();
  if (e.code === 'KeyL' && plain) fill();
  if (mode === 'leaving') garage.skip();
  if (mode === 'leaving' || !session) return;
  if (e.code === 'KeyP' || e.code === 'Escape') setPaused(mode === 'race');
  if (e.code === 'KeyR' && !e.repeat) respawnPlayer();
});
addEventListener('pointerdown', () => { if (mode === 'leaving') garage.skip(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'race') setPaused(true);
});

onFull((full, asked) => {
  document.documentElement.classList.toggle('full', full);
  for (const b of document.querySelectorAll('.full-btn')) b.setAttribute('aria-pressed', full);
  // Esc and the back gesture leave full screen before the game hears of them; the race waits
  if (!full && !asked && mode === 'race') setPaused(true);
});

function readGamepad(dt) {
  const pad = controls.poll();
  if (mode === 'race') {
    if (pad.pressed.has(PAUSE)) setPaused(true);
    else if (pad.pressed.has(RESPAWN)) respawnPlayer();
  } else if (mode === 'leaving') {
    if (pad.pressed.size) garage.skip();
  } else if (pad.joy) menu.pad(pad, dt);
}

const clock = new THREE.Clock();
let lag = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  readGamepad(dt);
  if (session) {
    const { race, view, hud, sound } = session;
    if (mode === 'race') {
      const input = controls.read();
      lag += dt;
      while (lag >= DT) {
        race.step(input);
        lag -= DT;
      }
      handleEvents();
      view.update(dt, race.countdown > 0 ? 1 : lag / DT);
      hud.update();
      sound.update(dt, input);
      watchSpeed(dt);
    }
    view.render();
    if (race.over) finishRace();
  } else {
    garage.update(dt);
    garage.render();
  }
}

// Browsers allow sound only after the first touch or key
for (const type of ['click', 'touchend', 'keydown']) addEventListener(type, startAudio, { once: true, capture: true });
playSong('garage');
garage.park(career?.car ?? 'mn128', career?.hp, true, career ? gearOf(career) : SHOWPIECE);
menu.title(career);
frame();
loading.hidden = true;

// Test hook, only with ?debug in the address
if (new URLSearchParams(location.search).has('debug')) {
  window.rally = { renderer, controls, menu, garage, get session() { return session; }, get career() { return career; } };
}
