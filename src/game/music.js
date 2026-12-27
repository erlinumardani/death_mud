// The jukebox: queues the blocks recorded by song.js one after the other on the audio clock.
// Garage and title share one song; the race has its own, which waits on the grid and breaks loose at the start.
import { order, output, recording } from './audio.js';
import { SONGS, partsOf, samplesOf } from './song.js';

const KEY = 'lumpur-maut-musik';
const LOUD = { garage: 0.24, race: 0.17 }; // the songs are recorded hot; engines and guns stay in front
const AHEAD = 3; // seconds queued in advance, longer than any hitch of the page; less than one race block

let on = stored();
let wanted = null; // { song, rate, wait, due }
let now = null; // the song that sounds: { song, rate, list, i, at, gain, sources }
let door = null; // closes when the game is paused: { tone, gain }
let muffled = false;
let fierce = false;

function stored() {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

const record = () => { if (on) order([...partsOf('garage'), ...partsOf('race')]); };
record();

function start({ ctx, to }) {
  if (!door) {
    door = { tone: ctx.createBiquadFilter(), gain: ctx.createGain() };
    door.tone.type = 'lowpass';
    door.tone.connect(door.gain).connect(to);
    swing(ctx, 0.001);
  }
  const { song, rate, wait } = wanted;
  const gain = ctx.createGain();
  gain.gain.value = LOUD[song];
  gain.connect(door.tone);
  now = { song, rate, wait, i: 0, at: ctx.currentTime + 0.05, gain, sources: new Set(), list: wait || song === 'garage' ? SONGS[song].intro : SONGS[song].order };
}

// Which recordings sound together in a line such as '! drive gallop'
const names = (song, line) => line.split(' ').map((w) => `music/${song}/${w === '!' ? 'hit' : (fierce && SONGS[song].fierce?.[w]) || w}`);

function queue(ctx) {
  const { song, rate, sources } = now;
  if (now.i === now.list.length) {
    // The intro repeats until the race starts; everywhere else it leads into the song
    if (!now.wait) now.list = SONGS[song].order;
    now.i = 0;
  }
  // After a long hitch the music carries on from here instead of catching up
  if (now.at < ctx.currentTime) now.at = ctx.currentTime + 0.05;
  now.last = { i: now.i, at: now.at, sources: [] };
  for (const name of names(song, now.list[now.i])) {
    const buffer = recording(name);
    if (!buffer) continue;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    src.connect(now.gain);
    src.start(now.at);
    sources.add(src);
    now.last.sources.push(src);
    src.onended = () => { src.disconnect(); sources.delete(src); };
  }
  now.i += 1;
  now.at += samplesOf(song, ctx.sampleRate) / ctx.sampleRate / rate;
}

function tick() {
  const out = output();
  if (!on || !wanted || out?.ctx.state !== 'running' || performance.now() < wanted.due) return;
  if (!now) {
    const { intro } = SONGS[wanted.song];
    if (!names(wanted.song, intro[0]).every(recording)) return; // still being recorded
    start(out);
  }
  while (now.at < out.ctx.currentTime + AHEAD) queue(out.ctx);
}
setInterval(tick, 250);

function fade(seconds) {
  if (!now) return;
  const { gain, sources } = now;
  const { ctx } = output();
  const t = ctx.currentTime;
  gain.gain.setTargetAtTime(0, t, seconds / 4);
  for (const src of sources) src.stop(t + seconds * 1.3);
  setTimeout(() => gain.disconnect(), seconds * 1300 + 400);
  now = null;
}

function swing(ctx, soft) {
  door.tone.frequency.setTargetAtTime(muffled ? 460 : 20000, ctx.currentTime, soft);
  door.gain.gain.setTargetAtTime(muffled ? 0.5 : 1, ctx.currentTime, soft);
}

/* ---------- for the game ---------- */

// rate: tempo and pitch. wait: stay in the intro until breakLoose(). delay: seconds of silence first
export function playSong(song, { rate = 1, wait = false, delay = 0 } = {}) {
  if (wanted?.song === song) return;
  fade(0.6);
  fierce = false;
  wanted = { song, rate, wait, due: performance.now() + delay * 1000 };
  tick();
}
export function stopSong(seconds = 1) {
  fade(seconds);
  wanted = null;
}
// Lights out: the song itself starts on this very moment
export function breakLoose() {
  if (!wanted?.wait) return;
  fade(0.05);
  wanted.wait = false;
  tick();
}
// Last lap: the block that is queued but not yet heard is played again, harder
export function goFierce() {
  fierce = true;
  const out = output();
  if (!now?.last || now.last.at < out.ctx.currentTime + 0.1) return;
  for (const src of now.last.sources) {
    src.stop();
    src.disconnect();
    now.sources.delete(src);
  }
  now.i = now.last.i;
  now.at = now.last.at;
  tick();
}
// Paused: the music plays on behind a closed door
export function muffle(value) {
  muffled = value;
  if (door) swing(output().ctx, 0.08);
}
export const musicOn = () => on;
export function setMusic(value) {
  on = value;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // Without storage the choice lasts until the page closes
  }
  if (on) {
    record();
    tick();
  } else fade(0.3);
}
