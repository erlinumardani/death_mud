// Race overlay: standings, gauges, weapons, minimap and messages
import { SUPPLY, icon, skull, supplyIcon } from './icons.js';
import { PARTS, PARTS_LOST, STAGES, stageOf } from './damage.js';
import { MAX_MISSILES } from './race.js';

const $ = (html) => {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};

const TIPS = [['↑ ↓ ← →', 'kemudi', 'drive'], ['Spasi', 'tembak', 'a'], ['Q', 'rudal', 'x'], ['E', 'ranjau', 'y'], ['Shift', 'turbo', 'b']];

const ARC = 'M20.500 86 A46 46 0 1 1 95.500 86'; // speedometer, open at the bottom
const TOP = 190; // km/h at its end

export class Hud {
  // info: { track, haze, tips }
  constructor(el, race, { track, haze, tips }) {
    this.el = el;
    this.race = race;
    const slot = (kind, key, pad) => `<div class="slot ${kind}" style="--c:${SUPPLY[kind].color}">${icon(supplyIcon(kind))}<b></b><kbd data-pad="${pad}">${key}</kbd><i><u></u></i></div>`;
    el.innerHTML = `
      <div class="hud-air" style="--haze:${haze}"></div>
      <div class="hud-crit"></div><div class="hud-hurt"></div>
      <div class="hud-race"><div class="spot"><b class="place"></b><span class="of"></span></div><div class="leg"><span class="lap"></span><i class="laps">${'<u></u>'.repeat(race.laps)}</i><em>${track}</em></div></div>
      <ol class="hud-order"></ol>
      <div class="hud-feed" aria-live="polite"></div>
      <div class="hud-car">
        <canvas class="hud-map" width="330" height="220" aria-hidden="true"></canvas>
        <div class="gauge"><svg viewBox="0 0 116 96" aria-hidden="true"><path pathLength="100" d="${ARC}"/><path class="needle" pathLength="100" d="${ARC}"/></svg><p class="speed"><b></b>km/j</p></div>
        <div class="dash"><div class="hp" role="img">${'<i></i>'.repeat(12)}</div><p class="hp-text"></p></div>
      </div>
      <div class="hud-guns">${slot('ammo', 'Spasi', 'a')}${slot('missile', 'Q', 'x')}${slot('mines', 'E', 'y')}${slot('turbo', 'Shift', 'b')}</div>
      <p class="hud-cash"></p>
      <div class="hud-big" aria-live="assertive"></div>
      ${tips ? `<dl class="hud-tips">${TIPS.map(([k, v, pad]) => `<div><dt><kbd data-pad="${pad}">${k}</kbd></dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}`;
    const q = (s) => el.querySelector(s);
    this.ui = {
      place: q('.place'), of: q('.of'), lap: q('.lap'), laps: [...el.querySelectorAll('.laps u')], order: q('.hud-order'), map: q('.hud-map'),
      speed: q('.speed b'), gauge: q('.gauge'), needle: q('.needle'), hp: q('.hp'), cells: [...el.querySelectorAll('.hp i')], hpText: q('.hp-text'), cash: q('.hud-cash'),
      big: q('.hud-big'), feed: q('.hud-feed'), hurt: q('.hud-hurt'), crit: q('.hud-crit'), tips: q('.hud-tips'),
    };
    this.slots = Object.fromEntries(['ammo', 'missile', 'mines', 'turbo'].map((k) => {
      const box = q(`.slot.${k}`);
      return [k, { box, count: box.querySelector('b'), bar: box.querySelector('u'), last: null }];
    }));
    this.touchCounts = Object.fromEntries([...document.querySelectorAll('#touch [data-count]')].map((n) => [n.dataset.count, n]));
    this.rows = new Map(race.cars.map((c) => {
      const row = $('<li><i></i><span></span><u><b></b></u></li>');
      row.style.setProperty('--c', c.color);
      row.querySelector('span').textContent = c.name;
      if (c.player) row.classList.add('me');
      return [c, { row, bar: row.querySelector('b') }];
    }));
    this.ui.of.textContent = `/${race.cars.length}`;
    this.lastHp = race.player.hp;
    this.lastCash = 0;
    this.lastPlace = null;
    this.tick = 0;
    this.drawBase();
    el.hidden = false;
  }

  drawBase() {
    const { track } = this.race;
    const { x0, x1, z0, z1 } = track.bounds;
    const { map } = this.ui;
    const pad = 18;
    this.k = Math.min((map.width - pad * 2) / (x1 - x0), (map.height - pad * 2) / (z1 - z0));
    this.ox = (map.width - (x1 - x0) * this.k) / 2 - x0 * this.k;
    this.oz = (map.height - (z1 - z0) * this.k) / 2 - z0 * this.k;
    this.path = new Path2D();
    track.nodes.forEach((p, i) => (i ? this.path.lineTo(this.ox + p.x * this.k, this.oz + p.z * this.k) : this.path.moveTo(this.ox + p.x * this.k, this.oz + p.z * this.k)));
    this.path.closePath();
  }

  // kind: '' plain, 'count' for the lamps, 'go', 'bad'
  big(text, kind = '') {
    const { big } = this.ui;
    big.textContent = text;
    big.className = `hud-big ${kind}`;
    void big.offsetWidth;
    big.classList.add('show');
    clearTimeout(this.bigT);
    this.bigT = setTimeout(() => big.classList.remove('show'), kind === 'count' ? 800 : 1300);
  }

  feed(text, color = null) {
    const line = document.createElement('p');
    line.textContent = text;
    if (color) line.style.setProperty('--c', color);
    this.ui.feed.append(line);
    while (this.ui.feed.children.length > 4) this.ui.feed.firstChild.remove();
    setTimeout(() => line.remove(), 3600);
  }

  // Who wrecked whom: the skull takes less room than the word, which stays for screen readers
  kill(killer, victim) {
    this.feed(killer.name, killer.color);
    this.ui.feed.lastChild.append($(skull()), $('<span class="said"> menghancurkan </span>'), victim.name);
  }

  // The player's car dropped to another damage stage
  damaged(stage) {
    const color = stage >= 5 ? '#ff5a1f' : stage >= 3 ? '#ffb31f' : null;
    const n = PARTS_LOST[stage];
    if (n > PARTS_LOST[stage - 1]) this.feed(`${PARTS[this.race.player.car][n - 1]} lepas!`, color);
    else this.feed(STAGES[stage].note, color);
    if (stage >= 5) this.big(STAGES[stage].name, 'bad');
  }

  // Restarts a one-off animation class
  blip(el, name) {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }

  slot(kind, value, share, low) {
    const s = this.slots[kind];
    if (s.last !== null && value > s.last) this.blip(s.box, 'gain');
    if (value !== s.last) {
      s.last = value;
      s.count.textContent = value;
      const n = this.touchCounts[kind];
      if (n) {
        n.textContent = value;
        n.parentElement.classList.toggle('none', !value);
      }
    }
    s.bar.style.transform = `scaleX(${share})`;
    s.box.classList.toggle('low', low);
  }

  update() {
    const { race, ui } = this;
    const p = race.player;
    if (p.hp < this.lastHp - 0.4) this.blip(ui.hurt, 'on');
    this.lastHp = p.hp;
    this.tick += 1;
    if (this.tick % 4) return;
    if (p.place !== this.lastPlace) {
      if (this.lastPlace) this.blip(ui.place, p.place < this.lastPlace ? 'up' : 'down');
      this.lastPlace = p.place;
      ui.place.textContent = p.place;
    }
    const lap = Math.min(race.laps, Math.max(1, p.lap));
    ui.lap.textContent = `Putaran ${lap}`;
    ui.laps.forEach((u, i) => { u.className = i < lap - 1 ? 'done' : i === lap - 1 ? 'now' : ''; });
    const kmh = p.dead ? 0 : Math.round(Math.abs(p.speed) * 3.4);
    ui.speed.textContent = kmh;
    ui.needle.style.strokeDasharray = `${Math.min(100, (kmh / TOP) * 100)} 100`;
    ui.gauge.classList.toggle('boost', !!p.boosting);
    const hp = Math.max(0, p.hp);
    ui.cells.forEach((c, i) => { c.className = i < Math.ceil((hp / 100) * ui.cells.length) ? 'on' : ''; });
    const stage = stageOf(hp);
    ui.hp.className = `hp ${stage >= 5 ? 'low' : stage >= 3 ? 'mid' : ''}`;
    ui.hpText.textContent = p.dead ? 'Hancur' : `Bodi ${Math.ceil(hp)}, ${STAGES[stage].name.toLowerCase()}`;
    ui.crit.className = `hud-crit ${p.dead ? '' : stage === 6 ? 'on worst' : stage === 5 ? 'on' : ''}`;
    this.slot('ammo', Math.floor(p.ammo), p.ammo / 100, p.ammo < 20);
    this.slot('missile', p.missiles, p.missiles / MAX_MISSILES, false);
    this.slot('mines', p.mines, Math.min(1, p.mines / 8), false);
    this.slot('turbo', Math.floor(p.turbo), p.turbo / 100, p.turbo < 12);
    this.slots.missile.box.classList.toggle('none', !p.missiles);
    this.slots.mines.box.classList.toggle('none', !p.mines);
    if (p.cash !== this.lastCash) {
      this.lastCash = p.cash;
      ui.cash.textContent = `+$${p.cash}`;
      this.blip(ui.cash, 'on');
    }
    if (ui.tips && race.time > 9) {
      ui.tips.remove();
      ui.tips = null;
    }
    race.order.forEach((c, i) => {
      const { row, bar } = this.rows.get(c);
      if (ui.order.children[i] !== row) ui.order.insertBefore(row, ui.order.children[i] ?? null);
      row.classList.toggle('out', c.dead);
      bar.style.transform = `scaleX(${Math.max(0, c.hp) / 100})`;
      const state = stageOf(c.hp);
      bar.className = state >= 5 ? 'low' : state >= 3 ? 'mid' : '';
    });
    const ctx = ui.map.getContext('2d');
    ctx.clearRect(0, 0, ui.map.width, ui.map.height);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(239,230,214,0.25)';
    ctx.lineWidth = 15;
    ctx.stroke(this.path);
    ctx.strokeStyle = '#efe6d6';
    ctx.lineWidth = 6;
    ctx.stroke(this.path);
    ctx.fillStyle = '#ff3b22';
    for (const m of race.mines) ctx.fillRect(this.ox + m.x * this.k - 3, this.oz + m.z * this.k - 3, 6, 6);
    for (const c of [...race.cars].sort((a, b) => (a.player ? 1 : 0) - (b.player ? 1 : 0))) {
      if (c.dead) continue;
      ctx.beginPath();
      ctx.arc(this.ox + c.x * this.k, this.oz + c.z * this.k, c.player ? 11 : 8, 0, 7);
      ctx.fillStyle = c.color;
      ctx.strokeStyle = '#15100c';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fill();
    }
    if (p.wrongWay && !p.finished && this.tick % 60 === 0) this.big('Putar balik!', 'bad');
  }

  close() {
    clearTimeout(this.bigT);
    this.el.hidden = true;
    this.el.innerHTML = '';
  }
}
