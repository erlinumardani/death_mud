// The sound of a race: engines, tyres on every surface, weapons, impacts, damage and surroundings.
import { Engine, Loop, duck, play, setPlace } from './audio.js';
import { stageOf } from './damage.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const REACH = 62; // beyond this nothing is heard

// Surroundings per weather: [loop, volume], echo
const AROUND = {
  dust: { loops: [['wind', 0.2]], echo: 'open' },
  rain: { loops: [['rain', 0.26], ['wind', 0.07]], echo: 'trees' },
  snow: { loops: [['wind', 0.3]], echo: 'open' },
  leaves: { loops: [['forest', 0.3], ['wind', 0.05]], echo: 'trees' },
  embers: { loops: [['arena', 0.3]], echo: 'stadium' },
};
// Tyres on the ground: loop, volume, pitch, brightness
const GROUND = {
  dirt: ['gravel', 0.3, 1, 5200], rough: ['gravel', 0.42, 0.82, 6500], rocks: ['gravel', 0.55, 0.66, 4600], sand: ['gravel', 0.4, 0.9, 1100],
  mud: ['wet', 0.42, 0.62, 2100], water: ['wet', 0.62, 1.05, 9000], ice: ['frost', 0.13, 1.25, 12000], snow: ['frost', 0.4, 0.85, 4800],
  tarmac: ['asphalt', 0.34, 1, 5200], concrete: ['asphalt', 0.4, 1.18, 6400], planks: ['asphalt', 0.6, 0.62, 1900],
};
const WALL = { rock: 'stone', log: 'wood', tyres: 'rubber', drift: 'snow', jersey: 'stone' };
const PROP = { cone: ['rubber', 0.5, 1.7], tyre: ['rubber', 0.8, 1.1], drum: ['drum', 0.8, 1], crate: ['smash', 0.8, 1] };

export class RaceSound {
  // view: the RaceView, for the point the camera watches, the theme and the fires
  constructor(race, view) {
    this.race = race;
    this.view = view;
    this.theme = view.theme;
    this.engines = race.cars.map((c) => ({ c, engine: new Engine(c.car, c.stats.vmax * 1.12), was: 0 }));
    const { loops, echo } = AROUND[this.theme.weather] ?? AROUND.dust;
    setPlace(echo);
    this.around = loops.map(([name, volume]) => ({ loop: new Loop(name), volume }));
    this.loops = Object.fromEntries(['gravel', 'asphalt', 'wet', 'frost', 'skid', 'squeal', 'jet', 'rocket', 'fire', 'steam', 'rattle', 'air']
      .map((k) => [k, new Loop(k === 'air' ? 'wind' : k)]));
    this.alarmT = 0;
    this.chatterT = 0;
    this.bump = 0;
    view.loose.onHit = (o, force) => this.prop(o, force);
    view.say = (name, x, z, volume) => this.at(name, x, z, volume, { close: 12 });
  }

  ear() {
    const p = this.race.player;
    return p && !p.dead ? p : this.view.focus;
  }

  // Where a sound comes from, as heard: { volume, pan, far }
  hear(x, z, close = 14) {
    const e = this.ear();
    const dx = x - e.x;
    const dz = z - e.z;
    const d = Math.hypot(dx, dz);
    return { d, volume: d > REACH ? 0 : 1 / (1 + (d / close) ** 2), pan: clamp(dx / 26, -0.85, 0.85), far: clamp((d - 6) / REACH, 0, 1) };
  }

  at(name, x, z, volume = 1, more = {}) {
    const h = this.hear(x, z, more.close);
    play(name, volume * h.volume, { pan: h.pan, far: h.far, ...more });
  }

  // Old road surface under the dirt, if any
  paving(c) {
    const { track } = this.race;
    const u = c.s / track.n;
    return (track.paving ?? []).find(([, a, b]) => (u >= a && u <= b) || u + 1 <= b)?.[0];
  }

  surface(c) {
    if (c.surface !== 'road') return GROUND[c.surface] ? c.surface : 'dirt';
    return this.paving(c) ?? (this.theme.weather === 'snow' ? 'snow' : 'dirt');
  }

  /* ----- events ----- */

  handle(e) {
    const mine = e.car?.player;
    if (e.type === 'count') play(e.n > 0 ? 'count' : 'go');
    else if (e.type === 'lap' && mine) play('lap');
    else if (e.type === 'pickup' && mine) play(e.kind);
    else if (e.type === 'shot') this.at('shot', e.x, e.z, mine ? 0.9 : 0.8);
    else if (e.type === 'hit') this.hit(e);
    else if (e.type === 'spent') this.at('dirt', e.x, e.z, 0.7, { close: 8 });
    else if (e.type === 'launch') this.at('launch', e.x, e.z);
    else if (e.type === 'smash') this.at('smash', e.x, e.z);
    else if (e.type === 'restock') this.at('land', e.x, e.z, 0.4, { close: 12 });
    else if (e.type === 'mine') this.at('mine', e.car.x, e.car.z, 1, { close: 9 });
    else if (e.type === 'explode') {
      const big = e.size > 1;
      // Blasts carry further than anything else
      this.at(big ? 'explode' : 'boom', e.x, e.z, 1, { close: 26, echo: 0.5 });
      const { d } = this.hear(e.x, e.z);
      if (d < 34) duck((big ? 0.75 : 0.55) * (1 - d / 40));
    } else if (e.type === 'wreck') {
      this.at('glass', e.car.x, e.car.z);
      this.at('part', e.car.x, e.car.z, 0.9, { delay: 0.35 });
    } else if (e.type === 'crash') this.crash(e);
    else if (e.type === 'land') {
      const k = clamp(e.force / 17, 0.3, 1);
      this.at('land', e.car.x, e.car.z, k, { rate: 1.12 - k * 0.22 });
      if (mine) this.bump = 1;
    } else if (e.type === 'break') this.broken(e);
  }

  hit(e) {
    const mine = e.car?.player;
    if (e.drum) this.at('drum', e.x, e.z);
    else if (e.car) {
      this.at('hit', e.x, e.z, mine ? 1.1 : 0.8);
      if (Math.random() < (mine ? 0.3 : 0.16)) this.at('ricochet', e.x, e.z, 0.8, { delay: 0.01 });
    } else {
      this.at('stone', e.x, e.z, 0.35, { rate: 1.7 });
      if (Math.random() < 0.6) this.at('ricochet', e.x, e.z);
    }
  }

  crash(e) {
    const force = clamp(e.force / 20, 0.15, 1);
    if (e.cars) {
      this.at(e.force > 13 ? 'crash' : 'bump', e.x, e.z, 0.35 + force * 0.75, { rate: 1.1 - force * 0.16 });
    } else {
      const paved = e.car && ['tarmac', 'concrete'].includes(this.paving(e.car)) && this.theme.barrier !== 'log';
      const wall = e.boulder ? 'stone' : WALL[paved ? 'jersey' : this.theme.barrier] ?? 'stone';
      this.at(wall, e.x, e.z, 0.4 + force * 0.7, { rate: 1.1 - force * 0.18 });
      this.at(e.force > 19 ? 'crash' : 'bump', e.x, e.z, (wall === 'stone' ? 0.7 : 0.4) * (0.4 + force * 0.6));
    }
    if (e.force > 17) this.at('glass', e.x, e.z, 0.4 + force * 0.4, { delay: 0.02 });
    if (e.car?.player || e.cars?.some((c) => c.player)) this.bump = 1;
  }

  // A car slipped one damage stage down
  broken({ car: c, stage }) {
    const near = { close: c.player ? 30 : 12 };
    if (stage === 1) this.at('bump', c.x, c.z, 0.5, { ...near, rate: 1.25 });
    if (stage >= 2 && stage <= 4) this.at('part', c.x, c.z, 1, near);
    if (stage === 2) this.at('glass', c.x, c.z, 0.7, near);
    if (stage === 3) this.at('turbo', c.x, c.z, 1.2, { ...near, rate: 0.7 });
    if (stage === 4) for (const delay of [0, 0.12, 0.31]) this.at('zap', c.x, c.z, 1, { ...near, delay });
    if (stage === 5) this.at('boom', c.x, c.z, 0.5, { ...near, rate: 1.35 });
    if (stage === 6) for (const delay of [0, 0.16, 0.38]) this.at('pop', c.x, c.z, 1.2, { ...near, delay, rate: 0.75 });
  }

  prop(o, force) {
    const [name, volume, rate] = PROP[o.kind] ?? PROP.cone;
    this.at(name, o.x, o.z, volume * clamp(force / 22, 0.25, 1), { rate, close: 9 });
  }

  /* ----- per frame ----- */

  update(dt, input) {
    const { race, loops } = this;
    const waiting = race.countdown > 0;
    let jet = { volume: 0 };
    let fire = { volume: 0 };
    const loudest = (a, x, z, k, close) => {
      const h = this.hear(x, z, close);
      h.volume *= k;
      return h.volume > a.volume ? h : a;
    };
    for (const v of this.engines) {
      const { c, engine } = v;
      if (c.dead) {
        engine.quiet();
        fire = loudest(fire, c.x, c.z, 1);
        continue;
      }
      const stage = stageOf(c.hp);
      const h = this.hear(c.x, c.z, 11);
      // On the grid the player may rev the engine; rivals blip theirs
      const gas = waiting ? (c.player ? input.gas : Math.sin(race.countdown * 5 + c.place * 2.1) > 0.35 ? 0.9 : 0) : c.input.gas;
      const ear = this.ear();
      const closing = c.player || h.d < 1 ? 0 : ((ear.vx ?? 0) - c.vx) * ((c.x - ear.x) / h.d) + ((ear.vz ?? 0) - c.vz) * ((c.z - ear.z) / h.d);
      const pop = engine.update(dt, {
        speed: waiting ? 0 : c.speed, gas, air: c.air && !waiting, boost: c.boosting, sick: [0, 0, 0, 0.12, 0.45, 0.65, 0.95][stage],
        volume: c.player ? 0.36 : 0.34 * h.volume, pan: c.player ? 0 : h.pan, far: h.far, doppler: 1 + clamp(closing / 230, -0.2, 0.2),
      });
      if (pop) this.at('pop', c.x, c.z, c.player ? 0.6 : 0.5, { close: 11 });
      if (c.boosting) jet = loudest(jet, c.x, c.z, c.player ? 1 : 0.8);
      if (c.boosting && !v.was) this.at('turbo', c.x, c.z, 1.4, { rate: 0.8 });
      v.was = c.boosting;
      if (stage >= 5) fire = loudest(fire, c.x, c.z, stage === 5 ? 0.5 : 0.85);
    }
    for (const e of this.view.world.emitters) if (e.type === 'fire') fire = loudest(fire, e.x, e.z, 0.5, 7);
    for (const f of this.view.fx.fires) fire = loudest(fire, f.x, f.z, 0.7, 9);
    let rocket = { volume: 0 };
    for (const m of race.missiles) rocket = loudest(rocket, m.x, m.z, 1, 13);
    loops.jet.set(jet.volume * 0.42, { pan: jet.pan, rate: 0.95 + Math.random() * 0.03 });
    loops.rocket.set(rocket.volume * 0.5, { pan: rocket.pan, cut: 1200 + 9000 * (1 - (rocket.far ?? 0)) });
    loops.fire.set(fire.volume * 0.4, { pan: fire.pan, soft: 0.15 });
    for (const { loop, volume } of this.around) loop.set(volume, { soft: 0.6 });
    this.wheels(dt, waiting);
  }

  // Everything heard from the player's own seat
  wheels(dt, waiting) {
    const { loops } = this;
    const c = this.race.player;
    const quiet = !c || c.dead || waiting;
    const v = quiet ? 0 : Math.abs(c.speed) / 30;
    const kind = quiet ? 'dirt' : this.surface(c);
    const [ground, volume, pitch, cut] = GROUND[kind];
    const roll = quiet || c.air ? 0 : volume * clamp(v * 1.3, 0, 1);
    for (const k of ['gravel', 'asphalt', 'wet', 'frost']) loops[k].set(k === ground ? roll : 0, { rate: pitch * (0.72 + v * 0.45), cut: k === ground ? cut * (0.5 + v * 0.6) : 9000 });
    const slip = quiet || c.air ? 0 : clamp((c.slide - 2) / 7, 0, 1) + (c.input.brake && c.speed > 7 ? 0.45 : 0);
    const paved = ground === 'asphalt' && kind !== 'planks';
    loops.squeal.set(paved ? Math.min(1, slip) * 0.2 : 0, { rate: 0.82 + v * 0.22 });
    loops.skid.set(paved ? 0 : Math.min(1, slip) * 0.42, { rate: 0.8 + v * 0.3, cut: ground === 'wet' ? 2400 : 7000 });
    loops.air.set(quiet ? 0 : clamp(v, 0, 1.5) ** 2 * 0.13 + (c.air ? 0.08 : 0), { rate: 1.3 + v * 0.4 });

    const stage = quiet ? 0 : stageOf(c.hp);
    this.bump = Math.max(0, this.bump - dt * 1.6);
    const shaking = clamp(v * (['rough', 'rocks', 'planks'].includes(kind) ? 1.4 : 0.8) + this.bump, 0, 1.6);
    loops.rattle.set(stage < 2 ? this.bump * 0.05 : (0.03 + (stage - 1) * 0.028) * shaking, { rate: 0.9 + v * 0.3, cut: 5200 });
    loops.steam.set(quiet ? 0 : [0, 0, 0, 0.055, 0.075, 0.05, 0.05][stage], { soft: 0.3 });
    this.alarmT -= dt;
    if (stage === 6 && this.alarmT <= 0) {
      this.alarmT = 1.15;
      play('alarm', 1, { echo: 0 });
    }
  }

  // Pause: all loops fade, the next update brings them back
  hush() {
    for (const v of this.engines) v.engine.quiet();
    for (const l of [...Object.values(this.loops), ...this.around.map((a) => a.loop)]) l.set(0);
  }

  dispose() {
    for (const v of this.engines) v.engine.stop();
    for (const l of [...Object.values(this.loops), ...this.around.map((a) => a.loop)]) l.stop();
    this.view.loose.onHit = null;
    this.view.say = () => {};
    setPlace('hall');
  }
}
