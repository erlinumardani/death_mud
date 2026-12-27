// Menu screens over the garage. Every render rebuilds the panel from the career state.
import { CARS, CAR_KEYS, MAX_LEVEL, UPGRADES, carStats, upgradeCost } from './cars.js';
import { TERRAIN_NAMES, TRACKS, buildTrack } from './tracks.js';
import {
  BOSS, DIFFICULTY, EXTRAS, KILL_BONUS, LOAN, TIERS, bossWear, buyCar, buyExtra, buyUpgrade, finalOpen, gearOf, playerRank, repair, repairPrice,
  repayLoan, sloganOf, standings, takeLoan, tradeIn,
} from './career.js';
import { NO_GEAR } from './gear.js';
import { isMuted, play } from './audio.js';
import { musicOn } from './music.js';
import { STAGES, stageOf } from './damage.js';
import { icon, skull } from './icons.js';
import { canFill, isFull, needsHomeScreen } from './fullscreen.js';
import { MENU, firstChoice, neighbour } from './gamepad.js';

export const money = (n) => `$${Math.round(n).toLocaleString('id-ID')}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const KMH = 3.4;
const PARTS = Object.keys(UPGRADES);
const TABS = {
  race: { name: 'Balapan', icon: 'flag', title: 'Papan balap' },
  shop: { name: 'Bengkel', icon: 'repair', title: 'Bengkel' },
  dealer: { name: 'Dealer', icon: 'wheel', title: 'Dealer' },
  market: { name: 'Pasar gelap', icon: 'crate', title: 'Pasar gelap' },
  table: { name: 'Klasemen', icon: 'cup', title: 'Klasemen' },
};
const DANGER = { easy: 1, medium: 2, hard: 3, final: 4 };
const KEYS_HELP = [
  ['↑ ↓ ← →', 'Gas, rem, belok', 'drive'], ['Spasi', 'Tembak', 'a'], ['Q', 'Rudal', 'x'], ['E', 'Ranjau', 'y'], ['Shift', 'Turbo', 'b'],
  ['R', 'Kembali ke jalur', 'select'], ['P', 'Jeda', 'start'], ['N', 'Suara'], ['B', 'Musik'],
  ...(canFill ? [['L', 'Layar penuh']] : []),
];
const keysHtml = () => `<dl class="keys">${KEYS_HELP.map(([k, v, pad]) => `<div${pad ? '' : ' class="no-pad"'}><dt><kbd${pad ? ` data-pad="${pad}"` : ''}>${k}</kbd></dt><dd>${v}</dd></div>`).join('')}</dl>`;
// Two faces, one button: the page's styles show the one that fits
const fullHtml = (text) => (canFill ? `<button class="tool full-btn" data-do="full" aria-label="Layar penuh" aria-pressed="${isFull()}" title="Layar penuh">${icon('full')}${icon('window')}${text ? '<b>Layar penuh</b><b>Keluar dari layar penuh</b>' : ''}</button>` : '');
const muteHtml = (text) => {
  const label = isMuted() ? 'Nyalakan suara' : 'Matikan suara';
  return `<button class="tool" data-do="mute" aria-label="${label}" title="${label}">${icon(isMuted() ? 'mute' : 'sound')}${text ? `<b>${label}</b>` : ''}</button>`;
};
const musicHtml = (text) => {
  const label = musicOn() ? 'Matikan musik' : 'Nyalakan musik';
  return `<button class="tool" data-do="music" aria-label="${label}" title="${label}">${icon(musicOn() ? 'music' : 'silent')}${text ? `<b>${label}</b>` : ''}</button>`;
};
const pips = (level) => `<span class="pips">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < level ? 'on' : ''}"></i>`).join('')}</span>`;

const outlines = {};
function outline(key) {
  if (!outlines[key]) {
    const t = buildTrack(key);
    const { x0, x1, z0, z1 } = t.bounds;
    const d = t.nodes.filter((_, i) => i % 3 === 0).map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.z.toFixed(1)}`).join('');
    const s = t.place(0);
    outlines[key] = `<svg class="map" viewBox="${x0 - 14} ${z0 - 14} ${x1 - x0 + 28} ${z1 - z0 + 28}" aria-hidden="true"><path class="bed" d="${d}Z"/><path d="${d}Z"/><circle cx="${s.x}" cy="${s.z}" r="8"/></svg>`;
  }
  return outlines[key];
}
const terrain = (key) => [...new Set(TRACKS[key].features.map((f) => f.type))].filter((t) => t !== 'boulder').slice(0, 4).map((t) => TERRAIN_NAMES[t]);

// What each part changes: label, value, top of the scale, how to write it
const percent = (v) => `${Math.round(v * 100)}%`;
const EFFECT = {
  gun: [['Daya peluru', (s) => s.gun, 1.9, percent]],
  launcher: [['Ledakan', (s) => s.launcher, 1.4, percent], ['Rudal dibawa', (s) => s.rockets, 4, String]],
  engine: [['Laju', (s) => s.vmax, 38, (v) => `${Math.round(v * KMH)} km/j`], ['Tarikan', (s) => s.accel, 28, (v) => v.toFixed(1)]],
  tire: [['Cengkeraman', (s) => s.grip, 9.6, (v) => v.toFixed(1)], ['Medan berat', (s) => s.offroad, 1, percent]],
  armor: [['Ketahanan', (s) => s.armor, 235, (v) => String(Math.round(v))]],
};
const DEALER = [EFFECT.engine[0], EFFECT.engine[1], EFFECT.tire[0], EFFECT.tire[1], EFFECT.armor[0], EFFECT.gun[0]];

// One line of a comparison: what the player has, and how far the other one goes beyond or falls short
function statBar([label, read, max, write], own, other) {
  const [a, b] = [read(own), read(other)];
  const [low, high] = [Math.min(a, b), Math.max(a, b)].map((v) => Math.min(100, (v / max) * 100));
  const better = b >= a;
  const same = write(a) === write(b);
  return `<div class="stat"><span>${label}</span><b>${same ? write(a) : `${write(a)} <em class="${better ? 'gain' : 'loss'}">${write(b)}</em>`}</b>
    <i><u style="width:${low}%"></u><u class="${better ? 'plus' : 'minus'}" style="left:${low}%;width:${high - low}%"></u></i></div>`;
}

export class Menu {
  // hooks: { start(name, difficulty), resume(), unpause(), respawn(), quit(), title(), career(), race(offer), save(), mute(), music(),
  //          stage(shot, part), showCar(key, hp, gear), work(part), togglePad(), padShown(), full() }
  constructor(el, hooks) {
    this.el = el;
    this.hooks = hooks;
    this.tab = 'race';
    this.pick = 0;
    this.part = 'gun'; // part on the workbench
    this.peek = null; // level of it that is being tried on, null: the one it has
    this.shownCash = null;
    this.toasts = document.createElement('div');
    this.toasts.id = 'toasts';
    this.toasts.setAttribute('role', 'status');
    el.after(this.toasts);
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-do]');
      if (b && !b.disabled && b.getAttribute('aria-disabled') !== 'true') this.act(b.dataset.do, b.dataset.arg);
      else if (b) play('deny');
    });
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      this.tab = 'race';
      hooks.start(String(f.get('name')).trim().slice(0, 16) || 'Pendatang', f.get('difficulty'));
    });
    addEventListener('keydown', (e) => this.key(e));
  }

  // 1 to 5 open the tabs, arrows choose, Enter races
  key(e) {
    if (this.el.hidden || this.el.className !== 'garage' || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const names = Object.keys(TABS);
    const side = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    const up = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (/^[1-5]$/.test(e.key)) this.act('tab', names[Number(e.key) - 1]);
    else if (this.tab === 'race' && up) {
      const n = this.cards.length;
      this.act('pick', (this.pick + n + up) % n);
    } else if (this.tab === 'dealer' && side) this.act('step', side);
    else if (this.tab === 'shop' && side) this.act('part', PARTS[(PARTS.indexOf(this.part) + PARTS.length + side) % PARTS.length]);
    else if (this.tab === 'shop' && up) this.act('peek', Math.min(MAX_LEVEL, Math.max(0, (this.peek ?? this.career.up[this.part]) - up)));
    else if (this.tab === 'race' && e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) this.act('race');
    else return;
    e.preventDefault();
  }

  // Gamepad: stick or d-pad moves the highlight, A chooses, B goes back, the shoulder buttons change tabs
  pad({ pressed, dir, scroll }, dt) {
    if (this.el.hidden) return;
    const screen = this.el.className;
    const garage = screen === 'garage';
    if (scroll) (this.el.querySelector('.panel') ?? this.el).scrollTop += scroll * 900 * dt;
    if (garage && (pressed.has(MENU.prev) || pressed.has(MENU.next))) {
      const names = Object.keys(TABS);
      this.act('tab', names[(names.indexOf(this.tab) + (pressed.has(MENU.next) ? 1 : names.length - 1)) % names.length]);
      document.activeElement?.blur();
    } else if (pressed.has(MENU.start)) {
      if (screen === 'pause') this.act('unpause');
      else if (garage && this.tab === 'race') this.act('race');
    } else if (pressed.has(MENU.back)) {
      if (screen === 'pause') this.act('unpause');
      else if (screen === 'result') this.act('garage');
      else if (garage && this.tab !== 'race') this.act('tab', 'race');
    }
    if (this.el.hidden) return;
    let now = this.el.contains(document.activeElement) ? document.activeElement : null;
    if (!now) {
      // In the shops the highlight starts on the goods, never on a button that spends money
      const start = garage && this.tab !== 'race' ? ['.picker [aria-pressed="true"]', 'nav [aria-current]'] : ['.go'];
      now = start.map((s) => this.el.querySelector(s)).find(Boolean) ?? firstChoice(this.el);
      now?.focus();
    } else if (dir) {
      const next = neighbour(this.el, now, dir);
      if (next) next.focus();
      else if (dir === 'up' || dir === 'down') (now.closest('.panel') ?? this.el).scrollBy({ top: dir === 'down' ? 120 : -120 });
    } else if (pressed.has(MENU.ok)) now.click();
  }

  hide() {
    this.el.hidden = true;
    this.el.innerHTML = '';
    this.toasts.replaceChildren();
  }

  show(screen, html) {
    // Rebuilding the page must not lose the keyboard focus
    const held = this.el.contains(document.activeElement) ? document.activeElement.dataset : null;
    const same = this.el.className === screen && !this.el.hidden;
    this.el.hidden = false;
    this.el.className = screen;
    this.el.toggleAttribute('data-fresh', !same);
    this.el.innerHTML = html;
    if (held?.do) this.el.querySelector(`[data-do="${held.do}"]${held.arg === undefined ? '' : `[data-arg="${held.arg}"]`}`)?.focus({ preventScroll: true });
  }

  // Sound and music also change by key: their buttons are redrawn where they stand
  sync() {
    for (const [name, html] of Object.entries({ mute: muteHtml, music: musicHtml })) {
      for (const b of this.el.querySelectorAll(`[data-do="${name}"]`)) {
        const held = b === document.activeElement;
        b.insertAdjacentHTML('afterend', html(b.querySelector('b') !== null));
        if (held) b.nextElementSibling.focus({ preventScroll: true });
        b.remove();
      }
    }
  }

  // Says what just happened to the car or the money
  toast(text, kind = 'check') {
    const line = document.createElement('p');
    line.innerHTML = `${icon(kind)}<span>${esc(text)}</span>`;
    this.toasts.replaceChildren(line);
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => line.remove(), 2600);
  }

  title(saved) {
    this.hooks.stage('title');
    this.shownCash = null;
    const form = `<form>
        <label>Nama pembalap<input name="name" maxlength="16" autocomplete="off" placeholder="Pendatang" /></label>
        <fieldset><legend>Tingkat lawan</legend>
          ${Object.entries(DIFFICULTY).map(([k, d], i) => `<label><input type="radio" name="difficulty" value="${k}" ${k === 'normal' ? 'checked' : ''} /><span>${skull().repeat(i + 1)}<b>${d.name}</b></span></label>`).join('')}
        </fieldset>
        ${saved ? '<p class="warn">Karier yang tersimpan akan terhapus.</p>' : ''}
        <button class="${saved ? '' : 'go'}"><b>Mulai karier</b></button>
      </form>`;
    this.show('title', `
      <section class="side">
        <h1 class="logo" aria-label="Lumpur Maut">${skull()}<span>Lumpur</span><span>Maut</span></h1>
        <p class="lead">Balap tempur di jalur tanah. Naik dari peringkat 20, lalu tantang Si Hantu Kawah.</p>
        ${saved ? `<button class="go resume" data-do="resume"><b>Lanjutkan karier</b><small>${esc(saved.name)}, peringkat ${playerRank(saved)}, ${money(saved.cash)}</small></button>
          <details><summary>Karier baru</summary>${form}</details>` : form}
        ${keysHtml()}
        ${needsHomeScreen ? '<p class="hint">Mau layar penuh di iPhone? Buka menu Bagikan, lalu tambahkan game ini ke Layar Utama.</p>' : ''}
        <div class="links">${musicHtml(true)}${fullHtml(true)}<a href="./index.html">Lihat koleksi model 3D</a></div>
      </section>`);
  }

  // Parts to show on the car: the ones it has, or the one being tried on
  get outfit() {
    const { career: c, tab } = this;
    if (this.browse !== c.car) return NO_GEAR;
    const gear = gearOf(c);
    return tab === 'shop' && this.peek !== null ? { ...gear, [this.part]: this.peek } : gear;
  }

  garage(career, tab = this.tab) {
    if (tab !== this.tab) this.peek = null;
    this.career = career;
    this.tab = tab;
    this.browse = tab === 'dealer' ? this.browse ?? career.car : career.car;
    this.hooks.stage(tab, this.part);
    this.hooks.showCar(this.browse, this.browse === career.car ? career.hp : 100, this.outfit);
    this.el.dataset.tab = tab;
    const top = this.el.querySelector('.panel')?.scrollTop ?? 0;
    const hp = Math.round(career.hp);
    const rank = playerRank(career);
    const tabs = Object.entries(TABS).map(([k, t]) => {
      const alert = k === 'shop' && hp < 55 ? '<em aria-label="mobil perlu diperbaiki">!</em>' : k === 'market' && career.loan?.races === 1 ? '<em aria-label="utang jatuh tempo">!</em>' : '';
      return `<button data-do="tab" data-arg="${k}" ${k === tab ? 'aria-current="page"' : ''}>${icon(t.icon)}<span>${t.name}</span>${alert}</button>`;
    }).join('');
    this.show('garage', `
      <header>
        <div class="plate" aria-label="Peringkat ${rank} dari 20"><b>${rank}</b><span><strong>${esc(career.name)}</strong><small>${career.points} poin</small></span></div>
        <nav aria-label="Garasi">${tabs}</nav>
        <div class="cash"><strong>${money(career.cash)}</strong><small>${career.loan ? `Utang ${money(LOAN.repay)}, ${career.loan.races} lomba lagi` : `Lomba ke-${career.round}`}</small></div>
        <div class="tools">${muteHtml(false)}${musicHtml(false)}${fullHtml(false)}<button class="tool" data-do="title" aria-label="Menu utama" title="Menu utama">${icon('home')}</button></div>
      </header>
      ${tab === 'dealer' ? '<span></span>' : this.rig(career, hp)}
      <section class="sheet">
        <div class="sheet-head"><h1>${TABS[tab].title}</h1><p>${this[`${tab}Note`](career)}</p></div>
        <div class="panel ${tab}">${this[`${tab}Tab`](career)}</div>
        ${tab === 'race' ? this.raceBar(career) : tab === 'dealer' ? this.dealBar(career) : ''}
      </section>`);
    this.el.querySelector('.panel').scrollTop = top;
    this.countCash(career.cash);
  }

  // The player's car at a glance; every part leads to its place on the workbench
  rig(c, hp) {
    const open = (k) => this.tab === 'shop' && k === this.part;
    return `<aside class="rig">
      <h2>${CARS[c.car].name}</h2>
      <div class="body ${hp < 40 ? 'low' : hp < 70 ? 'mid' : ''}"><i role="img" aria-label="Bodi ${hp}%"><u style="width:${hp}%"></u></i><span>Bodi ${hp}%, ${lower(STAGES[stageOf(hp)].name)}</span></div>
      <div class="kit">${PARTS.map((k) => `<button data-do="part" data-arg="${k}" class="${open(k) ? 'open' : ''}" aria-label="${UPGRADES[k].name}: ${UPGRADES[k].levels[c.up[k]]}, tingkat ${c.up[k]} dari ${MAX_LEVEL}" title="${UPGRADES[k].levels[c.up[k]]}">${icon(k)}${pips(c.up[k])}</button>`).join('')}</div>
    </aside>`;
  }

  // Money runs up or down to its new amount
  countCash(to) {
    const el = this.el.querySelector('.cash strong');
    const from = this.shownCash ?? to;
    this.shownCash = to;
    if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    el.classList.add(to > from ? 'up' : 'down');
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 450);
      el.textContent = money(from + (to - from) * k);
      if (k < 1 && el.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { el.textContent = money(to); }, 700);
  }

  /* ----- race ----- */

  raceNote(c) {
    return finalOpen(c) ? 'Duel penghabisan sudah terbuka.' : 'Pilih lomba, lalu tancap gas.';
  }

  raceTab(c) {
    this.cards = [...(finalOpen(c) ? [{ tier: 'final', track: 'arena', rivals: [] }] : []), ...c.offers];
    this.pick = Math.min(this.pick, this.cards.length - 1);
    return this.cards.map((o, i) => {
      const t = TIERS[o.tier];
      const on = i === this.pick;
      const rivals = (o.tier === 'final' ? [BOSS] : o.rivals.map((id) => c.drivers.find((d) => d.id === id))).sort((a, b) => b.skill - a.skill);
      return `<article class="offer ${o.tier} ${on ? 'on' : ''}">
        <button class="pick" data-do="pick" data-arg="${i}" aria-pressed="${on}">
          ${outline(o.track)}
          <span class="what"><small><i class="danger" role="img" aria-label="Bahaya ${DANGER[o.tier]} dari 4">${skull().repeat(DANGER[o.tier])}</i>${t.name}</small><b>${TRACKS[o.track].name}</b><span>${t.laps} putaran, ${lower(TRACKS[o.track].sky)}</span></span>
          <span class="prize"><b>${money(t.prize[0])}</b><span>${t.points[0]} poin</span></span>
        </button>
        ${on ? `<div class="more">
          <ul class="chips">${terrain(o.track).map((n) => `<li>${n}</li>`).join('')}</ul>
          <ul class="rivals">${rivals.map((d) => `<li style="--c:${d.color}"><b>${esc(d.name)}</b><span>${CARS[d.car].name}</span></li>`).join('')}</ul>
          <blockquote><p>${esc(sloganOf(rivals[0].id))}</p><cite>di bak ${esc(rivals[0].name)}</cite></blockquote>
          ${o.tier === 'final' && bossWear(c) ? `<p class="bonus">Mobilnya belum pulih dari duel terakhir. Bodinya tinggal ${100 - bossWear(c) * 8}%.</p>` : ''}
          ${KILL_BONUS[o.tier] ? `<p class="bonus">Tiap lawan yang kamu hancurkan dibayar ${money(KILL_BONUS[o.tier])}.</p>` : ''}
        </div>` : ''}
      </article>`;
    }).join('');
  }

  raceBar(c) {
    const cost = repairPrice(c);
    return `<footer>
      ${c.hp < 75 && c.cash > 0 ? `<button data-do="repair">${icon('repair')}<span>Perbaiki dulu<small>${money(Math.min(cost, c.cash))}</small></span></button>` : ''}
      <button class="go" data-do="race"><b>Balapan</b></button>
    </footer>`;
  }

  // Buy button that says what is missing instead of just going grey
  price(action, arg, price, { owned = null, label = null, go = false } = {}) {
    const { cash } = this.career;
    if (owned) return `<button disabled>${owned}</button>`;
    const short = cash < price;
    return `<button class="${go ? 'go' : ''}" data-do="${action}" ${arg === null ? '' : `data-arg="${arg}"`} aria-disabled="${short}">${short ? `Kurang ${money(price - cash)}` : label ?? money(price)}</button>`;
  }

  /* ----- workshop ----- */

  shopNote() {
    return 'Ketuk satu tingkat untuk mencobanya di mobil.';
  }

  shopTab(c) {
    const cost = repairPrice(c);
    const { part } = this;
    const u = UPGRADES[part];
    const own = c.up[part];
    const seen = this.peek ?? own;
    const next = own < MAX_LEVEL ? own + 1 : null;
    const target = seen === own ? next ?? own : seen;
    const stats = (level) => carStats(c.car, { ...c.up, [part]: level });
    const state = (level) => (level === own ? 'Terpasang' : level < own ? 'Lama' : level === next ? money(upgradeCost(c.car, own)) : 'Terkunci');
    return `
      <article class="fix ${cost ? '' : 'done'}">${icon('repair')}<div><h2>Perbaiki bodi</h2><p>${cost ? `${STAGES[stageOf(c.hp)].shop} Mobil rusak lebih pelan.` : 'Bodi mulus.'}</p></div>
        ${cost ? `<button data-do="repair" aria-disabled="${!c.cash}">${c.cash < cost ? `Sebagian, ${money(c.cash)}` : money(cost)}</button>` : '<button disabled>Beres</button>'}</article>
      <div class="picker parts" role="group" aria-label="Pilih bagian">${PARTS.map((k) => `<button data-do="part" data-arg="${k}" aria-pressed="${k === part}">${icon(k)}<span>${UPGRADES[k].name}</span>${pips(c.up[k])}</button>`).join('')}</div>
      <section class="bench">
        <h2>${u.levels[seen]}</h2><p>${u.effect}.</p>
        <div class="ladder" role="group" aria-label="Tingkat ${lower(u.name)}">${u.levels.map((name, i) => `<button data-do="peek" data-arg="${i}" aria-pressed="${i === seen}" class="${i === own ? 'own' : i < own ? 'old' : i === next ? 'next' : 'locked'}">
          <b>${i}</b><span>${name}</span><small>${i > own + 1 ? icon('lock') : i === own ? icon('check') : ''}${state(i)}</small></button>`).join('')}</div>
        <div class="stats">${EFFECT[part].map((s) => statBar(s, stats(own), stats(target))).join('')}</div>
        ${next ? this.price('upgrade', part, upgradeCost(c.car, own), { go: true, label: `<b>Pasang ${lower(u.levels[next])}</b><small>${money(upgradeCost(c.car, own))}</small>` }) : '<button disabled>Sudah tingkat tertinggi</button>'}
      </section>`;
  }

  /* ----- dealer ----- */

  dealerNote(c) {
    return `Mobilmu laku ${money(tradeIn(c))} kalau ditukar.`;
  }

  dealerTab(c) {
    const key = this.browse;
    const car = CARS[key];
    const mine = key === c.car;
    const now = carStats(c.car, c.up);
    return `
      <div class="stand"><button data-do="step" data-arg="-1" aria-label="Mobil sebelumnya">${icon('back')}</button>
        <div><h2>${car.name}</h2><small>${mine ? 'Mobilmu sekarang' : car.price ? `Harga ${money(car.price)}` : 'Mobil gratisan'}</small></div>
        <button data-do="step" data-arg="1" aria-label="Mobil berikutnya">${icon('next')}</button></div>
      <p>${car.note}</p>
      <div class="stats">${DEALER.map((s) => statBar(s, now, mine ? now : carStats(key))).join('')}</div>
      ${mine ? '' : '<p class="legend"><i class="plus"></i>lebih baik dari mobilmu <i class="minus"></i>lebih buruk</p>'}
      <div class="picker cars" role="group" aria-label="Pilih mobil">${CAR_KEYS.map((k) => `<button data-do="browse" data-arg="${k}" aria-pressed="${k === key}">${CARS[k].name}${k === c.car ? '<small>milikmu</small>' : `<small>${CARS[k].price ? money(CARS[k].price) : 'gratis'}</small>`}</button>`).join('')}</div>`;
  }

  dealBar(c) {
    const key = this.browse;
    if (key === c.car) return '<footer><button disabled>Mobilmu sekarang</button></footer>';
    const price = CARS[key].price - tradeIn(c);
    return `<footer>${this.price('buy', key, Math.max(0, price), {
      go: true, label: `<b>Tukar tambah</b><small>${price > 0 ? `Bayar ${money(price)}` : `Kembali ${money(-price)}`}, bagian lama ikut terjual</small>`,
    })}</footer>`;
  }

  /* ----- black market ----- */

  marketNote() {
    return 'Terpakai habis di lomba berikutnya.';
  }

  marketTab(c) {
    const art = { missiles: 'missile', mines: 'mine', spikes: 'spikes', rocket: 'rocket', sabotage: 'sabotage' };
    return `${Object.entries(EXTRAS).map(([k, x]) => `<article class="good ${c.extras[k] ? 'has' : ''}">${icon(art[k])}<div><h2>${x.name}</h2><p>${x.note}</p></div>
        ${this.price('extra', k, x.price, { owned: c.extras[k] ? 'Terpasang' : null })}</article>`).join('')}
      <article class="good loan ${c.loan ? 'has' : ''}">${icon('cash')}<div><h2>Rentenir</h2><p>${c.loan
        ? `Bayar dalam ${c.loan.races} lomba, atau mobilmu dihajar dan uangmu disita.`
        : `Pinjam ${money(LOAN.amount)}, kembalikan ${money(LOAN.repay)} dalam ${LOAN.races} lomba.`}</p></div>
        ${c.loan ? this.price('repay', null, LOAN.repay, { label: `Lunasi ${money(LOAN.repay)}` }) : '<button data-do="loan">Pinjam</button>'}</article>`;
  }

  /* ----- standings ----- */

  chase(c) {
    const list = standings(c);
    const i = list.findIndex((d) => d.player);
    if (i === 0) return c.champion ? 'Kamu juara Lumpur Maut.' : 'Kamu di puncak. Duel penghabisan sudah terbuka.';
    return `Butuh ${Math.max(0, list[i - 1].points - c.points)} poin lagi untuk menyalip ${esc(list[i - 1].name)}.`;
  }

  tableNote(c) {
    return this.chase(c);
  }

  tableTab(c) {
    const list = standings(c);
    const top = list[0].points || 1;
    return `<ol class="table">${list.map((d) => `<li class="${d.player ? 'me' : ''}" style="--k:${Math.max(0.01, d.points / top)};--c:${d.player ? 'var(--amber)' : d.color}"><span>${esc(d.name)}</span><small>${CARS[d.car].name}</small><b>${d.points}</b></li>`).join('')}</ol>`;
  }

  /* ----- after and during a race ----- */

  result(career, r, order) {
    this.hooks.stage('result');
    this.career = career;
    this.shownCash = null;
    const headline = r.champion ? 'Juara!' : r.wrecked ? 'Hancur' : r.place === 1 ? 'Menang!' : `Finis ke-${r.place}`;
    const lines = [
      ['Hadiah', r.prize, money], ['Uang di jalur', r.cash, money],
      ...(r.bounty ? [[`${r.kills} lawan hancur`, r.bounty, money]] : []),
      ...(r.loan === 'paid' ? [['Bayar rentenir', -LOAN.repay, money]] : []),
      ['Poin', r.points, (n) => `+${Math.round(n)}`],
    ];
    const move = r.rankBefore - r.rank;
    const hp = Math.round(career.hp);
    this.show('result', `
      <section class="side">
        <h1 class="${r.wrecked ? 'bad' : r.place === 1 ? 'won' : ''}">${headline}</h1>
        ${r.champion ? '<p class="lead">Si Hantu Kawah kalah. Sekarang namamu yang ditakuti di setiap jalur tanah.</p>' : ''}
        <ol class="table">${order.map((c) => `<li class="${c.player ? 'me' : ''}" style="--c:${c.color}"><span>${esc(c.name)}</span><small>${CARS[c.car].name}</small><b>${c.dead ? 'Hancur' : c.finished ? `${c.time.toFixed(1)} dtk` : 'Belum finis'}</b></li>`).join('')}</ol>
        <dl class="sum">${lines.map(([k, v, write], i) => `<div style="--i:${i}"><dt>${k}</dt><dd>${write(v).replace('$-', '-$')}</dd></div>`).join('')}</dl>
        ${r.loan === 'beaten' ? '<p class="warn">Rentenir datang menagih. Uangmu disita dan mobilmu dihajar.</p>' : ''}
        <div class="standing"><div class="plate"><b>${r.rank}</b><span><strong>${move > 0 ? `Naik ${move}` : move < 0 ? `Turun ${-move}` : 'Tetap'}</strong><small>peringkat</small></span></div><p>${this.chase(career)}</p></div>
        <p class="wear">Bodi mobil ${hp}%, ${lower(STAGES[stageOf(hp)].name)}.</p>
        <div class="acts">${hp < 100 && career.cash > 0 ? `<button data-do="fix">${icon('repair')}<span>Perbaiki<small>${money(Math.min(repairPrice(career), career.cash))}</small></span></button>` : ''}
        <button class="go" data-do="garage"><b>Ke garasi</b></button></div>
      </section>`);
  }

  pause(sure = false) {
    this.show('pause', `<section class="side"><h1>Jeda</h1>
      <button class="go" data-do="unpause"><b>Lanjut balapan</b></button>
      <button data-do="respawn">${icon('flag')}<b>Kembali ke jalur</b></button>
      ${muteHtml(true)}
      ${musicHtml(true)}
      ${fullHtml(true)}
      ${this.hooks.padShown() === null ? '' : `<button data-do="pad">${icon('pad')}<b>${this.hooks.padShown() ? 'Sembunyikan' : 'Tampilkan'} tombol layar</b></button>`}
      ${sure ? '<p class="warn">Mobil dianggap hancur dan kamu tidak dapat hadiah.</p><button class="quit" data-do="quit"><b>Ya, menyerah</b></button>' : '<button class="quit" data-do="surrender"><b>Menyerah</b></button>'}
      ${keysHtml()}</section>`);
  }

  act(name, arg) {
    const { career: c, hooks } = this;
    const deal = (ok, { work = null, say = null, kind = 'check' } = {}) => {
      if (!ok) play('deny');
      else {
        play('cash');
        hooks.save();
      }
      this.peek = null;
      this.garage(c);
      if (ok && work) hooks.work(work);
      if (ok && say) this.toast(say(), kind);
    };
    const actions = {
      resume: () => hooks.resume(), title: () => hooks.title(), unpause: () => hooks.unpause(), quit: () => hooks.quit(), respawn: () => hooks.respawn(),
      surrender: () => { play('click'); this.pause(true); this.el.querySelector('[data-do="quit"]')?.focus({ preventScroll: true }); },
      garage: () => { this.pick = 0; this.garage(hooks.career(), 'race'); },
      mute: () => hooks.mute(),
      music: () => hooks.music(),
      pad: () => { hooks.togglePad(); this.pause(); },
      full: () => hooks.full(),
      tab: () => { this.browse = c.car; this.peek = null; play('click'); this.garage(c, arg); this.el.querySelector('.panel').scrollTop = 0; this.el.querySelector('.table .me')?.scrollIntoView({ block: 'center' }); },
      browse: () => { this.browse = arg; play('click'); this.garage(c); },
      step: () => { this.browse = CAR_KEYS[(CAR_KEYS.indexOf(this.browse) + CAR_KEYS.length + Number(arg)) % CAR_KEYS.length]; play('click'); this.garage(c); },
      part: () => { this.part = arg; this.peek = null; play('click'); this.garage(c, 'shop'); },
      peek: () => { this.peek = Number(arg) === c.up[this.part] ? null : Number(arg); play('click'); this.garage(c); },
      pick: () => { this.pick = Number(arg); play('click'); this.garage(c); },
      race: () => hooks.race(this.cards[this.pick]),
      repair: () => deal(repair(c), { work: 'repair', say: () => `Bodi sekarang ${Math.round(c.hp)}%`, kind: 'repair' }),
      upgrade: () => deal(buyUpgrade(c, arg), { work: arg, say: () => `${UPGRADES[arg].levels[c.up[arg]]} terpasang`, kind: arg }),
      extra: () => deal(buyExtra(c, arg), { say: () => `${EXTRAS[arg].name} siap untuk lomba berikutnya` }),
      fix: () => { const ok = repair(c); this.pick = 0; this.tab = 'shop'; deal(ok, { work: 'repair', say: () => `Bodi sekarang ${Math.round(c.hp)}%`, kind: 'repair' }); },
      buy: () => deal(buyCar(c, arg), { work: 'sold', say: () => `${CARS[arg].name} sekarang milikmu`, kind: 'wheel' }),
      loan: () => deal(takeLoan(c), { say: () => `${money(LOAN.amount)} dari rentenir`, kind: 'cash' }),
      repay: () => deal(repayLoan(c), { say: () => 'Utang lunas', kind: 'cash' }),
    };
    actions[name]?.();
  }
}
